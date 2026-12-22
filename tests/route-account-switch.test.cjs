const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const test = require("node:test");
const ts = require("typescript");

const source = readFileSync("context/todays-route-context.tsx", "utf8");
const code = ts.transpileModule(source, {
  compilerOptions: {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.CommonJS,
    jsx: ts.JsxEmit.ReactJSX,
  },
}).outputText;
const flush = () => new Promise(setImmediate);
const route = id => ({ stops: id ? [{ id, status: "upcoming" }] : [] });

// Exercise the actual provider without a native renderer, phone storage or Supabase.
function setup({ read = async id => route(id), cleanup = async () => {}, write = async () => {} } = {}) {
  const { createStartupRecovery } = require("../utils/offline-session.ts");
  const recovery = createStartupRecovery("https://offline.invalid");
  let listener;
  const saved = [];
  const cleaned = [];
  const reads = [];
  const dependencies = {
    "@/utils/supabase": { startupRecovery: recovery, supabase: { auth: {
      onAuthStateChange(fn) {
        listener = fn;
        return { data: { subscription: { unsubscribe() { listener = null; } } } };
      },
    } } },
    "@/utils/manifest-storage": {
      clearManifestDraft: async id => { cleaned.push(id); await cleanup(id); },
    },
    "@/utils/todays-route": {
      emptyTodayRoute: () => route(null),
      isRouteStale: () => false,
    },
    "@/utils/todays-route-storage": {
      readStoredTodayRoute: async id => { reads.push(id); return read(id); },
      writeStoredTodayRoute: async (id, value) => { saved.push(id); await write(id, value); },
    },
    "@/utils/operations-driving-alerts": { stopRouteDrivingAlerts: async () => {} },
  };
  const api = {};
  const changes = [];
  let cursor, dispose;
  const refs = [];
  const hooks = {
    createContext: () => ({}),
    useRef(value) { return refs[cursor++] ??= { current: value }; },
    useState(init) {
      const state = hooks.useRef(null);
      state.current ??= init();
      return [state.current, update => {
        state.current = typeof update === "function" ? update(state.current) : update;
        changes.push(state.current);
      }];
    },
    useCallback: fn => fn,
    useMemo: fn => fn(),
    useEffect(fn) { dispose ??= fn(); },
  };
  dependencies.react = hooks;
  dependencies["react/jsx-runtime"] = { jsx: (_, props) => props.value };
  new Function("exports", "require", code)(api, name => dependencies[name] ?? {});
  function view() {
    cursor = 0;
    return api.TodayRouteProvider({});
  }
  view();
  const emit = (id, event = id ? "SIGNED_IN" : "SIGNED_OUT") =>
    listener(event, id ? { user: { id } } : null);
  return { recovery, view, emit, changes, saved, cleaned, reads, dispose };
}

function checkIsolation(app) {
  for (const { userId, route } of app.changes)
    for (const stop of route.stops) assert.equal(stop.id, userId);
}

test("a slow cleanup does not hold the next route, and old actions cannot edit it", async () => {
  const cleanup = Promise.withResolvers();
  const b = Promise.withResolvers();
  const app = setup({ cleanup: () => cleanup.promise, read: id => id === "B" ? b.promise : route(id) });
  app.emit("A", "INITIAL_SESSION");
  await flush();
  const old = app.view();
  assert.equal(old.route.stops[0].id, "A");
  app.emit("B");
  const loading = app.view();
  assert.equal(loading.userId, "B");
  assert.equal(loading.isReady, false);
  assert.equal(loading.route.stops.length, 0);
  await assert.rejects(loading.startFresh(), /unavailable/);
  b.resolve(route("B"));
  await flush();
  assert.equal(app.view().route.stops[0].id, "B");
  await assert.rejects(old.startFresh(), /unavailable/);
  assert.deepEqual(app.saved, []);
  cleanup.resolve();
  await flush();
  assert.deepEqual(app.cleaned, ["A"]);
  checkIsolation(app);
});

test("failed cleanup retries once and cannot derail switching or sign-out", async () => {
  const app = setup({ cleanup: async () => { throw Error("storage unavailable"); } });
  app.emit("A");
  await flush();
  app.emit("B");
  await flush();
  assert.equal(app.view().isReady, true);
  assert.equal(app.view().route.stops[0].id, "B");
  app.emit(null);
  assert.equal(app.view().userId, null);
  assert.equal(app.view().route.stops.length, 0);
  await flush();
  assert.deepEqual(app.cleaned, ["A", "A", "B", "B"]);
  assert.deepEqual(app.saved, []);
  checkIsolation(app);
});

