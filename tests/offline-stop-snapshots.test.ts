import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

// These parser tests inject a memory store. The mobile storage tests use the real adapter.
const { compile } = createRequire(import.meta.url)("./helpers/manifest-storage.cjs");
const offlineSnapshots: typeof import("../utils/offline-stop-snapshots") =
  compile("utils/offline-stop-snapshots.ts")({ "./stop-intel-storage": {} });

const {
  clearOfflineStopSnapshots,
  getOfflineStopSnapshot,
  listOfflineStopSnapshots,
  MAX_OFFLINE_STOPS,
  offlineSnapshotNeedsRefresh,
  parseOfflineStopSnapshot,
  removeOfflineStopSnapshot,
  saveOfflineStopSnapshots,
} = offlineSnapshots;

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    values,
    async getItem(key: string) {
      return values.get(key) ?? null;
    },
    async setItem(key: string, value: string) {
      values.set(key, value);
    },
    async removeItem(key: string) {
      values.delete(key);
    },
    async multiGet(keys: readonly string[]) {
      return keys.map((key) => [key, values.get(key) ?? null] as [string, string | null]);
    },
    async multiSet(entries: readonly (readonly [string, string])[]) {
      entries.forEach(([key, value]) => values.set(key, value));
    },
    async multiRemove(keys: readonly string[]) {
      keys.forEach((key) => values.delete(key));
    },
  };
}

function payload(id: string) {
  return {
    id,
    stop: { id, name: `Stop ${id}`, address: null, lat: 39, lng: -108 },
    reports: [],
  };
}

test("deliberate snapshots are account scoped and legacy map caches are ignored", async () => {
  const storage = memoryStorage();
  storage.values.set("mfi:pins:v1", JSON.stringify([payload("automatic").stop]));
  storage.values.set("mfi:view-cache:v1", JSON.stringify([payload("viewed").stop]));

  await saveOfflineStopSnapshots("driver-a", [payload("saved")], undefined, storage);
  assert.deepEqual(
    (await listOfflineStopSnapshots("driver-a", storage)).map((snapshot) => snapshot.stopId),
    ["saved"],
  );
  assert.deepEqual(await listOfflineStopSnapshots("driver-b", storage), []);
});

test("replace, remove and clear preserve an explicit collection", async () => {
  const storage = memoryStorage();
  await saveOfflineStopSnapshots("driver", [payload("one"), payload("two")], undefined, storage);
  await saveOfflineStopSnapshots("driver", [payload("one")], "2026-10-24T12:00:00.000Z", storage);
  assert.equal(
    (await getOfflineStopSnapshot("driver", "one", storage))?.savedAt,
    "2026-10-24T12:00:00.000Z",
  );
  assert.equal((await listOfflineStopSnapshots("driver", storage)).length, 2);

  await removeOfflineStopSnapshot("driver", "one", storage);
  assert.deepEqual(
    (await listOfflineStopSnapshots("driver", storage)).map((snapshot) => snapshot.stopId),
    ["two"],
  );
  await clearOfflineStopSnapshots("driver", storage);
  assert.deepEqual(await listOfflineStopSnapshots("driver", storage), []);
});

test("corrupt, incomplete, wrong-owner and oversized snapshots are rejected", () => {
  const base = {
    schemaVersion: 1,
    ownerUserId: "driver",
    stopId: "one",
    savedAt: "2026-10-24T12:00:00.000Z",
    complete: true,
    stop: payload("one").stop,
    reports: [],
  };
  assert.equal(parseOfflineStopSnapshot("not-json", "driver", "one"), null);
  assert.equal(
    parseOfflineStopSnapshot(JSON.stringify({ ...base, complete: false }), "driver", "one"),
    null,
  );
  assert.equal(parseOfflineStopSnapshot(JSON.stringify(base), "other", "one"), null);
  assert.equal(
    parseOfflineStopSnapshot(
      JSON.stringify({ ...base, reports: Array(501).fill({}) }),
      "driver",
      "one",
    ),
    null,
  );
});

test("the 50-stop ceiling refuses the whole change", async () => {
  const storage = memoryStorage();
  await saveOfflineStopSnapshots(
    "driver",
    Array.from({ length: MAX_OFFLINE_STOPS }, (_, index) => payload(String(index))),
    undefined,
    storage,
  );
  await assert.rejects(
    saveOfflineStopSnapshots("driver", [payload("over")], undefined, storage),
    /no more than 50/i,
  );
  assert.equal((await listOfflineStopSnapshots("driver", storage)).length, MAX_OFFLINE_STOPS);
});

