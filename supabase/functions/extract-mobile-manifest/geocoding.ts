import { alternateNumberedStreet, cleanLocationSearchQuery, directionalSearchStreet, differsOnlyByStreetType, normalizeStreet, omittedStreetType, sameGeocodedStreet, sameStreetAddress, savedAddressReview, slightWordTypo, streetDirectionChange, streetTypeParts } from "../_shared/address-identity.ts";

type Address = { street: string; city: string; state: string; postalCode: string };
type Dependencies = { fetch: typeof fetch; token: string; signal: AbortSignal; reserve: () => Promise<boolean> };
type Feature = { properties?: Record<string, any>; geometry?: { coordinates?: number[] } };
export type GeocodedCandidate = {
  id: string; name: string; address: string; street: string; city: string;
  state_code: string; country_code: string; postal_code: string;
  lat: number; lng: number; freightIqStop: false; localityVerified: true;
  localityReviewRequired?: true;
  directionReviewRequired?: true;
  numberReviewRequired?: true;
};
const text = (value: unknown) => typeof value === "string" ? value.trim() : "";
// Only one word may differ by one edit. Preserve distinct town qualifiers.
function minorTownSpelling(input: string, result: string): boolean {
  const words = (value: string) => value.trim().toLowerCase().split(/\s+/);
  const left = words(input), right = words(result);
  if (left.length !== right.length) return false;
  const changes = left.filter((word, index) => word !== right[index]);
  return changes.length === 1 && left.every((word, index) => slightWordTypo(word, right[index]));
}

const coordinate = (f: Feature) => {
  const c = f.properties?.coordinates;
  return typeof c?.latitude === "number" && Number.isFinite(c.latitude) && Math.abs(c.latitude) <= 90 &&
    typeof c?.longitude === "number" && Number.isFinite(c.longitude) && Math.abs(c.longitude) <= 180
    ? { lat: c.latitude as number, lng: c.longitude as number } : undefined;
};
const distance = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const r = Math.PI / 180;
  return 6371000 * 2 * Math.asin(Math.sqrt(Math.sin((a.lat - b.lat) * r / 2) ** 2 +
    Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((a.lng - b.lng) * r / 2) ** 2));
};
const usHighwayStates = `Alabama:AL|Alaska:AK|Arizona:AZ|Arkansas:AR|California:CA|Colorado:CO|Connecticut:CT|Delaware:DE|District of Columbia:DC|Florida:FL|Georgia:GA|Hawaii:HI|Idaho:ID|Illinois:IL|Indiana:IN|Iowa:IA|Kansas:KS|Kentucky:KY|Louisiana:LA|Maine:ME|Maryland:MD|Massachusetts:MA|Michigan:MI|Minnesota:MN|Mississippi:MS|Missouri:MO|Montana:MT|Nebraska:NE|Nevada:NV|New Hampshire:NH|New Jersey:NJ|New Mexico:NM|New York:NY|North Carolina:NC|North Dakota:ND|Ohio:OH|Oklahoma:OK|Oregon:OR|Pennsylvania:PA|Rhode Island:RI|South Carolina:SC|South Dakota:SD|Tennessee:TN|Texas:TX|Utah:UT|Vermont:VT|Virginia:VA|Washington:WA|West Virginia:WV|Wisconsin:WI|Wyoming:WY`.split("|").map(pair => pair.split(":"));

function numberedHighway(street: string, region: string) {
  const state = usHighwayStates.find(([name, code]) =>
    [name.toLowerCase(), code.toLowerCase()].includes(region.trim().toLowerCase()));
  if (!state) return;
  const [name, code] = state;
  const [base, ...unit] = normalizeStreet(street).split(" unit ");
  const match = base.match(/^(\d+[a-z]?) (.+?) (\d+[a-z]?)(?: (n|s|e|w|ne|nw|se|sw))?$/);
  if (!match) return;
  const [, house, label, number, direction = ""] = match;
  const stateName = normalizeStreet(name);
  const stateCode = code.toLowerCase();
  let family: string;
  if (/^(?:us|u s|united states)(?: hwy| rte)?$/.test(label)) family = "US Highway";
  else if (/^(?:i|interstate)(?: hwy| rte)?$/.test(label)) family = "Interstate";
  else if (/^(?:cr|county (?:rd|hwy|rte))$/.test(label)) family = "County Road";
  else if (["sh", "sr", "state hwy", "state rte", "hwy", "rte", stateCode, stateName,
    stateCode + " hwy", stateCode + " rte", stateName + " hwy", stateName + " rte"].includes(label)) {
    family = name + " Highway";
  } else return;
  // The expanded state name is a retry hint only. An unqualified highway
  // number does not tell us which system owns it.
  const generic = label === "hwy" || label === "rte";
  return { house, family, generic, number, direction, unit: unit.join(" unit "),
    expanded: [house, family, number, direction, ...unit.flatMap(value => ["unit", value])].filter(Boolean).join(" ") };
}

