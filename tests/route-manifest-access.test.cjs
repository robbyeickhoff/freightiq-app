const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const test = require("node:test");
const ts = require("typescript");

function hook(name, services) {
  let value = null, effect;
  const dependencies = {
    react: { useCallback: fn => fn, useState: () => [value, next => { value = next; }] },
    "expo-router": { useFocusEffect: fn => { effect = fn; } },
    ...services,
  };
  const api = {};
  const code = ts.transpileModule(readFileSync("utils/" + name + ".ts", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  new Function("exports", "require", code)(api, id => dependencies[id]);
  return { ...api, focus: () => effect() };
}

function access(enabled = true) {
  const requests = [];
  const api = hook("use-manifest-access", {
    "./manifest-service": {
      manifestIntakeEnabled: enabled,
      manifestAccess: signal => new Promise((resolve, reject) => requests.push({ signal, resolve, reject })),
    },
  });
  return { ...api, requests };
}
const flush = () => new Promise(resolve => setImmediate(resolve));

test("first access is pending, same-account refocus stays steady, explicit denial wins", async () => {
  const h = access();
  assert.equal(h.useManifestAccess("one"), null);
  const blur = h.focus();
  assert.equal(h.useManifestAccess("one"), null);
  h.requests[0].resolve(true);
  await flush();
  assert.equal(h.useManifestAccess("one"), true);
  blur();
  h.focus();
  assert.equal(h.useManifestAccess("one"), true);
  h.requests[1].resolve(false);
  await flush();
  assert.equal(h.useManifestAccess("one"), false);
});

test("switching drivers hides the previous result and ignores its late refresh", async () => {
  const h = access();
  h.useManifestAccess("one");
  const blur = h.focus();
  h.requests[0].resolve(true);
  await flush();
  assert.equal(h.useManifestAccess("one"), true);
  blur();
  const cancel = h.focus();
  cancel();
  assert.ok(h.requests[1].signal.aborted);
  assert.equal(h.useManifestAccess("two"), null);
  h.focus();
  h.requests[2].resolve(false);
  h.requests[1].resolve(true);
  await flush();
  assert.equal(h.useManifestAccess("two"), false);
});

test("disabled imports skip the check, offline failure settles and the next focus retries", async () => {
  const disabled = access(false);
  assert.equal(disabled.useManifestAccess("one"), false);
  disabled.focus();
  assert.equal(disabled.requests.length, 0);
  const h = access();
  assert.equal(h.useManifestAccess(null), false);
  h.useManifestAccess("one");
  const blur = h.focus();
  h.requests[0].reject(Error("offline"));
  await flush();
  assert.equal(h.useManifestAccess("one"), false);
  blur();
  h.focus();
  h.requests[1].resolve(true);
  await flush();
  assert.equal(h.useManifestAccess("one"), true);
});

test("draft review stays visible during a refresh and a failed initial read can be retried", async () => {
  const reads = [];
  const h = hook("use-manifest-draft-summary", {
    "./manifest-intake": { manifestNeedsReview: () => false },
    "./manifest-storage": {
      loadManifestDraft: () => new Promise((resolve, reject) => reads.push({ resolve, reject })),
    },
  });
  const render = () => h.useManifestDraftSummary("one", true);
  assert.equal(render(), null);
  const blur = h.focus();
  reads[0].reject(Error("locked"));
  await flush();
  assert.equal(render().hasDraft, false);
  blur();
  const leave = h.focus();
  reads[1].resolve({ photos: [{}], stops: [] });
  await flush();
  assert.equal(render().hasDraft, true);
  leave();
  h.focus();
  assert.equal(render().hasDraft, true);
  reads[2].resolve(null);
  await flush();
  assert.equal(render().hasDraft, false);
});

test("empty Today’s Route and Home Base render independently of manifest checks", () => {
  const source = readFileSync("app/(tabs)/(map)/todays-route.tsx", "utf8");
  assert.doesNotMatch(source, /checkingEmptyRoute|Loading route options/);
  assert.match(source, /\{route\.stops\.length === 0 \? \(\s*<ScrollView[^>]*emptyState/);
  assert.match(source, /const routeSummary = route\.stops\.length === 0 \|\|/);
  const summary = source.slice(source.indexOf("{routeSummary ? ("), source.indexOf("style={styles.routeUtilities}"));
  assert.match(summary, /offlineAction/);
  assert.match(summary, /\{canImportManifest \? \([\s\S]*?manifestLabel[\s\S]*?\) : null\}\s*\{userId && isReady \? <HomeBaseNavigationShortcut/);
  assert.match(source, /const canImportManifest = manifestAccess === true;/);
});
