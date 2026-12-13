import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = ts.createSourceFile(
  "index.tsx",
  readFileSync(new URL("../app/(tabs)/(map)/index.tsx", import.meta.url), "utf8"),
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX,
);
const snippets = new Map<string, string>();
const calls: ts.CallExpression[] = [];
function visit(node: ts.Node) {
  if (ts.isFunctionDeclaration(node) && node.name) {
    snippets.set(node.name.text, node.getText(source));
  }
  if (
    ts.isBinaryExpression(node) &&
    node.left.getText(source) === "refreshPreviewAfterSyncRef.current"
  ) {
    snippets.set("previewRefresh", node.getText(source));
  }
  if (ts.isVariableDeclaration(node) && ["previewStats", "previewPinStatus", "pinKeyItems", "showStopKey"].includes(node.name.getText(source))) {
    snippets.set(node.name.getText(source), `var ${node.getText(source)}`);
  }
  if (ts.isCallExpression(node)) {
    const name = node.expression.getText(source);
    if (name === "loadCloudReportStats" || name === "readFreightIqStopStats") calls.push(node);
    if (name === "useEffect" && node.getText(source).includes("setKeyExpanded(false)")) {
      snippets.set("resetKey", node.getText(source));
    }
    if (name === "useEffect" && node.getText(source).includes("previewStats?.liveNetVotes")) {
      snippets.set("refreshPin", node.getText(source));
    }
    if (name === "useEffect" && node.getText(source).includes("subscribeStopChanges(refresh)")) {
      snippets.set("previewEffect", node.getText(source));
    }
  }
  ts.forEachChild(node, visit);
}
visit(source);

function runMapCode(context: vm.Context, ...names: string[]) {
  const code = names.map((name) => {
    const fn = snippets.get(name);
    assert.ok(fn, `Missing map code for ${name}`);
    return fn;
  });
  vm.runInContext(
    ts.transpileModule(code.join(";\n"), {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None, jsx: ts.JsxEmit.React },
    }).outputText,
    context,
  );
}

test("saved offline reports reproduce the preview summary without a cloud read", () => {
  const context = vm.createContext({ Map });
  runMapCode(context, "summarizeOfflineReports");
  const result = vm.runInContext(
    `summarizeOfflineReports(${JSON.stringify({
      stopId: "saved-stop",
      reports: [
        {
          id: "newer",
          updated_at: "2026-10-24T15:00:00.000Z",
          username: "Driver B",
          delivery_type: "Dock",
          truck_fit: "53'",
          back_in_required: true,
          vote_up_count: 2,
          vote_down_count: 0,
        },
        {
          id: "older",
          updated_at: "2026-10-24T14:00:00.000Z",
          username: "Driver A",
          delivery_type: "Forklift",
          truck_fit: "53'",
          back_in_required: false,
          vote_up_count: 1,
          vote_down_count: 1,
        },
      ],
    })})`,
    context,
  );

  assert.deepEqual(JSON.parse(JSON.stringify(result)), {
    stats: {
      count: 2,
      latestUsername: "Driver B",
      deliveryType: "Mixed",
      truckFit: "53'",
      backInRequired: null,
    },
    score: { up: 3, down: 1 },
  });
});

test("failed live preview reads use only a deliberate saved offline stop", () => {
  const text = source.getFullText();
  assert.match(snippets.get("selectStop")!, /restorePreviewSummary\(p\.id, reportStatsRequestId\)/);
  assert.match(snippets.get("restorePreviewSummary")!, /await loadSavedOfflineStop\(stopId\)/);
  assert.match(snippets.get("restorePreviewSummary")!, /applyOfflineReportSummary\(snapshot\)/);
  assert.match(text, /snapshot\.stop\.entrance_lat/);
});

test("only selection and the active preview may request a single stop summary", () => {
  const sites = calls.map((call) => {
    let parent: ts.Node | undefined = call.parent;
    while (parent && !ts.isFunctionDeclaration(parent) && !ts.isArrowFunction(parent)) {
      parent = parent.parent;
    }
    assert.ok(parent);
    const owner = ts.isFunctionDeclaration(parent)
      ? parent.name?.text
      : ts.isBinaryExpression(parent.parent)
        ? parent.parent.left.getText(source)
        : "unexpected callback";
    return [owner, call.expression.getText(source), call.arguments[0].getText(source)];
  });
  assert.deepEqual(sites.sort(), [
    ["loadCloudReportStats", "readFreightIqStopStats", "[stopId]"],
    ["refreshPreviewAfterSyncRef.current", "loadCloudReportStats", "stop.id"],
    ["selectStop", "loadCloudReportStats", "p.id"],
  ]);
});