export async function geocodeManifestAddress(a: Address, deps: Dependencies) {
  a = { ...a, street: cleanLocationSearchQuery(a.street) };
  const postal = a.postalCode.trim().toUpperCase();
  const usRegions = new Set("AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY PR VI GU AS MP".split(" "));
  const caRegions = new Set("AB BC MB NB NL NS NT NU ON PE QC SK YT".split(" "));
  const country = usRegions.has(a.state.trim().toUpperCase()) ? "US" : caRegions.has(a.state.trim().toUpperCase()) ? "CA" : /^\d{5}(?:-\d{4})?$/.test(postal) ? "US" : /^[A-Z]\d[A-Z]\s?\d[A-Z]\d$/.test(postal) ? "CA" : "";
  const regionLabelMatches = (p: Record<string, any>) => {
    const region = p.context?.region;
    return text(region?.region_code).toLowerCase() === a.state.toLowerCase() ||
      text(region?.name).toLowerCase() === a.state.toLowerCase();
  };
  const regionMatches = (p: Record<string, any>) => regionLabelMatches(p) || p.match_code?.region === "matched";
  const countryMatches = (p: Record<string, any>) => !country || text(p.context?.country?.country_code).toUpperCase() === country;
  async function request(params: Record<string, string>): Promise<Feature[]> {
    if (deps.signal.aborted) throw new Error("aborted");
    if (!(await deps.reserve())) throw new Error("geocode_quota");
    const url = new URL("https://api.mapbox.com/search/geocode/v6/forward");
    for (const [key, value] of Object.entries({ permanent: "true", autocomplete: "false", limit: "5", access_token: deps.token, country, ...params }))
      if (value) url.searchParams.set(key, value);
    const result = await deps.fetch(url, { signal: deps.signal });
    if (!result.ok) throw new Error("geocode_provider");
    const data = await result.json();
    return Array.isArray(data.features) ? data.features.slice(0, 5) : [];
  }
  const lookupPostal = country === "US" ? postal.replace(/^(\d{5})-\d{4}$/, "$1") : postal;
  const structured = { address_line1: a.street, place: a.city, region: a.state, postcode: lookupPostal, types: "address,secondary_address" };
  const highway = country === "US" ? numberedHighway(a.street, a.state) : undefined;
  const requestedStreet = normalizeStreet(a.street);
  const [building, requestedUnit, extraUnit] = requestedStreet.split(" unit ");
  const streetType = requestedStreet.match(/^(\d+\S* .+ )(?:(st)|(ave))( unit .+)?$/);
  const alternateStreetType = streetType
    ? streetType[1] + (streetType[2] ? "ave" : "st") + (streetType[4] ?? "")
    : undefined;
  const initialFeatures = await request(structured);
  let features = initialFeatures;
  let postalCenter: { lat: number; lng: number } | undefined;
  function sameLocalityLabel(p: Record<string, any>) {
    const zip = text(p.context?.postcode?.name).toUpperCase().replace(/\s/g, "");
    return !!a.city.trim() && text(p.context?.place?.name).toLowerCase() === a.city.trim().toLowerCase() &&
      (!postal || (country === "US" ? zip.split("-")[0] : zip) === lookupPostal.replace(/\s/g, ""));
  }
  function core(f: Feature, correction?: "suggestion" | "retry" | "direction") {
    const p = f.properties, point = coordinate(f);
    if (!p || !point || !["address", "secondary_address"].includes(p.feature_type) ||
      !regionMatches(p) || !countryMatches(p) || !text(p.full_address)) return;
    const base = text(p.context?.address?.name) || text(p.name);
    const unit = text(p.context?.secondary_address?.identifier);
    const street = unit ? `${base} unit ${unit}` : base;
    const mappedHighway = highway ? numberedHighway(street, a.state) : undefined;
    const sameHighway = highway && mappedHighway && highway.house === mappedHighway.house &&
      (highway.generic || mappedHighway.generic || highway.family === mappedHighway.family) &&
      highway.number === mappedHighway.number &&
      (!highway.direction || !mappedHighway.direction || highway.direction === mappedHighway.direction) &&
      (!highway.unit || !mappedHighway.unit || highway.unit === mappedHighway.unit);
    if (correction === "direction") {
      if (highway || streetDirectionChange(a.street, street) !== "different" ||
          p.match_code?.place !== "matched" || (postal && p.match_code?.postcode !== "matched")) return;
    } else if (correction) {
      // Require the same house, direction, street name and unit for a suffix correction.
      if (!differsOnlyByStreetType(a.street, street) || p.match_code?.place !== "matched" ||
          (postal && p.match_code?.postcode !== "matched")) return;
      // The original lookup may already return the right building under another road type.
      // Require precise local evidence for these suggestions. Keep the St/Ave retry below.
      if (correction === "retry" && normalizeStreet(street) !== alternateStreetType) return;
      if (correction === "suggestion" &&
          (!["rooftop", "parcel", "point"].includes(p.coordinates?.accuracy) &&
           !(p.coordinates?.accuracy === "interpolated" && sameLocalityLabel(p) &&
             normalizeStreet(text(p.full_address).split(",")[0]) === normalizeStreet(street)) ||
           !["exact", "high", "medium"].includes(p.match_code?.confidence))) return;
    } else if (highway ? !sameHighway : !sameGeocodedStreet(a.street, street)) return;
    // Missing metadata alone must not hide a complete local address. Never
    // combine an unverified number with a typo, unit change or locality guess.
    const numberReviewRequired = p.match_code?.address_number !== "matched";
    if (numberReviewRequired) {
      const normalized = normalizeStreet(a.street);
      if (correction || !/^\d+[a-z]? /.test(normalized) ||
          ![undefined, null, "inferred"].includes(p.match_code?.address_number) ||
          (normalized !== normalizeStreet(street) && streetDirectionChange(a.street, street) !== "moved") ||
          normalizeStreet(text(p.full_address).split(",")[0]) !== normalizeStreet(street) ||
          !sameLocalityLabel(p) || p.match_code?.place !== "matched" ||
          (postal && p.match_code?.postcode !== "matched")) return;
    }
    // Keep the verified input alias for existing app builds' street check.
    // The display address still uses the provider's full address.
    const highwayAlias = !!(highway && mappedHighway && (highway.generic !== mappedHighway.generic));
    const suffixAlias = !highway && omittedStreetType(a.street, street);
    // A building pin can locate a delivery without verifying the manifest unit.
    // Compare the original provider labels before any highway alias substitution.
    const [labelStreet, labelCity] = text(p.full_address).split(",");
    const buildingOnly = !!requestedUnit && extraUnit === undefined && p.feature_type === "address" &&
      !p.context?.secondary_address && normalizeStreet(street) === building &&
      (!text(p.name) || normalizeStreet(text(p.name)) === building) && regionLabelMatches(p) &&
      normalizeStreet(labelStreet) === building && text(labelCity).toLowerCase() === a.city.trim().toLowerCase() &&
      sameLocalityLabel(p) && p.match_code?.street === "matched" && p.match_code?.place === "matched" &&
      (!postal || p.match_code?.postcode === "matched");
    const qualifiersAgree = !highway || buildingOnly ||
      (mappedHighway?.direction === highway.direction && mappedHighway?.unit === highway.unit);
    return { p, point, numberReviewRequired, buildingOnly, highwayAlias, suffixAlias, qualifiersAgree,
      street: sameHighway || (correction && correction !== "direction") ? a.street : street,
      identityStreet: mappedHighway && !mappedHighway.generic ? mappedHighway.expanded : street };
  }
  function local(f: Feature) {
    const c = core(f);
    return c && (c.p.match_code?.place === "matched" ||
      (!!postal && c.p.match_code?.postcode === "matched") ||
      (!!postal && sameLocalityLabel(c.p)) ||
      (postalCenter && distance(c.point, postalCenter) <= 25000)) ? c : undefined;
  }
  if (!features.some(local) && highway &&
      highway.expanded.toLowerCase() !== a.street.trim().toLowerCase()) {
    features = [...features, ...await request({ ...structured, address_line1: highway.expanded })];
  }
  const alternate = alternateNumberedStreet(a.street);
  if (!features.some(local) && alternate !== a.street) {
    features = [...features, ...await request({ ...structured, address_line1: alternate })];
  }
  // Postal towns/ZIPs can straddle delivery localities. Verify the supplied postal
  // area before accepting a precise neighboring address, never an arbitrary distant result.
  if (!features.some(local) && country && postal) {
    const areas = await request({ postcode: lookupPostal, region: a.state, types: "postcode" });
    const area = areas.find(f => f.properties?.feature_type === "postcode" &&
      regionMatches(f.properties) && countryMatches(f.properties) &&
      text(f.properties.context?.postcode?.name ?? f.properties.name).replace(/\s/g, "").slice(0, country === "US" ? 5 : undefined) === postal.replace(/\s/g, "").slice(0, country === "US" ? 5 : undefined));
    if (area) postalCenter = coordinate(area);
  }
  let triedFreeText = false;
  const localHits = features.map(local).filter(c => c !== undefined);
  const incompleteDirection = !highway && localHits.length > 0 &&
    localHits.every(c => streetDirectionChange(a.street, c.street) === "missing");
  if (!localHits.length || incompleteDirection) {
    // Use the same missing-direction discovery fallback as regular address search.
    // Keep house number, street name and original unit in the final identity checks.
    const base = normalizeStreet(a.street).split(" unit ")[0];
    const fallback = directionalSearchStreet(base);
    if (fallback !== normalizeStreet(a.street)) {
      const params: Record<string, string> = { q: [fallback, a.city, a.state, lookupPostal].filter(Boolean).join(", "), types: "address,secondary_address" };
      if (postalCenter) {
        params.proximity = `${postalCenter.lng},${postalCenter.lat}`;
        const dLat = 25000 / 111320, dLng = dLat / Math.max(.1, Math.cos(postalCenter.lat * Math.PI / 180));
        params.bbox = [Math.max(-180, postalCenter.lng-dLng), Math.max(-90, postalCenter.lat-dLat), Math.min(180, postalCenter.lng+dLng), Math.min(90, postalCenter.lat+dLat)].join(",");
      }
      triedFreeText = true;
      try {
        features = [...features, ...await request(params)];
      } catch (error) {
        // Optional discovery must not lose an existing reviewable address.
        if (!incompleteDirection || deps.signal.aborted) throw error;
      }
    }
  }
  const hasLocal = features.some(local);
  let correction: "suggestion" | "retry" | undefined;
  if (!hasLocal && features.some(f => core(f, "suggestion"))) {
    correction = "suggestion";
  } else if (!hasLocal && alternateStreetType) {
    correction = "retry";
    features = await request({ ...structured, address_line1: alternateStreetType });
  } else if (!hasLocal && !highway) {
    const parts = streetTypeParts(a.street);
    if (parts && !parts.unit) {
      // Same bounded street-only retry as map search, with structured locality.
      features = await request({ ...structured, address_line1: parts.base });
      if (!features.some(local)) correction = "suggestion";
    }
  }
  const candidates: GeocodedCandidate[] = [], preciseIds: string[] = [];
  const candidateStreets: string[] = [];
  const hits = features.map(f => correction ? core(f, correction) : local(f)).filter(c => c !== undefined);
  // A structured lookup can miss an address returned by a text search.
  // One final locality-qualified query, only on a miss. Never auto-use its pin.
  const textRecovery = !hits.length && !triedFreeText && /^\d/.test(a.street);
  if (textRecovery) {
    const q = [a.street, a.city, a.state, lookupPostal].filter(Boolean).join(", ");
    try {
      features = await request({ q, types: "address,secondary_address" });
      for (const feature of features) {
        const hit = local(feature) ?? core(feature, "suggestion");
        if (hit) hits.push(hit);
      }
      correction = undefined;
    } catch (error) {
      if (deps.signal.aborted || !postalCenter) throw error;
    }
  }
  // A different direction is a driver choice only alongside the requested
  // direction. It cannot satisfy the initial lookup or become the default.
  if (!correction && !highway && hits.some(c => !c.numberReviewRequired && streetDirectionChange(a.street, c.street) === "moved")) {
    for (const f of features) {
      const other = core(f, "direction");
      if (other) hits.push(other);
    }
  }
  // Preserve alternatives but put the requested direction ahead of a bare street.
  if (!highway) hits.sort((aHit, bHit) =>
    Number(streetDirectionChange(a.street, aHit.street) === "missing") -
    Number(streetDirectionChange(a.street, bHit.street) === "missing"));
  for (const c of hits) {
    const { p, point, street, identityStreet } = c;
    // Only relax the town flag for one precise, otherwise exact US address.
    // Keep all fallback searches, street corrections and directional changes reviewable.
    const match = p.match_code;
    const precisePoint = ["rooftop", "parcel", "point"].includes(p.coordinates?.accuracy) &&
      ["exact", "high", "medium"].includes(match?.confidence);
    const townTypo = match?.place === "unmatched" && hits.length === 1 &&
      !correction && !textRecovery && !highway && country === "US" && precisePoint &&
      initialFeatures.some(f => f.properties === p) &&
      /^\d{5}$/.test(lookupPostal) && match.postcode === "matched" &&
      text(p.context?.postcode?.name).replace(/^(\d{5})-\d{4}$/, "$1") === lookupPostal &&
      regionLabelMatches(p) && match.region !== "unmatched" && match.country !== "unmatched" &&
      match.address_number === "matched" && match.street === "matched" &&
      /^\d/.test(requestedStreet) && requestedStreet === normalizeStreet(street) &&
      minorTownSpelling(a.city, text(p.context?.place?.name));
    const localityReviewRequired = (match?.place === "unmatched" && !townTypo) ||
      (!!postal && match?.postcode === "unmatched") ||
      (!!postal && match?.place !== "matched" && match?.postcode !== "matched");
    const streetKey = normalizeStreet(identityStreet);
    if (candidates.some((prior, index) => candidateStreets[index] === streetKey && distance(prior, point) < 20)) continue;
    if (candidates.length >= 5) break;
    const id = `geocode:${text(p.mapbox_id) || candidates.length}`;
    if (candidates.some(prior => prior.id === id)) continue;
    const directionChange = !highway && streetDirectionChange(a.street, street);
    candidateStreets.push(streetKey);
    candidates.push({ id, name: p.full_address, address: p.full_address, street,
      city: text(p.context?.place?.name), state_code: text(p.context?.region?.region_code) || a.state,
      country_code: text(p.context?.country?.country_code).toUpperCase(), postal_code: text(p.context?.postcode?.name),
      ...(c.numberReviewRequired ? { numberReviewRequired: true as const } : {}),
      ...(directionChange ? { directionReviewRequired: true as const } : {}),
      ...(localityReviewRequired ? { localityReviewRequired: true } : {}),
      ...point, freightIqStop: false, localityVerified: true });
    if (directionChange || c.numberReviewRequired || textRecovery) continue;
    const locality = { city: a.city, region: a.state, postal };
    // Require actual agreeing locality fields for newly accepted labels.
    const resultZip = text(p.context?.postcode?.name).split("-")[0];
    const region = p.context?.region;
    const verifiedAlias = (c.highwayAlias || c.suffixAlias) && c.qualifiersAgree &&
      (!highway || highway.generic) &&
      ["high", "exact"].includes(p.match_code?.confidence) &&
      p.match_code?.street === "matched" && p.match_code?.place === "matched" &&
      text(p.context?.place?.name).toLowerCase() === a.city.trim().toLowerCase() &&
      (text(region?.region_code).toLowerCase() === a.state.trim().toLowerCase() ||
        text(region?.name).toLowerCase() === a.state.trim().toLowerCase()) &&
      (!postal || (p.match_code?.postcode === "matched" && lookupPostal === resultZip));

    const streetChange = !highway && savedAddressReview({ ...locality, street: a.street }, { ...locality, street });
    const streetTypo = sameStreetAddress(a.street, street, true) && !sameStreetAddress(a.street, street);
    const compatible = c.highwayAlias || c.suffixAlias ? verifiedAlias : (!streetChange || c.buildingOnly) && !streetTypo;
    if (!correction && !localityReviewRequired && compatible && c.qualifiersAgree && precisePoint) preciseIds.push(id);
  }
  if (candidates.length !== 1) preciseIds.length = 0;
  return { candidates, ...(!candidates.length && postalCenter ? { searchCenter: postalCenter } : {}), precise: preciseIds.length === 1, autoCandidateId: preciseIds.length === 1 ? preciseIds[0] : null };
}
