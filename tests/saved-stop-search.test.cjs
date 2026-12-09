const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

function loadSearch(readGuardedFreightIq) {
  function load(file) {
    const exports = {};
    vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText, {
      exports, require: name => name === './freightiq-stop-reads'
        ? { readGuardedFreightIq } : load(path.resolve(path.dirname(file), name) + '.ts'),
    });
    return exports;
  }
  return load(path.resolve('utils/saved-stop-search.ts')).searchSavedStops;
}

const params = {
  p_search_text: '125 3rd Ave,, OFC, Montrose CO 81401',
  p_center_lat: 38.48, p_center_lng: -107.86, p_radius_meters: 10000, p_result_limit: 2,
};

test('saved-stop chooser retries the alternate street style and retains guarded search bounds', async () => {
  const calls = [];
  const controller = new AbortController();
  const expected = { id: 'same', address: '125 Third Avenue, Montrose, CO 81401' };
  const search = loadSearch(async (operation, args, signal) => {
    assert.equal(operation, 'search_stops');
    assert.equal(args.p_radius_meters, params.p_radius_meters);
    assert.equal(args.p_result_limit, params.p_result_limit);
    assert.equal(signal, controller.signal);
    calls.push(args.p_search_text);
    return /third/i.test(args.p_search_text) ? [expected, expected] : [{ id: 'other', address: '125 5th Ave' }];
  });
  const rows = await search(params, controller.signal);
  assert.equal(calls.join('|'), '125 3rd Ave, Montrose CO 81401|125 third Ave, Montrose CO 81401');
  assert.equal(rows.map(row => row.id).join(','), 'same,other');
});

test('an equivalent saved match or an ordinary business query uses one read', async () => {
  for (const query of [params.p_search_text, 'Campbel Supply']) {
    let calls = 0;
    const search = loadSearch(async () => {
      calls++;
      return [{ id: 'same', address: '125 Third Avenue, Montrose, CO 81401' }];
    });
    assert.equal((await search({ ...params, p_search_text: query })).length, 1);
    assert.equal(calls, 1);
  }
});
