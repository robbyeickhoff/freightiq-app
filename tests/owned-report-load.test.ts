import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = ts.createSourceFile(
  "stop.tsx",
  readFileSync(new URL("../app/(tabs)/stop.tsx", import.meta.url), "utf8"),
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX,
);
let handler = "";
let reconnectEffect = "";
function visit(node: ts.Node) {
  if (ts.isFunctionDeclaration(node) && ["loadReports", "loadEntrance"].includes(node.name?.text ?? "")) {
    handler += node.getText(source) + "\n";
  }
  if (ts.isCallExpression(node) && node.expression.getText(source) === "useEffect" &&
      node.arguments[0]?.getText(source).includes("reconnectIntel.current")) {
    reconnectEffect = node.arguments[0].getText(source);
  }
  ts.forEachChild(node, visit);
}
visit(source);
assert.ok(handler && reconnectEffect);
const executable = ts.transpileModule(handler + "const reconnectIntel = {current: loadReports}; const start = " + reconnectEffect, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
}).outputText;

function harness() {
  const state: Record<string, unknown> = {
    myReportId: "previous-report",
    notes: "Unsaved entry",
    reports: [{ id: "cached-shared" }],
  };
  const own = {
    id: "my-report",
    stop_id: "stop",
    user_id: "me",
    notes: "My saved Intel",
    delivery_type: "Dock",
    truck_fit: "53'",
    back_in_required: true,
  };
  const shared = [{ ...own, id: "someone-else", user_id: "them", notes: "Their Intel" }];
  const alerts: unknown[][] = [];
  const sandbox: Record<string, any> = {
    sessionUserId: "me",
    startupRecovery: { offline: () => false, localDriver: () => sandbox.sessionUserId },
    stopId: "stop",
    reportLoadRequestRef: { current: 0 },
    entranceLoadRequestRef: { current: 0 },
    workingIntel: () => ({ getItem: async () => null }),
    readOwnedFreightIqStopEditor: async () => null,
    readFreightIqStop: async () => ({
      id: "stop", name: "Live stop", lat: 39, lng: -108, entrance_lat: 39.1, entrance_lng: -108.1,
    }),
    ownReportBaseline: {current: null},
    hasTemporaryReportId: () => false,
    inheritedCoreIntelRef: { current: {} },
    reportEditorInitializedRef: { current: false },
    reportEditorSnapshotRef: {
      current: { currentReportSnapshot: "draft", savedReportSnapshot: "saved" },
    },
    myReportId: "my-report",
    readOwnedFreightIqReport: async () => own,
    readFreightIqStopReports: async () => shared,
    getOfflineStopSnapshot: async () => null,
    getSharedCoreIntel: () => ({ deliveryType: null, truckFit: null, backInRequired: null }),
    freightIqReadMessage: (_error: unknown, fallback: string) => fallback,
    readStructuredContact: () => ({ people: [], checkInNotes: "My check-in" }),
    createReportSnapshot: JSON.stringify,
    loadVotesForReports: async () => {},
    Alert: { alert: (...args: unknown[]) => alerts.push(args) },
  };
  for (const match of handler.matchAll(/\b(set[A-Z]\w*)\(/g)) {
    const key = match[1].slice(3);
    sandbox[match[1]] = (value: unknown) => {
      state[key[0].toLowerCase() + key.slice(1)] = value;
    };
  }
  const context = vm.createContext(sandbox);
  vm.runInContext(executable, context);
  return {
    state,
    sandbox,
    alerts,
    own,
    start: () => vm.runInContext("start()", context) as (() => void) | undefined,
    load: () => vm.runInContext("loadReports()", context) as Promise<void>,
  };
}

test("own Intel loads even when shared reads are denied; cached reports stay", async () => {
  const h = harness();
  h.sandbox.readFreightIqStopReports = async () => {
    throw { code: "FREIGHTIQ_READ_THROTTLED" };
  };
  await h.load();
  assert.equal(h.state.myReportId, "my-report");
  assert.equal(h.state.notes, "My saved Intel");
  assert.equal(h.state.ownReportLoaded, true);
  assert.equal(h.state.reportsLoadError, true);
  assert.deepEqual(h.state.reports, [{ id: "cached-shared" }]);
  assert.equal(h.alerts.length, 0);
});

test("an own-read failure is not treated as no report or allowed to clear entries", async () => {
  const h = harness();
  h.sandbox.readOwnedFreightIqReport = async () => {
    throw new Error("fetch failed");
  };
  await h.load();
  assert.equal(h.state.ownReportLoaded, false);
  assert.equal(h.state.myReportId, "previous-report");
  assert.equal(h.state.notes, "Unsaved entry");
  assert.equal(h.alerts[0][0], "Couldn't load your Intel");
});

test("confirmed absence alone initializes a new report", async () => {
  const h = harness();
  h.sandbox.readOwnedFreightIqReport = async () => null;
  await h.load();
  assert.equal(h.state.myReportId, null);
  assert.equal(h.state.notes, "");
  assert.equal(h.state.ownReportLoaded, true);
});

test("own report comes from its dedicated endpoint, not another driver's shared report", async () => {
  const h = harness();
  await h.load();
  assert.equal(h.state.myReportId, "my-report");
  assert.equal(h.state.notes, "My saved Intel");
  assert.equal(h.state.reportsLoadError, false);
});

test("late read results cannot replace a newer load or an invalidated screen", async () => {
  const h = harness();
  let resolve!: (value: unknown) => void;
  h.sandbox.readOwnedFreightIqReport = () =>
    new Promise((r) => {
      resolve = r;
    });
  const pending = h.load();
  h.sandbox.reportLoadRequestRef.current++;
  resolve(h.own);
  await pending;
  assert.equal(h.state.notes, "Unsaved entry");
  assert.equal(h.state.myReportId, "previous-report");
  assert.equal(h.alerts.length, 0);
});

test("mismatched account response cannot initialize the editor", async () => {
  const h = harness();
  h.sandbox.readOwnedFreightIqReport = async () => ({ ...h.own, user_id: "them" });
  await h.load();
  assert.equal(h.state.ownReportLoaded, false);
  assert.equal(h.state.notes, "Unsaved entry");
});

test("a shared refresh preserves an in-progress own-report edit", async () => {
  const h = harness();
  h.sandbox.reportEditorInitializedRef.current = true;
  const original = {report: {...h.own, notes: "Original"}};
  h.sandbox.ownReportBaseline.current = original;
  await h.load();
  assert.equal(h.sandbox.ownReportBaseline.current, original);
  assert.equal(h.state.notes, "Unsaved entry");
  assert.equal(h.state.ownReportLoaded, true);
});

test("only a temporary ID may change during editing, without replacing the saved baseline", async () => {
  for (const temporary of [true, false]) {
    const h = harness();
    const original = { report: { ...h.own, id: "initial" } };
    h.sandbox.reportEditorInitializedRef.current = true;
    h.sandbox.myReportId = "initial";
    h.sandbox.ownReportBaseline.current = original;
    h.sandbox.hasTemporaryReportId = (report: unknown, id: string) =>
      temporary && report === original.report && id === "initial";
    await h.load();
    assert.equal(h.state.ownReportLoaded, temporary);
    assert.equal(h.sandbox.ownReportBaseline.current, original);
    assert.equal(h.state.notes, "Unsaved entry");
    assert.equal(h.alerts.length, temporary ? 0 : 1);
  }
});

test("shared reports still load vote counts without a contributor score request", async () => {
  const h = harness();
  const calls: string[][] = [];
  h.sandbox.loadVotesForReports = async (rows: { id: string }[]) => {
    calls.push(Array.from(rows, (row) => row.id));
  };
  await h.load();
  assert.deepEqual(calls, [["someone-else"]]);
  assert.equal(h.state.reportsLoadError, false);
  assert.equal(h.state.reportReadMessage, null);
  assert.doesNotMatch(source.text, /reputation/i);
});

function offlinePage() {
  const h = harness();
  let tick: (() => Promise<void>) | undefined;
  let listener: ((state: string) => void) | undefined;
  let delay = 0;
  h.state.offlineSavedAt = "saved";
  Object.assign(h.sandbox, {
    AbortController,
    isFocused: true, reportsLoaded: true, entranceLoaded: true, offlineSavedAt: "saved",
    isFreightIqReadThrottled: (error: any) => error.code === "FREIGHTIQ_READ_THROTTLED",
    AppState: {
      currentState: "active",
      addEventListener: (_event: string, fn: typeof listener) => {
        listener = fn;
        return { remove: () => { listener = undefined; } };
      },
    },
    setTimeout: (fn: typeof tick, ms: number) => {
      assert.equal(tick, undefined);
      tick = fn;
      delay = ms;
      return 1;
    },
    clearTimeout: () => { tick = undefined; },
  });
  return {
    ...h,
    delay: () => tick ? delay : null,
    change: (state: string) => { h.sandbox.AppState.currentState = state; listener?.(state); },
    fire: () => {
      const run = tick;
      assert.ok(run);
      tick = undefined;
      return run();
    },
  };
}

test("only a visible, fully loaded offline copy for a signed-in driver retries", () => {
  for (const key of ["isFocused", "reportsLoaded", "entranceLoaded", "offlineSavedAt", "sessionUserId", "stopId"]) {
    const page = offlinePage();
    page.sandbox[key] = null;
    assert.equal(page.start(), undefined);
    assert.equal(page.delay(), null);
  }
});

test("without a tap a failed shared read retries once, then restores reports and DZ together", async () => {
  const page = offlinePage();
  const reads: string[] = [];
  const original = page.sandbox.readFreightIqStopReports;
  page.sandbox.readFreightIqStopReports = async (id: string) => {
    reads.push(id);
    if (reads.length === 1) throw Error("offline");
    return original();
  };
  page.sandbox.readOwnedFreightIqReport = async (id: string, options: { requireLive: boolean }) => {
    reads.push(id + (options.requireLive ? "-live" : "-cache"));
    return page.own;
  };
  const cleanup = page.start()!;
  assert.equal(page.delay(), 15000);
  const first = page.fire();
  assert.equal(page.delay(), null);
  await first;
  assert.deepEqual(reads, ["stop"]);
  assert.equal(page.state.offlineSavedAt, "saved");
  assert.deepEqual(page.state.reports, [{ id: "cached-shared" }]);
  assert.equal(page.delay(), 15000);
  await page.fire();
  assert.deepEqual(reads, ["stop", "stop", "stop-live"]);
  assert.equal(page.state.offlineSavedAt, null);
  assert.equal(page.state.entranceLat, 39.1);
  assert.equal(page.state.currentStopName, "Live stop");
  assert.equal(page.state.notes, "My saved Intel");
  assert.equal(page.state.ownReportLoaded, true);
  assert.equal((page.state.reports as unknown[]).length, 1);
  assert.equal(page.alerts.length, 0);
  cleanup();
  assert.equal(page.delay(), null);
});

test("partial recovery never unlocks a stale copy, clears the draft or shows an alert", async () => {
  for (const field of ["readOwnedFreightIqReport", "readOwnedFreightIqStopEditor", "readFreightIqStop"]) {
    const page = offlinePage();
    page.sandbox[field] = async () => { throw Error("dropped"); };
    const cleanup = page.start()!;
    await page.fire();
    assert.equal(page.state.offlineSavedAt, "saved");
    assert.equal(page.state.notes, "Unsaved entry");
    assert.equal(page.alerts.length, 0);
    assert.equal(page.delay(), 15000);
    cleanup();
  }
});

test("background pauses reads, returning retries immediately, blur cancels late results", async () => {
  const page = offlinePage();
  let signal!: AbortSignal;
  let resolve!: (value: unknown) => void;
  page.sandbox.readFreightIqStop = (_id: string, options: { signal: AbortSignal }) => {
    signal = options.signal;
    return new Promise(r => { resolve = r; });
  };
  const cleanup = page.start()!;
  page.change("background");
  assert.equal(page.delay(), null);
  page.change("active");
  assert.equal(page.delay(), 0);
  const pending = page.fire();
  await new Promise(setImmediate);
  cleanup();
  assert.ok(signal.aborted);
  resolve({ name: "Late", lat: 33, lng: -111, entrance_lat: 33, entrance_lng: -111 });
  await pending;
  page.change("active");
  assert.equal(page.delay(), null);
  assert.equal(page.state.entranceLat, undefined);
  assert.equal(page.state.offlineSavedAt, "saved");
});

test("recovery respects a server wait and preserves an unfinished report", async () => {
  const page = offlinePage();
  const read = page.sandbox.readFreightIqStopReports;
  page.sandbox.readFreightIqStopReports = async () => {
    throw { code: "FREIGHTIQ_READ_THROTTLED", retryAfterSeconds: 90 };
  };
  page.sandbox.reportEditorInitializedRef.current = true;
  const cleanup = page.start()!;
  await page.fire();
  assert.ok(page.delay()! > 89000);
  page.sandbox.readFreightIqStopReports = read;
  await page.fire();
  assert.equal(page.state.notes, "Unsaved entry");
  assert.equal(page.state.offlineSavedAt, null);
  cleanup();
});

test("a missing stop or a response for a different stop cannot enable editing", async () => {
  for (const which of ["missing", "other-stop", "other-report"]) {
    const page = offlinePage();
    if (which === "other-report") {
      page.sandbox.readFreightIqStopReports = async () => [{ ...page.own, stop_id: "other" }];
    } else {
      page.sandbox.readFreightIqStop = async () =>
        which === "missing" ? null : { id: "other", lat: 39, lng: -108 };
    }
    const cleanup = page.start()!;
    await page.fire();
    assert.equal(page.state.offlineSavedAt, "saved");
    assert.equal(page.state.ownReportLoaded, undefined);
    assert.equal(page.state.currentStopName, undefined);
    cleanup();
  }
});

test("offline inherited fields refresh when the driver has no report", async () => {
  const page = offlinePage();
  page.sandbox.readOwnedFreightIqReport = async () => null;
  page.sandbox.myReportId = null;
  page.sandbox.readFreightIqStopReports = async () => { throw Error("offline"); };
  page.sandbox.getOfflineStopSnapshot = async () => ({ savedAt: "saved", reports: [page.own] });
  page.sandbox.getSharedCoreIntel = (rows: { truck_fit: string }[]) =>
    ({ truckFit: rows[0].truck_fit, deliveryType: null, backInRequired: null });
  await page.load();
  assert.equal(page.state.truckFit, "53'");
  assert.ok(page.state.savedReportSnapshot);
  page.sandbox.reportEditorSnapshotRef.current = {
    savedReportSnapshot: page.state.savedReportSnapshot,
    currentReportSnapshot: page.state.savedReportSnapshot,
  };
  page.sandbox.readFreightIqStopReports = async () => [{ ...page.own, truck_fit: "40'" }];
  const cleanup = page.start()!;
  await page.fire();
  assert.equal(page.state.truckFit, "40'");
  assert.equal(page.state.offlineSavedAt, null);
  cleanup();
});
