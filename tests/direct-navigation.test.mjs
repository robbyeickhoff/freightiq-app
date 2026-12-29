import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { collectionPreviewRegion } from '../utils/collection-pages.ts';
import { readDirectNavigation } from '../utils/direct-navigation.ts';

const source = readFileSync(new URL('../app/(tabs)/(map)/index.tsx', import.meta.url), 'utf8');
const start = source.indexOf('  async function navToStop()');
const end = source.indexOf('\n  async function addSelectedStopToRoute', start);
const handler = ts.transpileModule(source.slice(start, end), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;

test('map Navigate previews one destination without adding to or activating the daily route', async () => {
  for (const id of ['temp-search-result', 'saved-freightiq-stop']) {
    let writes = 0;
    const pushes = [];
    const destination = { id, name: '101 Campbell Lane', address: 'Ridgway, CO', lat: 38.151186, lng: -107.753118 };
    const run = new Function('selectedStop', 'navigationLaunching', 'hasEmbeddedNavigation', 'setNavigationLaunching', 'router', 'navigateToStop', 'Alert', `${handler}; return navToStop;`)(
      destination, false, true, () => {}, { push: (value) => pushes.push(value) }, () => { writes++; }, { alert: () => assert.fail('Navigation failed') },
    );
    await run();
    assert.equal(writes, 0);
    assert.equal(pushes.length, 1);
    assert.equal(pushes[0].pathname, '/active-navigation');
    const direct = readDirectNavigation(pushes[0].params.direct);
    assert.equal(direct.name, destination.name);
    assert.equal(direct.lat, destination.lat);
    assert.equal(direct.freightIqStop, id !== 'temp-search-result');
  }
});
test('invalid direct destinations cannot become navigation requests', () => {
  const valid = { id: 'direct:1', name: 'Address', address: 'Ridgway', lat: 38, lng: -107, freightIqStop: false };
  assert.deepEqual(readDirectNavigation(JSON.stringify(valid)), valid);
  for (const value of [undefined, '{', 'null', '{}', JSON.stringify({ ...valid, lat: 91 }), JSON.stringify({ ...valid, lng: null })]) {
    assert.equal(readDirectNavigation(value), null);
  }
});

const guidance = readFileSync(new URL('../app/active-navigation.tsx', import.meta.url), 'utf8');
test('starting and ending a map trip never starts or ends Today’s Route', async () => {
  const screen = ts.createSourceFile('guidance.tsx', guidance, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let callback, stopCallback;
  function visit(node) {
    if (ts.isJsxAttribute(node) && node.name.getText(screen) === 'onStart' &&
        node.parent.parent.tagName.getText(screen) === 'RoutePreview') {
      callback = node.initializer.expression.getText(screen);
    }
    if (ts.isVariableDeclaration(node) && node.name.getText(screen) === 'endNavigation') {
      stopCallback = node.initializer.getText(screen);
    }
    ts.forEachChild(node, visit);
  }
  visit(screen);
  assert.ok(callback && stopCallback, 'Expected RoutePreview start and endNavigation handlers');
  assert.match(guidance, /onPress=\{\(\) => void endNavigation\(\)\}/);
  for (const direct of [true, false]) {
    let started = 0, ended = 0, backed = 0, choice = '', pending;
    const save = (fn) => { pending = fn(); };
    const start = new Function('directDestination','previewStart','route','startExecution','setChoices','setMessage','setRouteChoice','request','save',
      `return (${callback});`)(direct, '1', { execution: { status: 'draft' } }, async () => started++, () => {}, () => {}, (v) => choice = v, { id: 'request' }, save);
    start(2); await pending;
    assert.equal(started, direct ? 0 : 1);
    assert.equal(choice, 'request|2');
    const endingNavigation = { current: false };
    let isEnding = false;
    const stop = new Function('keptPickup','directDestination','endExecution','router','save','endingNavigation','setIsEnding','traceNavigation', `return (${stopCallback});`)(
      false, direct, async () => ended++, { back: () => backed++ }, save, endingNavigation, value => { isEnding = value; }, () => {});
    stop(); await pending;
    assert.equal(endingNavigation.current, true);
    assert.equal(isEnding, true);
    assert.equal(ended, direct ? 0 : 1);
    assert.equal(backed, 1);
  }
});

// Exercise the screen's actual event handlers and redirect decision independently
// so a route update can arrive between tapping End and the screen unmounting.
function routeExit(endExecution, overrides = {}) {
  const start = guidance.indexOf('  const save =');
  const redirect = guidance.match(/\n  if \(([^\n]+)\) \{\n    return <Redirect /);
  assert.ok(start >= 0 && redirect?.index > start);
  const handlers = ts.transpileModule(guidance.slice(start, redirect.index), {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const result = { backs: 0, errors: 0, busy: false, ending: false };
  const bindings = {
    navigation: { isFocused: () => true }, traceNavigation: () => {}, observeGuidance: () => {},
    guidanceStarted: false, keptPickup: false, clearOnStart: { current: null }, ...overrides,
    savingRef: { current: false }, endingNavigation: { current: false },
    setBusy: value => { result.busy = value; }, setIsEnding: value => { result.ending = value; },
    request: { id: 'trip', preview: true, homeBase: overrides.homeBase }, active: { id: 'stop' }, directDestination: overrides.directDestination ?? null, endExecution,
    router: { back: () => result.backs++ }, Alert: { alert: () => result.errors++ },
  };
  const { endNavigation, onState } = new Function(...Object.keys(bindings),
    `${handlers}; return { endNavigation, onState };`)(...Object.values(bindings));
  const redirectWhen = new Function('isEnding', 'openedByStaleActivity', 'direct', 'active', 'isReady',
    `return ${redirect[1]};`);
  return {
    result, endNavigation, onState,
    closed: () => onState({ nativeEvent: { state: 'closed', requestId: 'trip', stopId: 'stop' } }),
    redirectWithoutStop: () => redirectWhen(result.ending, false, undefined, undefined, true),
  };
}

test('ending a route owns the exit through a slow save, repeat taps and late native close', async () => {
  let finish, saves = 0;
  const exit = routeExit(() => { saves++; return new Promise(resolve => { finish = resolve; }); });
  assert.equal(exit.redirectWithoutStop(), true);
  const pending = exit.endNavigation();
  await exit.endNavigation();
  exit.closed();
  assert.equal(exit.redirectWithoutStop(), false);
  assert.equal(exit.result.backs, 0);
  finish();
  await pending;
  exit.closed();
  await exit.endNavigation();
  assert.equal(saves, 1);
  assert.equal(exit.redirectWithoutStop(), false);
  assert.deepEqual(exit.result, { backs: 1, errors: 0, busy: false, ending: true });
});

test('a failed End Navigation save stays on screen and allows a retry', async () => {
  let attempts = 0;
  const exit = routeExit(async () => { if (++attempts === 1) throw new Error('save failed'); });
  await exit.endNavigation();
  assert.deepEqual(exit.result, { backs: 0, errors: 1, busy: false, ending: false });
  await exit.endNavigation();
  assert.equal(attempts, 2);
  assert.deepEqual(exit.result, { backs: 1, errors: 1, busy: false, ending: true });
});


test('city and driver searches stay inside Add Stop and still navigate on the main map', () => {
  const begin = source.indexOf('  function openSearchCollection(');
  const end = source.indexOf('  function openRouteCollectionStop(', begin);
  const body = ts.transpileModule(source.slice(begin, end), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const create = new Function('routeAddMode', 'Keyboard', 'router', 'clearSelection', 'query', 'setQuery',
    `${body}; let routeCollection = null;
    function setRouteCollection(value) { routeCollection = value; }
    return { openSearchCollection, backToRouteSearch, current: () => routeCollection };`);
  for (const params of [
    { kind: 'city', city: 'Telluride', stateCode: 'CO', countryCode: 'US', stopCount: '103' },
    { kind: 'driver', contributorId: 'driver', username: 'Test Driver', stopCount: '2' },
  ]) {
    const pushes = [];
    const router = { push: value => pushes.push(value) };
    const query = params.kind === 'city' ? 'tell' : 'test';
    let restored;
    const sheet = create(true, { dismiss() {} }, router, () => {}, query, value => { restored = value; });
    sheet.openSearchCollection(params);
    assert.deepEqual(sheet.current(), { params, query });
    sheet.backToRouteSearch();
    assert.equal(sheet.current(), null);
    assert.equal(restored, query);
    assert.deepEqual(pushes, []);
    const map = create(false, { dismiss() {} }, router);
    map.openSearchCollection(params);
    assert.deepEqual(pushes, [{ pathname: './search-collection', params }]);
  }
});

test('Add Stop can focus on entry without refocusing over a city or driver preview on iOS', () => {
  const label = source.indexOf('accessibilityLabel="Search stops, cities, or drivers"');
  const input = source.slice(source.lastIndexOf('<TextInput', label), source.indexOf('/>', label));
  const expression = input.match(/autoFocus=\{([^}]+)\}/)?.[1];
  assert.ok(expression);
  const autoFocus = new Function('routeAddMode', 'routeCollection', `return ${expression};`);
  assert.equal(autoFocus(false, null), false);
  assert.equal(autoFocus(true, null), true);
  for (const kind of ['city', 'driver']) {
    assert.equal(autoFocus(true, { params: { kind } }), false);
  }
});

test('a city stop opens a centered preview before an explicit Add to Route saves it once', async () => {
  const preview = source.slice(source.indexOf('  function openRouteCollectionStop('), source.indexOf('  function selectFreightIqSearchResult('));
  const add = source.slice(source.indexOf('  async function addSelectedStopToRoute('), source.indexOf('  function onPressCluster('));
  const body = ts.transpileModule(preview + add, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const stop = { id: 'warehouse', name: 'Warehouse', lat: 37.94, lng: -107.81, address: 'Telluride, CO' };
  const writes = [];
  const events = [];
  let camera;
  const handlers = new Function('collectionPreviewRegion', 'setMapInitialRegion', 'addStop', 'onRouteStopAdded', 'dismissPreviewCard',
    `const routeAddMode = true, routeCollection = {}, hasUserInteractedRef = {};
    let selectedStop;
    function selectStop(pin) { selectedStop = pin; }
    function setPins() {} function setRegion() {} function setQuery() {}
    ${body}; return { openRouteCollectionStop, addSelectedStopToRoute };`)(
    collectionPreviewRegion, region => { camera = region; },
    async pin => { writes.push(pin); return 'added'; }, id => events.push(id), () => events.push('dismiss'),
  );
  handlers.openRouteCollectionStop({ ...stop, visibleReportCount: 2 });
  assert.deepEqual(camera, collectionPreviewRegion('37.94', '-107.81'));
  assert.deepEqual(writes, []);
  await handlers.addSelectedStopToRoute();
  assert.deepEqual(writes, [stop]);
  assert.deepEqual(events, [stop.id, 'dismiss']);
});

test('Add to Route keeps searched addresses private and uses a stable destination id', async () => {
  const begin = source.indexOf('  async function addSelectedStopToRoute');
  const finish = source.indexOf('\n  function onPressCluster', begin);
  const body = ts.transpileModule(source.slice(begin, finish), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  for (const id of ['temp-search-result', 'saved-stop']) {
    const selected = { id, name: 'Residence', address: 'Ridgway', lat: 38, lng: -107 };
    const writes = [];
    const run = new Function('selectedStop', 'addStop', 'routeAddMode', 'Alert', `${body}; return addSelectedStopToRoute;`)(
      selected, async (stop) => { writes.push(stop); return 'added'; }, false, { alert() {} });
    await run(); await run();
    assert.equal(writes.length, 2);
    assert.equal(writes[0].id, writes[1].id);
    assert.equal(writes[0].id, id === 'temp-search-result' ? 'address:38,-107' : id);
    assert.equal(writes[0].freightIqStop, id === 'temp-search-result' ? false : undefined);
  }
});

test('Home Base uses Mapbox from Today’s Route and map search, or reports unavailable', async () => {
  const { resolveHomeBaseDirectNavigation } = await import('../utils/direct-navigation.ts');
  const shortcut = readFileSync(new URL('../components/home-base-navigation-shortcut.tsx', import.meta.url), 'utf8');
  const start = shortcut.indexOf('  async function navigate(');
  const end = shortcut.indexOf('\n  const label', start);
  const body = ts.transpileModule(shortcut.slice(start, end), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  assert.doesNotMatch(shortcut, /openNavigationProvider|NavigationAppPicker/);
  for (const searchResult of [false, true]) {
    for (const embedded of [true, false]) {
      const pushes = [];
      const alerts = [];
      const yard = { label: '123 Example Road, Ridgway, CO', lat: 38.15, lng: -107.75 };
      const run = new Function('busy', 'Keyboard', 'setBusy', 'readHomeBaseDestination', 'userId',
        'hasEmbeddedNavigation', 'resolveHomeBaseDirectNavigation', 'router', 'searchResult',
        'searchYardAddresses', 'Alert', `${body}; return navigate;`)(
        false, { dismiss() {} }, () => {}, async () => yard, 'owner', embedded,
        resolveHomeBaseDirectNavigation, { push: value => pushes.push(value) }, searchResult,
        () => assert.fail('Saved pin was already available'), { alert: value => alerts.push(value) },
      );
      await run();
      if (!embedded) {
        assert.equal(pushes.length, 0);
        assert.deepEqual(alerts, ['Mapbox navigation unavailable']);
        continue;
      }
      assert.equal(alerts.length, 0);
      assert.equal(pushes.length, 1);
      assert.equal(pushes[0].pathname, '/active-navigation');
      assert.equal(pushes[0].params.returnTo, searchResult ? undefined : 'route');
      assert.deepEqual(readDirectNavigation(pushes[0].params.direct), {
        id: 'direct:home-base', name: 'Home Base', address: yard.label,
        lat: yard.lat, lng: yard.lng, freightIqStop: false,
      });
    }
  }
});

test('Home Base addresses saved without pins require one verified Mapbox location', async () => {
  const { resolveHomeBaseDirectNavigation } = await import('../utils/direct-navigation.ts');
  const label = '123 Example Road, Ridgway, CO';
  const match = { label: '123 Example Road Ridgway, CO', lat:38.15, lng:-107.75 };
  const other = { label:'124 Example Road, Ridgway, CO',lat:38.16,lng:-107.76 };
  assert.equal((await resolveHomeBaseDirectNavigation({label},async()=>[other,match])).lat,match.lat);
  assert.equal(await resolveHomeBaseDirectNavigation({label},async()=>[other]),null);
  assert.equal(await resolveHomeBaseDirectNavigation({label},async()=>[match,{...match,lat:38.1}]),null);
});

test('only a confirmed pickup interrupts Home Base, even with nine kept deliveries', () => {
  const selection = guidance.slice(guidance.indexOf('  const homeBase ='), guidance.indexOf('  const [directArrived')) +
    guidance.slice(guidance.indexOf('  const stops ='), guidance.indexOf('  const activeStreetAddress ='));
  const select = new Function('destination', 'visit', 'userId', 'route',
    'const useMemo = fn => fn(), orderedNavigationStops = route => route.stops;' +
    ts.transpileModule(selection, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText +
    '; return { pickup, directDestination, canAddPickup, stops };');
  const home = { id: 'direct:home-base' };
  const visit = { id: 'pickup:1:A', stop: { id: 'A' }, userId: 'driver' };
  const finished = { execution: { activeStopId: null }, stops: [{ status: 'completed' }] };
  const driving = { execution: { activeStopId: visit.id }, stops: [{ id: visit.id, status: 'upcoming' }] };
  for (const saved of [null, visit]) {
    const state = select(home, saved, 'driver', finished);
    assert.equal(state.directDestination, home);
    assert.equal(state.canAddPickup, true);
  }
  const state = select(home, visit, 'driver', driving);
  assert.equal(state.pickup, visit);
  assert.equal(state.directDestination, null);
  assert.equal(state.canAddPickup, false);
  assert.equal(select(home, visit, 'other', driving).pickup, null);
  const kept = { execution: { activeStopId: 'A' }, stops: [...'ABCDEFGHI'].map(id => ({id, status:'upcoming'})) };
  assert.equal(select(home, null, 'driver', kept).canAddPickup, true);
  const added = { ...kept, stops: [...kept.stops, ...driving.stops] };
  const detour = select(home, visit, 'driver', added);
  assert.deepEqual(detour.stops.map(stop => stop.id), [visit.id]);
  assert.equal(detour.pickup, visit);
  assert.equal(detour.canAddPickup, false);
  assert.equal(detour.directDestination, null);
  const completed = { ...kept, stops: [...kept.stops, {id:visit.id, status:'completed'}] };
  assert.deepEqual(select(home, visit, 'driver', completed).stops.map(stop => stop.id), [home.id]);
  assert.equal(select(home, visit, 'driver', completed).directDestination, home);
  assert.equal(select(home, visit, 'driver', completed).canAddPickup, true);
  assert.equal(select({ id: 'direct:other' }, null, 'driver', finished).canAddPickup, false);
});

test('Home Base from Route asks for any nonempty route, including fully completed routes', () => {
  const start = guidance.indexOf('  const remaining =');
  const end = guidance.indexOf('  const stops =', start);
  const body = ts.transpileModule(guidance.slice(start, end), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const ask = new Function('route', 'homeBase', 'returnTo', 'homeDecision', 'guidanceStarted', 'routeChoice', 'choices', 'failed',
    body + ';return askAboutRoute;');
  const route = { stops: [{ status: 'completed' }, { status: 'upcoming' }] };
  const preview = [false, '', [{}], false];
  assert.equal(ask(route, true, 'route', null, ...preview), true);
  assert.equal(ask(route, true, 'route', route, ...preview), false);
  assert.equal(ask(route, false, 'route', null, ...preview), false);
  assert.equal(ask(route, true, 'map', null, ...preview), false);
  assert.equal(ask({ stops: [] }, true, 'route', null, ...preview), false);
  for (const count of [1, 8]) {
    const completed = { stops: Array(count).fill(route.stops[0]) };
    assert.equal(ask(completed, true, 'route', null, ...preview), true);
    assert.equal(ask(completed, true, 'route', completed, ...preview), false);
    assert.equal(ask(completed, true, 'map', null, ...preview), false);
    assert.equal(ask(completed, true, 'route', null, false, '', [], false), false);
    assert.equal(ask(completed, true, 'route', null, true, '', [{}], false), false);
    assert.equal(ask(completed, true, 'route', null, false, '', [{}], true), false);
  }
});

test('Home Base clears once on confirmed guidance, never on keep, cancel, failed start or stale events', () => {
  for (const choice of ['keep', 'clear', 'closed', 'error']) {
    let clears = 0;
    const noop = () => {};
    const clearOnStart = { current: choice === 'keep' ? null : async () => { clears++; } };
    const { onState } = routeExit(noop, {
      clearOnStart, homeBase: true, routeChoice: 'trip|0', restrictionNotice: '',
      setGuidanceStarted: noop, setMessage: noop, setChoices: noop, setFailed: noop,
    });
    const send = (state, requestId = 'trip') => onState({ nativeEvent: { state, stopId: 'stop', requestId } });
    send('started', 'stale');
    if (choice === 'closed' || choice === 'error') send(choice);
    assert.equal(clears, 0);
    send('started');
    send('progress');
    assert.equal(clears, choice === 'clear' ? 1 : 0);
  }
});

test('ending a pickup during Keep Route leaves the original run active', async () => {
  let ended = 0;
  const screen = routeExit(async () => { ended++; }, { keptPickup: true });
  await screen.endNavigation();
  assert.equal(ended, 0);
  assert.equal(screen.result.backs, 1);
});

test('either arrival signal ends only current direct Home Base guidance and preserves the route', () => {
  for (const state of ['arrived', 'arrivedNearby']) {
    for (const [homeBase, directDestination] of [[true, {}], [false, {}], [true, null], [false, null]]) {
      const exits = [], arrivals = [];
      const { onState } = routeExit(() => assert.fail('route changed'), {
        homeBase, directDestination, setArrivedHomeTrip: id => exits.push(id),
        setDirectArrived: () => arrivals.push('direct'),
        arrive: async () => arrivals.push('route'),
        clearOnStart: { current: () => assert.fail('route cleared twice') },
      });
      const send = (requestId, stopId) => onState({ nativeEvent: { state, stopId, requestId } });
      send('stale', 'stop');
      send('trip', 'other');
      send('trip', 'stop');
      const home = homeBase && directDestination;
      assert.deepEqual(exits, home ? ['trip'] : []);
      assert.deepEqual(arrivals, home ? [] : [directDestination ? 'direct' : 'route']);
    }
  }
});

test('ten hours of repeated progress cannot drive hidden or arrived screen updates', () => {
  for (const mode of ['background', 'arrived', 'foreground']) {
    let updates = 0, previous = null, now = 100000;
    const { onState } = routeExit(() => assert.fail(), {
      guidanceStarted: true, AppState: { currentState: mode === 'background' ? 'background' : 'active' },
      directArrived: mode === 'arrived', route: { execution: {} }, stops: [{ id: 'stop' }],
      Date: { now: () => now }, setChoices: () => assert.fail('reset route choices'),
      setLiveLegs: update => {
        const next = update(previous);
        if (next !== previous) updates++;
        previous = next;
      },
    });
    for (let i = 0; i < 36000; i++, now += 1000) {
      onState({ nativeEvent: { state: 'progress', requestId: 'trip', stopId: 'stop',
        legs: [{ stopId: 'stop', seconds: 300, meters: 500 }] } });
    }
    assert.equal(updates, mode === 'foreground' ? 600 : 0);
  }
});

test('Home Base guidance closes once on unlock and cannot pop a different screen or pickup', () => {
  const start = guidance.indexOf('  useEffect(() => {', guidance.indexOf('const [arrivedHomeTrip,'));
  const end = guidance.indexOf('  const save =', start);
  assert.ok(start >= 0 && end > start);
  const effect = ts.transpileModule(guidance.slice(start, end), {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText;
  for (const override of [{}, { focused: false }, { routePlanOpen: true }, { arrivedHomeTrip: 'old' },
    { directDestination: null }, { busy: true }, { homeBase: false }]) {
    let backs = 0, notices = 0, activate, cleanup;
    const AppState = { currentState: 'background', addEventListener(_, callback) {
      activate = callback;
      return { remove() { activate = undefined; } };
    } };
    const context = {
      DeviceEventEmitter: { emit(name) { assert.equal(name, 'freightiq:arrived-home'); notices++; } },
      traceNavigation() {}, focused: true, routePlanOpen: false, arrivedHomeTrip: 'trip', request: { id: 'trip' },
      directDestination: {}, busy: false, homeBase: true, endingNavigation: { current: false },
      setIsEnding() {}, router: { back: () => backs++ }, AppState,
      useEffect: callback => { cleanup = callback(); }, ...override,
    };
    new Function(...Object.keys(context), effect)(...Object.values(context));
    assert.equal(backs, 0);
    AppState.currentState = 'active';
    activate?.();
    activate?.();
    assert.equal(backs, Object.keys(override).length ? 0 : 1);
    assert.equal(notices, backs);
    cleanup?.();
    assert.equal(activate, undefined);
  }
});

test('address preview offers compact navigation and creation, and only offers Add for eligible stops', () => {
  const begin = source.indexOf('  const selectedAddressAdded =');
  const actions = source.lastIndexOf('<View', source.indexOf('<AppButton onPress={navToStop}'));
  const jsx = source.slice(actions, source.indexOf('</View>', actions) + '</View>'.length);
  const body = ts.transpileModule(
    source.slice(begin, source.indexOf('  const PREVIEW_COLLAPSED_Y', begin)) + '\nconst card = ' + jsx,
    { fileName: 'preview.tsx', compilerOptions: { target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React } }
  ).outputText;
  const render = new Function('routePreviewReturnView', 'matched', 'addPickup', `
    const React = {createElement: (type, props, ...children) => ({props, children})};
    const View = 'View', AppButton = 'Button', selectedStop = {id: 'temp-search-result'};
    const todayRoute = {date:'today'}, localDateKey = () => 'today', findRouteStop = () => matched;
    const routeInputForPin = pin => pin, styles = {stopAction:'pill'}, stopOutline = 'outline';
    const navToStop = () => {}, startDropAtCenter = () => {}, navigationLaunching = false;
    ${body}
    return card.children.filter(Boolean).map(b => [b.children[0], b.props.style, b.props.size]);
  `);
  const existing = [['Navigate', 'pill', 'compact'], ['Create Stop', 'outline', 'compact']];
  const available = [...existing, ['Add to Route', 'pill', 'compact']];
  for (const origin of ['list', 'map']) assert.deepEqual(render(origin, false, false), existing);
  assert.deepEqual(render(null, true, false), existing);
  assert.deepEqual(render(null, false, false), available);
  assert.deepEqual(render(null, true, true), available);
});

test('a native close behind Operations does not pop the board', () => {
  let retries = 0;
  const exit = routeExit(() => assert.fail('unexpected end'), {
    navigation: { isFocused: () => false },
    setRetry: update => { retries = update(retries); },
  });
  exit.closed();
  assert.equal(exit.result.backs, 0);
  assert.equal(retries, 1);
});
