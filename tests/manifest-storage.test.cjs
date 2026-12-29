const test = require("node:test");
const { Buffer } = require("node:buffer");
const assert = require("node:assert/strict");
const { phone, compile } = require("./helpers/manifest-storage.cjs");

const slot = id => "freightiq-manifest-v1:" + id;
const root = id => "file:///private/Documents/manifest-intake/" + id + "/";
const draft = userId => ({
  version: 1, userId, id: "test", photos: [],
  stops: [{ id: "stop", name: "Private customer 🚚", address: "123 Alpine", reviewed: true }],
});
const jpeg = id => Buffer.from("synthetic-photo-" + id).toString("base64");
const content = id => "data:image/jpeg;base64," + jpeg(id);
const protectedError = /^Error: Could not access protected manifest storage/;

function setup() {
  const values = new Map(), files = new Map(), deleted = [];
  const store = {
    getItem: async k => values.get(k) ?? null,
    setItem: async (k, value) => { values.set(k, value); },
    removeItem: async k => { values.delete(k); },
  };
  const disk = {
    documentDirectory: "file:///private/Documents/",
    EncodingType: { Base64: "base64" },
    readDirectoryAsync: async dir => [...files.keys()].filter(path => path.startsWith(dir)).map(path => path.slice(dir.length)),
    readAsStringAsync: async path => {
      if (!files.has(path)) throw Error("missing file " + path);
      return files.get(path);
    },
    writeAsStringAsync: async (path, value) => { files.set(path, value); },
    deleteAsync: async path => {
      deleted.push(path);
      for (const name of files.keys()) if (name === path || (path.endsWith("/") && name.startsWith(path))) files.delete(name);
    },
  };
  const seed = (userId = "one", count = 2) => {
    const prior = draft(userId);
    for (let n = 1; n <= count; n++) {
      const id = "page-" + n;
      const uri = root(userId) + id + ".jpg";
      files.set(uri, jpeg(id));
      prior.photos.push({ id, uri, result: { status: "complete", name: "private evidence" } });
    }
    values.set(slot(userId), JSON.stringify(prior));
    return prior;
  };
  return { values, files, disk, store, deleted, seed, ...phone({
    "@react-native-async-storage/async-storage": store,
    "expo-file-system/legacy": disk,
  }) };
}

test("queued save and sign-out leave neither data nor key, and a different account sees no draft", async () => {
  const t = setup();
  await Promise.all([t.out.saveManifestDraft(draft("one")), t.out.clearManifestDraft("one")]);
  assert.equal(await t.out.loadManifestDraft("one"), null);
  assert.equal(t.keys.size, 0);
  await t.out.saveManifestDraft(draft("one"));
  assert.equal(await t.out.loadManifestDraft("two"), null);
  assert.equal((await t.out.loadManifestDraft("one")).userId, "one");
  assert.deepEqual(t.deleted, [root("one")]);
});

test("a failed edit preserves the previous encrypted import and hides native errors", async () => {
  const t = setup();
  await t.out.saveManifestDraft(draft("one"));
  t.store.setItem = async () => { throw Error("123 Alpine"); };
  await assert.rejects(t.out.saveManifestDraft({ ...draft("one"), id: "changed" }), protectedError);
  assert.equal((await t.restart().loadManifestDraft("one")).id, "test");
});

test("Android verifies old photos and reopens encrypted draft and pages after restart", async () => {
  const t = setup();
  const prior = t.seed();
  const saved = await t.restart("android").loadManifestDraft("one");
  assert.deepEqual(saved.stops, prior.stops);
  const again = t.restart("android");
  assert.deepEqual(await again.loadManifestDraft("one"), saved);
  for (const photo of saved.photos) {
    assert.equal(await again.manifestPhotoData("one", photo), content(photo.id));
  }
});

