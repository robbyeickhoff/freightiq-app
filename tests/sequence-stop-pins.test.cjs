const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

function setup(readFreightIqRouteStops) {
  const source = fs.readFileSync('utils/sequence-stop-pins.ts', 'utf8');
  const exports = {};
  vm.runInNewContext(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText, {
    exports, require: () => ({ readFreightIqRouteStops }), AbortController, setTimeout, clearTimeout,
  });
  return exports.refreshSequenceStopPins;
}

const stops = [
  { id: 'saved', lat: 38, lng: -108 },
  { id: 'map', lat: 39, lng: -109, freightIqStop: false },
];

test('Smart Sequence refreshes saved pins and retains address-only route pins', async () => {
  const refresh = setup(async ids => {
    assert.equal(ids.join(','), 'saved');
    return [
      { id: 'saved', lat: 38.5, lng: -108.5 },
      { id: 'map', lat: 39.5, lng: -109.5 },
    ];
  });
  const result = await refresh(stops, new AbortController().signal);
  assert.equal(result[0].lat, 38.5);
  assert.equal(result[0].lng, -108.5);
  assert.equal(result[1], stops[1]);
  assert.equal(stops[0].lat, 38);
});

test('Smart Sequence retains resolved pins on invalid, missing or unavailable directory data', async () => {
  const signal = new AbortController().signal;
  for (const read of [async () => [], async () => [{ id: 'saved', lat: null, lng: 0 }],
    async () => { throw Error('offline'); }]) {
    const result = await setup(read)(stops, signal);
    assert.equal(result[0], stops[0]);
    assert.equal(result[1], stops[1]);
  }
});
