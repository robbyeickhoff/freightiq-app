import { savedAddressSearch } from "./saved-stop-address";
import { alternateNumberedStreet, cleanLocationSearchQuery, normalizeAddressText } from "./address-identity";
import { readGuardedFreightIq } from "./freightiq-stop-reads";

type Query = {
  p_search_text: string;
  p_center_lat: number;
  p_center_lng: number;
  p_radius_meters: number;
  p_result_limit: number;
};

export async function searchSavedStops<T extends { id: string; address?: string | null }>(
  params: Query,
  signal?: AbortSignal,
): Promise<T[]> {
  const query = cleanLocationSearchQuery(params.p_search_text);
  const primary = await readGuardedFreightIq<T[]>("search_stops", { ...params, p_search_text: query }, signal);
  if (signal?.aborted) return primary;
  const target = savedAddressSearch(query);
  const alternate = alternateNumberedStreet(query);
  if (!target && alternate === query) return primary;
  const key = normalizeAddressText(query);
  const exact = (row: T) => {
    if (target) return target.matches(row.address);
    const address = normalizeAddressText(row.address ?? "");
    return address === key || address.startsWith(key + " ");
  };
  const hits = primary.filter(exact);
  if (hits.length) return target ? [...hits, ...primary.filter(row => !exact(row))] : primary;

  // Keep the original limits, search center and cancellation for optional retries.
  let alternatives: T[] = [];
  let verified: T[] = [];
  for (const retry of [alternate, target?.street]) {
    if (!retry || retry === query || signal?.aborted) continue;
    try {
      const matches = await readGuardedFreightIq<T[]>("search_stops", { ...params, p_search_text: retry }, signal);
      if (signal?.aborted) return primary;
      // Never mix in unrelated towns from a street-only query.
      if (retry === alternate) alternatives = matches;
      verified = matches.filter(exact);
      if (verified.length) break;
    } catch {
      // Optional retries must not discard the original successful results.
    }
  }
  const rows = new Map<string, T>();
  for (const row of [...verified, ...primary, ...alternatives]) {
    if (!rows.has(row.id)) rows.set(row.id, row);
  }
  return [...rows.values()].slice(0, params.p_result_limit);
}
