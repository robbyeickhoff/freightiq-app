const assert = require("node:assert/strict");
const { Buffer } = require("node:buffer");
const test = require("node:test");

const { compile } = require("./helpers/manifest-storage.cjs");
const { storageCrypto } = require("./helpers/storage-crypto.cjs");
const load = compile("utils/stop-intel-storage.ts");
const snapshots = compile("utils/offline-stop-snapshots.ts");
const local = compile("utils/stop-sync-local.ts");
const legacy = "mfi:stop:one:v1";
const base = "freightiq:stop-edit-base:v1:a:one:report";
const index = "mfi:offline-stops:a:v1";
const flag = "freightiq:intel-migration:v1";
const envelope = /^fiq\.intel\.v1:[A-Za-z0-9+/]+=*$/;
const unavailable = /Could not access saved stop Intel/;
const fail = async () => { throw Error("native error containing private notes"); };
const stamp = "2026-12-11T23:09:05Z";
const report = id => ({
  stop_id: id, id: "r-" + id, user_id: "a", created_at: stamp, updated_at: stamp,
  notes: "private notes 🚚", contact_people: [{ name: "Private Test" }],
});
const payload = id => ({
  id, stop: { id, name: "Test " + id, lat: 39, lng: -108, entrance_lat: 39.01, entrance_lng: -108.01 },
  reports: [report(id)],
});

function phone(platform) {
  const disk = new Map(), keys = new Map();
  const storage = {
    getItem: async k => disk.get(k) ?? null,
    setItem: async (k, v) => { disk.set(k, v); },
    removeItem: async k => { disk.delete(k); },
    getAllKeys: async () => [...disk.keys()],
    multiGet: async names => names.map(k => [k, disk.get(k) ?? null]),
    multiSet: async values => { for (const [k, v] of values) disk.set(k, v); },
    multiRemove: async names => { for (const k of names) disk.delete(k); },
  };
  const secure = {
    AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 12,
    getItemAsync: async k => keys.get(k) ?? null,
    setItemAsync: async (k, v, options) => {
      assert.equal(options.requireAuthentication, false);
      assert.equal(options.keychainAccessible, 12);
      assert.equal(Buffer.from(v, "base64").length, 32);
      keys.set(k, v);
    },
  };
  const restart = (crypto = storageCrypto(compile, platform)) => {
    const api = load({
      "@react-native-async-storage/async-storage": storage, "expo-secure-store": secure,
      "react-native": { Platform: { OS: platform } }, ...crypto,
    });
    const deps = { "./stop-intel-storage": api };
    return { ...api, ...snapshots(deps), ...local({
      ...deps, "./stop-sync-queue": { loadStopChanges: async () => [] },
      "./supabase": { supabase: { auth: { getSession: async () => ({ data: { session: { user: { id: "a" } } } }) } } },
    }) };
  };
  return { storage, keys, disk, secure, restart, ...restart() };
}

for (const os of ["ios", "android"]) {
  test(os + " upgrades two accounts, retires unowned notes and preserves offline reports and DZ", async () => {
    const h = phone(os);
    h.disk.set(legacy, JSON.stringify({ notes: "private notes" }));
    h.disk.set(base, JSON.stringify(report("one")));
    h.disk.set("mfi:pins:v1", "unrelated");
    const saved = await h.saveOfflineStopSnapshots("a", [payload("one"), payload("two")], stamp, h.storage);
    await h.saveOfflineStopSnapshots("b", [payload("other")], stamp, h.storage);
    const before = [...h.disk.keys()].filter(k => k !== "mfi:pins:v1");
    await h.migrateStopIntel();
    for (const k of before) assert.match(h.disk.get(k), envelope);
    assert.equal(h.disk.get("mfi:pins:v1"), "unrelated");
    assert.equal(h.disk.get(flag), "done");
    assert.equal(new Set(h.keys.values()).size, 3);
    const app = h.restart();
    assert.equal(await app.workingIntel("a").getItem("one"), null);
    assert.equal(await app.workingIntel("b").getItem("one"), null);
    assert.deepEqual(await app.listOfflineStopSnapshots("a"), saved);
    assert.equal(await app.getOfflineStopSnapshot("b", "one"), null);
    assert.deepEqual(await app.localStopRead("report", "one", fail), report("one"));
    await assert.rejects(app.localStopRead("report", "one", fail, { requireLive: true }), /native error/);
    assert.deepEqual(await app.localStopRead("report", "one", fail), report("one"));
    await app.removeOfflineStopSnapshot("a", "two");
    await app.clearOfflineStopSnapshots("a");
    assert.deepEqual(await h.listOfflineStopSnapshots("a"), []);
    assert.equal((await h.listOfflineStopSnapshots("b")).length, 1);
    assert.match(h.disk.get(base), envelope);
  });

  test(os + " new working Intel and offline edit baselines are protected and account specific", async () => {
    const h = phone(os);
    await h.migrateStopIntel();
    const value = JSON.stringify({ notes: "private notes", entranceLat: 42 });
    await Promise.all([
      h.workingIntel("a").setItem("one", value),
      h.workingIntel("b").setItem("one", "{}"),
      h.localStopRead("report", "one", async () => report("one")),
      h.localStopRead("permission", "one", async () => false),
    ]);
    assert.equal(h.keys.size, 2);
    for (const raw of h.disk.values()) assert.doesNotMatch(raw, /private notes|Private Test/);
    const app = h.restart();
    assert.deepEqual(await app.workingIntel("a").multiGet(["empty", "one"]), [["empty", null], ["one", value]]);
    assert.equal(await app.workingIntel(null).getItem("one"), null);
    assert.equal(await app.localStopRead("permission", "one", fail), false);
    await app.workingIntel("a").removeItem("one");
    assert.equal(await app.workingIntel("b").getItem("one"), "{}");
    assert.equal(await app.workingIntel("a").getItem("one"), null);
    assert.deepEqual(await app.listOfflineStopSnapshots("a"), []);
  });

  test(os + " concurrent downloads keep all 50 stops and 500 reports, then reject overflow", async () => {
    const h = phone(os);
    const batch = Array.from({length: 50}, (_, i) => {
      const row = payload(String(i));
      row.reports = Array.from({length: 10}, (_, j) => ({ ...report(String(i)), id: String(j) }));
      return row;
    });
    await Promise.all([batch.slice(0, 25), batch.slice(25)].map(rows => h.saveOfflineStopSnapshots("a", rows)));
    assert.match(h.disk.get(index), envelope);
    const copies = await h.restart().listOfflineStopSnapshots("a");
    assert.equal(copies.length, 50);
    assert.equal(copies.flatMap(s => s.reports).length, 500);
    await assert.rejects(h.saveOfflineStopSnapshots("a", [payload("extra")]), /no more than 50/);
  });
}