test("migration handles a moved iOS container, eight pages, Unicode, edits and a restart", async () => {
  const t = setup();
  const prior = t.seed("one", 8);
  t.values.set(slot("one"), JSON.stringify(prior).replaceAll("/private/", "/old/"));
  const saved = await t.out.loadManifestDraft("one");
  assert.deepEqual(saved.stops, prior.stops);
  assert.equal(saved.photos[0].result.status, "complete");
  assert.equal(t.keys.size, 1);
  const encoded = t.values.get(slot("one"));
  assert.match(encoded, /^fiq\.manifest\.v1:/);
  assert.doesNotMatch(encoded, /Alpine|Private|evidence|page-/);
  assert.equal(t.files.size, 8);
  const again = t.restart();
  for (const photo of saved.photos) {
    assert.equal(photo.uri, root("one") + photo.id + ".enc");
    assert.notEqual(t.files.get(photo.uri), jpeg(photo.id));
    assert.equal(await again.manifestPhotoData("one", photo), content(photo.id));
  }
  assert.deepEqual(await again.loadManifestDraft("one"), saved);
  assert.equal(t.values.get(slot("one")), encoded);
  await again.saveManifestDraft(saved);
  assert.notEqual(t.values.get(slot("one")), encoded);
});

test("invalid legacy paths cannot cause a read or deletion outside this draft", async () => {
  for (const uri of [root("two") + "page-1.jpg", "https://example.com/Documents/manifest-intake/one/page-1.jpg",
    root("one") + "../two/page-1.jpg", root("one") + "%2e%2e%2fpage-1.jpg"]) {
    const t = setup(), old = t.seed();
    old.photos[0].uri = uri;
    t.values.set(slot("one"), JSON.stringify(old));
    await assert.rejects(t.out.loadManifestDraft("one"), protectedError);
    assert.equal(t.files.size, 2);
    assert.deepEqual(t.deleted, []);
  }
});

for (const stage of ["key", "key readback", "write page", "truncate page", "write draft", "after commit", "cleanup"]) {
  test("interrupted migration recovers without losing pages (" + stage + ")", async () => {
    const t = setup();
    const prior = t.seed();
    const fail = async () => { throw Error("private evidence"); };
    const restore = [{ ...t.secure }, { ...t.disk }, { ...t.store }];
    if (stage === "key") t.secure.setItemAsync = fail;
    if (stage === "key readback") t.secure.getItemAsync = async () => null;
    if (stage === "write page" || stage === "truncate page") {
      t.disk.writeAsStringAsync = async (path, data) => {
        if (path.endsWith("page-2.enc") && stage === "write page") return fail();
        t.files.set(path, path.endsWith("page-2.enc") ? data.slice(0, 16) : data);
      };
    }
    if (stage === "write draft") t.store.setItem = fail;
    if (stage === "after commit") t.store.setItem = async (k, v) => { t.values.set(k, v); await fail(); };
    if (stage === "cleanup") t.disk.deleteAsync = async path => {
      if (path.endsWith("page-2.jpg")) return fail();
      return restore[1].deleteAsync(path);
    };
    await assert.rejects(t.out.loadManifestDraft("one"), protectedError);
    if (!["after commit", "cleanup"].includes(stage)) {
      assert.equal(t.values.get(slot("one")), JSON.stringify(prior));
      assert.ok(prior.photos.every(p => t.files.has(p.uri)));
    }
    [t.secure, t.disk, t.store].forEach((target, i) => Object.assign(target, restore[i]));
    const next = t.restart();
    const d = await next.loadManifestDraft("one");
    for (const p of d.photos) assert.equal(await next.manifestPhotoData("one", p), content(p.id));
    assert.ok(prior.photos.every(p => !t.files.has(p.uri)));
  });
}

test("a different account, swapped pages, missing keys and tampered metadata fail closed", async () => {
  const t = setup();
  t.seed();
  const [a, b] = (await t.out.loadManifestDraft("one")).photos;
  await assert.rejects(t.out.manifestPhotoData("two", a), protectedError);
  t.files.set(a.uri, t.files.get(b.uri));
  await assert.rejects(t.out.manifestPhotoData("one", a), protectedError);
  const saved = t.values.get(slot("one"));
  t.values.set(slot("one"), saved.slice(0, -8) + "AAAAAAAA");
  await assert.rejects(t.out.loadManifestDraft("one"), protectedError);
  t.values.set(slot("one"), saved);
  t.keys.clear();
  await assert.rejects(t.out.loadManifestDraft("one"), protectedError);
  await assert.rejects(t.out.saveManifestDraft(draft("one")), protectedError);
  assert.equal(t.keys.size, 0);
  assert.equal(t.values.get(slot("one")), saved);
});

