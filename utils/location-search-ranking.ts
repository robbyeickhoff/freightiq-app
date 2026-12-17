import { savedAddressSearch, streetTypeSearch } from "./saved-stop-address";
import { normalizeAddressText, slightWordTypo } from "./address-identity";
import { withoutNameApostrophes } from "./search-name";

export type LocationSearchRank = {
  source: "freightiq" | "place";
  name: string;
  address?: string;
  locality?: string;
  distanceMeters?: number;
};
function words(value: string) {
  return withoutNameApostrophes(value).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}
// Discovery only. Never use a compacted business name to identify a tenant.
function businessMatch(name: string, query: string) {
  if (!/^[a-z ]+$/.test(query) || !/^[a-z ]+$/.test(name)) return 0;
  const needle = query.replaceAll(" ", "");
  if (needle.length < 4 || needle.length > 80) return 0;
  const compact = name.replaceAll(" ", "");
  if (compact === needle) return 3;
  if (needle.length < 8) return 0;
  if (compact.startsWith(needle)) return 2;
  return slightWordTypo(compact, needle) ? 1 : 0;
}

export function locationTextMatch(name: string, address: string, query: string): number {
  const q = words(query), n = words(name), a = normalizeAddressText(address);
  return !q ? 0 : n === q ? 4 : n.startsWith(q) ? 3 : n.includes(q) ? 2 :
    businessMatch(n, q) || (a.includes(normalizeAddressText(query)) ? 1 : 0);
}
function targetsLocality(query: string, locality?: string): boolean {
  const city = words(locality ?? "");
  return city.length >= 3 && (` ${words(query)} `).includes(` ${city} `);
}
export function rankLocationSearchResults<T extends LocationSearchRank>(items: T[], query: string): T[] {
  // Match the saved-stop search's multi-word rule before distance can bury
  // a complete business-name match. Keep short and numeric queries nearby-first.
  const address = savedAddressSearch(query);
  const types = streetTypeSearch(query);
  const normalizedQuery = words(query);
  const terms = normalizedQuery.split(" ");
  const useWordPrefixes = terms.length >= 2 && terms.length <= 6 &&
    new Set(terms).size >= 2 && terms.every(term => /^\p{L}{3,}$/u.test(term));
  // Keep short, repeated and numerical searches nearby-first. A distinctive
  // combined word can still find a business stored as two separate words.
  const specific = useWordPrefixes || (/^[a-z ]+$/.test(normalizedQuery) &&
    normalizedQuery.replaceAll(" ", "").length >= 8 &&
    (terms.length === 1 || new Set(terms).size >= 2));
  function namePriority(item: T) {
    if (!specific) return 0;
    const name = words(item.name);
    if (name === normalizedQuery) return 4;
    const match = businessMatch(name, normalizedQuery);
    if (terms.length === 1 && match !== 3) return 0;
    if (match === 3) return 3;
    const parts = name.split(" ");
    if (useWordPrefixes && terms.every(term => parts.some(part => part.startsWith(term)))) return 2;
    return match;
  }
  const distance = (item: T) => typeof item.distanceMeters === "number" &&
    Number.isFinite(item.distanceMeters) && item.distanceMeters >= 0 ? item.distanceMeters : Infinity;
  const band = (item: T) => {
    const meters = distance(item);
    return meters <= 50_000 ? 0 : meters <= 200_000 ? 1 : meters < Infinity ? 2 : 3;
  };
  return items.map((item, index) => ({
    item, index,
    streetMatch: types?.compare(item.address),
    review: !!types?.review(item.address),
    exactSaved: item.source === "freightiq" && !!address?.matches(item.address),
    target: targetsLocality(query, item.locality),
    priority: namePriority(item),
  })).sort((a, b) => {
    return Number(b.exactSaved) - Number(a.exactSaved) ||
      Number(b.streetMatch === "exact") - Number(a.streetMatch === "exact") ||
      Number(b.streetMatch === "variation") - Number(a.streetMatch === "variation") ||
      Number(b.review) - Number(a.review) ||
      Number(b.target) - Number(a.target) ||
      b.priority - a.priority ||
      band(a.item) - band(b.item) ||
      Number(a.item.source !== "freightiq") - Number(b.item.source !== "freightiq") ||
      // Unknown distances stay stable instead of producing Infinity-Infinity NaN.
      (distance(a.item) === distance(b.item) ? 0 : distance(a.item) - distance(b.item)) ||
      locationTextMatch(b.item.name, b.item.address ?? "", query) - locationTextMatch(a.item.name, a.item.address ?? "", query) ||
      a.index - b.index;
  }).map(entry => entry.item);
}
