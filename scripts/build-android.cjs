const { Buffer } = require("node:buffer");
const { execFileSync } = require('node:child_process');
const { existsSync, mkdtempSync, readFileSync, renameSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { parseEnv } = require('node:util');

const root = resolve(module.path, '..');
const projectId = require('../app.json').expo.extra.eas.projectId;
const profiles = ['production-owner-manifest-android', 'production-android-navigation'];
const keyName = 'EXPO_PUBLIC_MAPBOX_TOKEN';
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;

function getKey(env, file) {
  const key = (env[keyName] || parseEnv(file)[keyName] || '').trim();
  if (!/^pk\.[\w-]+\.[\w-]+$/.test(key)) {
    throw new Error('Missing or invalid public Mapbox key. Check EXPO_PUBLIC_MAPBOX_TOKEN in the local .env file.');
  }
  return key;
}

function verifyBundle(path, key) {
  execFileSync('unzip', ['-tq', path], { stdio: 'ignore' });
  const resources = execFileSync('unzip', ['-p', path, 'base/resources.pb'], { maxBuffer: 64 * 1024 * 1024 });
  const start = resources.indexOf('mapbox_access_token');
  // The compiled string value follows its resource name, before the next entry.
  const value = resources.indexOf(key, Math.max(0, start));
  // Require the exact protobuf string length, not a prefix of a different key.
  const length = [];
  for (let n = key.length; ; n >>>= 7) {
    length.push((n & 127) | (n > 127 ? 128 : 0));
    if (n <= 127) break;
  }
  if (start < 0 || value < start || value - start > 128 ||
      !resources.subarray(value - length.length, value).equals(Buffer.from(length))) {
    throw new Error('Android Mapbox key missing or different. Do not upload this bundle.');
  }
}

async function run(args) {
  const profile = args.includes('--standard') ? profiles[1] : profiles[0];
  const options = args.filter(arg => arg !== '--standard');
  const [mode, resumeId] = options;
  if (options.length && !(mode === '--check' && options.length === 1) &&
      !(mode === '--resume' && options.length === 2 && uuid.test(resumeId))) {
    throw new Error('Use [--standard] [--check | --resume BUILD_ID].');
  }
  const file = join(root, '.env');
  const key = getKey(process.env, existsSync(file) ? readFileSync(file, 'utf8') : '');
  const env = { ...process.env, [keyName]: key };
  const execute = (cmd, argv, settings = env) => execFileSync(cmd, argv, {
    cwd: root, env: settings, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 8 * 1024 * 1024,
  });
  const config = JSON.parse(execute(join(root, 'node_modules/.bin/expo'), ['config', '--json'],
    { ...env, FREIGHTIQ_ANDROID_EMBEDDED_NAVIGATION: '1' }));
  if (config.extra?.mapboxPublicToken !== key || config.extra?.eas?.projectId !== projectId) {
    throw new Error('FreightIQ Android configuration did not load the expected project and Mapbox key.');
  }
  console.log('Android configuration passed for', profile);
  if (mode === '--check') return;

  const eas = (...argv) => JSON.parse(execute('eas', [...argv, '--json']));
  const id = resumeId || eas('build', '--platform', 'android', '--profile', profile,
    '--non-interactive', '--no-wait')[0]?.id;
  if (!uuid.test(id)) throw new Error('Check EAS build history before retrying. No build ID received.');
  console.log('Build ID:', id);
  let build;
  do {
    build = eas('build:view', id);
    if (build.id !== id || build.project?.id !== projectId || build.platform !== 'ANDROID' ||
        build.buildProfile !== profile || build.distribution !== 'STORE') {
      throw new Error('Unexpected build or profile. Stop before distribution.');
    }
    if (build.status === 'FINISHED') break;
    if (!['NEW', 'IN_QUEUE', 'IN_PROGRESS', 'PENDING_CANCEL'].includes(build.status)) {
      throw new Error('Check EAS build status: ' + build.status);
    }
    await delay(30000);
  } while (true);

  const url = new URL(build.artifacts.buildUrl);
  if (url.protocol !== 'https:') throw new Error('Expected an HTTPS bundle URL.');
  const dir = mkdtempSync(join(tmpdir(), 'freightiq-android-'));
  const partial = join(dir, 'unverified.part');
  const output = join(dir, 'FreightIQ-' + build.appBuildVersion + '.aab');
  execFileSync('curl', ['-fsSL', '--proto', '=https', '--retry', '2', '-o', partial, url.href],
    { stdio: 'ignore' });
  verifyBundle(partial, key);
  renameSync(partial, output);
  console.log('Verified archive and Mapbox key:', output);
  console.log('Commit:', build.gitCommitHash, 'No upload to Google Play performed.');
}

module.exports = { getKey, verifyBundle };
if (require.main === module) run(process.argv.slice(2)).catch(error => {
  console.error(error.cmd || error instanceof SyntaxError
    ? 'Build step failed. Check the existing EAS build before retrying. Do not upload.' : error.message);
  process.exitCode = 1;
});
