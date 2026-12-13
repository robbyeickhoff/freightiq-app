const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const fs = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { pathToFileURL } = require("node:url");
const { phone, compile } = require("./helpers/manifest-storage.cjs");
const loadImport = compile("utils/manifest-photo-import.ts");

// The native API shims use real files under a unique temporary directory for each test.
function setup(t) {
  const root = fs.mkdtempSync(join(tmpdir(), "fiq-manifest-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const base = pathToFileURL(root).href + "/";
  const cache = base + "Cache/";
  const docs = base + "Documents/";
  const deleted = [];
  const data = new Map();
  const state = { current: true, options: [], prepared: [] };
  function create(uri) {
    fs.mkdirSync(new URL(".", uri), { recursive: true });
    fs.writeFileSync(new URL(uri), "synthetic image");
    return uri;
  }
  function pick(folder = "ImagePicker", ext = ".HEIC") {
    return { uri: create(cache + folder + "/" + randomUUID() + ext) };
  }
  const exists = (uri) => fs.existsSync(new URL(uri));
  const disk = {
    cacheDirectory: cache, documentDirectory: docs,
    getInfoAsync: async (uri) => ({ exists: exists(uri), isDirectory: exists(uri) && fs.statSync(new URL(uri)).isDirectory() }),
    makeDirectoryAsync: async (uri) => fs.mkdirSync(new URL(uri), { recursive: true }),
    EncodingType: { Base64: "base64" },
    readDirectoryAsync: async uri => fs.readdirSync(new URL(uri)),
    readAsStringAsync: async (uri, options) => fs.readFileSync(new URL(uri), options.encoding),
    writeAsStringAsync: async (uri, value, options) => {
      fs.writeFileSync(new URL(uri), value, options.encoding);
      state.afterCopy?.();
    },
    deleteAsync: async (uri) => {
      deleted.push(uri);
      if (!uri.startsWith(base)) throw Error("outside test root");
      state.beforeDelete?.(uri);
      fs.rmSync(new URL(uri), { force: true });
    },
  };
  const modules = {
    "@react-native-async-storage/async-storage": {
      getItem: async (key) => data.get(key) ?? null,
      setItem: async (key, value) => {
        state.beforeSave?.();
        data.set(key, value);
        state.afterSave?.();
      },
    },
    "expo-file-system/legacy": disk,
    "expo-crypto": { randomUUID },
    "react-native": { Image: { getSize: async () => {
      state.measure?.();
      return { width: 100, height: 3100 };
    } } },
    "expo-image-manipulator": {
      SaveFormat: { JPEG: "jpeg" },
      manipulateAsync: async (uri, actions, options) => {
        if (uri.startsWith(cache)) assert.ok(exists(uri));
        state.options.push(JSON.parse(JSON.stringify({ actions, options })));
        state.resize?.();
        const page = pick("ImageManipulator", ".jpg");
        state.prepared.push(page.uri);
        return page;
      },
    },
    "./manifest-intake": { MANIFEST_MAX_PHOTOS: 8 },
  };
  const { out: storage, restart } = phone(modules);
  const { importManifestPhotos, queueManifestImages } = loadImport({ ...modules, "./manifest-storage": storage });
  const draft = { version: 1, userId: "one", id: "draft", photos: [], stops: [{ id: "kept" }] };
  const run = (assets, source = "library") => importManifestPhotos(source, assets, draft,
    () => state.current, async (next) => {
      await storage.saveManifestDraft(next);
      return true;
    });
  const reopen = () => restart().loadManifestDraft("one");
  const copies = () => fs.readdirSync(new URL(docs + "manifest-intake/one/"));
  return { state, cache, docs, disk, pick, create, exists, deleted, draft, run, reopen, copies, queueManifestImages };
}

for (const source of ["camera", "library", "files"]) {
  test(source + " clears only returned copies and reopens the saved page", async (t) => {
    const h = setup(t);
    const folder = source === "files" ? "DocumentPicker" : "ImagePicker";
    const page = h.pick(folder);
    const unrelated = h.pick(folder);
    const other = h.pick("ImageManipulator");
    await h.run([page], source);
    assert.deepEqual(h.deleted.sort(), [page.uri, ...h.state.prepared].sort());
    assert.ok(h.exists(unrelated.uri) && h.exists(other.uri));
    assert.ok(!h.exists(page.uri) && !h.exists(h.state.prepared[0]));
    const saved = await h.reopen();
    assert.equal(saved.stops[0].id, "kept");
    assert.ok(h.exists(saved.photos[0].uri));
    assert.match(saved.photos[0].uri, /[.]enc$/);
    assert.ok(!fs.readFileSync(new URL(saved.photos[0].uri)).includes("synthetic image"));
    assert.deepEqual(h.state.options[0], {
      actions: [{ resize: { height: 2600 } }], options: { compress: 0.88, format: "jpeg" },
    });
  });
}

test("invalid and external paths, folders, originals and other drafts are never cleanup targets", async (t) => {
  const h = setup(t);
  h.state.current = false;
  const prefix = h.cache + "ImagePicker/";
  const id = randomUUID() + ".jpg";
  fs.mkdirSync(new URL(prefix + id), { recursive: true });
  const uris = [
    "ph://original", "content://photos/1", "file:///DCIM/" + id,
    h.create(h.docs + "manifest-intake/two/" + id), h.create(h.cache + "DocumentPicker/" + id),
    h.create(prefix + "my-photo.jpg"), h.create(h.cache + "ImagePickerOther/" + id),
    prefix, prefix + id, prefix + "../" + id, prefix + "%2e%2e%2f" + id, prefix + id + "?x=1",
    prefix + "sub/" + id, prefix + id + "/extra",
  ];
  await h.run(uris.map(uri => ({ uri })));
  assert.deepEqual(h.deleted, []);
  assert.ok(h.exists(uris[3]));
});

test("over-limit file selection releases the whole batch without starting a page", async (t) => {
  const h = setup(t);
  h.draft.photos = Array(7).fill({});
  const pages = [h.pick("DocumentPicker"), h.pick("DocumentPicker")];
  await assert.rejects(h.run(pages, "files"), /room for 1 more photo/);
  assert.equal(h.state.prepared.length, 0);
  assert.ok(pages.every(p => !h.exists(p.uri)));
});

for (const stage of ["picker", "measure", "resize", "afterCopy", "afterSave"]) {
  test("interruption at " + stage + " cleans remaining files and keeps committed pages", async (t) => {
    const h = setup(t);
    const pages = [h.pick(), h.pick()];
    if (stage === "picker") h.state.current = false;
    else h.state[stage] = () => { h.state.current = false; };
    await h.run(pages);
    assert.ok([...pages.map(p => p.uri), ...h.state.prepared].every(uri => !h.exists(uri)));
    if (stage === "afterSave") {
      assert.ok(h.exists((await h.reopen()).photos[0].uri));
    } else {
      assert.equal(await h.reopen(), null);
      if (stage === "afterCopy") assert.deepEqual(h.copies(), []);
    }
  });
}

for (const stage of ["measure", "resize", "afterCopy", "beforeSave", "afterSave"]) {
  test("failure on second page at " + stage + " preserves only persisted work", async (t) => {
    const h = setup(t);
    const pages = [h.pick(), h.pick(), h.pick()];
    let count = 0;
    h.state[stage] = () => { if (++count === 2) throw Error("simulated failure"); };
    const message = { measure: /Could not open/, resize: /simulated failure/ }[stage] ?? /protected manifest/;
    await assert.rejects(h.run(pages), message);
    const saved = await h.reopen();
    assert.equal(saved.photos.length, stage === "afterSave" ? 2 : 1);
    assert.equal(h.copies().length, saved.photos.length);
    assert.ok(saved.photos.every(p => h.exists(p.uri)));
    assert.ok([...pages.map(p => p.uri), ...h.state.prepared].every(uri => !h.exists(uri)));
  });
}

test("a repeated URI stays readable through the last use", async (t) => {
  const h = setup(t);
  const page = h.pick();
  await h.run([page, page]);
  assert.equal((await h.reopen()).photos.length, 2);
  assert.equal(h.deleted.filter(uri => uri === page.uri).length, 1);
});

test("one transient cleanup failure is retried without undoing the save", async (t) => {
  const h = setup(t);
  let failed = false;
  h.state.beforeDelete = () => { if (!failed) { failed = true; throw Error("busy"); } };
  const page = h.pick();
  await h.run([page]);
  assert.equal(h.deleted.length, 3);
  assert.ok(!h.exists(page.uri) && !h.exists(h.state.prepared[0]));
  assert.ok(h.exists((await h.reopen()).photos[0].uri));
});

test("cancelled batches retry each busy file and continue past a permanent failure", async (t) => {
  const h = setup(t);
  const pages = [h.pick(), h.pick(), h.pick()];
  h.state.current = false;
  h.state.beforeDelete = (uri) => {
    if (uri === pages[0].uri || h.deleted.filter(value => value === uri).length === 1) throw Error("busy");
  };
  await h.run(pages);
  assert.equal(h.deleted.length, 6);
  assert.ok(h.exists(pages[0].uri));
  assert.ok(!h.exists(pages[1].uri) && !h.exists(pages[2].uri));
});

test("a library original outside the cache survives a successful landscape import", async (t) => {
  const h = setup(t);
  const uri = h.create(h.docs + "original.jpg");
  h.state.measure = () => { throw Error("should use picker dimensions"); };
  await h.run([{ uri, width: 3800, height: 2100 }]);
  assert.ok(h.exists(uri));
  assert.deepEqual(h.deleted, h.state.prepared);
  assert.deepEqual(h.state.options[0].actions, [{ resize: { width: 2600 } }]);
  assert.ok(h.exists((await h.reopen()).photos[0].uri));
});

test("thumbnail decoding waits for the whole import, and a failed preview releases the queue", async t => {
  const h = setup(t);
  const order = [];
  let preview;
  h.state.resize = () => order.push("resize");
  h.state.afterSave = () => {
    order.push("saved");
    preview ??= h.queueManifestImages(async () => { order.push("thumbnail"); });
  };
  await h.run([h.pick(), h.pick()]);
  await preview;
  assert.deepEqual(order, ["resize", "saved", "resize", "saved", "thumbnail"]);
  await assert.rejects(h.queueManifestImages(async () => { throw Error("decode failed"); }));
  await h.queueManifestImages(async () => { order.push("recovered"); });
  assert.equal(order.at(-1), "recovered");
});
