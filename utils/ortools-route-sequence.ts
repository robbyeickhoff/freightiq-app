type TravelCost = (from: string, to: string) => number;

export async function readOrToolsOrders(
  start: string,
  movable: string[],
  finish: string | undefined,
  roadCost: TravelCost,
  curbCost: TravelCost | undefined,
  signal: AbortSignal,
  accessToken?: string,
  allowanceKey?: string,
) {
  const endpoint = process.env.EXPO_PUBLIC_ROUTE_SOLVER_URL?.trim();
  if (!endpoint || !movable.length || signal.aborted) return;
  const hosted = endpoint.startsWith("https://");
  if (hosted && !accessToken) return;
  const points = [start, ...movable, ...(finish && finish !== start ? [finish] : [])];
  const matrix = (cost: TravelCost) => points.map(from => points.map(to => {
    const seconds = cost(from, to);
    return Number.isFinite(seconds) ? seconds : null;
  }));
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal.addEventListener("abort", abort);
  const timeout = setTimeout(abort, 4000);
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(hosted && allowanceKey ? { "X-Route-Key": allowanceKey } : {}),
        ...(hosted ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: JSON.stringify({
        durations: matrix(roadCost),
        curbside: curbCost ? matrix(curbCost) : undefined,
        finish: finish ? points.indexOf(finish) : null,
      }),
      signal: controller.signal,
    });
    if (!response.ok) return;
    const result = await response.json();
    function order(indices: unknown, cost: TravelCost) {
      if (!Array.isArray(indices) || indices.length !== movable.length ||
          new Set(indices).size !== indices.length ||
          !indices.every(index => Number.isInteger(index) && index >= 1 && index <= movable.length))
        return undefined;
      const ids = indices.map(index => points[index]);
      const path = finish ? [...ids, finish] : ids;
      const seconds = path.reduce((total, id, index) => total + cost(path[index - 1] ?? start, id), 0);
      return Number.isFinite(seconds) ? { ids, seconds, exact: false } : undefined;
    }
    return { road: order(result?.road, roadCost), curbside: curbCost ? order(result?.curbside, curbCost) : undefined };
  } catch {
    return undefined;
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener("abort", abort);
  }
}
