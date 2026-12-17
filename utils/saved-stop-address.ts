import { ADDRESS_TERMS, cleanLocationSearchQuery, differsOnlyByStreetType, normalizeAddressText, normalizeStreet, savedAddressReview, streetTypeParts } from "./address-identity";
import { normalizeManifestRegion, regionSuffix } from "./manifest-identity";

// Work backwards from the region. Splitting at the first possible street suffix
// would split "Country Club Drive" at "Club" and "Mountain Village Blvd" at "Mountain".
const cityAfterRoad = /^(\d\S*\s+.+?\s+(?:st|street|ave|avenue|dr|drive|rd|road|ln|lane|blvd|boulevard|ct|court|cir|circle|way|place|pl|pkwy|parkway|trl|trail|ter|terrace)\.?)\s+([a-z][a-z.'’ -]*)$/i;

export function splitStopAddress(value: string, knownCity?: string | null) {
  return parseAddress(value, knownCity, false);
}

// Only typed search queries may end at the town. Stored addresses and
// manifest matching still require a recognized state or province.
function parseAddress(value: string, knownCity: string | null | undefined, allowMissingRegion: boolean) {
  const text = value.trim().replace(/[,\s]+(?:United States(?: of America)?|USA|US)\.?$/i, "")
    .replace(/\s+/g, " ");
  if (!/^\d/.test(text)) return;
  const zip = text.match(/[,\s]+(\d{5})(?:-\d{4})?$/);
  const beforeZip = zip ? text.slice(0, zip.index) : text;
  const suffix = beforeZip.match(regionSuffix);
  if (!suffix && !allowMissingRegion) return;
  const region = suffix ? normalizeManifestRegion(suffix[1]) : "";
  const body = suffix ? beforeZip.slice(0, suffix.index) : beforeZip;
  const city = knownCity?.trim().replace(/\s+/g, " ");
  let street: string;
  let town: string;
  if (city) {
    // Only repair a missing delimiter when the saved city itself anchors the boundary.
    const prefix = body.slice(0, -city.length);
    if (!/[,\s]$/.test(prefix) || body.slice(-city.length).toLowerCase() !== city.toLowerCase()) return;
    street = prefix.replace(/[,\s]+$/, "");
    town = city;
  } else {
    const comma = body.lastIndexOf(",");
    const parts = comma < 0 ? body.match(cityAfterRoad) : null;
    street = comma >= 0 ? body.slice(0, comma).trim() : parts?.[1] ?? "";
    town = comma >= 0 ? body.slice(comma + 1).trim() : parts?.[2] ?? "";
  }
  if (!street || !town || /\d/.test(town)) return;
  return { street, city: town, region, postal: zip?.[1] ?? "" };
}

// Search only. A partial word can stop matching its stored abbreviation
// mid-keystroke (cl -> clu -> club/clb, dr -> dri -> drive/dr).
function streetPrefixSearch(text: string) {
  const parts = text.match(/^(\d+[a-z]?\s+[^,]+?\s+)([a-z]+)$/i);
  if (!parts) return;
  const [, base, word] = parts;
  const stem = normalizeAddressText(base) + " ";
  const prefix = word.toLowerCase();
  const forms = new Set([normalizeAddressText(prefix)]);
  let retry = prefix;
  for (const [term, code] of Object.entries(ADDRESS_TERMS)) {
    if (!term.startsWith(prefix) || term === prefix) continue;
    forms.add(code);
    if (code.startsWith(prefix)) continue;
    let n = 0;
    while (n < retry.length && retry[n] === code[n]) n++;
    retry = retry.slice(0, n);
  }
  const matches = (address?: string | null) => {
    const value = normalizeAddressText(address ?? "");
    if (!value.startsWith(stem)) return false;
    const next = value.slice(stem.length).split(" ")[0];
    return next.startsWith(prefix) || forms.has(next);
  };
  return { street: retry.length >= 2 ? base + retry : text, matches };
}

// Search summaries lack structured city fields. Rank only exact streets and units
// with corroborating locality. A search result is never a delivery selection.
function searchParts(query: string) {
  // Between keystrokes a comma, first state letter or partial ZIP may
  // follow a complete town. Keep those hints separate from the town.
  const text = query.trim().replace(/[,\s]+$/, "");
  // A trailing suite number belongs to the street, not to a partial ZIP after a town.
  if (!text.includes(",") && streetTypeParts(text)?.unit && /(?:\b(?:unit|apt|suite|ste)\s*|#)\S+$/i.test(text))
    return { text, target: undefined, hint: undefined };
  const partial = text.match(/[,\s]+([a-z]|\d{1,4})$/i);
  const beforeHint = partial && parseAddress(text.slice(0, partial.index), undefined, true);
  const target = beforeHint || parseAddress(text, undefined, true);
  const hint = beforeHint ? partial?.[1].toLowerCase() : undefined;
  return { text, target, hint };
}

export function savedAddressSearch(query: string) {
  const { text, target, hint } = searchParts(query);
  if (!target) return streetPrefixSearch(text);
  const street = normalizeStreet(target.street);
  const matches = (address?: string | null) => {
    const saved = address && splitStopAddress(address);
    if (!saved || (target.region && saved.region !== target.region) || normalizeStreet(saved.street) !== street) return false;
    // A prefix can rule out a match, but cannot establish one across towns.
    if (hint && !(/^\d/.test(hint) ? saved.postal : saved.region).startsWith(hint)) return false;
    if (target.postal && saved.postal) {
      if (target.postal !== saved.postal) return false;
      if (target.region) return true;
    }
    const town = target.city.toLowerCase();
    const typingTown = !hint && !target.region && !target.postal;
    const matchesTown = (name: string) => typingTown ? name.startsWith(town) : name === town;
    return matchesTown(saved.city.toLowerCase()) ||
      (saved.region === "co" && saved.postal === "81435" &&
        matchesTown("telluride") && saved.city.toLowerCase() === "mountain village");
  };
  return { street: target.street, matches };
}

// Keep spelling review active while the driver is still typing a suffix.
const streetTypeWords = Object.entries(ADDRESS_TERMS)
  .filter(([, code]) => /^(st|ave|dr|rd|way|blvd|ln|ct|cir|pl|pkwy|trl|ter)$/.test(code))
  .flat();
function unfinishedStreet(text: string) {
  if (!/^\d+[a-z]? (?:[a-z]+ )*[a-z]+$/i.test(text)) return;
  const last = text.slice(text.lastIndexOf(" ") + 1).toLowerCase();
  const base = streetTypeWords.some(word => word.startsWith(last) && word !== last)
    ? text.slice(0, text.lastIndexOf(" ")) : text;
  return /\b[a-z]{5,}\b/i.test(base) ? base : undefined;
}

export function streetTypeSearch(input: string) {
  const { text: query, target: parsed, hint } = searchParts(cleanLocationSearchQuery(input));
  const street = parsed?.street ?? query;
  const parts = streetTypeParts(street);
  const partial = !parts && !parsed ? unfinishedStreet(street) : undefined;
  if (street.includes(",") || (!parts && !parsed && !partial)) return;
  const base = street.replace(/\s+[^\s]+\.?$/, "");
  const retry = !parts || parts.unit ? undefined : base;
  const review = (value?: string | null) => {
    const saved = value && splitStopAddress(value);
    if (!saved || (hint && !(/^\d/.test(hint) ? saved.postal : saved.region).startsWith(hint))) return;
    if (partial) {
      const savedParts = streetTypeParts(saved.street);
      if (!savedParts || savedParts.base.startsWith(normalizeStreet(partial))) return;
      // Compare spelling only. No street type has been supplied to disagree with yet.
      const reason = savedAddressReview({ street: partial + " " + savedParts.type, city: "", region: "", postal: "" }, saved);
      return reason?.startsWith("street name") ? reason : undefined;
    }
    return savedAddressReview(parsed ?? { street, city: "", region: "", postal: "" }, saved);
  };
  const compare = (value?: string | null) => {
    if (!value) return;
    const saved = splitStopAddress(value) ?? parseAddress(value, undefined, true);
    if (hint && (!saved || !(/^\d/.test(hint) ? saved.postal : saved.region).startsWith(hint))) return;
    if (parsed && (!saved || (parsed.region && saved.region !== parsed.region) ||
        (parsed.postal && saved.postal !== parsed.postal) ||
        !saved.city.toLowerCase().startsWith(parsed.city.toLowerCase()) ||
        ((hint || parsed.region || parsed.postal) && saved.city.toLowerCase() !== parsed.city.toLowerCase()))) return;
    const other = saved?.street ?? value.split(",")[0];
    if (normalizeStreet(other) === normalizeStreet(street)) return "exact";
    if (differsOnlyByStreetType(street, other)) return "variation";
  };
  const savedRetry = parts && (parts.unit || /^\d+\S* (?:[nsew]|[ns][ew]) /.test(parts.base))
    ? parts.base.replace(/^(\d+\S* )(?:[nsew]|[ns][ew]) /, "$1") : retry;
  const houseRetry = (parts?.base ?? partial)?.toLowerCase().match(/^(\d+[a-z]?) (?=.*\b[a-z]{5,}\b)/)?.[1];
  // Last resort only, after a more specific street search found nothing.
  const unfinishedTypeMatch = (value?: string | null) => {
    if (!partial || partial === street || !value) return false;
    const saved = splitStopAddress(value);
    return !!saved && streetTypeParts(saved.street)?.base === normalizeStreet(partial);
  };
  return { compare, review, partial, unfinishedTypeMatch, houseRetry, retry: savedRetry, providerRetry: retry && retry + query.slice(street.length) };
}
