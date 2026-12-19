const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

async function preview({ pair = false, startAddress, curb = true, learned = false, expensive = false, personal = [], review, confirmed = [],
  durations = [[0, 40, 40], [40, 0, 50], [40, expensive ? 130 : 55, 0]],
  finish = { kind: 'open' },
} = {}) {
  const calls = [];
  function load(name) {
    if (name.endsWith('.json')) return require(path.resolve(__dirname, '../utils', name));
    if (name === 'home-base-yard') return { searchYardAddresses: async () => [{lat:39,lng:-108}] };
    const exports = {};
    const source = fs.readFileSync(path.join(__dirname, '../utils', name + '.ts'), 'utf8');
    vm.runInNewContext(ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText, {
      exports, require: name => load(name.startsWith('./') ? name.slice(2) : name), process: { env: { EXPO_PUBLIC_MAPBOX_TOKEN: 'test' } },
      URLSearchParams, AbortController, setTimeout, clearTimeout,
      fetch: async url => {
        const query = new URL(url).searchParams;
        const approaches = query.get('approaches');
        calls.push(approaches);
        if (!approaches) return { ok: true, json: async () => ({ durations }) };
        return { ok: curb, json: async () => ({ durations: [[0, durations[0][1] + 35, durations[0][2]], durations[1], durations[2]] }) };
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
    pair ? stops.slice(0,2) : stops, null, new AbortController().signal, finish, startAddress, startAddress ? undefined : 'first', preferences, undefined, personal, review, confirmed,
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

test('an applicable saved routing rule gets first consideration and skips further review', async () => {
  const rule = {
    id: 'saved-unload',
    enabled: true,
    maxExtraSeconds: 120,
    text: 'Unload before the town delivery.',
    stopOrder: {
      approach: [4000, -10800], exit: null,
      original: ['stop:town', 'stop:inbound'], preferred: ['stop:inbound', 'stop:town'],
    },
  };
  let reviewCalls = 0;
  const result = await preview({ learned: true, confirmed: [rule], review: async () => { reviewCalls++; } });
  assert.deepEqual(result.ids, ['first', 'inbound', 'town']);
  assert.equal(result.confirmedRuleNote, rule.text);
  assert.equal(result.appliedPreferences.length, 0);
  assert.equal(reviewCalls, 0);

  const unmatched = await preview({ learned: true, confirmed: [{
    ...rule, stopOrder: { ...rule.stopOrder, approach: [3900, -10800] },
  }] });
  assert.equal(unmatched.confirmedRuleNote, undefined);
  assert.equal(unmatched.appliedPreferences[0].id, 'unload');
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

test('finishing a nearby delivery zone outweighs a modest road-time saving from returning later', async () => {
  const options = { durations: [[0, 1800, 1320], [1800, 0, 1800], [1320, 2450, 0]] };
  const grouped = await preview(options);
  assert.deepEqual(grouped.ids, ['first', 'town', 'inbound']);
  assert.equal(grouped.estimatedSeconds, 3770);

  const pinned = await preview({ ...options, finish: { kind: 'stop', stopId: 'town' } });
  assert.deepEqual(pinned.ids, ['first', 'inbound', 'town']);
  assert.equal(pinned.estimatedSeconds, 3600);

  const costly = await preview({ durations: [[0, 1800, 1320], [1800, 0, 1800], [1320, 3000, 0]] });
  assert.deepEqual(costly.ids, ['first', 'inbound', 'town']);
});

test('normal preview checks AI order against the same matrix and keeps pinned first', async () => {
  // All three points fall outside one another's inferred zones in this fixture.
  const durations = [[0, 1700, 1600], [1700, 0, 1700], [1600, 2200, 0]];
  const retained = await preview({ durations, curb:false, review: async input => {
    assert.equal(input.pinnedFirst, 0);
    assert.equal(input.durations[0][1], 1700);
    assert.equal(JSON.stringify(input).includes('Fixed first'), false);
    return {proposal:{order:[2,0,1]}, extraSeconds:400};
  } });
  assert.deepEqual(retained.ids,['first','inbound','town']);
  assert.equal(retained.reviewNote,undefined);
});

test('normal preview can show an independently verified AI change within the approved cap', async () => {
  const durations = [[0, 1800, 1320], [1800, 0, 1800], [1320, 2700, 0]];
  const result = await preview({ durations, curb:false, review: async () => ({
    proposal:{order:[0,2,1]}, extraSeconds:450,
  }) });
  assert.deepEqual(result.ids,['first','town','inbound']);
  assert.equal(result.estimatedSeconds,4020);
  assert.equal(result.reviewNote,'Clears more stops in one pass.');
});

test('two-stop personal rule works from a yard, respects pinned stops and skips the larger route review', async()=>{
  const rule={id:'two',enabled:true,maxExtraSeconds:120,text:'Do inbound first.',
    stopOrder:{approach:null,exit:null,original:['stop:first','stop:inbound'],preferred:['stop:inbound','stop:first']}};
  let reviews=0;
  const options={pair:true,curb:false,confirmed:[rule],review:async()=>{reviews++}};
  const free=await preview({...options,startAddress:'Test yard',durations:[[0,40,50],[40,0,50],[30,35,0]]});
  assert.deepEqual(free.ids,['inbound','first']);
  assert.equal(free.confirmedRuleNote,rule.text);
  const pinned=await preview({...options,durations:[[0,40],[40,0]]});
  assert.deepEqual(pinned.ids,['first','inbound']);
  const fixed=await preview({...options,finish:{kind:'stop',stopId:'inbound'},durations:[[0,40],[40,0]]});
  assert.deepEqual(fixed.ids,['first','inbound']);
  assert.equal(reviews,0);
});
