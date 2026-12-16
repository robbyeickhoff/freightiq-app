const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { mkdirSync, mkdtempSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { getKey, verifyBundle } = require('../scripts/build-android.cjs');

test('loads the local public key and honors explicit environment overrides', () => {
  const file = 'EXPO_PUBLIC_MAPBOX_TOKEN="pk.local.example"\nOTHER=value';
  assert.equal(getKey({}, file), 'pk.local.example');
  assert.equal(getKey({ EXPO_PUBLIC_MAPBOX_TOKEN: 'pk.env.example' }, file), 'pk.env.example');
});

test('rejects missing, malformed or secret keys before building', () => {
  for (const key of ['', 'invalid', 'sk.private.example']) {
    assert.throws(() => getKey({}, 'EXPO_PUBLIC_MAPBOX_TOKEN=' + key), /invalid public Mapbox/);
  }
});

test('requires an intact bundle with the expected Mapbox resource and key', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'android-build-test-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  mkdirSync(join(cwd, 'base'));
  const path = join(cwd, 'sample.aab');
  const key = 'pk.local.example';
  const bundle = contents => {
    writeFileSync(join(cwd, 'base/resources.pb'), contents);
    execFileSync('zip', ['-q', path, 'base/resources.pb'], { cwd });
  };
  bundle(key);
  assert.throws(() => verifyBundle(path, key), /missing or different/);
  bundle('mapbox_access_token\0' + String.fromCharCode(key.length) + key);
  verifyBundle(path, key);
  assert.throws(() => verifyBundle(path, key.slice(0, -1)), /missing or different/);
  assert.throws(() => verifyBundle(path, 'pk.other.example'), /missing or different/);
  writeFileSync(path, 'broken');
  assert.throws(() => verifyBundle(path, key));
});
