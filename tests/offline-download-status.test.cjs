const assert = require("node:assert/strict");
const test = require("node:test");
const { compile } = require("./helpers/manifest-storage.cjs");
const load = compile("utils/offline-download-status.ts");

function phone() {
  const values = new Map();
  return () => load({
    "@react-native-async-storage/async-storage": {
      getItem: async key => values.get(key) ?? null,
      setItem: async (key, value) => values.set(key, value),
      removeItem: async key => values.delete(key),
    },
  });
}

test("interrupted, partial and completed downloads survive reopening for the correct route only", async () => {
  const open = phone();
  const issue = () => open().downloadWarning("A", "route");
  assert.ok(await issue());
  const pending = await open().beginDownload("A", "route");
  assert.equal(await issue(), open().interrupted);
  await pending.finish(open().missingDownloadParts(true, true, true));
  assert.match(await issue(), /Intel.*Delivery Zone.*Locked notes/);
  assert.doesNotMatch(await open().downloadWarning("B", "route"), /Locked notes/);
  assert.doesNotMatch(await open().downloadWarning("A", "other"), /Locked notes/);
  const updated = await open().beginDownload("A", "route");
  await updated.finish(open().missingDownloadParts(false, false, false));
  assert.equal(await issue(), "");
  assert.ok(await open().downloadWarning("A", "other"));
  assert.ok(await open().downloadWarning("B", "route"));
  await open().clearDownloadStatus();
  assert.ok(await issue());
});

test("cancelled replacement retains previous result and stale completion cannot undo removal", async () => {
  const open = phone();
  const initial = await open().beginDownload("A", "route");
  await initial.finish("");
  const next = await open().beginDownload("A", "new");
  await next.rollback();
  assert.equal(await open().downloadWarning("A", "route"), "");
  const stale = await open().beginDownload("A", "route");
  await open().clearDownloadStatus();
  await assert.rejects(stale.finish(""), /changed/);
  assert.ok(await open().downloadWarning("A", "route"));
});
