const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  ts = require("typescript"),
  vm = require("node:vm");
const { Buffer } = require("node:buffer");
const { compile } = require("./helpers/manifest-storage.cjs");
const { storageCrypto } = require("./helpers/storage-crypto.cjs");
const queue = compile("utils/stop-sync-queue.ts");
const adapter = compile("utils/stop-sync-storage.ts");
const slot = (id = "owner") => "freightiq:stop-changes:v1:" + id;
const keyName = (id = "owner") => "freightiq.sync.v1." + id;
const protectedError = /^Error: Could not access saved stop changes/;

function harness(platform = "ios") {
  const values = new Map(), keys = new Map(), writes = [];
  let serial = 0, fail = false;
  const storage = {
    getItem: async k => values.get(k) ?? null,
    setItem: async (k, v) => {
      if (fail) throw Error("disk full");
      writes.push(v);
      values.set(k, v);
    },
    removeItem: async k => { values.delete(k); },
  };
  const secure = {
    AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 19,
    getItemAsync: async k => keys.get(k) ?? null,
    setItemAsync: async (k, v, options) => {
      assert.equal(options.requireAuthentication, false);
      assert.equal(options.keychainAccessible, 19);
      assert.equal(Buffer.from(v, "base64").length, 32);
      assert.ok(k.startsWith("freightiq.sync.v1."));
      keys.set(k, v);
    },
    deleteItemAsync: async k => { keys.delete(k); },
  };
  function load(crypto = storageCrypto(compile, platform)) {
    return queue({
      "@react-native-async-storage/async-storage": storage,
      "expo-crypto": { randomUUID: () => `change-${++serial}` },
      "./stop-sync-storage": adapter({
        ...crypto, "expo-secure-store": secure, "react-native": { Platform: { OS: platform } },
      }),
    });
  }
  return { q: load(), reload: load, storage, keys, secure, values, writes, fail: () => (fail = true) };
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
  await assert.rejects(h.q.queueStopChange(input()), protectedError);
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
test("rejected report stays local for review while other stops sync", async () => {
  const h = harness();
  await h.q.queueStopChange(input({ kind: "report", payload: { notes: "local draft" } }));
  await h.q.queueStopChange(input({ stopId: "other" }));
  const applied = [];
  const deps = {
    currentUser: async () => "owner",
    apply: async (x) => {
      applied.push(x.stopId);
      if (x.stopId === "stop") throw { code: "22023" };
    },
    synced: () => {},
  };
  await h.q.drainStopChanges("owner", deps);
  await h.q.drainStopChanges("owner", deps);
  assert.deepEqual(applied, ["stop", "other"]);
  const pending = await h.q.loadStopChanges("owner");
  assert.equal(pending.length, 1);
  assert.equal(pending[0].state, "review");
  assert.equal(pending[0].payload.notes, "local draft");
});
for (const code of ["40001", "PT409"]) {
  test(`${code} blocks only that stop and retains details for explicit review`, async () => {
    const h = harness();
    await h.q.queueStopChange(input());
    await h.q.queueStopChange(input({ kind: "details" }));
    await h.q.queueStopChange(input({ stopId: "other" }));
    const applied = [];
    await h.q.drainStopChanges("owner", {
      currentUser: async () => "owner",
      apply: async (x) => {
        applied.push(x.stopId);
        if (x.stopId === "stop") throw { code, details: '{"name":"Other business"}' };
      },
      synced: () => {},
    });
    assert.deepEqual(applied, ["stop", "other"]);
    const queued = await h.q.loadStopChanges("owner");
    assert.equal(queued.length, 2);
    assert.equal(queued[0].state, "review");
    assert.equal(queued[0].conflict.name, "Other business");
  });
}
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


test("keeping the server version removes only the confirmed conflict and linked edits", async () => {
  const h = harness();
  const first = await h.q.queueStopChange(input());
  const unrelated = await h.q.queueStopChange(input({ stopId: "other" }));
  const linked = await h.q.queueStopChange(input({ kind: "details" }));
  await h.q.updateStopChange("owner", first.id, { state: "review" });
  await assert.rejects(h.q.discardStopChangeChain("owner", [first.id]), /review changed/);
  const items = await h.q.loadStopChanges("owner");
  const ids = h.q.stopChangeChain(items, first);
  assert.equal(ids.join(","), [first.id, linked.id].join(","));
  await h.q.discardStopChangeChain("owner", ids);
  assert.equal((await h.q.loadStopChanges("owner")).map((item) => item.id).join(","), unrelated.id);
});

function oldQueue() {
  return ["create", "details", "report", "zone", "move"].map((kind, i) => input({
    kind, id: "old-" + i, afterId: i ? "old-" + (i - 1) : null,
    createdAt: "2026-12-01T02:03:04Z",
    state: i === 2 ? "review" : "waiting",
    ...(i === 2 ? {
      expected: { report: { notes: "original value" } },
      payload: { notes: "private delivery 🚚".repeat(300), contact_name: "Synthetic Contact" },
      conflict: { report: { notes: "server value" } }, message: "Review edit",
    } : {}),
  }));
}
function checkEncrypted(h) {
  assert.ok(h.writes.length);
  for (const value of h.writes) {
    assert.match(value, /^fiq\.sync\.v1:[A-Za-z0-9+/]+=*$/);
    assert.doesNotMatch(value, /Clark|private delivery|Synthetic Contact|original value|server value|old-2/);
  }
}

for (const os of ["ios", "android"]) {
  test(os + " upgrades waiting and review records, preserves dependencies and retries the reviewed version", async () => {
    const h = harness(os), legacy = oldQueue();
    h.values.set(slot(), JSON.stringify(legacy));
    const [first, second] = await Promise.all([h.q.loadStopChanges("owner"), h.q.loadStopChanges("owner")]);
    assert.deepEqual(first, legacy);
    assert.deepEqual(second, legacy);
    assert.equal(h.writes.length, 1);
    const restarted = h.reload();
    assert.deepEqual(await restarted.loadStopChanges("owner"), legacy);
    const applied = [];
    const deps = {
      currentUser: async () => "owner", apply: async item => applied.push(item), synced: () => {},
    };
    await restarted.drainStopChanges("owner", deps);
    assert.deepEqual(applied.map(x => x.id), ["old-0", "old-1"]);
    const review = (await restarted.loadStopChanges("owner"))[0];
    assert.deepEqual(review, legacy[2]);
    await restarted.updateStopChange("owner", review.id, {
      state: "waiting", expected: review.conflict, conflict: undefined, message: undefined, afterId: null,
    });
    await h.reload().drainStopChanges("owner", deps);
    assert.deepEqual(applied.map(x => x.id), legacy.map(x => x.id));
    assert.deepEqual(applied[2].expected, legacy[2].conflict);
    assert.deepEqual(applied[2].payload, legacy[2].payload);
    assert.equal(applied[3].afterId, "old-2");
    checkEncrypted(h);
    assert.equal(h.values.size + h.keys.size, 0);
  });

  test(os + " preserves simultaneous offline edits during upgrade and separates accounts", async () => {
    const h = harness(os);
    h.values.set(slot(), JSON.stringify(oldQueue()));
    const [, a, b] = await Promise.all([
      h.q.loadStopChanges("owner"),
      h.q.queueStopChange(input({ kind: "details" })),
      h.q.queueStopChange(input({ kind: "report" })),
      h.q.queueStopChange(input({ userId: "other" })),
    ]);
    assert.equal(a.afterId, "old-4");
    assert.equal(b.afterId, a.id);
    assert.deepEqual(await h.reload().loadStopChanges("owner"), [...oldQueue(), a, b]);
    assert.notEqual(h.keys.get(keyName()), h.keys.get(keyName("other")));
    await h.q.drainStopChanges("other", { currentUser: async () => "other", apply: async () => {}, synced: () => {} });
    assert.equal(h.keys.size, 1);
    assert.equal((await h.reload().loadStopChanges("owner")).length, 7);
    checkEncrypted(h);
  });
}

test("missing key, altered ciphertext and swapping account slots never send or replace saved edits", async () => {
  const h = harness();
  const item = await h.q.queueStopChange(input());
  const encrypted = h.values.get(slot()), secret = h.keys.get(keyName());
  h.keys.delete(keyName());
  await assert.rejects(h.q.queueStopChange(input()), protectedError);
  assert.equal(h.keys.size, 0);
  assert.equal(h.values.get(slot()), encrypted);
  h.keys.set(keyName(), secret);
  h.keys.set(keyName("other"), secret);
  h.values.set(slot("other"), encrypted);
  await assert.rejects(h.q.loadStopChanges("other"), protectedError);
  let attempts = 0;
  for (const bad of [encrypted.slice(0, 32) + (encrypted[32] === "x" ? "y" : "x") + encrypted.slice(33),
    encrypted.slice(0, 50), "", "[", "fiq.sync.v2:unknown", JSON.stringify([{ ...item, userId: "other" }])]) {
    h.values.set(slot(), bad);
    await assert.rejects(h.q.drainStopChanges("owner", {
      currentUser: async () => "owner", apply: async () => { attempts++; }, synced: () => {},
    }), protectedError);
    await assert.rejects(h.q.queueStopChange(input()), protectedError);
    assert.equal(h.values.get(slot()), bad);
  }
  assert.equal(attempts, 0);
  h.values.set(slot(), encrypted);
  assert.deepEqual(await h.reload().loadStopChanges("owner"), [item]);
});

test("the original survives locked storage, failed key verification, crypto errors and failed writes", async () => {
  const fail = async () => { throw Error("native error with private delivery"); };
  for (const [layer, name, replacement] of [
    ["secure", "getItemAsync", fail], ["secure", "setItemAsync", fail],
    ["secure", "setItemAsync", async () => {}],
    ["crypto", "aesEncryptAsync", fail], ["crypto", "aesDecryptAsync", async () => new Uint8Array()],
    ["storage", "setItem", fail], ["storage", "setItem", async () => {}],
  ]) {
    const h = harness(), raw = JSON.stringify(oldQueue()), modules = storageCrypto(compile, "ios");
    const target = layer === "crypto" ? modules["expo-crypto"] : h[layer];
    const original = target[name];
    h.values.set(slot(), raw);
    target[name] = replacement;
    await assert.rejects(h.reload(modules).loadStopChanges("owner"), protectedError);
    assert.equal(h.values.get(slot()), raw);
    target[name] = original;
    assert.deepEqual(await h.reload().loadStopChanges("owner"), oldQueue());
    checkEncrypted(h);
  }
});

test("restart after interrupted replacement restores every queued change", async () => {
  const h = harness(), save = h.storage.setItem;
  h.values.set(slot(), JSON.stringify(oldQueue()));
  h.storage.setItem = async (...args) => { await save(...args); throw Error("interrupted"); };
  await assert.rejects(h.q.loadStopChanges("owner"), protectedError);
  checkEncrypted(h);
  assert.deepEqual(await h.reload().loadStopChanges("owner"), oldQueue());
});

test("failed local acknowledgement retains the same receipt ID and never announces a false sync", async () => {
  const h = harness(), sent = [], announced = [], remove = h.storage.removeItem;
  const created = await h.q.queueStopChange(input());
  const deps = {
    currentUser: async () => "owner", apply: async item => sent.push(item.id),
    synced: item => announced.push(item.id),
  };
  h.storage.removeItem = async () => {};
  await h.q.drainStopChanges("owner", deps);
  assert.deepEqual(announced, []);
  assert.deepEqual(await h.reload().loadStopChanges("owner"), [created]);
  h.storage.removeItem = remove;
  await h.reload().drainStopChanges("owner", deps);
  assert.deepEqual(sent, [created.id, created.id]);
  assert.deepEqual(announced, [created.id]);
  assert.equal(h.values.size + h.keys.size, 0);
});

test("an edit made while a sync request is in flight survives acknowledgement and restart", async () => {
  const h = harness(), first = await h.q.queueStopChange(input());
  const remote = Promise.withResolvers(), started = Promise.withResolvers();
  const run = h.q.drainStopChanges("owner", {
    currentUser: async () => "owner",
    apply: async () => { started.resolve(); await remote.promise; },
    synced: () => {},
  });
  await started.promise;
  const second = await h.q.queueStopChange(input({ kind: "details" }));
  remote.resolve();
  await run;
  assert.equal(second.afterId, first.id);
  assert.deepEqual(await h.reload().loadStopChanges("owner"), [second]);
  checkEncrypted(h);
});

test("web keeps its existing JSON queue without accessing mobile key storage", async () => {
  const h = harness("web");
  const created = await h.q.queueStopChange(input());
  assert.deepEqual(JSON.parse(h.values.get(slot())), [created]);
  assert.deepEqual(await h.reload().loadStopChanges("owner"), [created]);
  assert.equal(h.keys.size, 0);
});

const localRead = compile("utils/stop-sync-local.ts");
function readWhilePending(h, base) {
  const { localStopRead } = localRead({
    "./stop-sync-queue": h.q,
    "./stop-intel-storage": { withIntelStorage: (_id, run) => run(h.storage) },
    "./supabase": { startupRecovery: { localDriver: () => "owner", offline: () => false } },
  });
  return localStopRead("report", "stop", async () => base);
}
const reportEdit = (report, notes) => input({ kind: "report", expected: { report }, payload: { notes } });

for (const platform of ["ios", "android"]) {
  for (const timing of ["still queued", "already synced", "zone queued after sync"]) {
    test(platform + " preserves the opened report receipt when first edit is " + timing, async () => {
      const h = harness(platform);
      const first = await h.q.queueStopChange(reportEdit(null, "First"));
      const opened = await readWhilePending(h, null);
      assert.equal(opened.notes, "First");
      assert.equal(h.q.hasTemporaryReportId(opened, opened.id), true);
      const deps = { currentUser: async () => "owner", apply: async () => {}, synced: () => {} };
      if (timing !== "still queued") await h.q.drainStopChanges("owner", deps);
      const zone = timing === "zone queued after sync" && await h.q.queueStopChange(input({kind:"zone"}));
      const second = await h.q.queueStopChange(reportEdit(opened, "Second"));
      assert.equal(second.afterId, zone ? zone.id : first.id);
      const sent = [];
      await h.reload().drainStopChanges("owner", { ...deps, apply: async item => sent.push(item) });
      assert.equal(sent.at(-1).afterId, first.id);
      assert.equal(sent.at(-1).payload.notes, "Second");
      assert.equal((await h.q.loadStopChanges("owner")).length, 0);
    });
  }
}

test("existing report retains its server ID and links only the exact same-stop editor snapshot", async () => {
  const h = harness();
  const base = {id:"real", stop_id:"stop", user_id:"owner", notes:"original"};
  const first = await h.q.queueStopChange(reportEdit(base, "updated"));
  const opened = await readWhilePending(h, base);
  assert.equal(opened.id, "real");
  assert.equal(h.q.hasTemporaryReportId(opened, opened.id), false);
  assert.deepEqual(JSON.parse(JSON.stringify(opened)), {...base, notes:"updated"});
  await h.q.updateStopChange("owner", first.id, null);
  for (const patch of [{stopId:"other"}, {userId:"another"}, {expected:{report:{...opened}}}, {kind:"zone"}]) {
    const change = await h.q.queueStopChange({...reportEdit(opened, "another"), ...patch});
    assert.equal(change.afterId, null);
    await h.q.updateStopChange(change.userId, change.id, null);
  }
  const second = await h.q.queueStopChange(reportEdit(opened, "second"));
  assert.equal(second.afterId, first.id);
});

for (const platform of ["ios", "android"]) {
  const pin = input({ kind: "zone", expected: { entrance_lat: null, entrance_lng: null },
    payload: { lat: 39, lng: -108 } });
  const deps = { currentUser: async () => "owner", synced: () => {} };
  for (const legacy of [false, true]) {
    test(platform + " keeps the blocked pin and syncs three reports in order, legacy=" + legacy, async () => {
      const h = harness(platform);
      const zone = await h.q.queueStopChange(pin);
      const reports = [];
      for (const note of ["Dock", "53 ft", "Approach"]) {
        reports.push(await h.q.queueStopChange(reportEdit(null, note)));
      }
      if (legacy) {
        h.values.set(slot(), JSON.stringify([{ ...zone, state: "review" }, ...reports]));
      }
      const sent = [];
      await h.reload().drainStopChanges("owner", { ...deps, apply: async item => {
        if (item.kind === "zone") {
          assert.equal(legacy, false);
          throw { code: "42501" };
        }
        sent.push(item);
      }});
      assert.deepEqual(sent.map(x => x.afterId), [null, reports[0].id, reports[1].id]);
      assert.deepEqual(sent.map(x => x.payload.notes), ["Dock", "53 ft", "Approach"]);
      const remaining = await h.reload().loadStopChanges("owner");
      assert.equal(remaining.length, 1);
      assert.equal(remaining[0].state, "review");
      assert.deepEqual(remaining[0].payload, zone.payload);
      await h.q.updateStopChange("owner", zone.id, { state: "waiting" });
      await h.q.drainStopChanges("owner", { ...deps, apply: async item => sent.push(item) });
      assert.equal(sent.length, 4);
      assert.equal(sent[3].id, zone.id);
      assert.equal((await h.q.loadStopChanges("owner")).length, 0);
    });
  }
  test(platform + " pin conflict and discard preserve report conflicts and their own receipt", async () => {
    const h = harness(platform);
    const first = await h.q.queueStopChange(reportEdit(null, "Earlier"));
    const zone = await h.q.queueStopChange(pin);
    const report = await h.q.queueStopChange(reportEdit(null, "Keep"));
    const last = await h.q.queueStopChange(reportEdit(null, "Last"));
    const sent = [];
    await h.q.drainStopChanges("owner", { ...deps, apply: async item => {
      sent.push(item.id);
      if (item.id !== first.id) throw { code: "PT409", details: '{"report":null}' };
    }});
    assert.deepEqual(sent, [first.id, zone.id, report.id]);
    const q = h.reload();
    await q.discardStopChangeChain("owner", [zone.id]);
    const left = await q.loadStopChanges("owner");
    assert.equal(left.length, 2);
    assert.equal(left[0].afterId, first.id);
    assert.equal(left[0].state, "review");
    assert.equal(left[1].id, last.id);
    assert.equal(left[1].afterId, report.id);
  });
}

test("a second pending pin between reports cannot orphan the next report", async () => {
  const h = harness("android");
  const pin = input({ kind: "zone" });
  const zone = await h.q.queueStopChange(pin);
  const first = await h.q.queueStopChange(reportEdit(null, "Dock"));
  const secondZone = await h.q.queueStopChange(pin);
  const second = await h.q.queueStopChange(reportEdit(null, "Approach"));
  const sent = [];
  await h.q.drainStopChanges("owner", {
    currentUser: async () => "owner", synced: () => {}, apply: async item => {
      if (item.id === zone.id) throw { code: "42501" };
      sent.push([item.id, item.afterId]);
    },
  });
  assert.deepEqual(sent, [[first.id, null], [second.id, first.id]]);
  const pending = await h.reload().loadStopChanges("owner");
  assert.equal(pending.length, 2);
  assert.equal(pending[1].id, secondZone.id);
});
