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
  const alternate = alternateNumberedStreet(query);
  if (alternate === query || signal?.aborted) return primary;

  const key = normalizeAddressText(query);
  const exact = (row: T) => {
    const address = normalizeAddressText(row.address ?? "");
    return address === key || address.startsWith(`${key} `);
  };
  if (primary.some(exact)) return primary;

  try {
    const matches = await readGuardedFreightIq<T[]>("search_stops", { ...params, p_search_text: alternate }, signal);
    const rows = new Map<string, T>();
    for (const row of [...matches.filter(exact), ...primary, ...matches]) {
      if (!rows.has(row.id)) rows.set(row.id, row);
    }
    return [...rows.values()].slice(0, params.p_result_limit);
  } catch (error) {
    if (signal?.aborted) throw error;
    return primary;
  }
}
