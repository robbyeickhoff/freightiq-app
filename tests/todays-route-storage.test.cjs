const { Buffer } = require("node:buffer");
const assert = require("node:assert/strict");
const test = require("node:test");
const { compile } = require("./helpers/manifest-storage.cjs");
const { storageCrypto } = require("./helpers/storage-crypto.cjs");

const address = compile("supabase/functions/_shared/address-identity.ts")({});
const model = compile("utils/todays-route.ts")({
  "./address-identity": address,
  "./manifest-identity": compile("utils/manifest-identity.ts")({ "./address-identity": address }),
  "./route-correction-evidence": compile("utils/route-correction-evidence.ts")({}),
});
const load = compile("utils/todays-route-storage.ts");
const slot = model.todayRouteStorageKey;
const keyName = id => "freightiq.route.v1." + id;
const error = /^Error: Could not access your saved route\. Unlock your phone and try again\.$/;
const fail = async () => { throw Error("Private customer, 123 Alpine, native error"); };

function phone(platform = "ios") {
  const disk = new Map(), keys = new Map();
  const store = {
    getItem: async k => disk.get(k) ?? null,
    setItem: async (k, v) => {
      assert.match(v, /^fiq\.route\.v1:[A-Za-z0-9+/]+=*$/);
      assert.doesNotMatch(v, /Private customer|Alpine|manifestDeliveryKey/);
      disk.set(k, v);
    },
    removeItem: async k => { disk.delete(k); },
  };
  const secure = {
    AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 22,
    getItemAsync: async k => keys.get(k) ?? null,
    setItemAsync: async (k, v, options) => {
      assert.equal(options.keychainAccessible, 22);
      assert.equal(options.requireAuthentication, false);
      assert.match(k, /^freightiq\.route\.v1\./);
      assert.equal(Buffer.from(v, "base64").length, 32);
      keys.set(k, v);
    },
    deleteItemAsync: async k => { keys.delete(k); },
  };
  const restart = (crypto = storageCrypto(compile, platform)) => load({
    "./todays-route": model, ...crypto,
    "@react-native-async-storage/async-storage": store, "expo-secure-store": secure,
  });
  return { disk, keys, store, secure, restart, api: restart() };
}

const stops = Array.from({ length: 50 }, (_, i) => ({
  name: "Private customer 🚚 René " + i, address: (123 + i) + " Alpine Rd",
  id: "stop-" + i, lat: 38, lng: -108, freightIqStop: false,
}));
const full = model.appendManifestStops(model.emptyTodayRoute(), stops).route;
const active = model.arriveAtRouteStop(model.startRouteExecution(
  model.setRouteStopCompleted(full, "stop-0", true)), "stop-1", "driver");
active.correctionEvidence = {
  suggestedIds: ["stop-0", "stop-2", "stop-1"], chosenIds: ["stop-0", "stop-1", "stop-2"],
  reason: "road-flow", additionalReasons: ["right-turn"],
};
const original = JSON.stringify(active);

for (const os of ["ios", "android"]) {
  test(os + " migrates the full active route and restores arrival, progress and sequencing offline", async () => {
    const t = phone(os);
    t.disk.set(slot("a"), original);
    assert.deepEqual(await t.api.readStoredTodayRoute("a"), active);
    const encrypted = t.disk.get(slot("a"));
    assert.notEqual(encrypted, original);
    assert.equal(t.disk.size, 1);
    assert.deepEqual(await t.restart().readStoredTodayRoute("a"), active);
    assert.equal(t.disk.get(slot("a")), encrypted);
    await t.api.writeStoredTodayRoute("a", active);
    assert.notEqual(t.disk.get(slot("a")), encrypted);
    const next = model.skipActiveRouteStop(active);
    await t.api.writeStoredTodayRoute("a", next);
    assert.deepEqual(await t.restart().readStoredTodayRoute("a"), next);
  });

  test(os + " starts empty without keys, creates a protected route and clears only that driver", async () => {
    const t = phone(os);
    assert.equal((await t.api.readStoredTodayRoute("b")).stops.length, 0);
    assert.equal(t.keys.size + t.disk.size, 0);
    await Promise.all(["a", "b"].map(id => t.api.writeStoredTodayRoute(id, full)));
    assert.notEqual(t.keys.get(keyName("a")), t.keys.get(keyName("b")));
    await t.api.clearStoredTodayRoute("a");
    assert(!t.keys.has(keyName("a")) && !t.disk.has(slot("a")));
    assert.deepEqual(await t.restart().readStoredTodayRoute("b"), full);
  });
}

test("previous version, stale date and finished routes preserve normal restore behavior", async () => {
  for (const data of [
    { ...full, version: 1, execution: undefined }, { ...full, date: "2025-01-01" },
    { ...full, execution: { ...active.execution, status: "finished" },
      stops: full.stops.map(s => ({ ...s, status: "completed" })) },
  ]) {
    const t = phone(), raw = JSON.stringify(data);
    t.disk.set(slot("a"), raw);
    await t.api.readStoredTodayRoute("a");
    assert.deepEqual(await t.restart().readStoredTodayRoute("a"), model.parseTodayRoute(raw));
  }
});

test("bad legacy JSON or unknown envelopes stay intact and cannot become an empty route", async () => {
  for (const bad of ["", "{", "{}", "fiq.route.v9:test", "fiq.route.v1:broken"]) {
    const t = phone();
    t.disk.set(slot("a"), bad);
    await assert.rejects(t.api.readStoredTodayRoute("a"), error);
    assert.equal(t.disk.get(slot("a")), bad);
    assert.equal(t.keys.size, 0);
  }
});

