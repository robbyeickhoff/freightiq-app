import test from 'node:test';
import assert from 'node:assert/strict';
import { baseline, classify, evaluate, key, probes } from './arrival-street.mjs';
import { meters } from './compare.mjs';

const pin = [-108, 39],
  target = [-108, 39.00045];
const make = (name, location = pin) => ({
  name,
  location,
  driveM: 1200,
  approach: ['Main St', name],
  turns: [name],
});
const good = make('East Example Drive', target);
const other = make('Broadway', [-108, 39.00035]);
const row = {
  id: 1,
  street: 'E Example Dr',
  pin,
  origins: [
    [-108, 38],
    [-109, 39],
  ],
  routes: [other, other],
};
const samples = [good, good];
function mock(replies, points = samples) {
  return { nearby: async () => points, route: async () => replies.shift() };
}
test('normalizes form, keeps direction, road type and fraction', () => {
  assert.equal(key('E Example Dr.'), key('East Example Drive'));
  assert.equal(key('Colorado Highway 145'), key('CO 145'));
  assert.equal(key('23 Rd Ste 1'), key('23 Road'));
  assert.notEqual(key('27 1/2 Rd'), key('27 Rd'));
  assert.notEqual(key('N First St'), key('S First St'));
  assert.notEqual(key('Scarlet Dr'), key('Scarlet St'));
});
test('24 surrounding samples use metres at the latitude of the stop', () => {
  const distances = probes(pin).map((p) => Math.round(meters(pin, p)));
  assert.deepEqual(
    distances,
    [20, 65, 150].flatMap((d) => Array(8).fill(d)),
  );
});
test('matched, unnamed, invalid and conflicting arrivals cannot become candidates', async () => {
  for (const [a, b, status] of [
    [good, good, 'same'],
    [make(''), make(''), 'unnamed'],
    [other, good, 'inconsistent'],
  ]) {
    const r = await evaluate({ ...row, routes: [a, b] }, {});
    assert.equal(r.status, status);
    assert.equal(r.outcome, undefined);
  }
  assert.equal(baseline({ ...row, usableStreet: false }).status, 'check label');
  assert.equal(classify('', other), 'check label');
  assert.throws(() => baseline({ ...row, origins: [pin, pin] }));
});
test('an unnamed driveway remains unnamed even when the approach matches', () => {
  const r = make('');
  r.approach = ['East Example Dr', ''];
  const b = baseline({ ...row, routes: [r, r] });
  assert.equal(b.status, 'unnamed');
  assert.deepEqual(b.approach, [true, true]);
});
test('nearby candidate must reproduce from both starts, even on a short original gap', async () => {
  assert.equal((await evaluate(row, mock([other, good, other, good]))).outcome, 'candidate');
  for (const fail of [other, make('West Example Drive', target), make('', target), { ...good, location: pin }]) {
    assert.equal((await evaluate(row, mock([other, good, other, fail]))).outcome, 'review');
  }
});
test('one sample is enough when both routes end on the address street', async () => {
  const original = { ...other, approach: [row.street] };
  const r = await evaluate(row, mock([original, good, original, good], [good]));
  assert.equal(r.outcome, 'candidate');
  assert.deepEqual(r.arrivals, [good.name, good.name]);
});
test('flag a changed baseline', async () => {
  assert.equal((await evaluate(row, mock([other, good, good, good]))).outcome, 'review');
});
test('a repeatable address street wins despite a larger gap and longer drive', async () => {
  const long = { ...good, location: [-108, 39.002], driveM: 1900 };
  const r = await evaluate(row, mock([other, long, other, long], [long, long]));
  assert.equal(r.outcome, 'candidate');
  assert.deepEqual(r.reasons, []);
  assert.ok(r.gaps.every(g => g > 200));
  assert.deepEqual(r.added, [700, 700]);
});
test('missing samples and provider failures are distinct', async () => {
  assert.equal((await evaluate(row, mock([], [other]))).outcome, 'no nearby sample');
  assert.equal((await evaluate(row, mock([]))).outcome, 'unavailable');
});
test('a verified alternative cannot displace a labeled access road', async () => {
  for (const name of ['Frontage Road', 'School Access Rd', 'Private Drive', 'West Service Road', 'Driveway']) {
    const access = make(name);
    const result = await evaluate({ ...row, routes: [access, access] }, mock([access, good, access, good]));
    assert.equal(result.outcome, 'review');
    assert.deepEqual(result.reasons, ['preserve access road']);
  }
});
test('a connecting road in the last instruction does not override a matching endpoint', async () => {
  const via = { ...good, approach: ['Broadway'], turns: ['Broadway'] };
  const result = await evaluate(row, mock([other, good, other, via]));
  assert.equal(result.outcome, 'candidate');
  assert.deepEqual(result.turns[1], ['Broadway']);
});
