const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

async function preview({ curb = true, learned = false, expensive = false, personal = [] } = {}) {
  const durations = [[0, 40, 40], [40, 0, 50], [40, expensive ? 130 : 55, 0]];
  const calls = [];
  function load(name) {
    if (name === 'home-base-yard') return {};
    const exports = {};
    const source = fs.readFileSync(path.join(__dirname, '../utils', name + '.ts'), 'utf8');
    vm.runInNewContext(ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText, {
      exports, require: name => load(name.slice(2)), process: { env: { EXPO_PUBLIC_MAPBOX_TOKEN: 'test' } },
      URLSearchParams, AbortController, setTimeout, clearTimeout,
      fetch: async url => {
        const query = new URL(url).searchParams;
        const approaches = query.get('approaches');
        calls.push(approaches);
        if (!approaches) return { ok: true, json: async () => ({ durations }) };
        return { ok: curb, json: async () => ({ durations: [[0, 75, 40], durations[1], durations[2]] }) };
      },
    });
    return exports;
  }
  const stops = [
    { id: 'first', name: 'Fixed first', lat: 40, lng: -108 },
    { id: 'inbound', name: 'Early unload', lat: 41, lng: -108 },
    { id: 'town', name: 'Town delivery', lat: 42, lng: -108 },
  ];
  const preferences = learned ? [{
    id: 'unload', areaKey: 'fixture', direction: 'inbound',
    firstRoad: 'unload', secondRoad: 'town', maxExtraSeconds: 0,
    entryBounds: [4000, -10800, 4000, -10800],
    firstBounds: [4100, -10800, 4100, -10800],
    secondBounds: [4200, -10800, 4200, -10800],
    explanation: 'Free up space for pickups',
  }] : [];
  const result = await load('today-route-suggestion').suggestTodayRoute(
    stops, null, new AbortController().signal, { kind: 'open' }, undefined, 'first', preferences, undefined, personal,
  );
  return { ...result, ids: Array.from(result.order, stop => stop.id), calls };
}

test('curbside tie-breaker works on unfamiliar stops and reports ordinary drive time', async () => {
  const result = await preview();
  assert.deepEqual(result.ids, ['first', 'town', 'inbound']);
  assert.equal(result.estimatedSeconds, 95);
  assert.equal(result.preferredCurbside, true);
  assert.ok(result.calls.includes('curb;curb;curb'));
});

test('an applicable learned unload preference takes precedence over curbside', async () => {
  const result = await preview({ learned: true });
  assert.deepEqual(result.ids, ['first', 'inbound', 'town']);
  assert.equal(result.appliedPreferences[0].id, 'unload');
  assert.equal(result.preferredCurbside, false);
});

test('unavailable curbside data and expensive alternatives preserve the road-time order', async () => {
  for (const options of [{ curb: false }, { expensive: true }]) {
    const result = await preview(options);
    assert.deepEqual(result.ids, ['first', 'inbound', 'town']);
    assert.equal(result.estimatedSeconds, 90);
  }
});

test('a personal preference can beat curbside while keeping the pinned first delivery', async () => {
  const result = await preview({ personal: [{
    suggestedIds: ['first', 'town', 'inbound'],
    chosenIds: ['first', 'inbound', 'town'],
    reason: 'pickup-space',
  }, {
    suggestedIds: ['first', 'inbound', 'town'],
    chosenIds: ['inbound', 'first', 'town'],
    reason: 'road-flow',
  }] });
  assert.deepEqual(result.ids, ['first', 'inbound', 'town']);
  assert.equal(result.usedPersonalPreference, true);
});
