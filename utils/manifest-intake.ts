import { cleanLocationSearchQuery, differsOnlyByStreetType, savedAddressReview, sameGeocodedStreet, sameStreetAddress, streetDirectionChange } from "./address-identity";
import { splitStopAddress } from "./saved-stop-address";
import { abbreviateAddress, displayRouteEndpointAddress } from "./address-display";
import {
  manifestDeliveryKey,
  normalizeManifestAddress,
  normalizeManifestName,
  normalizeManifestRegion,
  normalizeManifestStreet,
} from "./manifest-identity";
import { withoutNameApostrophes } from "./search-name";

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
  localityReviewRequired?: boolean;
  directionReviewRequired?: boolean;
  numberReviewRequired?: boolean;
  driverConfirmed?: boolean;
  locationOnly?: boolean;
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
  keepSeparate?: boolean;
  confirmedSavedStop?: Pick<ManifestCandidate, "id" | "name" | "address">;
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
export function manifestDisplayName(stop: ManifestStop): string {
  return stop.name.trim() || (stop.resolution?.freightIqStop ? stop.resolution.name.trim() : "");
}

export function manifestNameNeedsReview(stop: ManifestStop): boolean {
  return !stop.reviewed && stop.shipments.some(s =>
    s.consigneeName !== null && s.consigneeReviewState !== "confident");
}

export function manifestNeedsReview(stop: ManifestStop): boolean {
  if (!stop.street.trim() || !stop.city.trim() || !stop.state.trim()) return true;
  if (!stop.reviewed && stop.shipments.some(s => s.addressReviewState !== "confident")) return true;
  // A verified private location can stand alone. The name is still unverified
  // for shared identity and automatic shipment grouping.
  return manifestNameNeedsReview(stop) && (!stop.resolution || stop.resolution.freightIqStop);
}
export const manifestDeliveryFields = ["name", "street", "city", "state", "postalCode"] as const;

export function canSaveManifestDelivery(saved: ManifestStop, edited: ManifestStop): boolean {
  if (!edited.street.trim() || !edited.city.trim() || !edited.state.trim()) return false;
  if (manifestDeliveryFields.some(field => saved[field].trim() !== edited[field].trim())) return true;
  return manifestNeedsReview(saved) || (saved.resolution ? manifestStopNeedsAttention(saved) : manifestChoicesForStop(saved).length === 0);
}

function manifestHasConfidentAddress(stop: ManifestStop): boolean {
  return stop.shipments.every(shipment => shipment.addressReviewState === "confident" ||
    shipment.addressReviewState === "handwritten_correction");
}

export function manifestCanLookUpLocation(stop: ManifestStop): boolean {
  return !manifestNeedsReview(stop) || (
    Boolean(stop.street.trim() && stop.city.trim() && stop.state.trim()) &&
    (manifestHasConfidentAddress(stop) || (
      /^\d+[a-z]?(?:-\d+)?\s+\S/i.test(normalizeManifestStreet(stop.street)) &&
      stop.shipments.every(shipment => shipment.addressReviewState !== "unreadable")
    ))
  );
}

