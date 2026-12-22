const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const ts = require("typescript");
const { AuthRetryableFetchError } = require("@supabase/auth-js");
const offline = require("../utils/offline-session.ts");
const code = ts.transpile(readFileSync("utils/operations-driving-alerts.ts", "utf8"), {
  module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true,
});
const minute = 60_000;
const owner = "driver-a";
const pointer = "mfi:driving-alerts:active-account:v1";
const key = "mfi:driving-alerts:v1:" + owner;
const point = { latitude: 40, longitude: -105, accuracy: 5 };
const granted = async () => ({ granted: true });

function harness(os) {
  const start = Date.now();
  const row = {
    id: "closure", revision: 1, category: "road_closure", ...point,
    status: "active", expiresAt: start + 24 * 60 * minute, authorUserId: "other",
    message: "Test closure", areaName: "Test", areaSlug: "test",
  };
  const state = {
    version: 1, accountId: owner, categories: [row.category], encounters: {}, unread: [],
    session: { startedAt: start, origin: "route", durationHours: 12 },
    snapshot: { refreshedAt: start, conditions: [row] },
  };
  const storage = new Map([[pointer, owner], [key, JSON.stringify(state)]]);
  const recovery = offline.createStartupRecovery("https://offline.invalid");
  const h = {
    storage, recovery, row, start, sent: [], stopped: 0, queries: 0, storedDriver: owner,
    granted: true, online: false, epoch: 0, calls: 0,
    read: () => JSON.parse(storage.get(key)),
    session: async () => h.online
      ? { data: { session: { user: { id: owner } } }, error: null }
      : { data: { session: null }, error: new AuthRetryableFetchError("offline", 0) },
  };
  const deps = {
    "@react-native-async-storage/async-storage": {
      getItem: async k => storage.get(k) ?? null,
      setItem: async (k, v) => storage.set(k, v),
      removeItem: async k => storage.delete(k),
    },
    "expo-location": {
      hasServicesEnabledAsync: async () => h.granted,
      getForegroundPermissionsAsync: granted, getBackgroundPermissionsAsync: granted,
      hasStartedLocationUpdatesAsync: async () => true,
      stopLocationUpdatesAsync: async () => { h.stopped++; },
    },
    "expo-constants": { expoConfig: {} },
    "expo-notifications": {
      getPermissionsAsync: granted, getPresentedNotificationsAsync: async () => [],
      AndroidImportance: { NONE: 0 }, getNotificationChannelAsync: async () => ({ importance: 2 }),
      cancelScheduledNotificationAsync: async () => {},
      scheduleNotificationAsync: async req => { h.sent.push(req.content); return "id"; },
      dismissNotificationAsync: async () => { h.sent.pop(); },
    },
    "react-native": { Platform: { OS: os }, DeviceEventEmitter: { emit() {} } },
    "./operations-board": {
      OPERATIONS_CATEGORIES: [{ value: row.category }], operationsReadEpoch: () => h.epoch,
    },
    "./supabase": {
      startupRecovery: recovery, readProtectedDriverId: async () => h.storedDriver,
      supabase: { auth: { getSession: async () => { h.calls++; return h.session(); } } },
    },
    "./operations-reads": { readActiveOperations: async () => {
      h.queries++;
      return { data: [{ ...row, author_user_id: row.authorUserId,
        area_name: row.areaName, area_slug: row.areaSlug, expires_at: new Date(row.expiresAt).toISOString() }] };
    } },
    "./operations-driving-alert-evaluation": require("../utils/operations-driving-alert-evaluation.ts"),
    "./offline-session": offline,
    "@supabase/supabase-js": require("@supabase/supabase-js"),
  };
  const api = {};
  Function("exports", "require", code)(api, name => {
    assert.ok(deps[name], name);
    return deps[name];
  });
  h.location = () => api.handleDrivingLocation({ ...point, timestamp: Date.now() });
  return h;
}

