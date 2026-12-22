import { withIntelStorage } from "./stop-intel-storage";
import { startupRecovery } from "./supabase";
import { loadStopChanges, pendingReportSnapshot } from "./stop-sync-queue";

// Account-scoped last confirmed values allow editing a previously opened stop offline.
// Pending changes remain in the durable queue until the server acknowledges them.
export async function localStopRead<T>(
  kind: "stop" | "report" | "editor" | "permission",
  stopId: string,
  read: () => Promise<T>,
  options?: { requireLive?: boolean },
): Promise<T> {
  const user = startupRecovery.localDriver();
  if (!user) return read();
  const key = `freightiq:stop-edit-base:v1:${user}:${stopId}:${kind}`;
  const changes = (await loadStopChanges(user)).filter((x) => x.stopId === stopId);
  let base: any;
  try {
    if (startupRecovery.localDriver() !== user) throw new Error("Account changed.");
    if (!options?.requireLive && startupRecovery.offline()) throw new Error("Offline");
    base = await read();
    if (startupRecovery.localDriver() !== user)
      throw new Error("Account changed.");
    await withIntelStorage(user, store => store.setItem(key, JSON.stringify(base))).catch(() => undefined);
  } catch (error) {
    // Reconnecting must confirm a live baseline before applying queued changes.
    if (options?.requireLive) throw error;
    if (startupRecovery.localDriver() !== user) throw error;
    const raw = await withIntelStorage(user, store => store.getItem(key));
    if (raw === null && !changes.some((x) => x.kind === "create")) throw error;
    base = raw === null ? null : JSON.parse(raw);
  }
  for (const item of changes) {
    if (kind === "permission" || (kind === "editor" && !base && item.kind !== "create")) continue;
    if (kind === "report") {
      if (item.kind === "report") base = pendingReportSnapshot(base, item);
    } else {
      if (item.kind === "create")
        base = {
          ...item.payload,
          id: stopId,
          user_id: user,
          entrance_lat: null,
          entrance_lng: null,
        };
      if (item.kind === "details" || item.kind === "move") base = { ...base, ...item.payload };
      if (item.kind === "zone")
        base = { ...base, entrance_lat: item.payload.lat, entrance_lng: item.payload.lng };
    }
  }
  if (startupRecovery.localDriver() !== user)
    throw new Error("Account changed.");
  return base;
}
