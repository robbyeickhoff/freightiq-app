import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";
import { openStopQueue, type QueueStorage as Storage } from "./stop-sync-storage";

export type StopChangeKind = "create" | "details" | "report" | "zone" | "move";
export type StopChange = {
  id: string;
  userId: string;
  stopId: string;
  name: string;
  kind: StopChangeKind;
  payload: Record<string, any>;
  expected: Record<string, any>;
  afterId: string | null;
  // When a different kind of edit is ahead in the local queue, keep its order
  // but compare this report with the receipt for the report the driver saw.
  reportReceiptId?: string;
  state: "waiting" | "review";
  conflict?: Record<string, any>;
  message?: string;
  createdAt: string;
};
// Track the source of this exact editor snapshot, never a "last report" by stop.
// No marker is serialized into the report or sent as a field to the server.
const reportSources = new WeakMap<object, Pick<StopChange, "userId" | "stopId" | "id">>();

export function pendingReportSnapshot(base: Record<string, unknown> | null, change: StopChange) {
  const { id, stopId, userId } = change;
  const report = { ...base, ...change.payload, id: base?.id ?? id, stop_id: stopId, user_id: userId };
  reportSources.set(report, { id, userId, stopId });
  return report;
}

export function hasTemporaryReportId(report: object | null | undefined, id: string | null) {
  return !!report && !!id && reportSources.get(report)?.id === id;
}

