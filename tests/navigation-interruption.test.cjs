/* global __dirname */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const read = file => fs.readFileSync(require("node:path").join(__dirname, "..", file), "utf8");
const compile = code => ts.transpileModule(code, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
function block(source, start, end) {
  const i = source.indexOf(start), j = source.indexOf(end, i);
  assert.ok(i >= 0 && j > i);
  return compile(source.slice(i, j));
}
const screen = read("app/active-navigation.tsx");
const guard = block(screen, "  usePreventRemove(", "  const [arrivedHomeTrip");
const board = read("app/(tabs)/(map)/operations.tsx");
const load = block(board, "  const load = useCallback(", "  useFocusEffect(");
const run = (body, bindings) => new Function(...Object.keys(bindings), body)(...Object.values(bindings));

test("Back during guidance needs confirmation, never blocks account changes or explicit exit", () => {
  let focused = true, confirm, prompts = 0, handler;
  const actions = [], endingNavigation = { current: false };
  run(guard, {
    usePreventRemove(enabled, callback) { assert.ok(enabled); handler = callback; },
    navigation: { dispatch: action => actions.push(action.type), isFocused: () => focused },
    guidanceStarted: true, active: {}, isEnding: false, endingNavigation, directDestination: false,
    askingToLeave: { current: false }, savingRef: { current: false }, traceNavigation() {},
    Alert: { alert(title, message, buttons) { prompts++; confirm = buttons; } },
  });
  const send = type => handler({ data: { action: { type } } });
  send("GO_BACK"); send("POP");
  assert.equal(prompts, 1);
  confirm[0].onPress();
  assert.deepEqual(actions, []);
  send("POP"); focused = false; confirm[1].onPress();
  send("GO_BACK");
  assert.equal(prompts, 2);
  assert.deepEqual(actions, []);
  focused = true; send("GO_BACK"); confirm[1].onPress();
  send("REPLACE"); send("RESET"); endingNavigation.current = true; send("POP");
  assert.deepEqual(actions, ["GO_BACK", "REPLACE", "RESET", "POP"]);
});

test("two rapid taps on the Operations return control dispatch only one back action", () => {
  let count = 0;
  const back = run(block(board, "  function returnToNavigation()", "  const areaChosenManually") +
    ";return returnToNavigation", { returning: { current: false }, traceNavigation() {}, router: { back() { count++; } } });
  back(); back(); assert.equal(count, 1);
});

test("trace rejects free text, strips extra fields, expires old entries and tolerates storage failure", async () => {
  let raw = JSON.stringify([{ at: Date.now(), event: "startup", secret: "private" },
    { at: 1, event: "startup" }, { at: Date.now(), event: "private" }]);
  const storage = { getItem: async () => raw, setItem: async (_, value) => { raw = value; } };
  const api = {};
  run(compile(read("utils/navigation-trace.ts")), { exports: api, require: () => ({ __esModule: true, default: storage }) });
  assert.equal((await api.readNavigationTrace()).length, 1);
  api.traceNavigation("private");
  api.traceNavigation("focused");
  await new Promise(setImmediate);
  assert.ok(!raw.includes("private"));
  assert.deepEqual(JSON.parse(raw).map(row => row.event), ["startup", "focused"]);
  storage.setItem = async () => { throw Error("full"); };
  api.traceNavigation("covered");
  await new Promise(setImmediate);
  storage.setItem = async (_, value) => { raw = value; };
  for (let i = 0; i < 170; i++) api.traceNavigation("focused");
  await new Promise(setImmediate);
  assert.equal(JSON.parse(raw).length, 160);
});

function simulate(overrides = {}) {
  const state = { reads: 0, events: [] };
  const bindings = {
    userId: "driver", area: "area:test", history: false, source: "drivers",
    paths: { overNavigation: true }, operationsReadEpoch: () => 1, useCallback: fn => fn,
    boardRequest: { current: null }, AbortController, loadGeneration: { current: 0 }, traceNavigation: event => state.events.push(event),
    withinDeadline: async request => request.catch(() => null), supabase: { rpc: () => ({ abortSignal: async () => ({ error: true }) }) },
    readActiveOperationsScope: async () => ({ data: [{ id: "current" }] }),
    readOfficialConditionsForScope: async () => ({ data: [] }),
    readOperationsCache: async id => { assert.equal(id, "driver"); state.reads++;
      return { updates: [{ id: "saved" }], savedAt: "yesterday" }; },
    writeOperationsCache: async () => {}, refreshDrivingSnapshot: async () => {},
    ...overrides,
  };
  for (const name of ["Updates","Loading","Refreshing","LoadError","LoadErrorMessage","OfflineAt",
    "Official","OfficialHealth","OfficialLoadError","CanPost"]) {
    bindings["set" + name] = value => { state[name] = value; };
  }
  return { state, refresh: run(load + ";return load", bindings) };
}
test("no local owner cannot show clear conditions or access a saved board", async () => {
  const { state, refresh } = simulate({ userId: "" });
  await refresh();
  assert.equal(state.reads, 0); assert.equal(state.LoadError, true);
  assert.equal(state.Loading, false); assert.equal(state.CanPost, false);
  assert.ok(!board.includes("All clear for now"));
  assert.ok(!board.includes("supabase.auth.getUser()"));
});
test("stalled Operations reads show a timestamped saved board and recover on refresh", async () => {
  let offline = true;
  const { state, refresh } = simulate({ withinDeadline: async request => offline ? null : request });
  await refresh();
  assert.equal(state.OfflineAt, "yesterday"); assert.equal(state.LoadError, true);
  assert.deepEqual(state.Updates, [{ id: "saved" }]); assert.equal(state.Loading, false);
  offline = false; await refresh(true);
  assert.equal(state.OfflineAt, null); assert.equal(state.LoadError, false);
  assert.deepEqual(state.Updates, [{ id: "current" }]);
});
test("a failed request and unreadable cache leave a retryable board", async () => {
  const { state, refresh } = simulate({ readActiveOperationsScope: async () => { throw Error("offline"); },
    readOperationsCache: async () => { throw Error("storage"); } });
  await refresh();
  assert.equal(state.LoadError, true); assert.equal(state.Loading, false);
  assert.deepEqual(state.Updates, []);
});
test("late saved reads cannot overwrite a newer refresh", async () => {
  let release, started;
  const waiting = new Promise(resolve => { started = resolve; });
  let first = true;
  const { state, refresh } = simulate({ withinDeadline: async request => first ? null : request,
    readOperationsCache: () => new Promise(resolve => { release = resolve; started(); }) });
  const old = refresh(); await waiting;
  first = false; await refresh(true); release({ updates: ["stale"] }); await old;
  assert.deepEqual(state.Updates, [{ id: "current" }]); assert.equal(state.LoadError, false);
});
test("an unavailable posting check does not suppress a successful conditions read", async () => {
  const { state, refresh } = simulate({ supabase: { rpc: () => ({ abortSignal: async () => { throw Error("offline"); } }) } });
  await refresh();
  assert.deepEqual(state.Updates, [{ id: "current" }]);
  assert.equal(state.CanPost, false);
  assert.equal(state.LoadError, false);
});

function stalledBoard() {
  const pending = new Set();
  const stall = signal => new Promise(resolve => {
    const finish = () => { pending.delete(finish); resolve({ error: true }); };
    pending.add(finish);
    signal.addEventListener("abort", finish, { once: true });
  });
  const deadline = block(read("utils/offline-session.ts"), "export async function withinDeadline", "// Local route");
  const withinDeadline = run(deadline + ";return withinDeadline", { exports: {} });
  return { pending, ...simulate({
    withinDeadline, supabase: { rpc: () => ({ abortSignal: stall }) },
    readActiveOperationsScope: (_, __, signal) => stall(signal),
    readOfficialConditionsForScope: (_, __, signal) => stall(signal),
  }) };
}
test("three stalled board refreshes each release all four reads at the deadline", async t => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { pending, refresh, state } = stalledBoard();
  for (let i = 0; i < 3; i++) {
    const request = refresh();
    t.mock.timers.tick(7999);
    assert.equal(pending.size, 4);
    t.mock.timers.tick(1);
    await request;
    assert.equal(pending.size, 0);
    assert.equal(state.OfflineAt, "yesterday");
    t.mock.timers.tick(52000);
  }
});
test("replacement refresh cancels previous reads without cancelling the new ones", async t => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { pending, refresh, state } = stalledBoard();
  const old = refresh();
  const current = refresh();
  assert.equal(pending.size, 4);
  await old;
  assert.equal(state.reads, 0);
  assert.equal(pending.size, 4);
  t.mock.timers.tick(8000);
  await current;
  assert.equal(pending.size, 0);
  assert.equal(state.reads, 1);
});

