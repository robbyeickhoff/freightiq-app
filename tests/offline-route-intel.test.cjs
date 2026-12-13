const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm'), ts = require('typescript');
const exportsObject = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('utils/offline-route-intel.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports: exportsObject });
const { saveRouteIntel, routeIntelStops } = exportsObject;
const a = { id: 'a', name: 'Alpha' }, b = { id: 'b', name: 'Beta' };
const payload = (id) => ({ id, stop: { id, entrance_lat: 39, entrance_lng: -108 }, reports: [{ id: 'report', notes: 'Use rear dock' }] });
function setup() {
  let saved = [], calls = [];
  return { calls, deps: {
    check: async () => {},
    read: async (ids) => { calls.push([...ids]); return ids.map(payload); },
    save: async (rows) => { saved = rows.map((row) => ({ stopId: row.id, stop: row.stop, reports: row.reports })); },
    load: async () => saved,
  } };
}
test('one bounded read saves and verifies all route Intel including DZ and reports, omitting private address entries', async () => {
  const t = setup(); const r = await saveRouteIntel([a, b, a, { id: 'private', freightIqStop: false }], t.deps);
  assert.deepEqual(t.calls, [['a', 'b']]); assert.equal(r.failed.length, 0); assert.equal(r.saved.length, 2);
  assert.equal(r.saved[0].stop.entrance_lat, 39); assert.equal(r.saved[0].reports[0].notes, 'Use rear dock');
});
test('address-only routes require no shared reads or writes', async () => {
  const t = setup(); await saveRouteIntel([{ id: 'private', freightIqStop: false }], t.deps); assert.equal(t.calls.length, 0);
});
test('incomplete read cannot overwrite prior copies or count as ready', async () => {
  const t = setup(); let writes = 0; t.deps.read = async () => [payload('a')]; t.deps.save = async () => writes++;
  const r = await saveRouteIntel([a,b], t.deps); assert.equal(writes, 0); assert.equal(r.failed.join(','), 'Alpha,Beta');
});
test('server refusal preserves old copies and marks the whole bounded batch for retry', async () => {
  const t = setup(); await saveRouteIntel([a], t.deps); t.deps.read = async () => { throw Error('refused'); };
  const r = await saveRouteIntel([a,b], t.deps); assert.equal(r.saved.length, 1); assert.equal(r.failed.length, 2);
});
test('storage failure does not report success', async () => {
  const t = setup();
  const error = Error('disk full');
  t.deps.save = async () => { throw error; };
  const r = await saveRouteIntel([a], t.deps);
  assert.equal(r.failed[0], 'Alpha');
  assert.equal(r.error, error); // The UI distinguishes the stop limit from other failures.
});
test('readback catches missing or altered persisted content', async () => {
  const t = setup(); t.deps.load = async () => [{ stopId: 'a', stop: {id:'a'}, reports: [] }]; const r = await saveRouteIntel([a,b],t.deps); assert.equal(r.failed.length,2);
});
test('cancel/account change after network read prevents storage writes', async () => {
  const t = setup(); let cancelled = false, writes = 0;
  t.deps.check = async () => { if(cancelled) throw Error('cancelled'); };
  t.deps.read = async () => { cancelled = true; return [payload('a')]; };
  t.deps.save = async () => writes++;
  await assert.rejects(saveRouteIntel([a],t.deps), /cancelled/); assert.equal(writes,0);
});

test('one pending creation does not block downloading Intel for synced route stops', async () => {
  const t = setup();
  const result = await saveRouteIntel([a, b], { ...t.deps, pendingCreateIds: new Set(['a']) });
  assert.deepEqual(t.calls, [['b']]);
  assert.equal(result.saved[0].stopId, 'b');
  assert.equal(result.failed.length, 0);
  assert.equal(result.deferred.join(','), 'Alpha');
});

test('a route with only pending creations preserves previously saved snapshots', async () => {
  const t = setup();
  await saveRouteIntel([b], t.deps);
  const result = await saveRouteIntel([a], { ...t.deps, pendingCreateIds: new Set(['a']) });
  assert.deepEqual(t.calls, [['b']]);
  assert.equal(result.saved[0].stopId, 'b');
  assert.equal(result.deferred.join(','), 'Alpha');
});
