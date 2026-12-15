import { normalizeAddressText, normalizeStreet } from "./address-identity";

const manifestRegions: Record<string, string> = Object.fromEntries(
  `Alabama:AL|Alaska:AK|Arizona:AZ|Arkansas:AR|California:CA|Colorado:CO|Connecticut:CT|Delaware:DE|District of Columbia:DC|Florida:FL|Georgia:GA|Hawaii:HI|Idaho:ID|Illinois:IL|Indiana:IN|Iowa:IA|Kansas:KS|Kentucky:KY|Louisiana:LA|Maine:ME|Maryland:MD|Massachusetts:MA|Michigan:MI|Minnesota:MN|Mississippi:MS|Missouri:MO|Montana:MT|Nebraska:NE|Nevada:NV|New Hampshire:NH|New Jersey:NJ|New Mexico:NM|New York:NY|North Carolina:NC|North Dakota:ND|Ohio:OH|Oklahoma:OK|Oregon:OR|Pennsylvania:PA|Rhode Island:RI|South Carolina:SC|South Dakota:SD|Tennessee:TN|Texas:TX|Utah:UT|Vermont:VT|Virginia:VA|Washington:WA|West Virginia:WV|Wisconsin:WI|Wyoming:WY|Alberta:AB|British Columbia:BC|Manitoba:MB|New Brunswick:NB|Newfoundland and Labrador:NL|Nova Scotia:NS|Northwest Territories:NT|Nunavut:NU|Ontario:ON|Prince Edward Island:PE|Quebec:QC|Saskatchewan:SK|Yukon:YT`
    .split("|")
    .map((pair) => {
      const [name, code] = pair.split(":");
      return [name.toLowerCase(), code];
    }),
);
// Match the region from the end so multi-word states stay together.
export const regionSuffix = new RegExp(
  "[,\\s]+(" + [...Object.keys(manifestRegions), ...Object.values(manifestRegions)].join("|") + ")$",
  "i",
);
export function normalizeManifestRegion(value: string): string {
  return (manifestRegions[value.trim().toLowerCase()] ?? value.trim()).toLowerCase();
}
// Delivery identity is deliberately separate from coordinates: neighboring docks and suites
// may share the same provider point. Preserve fractions and directional street differences.
export function normalizeManifestAddress(value: string): string {
  return normalizeAddressText(value
    .replace(/,?\s+(?:United States(?: of America)?|USA|US)\.?$/i, "")
    .replace(
      /,\s*([A-Za-z ]+)(?=\s+\d{5}(?:-\d{4})?(?:\s*$|,))/g,
      (_, region: string) => `, ${normalizeManifestRegion(region)}`,
    )
  );
}
export const normalizeManifestStreet = normalizeStreet;

export function normalizeManifestName(value: string): string {
  return value
    .toLowerCase()
    .replace(/\b(incorporated|inc|llc|ltd)\b/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}
export function manifestDeliveryKey(name: string, address: string): string {
  return `${normalizeManifestName(name)}|${normalizeManifestAddress(address)}`;
}
