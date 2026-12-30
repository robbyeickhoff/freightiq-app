import { costHints } from "./cost-observation";
import { directionalSearchStreet, interstateLoopStreet, normalizeStreet } from "./address-identity";
import { supabase } from "./supabase";
import { searchSavedStops } from "./saved-stop-search";
import { readGuardedFreightIq, type FreightIqStopReadRow } from "./freightiq-stop-reads";
import {
  manifestChoicesForStop,
  manifestDirectionChange,
  manifestSavedStopQueries,
  manifestLookupStreet,
  manifestNeedsReview,
  manifestCanLookUpLocation,
  selectManifestMatch,
  validateManifestPage,
  validManifestCoordinate,
  type ManifestCandidate,
  type ManifestStop,
} from "./manifest-intake";
import { manifestPhotoData, type ManifestPhoto } from "./manifest-storage";

export const manifestIntakeEnabled = __DEV__ || process.env.EXPO_PUBLIC_MANIFEST_INTAKE === "1";
async function invoke(body: Record<string, unknown>, signal?: AbortSignal) {
  const { data, error } = await supabase.functions.invoke("extract-mobile-manifest", {
    body: { ...body, ...costHints(), allowanceVersion: 1 },
    signal,
  });
  if (error || !data || typeof data !== "object") {
    if (signal?.aborted) throw new Error("Manifest reading stopped.");
    // React Native can return a fetch response from a different implementation.
    const response: unknown = error?.context;
    const status = response && typeof response === "object" && "status" in response &&
      typeof response.status === "number" ? response.status : undefined;
    if (body.action === "saved_stops" && status === 400 && response &&
        typeof response === "object" && "json" in response && typeof response.json === "function") {
      const payload = await response.json().catch(() => null);
      if (payload?.error === "Unknown manifest action.") return { candidates: [] };
    }
    if (__DEV__ && (body.action === "saved_stops" || body.action === "geocode"))
      throw new Error(`Manifest lookup failed at ${body.action} (${status ? `HTTP ${status}` : "no HTTP status"}).`);
    if (status === 409)
      throw new Error("You’ve used all 3 free manifest imports this month. Your draft is saved.");
    if (status === 429)
      throw new Error(
        "Today’s manifest service limit has been reached. Your draft is saved; try tomorrow.",
      );
    if (status === 403)
      throw new Error("Verify your account to import a manifest.");
    // Never surface raw provider bodies or submitted manifest contents.
    throw new Error("Manifest service is unavailable. Your draft is saved. Try again later.");
  }
  return data;
}
export async function manifestAccess(signal?: AbortSignal): Promise<boolean> {
  if (!manifestIntakeEnabled) return false;
  const v = await invoke({ action: "access" }, signal);
  return v.allowed === true;
}
export async function extractManifestPhoto(userId: string, photo: ManifestPhoto, signal: AbortSignal, allowanceKey: string) {
  const dataUrl = await manifestPhotoData(userId, photo);
  if (signal.aborted) throw Error("Manifest reading stopped.");
  const value = await invoke({ action: "extract", allowanceKey, photo: { id: photo.id, dataUrl } }, signal);
  return validateManifestPage(value, photo.id);
}
export async function resolveManifestStop(
  stop: ManifestStop,
  signal: AbortSignal,
  { fresh = false } = {},
): Promise<ManifestStop> {
  if (!manifestCanLookUpLocation(stop))
    return {
      ...stop,
      resolution: undefined,
      candidates: [],
      issue: "Check the name and address before finding this delivery.",
    };
  // A driver may deliberately choose the public address over another tenant.
  // Editing the delivery clears its resolution before the next lookup.
  if (!fresh && stop.resolution?.driverConfirmed && !stop.resolution.freightIqStop &&
      validManifestCoordinate(stop.resolution)) return stop;
  // The directory searches by prefix. Check results against the original stop.
  const address = {
    street: interstateLoopStreet(manifestLookupStreet(stop.street)),
    city: stop.city,
    state: stop.state,
    postalCode: stop.postalCode,
  };
  // The directory is independent of map coverage. Retry an omitted direction
  // once, but always review candidates against the original delivery details.
  async function directory(street: string): Promise<ManifestCandidate[]> {
    const lookup = await invoke({ action: "saved_stops", address: { ...address, street } }, signal);
    return (Array.isArray(lookup.candidates) ? lookup.candidates : [])
      .filter((candidate: ManifestCandidate) =>
        validManifestCoordinate(candidate) &&
        typeof candidate.id === "string" &&
        typeof candidate.name === "string" &&
        typeof candidate.address === "string",
      )
      .map((candidate: ManifestCandidate): ManifestCandidate => ({ ...candidate, freightIqStop: true }));
  }
  const savedFirst = await directory(address.street);
  const normalized = normalizeStreet(address.street);
  const [line, ...units] = normalized.split(" unit ");
  const withoutDirection = [directionalSearchStreet(line), ...units].join(" unit ");
  if (normalized !== withoutDirection && !signal.aborted &&
      !manifestChoicesForStop({ ...stop, candidates: savedFirst }).length) {
    const extra = await directory(withoutDirection);
    const ids = new Set(savedFirst.map(c => c.id));
    savedFirst.push(...extra.filter(c => !ids.has(c.id)));
  }
  const savedContext = { ...stop, candidates: savedFirst, resolution: undefined };
  const hasSavedChoice = manifestChoicesForStop(savedContext).some(c => c.freightIqStop);
  if (hasSavedChoice) {
    const resolution = selectManifestMatch(savedContext, savedFirst);
    if (resolution) return { ...savedContext, resolution, issue: undefined };
  }
  const cachedAddresses = stop.candidates.filter(c => !c.freightIqStop && validManifestCoordinate(c));
  const cachedPoint = fresh ? undefined : cachedAddresses[0] ??
    (hasSavedChoice && stop.resolution?.freightIqStop ? undefined : stop.resolution);
  // Recheck the live saved-stop directory without spending another geocode request
  // or replacing a driver's already selected private map point.
  const value = cachedPoint
    ? { candidates: stop.resolution && !stop.resolution.freightIqStop
        ? [stop.resolution, ...cachedAddresses.filter(c => c.id !== stop.resolution?.id).slice(0, 4)]
        : cachedAddresses.length ? cachedAddresses : [{ ...cachedPoint, freightIqStop: false }],
      precise: Boolean(stop.resolution && !stop.resolution.freightIqStop),
      autoCandidateId: stop.resolution?.id }
    : await invoke({ action: "geocode", address }, signal).catch(error => {
        // Losing an optional second source must not erase a usable saved choice.
        if (!hasSavedChoice || signal.aborted || fresh) throw error;
        return { candidates: [], precise: false, autoCandidateId: null, searchCenter: undefined };
      });
  const addresses = (Array.isArray(value.candidates) ? value.candidates : []).filter((c: unknown) =>
    validManifestCoordinate(c),
  ) as ManifestCandidate[];
  if (
    addresses.length > 5 ||
    addresses.some(
      (c) =>
        typeof c.name !== "string" || typeof c.address !== "string" || typeof c.id !== "string",
    )
  )
    throw new Error("Could not verify delivery locations.");
  if (hasSavedChoice) {
    // A possible tenant or entrance is never a reason to hide the public pin
    // or silently choose it. Keep both identities available for review.
    return { ...savedContext, candidates: [...savedFirst, ...addresses],
      issue: manifestNeedsReview(savedContext) ? undefined : "Choose a delivery location." };
  }
  const center = addresses[0] ?? (validManifestCoordinate(value.searchCenter) ? value.searchCenter : undefined);
  if (!center)
    return {
      ...stop,
      candidates: [],
      resolution: undefined,
      issue: "No precise address found. Edit the address and try again.",
    };
  // Search around the manifest address, never the phone position. Keep guarded reads intact.
  const found = new Map<string, ManifestCandidate>();
  for (const query of manifestSavedStopQueries(stop)) {
    const rows = await searchSavedStops<ManifestCandidate>(
      {
        p_search_text: query,
        p_center_lat: center.lat,
        p_center_lng: center.lng,
        p_radius_meters: addresses.length ? 5000 : 25000,
        p_result_limit: 20,
      },
      signal,
    );
    for (const c of rows)
      if (
        validManifestCoordinate(c) &&
        typeof c.id === "string" &&
        typeof c.name === "string" &&
        (typeof c.address === "string" || c.address == null)
      )
        found.set(c.id, { ...c, address: c.address ?? "", freightIqStop: true });
  }
  // Search summaries omit structured locality. Fetch only these bounded candidate IDs
  // through the existing guarded reader so older street-only addresses can match too.
  const candidateIds = [...found.keys()];
  for (let offset = 0; offset < candidateIds.length; offset += 50) {
    const details = await readGuardedFreightIq<FreightIqStopReadRow[]>(
      "route_stops",
      { p_stop_ids: candidateIds.slice(offset, offset + 50) },
      signal,
    );
    for (const detail of details) {
      const candidate = found.get(detail.id);
      if (candidate)
        found.set(detail.id, {
          ...candidate,
          city: detail.city,
          state_code: detail.state_code,
          country_code: detail.country_code,
        });
    }
  }
  for (const candidate of savedFirst) {
    if (!found.has(candidate.id)) found.set(candidate.id, candidate);
  }
  const saved = [...found.values()];
  const candidates = [...saved, ...addresses];
  const context = { ...stop, candidates, resolution: undefined };
  const choices = manifestChoicesForStop(context);
  const canUsePin = (c: ManifestCandidate) => !c.freightIqStop && c.id === value.autoCandidateId &&
    (stop.resolution?.id === c.id || (!c.directionReviewRequired && !c.numberReviewRequired && !c.localityReviewRequired && !manifestDirectionChange(stop, c)));
  if (manifestNeedsReview(context)) {
    const point = choices.length === 1 && !choices[0].freightIqStop && value.precise === true &&
      canUsePin(choices[0]) ? choices[0] : undefined;
    const resolved = { ...context, resolution: point, issue: undefined };
    if (point && !manifestNeedsReview(resolved)) return resolved;
    return { ...context, resolution: undefined, issue: undefined };
  }
  const exact = selectManifestMatch(context, saved);
  if (exact) return { ...stop, resolution: exact, candidates, issue: undefined };
  // Only precise, component-consistent geocoding can be automatically accepted.
  const competing = choices.some(candidate => candidate.freightIqStop);
  const privatePoint =
    !competing && value.precise === true
      ? choices.find(canUsePin)
      : undefined;
  return {
    ...stop,
    candidates,
    resolution: privatePoint,
    issue: privatePoint
      ? undefined
      : choices.length
        ? "Choose a delivery location."
        : "No matching delivery address found. Check the street and ZIP code.",
  };
}