const picker = block(board, "  const chooseArea =", "  const resolve =");
function simulatePicker() {
  const gps = Promise.withResolvers();
  const areas = [], alerts = [], saved = [];
  const handlers = run(picker + ";return {chooseArea, chooseNearbyArea, closeAreaPicker}", {
    nearbyGeneration: { current: 0 }, areaChosenManually: { current: false },
    directory: {}, locatingArea: false, userId: "driver",
    setArea: area => areas.push(area), setLocatingArea() {}, setAreaPickerOpen() {},
    setAreaPickerView() {}, setRecentAreaIds() {}, rememberRecentOperationsArea: async () => [],
    writeOperationsPreference: async (_, area) => saved.push(area),
    Location: { Accuracy: { Balanced: 1 }, requestForegroundPermissionsAsync: async () => ({ status: "granted" }),
      getCurrentPositionAsync: () => gps.promise },
    findNearbyOperationsArea: () => ({ scope_id: "area:nearby" }),
    Alert: { alert: title => alerts.push(title) },
  });
  return { ...handlers, gps, areas, alerts, saved };
}
for (const action of ["manual", "dismiss", "dismiss-error", "normal"]) {
  test("Near Me with delayed GPS and " + action, async () => {
    const p = simulatePicker();
    const lookup = p.chooseNearbyArea();
    await new Promise(setImmediate);
    if (action === "manual") await p.chooseArea("area:manual");
    if (action.startsWith("dismiss")) p.closeAreaPicker();
    if (action === "dismiss-error") p.gps.reject(Error("late"));
    else p.gps.resolve({ coords: { latitude: 1, longitude: 2 } });
    await lookup;
    const expected = action === "normal" ? ["area:nearby"] : action === "manual" ? ["area:manual"] : [];
    assert.deepEqual(p.areas, expected);
    assert.deepEqual(p.saved, expected);
    assert.deepEqual(p.alerts, []);
  });
}

