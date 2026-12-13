const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function loadNavigationMods() {
  const mods = {};
  const sandbox = {
    module: { exports: {} },
    process,
    require(name) {
      if (name === '@expo/config-plugins') {
        return Object.fromEntries(
          ['withInfoPlist', 'withXcodeProject', 'withAppDelegate'].map(key => [
            key, (config, callback) => { mods[key] = callback; return config; },
          ]),
        );
      }
      return () => {};
    },
  };
  vm.runInNewContext(fs.readFileSync(
    require.resolve('../plugins/withFreightIQNavigation.js'), 'utf8',
  ), sandbox);
  sandbox.module.exports({});
  return mods;
}

test('Mapbox Navigation stays pinned on fresh and previously generated iOS projects', () => {
  const mods = loadNavigationMods();
  const root = {};
  const target = { buildPhases: [{ value: 'frameworks' }] };
  const objects = { PBXBuildFile: {}, PBXFrameworksBuildPhase: { frameworks: { files: [] } } };
  let id = 0;
  const mod = {
    ios: { bundleIdentifier: 'com.robbyeickhof.mfi.dev' },
    modResults: {
      hash: { project: { objects } },
      getFirstProject: () => ({ firstProject: root }),
      getFirstTarget: () => ({ firstTarget: target }),
      generateUuid: () => String(++id),
    },
  };
  mods.withXcodeProject(mod);
  const ref = root.packageReferences[0].value;
  const packages = objects.XCRemoteSwiftPackageReference;
  assert.equal(packages[ref].requirement.version, '3.37.0');
  packages[ref].requirement = { kind: 'exactVersion', version: '3.34.1' };
  mods.withXcodeProject(mod);
  assert.equal(packages[ref].requirement.kind, 'exactVersion');
  assert.equal(packages[ref].requirement.version, '3.37.0');
  assert.deepEqual(Object.keys(packages), [ref]);
  assert.equal(root.packageReferences.length, 1);
  assert.equal(target.packageProductDependencies.length, 2);
  assert.equal(objects.PBXFrameworksBuildPhase.frameworks.files.length, 2);
});

test('Dev disables Live Activities and cleans them before JavaScript launch', () => {
  const mods = loadNavigationMods();
  for (const [identifier, enabled] of [
    ['com.robbyeickhof.mfi.dev', false], ['com.robbyeickhof.mfi', true],
  ]) {
    const mod = { ios: { bundleIdentifier: identifier }, modResults: {} };
    mods.withInfoPlist(mod);
    assert.equal(mod.modResults.NSSupportsLiveActivities, enabled);
  }

  // Model Expo's launch entry without depending on ignored/generated ios files.
  const mod = { modResults: { contents: [
    '  public override func application(',
    '    _ application: UIApplication,',
    '    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil',
    '  ) -> Bool {',
    '    let delegate = ReactNativeDelegate()',
    '    return super.application(application, didFinishLaunchingWithOptions: launchOptions)',
    '  }',
  ].join('\n') } };
  mods.withAppDelegate(mod);
  mods.withAppDelegate(mod);
  const contents = mod.modResults.contents;
  assert.equal(contents.split('NavigationLiveActivity.clearActivitiesOnLaunch()').length - 1, 1);
  assert(contents.indexOf('clearActivitiesOnLaunch()') < contents.indexOf('let delegate = ReactNativeDelegate()'));
  const legacy = { modResults: { contents: contents.replace(
    'clearActivitiesOnLaunch()', 'clearDevelopmentActivities()',
  ) } };
  mods.withAppDelegate(legacy);
  assert.equal(legacy.modResults.contents, contents);
  assert.throws(() => mods.withAppDelegate({ modResults: { contents: 'unexpected template' } }));
});