test("clearing during migration cannot resurrect a draft or delete another account's work", async () => {
  const t = setup();
  t.seed("one");
  t.seed("two");
  const other = await t.out.loadManifestDraft("two");
  await Promise.all([t.out.loadManifestDraft("one"), t.out.clearManifestDraft("one")]);
  assert.equal(await t.restart().loadManifestDraft("one"), null);
  assert.equal(t.keys.size, 1);
  assert.equal(t.files.size, 2);
  assert.equal(await t.out.manifestPhotoData("two", other.photos[0]), content("page-1"));
  await t.out.removeManifestPhoto("one", other.photos[0].uri);
  assert.equal(t.files.size, 2);
  await t.out.removeManifestPhoto("two", other.photos[0].uri);
  assert.equal(t.files.size, 1);
});

test("only an explicit, current Read Manifest submits the original decrypted page", async () => {
  const t = setup();
  t.seed();
  const requests = [];
  const service = compile("utils/manifest-service.ts")({
    "./cost-observation": { costHints: () => ({}) },
    "./supabase": { supabase: { functions: { invoke: async (name, { body }) => {
      requests.push({ name, body });
      return { data: { sourcePhotoId: body.photo.id }, error: null };
    } } } },
    "./saved-stop-search": {},
    "./address-identity": {},
    "./freightiq-stop-reads": {},
    "./manifest-storage": t.out,
    "./manifest-intake": { validateManifestPage: value => value },
  });
  const page = (await t.out.loadManifestDraft("one")).photos[0];
  assert.equal(await t.out.manifestPhotoData("one", page), content(page.id));
  const cancelled = new AbortController();
  const reading = service.extractManifestPhoto("one", page, cancelled.signal, "a".repeat(64));
  cancelled.abort();
  await assert.rejects(reading, /reading stopped/);
  assert.equal(requests.length, 0);
  const signal = new AbortController().signal;
  await service.extractManifestPhoto("one", page, signal, "a".repeat(64));
  assert.deepEqual(requests, [{ name: "extract-mobile-manifest", body: {
    action: "extract", allowanceVersion: 1, allowanceKey: "a".repeat(64), photo: { id: page.id, dataUrl: content(page.id) },
  } }]);
  t.files.set(page.uri, "invalid");
  await assert.rejects(service.extractManifestPhoto("one", page, signal, "a".repeat(64)), protectedError);
  assert.equal(requests.length, 1);
});

test("a protected draft moved by an iOS update still reads at the new location", async () => {
  const t = setup();
  t.seed("one", 1);
  await t.out.loadManifestDraft("one");
  const old = root("one");
  t.disk.documentDirectory = "file:///other/Documents/";
  for (const [name, data] of [...t.files]) {
    t.files.delete(name);
    t.files.set(name.replace(old, "file:///other/Documents/manifest-intake/one/"), data);
  }
  const after = t.restart();
  const restored = await after.loadManifestDraft("one");
  assert.equal(await after.manifestPhotoData("one", restored.photos[0]), content("page-1"));
});

test("manifest sharing requires fresh consent per unread batch and fails closed", async () => {
  const prompts = [];
  const { confirmManifestUpload } = compile("utils/manifest-privacy.ts")({
    "react-native": { Alert: { alert: (title, body, buttons, options) => prompts.push({ title, body, buttons, options }) } },
  });
  const controller = new AbortController();
  const pages = Object.freeze([{ result: {} }, {}, {}]);
  const ask = () => confirmManifestUpload(pages, controller.signal);
  assert.equal(await confirmManifestUpload([pages[0]], controller.signal), true);
  assert.equal(prompts.length, 0);
  const initial = ask();
  assert.equal(prompts.length, 1);
  assert.equal(prompts[0].title, "Manifest Privacy");
  assert.match(prompts[0].body, /OpenAI.*everything visible/);
  assert.deepEqual(prompts[0].buttons.map(b => b.text), ["Cancel", "Agree & Continue"]);
  prompts[0].buttons[0].onPress();
  assert.equal(await initial, false);
  const retry = ask();
  prompts[1].buttons[1].onPress();
  assert.equal(await retry, true);
  const next = ask();
  prompts[2].options.onDismiss();
  assert.equal(await next, false);
  const interrupted = ask();
  controller.abort();
  prompts[3].buttons[1].onPress();
  assert.equal(await interrupted, false);
  assert.equal(await ask(), false);
  assert.equal(prompts.length, 4);
});
