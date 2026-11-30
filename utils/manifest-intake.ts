import { sameGeocodedStreet, sameStreetAddress } from "./address-identity";
import {
  manifestDeliveryKey,
  normalizeManifestAddress,
  normalizeManifestName,
  normalizeManifestRegion,
  normalizeManifestStreet,
} from "./manifest-identity";

export const MANIFEST_MAX_PHOTOS = 8;
export const MANIFEST_MAX_RECORDS = 100;
export const MANIFEST_MAX_DATA_URL = 8_000_000;
export type ManifestReview = "confident" | "needs_review" | "unreadable" | "handwritten_correction";
export type ManifestShipment = {
  sourcePhotoId: string;
  sourceRecordIndex: number;
  consigneeName: string | null;
  streetAddress: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  proNumber: string | null;
  consigneeReviewState: ManifestReview;
  addressReviewState: ManifestReview;
};
export type ManifestPageResult = {
  sourcePhotoId: string;
  status: "complete" | "partial" | "unreadable";
  shipments: ManifestShipment[];
};
export type ManifestCandidate = {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  freightIqStop: boolean;
  city?: string | null;
  state_code?: string | null;
  country_code?: string | null;
  street?: string;
  postal_code?: string;
  localityVerified?: boolean;
};
export type ManifestStop = {
  id: string;
  name: string;
  street: string;
  city: string;
  state: string;
  postalCode: string;
  shipments: ManifestShipment[];
  reviewed: boolean;
  excluded: boolean;
  resolution?: ManifestCandidate;
  candidates: ManifestCandidate[];
  issue?: string;
};
const record = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const reviewStates = ["confident", "needs_review", "unreadable", "handwritten_correction"];
export function validateManifestPage(value: unknown, photoId: string): ManifestPageResult {
  if (
    !record(value) ||
    value.sourcePhotoId !== photoId ||
    !["complete", "partial", "unreadable"].includes(String(value.status)) ||
    !Array.isArray(value.shipments) ||
    value.shipments.length > MANIFEST_MAX_RECORDS
  )
    throw new Error("The page could not be read reliably. Retry this page.");
  const seen = new Set<number>();
  const shipments = value.shipments.map((item): ManifestShipment => {
    if (
      !record(item) ||
      !Number.isInteger(item.sourceRecordIndex) ||
      Number(item.sourceRecordIndex) < 1 ||
      seen.has(Number(item.sourceRecordIndex))
    )
      throw new Error("Invalid manifest record. Retry this page.");
    seen.add(Number(item.sourceRecordIndex));
    const text = (key: string) => {
      const v = item[key];
      if (v !== null && (typeof v !== "string" || v.length > 500))
        throw new Error("Invalid manifest field. Retry this page.");
      return typeof v === "string" ? v.trim() || null : null;
    };
    if (
      !reviewStates.includes(String(item.addressReviewState)) ||
      !reviewStates.includes(String(item.consigneeReviewState))
    )
      throw new Error("Invalid manifest review state. Retry this page.");
    return {
      sourcePhotoId: photoId,
      sourceRecordIndex: Number(item.sourceRecordIndex),
      consigneeName: text("consigneeName"),
      streetAddress: text("streetAddress"),
      city: text("city"),
      state: text("state"),
      postalCode: text("postalCode"),
      proNumber: text("proNumber"),
      consigneeReviewState: item.consigneeReviewState as ManifestReview,
      addressReviewState: item.addressReviewState as ManifestReview,
    };
  });
  if (value.status !== "unreadable" && !shipments.length)
    throw new Error("No shipment records were read. Retry this page.");
  if (value.status === "unreadable" && shipments.length)
    throw new Error("Inconsistent unreadable page. Retry this page.");
  return {
    sourcePhotoId: photoId,
    status: value.status as ManifestPageResult["status"],
    shipments,
  };
}
export function manifestAddress(
  stop: Pick<ManifestStop, "street" | "city" | "state" | "postalCode">,
): string {
  return [stop.street, stop.city, [stop.state, stop.postalCode].filter(Boolean).join(" ")]
    .filter(Boolean)
    .join(", ");
}
export function groupManifestPages(pages: ManifestPageResult[]): ManifestStop[] {
  const stops: ManifestStop[] = [];
  for (const page of pages)
    for (const shipment of page.shipments) {
      const base: ManifestStop = {
        id: `manifest:${page.sourcePhotoId}:${shipment.sourceRecordIndex}`,
        name: shipment.consigneeName ?? "",
        street: shipment.streetAddress ?? "",
        city: shipment.city ?? "",
        state: shipment.state ?? "",
        postalCode: shipment.postalCode ?? "",
        shipments: [shipment],
        reviewed: false,
        excluded: false,
        candidates: [],
      };
      const key = manifestDeliveryKey(base.name, manifestAddress(base));
      const prior =
        base.street && base.city && base.state && base.name
          ? stops.find((s) => manifestDeliveryKey(s.name, manifestAddress(s)) === key)
          : undefined;
      if (prior) prior.shipments.push(shipment);
      else stops.push(base);
    }
  return stops;
}
export function manifestNeedsReview(stop: ManifestStop): boolean {
  if (!stop.street.trim() || !stop.city.trim() || !stop.state.trim()) return true;
  return (
    !stop.reviewed &&
    stop.shipments.some(
      (s) =>
        s.addressReviewState !== "confident" ||
        (s.consigneeName !== null && s.consigneeReviewState !== "confident"),
    )
  );
}
export function manifestReviewMessage(stop: ManifestStop): string | undefined {
  if (stop.excluded) return;
  if (manifestNeedsReview(stop)) return "Check the name and address read from the photo.";
  if (stop.resolution)
    return stop.resolution.freightIqStop
      ? undefined
      : "Address located; no saved FreightIQ stop was matched.";
  const exact = stop.candidates.filter(
    (c) => c.freightIqStop && manifestSameDeliveryAddress(stop, c),
  );
  if (exact.length === 1)
    return `Same address as “${exact[0].name}”, but the delivery name differs. Choose it if this is the same stop.`;
  if (exact.length > 1)
    return "More than one saved stop uses this address. Choose the delivery location.";
  const choices = manifestChoicesForStop(stop);
  if (choices.length === 1 && manifestCandidateTownNote(stop, choices[0]))
    return manifestCandidateTownNote(stop, choices[0]);
  if (choices.length) return "Check the suggested delivery location.";
  return "No matching delivery address found. Check the street and ZIP code.";
}
function manifestNameWords(value: string): string[] {
  return [
    ...new Set(
      normalizeManifestName(value.replace(/&/g, " and "))
        .replace(/\bmtn\b/g, "mountain")
        .split(" ")
        .filter((word) => word.length > 2 && !["the", "and"].includes(word)),
    ),
  ];
}
function oneNameEdit(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0,
    j = 0,
    edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++edits > 1) return false;
    if (a.length >= b.length) i++;
    if (b.length >= a.length) j++;
  }
  return edits + Number(i < a.length || j < b.length) <= 1;
}
export function manifestNamesCompatible(a: string, b: string): boolean {
  if (normalizeManifestName(a) === normalizeManifestName(b)) return true;
  const first = manifestNameWords(a),
    second = manifestNameWords(b);
  const [shorter, longer] = first.length <= second.length ? [first, second] : [second, first];
  if (shorter.length < 2) return false;
  const remaining = [...longer];
  let exact = 0;
  for (const word of shorter) {
    let index = remaining.indexOf(word);
    if (index >= 0) exact++;
    else index = remaining.findIndex((other) => oneNameEdit(word, other));
    if (index < 0) return false;
    remaining.splice(index, 1);
  }
  return exact >= Math.min(2, shorter.length - 1);
}
// Reuse already-fetched candidates after a matching correction; never re-read photos or
// replace the driver's selections, exclusions or edits.
export function refreshManifestSavedMatches(stops: ManifestStop[]): ManifestStop[] {
  return stops.map((stop) => {
    if (stop.excluded || stop.resolution) return stop;
    const resolution = selectManifestMatch(
      stop,
      stop.candidates.filter((c) => c.freightIqStop),
    );
    return resolution ? { ...stop, resolution, issue: undefined } : stop;
  });
}
export function selectManifestMatch(
  stop: ManifestStop,
  candidates: ManifestCandidate[],
): ManifestCandidate | undefined {
  if (manifestNeedsReview(stop)) return;
  const name = normalizeManifestName(stop.name);
  const exactAddress = candidates.filter((c) => c.freightIqStop && manifestSameDeliveryAddress(stop, c));
  const exact = exactAddress.length ? exactAddress : candidates.filter(
    c => c.freightIqStop && manifestSameDeliveryAddress(stop, c, true),
  );
  // Recipient names often differ from the saved business. A unique complete delivery
  // address wins; use names only to distinguish multiple saved deliveries there.
  if (exact.length === 1) return exact[0];
  const matches = exact.filter((c) => !name || manifestNamesCompatible(stop.name, c.name));
  // A name narrows a multi-tenant address, but never a conflicting address or suite.
  if (matches.length === 1) return matches[0];
}
function manifestTown(value: string): string {
  return normalizeManifestName(value).replace(/\bmtn\b/g, "mountain");
}
function manifestPostalCode(value: string): string {
  return value
    .trim()
    .toUpperCase()
    .replace(/\s/g, "")
    .replace(/^(\d{5})-\d{4}$/, "$1");
}
function manifestCandidateAddress(candidate: ManifestCandidate) {
  const parts = candidate.address.split(",").map((part) => part.trim());
  if (/^(?:United States(?: of America)?|USA|US|Canada)\.?$/i.test(parts[parts.length - 1] ?? ""))
    parts.pop();
  if (parts.length < 3) {
    if (!candidate.freightIqStop || !candidate.city?.trim() || !candidate.state_code?.trim())
      return;
    return {
      street: normalizeManifestStreet(parts.join(", ")),
      city: candidate.city,
      region: normalizeManifestRegion(candidate.state_code),
      postalCode: "",
    };
  }
  const regionAndPostal = parts.pop()!;
  const postal = regionAndPostal.match(/\s+(\d{5}(?:-\d{4})?|[A-Z]\d[A-Z]\s?\d[A-Z]\d)$/i);
  const region = normalizeManifestRegion(
    postal ? regionAndPostal.slice(0, postal.index) : regionAndPostal,
  );
  return {
    street: normalizeManifestStreet(parts.slice(0, -1).join(", ")),
    city: parts[parts.length - 1],
    region,
    postalCode: manifestPostalCode(postal?.[1] ?? ""),
  };
}
// Postal towns can differ from municipal names. Keep the same delivery address, not a town alias list.
export function manifestSameDeliveryAddress(
  stop: ManifestStop,
  candidate: ManifestCandidate,
  allowTypo = false,
): boolean {
  if (!candidate.freightIqStop && candidate.localityVerified === true && candidate.street &&
    candidate.state_code && normalizeManifestRegion(candidate.state_code) === normalizeManifestRegion(stop.state) &&
    sameGeocodedStreet(stop.street, candidate.street)) return true;
  if (
    normalizeManifestAddress(candidate.address) === normalizeManifestAddress(manifestAddress(stop))
  )
    return true;
  const address = manifestCandidateAddress(candidate);
  if (
    !address ||
    address.region !== normalizeManifestRegion(stop.state) ||
    !sameStreetAddress(address.street, stop.street, allowTypo && candidate.freightIqStop)
  )
    return false;
  const postal = manifestPostalCode(stop.postalCode);
  if (postal && address.postalCode && postal !== address.postalCode) return false;
  return (
    manifestTown(address.city) === manifestTown(stop.city) ||
    (!!postal && postal === address.postalCode)
  );
}
export function manifestCandidateTownNote(
  stop: ManifestStop,
  candidate: ManifestCandidate,
): string | undefined {
  const address = manifestCandidateAddress(candidate);
  if (
    !address ||
    manifestTown(address.city) === manifestTown(stop.city) ||
    !manifestSameDeliveryAddress(stop, candidate)
  )
    return;
  return `Listed under ${address.city}; same street address and ZIP as the manifest.`;
}
export function manifestSavedStopQueries(stop: ManifestStop): string[] {
  // Search without street-type/unit spelling first; final delivery matching still
  // checks the full address and unit before linking a saved stop.
  const street = normalizeManifestStreet(stop.street).replace(/\s+unit\s+.*$/, "");
  const prefix = street.replace(
    /\s+(?:st|rd|ave|dr|blvd|ln|ct|cir|pkwy|hwy|ter|trl|pl|fwy|expy|tpke|sq|cres|aly)(?:\s+([nsew]))?$/,
    (_, direction: string) => (direction ? ` ${direction}` : ""),
  );
  return [
    ...new Set(
      [prefix, stop.street, stop.name]
        .map((query) => query.trim().toLowerCase())
        .filter((query) => query.length >= 2),
    ),
  ];
}
export function manifestChoicesForStop(stop: ManifestStop): ManifestCandidate[] {
  const choices = manifestLocationChoices(
    stop.candidates.filter((candidate) => manifestSameDeliveryAddress(stop, candidate, true)),
  );
  const saved = choices.filter((candidate) => candidate.freightIqStop);
  // Prefer the actual saved delivery/entrance over a second geocoder point for its address.
  return saved.length ? saved : choices;
}
// Collapse equivalent provider points, retaining distinct saved delivery identities and entrances.
export function manifestLocationChoices(candidates: ManifestCandidate[]): ManifestCandidate[] {
  const result: ManifestCandidate[] = [];
  for (const candidate of [...candidates].sort(
    (a, b) => Number(b.freightIqStop) - Number(a.freightIqStop),
  )) {
    const duplicate = result.some(
      (prior) =>
        normalizeManifestAddress(prior.address) === normalizeManifestAddress(candidate.address) &&
        Math.abs(prior.lat - candidate.lat) <= 0.00005 &&
        Math.abs(prior.lng - candidate.lng) <= 0.00005 &&
        (!candidate.freightIqStop || prior.id === candidate.id),
    );
    if (!duplicate) result.push(candidate);
  }
  return result;
}
export function validManifestCoordinate(v: unknown): v is { lat: number; lng: number } {
  return (
    record(v) &&
    typeof v.lat === "number" &&
    Number.isFinite(v.lat) &&
    Math.abs(v.lat) <= 90 &&
    typeof v.lng === "number" &&
    Number.isFinite(v.lng) &&
    Math.abs(v.lng) <= 180
  );
}
export function splitManifestStop(stop: ManifestStop): ManifestStop[] {
  return stop.shipments.map((s) => ({
    ...stop,
    id: `manifest:${s.sourcePhotoId}:${s.sourceRecordIndex}`,
    shipments: [s],
    resolution: undefined,
    candidates: [],
    reviewed: false,
  }));
}
export function mergeManifestStops(left: ManifestStop, right: ManifestStop): ManifestStop {
  return {
    ...left,
    shipments: [...left.shipments, ...right.shipments],
    reviewed: false,
    resolution: undefined,
    candidates: [],
    issue: "Check the combined delivery, then find its location.",
  };
}