test("leaving Operations during a refresh aborts reads and prevents late fallback", async () => {
  const start = board.indexOf("  useFocusEffect(", board.indexOf("    }, [userId]),", board.indexOf("const refreshUnread")));
  assert.ok(start >= 0);
  const effect = block(board.slice(start), "  useFocusEffect(", "  const chooseArea =");
  const boardRequest = { current: null }, loadGeneration = { current: 0 };
  let cleanup, request;
  const stalled = signal => new Promise(resolve => {
    signal.addEventListener("abort", () => resolve({ error: true }), { once: true });
  });
  const { state, refresh } = simulate({
    boardRequest, loadGeneration,
    supabase: { rpc: () => ({ abortSignal: stalled }) },
    readActiveOperationsScope: (_, __, signal) => stalled(signal),
    readOfficialConditionsForScope: (_, __, signal) => stalled(signal),
  });
  run(effect, {
    boardRequest, loadGeneration, useFocusEffect: fn => { cleanup = fn(); }, useCallback: fn => fn,
    AppState: { currentState: "active", addEventListener: () => ({ remove() {} }) },
    setInterval: () => 1, clearInterval() {}, load: (...args) => { request = refresh(...args); },
  });
  const signal = boardRequest.current.signal;
  cleanup();
  assert.equal(signal.aborted, true);
  await request;
  assert.equal(state.reads, 0);
  assert.equal(state.Updates, undefined);
});
