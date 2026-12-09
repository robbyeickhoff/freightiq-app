import { readFreightIqRouteStops } from "./freightiq-stop-reads";
import type { TodayRouteStop } from "./todays-route";

export async function refreshSequenceStopPins(stops: TodayRouteStop[], signal: AbortSignal) {
  const savedIds = stops.filter(stop => stop.freightIqStop !== false).map(stop => stop.id);
  if (!savedIds.length || signal.aborted) return stops;

  const refresh = new AbortController();
  const abort = () => refresh.abort();
  signal.addEventListener("abort", abort, { once: true });
  const timeout = setTimeout(abort, 1500);
  try {
    const rows = await readFreightIqRouteStops(savedIds, refresh.signal);
    const byId = new Map(rows.map(row => [row.id, row]));
    return stops.map(stop => {
      const saved = stop.freightIqStop !== false ? byId.get(stop.id) : undefined;
      if (!saved || typeof saved.lat !== "number" || typeof saved.lng !== "number" ||
          !Number.isFinite(saved.lat) || !Number.isFinite(saved.lng) ||
          Math.abs(saved.lat) > 90 || Math.abs(saved.lng) > 180) return stop;
      return { ...stop, lat: saved.lat, lng: saved.lng };
    });
  } catch {
    // Previously resolved route pins keep the preview usable if the directory is offline.
    return stops;
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener("abort", abort);
  }
}
