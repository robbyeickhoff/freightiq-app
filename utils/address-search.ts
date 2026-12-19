// Keep provider variations visible as candidates; never invent a destination or coordinates.
import { streetTypeSearch } from "./saved-stop-address";
import { ADDRESS_TERMS } from "./address-terms";
import { alternateNumberedStreet, cleanLocationSearchQuery, directionalSearchStreet, normalizeAddressText, sameStreetAddress, streetDirectionChange } from "./address-identity";
import { withoutNameApostrophes } from "./search-name";
const expandedTerms: Record<string, string> = {};
for (const [word, canonical] of Object.entries(ADDRESS_TERMS)) {
  expandedTerms[canonical] ??= word;
}
expandedTerms.unit = "unit";
function normalize(value: string): string {
  return normalizeAddressText(value).split(" ").map(word => expandedTerms[word] ?? word).join(" ");
}
const roadTerms = Object.keys(ADDRESS_TERMS).filter(word =>
  !["n", "s", "e", "w", "ne", "nw", "se", "sw", "unit"].includes(ADDRESS_TERMS[word]));
const streetPattern = new RegExp(String.raw`^(\d+[a-z]?(?:-\d+)?\s+.+?\s+(?:${roadTerms.join("|")}))\.?(?=\s|,|$)(.*)$`, "i");
function addressParts(query: string) {
  const match = query.trim().match(streetPattern);
  if (match) {
    // Keep a post-direction with the street, outside the city/state comparison.
    const suffix = match[2].match(/^\s+(?:ne|nw|se|sw|n|s|e|w|north|south|east|west|northeast|northwest|southeast|southwest)\.?(?=,|$)/i)?.[0] ?? "";
    return { street: match[1] + suffix, locality: match[2].slice(suffix.length), partial: false };
  }
  // Autocomplete often runs before a street type has been entered. Only
  // interpret an explicit house-number + compass-direction + street fragment.
  const partial = query.trim().match(/^(\d+[a-z]?(?:-\d+)?\s+(?:n|s|e|w|ne|nw|se|sw|north|south|east|west|northeast|northwest|southeast|southwest)\.?(?:\s+[a-z][a-z'’-]*(?:\s+[a-z][a-z'’-]*)*)?)(,.*)?$/i);
  return partial ? { street: partial[1], locality: partial[2] ?? "", partial: true } : null;
}
export function isStreetAddressQuery(query: string): boolean {
  return /^\d+[a-z]?(?:-\d+)?$/i.test(query.trim()) || addressParts(query) !== null;
}

export function isLocalAddressPrefix(query: string): boolean {
  const parts = addressParts(query);
  return /^\d+[a-z]?(?:-\d+)?$/i.test(query.trim()) || (!!parts?.partial && !parts.locality.trim());
}

export function addressVariations(query: string): string[] {
  const parts = addressParts(query);
  if (!parts) return [];
  const expanded = normalize(parts.street);
  const withoutDirection = normalize(directionalSearchStreet(parts.street));
  const fragment = expanded.replace(/^\S+ (north|south|east|west|northeast|northwest|southeast|southwest)(?: |$)/, "");
  // Before three street letters, expand S to South but do not drop direction.
  const variants = parts.partial
    ? (fragment.length >= 3 && fragment !== expanded ? [withoutDirection, expanded] : [expanded])
    : [expanded, withoutDirection];
  return [...new Set([alternateNumberedStreet(query), ...variants.map(street => street + parts.locality)])]
    .filter(value => value.toLowerCase() !== query.trim().toLowerCase()).slice(0, 2);
}
export type AddressSuggestion = {
  mapbox_id: string; name?: string; address?: string; full_address?: string; place_formatted?: string;
  context?: { region?: { region_code?: string }; country?: { country_code?: string } };
  fallbackQuery?: string;
  [key: string]: unknown;
};
export function suggestionAddress(item: AddressSuggestion) {
  const street = item.address || item.name || "";
  return item.full_address || (/^\d/.test(street) && item.place_formatted
    ? [street, item.place_formatted].join(", ")
    : item.place_formatted || item.name || item.address || "");
}
function matches(query: string, result: AddressSuggestion, partialVariation = false): boolean {
  const expected = addressParts(query) ?? (partialVariation ? {
    street: query.split(",", 1)[0], locality: query.includes(",") ? query.slice(query.indexOf(",")) : "", partial: true,
  } : null);
  const actual = addressParts(result.address || result.full_address || result.name || "");
  if (!expected || !actual) return false;
  const expectedStreet = normalize(expected.street);
  const actualStreet = normalize(actual.street);
  if (expected.partial
    ? !actualStreet.startsWith(expectedStreet)
    : !sameStreetAddress(expectedStreet, actualStreet, true) &&
      streetDirectionChange(expectedStreet, actualStreet) !== "moved") return false;
  const resultWords = new Set(normalize([
    result.full_address, result.place_formatted, result.context?.region?.region_code,
    result.context?.country?.country_code,
  ].filter(Boolean).join(" ")).split(" "));
  return normalize(expected.locality).split(" ").filter(Boolean).every(word => resultWords.has(word));
}

