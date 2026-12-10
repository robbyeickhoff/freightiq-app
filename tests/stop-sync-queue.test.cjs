const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  ts = require("typescript"),
  vm = require("node:vm");
function harness() {
  const values = new Map();
  let serial = 0,
    fail = false;
  const storage = {
    getItem: async (k) => values.get(k) ?? null,
    setItem: async (k, v) => {
      if (fail) throw Error("disk full");
      values.set(k, v);
    },
  };
  function load() {
    const exports = {};
    vm.runInNewContext(
      ts.transpileModule(fs.readFileSync("utils/stop-sync-queue.ts", "utf8"), {
        compilerOptions: { module: ts.ModuleKind.CommonJS },
      }).outputText,
      {
        exports,
        require: (n) =>
          n.includes("async-storage")
            ? { __esModule: true, default: storage }
            : n === "expo-crypto"
              ? { randomUUID: () => `change-${++serial}` }
              : require(n),
        Date,
        Set,
        Map,
        JSON,
        Error,
      },
    );
    return exports;
  }
  return { q: load(), reload: load, storage, fail: () => (fail = true) };
}
const input = (extra = {}) => ({
  userId: "owner",
  stopId: "stop",
  name: "Clark’s",
  kind: "create",
  payload: { name: "Clark’s", lat: 37, lng: -107 },
  expected: {},
  ...extra,
});
test("durable local save survives restart and concurrent edits preserve order/dependencies", async () => {
  const h = harness();
  const [a, b] = await Promise.all([
    h.q.queueStopChange(input()),
    h.q.queueStopChange(
      input({ kind: "details", payload: { name: "New name" }, expected: { name: "Clark’s" } }),
    ),
  ]);
  assert.equal(b.afterId, a.id);
  assert.equal((await h.reload().loadStopChanges("owner")).length, 2);
  assert.equal((await h.q.loadStopChanges("other")).length, 0);
});
test("disk failure never claims a durable local save", async () => {
  const h = harness();
  h.fail();
  await assert.rejects(h.q.queueStopChange(input()), /disk full/);
});
test("network failure retains queued work and restart retries the same operation ID", async () => {
  const h = harness(),
    a = await h.q.queueStopChange(input());
  const applied = [],
    synced = [];
  await h.q.drainStopChanges("owner", {
    currentUser: async () => "owner",
    apply: async (x) => {
      applied.push(x.id);
      throw Error("offline");
    },
    synced: (x) => synced.push(x.id),
  });
  assert.equal(synced.length, 0);
  assert.equal((await h.q.loadStopChanges("owner"))[0].state, "waiting");
  await h
    .reload()
    .drainStopChanges("owner", {
      currentUser: async () => "owner",
      apply: async (x) => applied.push(x.id),
      synced: (x) => synced.push(x.id),
    });
  assert.deepEqual(applied, [a.id, a.id]);
  assert.equal(synced.length, 1);
  assert.equal((await h.q.loadStopChanges("owner")).length, 0);
});
test("a busy database pauses the queue and retries the same change before later edits", async () => {
  const h = harness();
  const first = await h.q.queueStopChange(input());
  const second = await h.q.queueStopChange(input({ stopId: "other" }));
  const attempted = [];
  let now = 1000;
  let busy = true;
  const deps = {
    currentUser: async () => "owner",
    apply: async (item) => {
      attempted.push(item.id);
      if (busy) throw { code: "55P03" };
    },
    synced: () => {},
    now: () => now,
  };
  await h.q.drainStopChanges("owner", deps);
  busy = false;
  now += 29_999;
  await h.q.drainStopChanges("owner", deps);
  assert.deepEqual(attempted, [first.id]);
  assert.equal((await h.q.loadStopChanges("owner")).length, 2);
  now += 1;
  await h.q.drainStopChanges("owner", deps);
  assert.deepEqual(attempted, [first.id, first.id, second.id]);
  assert.equal((await h.q.loadStopChanges("owner")).length, 0);
});
test("conflict blocks only that stop and retains details for explicit review", async () => {
  const h = harness();
  await h.q.queueStopChange(input());
  await h.q.queueStopChange(input({ kind: "details" }));
  await h.q.queueStopChange(input({ stopId: "other" }));
  const applied = [];
  await h.q.drainStopChanges("owner", {
    currentUser: async () => "owner",
    apply: async (x) => {
      applied.push(x.stopId);
      if (x.stopId === "stop") throw { code: "40001", details: '{"name":"Other business"}' };
    },
    synced: () => {},
  });
  assert.deepEqual(applied, ["stop", "other"]);
  const queued = await h.q.loadStopChanges("owner");
  assert.equal(queued.length, 2);
  assert.equal(queued[0].state, "review");
  assert.equal(queued[0].conflict.name, "Other business");
});
test("account switch during a response neither clears old work nor announces it to the new user", async () => {
  const h = harness();
  await h.q.queueStopChange(input());
  let user = "owner",
    notices = 0;
  await h.q.drainStopChanges("owner", {
    currentUser: async () => user,
    apply: async () => {
      user = "other";
    },
    synced: () => notices++,
  });
  assert.equal(notices, 0);
  assert.equal((await h.q.loadStopChanges("owner")).length, 1);
});
test("overlapping sync runs cannot submit the same change concurrently", async () => {
  const h = harness();
  await h.q.queueStopChange(input());
  let release, started;
  const start = new Promise((r) => (started = r));
  let calls = 0;
  const deps = {
    currentUser: async () => "owner",
    apply: async () => {
      calls++;
      started();
      await new Promise((r) => (release = r));
    },
    synced: () => {},
  };
  const first = h.q.drainStopChanges("owner", deps);
  await start;
  await h.q.drainStopChanges("owner", deps);
  release();
  await first;
  assert.equal(calls, 1);
});

test("local creation closes normally after durable storage, without waiting on a network save", async () => {
  const source = ts.createSourceFile(
    "map.tsx",
    fs.readFileSync("app/(tabs)/(map)/index.tsx", "utf8"),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  let handler;
  function visit(node) {
    if (ts.isFunctionDeclaration(node) && node.name?.text === "createStopPin")
      handler = node.getText(source);
    ts.forEachChild(node, visit);
  }
  visit(source);
  assert.ok(handler);
  const order = [];
  const sandbox = {
    requireSignedIn: async () => "owner",
    saveStopChange: async () => order.push("durable"),
    setPins: () => order.push("visible"),
    mergePinsById: () => [],
    pendingCreatedStopNavigationRef: { current: null },
    Keyboard: { dismiss: () => {} },
    setNewPinOpen: () => order.push("closed"),
    Platform: { OS: "ios" },
    Alert: { alert: () => order.push("error") },
  };
  vm.createContext(sandbox);
  vm.runInContext(
    ts.transpileModule(handler, { compilerOptions: { module: ts.ModuleKind.None } }).outputText,
    sandbox,
  );
  await sandbox.createStopPin({ id: "stop", name: "Clark’s", lat: 37, lng: -107 }, null);
  assert.deepEqual(order, ["durable", "visible", "closed"]);
  assert.equal(sandbox.pendingCreatedStopNavigationRef.current.id, "stop");
  order.length = 0;
  sandbox.saveStopChange = async () => {
    throw Error("disk full");
  };
  sandbox.pendingCreatedStopNavigationRef.current = null;
  await sandbox.createStopPin({ id: "stop", name: "Clark’s", lat: 37, lng: -107 }, null);
  assert.deepEqual(order, ["error"]);
  assert.equal(sandbox.pendingCreatedStopNavigationRef.current, null);
});
