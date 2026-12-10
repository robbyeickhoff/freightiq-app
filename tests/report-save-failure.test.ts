import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// Execute the actual screen handler without loading React Native. This verifies its
// async boundary and effects, not native rendering, persistence across exit, or Auth.
const source = ts.createSourceFile(
  "stop.tsx",
  readFileSync(new URL("../app/(tabs)/stop.tsx", import.meta.url), "utf8"),
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX,
);
const handlers = new Map<string, string>();
function visit(node: ts.Node) {
  if (ts.isFunctionDeclaration(node) && node.name) {
    handlers.set(node.name.text, node.getText(source));
  }
  ts.forEachChild(node, visit);
}
visit(source);
assert.ok(handlers.has("saveMyReport"));
assert.ok(handlers.has("saveQuickIntel"));
const executable = ts.transpileModule(
  `${handlers.get("saveMyReport")}\n${handlers.get("saveQuickIntel")}\n${handlers.get("ensureOwnReportLoaded")}\n${handlers.get("cancelQuickIntel")}`,
  { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } },
).outputText;

function harness() {
  const alerts: string[][] = [];
  const busy: boolean[] = [];
  const closes: boolean[] = [];
  let writes = 0;
  let cacheWrites = 0;
  let navigations = 0;
  let sharedReads = 0;
  let queuedReport: Record<string, unknown> | undefined;
  const state = {
    readFailure: false,
    writeFailure: false,
    missing: false,
    signedIn: true,
  };
  const sandbox = {
    sessionUserId: "fictional-user",
    ownReportLoaded: true,
    stopId: "fictional-stop",
    title: "Fictional stop",
    loading: false,
    contactEditorOpen: false,
    originalContact: { current: { scrollY: 180 } },
    restoreContactScrollY: { current: null as number | null },
    quickIntelFromPreview: false,
    quickIntelOriginal: { current: { truckFit: "48'", deliveryType: "Liftgate", backInRequired: false } },
    ownReportBaseline: { current: { report: null as Record<string, unknown> | null } },
    setContactPeople() {},
    setCheckInNotes() {},
    setContactEditorOpen: (value: boolean) => closes.push(value),
    myReportId: null as string | null,
    contactPeople: [],
    deliverFromType: "Dock",
    deliverFromDetails: "Draft approach",
    approachHint: "Draft entrance",
    checkInNotes: "Draft check-in",
    notes: "Draft Intel",
    deliveryType: "Dock",
    truckFit: "53'",
    backInRequired: true,
    currentReportSnapshot: "draft-snapshot",
    inheritedCoreIntelRef: { current: {} },
    requireSignedIn: async () => (state.signedIn ? "fictional-user" : null),
    findSensitiveSharedIntel: () => [],
    composeLegacyContact: () => "",
    isValidPhone: () => true,
    formatPhoneDisplay: (value: string) => value,
    Keyboard: { dismiss() {} },
    Alert: { alert: (...args: string[]) => alerts.push(args) },
    setLoading: (value: boolean) => busy.push(value),
    saveStopChange: async (_kind: string, _stopId: string, _title: string, fields: Record<string, unknown>) => {
      writes++;
      queuedReport = fields;
      if (state.missing || state.writeFailure) throw new Error("Local save failed.");
    },
    setTruckFit: (value: string) => { sandbox.truckFit = value; },
    setDeliveryType: (value: string) => { sandbox.deliveryType = value; },
    setBackInRequired: (value: boolean) => { sandbox.backInRequired = value; },
    AsyncStorage: {
      getItem: async () => null,
      setItem: async () => {
        cacheWrites++;
      },
    },
    stopKey: (id: string) => id,
    setSavedReportSnapshot() {},
    setAdditionalIntelOpen: (value: boolean) => closes.push(value),
    setQuickIntelOpen: (value: boolean) => closes.push(value),
    loadReports: async () => {
      sharedReads++;
      // The real loader catches read failures internally.
    },
    returnToMap: () => {
      navigations++;
    },
  };
  const context = vm.createContext(sandbox);
  vm.runInContext(executable, context);
  return {
    state,
    sandbox,
    alerts,
    busy,
    closes,
    counts: () => ({ writes, cacheWrites, navigations }),
    sharedReadCount: () => sharedReads,
    queuedReport: () => queuedReport,
    saveContact: () => vm.runInContext("saveMyReport({ contactOnly: true, stayOnIntel: true })", context) as Promise<void>,
    save: () => vm.runInContext("saveMyReport()", context) as Promise<void>,
    quickSave: () => vm.runInContext("saveQuickIntel()", context) as Promise<void>,
    cancelQuick: () => vm.runInContext("cancelQuickIntel()", context) as Promise<void>,
  };
}

for (const quick of [false, true]) {
  test(`${quick ? "Quick" : "Additional"} Intel returns after the local save when reading is limited`, async () => {
    const h = harness();
    h.state.readFailure = true;
    await assert.doesNotReject(quick ? h.quickSave() : h.save());
    assert.deepEqual(h.busy, [true, false]);
    assert.deepEqual(h.counts(), { writes: 1, cacheWrites: 1, navigations: quick ? 0 : 1 });
    assert.equal(h.sharedReadCount(), quick ? 1 : 0);
    assert.deepEqual(h.closes, [false, false]);
    assert.equal(h.sandbox.notes, "Draft Intel");
    assert.equal(h.sandbox.checkInNotes, "Draft check-in");
    assert.deepEqual(h.alerts, []);
  });
}