test("refresh recommendation begins at seven days", () => {
  const saved = Date.parse("2026-10-01T00:00:00.000Z");
  assert.equal(
    offlineSnapshotNeedsRefresh(new Date(saved).toISOString(), saved + 6 * 86400000),
    false,
  );
  assert.equal(
    offlineSnapshotNeedsRefresh(new Date(saved).toISOString(), saved + 7 * 86400000),
    true,
  );
});

test("offline listings validate bounded batches without retaining reports or other accounts", async () => {
  const storage = memoryStorage();
  const saved = await saveOfflineStopSnapshots("a", Array.from({ length: MAX_OFFLINE_STOPS }, (_, i) => ({
    ...payload(String(i)),
    reports: Array.from({ length: 10 }, (_, j) => ({
      id: String(j), stop_id: String(i), user_id: "a", created_at: "now", updated_at: "now",
      notes: "Sensitive".repeat(100), deliver_from_type: null, deliver_from_details: null,
      approach_hint: null, back_in_required: null, truck_fit: null, contact: null,
      votes_up: 0, votes_down: 0, tractor_type: null, delivery_type: null, contact_name: null,
      contact_phones: null, check_in_notes: null, contact_people: null, moderation_status: "published",
      username: null, profile_tractor_type: null, vote_up_count: 0, vote_down_count: 0, caller_vote: 0,
    })),
  })), undefined, storage);
  const batches: number[] = [];
  const multiGet = storage.multiGet;
  storage.multiGet = async keys => { batches.push(keys.length); return multiGet(keys); };
  assert.deepEqual(await offlineSnapshots.listOfflineStopSummaries("b", storage), []);
  const summaries = await offlineSnapshots.listOfflineStopSummaries("a", storage);
  assert.deepEqual(summaries, saved.map(({ stopId, stop, savedAt }) => ({ stopId, name: stop.name, savedAt })));
  assert.equal(batches.reduce((sum, n) => sum + n, 0), MAX_OFFLINE_STOPS);
  assert.ok(Math.max(...batches) <= 4);
  assert.equal((await getOfflineStopSnapshot("a", "4", storage))?.reports.length, 10);
});

test("offline management shows short-list data only and removing a copy is account scoped", async () => {
  const store = memoryStorage();
  const row = payload("shared");
  const withAddress = { ...row, stop: { ...row.stop, address: "  10 Main St  " } };
  const [saved] = await saveOfflineStopSnapshots("a", [withAddress], undefined, store);
  await saveOfflineStopSnapshots("b", [withAddress], undefined, store);
  assert.deepEqual(await offlineSnapshots.listOfflineStopSummaries("a", store), [
    { stopId: "shared", name: row.stop.name, address: "10 Main St", savedAt: saved.savedAt },
  ]);
  await offlineSnapshots.removeOfflineStopSnapshot("a", "shared", store);
  assert.deepEqual(await offlineSnapshots.listOfflineStopSummaries("a", store), []);
  assert.equal((await offlineSnapshots.listOfflineStopSummaries("b", store)).length, 1);
});

test("a full offline list allows refreshes, rejects new IDs and accepts them after removal", async () => {
  const store = memoryStorage();
  const rows = Array.from({ length: MAX_OFFLINE_STOPS }, (_, i) => payload(String(i)));
  await saveOfflineStopSnapshots("driver", rows, undefined, store);
  await saveOfflineStopSnapshots("driver", [rows[0]], undefined, store);
  const before = await listOfflineStopSnapshots("driver", store);
  await assert.rejects(
    saveOfflineStopSnapshots("driver", [rows[1], payload("new")], undefined, store),
    offlineSnapshots.OfflineStopLimitError,
  );
  assert.deepEqual(await listOfflineStopSnapshots("driver", store), before);
  await removeOfflineStopSnapshot("driver", "0", store);
  await saveOfflineStopSnapshots("driver", [payload("new")], undefined, store);
  assert.ok(await getOfflineStopSnapshot("driver", "new", store));
  assert.equal((await listOfflineStopSnapshots("driver", store)).length, MAX_OFFLINE_STOPS);
});