for (const os of ["ios", "android"]) {
  test(os + " temporary renewal failure uses fresh conditions once, then refreshes on return", async t => {
    const h = harness(os);
    let now = h.start;
    t.mock.method(Date, "now", () => now);
    await Promise.all([h.location(), h.location()]);
    assert.equal(h.sent.length, 1);
    assert.equal(h.read().unread.length, 1);
    assert.equal(h.queries, 0);
    now += 31 * minute;
    await h.location();
    assert.equal(h.read().snapshot.refreshedAt, h.start);
    assert.equal(h.stopped, 0);
    h.online = true;
    h.row.revision++;
    await h.location();
    assert.equal(h.read().snapshot.refreshedAt, now);
    assert.equal(h.queries, 1);
    assert.equal(h.sent.length, 2);
  });

  test(os + " stale conditions and expired reports stay silent", async t => {
    const h = harness(os);
    t.mock.method(Date, "now", () => h.start + 31 * minute);
    await h.location();
    const next = h.read();
    next.snapshot.refreshedAt = Date.now();
    next.snapshot.conditions[0].expiresAt = Date.now();
    h.storage.set(key, JSON.stringify(next));
    await h.location();
    assert.equal(h.sent.length, 0);
    assert.equal(h.stopped, 0);
  });

  for (const reason of ["missing", "different", "rejected", "signed out", "switched", "permission"]) {
    test(os + " stops on " + reason, async () => {
      const h = harness(os);
      if (reason === "missing") h.storedDriver = null;
      if (reason === "different") h.storedDriver = "driver-b";
      if (reason === "rejected") h.session = async () => ({ data: { session: null }, error: { status: 401 } });
      if (reason === "signed out") h.recovery.observe("SIGNED_OUT", null);
      if (reason === "switched") h.recovery.observe("SIGNED_IN", "driver-b");
      if (reason === "permission") h.granted = false;
      await h.location();
      assert.equal(h.stopped, 1);
      assert.equal(h.read().session, null);
      assert.equal(h.sent.length, 0);
    });
  }

  test(os + " in-flight renewal cannot alert for a replaced driver", async () => {
    const h = harness(os);
    const signal = Promise.withResolvers();
    h.session = async () => {
      h.storage.set(pointer, "driver-b");
      h.storedDriver = "driver-b";
      return signal.promise;
    };
    const pending = h.location();
    await new Promise(setImmediate);
    signal.resolve({ data: { session: { user: { id: owner } } } });
    await pending;
    assert.equal(h.storage.get(pointer), "driver-b");
    assert.equal(h.stopped, 0);
    assert.equal(h.sent.length, 0);
  });

  test(os + " stalled renewal does not block a cached alert", async () => {
    const h = harness(os);
    const signal = Promise.withResolvers();
    h.session = () => signal.promise;
    await Promise.all([h.location(), h.location()]);
    assert.equal(h.calls, 1);
    assert.equal(h.sent.length, 1);
    assert.equal(h.stopped, 0);
    signal.resolve({ data: { session: null }, error: { status: 403 } });
    await new Promise(setImmediate);
    assert.equal(h.stopped, 1);
    assert.equal(h.storage.has(pointer), false);
  });

  test(os + " a restarted alert session ignores the old renewal", async t => {
    const h = harness(os);
    const signal = Promise.withResolvers();
    h.session = () => signal.promise;
    const first = h.location();
    await new Promise(setImmediate);
    const next = h.read();
    t.mock.method(Date, "now", () => h.start + minute);
    next.session.startedAt = Date.now();
    h.storage.set(key, JSON.stringify(next));
    h.session = async () => ({ data: { session: null }, error: new AuthRetryableFetchError("offline", 0) });
    await h.location();
    signal.resolve({ data: { session: null }, error: { status: 403 } });
    await first;
    assert.equal(h.calls, 2);
    assert.equal(h.sent.length, 1);
    assert.equal(h.stopped, 0);
    assert.equal(h.read().session.startedAt, next.session.startedAt);
  });

  test(os + " twelve-hour shift with repeated drops, stale periods and real expiry", async t => {
    const h = harness(os);
    let now = h.start;
    t.mock.method(Date, "now", () => now);
    for (let m = 0; m < 720; m++) {
      now = h.start + m * minute;
      h.online = m % 90 < 15;
      if (m > 0 && m % 90 === 0) h.row.revision++;
      await h.location();
      assert.equal(h.stopped, 0);
      assert.equal(h.storage.get(pointer), owner);
    }
    assert.equal(h.sent.length, 8);
    now += minute;
    await h.location();
    assert.equal(h.stopped, 1);
    assert.equal(h.storage.has(pointer), false);
    assert.equal(h.read().session, null);
  });
}
