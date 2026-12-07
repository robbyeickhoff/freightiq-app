// Bound the subset search so a larger manifest still uses the inexpensive solver.
export function exactRouteOrder(
  stops: readonly string[],
  start: string,
  finish: string | undefined,
  travelSeconds: (from: string, to: string) => number,
) {
  const count = stops.length;
  if (!count || count > 14) return undefined;
  const fromStart = stops.map(id => travelSeconds(start, id));
  const toFinish = stops.map(id => finish ? travelSeconds(id, finish) : 0);
  const between = stops.map(from => stops.map(to => from === to ? 0 : travelSeconds(from, to)));
  const full = (1 << count) - 1;
  const costs = new Float64Array((full + 1) * count).fill(Infinity);
  const previous = new Int8Array(costs.length).fill(-1);

  for (let last = 0; last < count; last++) costs[(1 << last) * count + last] = fromStart[last];
  for (let mask = 1; mask < full; mask++) {
    for (let last = 0; last < count; last++) {
      const current = costs[mask * count + last];
      if (!Number.isFinite(current)) continue;
      for (let next = 0; next < count; next++) {
        const bit = 1 << next;
        if (mask & bit) continue;
        const state = (mask | bit) * count + next;
        const total = current + between[last][next];
        if (total < costs[state]) {
          costs[state] = total;
          previous[state] = last;
        }
      }
    }
  }

  let last = -1;
  let seconds = Infinity;
  for (let index = 0; index < count; index++) {
    const total = costs[full * count + index] + toFinish[index];
    if (total < seconds) {
      last = index;
      seconds = total;
    }
  }
  if (last < 0) return undefined;

  const ids: string[] = [];
  let mask = full;
  while (last >= 0) {
    ids.push(stops[last]);
    const predecessor = previous[mask * count + last];
    mask ^= 1 << last;
    last = predecessor;
  }
  return { ids: ids.reverse(), seconds };
}