test("Show Stops displays 500 pins and a pending local stop without fetching any summaries", async () => {
  const pins = Array.from({ length: 500 }, (_, i) => ({
    id: String(i), lat: 38, lng: -108, pin_status: ["intel", "empty", "upvoted"][i % 3],
  }));
  let viewportReads = 0;
  const noop = () => {};
  const requests: string[][] = [];
  let shown: string[] = [];
  const context = vm.createContext({
    region: { latitude: 38, longitude: -108, latitudeDelta: 3, longitudeDelta: 3 },
    showingStops: false,
    setStopNotice: (message: string | null) => { context.notice = message; },
    deliveryZoneInspectionSource: null,
    stopLayerLoadingRef: { current: false },
    stopLayerRequestIdRef: { current: 0 },
    readFreightIqStopsInRegion: async (_region: unknown, options: { includeIntel: boolean }) => {
      assert.equal(options.includeIntel, true);
      viewportReads++;
      return pins;
    },
    setPinStatuses: (statuses: Map<string, string>) => { context.pinStatuses = statuses; },
    intelByStopId: {},
    scoreByStopId: { "1": { up: 3, down: 0 } },
    reportStatsByStopId: { "1": { count: 3 } },
    readFreightIqStopStats: async (ids: string[]) => {
      requests.push(ids);
      return [];
    },
    supabase: {
      auth: { getSession: async () => ({ data: { session: { user: { id: "driver" } } } }) },
    },
    loadStopChanges: async () => [
      { kind: "create", stopId: "pending", payload: { lat: 39, lng: -108 } },
    ],
    setPins: (rows: { id: string }[]) => {
      shown = Array.from(rows, (row) => row.id);
    },
    setStopLayerLoading: noop,
    setStopLayerVisible: noop,
    setClusterPoints: noop,
    setSelectedStopId: noop,
    setSelectedStop: noop,
    resetSelectedEntranceState: noop,
    Alert: { alert: noop },
  });
  runMapCode(
    context,
    "refreshStopsInView",
    "bboxFromRegion",
    "stopLayerMessage",
    "viewportPinStatuses",
    "pinStatus",
    "sanitizePins",
    "mergePinsById",
    "loadCloudReportStats",
    "resolveStopHasIntel",
  );
  await context.refreshStopsInView();
  assert.deepEqual(shown, [...pins.map((pin) => pin.id), "pending"]);
  assert.deepEqual(requests, []);
  assert.equal(viewportReads, 1);
  assert.equal(context.notice, "Showing 500 stops. Zoom in to narrow the area.");
  for (const pin of pins) assert.equal(context.pinStatus(pin.id), pin.pin_status);
  assert.equal(context.pinStatus("pending"), null);
  assert.equal(context.viewportPinStatuses([{ id: "legacy" }, { id: "bad", pin_status: "other" }]).size, 0);
  context.pinStatuses = new Map();
  assert.equal(context.pinStatus("1"), "upvoted");
  assert.equal(context.pinStatus("0"), null);
  assert.equal(context.resolveStopHasIntel("1", { "1": false }, {}), null);
  assert.equal(context.resolveStopHasIntel("1", {}, { "1": { count: 1 } }), true);
});

test("pin colors distinguish partial Intel, helpful reports, confirmed empty and unknown", () => {
  const context = vm.createContext({
    React: { createElement: (_component: unknown, props: { color: string }) => props.color },
    StopMapMarker: () => {},
  });
  runMapCode(context, "pinKeyItems", "StopMarkerVisual");
  assert.equal(context.StopMarkerVisual({ status: "intel" }), "green");
  assert.equal(context.StopMarkerVisual({ status: "upvoted" }), "#facc15");
  assert.equal(context.StopMarkerVisual({ status: "empty" }), "red");
  assert.equal(context.StopMarkerVisual({ status: null }), "#9ca3af");
});

