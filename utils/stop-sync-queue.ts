import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";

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
  state: "waiting" | "review";
  conflict?: Record<string, any>;
  message?: string;
  createdAt: string;
};
type Storage = Pick<typeof AsyncStorage, "getItem" | "setItem">;
const key = (user: string) => `freightiq:stop-changes:v1:${user}`;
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
// Queue writes are serialized; network requests never hold the storage lock.
let storageLock: Promise<unknown> = Promise.resolve();
function locked<T>(fn: () => Promise<T>): Promise<T> {
  const next = storageLock.then(fn, fn);
  storageLock = next.catch(() => undefined);
  return next;
}
export async function loadStopChanges(
  userId: string,
  storage: Storage = AsyncStorage,
): Promise<StopChange[]> {
  const raw = await storage.getItem(key(userId));
  if (!raw) return [];
  const items = JSON.parse(raw);
  if (
    !Array.isArray(items) ||
    items.some((x) => x.userId !== userId || !x.id || !x.stopId || !x.payload || !x.expected)
  )
    throw new Error("Could not read saved stop changes. Your saved data has not been replaced.");
  return items;
}
export async function queueStopChange(
  input: Omit<StopChange, "id" | "afterId" | "state" | "createdAt">,
  storage: Storage = AsyncStorage,
) {
  return locked(async () => {
    const items = await loadStopChanges(input.userId, storage);
    const previous = [...items].reverse().find((x) => x.stopId === input.stopId);
    const item: StopChange = {
      ...input,
      id: Crypto.randomUUID(),
      afterId: previous?.id ?? null,
      state: "waiting",
      createdAt: new Date().toISOString(),
    };
    await storage.setItem(key(input.userId), JSON.stringify([...items, item]));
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
    const items = await loadStopChanges(userId, storage);
    await storage.setItem(
      key(userId),
      JSON.stringify(
        patch === null
          ? items.filter((x) => x.id !== id)
          : items.map((x) => (x.id === id ? { ...x, ...patch } : x)),
      ),
    );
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
    for (const item of items) {
      if (blocked.has(item.stopId)) continue;
      if (item.state === "review") {
        blocked.add(item.stopId);
        continue;
      }
      if ((await deps.currentUser()) !== userId) return;
      try {
        await deps.apply(item);
        // A response for the previous account cannot clear its queue or show a notice.
        if ((await deps.currentUser()) !== userId) return;
        await updateStopChange(userId, item.id, null, deps.storage);
        deps.synced(item);
      } catch (error: any) {
        let conflict: Record<string, any> | undefined;
        try {
          if (error?.code === "40001" && error.details) conflict = JSON.parse(error.details);
        } catch {}
        const permanent = ["40001", "42501", "22023", "23505"].includes(error?.code);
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
        blocked.add(item.stopId);
      }
    }
  } finally {
    running.delete(userId);
  }
}
