import { alternateNumberedStreet, cleanLocationSearchQuery, differsOnlyByStreetType, normalizeStreet, omittedStreetType, sameGeocodedStreet, sameStreetAddress, savedAddressReview, streetTypeParts } from "../_shared/address-identity.ts";

type Address = { street: string; city: string; state: string; postalCode: string };
type Dependencies = { fetch: typeof fetch; token: string; signal: AbortSignal; reserve: () => Promise<boolean> };
type Feature = { properties?: Record<string, any>; geometry?: { coordinates?: number[] } };
export type GeocodedCandidate = {
  id: string; name: string; address: string; street: string; city: string;
  state_code: string; country_code: string; postal_code: string;
  lat: number; lng: number; freightIqStop: false; localityVerified: true;
  localityReviewRequired?: true;
};
const text = (value: unknown) => typeof value === "string" ? value.trim() : "";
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
  const regionMatches = (p: Record<string, any>) => {
    const region = p.context?.region;
    return text(region?.region_code).toLowerCase() === a.state.toLowerCase() ||
      text(region?.name).toLowerCase() === a.state.toLowerCase() || p.match_code?.region === "matched";
  };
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
  const streetType = normalizeStreet(a.street).match(/^(\d+\S* .+ )(?:(st)|(ave))( unit .+)?$/);
  const alternateStreetType = streetType
    ? streetType[1] + (streetType[2] ? "ave" : "st") + (streetType[4] ?? "")
    : undefined;
  let features = await request(structured);
  let postalCenter: { lat: number; lng: number } | undefined;
  function core(f: Feature, correction?: "suggestion" | "retry") {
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
    if (correction) {
      // Require the same house, direction, street name and unit for a suffix correction.
      if (!differsOnlyByStreetType(a.street, street) || p.match_code?.place !== "matched" ||
          (postal && p.match_code?.postcode !== "matched")) return;
      // The original lookup may already return the right building under another road type.
      // Require precise local evidence for these suggestions. Keep the St/Ave retry below.
      if (correction === "retry" && normalizeStreet(street) !== alternateStreetType) return;
      if (correction === "suggestion" &&
          (!["rooftop", "parcel", "point"].includes(p.coordinates?.accuracy) ||
           !["exact", "high", "medium"].includes(p.match_code?.confidence))) return;
    } else if (highway ? !sameHighway : !sameGeocodedStreet(a.street, street)) return;
    // A supplied house number must be present and match; never accept a street centroid.
    if (p.match_code?.address_number !== "matched") return;
    // Keep the verified input alias for existing app builds' street check.
    // The display address still uses the provider's full address.
    const highwayAlias = !!(highway && mappedHighway && (highway.generic !== mappedHighway.generic));
    const suffixAlias = !highway && omittedStreetType(a.street, street);
    const qualifiersAgree = !highway || (mappedHighway?.direction === highway.direction && mappedHighway?.unit === highway.unit);
    return { p, point, highwayAlias, suffixAlias, qualifiersAgree,
      street: sameHighway || correction ? a.street : street,
      identityStreet: mappedHighway && !mappedHighway.generic ? mappedHighway.expanded : street };
  }
  function local(f: Feature) {
    const c = core(f);
    return c && (c.p.match_code?.place === "matched" ||
      (!!postal && c.p.match_code?.postcode === "matched") ||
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
  if (!features.some(local)) {
    // Use the same missing-direction discovery fallback as regular address search.
    // Keep house number, street name and original unit in the final identity checks.
    const base = normalizeStreet(a.street).split(" unit ")[0];
    const fallback = base.replace(/^(\S+)\s+(?:n|s|e|w|ne|nw|se|sw)\s+/, "$1 ");
    if (fallback !== normalizeStreet(a.street)) {
      const params: Record<string, string> = { q: [fallback, a.city, a.state, postal].filter(Boolean).join(", "), types: "address,secondary_address" };
      if (postalCenter) {
        params.proximity = `${postalCenter.lng},${postalCenter.lat}`;
        const dLat = 25000 / 111320, dLng = dLat / Math.max(.1, Math.cos(postalCenter.lat * Math.PI / 180));
        params.bbox = [Math.max(-180, postalCenter.lng-dLng), Math.max(-90, postalCenter.lat-dLat), Math.min(180, postalCenter.lng+dLng), Math.min(90, postalCenter.lat+dLat)].join(",");
      }
      features = [...features, ...await request(params)];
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
  for (const feature of features) {
    const c = correction ? core(feature, correction) : local(feature);
    if (!c) continue;
    const { p, point, street, identityStreet } = c;
    // A conflicting locality needs a choice even if another component agrees.
    const localityReviewRequired = p.match_code?.place === "unmatched" ||
      (!!postal && p.match_code?.postcode === "unmatched") ||
      (!!postal && p.match_code?.place !== "matched" && p.match_code?.postcode !== "matched");
    const streetKey = normalizeStreet(identityStreet);
    if (candidates.some((prior, index) => candidateStreets[index] === streetKey && distance(prior, point) < 20)) continue;
    if (candidates.length >= 5) break;
    const id = `geocode:${text(p.mapbox_id) || candidates.length}`;
    candidateStreets.push(streetKey);
    candidates.push({ id, name: p.full_address, address: p.full_address, street,
      city: text(p.context?.place?.name), state_code: text(p.context?.region?.region_code) || a.state,
      country_code: text(p.context?.country?.country_code).toUpperCase(), postal_code: text(p.context?.postcode?.name),
      ...(localityReviewRequired ? { localityReviewRequired: true } : {}),
      ...point, freightIqStop: false, localityVerified: true });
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
    const compatible = c.highwayAlias || c.suffixAlias ? verifiedAlias : !streetChange && !streetTypo;
    if (!correction && !localityReviewRequired && compatible && c.qualifiersAgree && ["rooftop", "parcel", "point"].includes(p.coordinates?.accuracy) &&
      ["exact", "high", "medium"].includes(p.match_code?.confidence)) preciseIds.push(id);
  }
  if (candidates.length !== 1) preciseIds.length = 0;
  return { candidates, ...(!candidates.length && postalCenter ? { searchCenter: postalCenter } : {}), precise: preciseIds.length === 1, autoCandidateId: preciseIds.length === 1 ? preciseIds[0] : null };
}