export async function searchAddressVariations(
  query: string,
  suggest: (query: string) => Promise<AddressSuggestion[]>,
  signal?: AbortSignal,
): Promise<AddressSuggestion[]> {
  query = cleanLocationSearchQuery(query);
  const parts = addressParts(query);
  if (!isStreetAddressQuery(query)) return suggest(withoutNameApostrophes(query));
  const expandedQuery = parts?.partial ? normalize(parts.street) + parts.locality : query;
  // A standalone S is otherwise often interpreted as "Street" by the provider.
  const primaryResults = await suggest(parts?.partial && /^\S+ (north|south|east|west|northeast|northwest|southeast|southwest)$/.test(normalize(parts.street))
    ? expandedQuery : query);
  // As more street letters arrive, discard provider fuzzy matches that no
  // longer match that address prefix before applying nearby-first ranking.
  const types = streetTypeSearch(query);
  const typeMatch = (item: AddressSuggestion) => types?.review(suggestionAddress(item)) ? "variation" : types?.compare(suggestionAddress(item));
  const primary = parts?.partial
    ? primaryResults.filter(result => matches(query, result)) : primaryResults.map(item =>
      typeMatch(item) === "variation" ? { ...item, fallbackQuery: query } : item);
  if (!parts || (!parts.partial && primary.some(result => matches(query, result)))) return primary;
  const alternatives: AddressSuggestion[] = [];
  const seen = new Set(primary.map(result => result.mapbox_id));
  for (const variation of addressVariations(query)) {
    if (signal?.aborted) break;
    try {
      for (const result of await suggest(variation)) {
        if (result.mapbox_id && !seen.has(result.mapbox_id) &&
            (matches(query, result) || matches(variation, result, parts.partial))) {
          seen.add(result.mapbox_id);
          alternatives.push({ ...result, fallbackQuery: variation });
        }
      }
    } catch {
      // An optional retry must not discard the original successful results.
      if (signal?.aborted) break;
    }
    if (alternatives.length) break;
  }
  if (types?.providerRetry && !alternatives.length && !signal?.aborted &&
      !primary.some(item => typeMatch(item))) {
    try {
      for (const result of await suggest(types.providerRetry)) {
        if (!result.mapbox_id || seen.has(result.mapbox_id) || !typeMatch(result)) continue;
        seen.add(result.mapbox_id);
        alternatives.push({ ...result, fallbackQuery: types.providerRetry });
      }
    } catch {
      // Keep the original results if the optional street lookup is unavailable.
    }
  }
  return [...alternatives, ...primary];
}

// Some short numeric queries return no results with coordinate proximity alone.
// Retry using the provider-confirmed locality, while the caller retains its bounds.
export async function searchNearbyAddressSuggestions(
  query: string,
  suggest: (query: string, near?: string) => Promise<AddressSuggestion[]>,
  resolveNear: () => Promise<string | null>,
  signal?: AbortSignal,
): Promise<AddressSuggestion[]> {
  const primary = await searchAddressVariations(query, suggest, signal);
  if (primary.length || !isLocalAddressPrefix(query) || signal?.aborted) return primary;
  try {
    const near = await resolveNear();
    if (!near || signal?.aborted) return primary;
    return await searchAddressVariations(query, value => suggest(value, near), signal);
  } catch {
    // Failure of optional locality lookup must not fail the original search.
    return primary;
  }
}