test("an unavailable local save retains entries without success", async () => {
  const h = harness();
  h.state.missing = true;
  await h.save();
  assert.equal(h.alerts[0][0], "Could not save on this phone");
  assert.match(h.alerts[0][1], /entries are still here/);
  assert.deepEqual(h.counts(), { writes: 1, cacheWrites: 0, navigations: 0 });
  assert.equal(h.sandbox.notes, "Draft Intel");
  assert.equal(h.sharedReadCount(), 0);
  assert.deepEqual(h.busy, [true, false]);
  assert.deepEqual(h.closes, []);
});

test("failed write does not claim success, clear entries or retry automatically", async () => {
  const h = harness();
  h.state.writeFailure = true;
  await h.save();
  assert.equal(h.alerts.length, 1);
  assert.equal(h.alerts[0][0], "Could not save on this phone");
  assert.match(h.alerts[0][1], /Please try again/);
  assert.deepEqual(h.counts(), { writes: 1, cacheWrites: 0, navigations: 0 });
  assert.equal(h.sandbox.myReportId, null);
  assert.equal(h.sandbox.notes, "Draft Intel");
  assert.deepEqual(h.busy, [true, false]);
  assert.deepEqual(h.closes, []);
});

test("manual retry after failed write succeeds even while shared reads are limited", async () => {
  const h = harness();
  h.state.readFailure = true;
  h.state.writeFailure = true;
  await h.save();
  h.state.writeFailure = false;
  await h.save();
  assert.deepEqual(h.busy, [true, false, true, false]);
  assert.deepEqual(h.counts(), { writes: 2, cacheWrites: 1, navigations: 1 });
  assert.equal(h.sharedReadCount(), 0);
  assert.equal(h.alerts.length, 1);
  assert.deepEqual(h.closes, [false, false]);
});

test("signed-out guard still prevents writes", async () => {
  const h = harness();
  h.state.signedIn = false;
  await h.save();
  assert.equal(h.counts().writes, 0);
  assert.deepEqual(h.busy, []);
});

test("unconfirmed own-report load prevents a duplicate save and preserves entries", async () => {
  const h = harness();
  h.sandbox.ownReportLoaded = false;
  await h.save();
  assert.equal(h.counts().writes, 0);
  assert.equal(h.sandbox.notes, "Draft Intel");
  assert.equal(h.alerts[0][0], "Intel not ready");
});

test("a changed signed-in account cannot save the previous account's form", async () => {
  const h = harness();
  h.sandbox.sessionUserId = "previous-user";
  await h.save();
  assert.equal(h.counts().writes, 0);
});

test("Quick Intel from the map preview still saves back to the preview", async () => {
  const h = harness();
  h.sandbox.quickIntelFromPreview = true;
  await h.quickSave();
  assert.equal(h.counts().navigations, 1);
  assert.equal(h.sharedReadCount(), 0);
});

test("Back or Cancel from Stop Intel discards the Quick Intel draft in place", async () => {
  const h = harness();
  await h.cancelQuick();
  assert.deepEqual(h.closes, [false]);
  assert.equal(h.counts().navigations, 0);
  assert.equal(h.sharedReadCount(), 0);
  assert.equal(h.sandbox.truckFit, "48'");
  assert.equal(h.sandbox.deliveryType, "Liftgate");
  assert.equal(h.sandbox.backInRequired, false);
});

test("saving Contact / Check-In preserves the other saved report fields", async () => {
  const h = harness();
  h.sandbox.ownReportBaseline.current.report = {
    deliver_from_type: "Ground",
    deliver_from_details: "Use the east side",
    approach_hint: "From the south",
    back_in_required: false,
    truck_fit: "48'",
    delivery_type: "Liftgate",
    notes: "Keep this saved note",
  };
  await h.saveContact();
  const queued = h.queuedReport();
  assert.equal(queued?.check_in_notes, "Draft check-in");
  assert.equal(queued?.notes, "Keep this saved note");
  assert.equal(queued?.truck_fit, "48'");
  assert.equal(queued?.delivery_type, "Liftgate");
  assert.equal(queued?.back_in_required, false);
  assert.equal(queued?.approach_hint, "From the south");
  assert.equal(h.counts().navigations, 0);
  assert.deepEqual(h.closes, [false, false, false]);
  assert.equal(h.sandbox.restoreContactScrollY.current, 180);
});

test("a failed Contact / Check-In save leaves its editor open", async () => {
  const h = harness();
  h.state.writeFailure = true;
  await h.saveContact();
  assert.equal(h.alerts[0][0], "Could not save on this phone");
  assert.equal(h.counts().navigations, 0);
  assert.deepEqual(h.closes, []);
});

test("Back to Map from Core Intel returns without waiting on a report reload", async () => {
  const h = harness();
  h.sandbox.quickIntelFromPreview = true;
  await h.cancelQuick();
  assert.equal(h.counts().navigations, 1);
  assert.equal(h.sharedReadCount(), 0);
});
