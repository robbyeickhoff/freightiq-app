/* global __dirname */
const test = require("node:test");
const assert = require("node:assert/strict");
const ts = require("typescript");
const source = require("node:fs").readFileSync(
  require("node:path").join(__dirname, "../app/(tabs)/(map)/todays-route.tsx"), "utf8");
const start = source.indexOf("    if (!routeDetailsFocused) return;");
const effect = ts.transpileModule(source.slice(start, source.indexOf("  }, [refreshStops,", start)), {
  compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText;

function simulate(outcomes) {
  const state = { timers: new Map(), updates: 0, reads: 0 };
  class ReadError extends Error {}
  const app = {
    currentState: "active",
    addEventListener(_, fn) {
      state.change = value => { app.currentState = value; fn(value); };
      return { remove() { state.removed = true; } };
    },
  };
  const scope = {
    AppState: app, routeDetailsFocused: true, routeStopIdsKey: '["saved","unsaved"]',
    userId: "driver", loadStopChanges: async () => [], subscribeStopChanges: () => () => {},
    setPendingCreates() {}, setMissingCloudStopIds(ids) { state.missing = [...ids]; },
    refreshStops: async () => { state.updates++; },
    FreightIqReadError: ReadError, freightIqReadMessage: e => e.message,
    setRouteReadError(value) { state.notice = value; },
    readFreightIqRouteStops: async () => {
      const code = outcomes[state.reads++];
      if (typeof code === "string") throw Object.assign(new ReadError(code), { code });
      return code;
    },
    setTimeout(fn, delay) { state.timers.set(fn, delay); return fn; },
    clearTimeout(fn) { state.timers.delete(fn); },
  };
  state.dispose = new Function(...Object.keys(scope), effect)(...Object.values(scope));
  state.tick = async delay => {
    assert.deepEqual([...state.timers.values()], [delay]);
    const [fn] = state.timers.keys();
    state.timers.delete(fn);
    await fn();
  };
  return state;
}
const flush = () => new Promise(resolve => setImmediate(resolve));
const offline = "FREIGHTIQ_READ_UNAVAILABLE";
const rows = [{ id: "saved" }, { id: "unsaved" }];

test("offline reads preserve stops and successful refresh clears the notice without a tap", async () => {
  const s = simulate([offline, offline, "FREIGHTIQ_READ_ABORTED", offline, rows]);
  await flush();
  await s.tick(1500);
  assert.match(s.notice, /saved route details/);
  await s.tick(4500);
  await s.tick(13500);
  assert.equal(s.missing, undefined);
  assert.equal(s.updates, 0);
  await s.tick(30000);
  assert.equal(s.notice, null);
  assert.equal(s.updates, 1);
  assert.deepEqual(s.missing, []);
  assert.equal(s.timers.size, 0);
  s.dispose();
});

test("background pauses retries and return checks immediately", async () => {
  const s = simulate([offline, offline, rows]);
  await flush();
  await s.tick(1500);
  s.change("background");
  assert.equal(s.timers.size, 0);
  s.change("active");
  await flush();
  assert.equal(s.updates, 1);
  assert.equal(s.notice, null);
  s.dispose();
  assert.ok(s.removed);
});

test("cleanup ignores a late result after leaving the route", async () => {
  let resolve;
  const s = simulate([offline, new Promise(done => { resolve = done; })]);
  await flush();
  const read = s.tick(1500);
  await flush();
  s.dispose();
  resolve(rows);
  await read;
  assert.equal(s.updates, 0);
  assert.equal(s.timers.size, 0);
});

test("permission and rate limits remain visible, server busy gets one retry", async () => {
  for (const code of ["42501", "PGRST301", "FREIGHTIQ_READ_THROTTLED", "FREIGHTIQ_READ_INVALID_RESPONSE", "57014", "PGRST003"]) {
    const s = simulate([code, code]);
    await flush();
    if (["57014", "PGRST003"].includes(code)) await s.tick(1500);
    assert.equal(s.notice, code);
    assert.equal(s.timers.size, 0);
    s.dispose();
  }
});