export function manifestReviewMessage(stop: ManifestStop): string | undefined {
  if (stop.excluded) return;
  if (stop.resolution && !stop.resolution.freightIqStop && manifestNameNeedsReview(stop))
    return "The address is located. Check the business name if needed.";
  if (!stop.resolution && (stop.candidates.some(c => manifestAnnotatedSavedMatch(stop, c)) ||
      (manifestNeedsReview(stop) && manifestChoicesForStop(stop).some(c => c.freightIqStop))))
    return "Possible saved stop match. Confirm location.";
  if (manifestNeedsReview(stop) && manifestChoicesForStop(stop).length)
    return "Address found. Review the stop details and confirm the location.";
  if (manifestNeedsReview(stop)) return "Some details read from the photo need your confirmation. Tap Review Details, then Save and Find Location to search for a saved stop.";
  if (stop.resolution)
    return stop.resolution.freightIqStop
      ? undefined
      : "Address located; no saved FreightIQ stop was matched.";
  if (stop.candidates.some(c => manifestPossibleSavedMatch(stop, c)))
    return "Possible saved stop match. Confirm location.";
  const exact = stop.candidates.filter(
    (c) => c.freightIqStop && manifestSameDeliveryAddress(stop, c),
  );
  if (exact.length === 1)
    return `Same address as “${exact[0].name}”, but the delivery name differs. Choose it if this is the same stop.`;
  if (exact.length > 1)
    return "More than one saved stop uses this address. Choose the delivery location.";
  const choices = manifestChoicesForStop(stop);
  if (choices.some(c => manifestDirectionChange(stop, c))) return "Check the street direction before choosing a location.";
  if (choices.length === 1 && manifestCandidateTownNote(stop, choices[0]))
    return manifestCandidateTownNote(stop, choices[0]);
  if (choices.length) return "Check the suggested delivery location.";
  if (stop.issue?.includes("lookup failed")) return "Location lookup failed. Tap Recheck Stop List to try again.";
  if (stop.issue) return stop.issue;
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
// Suggestions only. Never broaden delivery identity or saved-stop matching.
export function manifestDuplicateSuggestions(stops: ManifestStop[]) {
  const suggestions = new Map<string, ManifestStop>();
  const byAddress = new Map<string, ManifestStop[]>();
  for (const stop of stops) {
    if (stop.excluded || stop.keepSeparate || !stop.name.trim() ||
        !/^\d/.test(normalizeManifestStreet(stop.street)) || !stop.city.trim() || !stop.state.trim()) continue;
    const key = normalizeManifestAddress(manifestAddress(stop));
    const prior = byAddress.get(key) ?? [];
    const match = prior.find(other => {
      if (other.resolution?.freightIqStop && stop.resolution?.freightIqStop &&
          other.resolution.id !== stop.resolution.id) return false;
      const a = normalizeSavedMatchName(other.name).split(" ");
      const b = normalizeSavedMatchName(stop.name).split(" ");
      if (a.length !== b.length || a.length < 2) return false;
      const changes = a.filter((word, i) => word !== b[i]);
      if (changes.length !== 1) return false;
      const index = a.findIndex((word, i) => word !== b[i]);
      const left = a[index], right = b[index];
      // Printed "rn" can look like "m" (Pasternak / Pastemak).
      return /^[a-z]{5,}$/.test(left) && /^[a-z]{5,}$/.test(right) &&
        (oneNameEdit(left, right) || left.replaceAll("rn", "m") === right.replaceAll("rn", "m"));
    });
    if (match) {
      suggestions.set(match.id, stop);
      prior.splice(prior.indexOf(match), 1);
    } else prior.push(stop);
    byAddress.set(key, prior);
  }
  return suggestions;
}

function normalizeSavedMatchName(value: string): string {
  return normalizeManifestName(withoutNameApostrophes(value));
}
export function manifestNamesCompatible(a: string, b: string): boolean {
  // Manifest printouts often split a compound name across words (Sheep Skin / Sheepskin).
  if (normalizeSavedMatchName(a).replace(/ /g, "") === normalizeSavedMatchName(b).replace(/ /g, "")) return true;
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
  return coalesceManifestStops(stops.map((stop) => {
    if (stop.excluded || manifestNeedsReview(stop)) return stop;
    if (stop.resolution && !stop.resolution.freightIqStop) return stop;
    const candidates = stop.candidates.filter(c => c.freightIqStop);
    if (stop.resolution && !candidates.some(c => c.id === stop.resolution!.id)) candidates.push(stop.resolution);
    const resolution = selectManifestMatch(
      stop,
      candidates,
    );
    if (resolution) return resolution === stop.resolution ? stop : { ...stop, resolution, issue: undefined };
    return stop.resolution?.freightIqStop
      ? { ...stop, resolution: undefined, issue: "Check the saved delivery match." }
      : stop;
  }));
}
export function selectManifestMatch(
  stop: ManifestStop,
  candidates: ManifestCandidate[],
): ManifestCandidate | undefined {
  if (manifestNeedsReview(stop) || manifestNameNeedsReview(stop)) return;
  const eligible = [...new Map(candidates.filter(c => c.freightIqStop &&
    (manifestAnnotatedSavedMatch(stop, c) || manifestSameDeliveryAddress(stop, c, true) || manifestPossibleSavedMatch(stop, c) ||
      (manifestNamesCompatible(stop.name, c.name) && manifestIncompleteBusinessMatch(stop, c))))
    .map(c => [c.id, c])).values()];
  const confirmed = eligible.find(c => c.id === stop.confirmedSavedStop?.id &&
    c.name === stop.confirmedSavedStop.name && c.address === stop.confirmedSavedStop.address);
  if (confirmed) return confirmed;
  // Address-only matches and multiple businesses require a visible driver choice.
  if (normalizeSavedMatchName(stop.name) && eligible.length === 1 && !manifestAnnotatedSavedMatch(stop, eligible[0]) && !manifestPossibleSavedMatch(stop, eligible[0]) && manifestNamesCompatible(stop.name, eligible[0].name)) return eligible[0];
}
export function manifestUnit(street: string): string {
  return normalizeManifestStreet(street).split(" unit ").slice(1).join(" unit ");
}
function manifestIncompleteBusinessMatch(stop: ManifestStop, candidate: ManifestCandidate): boolean {
  const address = manifestCandidateAddress(candidate);
  const street = address?.street ?? candidate.address;
  if (/^\d/.test(normalizeManifestStreet(street))) return false;
  const city = candidate.city || address?.city;
  const region = candidate.state_code || address?.region;
  if (!city || !region || manifestTown(city) !== manifestTown(stop.city) ||
    normalizeManifestRegion(region) !== normalizeManifestRegion(stop.state)) return false;
  const postal = candidate.postal_code || address?.postalCode;
  if (postal && stop.postalCode && manifestPostalCode(postal) !== manifestPostalCode(stop.postalCode)) return false;
  const left = manifestUnit(stop.street), right = manifestUnit(street);
  if (left && right && left !== right) return false;
  const point = stop.candidates.find(c => !c.freightIqStop && validManifestCoordinate(c));
  if (!point) return false;
  const radians = Math.PI / 180;
  const dy = (candidate.lat - point.lat) * radians;
  const dx = (candidate.lng - point.lng) * radians;
  const h = Math.sin(dy / 2) ** 2 + Math.cos(candidate.lat * radians) *
    Math.cos(point.lat * radians) * Math.sin(dx / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.sqrt(Math.min(1, h))) <= 500;
}

// A confirmed public address identifies a building, not the business. Only
// discard recognizable manifest annotations after a substantial shared name.
function confirmedConsignee(name: string) {
  const full = normalizeSavedMatchName(name);
  const base = normalizeSavedMatchName(name
    .replace(/\s+(?:%|c\/o\b)\s*.+$/i, "")
    .replace(/\s+(?:company|co\.?)\s*(?:-\s*[a-z])?$/i, ""));
  return manifestNameWords(base).length >= 3 ? base : full;
}

function confirmedAddressKey(stop: ManifestStop) {
  const point = stop.resolution;
  if (manifestNameNeedsReview(stop) || !point || point.freightIqStop || !validManifestCoordinate(point)) return;
  const name = confirmedConsignee(stop.name);
  const parsed = manifestCandidateAddress(point);
  const street = normalizeManifestStreet(point.street || parsed?.displayStreet || "");
  const city = manifestTown(point.city || parsed?.city || stop.city);
  const region = normalizeManifestRegion(point.state_code || parsed?.region || stop.state);
  const postal = manifestPostalCode(point.postal_code || parsed?.postalCode || stop.postalCode);
  if (!name || !/^\d/.test(street) || !city || !region) return;
  // Geocoders can omit suites. Retain the driver's unit and reject conflicts.
  const unit = manifestUnit(stop.street), mappedUnit = manifestUnit(street);
  if (unit && mappedUnit && unit !== mappedUnit) return;
  return JSON.stringify([name, street.split(" unit ")[0], unit || mappedUnit, city, region, postal]);
}


// Keep manual splits/exclusions, explicit conflicting units, order and shipment evidence.
export function coalesceManifestStops(stops: ManifestStop[]): ManifestStop[] {
  const result: ManifestStop[] = [];
  const groups = new Map<string, number[]>();
  const confirmedAddresses = new Map<string, number>();
  const units = new Map<string, Set<string>>();
  for (const stop of stops) {
    if (stop.excluded || !stop.resolution?.freightIqStop) continue;
    const unit = manifestUnit(stop.street);
    if (!unit) continue;
    const known = units.get(stop.resolution.id) ?? new Set<string>();
    known.add(unit);
    units.set(stop.resolution.id, known);
  }
  for (const stop of stops) {
    const savedId = stop.resolution?.freightIqStop ? stop.resolution.id : undefined;
    const eligible = !stop.excluded && !stop.keepSeparate && !manifestNeedsReview(stop);
    const addressKey = eligible && !savedId ? confirmedAddressKey(stop) : undefined;
    let priorIndex = addressKey ? confirmedAddresses.get(addressKey) : eligible && savedId ? (groups.get(savedId) ?? []).find(index => {
      const prior = result[index];
      if ((units.get(savedId)?.size ?? 0) > 1 && (!manifestUnit(prior.street) || !manifestUnit(stop.street))) return false;
      return manifestSameDeliveryAddress(prior, { ...stop.resolution!, address: manifestAddress(stop) }, true);
    }) : undefined;
    if (addressKey && priorIndex !== undefined) {
      const prior = result[priorIndex];
      const left = prior.resolution!, right = stop.resolution!;
      // A common address can cover distinct delivery points or recipients.
      const recipients = new Set([...prior.shipments, ...stop.shipments]
        .map(row => row.consigneeName?.split(/\s+(?:%|c\/o\b)\s*/i)[1]?.trim().toLowerCase())
        .filter(Boolean));
      const meters = Math.hypot(left.lat - right.lat,
        (left.lng - right.lng) * Math.cos(left.lat * Math.PI / 180)) * 111320;
      if (meters > 20 || recipients.size > 1) priorIndex = undefined;
    }
    if (priorIndex === undefined) {
      if (addressKey) confirmedAddresses.set(addressKey, result.length);
      if (eligible && savedId) groups.set(savedId, [...(groups.get(savedId) ?? []), result.length]);
      result.push(stop);
      continue;
    }
    const prior = result[priorIndex];
    const seen = new Set<string>();
    const shipments = [...prior.shipments, ...stop.shipments].filter(shipment => {
      const key = `${shipment.sourcePhotoId}:${shipment.sourceRecordIndex}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    // Keep the first route row and its ID, but prefer an explicitly confirmed
    // private pin to an automatic one, regardless of shipment order.
    const selected = addressKey && stop.reviewed && !prior.reviewed ? stop : prior;
    result[priorIndex] = {
      ...prior,
      resolution: selected.resolution,
      candidates: selected.candidates,
      reviewed: prior.reviewed || stop.reviewed,
      shipments,
      street: !manifestUnit(prior.street) && manifestUnit(stop.street) ? stop.street : prior.street,
    };
  }
  return result;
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
  if (candidate.freightIqStop && candidate.city && candidate.state_code) {
    const parsed = splitStopAddress(candidate.address, candidate.city);
    if (parsed && parsed.region === normalizeManifestRegion(candidate.state_code)) {
      return {
        displayStreet: parsed.street,
        street: normalizeManifestStreet(parsed.street),
        city: parsed.city,
        region: parsed.region,
        postalCode: parsed.postal,
      };
    }
  }
  const parts = candidate.address.split(",").map((part) => part.trim());
  if (/^(?:United States(?: of America)?|USA|US|Canada)\.?$/i.test(parts[parts.length - 1] ?? ""))
    parts.pop();
  if (parts.length < 3) {
    if (!candidate.freightIqStop || !candidate.city?.trim() || !candidate.state_code?.trim())
      return;
    return {
      displayStreet: parts.join(", "),
      street: normalizeManifestStreet(parts.join(", ")),
      city: candidate.city,
      region: normalizeManifestRegion(candidate.state_code),
      postalCode: "",
    };
  }
  const trailingPart = parts.pop()!;
  const separatePostal = parts.length >= 3 &&
    /^(?:\d{5}(?:-\d{4})?|[A-Z]\d[A-Z]\s?\d[A-Z]\d)$/i.test(trailingPart);
  const regionAndPostal = separatePostal ? parts.pop() + " " + trailingPart : trailingPart;
  const postal = regionAndPostal.match(/\s+(\d{5}(?:-\d{4})?|[A-Z]\d[A-Z]\s?\d[A-Z]\d)$/i);
  const region = normalizeManifestRegion(
    postal ? regionAndPostal.slice(0, postal.index) : regionAndPostal,
  );
  const displayStreet = parts.slice(0, -1).join(", ");
  return {
    displayStreet,
    street: normalizeManifestStreet(displayStreet),
    city: parts[parts.length - 1],
    region,
    postalCode: manifestPostalCode(postal?.[1] ?? ""),
  };
}

// Optional Intel only. A different unit must never become a delivery choice here.
export function manifestSameAddressIntel(stop: ManifestStop) {
  if (stop.excluded || !stop.resolution || stop.resolution.freightIqStop || manifestNeedsReview(stop)) return [];
  const unit = manifestUnit(stop.street);
  const street = normalizeManifestStreet(stop.street).split(" unit ")[0];
  const region = normalizeManifestRegion(stop.state);
  const postal = manifestPostalCode(stop.postalCode);
  const town = manifestTown(stop.city);
  if (!unit || !street || !region) return [];

  const seen = new Set<string>();
  return stop.candidates.flatMap(candidate => {
    if (!candidate.freightIqStop || !candidate.id || seen.has(candidate.id) || !validManifestCoordinate(candidate)) return [];
    const saved = manifestCandidateAddress(candidate);
    if (!saved || saved.region !== region || saved.street.split(" unit ")[0] !== street) return [];
    const otherUnit = manifestUnit(saved.displayStreet);
    if (!otherUnit || otherUnit === unit) return [];
    if (postal && saved.postalCode ? postal !== saved.postalCode : !town || town !== manifestTown(saved.city)) return [];
    seen.add(candidate.id);
    return [{ candidate, unit: otherUnit.toUpperCase() }];
  });
}

export function manifestSavedStopComparison(stop: ManifestStop, candidate: ManifestCandidate) {
  const saved = manifestCandidateAddress(candidate);
  const makeRow = (name: string, address: string, city: string, region: string, postal: string) => {
    const unit = manifestUnit(address);
    const unitPrefix = /^(?:unit|suite|ste|apt|apartment|#)\.?\s*[a-z0-9-]+\s*,?\s*(?=\d)/i;
    const unitSuffix = /(?:\s*,\s*|\s+)(?:(?:unit|suite|ste|apt|apartment)\.?\s+|#\s*)[a-z0-9-]+\s*$/i;
    const withoutExplicitUnit = address.replace(unitPrefix, "").replace(unitSuffix, "");
    const street = unit && withoutExplicitUnit === address
      ? address.replace(/([\s,]+)[a-z]\s*$/i, "")
      : withoutExplicitUnit;
    return {
      name: name.trim(),
      street: abbreviateAddress(street),
      unit: unit.toUpperCase(),
      city: city.trim(),
      region: normalizeManifestRegion(region).toUpperCase(),
      postal: manifestPostalCode(postal),
    };
  };
  const manifest = makeRow(stop.name, stop.street, stop.city, stop.state, stop.postalCode);
  const savedStop = makeRow(candidate.name, saved?.displayStreet ?? candidate.address,
    saved?.city ?? "", saved?.region ?? "", saved?.postalCode ?? "");
  const differences = {
    name: Boolean(manifest.name && savedStop.name &&
      normalizeSavedMatchName(manifest.name) !== normalizeSavedMatchName(savedStop.name)),
    street: Boolean(saved && normalizeManifestStreet(manifest.street) !== normalizeManifestStreet(savedStop.street)),
    unit: manifest.unit !== savedStop.unit,
    city: Boolean(manifest.city && savedStop.city && manifestTown(manifest.city) !== manifestTown(savedStop.city)),
    region: Boolean(manifest.region && savedStop.region && manifest.region !== savedStop.region),
    postal: Boolean(manifest.postal && savedStop.postal && manifest.postal !== savedStop.postal),
  };
  return { manifest, savedStop, differences };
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
// A postal/locality disagreement may be offered, never automatically accepted.
// Require exact normalized street/house/unit identity and nearby address evidence.
export function manifestPossibleSavedMatch(stop: ManifestStop, candidate: ManifestCandidate): boolean {
  if (!candidate.freightIqStop || !validManifestCoordinate(candidate) ||
    manifestSameDeliveryAddress(stop, candidate, true)) return false;
  const address = manifestCandidateAddress(candidate);
  if (!/^\d/.test(normalizeManifestStreet(stop.street)) || !address ||
    address.region !== normalizeManifestRegion(stop.state) ||
    !sameStreetAddress(address.street, stop.street)) return false;
  const point = stop.candidates.find(c => !c.freightIqStop && validManifestCoordinate(c) &&
    manifestSameDeliveryAddress(stop, c));
  if (!point) return false;
  const radians = Math.PI / 180;
  const dy = (candidate.lat - point.lat) * radians, dx = (candidate.lng - point.lng) * radians;
  const h = Math.sin(dy / 2) ** 2 + Math.cos(candidate.lat * radians) *
    Math.cos(point.lat * radians) * Math.sin(dx / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.sqrt(Math.min(1, h))) <= 5000;
}
export function manifestStreetTypeDiffers(stop: ManifestStop, candidate: ManifestCandidate): boolean {
  const street = manifestCandidateAddress(candidate)?.displayStreet;
  return !!street && differsOnlyByStreetType(manifestLookupStreet(stop.street), street);
}

export function manifestDirectionChange(stop: ManifestStop, candidate: ManifestCandidate) {
  if (candidate.freightIqStop || !candidate.street || !candidate.localityVerified ||
      !candidate.state_code || normalizeManifestRegion(candidate.state_code) !== normalizeManifestRegion(stop.state) ||
      !validManifestCoordinate(candidate)) return;
  return streetDirectionChange(manifestLookupStreet(stop.street), candidate.street);
}

// A driver can explicitly choose a different direction. Keep the displayed
// route address together with the selected pin and retain the original shipment.
export function chooseManifestAddress(stop: ManifestStop, candidate: ManifestCandidate): ManifestStop {
  const change = manifestDirectionChange(stop, candidate);
  const street = (change === "different" || change === "added") && candidate.street ? candidate.street : stop.street;
  return { ...stop, street, reviewed: true, resolution: { ...candidate, driverConfirmed: true }, issue: undefined, confirmedSavedStop: undefined };
}

function directionOption(stop: ManifestStop, candidate: ManifestCandidate) {
  return candidate.directionReviewRequired && manifestDirectionChange(stop, candidate) === "different";
}

export function manifestCandidateTownNote(
  stop: ManifestStop,
  candidate: ManifestCandidate,
): string | undefined {
  if (candidate.numberReviewRequired) return "House number unverified";
  const change = manifestDirectionChange(stop, candidate);
  if (change === "different") return "Different street direction";
  if (change === "moved") return "Check direction placement";
  if (change === "missing") return "Street direction missing";
  if (change === "added") return "No direction on manifest";
  if (manifestStreetTypeDiffers(stop, candidate)) return "Street type differs";
  const differences = savedReviewReason(stop, candidate);
  if (differences) return `Verify ${differences}`;
  if (candidate.localityReviewRequired || manifestPossibleSavedMatch(stop, candidate))
    return "Town or ZIP differs";
  const address = manifestCandidateAddress(candidate);
  if (address && manifestTown(address.city) !== manifestTown(stop.city) &&
      manifestSameDeliveryAddress(stop, candidate)) return `Listed under ${address.city}`;
}
export function manifestLookupStreet(street: string): string {
  return cleanLocationSearchQuery(street);
}

export function savedReviewReason(stop: ManifestStop, candidate: ManifestCandidate) {
  if (!candidate.freightIqStop || !validManifestCoordinate(candidate)) return;
  const address = manifestCandidateAddress(candidate);
  if (!address || !stop.city.trim() || !stop.state.trim()) return;
  if (streetDirectionChange(manifestLookupStreet(stop.street), address.displayStreet) === "moved" &&
      normalizeManifestRegion(stop.state) === address.region &&
      (manifestTown(stop.city) === manifestTown(address.city) ||
        (!!stop.postalCode && manifestPostalCode(stop.postalCode) === manifestPostalCode(address.postalCode)))) return "direction placement";
  return savedAddressReview({
    street: manifestLookupStreet(stop.street), city: stop.city,
    region: normalizeManifestRegion(stop.state), postal: manifestPostalCode(stop.postalCode),
  }, {
    street: address.displayStreet, city: address.city,
    region: address.region, postal: address.postalCode,
  }, !!stop.name.trim() && manifestNamesCompatible(stop.name, candidate.name));
}

function manifestAnnotatedSavedMatch(stop: ManifestStop, candidate: ManifestCandidate): boolean {
  if (!candidate.freightIqStop || !validManifestCoordinate(candidate)) return false;
  if (savedReviewReason(stop, candidate)) return true;
  const handwritten = stop.shipments.some(shipment => shipment.addressReviewState === "handwritten_correction");
  const street = manifestLookupStreet(stop.street);
  const hasAnnotation = street !== stop.street.trim();
  const address = manifestCandidateAddress(candidate);
  if (!address || !/^\d/.test(street) || address.region !== normalizeManifestRegion(stop.state) ||
      manifestUnit(street) !== manifestUnit(address.displayStreet)) return false;
  const postal = manifestPostalCode(stop.postalCode);
  if (postal && address.postalCode && postal !== address.postalCode) return false;
  // When just one side has the known postal ZIP, allow a driver choice only.
  const postalTownAlias = (!address.postalCode || !postal) && address.region === "co" &&
    (postal || address.postalCode) === "81435" &&
    manifestTown(stop.city) === "telluride" && manifestTown(address.city) === "mountain village";
  if (!postalTownAlias && manifestTown(stop.city) !== manifestTown(address.city) &&
      (!postal || postal !== address.postalCode)) return false;
  if (postalTownAlias && sameStreetAddress(street, address.street)) return true;
  if ((handwritten || hasAnnotation) && sameStreetAddress(street, address.street, handwritten)) return true;
  const roadType = /\s+(st|rd|ave|dr|blvd|ln|ct|cir|pkwy|ter|trl|pl)$/;
  const normalizedStreet = normalizeManifestStreet(street);
  const inputBase = normalizedStreet.replace(roadType, "");
  const savedBase = address.street.replace(roadType, "");
  if ((inputBase === normalizedStreet || savedBase === address.street) &&
      normalizedStreet !== address.street && inputBase === savedBase) return true;
  const words = new Set(manifestNameWords(stop.name).filter(word => word.length >= 3));
  const common = new Set(manifestNameWords(candidate.name).filter(word => words.has(word)));
  const [house, firstStreetWord] = normalizeManifestStreet(street).split(" ");
  const [savedHouse, savedFirstStreetWord] = address.street.split(" ");
  const point = stop.candidates.find(c => !c.freightIqStop && validManifestCoordinate(c));
  // A shared house number, street prefix, business words and nearby map point
  // can support a confirmation even when one street spelling contains extra words.
  if (point && house === savedHouse && firstStreetWord?.length >= 4 && firstStreetWord === savedFirstStreetWord &&
      common.size >= 2) {
    const latitudeMeters = (candidate.lat - point.lat) * 111320;
    const longitudeMeters = (candidate.lng - point.lng) * 111320 * Math.cos(point.lat * Math.PI / 180);
    const inputType = normalizedStreet.match(roadType)?.[1];
    const savedType = address.street.match(roadType)?.[1];
    if ((!inputType || !savedType || inputType === savedType) && Math.hypot(latitudeMeters, longitudeMeters) <= 300 &&
        !manifestSameDeliveryAddress(stop, candidate, true)) return true;
  }
  if (!handwritten) return false;
  const suffix = address.street.match(/\s+(st|rd|ave|dr|blvd|ln|ct|cir|pkwy|ter|trl|pl)$/)?.[1];
  return sameGeocodedStreet(street, address.street) ||
    (!!suffix && sameStreetAddress(`${street} ${suffix}`, address.street));
}

export function manifestSavedStopQueries(stop: ManifestStop): string[] {
  // Search without street-type/unit spelling first; final delivery matching still
  // checks the full address and unit before linking a saved stop.
  const street = normalizeManifestStreet(manifestLookupStreet(stop.street)).replace(/\s+unit\s+.*$/, "");
  const prefix = street.replace(
    /\s+(?:st|rd|ave|dr|blvd|ln|ct|cir|pkwy|hwy|ter|trl|pl|fwy|expy|tpke|sq|cres|aly)(?:\s+([nsew]))?$/,
    (_, direction: string) => (direction ? ` ${direction}` : ""),
  );
  const [house, firstStreetWord, nextStreetWord] = prefix.split(" ");
  const shortPrefix = /^\d+[a-z]?$/.test(house) && firstStreetWord?.length >= 4 && nextStreetWord
    ? `${house} ${firstStreetWord}` : "";
  return [
    ...new Set(
      [prefix, stop.street, normalizeManifestName(stop.name), shortPrefix]
        .map((query) => query.trim().toLowerCase())
        .filter((query) => query.length >= 2),
    ),
  ];
}
export function manifestChoicesForStop(stop: ManifestStop): ManifestCandidate[] {
  if (manifestNeedsReview(stop)) {
    if (!manifestCanLookUpLocation(stop)) return [];
    // Only readable street lines qualify. A driver must still confirm any uncertain photo.
    const exactSavedAddressOnly = !manifestHasConfidentAddress(stop);
    const words = manifestNameWords(stop.name);
    const name = words.join(" ");
    const lastWord = words[words.length - 1];
    const addressOnly: ManifestCandidate[] = [];
    const choices = manifestLocationChoices(stop.candidates.filter(candidate => {
      if (savedReviewReason(stop, candidate) || (!exactSavedAddressOnly && manifestAnnotatedSavedMatch(stop, candidate))) return true;
      if (!candidate.freightIqStop || !validManifestCoordinate(candidate) || !manifestSameDeliveryAddress(stop, candidate) ||
          manifestUnit(stop.street) !== manifestUnit(manifestCandidateAddress(candidate)?.displayStreet ?? ""))
        return false;
      addressOnly.push(candidate);
      return exactSavedAddressOnly || manifestNamesCompatible(stop.name, candidate.name) ||
        (words.length >= 3 && lastWord.length >= 5 && manifestNameWords(candidate.name).join(" ").startsWith(name));
    }));
    // Keep other tenants at the same address visible behind the stronger choices.
    return manifestLocationChoices([...choices, ...addressOnly, ...stop.candidates.filter(candidate =>
      !candidate.freightIqStop && validManifestCoordinate(candidate) && (manifestSameDeliveryAddress(stop, candidate) || directionOption(stop, candidate))
    )]);
  }
  const choices = manifestLocationChoices(
    stop.candidates.filter((candidate) => directionOption(stop, candidate) || manifestAnnotatedSavedMatch(stop, candidate) || manifestSameDeliveryAddress(stop, candidate, true) || manifestPossibleSavedMatch(stop, candidate) ||
      (candidate.freightIqStop && manifestNamesCompatible(stop.name, candidate.name) && manifestIncompleteBusinessMatch(stop, candidate))),
  );
  const saved = choices.filter((candidate) => candidate.freightIqStop);
  return saved.length && selectManifestMatch(stop, saved) ? saved : choices;
}
// Only simplify the review list. Keep provider results in the draft for rechecks.
export function manifestReviewChoices(stop: ManifestStop): ManifestCandidate[] {
  const choices = manifestChoicesForStop(stop);
  const saved = choices.filter(c => c.freightIqStop).map(pin => ({ pin, address: manifestCandidateAddress(pin) }));
  if (!saved.length) return choices;
  // The same building can house different businesses. Keep the independent
  // address visible even when a saved entrance has identical coordinates.
  if (saved.some(({ pin }) => !manifestNamesCompatible(stop.name, pin.name))) {
    if (choices.length !== 1 || manifestNeedsReview(stop) || manifestNameNeedsReview(stop)) return choices;
    const { pin, address } = saved[0];
    // Without a map result, offer only an unambiguous exact address. Never
    // transfer the tenant's identity or imply a separate lookup succeeded.
    if (!address || !validManifestCoordinate(pin) || !/^\d/.test(address.street) ||
        address.street !== normalizeManifestStreet(stop.street) ||
        manifestTown(address.city) !== manifestTown(stop.city) ||
        address.region !== normalizeManifestRegion(stop.state) ||
        (stop.postalCode && manifestPostalCode(address.postalCode) !== manifestPostalCode(stop.postalCode)) ||
        manifestCandidateTownNote(stop, pin)) return choices;
    return [...choices, {
      id: `location:${stop.id}`, name: "", address: manifestAddress(stop),
      lat: pin.lat, lng: pin.lng, freightIqStop: false, locationOnly: true,
    }];
  }
  return choices.filter(candidate => {
    if (candidate.freightIqStop) return true;
    const address = manifestCandidateAddress(candidate);
    if (!address?.street || !address.city || !address.region) return true;
    return !saved.some(({ pin, address: other }) => {
      if (!other || other.street !== address.street || other.region !== address.region) return false;
      if (manifestTown(other.city) === manifestTown(address.city))
        return !other.postalCode || !address.postalCode || other.postalCode === address.postalCode;
      // Different mailing towns can describe the same building. Require both
      // postal codes and nearby pins before hiding the generic address.
      if (!other.postalCode || other.postalCode !== address.postalCode ||
          !/^\d+\S* /.test(address.street) || !validManifestCoordinate(pin) || !validManifestCoordinate(candidate)) return false;
      const meters = Math.hypot(pin.lat - candidate.lat,
        (pin.lng - candidate.lng) * Math.cos(pin.lat * Math.PI / 180)) * 111320;
      return meters <= 100;
    });
  });
}

export function manifestChoiceAddress(candidate: ManifestCandidate): string {
  const address = manifestCandidateAddress(candidate);
  const compact = displayRouteEndpointAddress(candidate.address);
  if (!address || !address.city) return compact;
  const boundary = compact.toLowerCase().lastIndexOf(`, ${address.city.toLowerCase()},`);
  return boundary < 0 ? compact : compact.slice(0, boundary) + "\n" + compact.slice(boundary + 2);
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
        (candidate.freightIqStop === prior.freightIqStop && (!candidate.freightIqStop || prior.id === candidate.id)),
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
    keepSeparate: true,
    confirmedSavedStop: undefined,
  }));
}
export function mergeManifestStops(left: ManifestStop, right: ManifestStop): ManifestStop {
  // A merge confirms shipment grouping only. Keep shared suggestions, never a selection.
  const sameAddress = !left.resolution && !right.resolution &&
    [left, right].every(stop => stop.street.trim() && stop.city.trim() && stop.state.trim()) &&
    manifestUnit(left.street) === manifestUnit(right.street) &&
    normalizeManifestAddress(manifestAddress(left)) === normalizeManifestAddress(manifestAddress(right));
  const rightChoices = sameAddress ? manifestReviewChoices(right) : [];
  const candidates = rightChoices.length ? manifestReviewChoices(left).filter(candidate =>
    candidate.freightIqStop && candidate.id && rightChoices.some(other =>
      other.freightIqStop && other.id === candidate.id)
  ) : [];
  return {
    ...left,
    shipments: [...left.shipments, ...right.shipments],
    reviewed: false,
    resolution: undefined,
    candidates,
    issue: candidates.length ? undefined : "Check the combined delivery, then find its location.",
    confirmedSavedStop: undefined,
  };
}
export function mergeSelectedManifestStops(stops: ManifestStop[], sourceId: string, targetId: string): ManifestStop[] {
  const source = stops.find(stop => stop.id === sourceId);
  const target = stops.find(stop => stop.id === targetId);
  if (sourceId === targetId || !source || !target || source.excluded || target.excluded)
    throw new Error("Choose two included deliveries to merge.");
  const merged = mergeManifestStops(source, target);
  return stops.filter(stop => stop.id !== targetId).map(stop => stop.id === sourceId ? merged : stop);
}

// Review guidance and the final save must agree, including after a saved stop changes.
export function manifestStopNeedsAttention(stop: ManifestStop): boolean {
  const resolution = stop.resolution;
  if (!resolution || manifestNeedsReview(stop)) return true;
  if (!resolution.freightIqStop) return false;
  // An old candidate with the same ID must not validate a different delivery.
  const saved = stop.candidates.find(c => c.freightIqStop && c.id === resolution.id);
  if (saved && (saved.name !== resolution.name || saved.address !== resolution.address)) return true;
  return selectManifestMatch(stop, [...stop.candidates, resolution])?.id !== resolution.id;
}

export function manifestStopStatus(stop: ManifestStop, choices: ManifestCandidate[], pending: boolean): { tone: "muted" | "ready" | "review" | "error"; label: string } {
  if (stop.excluded) return { tone: "muted", label: "Removed" };
  if (pending) return { tone: "muted", label: "Looking for a match…" };
  if (!manifestStopNeedsAttention(stop)) {
    return { tone: "ready", label: stop.resolution?.freightIqStop ? "✓ Saved FreightIQ stop" : "✓ Address located" };
  }
  if (choices.some(c => c.freightIqStop)) return { tone: "review", label: "Confirm saved stop" };
  if (choices.some(c => manifestStreetTypeDiffers(stop, c))) return { tone: "review", label: "Check street type" };
  if (choices.length) return { tone: "review", label: "Confirm address" };
  if (manifestNeedsReview(stop) || stop.resolution) return { tone: "review", label: "Check stop details" };
  if (stop.issue?.includes("lookup failed")) return { tone: "review", label: "Retry address lookup" };
  return { tone: "error", label: "Address not found · Edit address" };
}

export function manifestChoiceReason(stop: ManifestStop, candidate: ManifestCandidate) {
  const warning = manifestCandidateTownNote(stop, candidate);
  if (!candidate.freightIqStop) return warning;
  const { manifest, savedStop, differences } = manifestSavedStopComparison(stop, candidate);
  const reasons = [];
  if (differences.name) reasons.push("The business names differ. Only use this stop if it’s the same delivery.");
  if (differences.unit) {
    reasons.push(manifest.unit && savedStop.unit
      ? `Your manifest lists Unit ${manifest.unit}. This stop lists Unit ${savedStop.unit}.`
      : manifest.unit ? `Your manifest lists Unit ${manifest.unit}. This stop has no unit listed.`
        : `This stop lists Unit ${savedStop.unit}. Your manifest has no unit listed.`);
  }
  if (warning && !(warning === "Verify unit" && differences.unit)) reasons.push(warning);
  return reasons.join(" ") || "Check the name and address before using this stop.";
}
