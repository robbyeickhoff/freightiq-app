const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  ts = require("typescript"),
  vm = require("node:vm");
const { compile } = require("./helpers/manifest-storage.cjs");
const { pendingReportSnapshot } = compile("utils/stop-sync-queue.ts")({
  "@react-native-async-storage/async-storage": {}, "expo-crypto": {}, "./stop-sync-storage": {},
});
function harness() {
  const values = new Map();
  let user = "owner",
    changes = [];
  const exports = {};
  const storage = {
    getItem: async (k) => values.get(k) ?? null,
    setItem: async (k, v) => values.set(k, v),
  };
  vm.runInNewContext(
    ts.transpileModule(fs.readFileSync("utils/stop-sync-local.ts", "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText,
    {
      exports,
      require: (n) =>
        n === "./stop-intel-storage"
          ? { withIntelStorage: (_user, work) => work(storage) }
          : n === "./supabase"
            ? {
                supabase: {
                  auth: { getSession: async () => ({ data: { session: { user: { id: user } } } }) },
                },
              }
            : n === "./stop-sync-queue"
              ? { pendingReportSnapshot, loadStopChanges: async (u) => changes.filter((x) => x.userId === u) }
              : require(n),
      JSON,
      Error,
    },
  );
  return {
    read: exports.localStopRead,
    setUser: (v) => (user = v),
    setChanges: (v) => (changes = v),
  };
}
const offline = async () => {
  throw Error("offline");
};
test("cached stop and own report remain editable offline; pending values survive a stale cloud response", async () => {
  const h = harness();
  await h.read("stop", "s", async () => ({ id: "s", name: "Old", address: "1 Main" }));
  await h.read("report", "s", async () => ({
    id: "r",
    stop_id: "s",
    user_id: "owner",
    notes: "Old Intel",
  }));
  h.setChanges([
    { userId: "owner", stopId: "s", kind: "details", payload: { name: "New" } },
    { id: "queued", userId: "owner", stopId: "s", kind: "report", payload: { notes: "New Intel" } },
  ]);
  assert.equal((await h.read("stop", "s", offline)).name, "New");
  assert.equal((await h.read("report", "s", offline)).notes, "New Intel");
  assert.equal((await h.read("stop", "s", async () => ({ id: "s", name: "Old" }))).name, "New");
  h.setUser("other");
  await assert.rejects(h.read("stop", "s", offline));
});
test("a pending creation is available after restart without fabricating ownership for unrelated edits", async () => {
  const h = harness();
  h.setChanges([
    {
      userId: "owner",
      stopId: "s",
      kind: "create",
      payload: { name: "New stop", lat: 37, lng: -107 },
    },
  ]);
  assert.equal((await h.read("stop", "s", offline)).name, "New stop");
  assert.equal(await h.read("report", "s", offline), null);
  h.setChanges([
    { userId: "owner", stopId: "other", kind: "details", payload: { name: "Pending" } },
  ]);
  assert.equal(await h.read("editor", "other", async () => null), null);
});
test("a response arriving after account change cannot expose the old account cache", async () => {
  const h = harness();
  await assert.rejects(
    h.read("stop", "s", async () => {
      h.setUser("other");
      return { name: "Private pending stop" };
    }),
    /Account changed/,
  );
});
