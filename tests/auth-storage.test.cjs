const assert = require("node:assert/strict");
const { Buffer } = require("node:buffer");
const { readFileSync } = require("node:fs");
const test = require("node:test");
const ts = require("typescript");
const { createClient } = require("@supabase/supabase-js");

function compile(file) {
  const js = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText;
  return dependencies => {
    const exports = {};
    new Function("exports", "require", js)(exports, name => {
      assert.ok(name in dependencies, name);
      return dependencies[name];
    });
    return exports;
  };
}

const { storageCrypto } = require("./helpers/storage-crypto.cjs");
const load = compile("utils/auth-storage.ts");
const name = "sb-synthetic-auth-token";
const session = {
  user: { id: "driver", user_metadata: { display: "José 🚚".repeat(1500) } },
  access_token: "synthetic-access", refresh_token: "synthetic-refresh",
  expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: "bearer",
};
const original = JSON.stringify(session);

function phone() {
  const disk = new Map();
  const keys = new Map();
  const storage = {
    getItem: async k => disk.get(k) ?? null,
    setItem: async (k, v) => { disk.set(k, v); },
    removeItem: async k => { disk.delete(k); },
  };
  const secure = {
    AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 19,
    getItemAsync: async k => keys.get(k) ?? null,
    setItemAsync: async (k, v, options) => {
      assert.equal(options.requireAuthentication, false);
      assert.equal(options.keychainAccessible, 19);
      assert.equal(Buffer.from(v, "base64").length, 32);
      keys.set(k, v);
    },
    deleteItemAsync: async k => { keys.delete(k); },
  };
  const restart = (platform = "ios") => load({
    "@react-native-async-storage/async-storage": storage,
    "expo-secure-store": secure,
    ...storageCrypto(compile, platform),
  }).authStorage;
  return { disk, keys, storage, secure, restart, auth: restart() };
}

test("a large legacy session is migrated in place and reopens offline after restart", async () => {
  const { auth, disk, keys, restart } = phone();
  disk.set(name, original);
  disk.set("unrelated", "untouched");
  assert.equal(await auth.getItem(name), original);
  const sealed = disk.get(name);
  assert.match(sealed, /^fiq\.auth\.v1:/);
  assert.doesNotMatch(sealed, /synthetic|driver|José/);
  assert.equal(disk.get("unrelated"), "untouched");
  assert.equal(disk.size, 2);
  assert.equal(keys.size, 1);
  assert.equal(await restart().getItem(name), original);
  assert.equal(disk.get(name), sealed);
  await auth.setItem(name, original);
  assert.notEqual(disk.get(name), sealed);
});

test("Android migrates and reopens a login even when fromCombined rejects strings", async () => {
  const { restart, disk } = phone();
  disk.set(name, original);
  assert.equal(await restart("android").getItem(name), original);
  assert.match(disk.get(name), /^fiq\.auth\.v1:/);
  assert.equal(await restart("android").getItem(name), original);
  assert.equal(await restart("ios").getItem(name), original);
});

test("no session creates no keys, including a reinstall with an old key", async () => {
  const { auth, disk, keys, restart } = phone();
  assert.equal(await auth.getItem(name), null);
  assert.equal(keys.size, 0);
  await auth.setItem(name, original);
  disk.clear();
  assert.equal(await restart().getItem(name), null);
});

for (const failure of ["secure write", "key readback", "disk write"]) {
  test(failure + " failure leaves the original login retryable without logging credentials", async () => {
    const { disk, secure, storage, auth, restart } = phone();
    disk.set(name, original);
    const fail = async () => { throw Error(session.refresh_token); };
    const prior = { ...secure };
    const write = storage.setItem;
    if (failure === "secure write") secure.setItemAsync = fail;
    if (failure === "key readback") secure.getItemAsync = async () => null;
    if (failure === "disk write") storage.setItem = fail;
    await assert.rejects(auth.getItem(name), /^Error: Could not access secure sign-in storage\./);
    assert.equal(disk.get(name), original);
    Object.assign(secure, prior);
    storage.setItem = write;
    assert.equal(await restart().getItem(name), original);
    assert.notEqual(disk.get(name), original);
  });
}