test("failed upgrade stays recoverable, retries without exposing native errors", async () => {
  for (const method of ["getItemAsync", "setItemAsync", "multiSet", "aesDecryptAsync"]) {
    const h = phone("android");
    const crypto = storageCrypto(compile, "android");
    const target = [h.secure, h.storage, crypto["expo-crypto"]].find(obj => method in obj);
    const raw = JSON.stringify(report("one"));
    h.disk.set(base, raw);
    const original = target[method];
    target[method] = fail;
    await assert.rejects(h.restart(crypto).migrateStopIntel(), unavailable);
    assert.equal(h.disk.get(base), raw);
    assert.equal(h.disk.has(flag), false);
    target[method] = original;
    await h.restart().migrateStopIntel();
    assert.match(h.disk.get(base), envelope);
  }
});

test("interrupted batch and one corrupt row cannot strand unrelated downloads", async () => {
  const h = phone("ios");
  const saved = await h.saveOfflineStopSnapshots("a", [payload("one"), payload("two")], stamp, h.storage);
  const write = h.storage.multiSet;
  h.storage.multiSet = async rows => { await write([rows[0]]); throw Error("interrupted"); };
  await assert.rejects(h.migrateStopIntel(), unavailable);
  h.storage.multiSet = write;
  h.disk.set(legacy, "{");
  await assert.rejects(h.restart().migrateStopIntel(), unavailable);
  assert.equal(h.disk.get(legacy), "{");
  assert.deepEqual(await h.restart().listOfflineStopSnapshots("a"), saved);
  assert.match(h.disk.get(index), envelope);
});

test("slot swaps, damaged data, plaintext rollback and missing keys fail closed", async () => {
  const h = phone("ios");
  await h.migrateStopIntel();
  const saved = await h.saveOfflineStopSnapshots("a", [payload("one"), payload("two")]);
  const [one, two] = [...h.disk.keys()].filter(k => k.startsWith("mfi:offline-stop:"));
  const original = h.disk.get(one);
  for (const value of [h.disk.get(two), original.slice(0, -8), JSON.stringify(saved[0])]) {
    h.disk.set(one, value);
    await assert.rejects(h.getOfflineStopSnapshot("a", "one"), unavailable);
    assert.deepEqual(await h.listOfflineStopSnapshots("a"), [saved[1]]);
    assert.deepEqual(await h.listOfflineStopSummaries("a"), [
      { stopId: "two", name: "Test two", savedAt: saved[1].savedAt },
    ]);
  }
  h.disk.set(one, original);
  h.keys.clear();
  await assert.rejects(h.restart().listOfflineStopSnapshots("a"), unavailable);
  await assert.rejects(h.restart().listOfflineStopSummaries("a"), unavailable);
  await h.restart().workingIntel("a").setItem("two", "{}");
  assert.equal(h.keys.size, 0);
  assert.equal(h.disk.get(one), original);
});

test("a failed replacement retains the prior offline copy and does not advance the index", async () => {
  const h = phone("android");
  const saved = await h.saveOfflineStopSnapshots("a", [payload("one")]);
  const oldIndex = h.disk.get(index);
  h.storage.multiSet = async () => {};
  await assert.rejects(h.saveOfflineStopSnapshots("a", [payload("one")]), unavailable);
  assert.equal(h.disk.get(index), oldIndex);
  assert.deepEqual(await h.restart().listOfflineStopSnapshots("a"), saved);
});

test("browser keeps its original working cache and never asks for a native key", async () => {
  const h = phone("web");
  await h.workingIntel("a").setItem("one", "{}");
  await h.migrateStopIntel();
  assert.equal(h.disk.get(legacy), "{}");
  assert.equal(h.keys.size, 0);
});

test("clear downloads works with an inaccessible key and preserves other owners and unsynced work", async () => {
  const h = phone("ios");
  await h.saveOfflineStopSnapshots("a", [payload("one")]);
  await h.saveOfflineStopSnapshots("ab", [payload("two")]);
  await h.localStopRead("report", "one", async () => report("one"));
  h.disk.set("mfi:offline-stop:a:old:v1:orphan", "incomplete");
  const queue = "freightiq:stop-changes:v1:a";
  h.disk.set(queue, "pending");
  h.keys.delete("freightiq.intel.v1.user.a");
  await h.restart().clearOfflineStopSnapshots("a");
  assert.equal(h.disk.has(index), false);
  assert.equal([...h.disk.keys()].some(k => k.startsWith("mfi:offline-stop:a:")), false);
  assert.match(h.disk.get(base), envelope);
  assert.equal(h.disk.get(queue), "pending");
  assert.equal((await h.listOfflineStopSnapshots("ab")).length, 1);
});