test("failed key creation, key verification and interrupted upgrades preserve the legacy route", async () => {
  for (const [layer, method, replacement] of [
    ["secure", "getItemAsync", fail], ["secure", "setItemAsync", fail],
    ["secure", "setItemAsync", async () => {}], ["store", "setItem", fail],
  ]) {
    const t = phone(), originalMethod = t[layer][method];
    t.disk.set(slot("a"), original);
    t[layer][method] = replacement;
    await assert.rejects(t.api.readStoredTodayRoute("a"), error);
    assert.equal(t.disk.get(slot("a")), original);
    t[layer][method] = originalMethod;
    assert.deepEqual(await t.restart().readStoredTodayRoute("a"), active);
  }
});

test("an interruption after replacement can reopen from ciphertext alone", async () => {
  const t = phone(), save = t.store.setItem;
  t.disk.set(slot("a"), original);
  t.store.setItem = async (...args) => { await save(...args); await fail(); };
  await assert.rejects(t.api.readStoredTodayRoute("a"), error);
  assert.notEqual(t.disk.get(slot("a")), original);
  assert.deepEqual(await t.restart().readStoredTodayRoute("a"), active);
});

test("a missing or temporarily inaccessible key never gets regenerated over a saved route", async () => {
  const t = phone();
  await t.api.writeStoredTodayRoute("a", active);
  const encrypted = t.disk.get(slot("a")), key = t.keys.get(keyName("a"));
  t.keys.clear();
  await assert.rejects(t.api.readStoredTodayRoute("a"), error);
  await assert.rejects(t.api.writeStoredTodayRoute("a", full), error);
  assert.equal(t.keys.size, 0);
  assert.equal(t.disk.get(slot("a")), encrypted);
  t.keys.set(keyName("a"), key);
  assert.deepEqual(await t.api.readStoredTodayRoute("a"), active);
});

test("account swaps even with the same key and tampered records fail authentication", async () => {
  const t = phone();
  await t.api.writeStoredTodayRoute("a", full);
  const value = t.disk.get(slot("a"));
  t.keys.set(keyName("b"), t.keys.get(keyName("a")));
  t.disk.set(slot("b"), value);
  await assert.rejects(t.api.readStoredTodayRoute("b"), error);
  const corrupted = value.slice(0, 38) + (value[38] === "a" ? "b" : "a") + value.slice(39);
  t.disk.set(slot("a"), corrupted);
  await assert.rejects(t.api.readStoredTodayRoute("a"), error);
  assert.equal(t.disk.get(slot("a")), corrupted);
});

test("failed edits or removal preserve the last successful save and its key", async () => {
  const t = phone();
  await t.api.writeStoredTodayRoute("a", active);
  t.store.setItem = t.store.removeItem = fail;
  await assert.rejects(t.api.writeStoredTodayRoute("a", full), error);
  await assert.rejects(t.api.clearStoredTodayRoute("a"), error);
  assert.deepEqual(await t.restart().readStoredTodayRoute("a"), active);
});

test("a migration cannot undo a newer edit or restore the route after logout", async () => {
  const t = phone();
  t.disk.set(slot("a"), original);
  await Promise.all([t.api.readStoredTodayRoute("a"), t.api.writeStoredTodayRoute("a", full)]);
  assert.deepEqual(await t.restart().readStoredTodayRoute("a"), full);
  t.disk.set(slot("b"), original);
  await Promise.all([t.api.readStoredTodayRoute("b"), t.api.clearStoredTodayRoute("b")]);
  assert(!t.disk.has(slot("b")) && !t.keys.has(keyName("b")));
});

test("no plaintext fallback when encryption fails or migration verification returns different bytes", async () => {
  for (const phase of ["encrypt", "decrypt"]) {
    const t = phone();
    const crypto = storageCrypto(compile, "ios");
    if (phase === "encrypt") crypto["expo-crypto"].aesEncryptAsync = fail;
    else crypto["expo-crypto"].aesDecryptAsync = async () => new TextEncoder().encode("{}");
    const api = t.restart(crypto);
    t.disk.set(slot("a"), original);
    await assert.rejects(api.readStoredTodayRoute("a"), error);
    assert.equal(t.disk.get(slot("a")), original);
    if (phase === "encrypt") {
      await assert.rejects(api.writeStoredTodayRoute("b", full), error);
      assert(!t.disk.has(slot("b")));
    }
  }
});

test("a silent storage failure during upgrade is detected, then retry succeeds", async () => {
  const t = phone(), save = t.store.setItem;
  t.disk.set(slot("a"), original);
  t.store.setItem = async () => {};
  await assert.rejects(t.api.readStoredTodayRoute("a"), error);
  assert.equal(t.disk.get(slot("a")), original);
  t.store.setItem = save;
  assert.deepEqual(await t.api.readStoredTodayRoute("a"), active);
});

test("browser storage still supports existing records without native dependencies", async () => {
  const disk = new Map([[slot("a"), original]]);
  const api = compile("utils/todays-route-storage.web.ts")({
    "./todays-route": model,
    "@react-native-async-storage/async-storage": {
      getItem: async k => disk.get(k) ?? null,
      setItem: async (k, value) => disk.set(k, value),
      removeItem: async k => disk.delete(k),
    },
  });
  assert.deepEqual(await api.readStoredTodayRoute("a"), active);
  await api.writeStoredTodayRoute("a", full);
  assert.deepEqual(await api.readStoredTodayRoute("a"), full);
  await api.clearStoredTodayRoute("a");
  assert.equal(disk.size, 0);
});