test("a locked phone does not erase data or downgrade a refresh to plaintext", async () => {
  const { auth, secure, disk } = phone();
  await auth.setItem(name, original);
  const sealed = disk.get(name);
  const read = secure.getItemAsync;
  secure.getItemAsync = async () => { throw Error("locked"); };
  await assert.rejects(auth.getItem(name), /secure sign-in storage/);
  await assert.rejects(auth.setItem(name, "new login"), /secure sign-in storage/);
  assert.equal(disk.get(name), sealed);
  secure.getItemAsync = read;
  assert.equal(await auth.getItem(name), original);
});

test("lost key, swapped storage names, and modified ciphertext cannot revive a session", async () => {
  const { auth, disk, keys } = phone();
  await auth.setItem(name, original);
  const sealed = disk.get(name);
  disk.set(name, sealed.slice(0, -8) + "AAAAAAAA");
  assert.equal(await auth.getItem(name), null);
  const other = "freightiq-local-test-auth";
  disk.set(other, sealed);
  keys.set("freightiq.auth.v1." + other, [...keys.values()][0]);
  assert.equal(await auth.getItem(other), null);
  disk.set(name, sealed);
  keys.clear();
  assert.equal(await auth.getItem(name), null);
  await auth.setItem(name, "replacement");
  assert.equal(await auth.getItem(name), "replacement");
});

test("migration, refresh and logout serialize; no late write can bring the account back", async () => {
  const { auth, disk, keys, restart } = phone();
  disk.set(name, original);
  await Promise.all([auth.getItem(name), auth.setItem(name, "new login"), auth.removeItem(name)]);
  assert.equal(await restart().getItem(name), null);
  assert.equal(keys.size, 0);
  assert.equal(disk.size, 0);
});

test("installed Supabase client restores offline, refreshes, logs out and switches accounts", async () => {
  const { disk, keys, restart } = phone();
  disk.set(name, original);
  disk.set(name + "-code-verifier", JSON.stringify("test-verifier"));
  const requests = [];
  const client = storage => createClient("https://synthetic.supabase.co", "fake-public-key", {
    auth: { storage, persistSession: true, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: async url => {
      const path = new URL(url).pathname;
      requests.push(path);
      if (path.endsWith("/logout")) return new Response(null, { status: 204 });
      assert.equal(path, "/auth/v1/token");
      return Response.json({ ...session, expires_in: 3600, refresh_token: "rotated", access_token: "new-access" });
    } },
  }).auth;
  const storage = restart();
  const auth = client(storage);
  assert.equal((await auth.getSession()).data.session.user.id, "driver");
  assert.deepEqual(requests, []);
  assert.equal(await storage.getItem(name + "-code-verifier"), JSON.stringify("test-verifier"));
  assert.doesNotMatch(disk.get(name + "-code-verifier"), /test-verifier/);
  assert.equal((await auth.refreshSession()).error, null);
  assert.doesNotMatch(disk.get(name), /rotated|new-access/);
  assert.equal(disk.has(name + "-code-verifier"), false);
  const reopened = client(restart());
  assert.equal((await reopened.getSession()).data.session.refresh_token, "rotated");
  assert.equal((await reopened.signOut({ scope: "local" })).error, null);
  assert.equal(disk.size, 0);
  assert.equal(keys.size, 0);
  assert.deepEqual(requests, ["/auth/v1/token", "/auth/v1/logout"]);
  await storage.setItem(name, JSON.stringify({ ...session, user: { id: "second" } }));
  assert.equal((await client(restart()).getSession()).data.session.user.id, "second");
});