test("the map key uses the same statuses as pins and stays off the preview", () => {
  const context = vm.createContext({});
  runMapCode(context, "pinKeyItems", "resolvedPreviewPinStatus");
  const label = (count: number, votes: number, zone: boolean | null) => {
    const status = context.resolvedPreviewPinStatus({ count, liveNetVotes: votes }, zone);
    return context.pinKeyItems.find((item: {status: string}) => item.status === status)?.label;
  };
  assert.equal(label(1, 2, null), "Driver-recommended Intel");
  assert.equal(label(1, 1, null), "Intel available");
  assert.equal(label(0, 0, true), "Intel available");
  assert.equal(label(0, 0, false), "No Intel yet");
  assert.equal(label(0, 0, null), undefined);
  assert.equal(context.resolvedPreviewPinStatus(undefined, false), null);
  const text = source.getFullText();
  assert.doesNotMatch(text, /previewPinRow|showPinExplanation|"Stops shown"/);
  assert.match(text, /showStopKey && keyExpanded/);
  assert.match(text, /showStopKey \? \(\s*<AppButton\s*accessibilityLabel="Stop pin key"/);
});

test("the main map key resets when hidden and never opens automatically", () => {
  const text = source.getFullText();
  assert.match(text, /const \[keyExpanded, setKeyExpanded\] = useState\(false\)/);
  assert.doesNotMatch(text, /useStopMapKey|mfi:stop-map-key/);
  const mainMap = {
    showingStops: true, routeAddMode: false, mergeMode: false, deliveryZoneInspectionSource: null,
    showPreview: false, nearbyStopsOpen: false, newPinOpen: false,
  };
  let expanded = false;
  const context = vm.createContext({
    useEffect: (effect: () => void) => effect(),
    setKeyExpanded: (value: boolean) => { expanded = value; },
  });
  function render(overrides = {}) {
    Object.assign(context, mainMap, overrides);
    runMapCode(context, "showStopKey", "resetKey");
    return context.showStopKey;
  }
  assert.equal(render(), true);
  assert.equal(expanded, false);
  for (const hidden of [
    { showingStops: false }, { showPreview: true }, { routeAddMode: true }, { mergeMode: true },
    { deliveryZoneInspectionSource: "preview" }, { deliveryZoneInspectionSource: "route" },
    { deliveryZoneInspectionSource: "stop-intel" }, { nearbyStopsOpen: true }, { newPinOpen: true },
  ]) {
    expanded = true;
    assert.equal(render(), true);
    assert.equal(expanded, true);
    assert.equal(render(hidden), false);
    assert.equal(render(), true);
    assert.equal(expanded, false);
  }
});

test("ordinary loads are silent and only actual server rows count toward the limit", () => {
  const context = vm.createContext({});
  runMapCode(context, "stopLayerMessage");
  assert.equal(context.stopLayerMessage(0, false), "No stops in this area. Move the map or zoom out.");
  for (const count of [0, 1, 18, 499]) assert.equal(context.stopLayerMessage(count, true), null);
  assert.equal(context.stopLayerMessage(500, true), "Showing 500 stops. Zoom in to narrow the area.");
});

test("only a resolved live preview changes its own pin and a missing zone response cannot turn it red", () => {
  const context = vm.createContext({
    useEffect: (effect: () => void) => effect(),
    selectedStopId: "open",
    selectedReportStatsStatus: "resolved",
    selectedEntranceStatus: "loading",
    selectedEntrance: null,
    scoreByStopId: {},
    pinStatuses: new Map([["other", "upvoted"]]),
    setPinStatuses: (update: (prev: Map<string, string>) => Map<string, string>) => {
      context.pinStatuses = update(context.pinStatuses);
    },
  });
  function refresh(stats: object, expected: string) {
    context.reportStatsByStopId = { open: stats };
    runMapCode(context, "resolvedPreviewPinStatus", "previewStats", "previewPinStatus", "refreshPin");
    assert.equal(context.pinStatuses.get("open"), expected);
    assert.equal(context.pinStatuses.get("other"), "upvoted");
  }
  refresh({ count: 1, liveNetVotes: 2 }, "upvoted");
  refresh({ count: 1, liveNetVotes: 1 }, "intel");
  refresh({ count: 0, liveNetVotes: 0 }, "intel");
  context.selectedEntranceStatus = "resolved";
  refresh({ count: 0 }, "intel"); // offline snapshot
  context.selectedReportStatsStatus = "error";
  refresh({ count: 0, liveNetVotes: 0 }, "intel");
  context.selectedReportStatsStatus = "resolved";
  refresh({ count: 0, liveNetVotes: 0 }, "empty");
  context.selectedEntrance = { lat: 38, lng: -108 };
  refresh({ count: 0, liveNetVotes: 0 }, "intel");
});

test("only an opted-in viewport asks for pin status, using the original bounds and cap", async () => {
  const reader = ts.createSourceFile("reads.ts", readFileSync(
    new URL("../utils/freightiq-stop-reads.ts", import.meta.url), "utf8",
  ), ts.ScriptTarget.Latest, true);
  const code = reader.statements.filter(ts.isFunctionDeclaration)
    .filter((fn) => fn.name?.text === "readFreightIqStopsInRegion")
    .map((fn) => fn.getText(reader).replace(/^export /, "")).join("");
  const context = vm.createContext({
    regionBounds: () => ({ south: 1, west: 2, north: 3, east: 4 }),
    readGuardedFreightIq: (operation: string, args: object) => ({ operation, ...args }),
  });
  vm.runInContext(ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText, context);
  const expected = {
    operation: "map_bounds", p_south_lat: 1, p_west_lng: 2, p_north_lat: 3, p_east_lng: 4, p_result_limit: 500,
  };
  assert.deepEqual(await context.readFreightIqStopsInRegion({}), expected);
  assert.deepEqual(await context.readFreightIqStopsInRegion({}, { includeIntel: true }), { ...expected, p_include_intel: true });
});

for (const outcome of [
  "success",
  "empty",
  "throttled",
  "offline",
  "missing",
  "wrong stop",
] as const) {
  test(`selected-stop summary ${outcome} preserves unrelated cached summaries`, async () => {
    const calls: string[][] = [];
    let stats: Record<string, unknown> = { other: { count: 7 }, selected: { count: 2 } };
    let scores: Record<string, unknown> = { other: { up: 3, down: 0 } };
    const originalStats = stats;
    const originalScores = scores;
    const context = vm.createContext({
      selectedReportStatsRequestIdRef: { current: 1 },
      PREVIEW_REPORT_STATS_TIMEOUT_MS: 12000,
      setTimeout,
      clearTimeout,
      readFreightIqStopStats: async (ids: string[]) => {
        calls.push(Array.from(ids));
        if (outcome === "throttled" || outcome === "offline") throw new Error(outcome);
        if (outcome === "wrong stop") return [{ stop_id: "other", report_count: 10 }];
        if (outcome === "empty") return [{ stop_id: "selected", report_count: 0 }];
        return outcome === "missing" ? [] : [{ stop_id: "selected", report_count: 4 }];
      },
      isFreightIqReadThrottled: (error: Error) => error.message === "throttled",
      setReportStatsByStopId: (update: (previous: typeof stats) => typeof stats) => {
        stats = update(stats);
      },
      setScoreByStopId: (update: (previous: typeof scores) => typeof scores) => {
        scores = update(scores);
      },
      console: { log() {} },
    });
    runMapCode(context, "resolveWithin", "loadCloudReportStats");
    const result = await context.loadCloudReportStats("selected", 1);
    assert.deepEqual(calls, [["selected"]]);
    const resolved = outcome === "success" || outcome === "empty";
    assert.equal(result, resolved);
    assert.equal(stats.other, originalStats.other);
    assert.equal(scores.other, originalScores.other);
    if (!resolved) {
      assert.equal(stats, originalStats);
      assert.equal(scores, originalScores);
    } else {
      assert.equal((stats.selected as { count: number }).count, outcome === "empty" ? 0 : 4);
    }
  });
}

function previewHarness() {
  const reads: string[][] = [];
  const entrances: string[] = [];
  const context = vm.createContext({
    selectedStopRef: { current: { id: "open" } },
    appIsActive: true,
    mapFocused: true,
    previewVisible: true,
    refreshPreviewAfterSyncRef: {},
    selectedReportStatsRequestIdRef: { current: 0 },
    selectedReportStatsStatus: "error",
    PREVIEW_REPORT_STATS_TIMEOUT_MS: 12000,
    setTimeout,
    clearTimeout,
    readFreightIqStopStats: async (ids: string[]) => {
      reads.push(Array.from(ids));
      return [{ stop_id: ids[0], report_count: 2, vote_up_count: 5, truck_fit: "28'" }];
    },
    setSelectedReportStatsStatus: (value: string) => {
      context.selectedReportStatsStatus = value;
    },
    setReportStatsByStopId: (update: (prev: object) => object) => {
      context.stats = update({});
    },
    setScoreByStopId: (update: (prev: object) => object) => {
      context.scores = update({});
    },
    loadSelectedEntranceForStop: async (stop: { id: string }) => {
      entrances.push(stop.id);
    },
    useEffect: (effect: () => () => void) => {
      context.cleanup = effect();
    },
    subscribeStopChanges: (refresh: () => void) => {
      context.onSync = refresh;
      return () => {
        context.onSync = undefined;
      };
    },
    setInterval: (refresh: () => void, ms: number) => {
      context.retry = refresh;
      return ms;
    },
    clearInterval: () => {
      context.retry = undefined;
    },
  });
  runMapCode(
    context,
    "resolveWithin",
    "loadCloudReportStats",
    "restorePreviewSummary",
    "previewRefresh",
    "previewEffect",
  );
  return { context, reads, entrances, refresh: context.refreshPreviewAfterSyncRef.current };
}

test("retry and sync refresh only the currently open preview, then unsubscribe on cleanup", async () => {
  const { context, reads, entrances } = previewHarness();
  context.retry();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(context.selectedReportStatsStatus, "resolved");
  assert.equal(context.stats.open.truckFit, "28'");
  assert.equal(context.scores.open.up, 5);
  context.selectedStopRef.current = { id: "next" };
  context.onSync();
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(reads, [["open"], ["next"]]);
  assert.deepEqual(entrances, ["open", "next"]);
  context.cleanup();
  assert.equal(context.onSync, undefined);
  assert.equal(context.retry, undefined);
});

test("refresh skips hidden, background and unselected previews", async () => {
  const { context, reads, refresh } = previewHarness();
  context.mapFocused = false;
  await refresh();
  context.mapFocused = true;
  context.previewVisible = false;
  await refresh();
  context.previewVisible = true;
  context.appIsActive = false;
  await refresh();
  context.appIsActive = true;
  context.selectedStopRef.current = null;
  await refresh();
  assert.deepEqual(reads, []);
});

test("a failed refresh during opening offers a retry instead of staying on Checking", async () => {
  const { context, refresh } = previewHarness();
  context.selectedReportStatsStatus = "loading";
  const read = context.readFreightIqStopStats;
  context.readFreightIqStopStats = async () => [];
  context.loadSavedOfflineStop = async () => null;
  await refresh();
  assert.equal(context.selectedReportStatsStatus, "error");
  context.readFreightIqStopStats = read;
  await refresh();
  assert.equal(context.selectedReportStatsStatus, "resolved");
  assert.equal(context.stats.open.count, 2);
});

test("a refresh timeout during opening uses the saved copy of that stop", async () => {
  const { context, refresh } = previewHarness();
  context.selectedReportStatsStatus = "loading";
  context.PREVIEW_REPORT_STATS_TIMEOUT_MS = 1;
  context.readFreightIqStopStats = () => new Promise(() => {});
  context.loadSavedOfflineStop = async (stopId: string) => ({ stopId });
  context.applyOfflineReportSummary = (saved: { stopId: string }) => {
    context.saved = saved.stopId;
  };
  await refresh();
  assert.equal(context.saved, "open");
  assert.equal(context.selectedReportStatsStatus, "resolved");
});

test("a delayed result cannot replace a newer summary, vote count or entrance", async () => {
  const { context, refresh, entrances } = previewHarness();
  const read = context.readFreightIqStopStats;
  let finish!: () => void;
  context.readFreightIqStopStats = () =>
    new Promise((resolve) => {
      finish = () => resolve([{ stop_id: "open", report_count: 1, vote_up_count: 0 }]);
    });
  const older = refresh();
  context.readFreightIqStopStats = read;
  await refresh(false);
  finish();
  await older;
  assert.equal(context.stats.open.count, 2);
  assert.equal(context.scores.open.up, 5);
  assert.deepEqual(entrances, []);
});
