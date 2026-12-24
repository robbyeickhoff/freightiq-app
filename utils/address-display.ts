import { normalizeManifestRegion } from "./manifest-identity";

// Presentation only. Never use abbreviated text for storage, search or routing.
export const ROAD_TYPE_ABBREVIATIONS: Record<string, string> = {
  avenue: "Ave", boulevard: "Blvd", circle: "Cir", court: "Ct", crescent: "Cres",
  drive: "Dr", expressway: "Expy", freeway: "Fwy", highway: "Hwy", lane: "Ln",
  parkway: "Pkwy", place: "Pl", road: "Rd", square: "Sq", street: "St",
  terrace: "Ter", trail: "Trl", turnpike: "Tpke", alley: "Aly",
};
const suffixPattern = new RegExp(
  `\\b(${Object.keys(ROAD_TYPE_ABBREVIATIONS).join("|")})\\b` +
  String.raw`(?=(?:\s+\d+[\w/.-]*)?(?:\s+(?:North|South|East|West|Northeast|Northwest|Southeast|Southwest|NE|NW|SE|SW|N|S|E|W))?(?:\s+(?:Apt\.?|Apartment|Unit|Suite|Ste\.?|#)\s*[^,;\n]+)?\s*(?:$|[,;\n.]|\s/\s))`,
  "gi",
);
// After suffix formatting, keep the street name in North Ave but shorten North Main Ave.
const directionPattern = new RegExp(String.raw`(^\s*(?:\d+[a-z]?(?:-\d+)?\s+)?|\bonto\s+|\bon\s+|\s/\s|\b(?:Ave|Blvd|Cir|Ct|Cres|Dr|Expy|Fwy|Hwy|Ln|Pkwy|Pl|Rd|Sq|St|Ter|Trl|Tpke|Aly|\d+)\s+)(North|South|East|West)\b(?!\s+(?:Ave|Blvd|Cir|Ct|Cres|Dr|Expy|Fwy|Hwy|Ln|Pkwy|Pl|Rd|Sq|St|Ter|Trl|Tpke|Aly)\b\s*(?:$|[,;.]|/|(?:Apt|Apartment|Unit|Suite|Ste)\b|#))(?=\s+\S|\s*(?:$|[,;.]))`, "gi");
export function abbreviateRoadText(value: string): string {
  const shortened = value.replace(suffixPattern, (word: string, _suffix: string, offset: number) =>
    value.slice(0, offset).trim() || /^\s+\d/.test(value.slice(offset + word.length))
      ? ROAD_TYPE_ABBREVIATIONS[word.toLowerCase()] : word,
  );
  if (/^(North|South|East|West)$/i.test(shortened.trim())) return shortened;
  return shortened.replace(directionPattern, (_match, prefix, direction) =>
    prefix + direction[0].toUpperCase());
}
export function abbreviateAddress(value: string): string {
  // Preserve cities, regions, units on subsequent lines and business names.
  const end = value.search(/[,\n]/);
  return end < 0 ? abbreviateRoadText(value)
    : abbreviateRoadText(value.slice(0, end)) + value.slice(end);
}
export function displayStopName(value: string): string {
  return /^\d+[a-z]?(?:-\d+)?\s/i.test(value) ? abbreviateAddress(value) : value;
}

export function displayRouteEndpointAddress(address: string): string {
  const short = abbreviateAddress(address).replace(/,\s*United States(?: of America)?\.?\s*$/i, "").trim();
  return short.replace(
    /(,\s*)([a-z][a-z ]*?)(?=\s+(?:\d{5}(?:-\d{4})?|[a-z]\d[a-z]\s?\d[a-z]\d)(?:\s*$|,)|\s*$)/i,
    (original, separator: string, region: string) => {
      const code = normalizeManifestRegion(region);
      return /^[a-z]{2}$/.test(code) ? separator + code.toUpperCase() : original;
    },
  );
}

// A manifest may put the unit on its own line before the numbered street.
// Reorder only the display copy, keeping the town and postal code for full rows.
export function displayRouteAddress(address: string): string {
  const leading = address.trim().match(
    /^(unit|suite|ste|apt|apartment|#)\.?\s*([a-z0-9][a-z0-9/-]*)(?:\s*[,\n]\s*|\s+)(\d[^,\n]*[ \t]+[^,\n\s]+)([,\n][\s\S]*)?$/i,
  );
  if (!leading) return abbreviateAddress(address);
  const [, kind, number, street, rest] = leading;
  const label = kind === "#" ? "#" : kind[0].toUpperCase() + kind.slice(1).toLowerCase() + " ";
  return abbreviateRoadText(street.trim()) + " · " + label + number + (rest ?? "");
}

export function displayRouteStreet(value: string): string {
  const address = displayRouteAddress(value);
  // Older saved addresses can use a period before the town or omit the comma after a unit.
  const [street, second, region] = address.split(/[,\n]/).map((part) => part.trim());
  const stateAndZip = /^[a-z][a-z ]+\s+\d{5}(?:-\d{4})?$/i;
  const unit = second?.match(/^(?:(?:apt|unit|suite|ste)\.?\s+|#\s*)[a-z0-9#/-]+/i);
  if (unit) return street + ", " + (region && stateAndZip.test(region) ? unit[0] : second);
  if (second && stateAndZip.test(second)) {
    return street.replace(
      /\b(Ave|Blvd|Cir|Ct|Dr|Hwy|Ln|Pkwy|Pl|Rd|St|Ter|Trl)\.\s+.+$/i,
      "$1",
    );
  }
  return street;
}

// Remove only the supplied name/reference pair, preserving maneuver wording.
export function displayPreviewInstruction(instruction: string, roadName?: string, roadReference?: string): string {
  const name = roadName?.trim();
  const reference = roadReference?.trim();
  if (!name || !reference) return abbreviateRoadText(instruction);
  const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pair = new RegExp(`${escape(name)}\\s*/\\s*${escape(reference)}(?=$|[.,;\\s])`, "gi");
  return abbreviateRoadText(instruction.replace(pair, () => name));
}
