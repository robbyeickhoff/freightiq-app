import type { OfflineSnapshotPayload, OfflineStopSnapshot } from './offline-stop-snapshots';
import type { TodayRouteStop } from './todays-route';

// Address-only route entries have no shared Intel to fetch.
export function routeIntelStops(stops: TodayRouteStop[]) {
  return [...new Map(stops.filter((stop) => stop.freightIqStop !== false).map((stop) => [stop.id, stop])).values()];
}

export async function saveRouteIntel(stops: TodayRouteStop[], dependencies: {
  check: () => Promise<void>;
  read: (ids: string[]) => Promise<OfflineSnapshotPayload[]>;
  save: (payloads: OfflineSnapshotPayload[]) => Promise<unknown>;
  load: () => Promise<OfflineStopSnapshot[]>;
  pendingCreateIds?: ReadonlySet<string>;
}) {
  const intelStops = routeIntelStops(stops);
  const deferred = intelStops.filter(stop => dependencies.pendingCreateIds?.has(stop.id)).map(stop => stop.name);
  const targets = intelStops.filter(stop => !dependencies.pendingCreateIds?.has(stop.id));
  await dependencies.check();
  if (!targets.length) {
    const saved = deferred.length ? await dependencies.load() : [];
    await dependencies.check();
    return { saved, failed: [], deferred };
  }
  let payloads: OfflineSnapshotPayload[];
  try {
    // One bounded guarded read retains the existing 50-stop/500-report ceiling.
    payloads = await dependencies.read(targets.map((stop) => stop.id));
    await dependencies.check();
    if (payloads.length !== targets.length || payloads.some((item, index) => item.id !== targets[index].id)) throw new Error('Incomplete route Intel');
    await dependencies.save(payloads);
  } catch (error) {
    await dependencies.check(); // Cancellation/account changes stop the whole operation.
    const saved = await dependencies.load();
    await dependencies.check();
    return { saved, failed: targets.map((stop) => stop.name), deferred, error };
  }
  const saved = await dependencies.load();
  await dependencies.check();
  const failed = targets.filter((stop, index) => {
    const snapshot = saved.find((item) => item.stopId === stop.id);
    return !snapshot || JSON.stringify({ id: snapshot.stopId, stop: snapshot.stop, reports: snapshot.reports }) !== JSON.stringify({ id: payloads[index].id, stop: payloads[index].stop, reports: payloads[index].reports });
  }).map((stop) => stop.name);
  return { saved, failed, deferred };
}