const listeners = new Set<() => void>();
export function subscribeStopChanges(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function changed() {
  listeners.forEach((fn) => fn());
}
// Reads can also migrate a legacy queue, so serialize them with writes; network requests never hold the storage lock.
let storageLock: Promise<unknown> = Promise.resolve();
function locked<T>(fn: () => Promise<T>): Promise<T> {
  const next = storageLock.then(fn, fn);
  storageLock = next.catch(() => undefined);
  return next;
}
// Reports edit the driver's own Intel. Only skip a blocked run of zone pins,
// retaining the prior receipt (including an already synced report) for comparison.
// Work on the decoded snapshot so retry and discard see the same dependencies.
function separateBlockedZones(items: StopChange[]) {
  const blockedStops = new Set<string>();
  const zones = new Map<string, StopChange>();
  for (const item of items) {
    if (item.kind === "zone" && item.state === "review") blockedStops.add(item.stopId);
    if (!blockedStops.has(item.stopId)) continue;
    const previous = item.afterId && zones.get(item.afterId);
    if (previous && previous.stopId === item.stopId) {
      if (item.kind === "report") item.afterId = item.reportReceiptId ?? previous.afterId;
      if (item.kind === "zone") zones.set(item.id, previous);
    } else if (item.kind === "zone") {
      zones.set(item.id, item);
    }
  }
  return items;
}

async function openChanges(userId: string, storage: Storage) {
  const { items, save } = await openStopQueue(userId, storage);
  return {
    items: separateBlockedZones(items),
    save: (next: StopChange[]) => save(separateBlockedZones(next)),
  };
}

export async function loadStopChanges(
  userId: string,
  storage: Storage = AsyncStorage,
): Promise<StopChange[]> {
  return locked(async () => (await openChanges(userId, storage)).items);
}
export async function queueStopChange(
  input: Omit<StopChange, "id" | "afterId" | "reportReceiptId" | "state" | "createdAt">,
  storage: Storage = AsyncStorage,
) {
  return locked(async () => {
    const { items, save } = await openChanges(input.userId, storage);
    const previous = [...items].reverse().find((x) => x.stopId === input.stopId);
    const source = input.kind === "report" ? reportSources.get(input.expected.report) : undefined;
    // The first save may have finished while the editor was open. The server
    // verifies its receipt against the current report, including intervening edits.
    const receipt = source && source.userId === input.userId && source.stopId === input.stopId
      ? source.id : null;
    const item: StopChange = {
      ...input,
      id: Crypto.randomUUID(),
      afterId: previous?.id ?? receipt,
      ...(receipt && previous && !items.some(x => x.stopId === input.stopId && x.kind === "report")
        ? { reportReceiptId: receipt } : {}),
      state: "waiting",
      createdAt: new Date().toISOString(),
    };
    await save([...items, item]);
    changed();
    return item;
  });
}
export async function updateStopChange(
  userId: string,
  id: string,
  patch: Partial<
    Pick<StopChange, "state" | "message" | "expected" | "afterId" | "conflict">
  > | null,
  storage: Storage = AsyncStorage,
) {
  return locked(async () => {
    const { items, save } = await openChanges(userId, storage);
    await save(
      patch === null
        ? items.filter((x) => x.id !== id)
        : items.map((x) => (x.id === id ? { ...x, ...patch } : x)),
    );
    changed();
  });
}
export function stopChangeChain(items: StopChange[], root: StopChange): string[] {
  const ids = new Set([root.id]);
  for (const item of items) {
    if (item.stopId === root.stopId && item.afterId && ids.has(item.afterId)) ids.add(item.id);
  }
  return [...ids];
}

export async function discardStopChangeChain(
  userId: string,
  ids: string[],
  storage: Storage = AsyncStorage,
) {
  return locked(async () => {
    const { items, save } = await openChanges(userId, storage);
    const root = items.find((item) => item.id === ids[0] && item.state === "review");
    if (!root || JSON.stringify(stopChangeChain(items, root)) !== JSON.stringify(ids)) {
      throw new Error("The review changed. Reopen it before discarding.");
    }
    const discarded = new Set(ids);
    await save(items.filter((item) => !discarded.has(item.id)));
    changed();
  });
}

const running = new Set<string>();
const retryAfter = new Map<string, number>();
const retryDelayMs = 30_000;
export async function drainStopChanges(
  userId: string,
  deps: {
    currentUser: () => Promise<string | null>;
    apply: (item: StopChange) => Promise<unknown>;
    synced: (item: StopChange) => void;
    storage?: Storage;
    now?: () => number;
  },
) {
  const now = deps.now ?? Date.now;
  if (running.has(userId) || now() < (retryAfter.get(userId) ?? 0)) return;
  retryAfter.delete(userId);
  running.add(userId);
  try {
    const items = await loadStopChanges(userId, deps.storage);
    const blocked = new Set<string>();
    const blockedZones = new Set<string>();
    for (const item of items) {
      if (blocked.has(item.stopId)) continue;
      if (blockedZones.has(item.stopId) && item.kind !== "report") {
        // Never bypass a creation, relocation or stop details dependency.
        if (item.kind !== "zone") blocked.add(item.stopId);
        continue;
      }
      if (item.state === "review") {
        (item.kind === "zone" ? blockedZones : blocked).add(item.stopId);
        continue;
      }
      if ((await deps.currentUser()) !== userId) return;
      try {
        const receipt = item.kind === "report" && item.afterId && item.reportReceiptId;
        await deps.apply(receipt ? { ...item, afterId: receipt } : item);
        // A response for the previous account cannot clear its queue or show a notice.
        if ((await deps.currentUser()) !== userId) return;
        await updateStopChange(userId, item.id, null, deps.storage);
        deps.synced(item);
      } catch (error: any) {
        const needsConflictReview = error?.code === "40001" || error?.code === "PT409";
        let conflict: Record<string, any> | undefined;
        try {
          if (needsConflictReview && error.details) conflict = JSON.parse(error.details);
        } catch {}
        const permanent = needsConflictReview || ["42501", "22023", "23505"].includes(error?.code);
        if (!permanent) {
          retryAfter.set(userId, now() + retryDelayMs);
          return;
        }
        await updateStopChange(
          userId,
          item.id,
          {
            state: "review",
            conflict,
            message: "This change needs review. Your local copy is safe.",
          },
          deps.storage,
        );
        if (item.kind === "zone") {
          blockedZones.add(item.stopId);
          item.state = "review";
          separateBlockedZones(items);
        } else blocked.add(item.stopId);
      }
    }
  } finally {
    running.delete(userId);
  }
}