test("a failed read stays locked until retry restores the saved route", async () => {
  let fail = true;
  const app = setup({ read: id => {
    if (id === "B" && fail) throw Error("storage unavailable");
    return route(id);
  } });
  app.emit("A");
  await flush();
  app.emit("B");
  await flush();
  const failed = app.view();
  assert.equal(failed.routeLoadFailed, true);
  assert.equal(failed.isReady, false);
  assert.equal(failed.route.stops.length, 0);
  await assert.rejects(failed.startFresh(), /unavailable/);
  fail = false;
  failed.retryRouteLoad();
  await flush();
  assert.equal(app.view().routeLoadFailed, false);
  assert.equal(app.view().route.stops[0].id, "B");
  assert.deepEqual(app.saved, []);
  assert.deepEqual(app.cleaned, ["A"]);
  await app.view().startFresh();
  assert.deepEqual(app.saved, ["B"]);
  checkIsolation(app);
});

for (const rejects of [false, true]) {
  test(`late route ${rejects ? "failure" : "success"} after A → B → C is ignored`, async () => {
    const b = Promise.withResolvers();
    const app = setup({ read: id => id === "B" ? b.promise : route(id) });
    app.emit("A");
    await flush();
    app.emit("B");
    app.emit("C");
    app.emit("A", "INITIAL_SESSION");
    app.emit("C", "TOKEN_REFRESHED");
    await flush();
    if (rejects) b.reject(Error("old read failed"));
    else b.resolve(route("B"));
    await flush();
    assert.deepEqual(app.reads, ["A", "B", "C"]);
    assert.equal(app.view().route.stops[0].id, "C");
    assert.equal(app.view().isReady, true);
    checkIsolation(app);
  });
}

test("switching back invalidates queued edits, late saves and cleanup retries", async () => {
  const write = Promise.withResolvers();
  const cleanup = Promise.withResolvers();
  const app = setup({ write: () => write.promise, cleanup: id => id === "A" ? cleanup.promise : undefined });
  app.emit("A");
  await flush();
  const first = app.view();
  const saving = first.startFresh();
  await flush();
  const queued = assert.rejects(first.startFresh(), /account changed/);
  app.emit("B");
  app.emit("A");
  await flush();
  cleanup.reject(Error("cleanup failed"));
  write.resolve();
  await Promise.all([saving, queued]);
  await flush();
  await assert.rejects(first.startFresh(), /unavailable/);
  assert.deepEqual(app.saved, ["A"]);
  assert.deepEqual(app.cleaned, ["A", "B"]);
  assert.equal(app.view().route.stops[0].id, "A");
  checkIsolation(app);
});

test("unmount invalidates a pending route load", async () => {
  const pending = Promise.withResolvers();
  const app = setup({ read: () => pending.promise });
  app.emit("A");
  app.dispose();
  pending.resolve(route("A"));
  await flush();
  assert.equal(app.changes.at(-1).route.stops.length, 0);
});

test("Home Base cannot clear a replaced route or another driver's stops", async () => {
  const app = setup();
  app.emit("A", "INITIAL_SESSION");
  await flush();
  const original = app.view();
  await assert.rejects(original.clearRoute(route("A")), /Route changed/);
  assert.equal(app.view().route, original.route);
  app.emit("B");
  await flush();
  await assert.rejects(original.clearRoute(original.route), /unavailable/);
  assert.equal(app.view().route.stops[0].id, "B");
});

test("offline restoration survives late empty startup and renewal, never sign-out or switch", async () => {
  for (const late of [false, true]) {
    const saved = { stops: [{ id: "A", status: "completed" }, { id: "A", status: "upcoming" }], activeStopId: "next" };
    const app = setup({ read: id => id === "A" ? saved : route(id) });
    if (!late) app.emit(null, "INITIAL_SESSION");
    assert.ok(app.recovery.restore("A"));
    if (late) app.emit(null, "INITIAL_SESSION");
    await flush();
    app.emit("A", "TOKEN_REFRESHED");
    app.emit("A");
    assert.equal(app.view().route, saved);
    assert.deepEqual(app.reads, ["A"]);
    app.emit(null);
    assert.equal(app.recovery.restore("A"), false);
    assert.equal(app.view().userId, null);
    app.emit("B");
    assert.equal(app.recovery.restore("A"), false);
    await flush();
    checkIsolation(app);
    app.dispose();
    assert.equal(app.recovery.restore("B"), false);
  }
});

test("restored driver owns local reads only until switch, logout or unmount", () => {
  const app = setup();
  app.emit(null, "INITIAL_SESSION");
  assert.equal(app.recovery.localDriver(), null);
  app.recovery.restore("A");
  const owner = app.recovery.localDriver();
  assert.equal(owner, "A");
  assert.ok(app.recovery.offline());
  app.emit("B");
  assert.notEqual(app.recovery.localDriver(), owner);
  app.emit(null);
  assert.equal(app.recovery.localDriver(), null);
  app.emit("B");
  app.dispose();
  assert.equal(app.recovery.localDriver(), null);
});
