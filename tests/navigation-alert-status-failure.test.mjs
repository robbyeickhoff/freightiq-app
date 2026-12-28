import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

// Exercise the actual startup offer with a failing optional status service.
const source = readFileSync(new URL('../app/(tabs)/(map)/todays-route.tsx', import.meta.url), 'utf8');
const start = source.indexOf('  async function offerDrivingAlerts(');
const end = source.indexOf('\n  async function launchStop(', start);
const body = ts.transpileModule(source.slice(start, end), {
  compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText;
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const disclosure = ts.transpileModule(
  readFileSync(new URL('../utils/driving-alert-disclosure.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
).outputText;
const { drivingAlertDisclosure } = new Function('exports', disclosure + '\nreturn exports;')({});
const run = new AsyncFunction('drivingAlertDisclosure', 'userId', 'drivingAlertStatus', 'readDrivingAlerts', 'Alert', 'startDrivingAlerts', 'recordDrivingFailure', 'continueRoute',
  `${body}; await offerDrivingAlerts(continueRoute);`).bind(null, drivingAlertDisclosure);
test('unknown Driving Alerts status continues once without a popup or enabling alerts', async () => {
  let continued = 0, alerts = 0, starts = 0;
  await run('owner', async () => { throw Error('offline'); }, async () => ({ defaultDurationHours: 12 }), { alert: () => alerts++ }, () => starts++, () => {}, () => continued++);
  assert.deepEqual({ continued, alerts, starts }, { continued: 1, alerts: 0, starts: 0 });
});
test('known alert states show the matching choices before continuing', async () => {
  for (const active of [true, false]) {
    let continued = 0;
    let shown, starts = 0;
    await run('owner', async () => ({ active, endsAt: active ? Date.now() + 3600000 : undefined }),
      async () => ({ defaultDurationHours: 12 }),
      { alert: (title, message, buttons) => { shown = { title, message, buttons }; } },
      () => starts++, () => {}, () => continued++);
    assert.equal(continued, 0);
    assert.equal(shown.title, `Driving Alerts are ${active ? 'on' : 'off'}`);
    assert.deepEqual(shown.buttons.map(button => button.text), active
      ? ['Turn Off', 'Change Duration', 'Keep On']
      : ['Keep Off', 'Change Duration', 'Turn On for 12 Hours']);
    if (active) assert.match(shown.message, /active until/);
    else {
      assert.match(shown.message, /precise location in the background/);
      assert.match(shown.message, /screen is locked/);
      assert.match(shown.message, /on this phone for up to 12 hours/);
      assert.match(shown.message, /turn off Driving Alerts/);
      shown.buttons[0].onPress();
      assert.equal(continued, 1);
      assert.equal(starts, 0);
    }
  }
});
