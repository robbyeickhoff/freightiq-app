/* global __dirname */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

async function preview({ receipts, dev = false, diagnostics, activeStopId = null, curbDurations, pair = false, startAddress, distances, extra = [], cap = 0, curb = true, learned = false, expensive = false, personal = [], review, confirmed = [],
  deliveries, approachRoad, lotSteps, flowRows = [], yard = {lat:39,lng:-108},
  durations = [[0, 40, 40], [40, 0, 50], [40, expensive ? 130 : 55, 0]],
  finish = { kind: 'open' },
} = {}) {
  const calls = [];
  function load(name) {
    if (name.endsWith('.json')) return require(path.resolve(__dirname, '../utils', name));
    if (name === 'home-base-yard') return { searchYardAddresses: async () => [yard] };
    if (name === 'supabase') return { supabase: { from: table => ({
      select: () => ({
        abortSignal: async () => ({ data: [] }),
        eq: (key, value) => {
          assert.equal(table, 'route_learning_zone_flows');
          assert.equal(key, 'enabled');
          assert.equal(value, true);
          return { abortSignal: async () => ({ data: flowRows }) };
        },
      }),
    }) } };
    const exports = {};
    const source = fs.readFileSync(path.join(__dirname, '../utils', name + '.ts'), 'utf8');
    vm.runInNewContext(ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText, {
      __DEV__: dev, exports, require: name => load(name.startsWith('./') ? name.slice(2) : name), process: { env: { EXPO_PUBLIC_MAPBOX_TOKEN: 'test', EXPO_PUBLIC_ROUTE_LEARNING_PILOT: '1' } },
      URLSearchParams, AbortController, setTimeout, clearTimeout,
      fetch: async (url, options) => {
        if (url.includes('/directions/v5/')) {
          if (url.includes('steps=true') && lotSteps) {
            const steps = await lotSteps(new URL(url).pathname.split('/').at(-1).split(';'));
            return {ok:true,json:async()=>({code:'Ok',routes:[{legs:[{steps}]}]})};
          }
          if (!approachRoad) return { ok: false };
          const points = new URL(url).pathname.split('/').at(-1).split(';');
          const coordinates = await approachRoad(points, options.signal);
          return { ok: true, json: async () => ({ code:'Ok', routes:[{
            legs:points.slice(1).map(() => ({duration:90,distance:900})), geometry:{coordinates},
          }] }) };
        }
        const query = new URL(url).searchParams;
        const approaches = query.get('approaches');
        calls.push(approaches);
        if (!approaches) return { ok: true, json: async () => ({ durations, distances }) };
        return { ok: curb, json: async () => ({ durations: curbDurations ?? [[0, durations[0][1] + 35, durations[0][2]], durations[1], durations[2]] }) };
      },
    });
    if (name === 'cost-observation' && receipts)
      exports.installObservation({record: (...event) => receipts.push(event)});
    return exports;
  }
  const stops = deliveries ?? [
    { id: 'first', name: 'Fixed first', lat: 40, lng: -108 },
    { id: 'inbound', name: 'Early unload', lat: 41, lng: -108 },
    { id: 'town', name: 'Town delivery', lat: 42, lng: -108 },
    ...extra,
  ];
  const preferences = flowRows.length ? await load('route-learning-pilot').readPilotPreferences(new AbortController().signal) : learned ? [{
    id: 'unload', areaKey: 'fixture', direction: 'inbound',
    firstRoad: 'unload', secondRoad: 'town', maxExtraSeconds: cap,
    entryBounds: [4000, -10800, 4000, -10800],
    firstBounds: [4100, -10800, 4100, -10800],
    secondBounds: [4200, -10800, 4200, -10800],
    explanation: 'Free up space for pickups',
  }] : [];
  const result = await load('today-route-suggestion').suggestTodayRoute(
    pair ? stops.slice(0,2) : stops, activeStopId, new AbortController().signal, finish, startAddress, startAddress ? undefined : 'first', preferences, undefined, personal, review, confirmed, diagnostics,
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

test('automatic first from upstream uses shared guidance without adding a zone visit', async () => {
  // Entry, inbound, town, downtown, pinned finish, yard. The fastest
  // compliant order revisits the entry zone. A different one avoids that.
  const options = {
    startAddress: 'Upstream', curb: false, cap: 120,
    extra: [{ id:'downtown', lat:42.1, lng:-108 }, { id:'finish', lat:40.2, lng:-108 }],
    finish: { kind:'stop', stopId:'finish' },
    durations: [
      [0,1840,3410,3450,1120,6870], [1830,0,1640,1680,2810,8580],
      [3440,1660,0,1160,4420,10180], [3450,1670,1140,0,4430,10200],
      [1110,2840,4410,4450,0,7620], [6810,8540,10110,10150,7640,0],
    ],
  };
  const baseline = await preview(options);
  assert.deepEqual(baseline.ids, ['town','downtown','inbound','first','finish']);
  const run = (via, cap = 120) => {
    const distances = Array.from({length:6}, () => Array(6).fill(null));
    distances[5][2] = 215000;
    distances[5][0] = via;
    distances[0][2] = 64000;
    return preview({...options, distances, learned:true, cap});
  };
  const result = await run(151500);
  assert.deepEqual(result.ids, ['inbound','town','downtown','first','finish']);
  assert.equal(result.appliedPreferences[0].id, 'unload');
  assert.deepEqual((await run(151500, 0)).ids, baseline.ids);
  assert.deepEqual((await run(230000)).ids, baseline.ids);
  assert.deepEqual((await run(null)).ids, baseline.ids);
  assert.deepEqual((await run(180000)).ids, baseline.ids);
});

const regional = {
  id: 'telluride-from-placerville', entry_bounds: [3798,-10809,3804,-10798],
  zone_groups: [['South Park','Lawson Hill / Society'],['Mountain Village'],['Downtown Telluride']],
  max_extra_seconds: 120, explanation: 'Work inbound from Placerville.',
};
const regionalStops = [
  {id:'first',lat:38.018,lng:-108.054},
  {id:'town',lat:37.937,lng:-107.811},
  {id:'village',lat:37.932,lng:-107.852},
  {id:'lawson',lat:37.946,lng:-107.881},
  {id:'park',lat:37.946,lng:-107.898},
  {id:'last',lat:37.938,lng:-107.815},
];
function regionalPreview(deliveries = regionalStops, options = {}) {
  const n = deliveries.length + (options.startAddress ? 1 : 0);
  return preview({ deliveries, curb:false, flowRows:[regional], finish:{kind:'stop',stopId:'last'},
    durations:Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>i===j?0:60)), ...options });
}

test('one shared sequence orders three areas across customers and keeps both pins', async () => {
  let guidance;
  const result = await regionalPreview(undefined,{review:async input=>{guidance=input.guidance;}});
  assert.deepEqual(result.ids,['first','lawson','park','village','town','last']);
  assert.equal(result.appliedPreferences[0].id,regional.id);
  assert.deepEqual(JSON.parse(JSON.stringify(guidance)),[{before:[3,4],after:[2]},{before:[2],after:[1]}]);
  const changed = regionalStops.slice(1).map(s=>({...s,id:s.id==='last'?'last':'new-'+s.id,lat:s.lat+0.0001}));
  const auto = await regionalPreview(changed,{startAddress:'Placerville',yard:regionalStops[0]});
  assert.deepEqual(auto.ids,['new-lawson','new-park','new-village','new-town','last']);
});

test('missing middle area still honors order, one area or opposite direction stays unchanged', async () => {
  const partial = regionalStops.filter(s=>s.id!=='village');
  assert.deepEqual((await regionalPreview(partial)).ids,['first','lawson','park','town','last']);
  const reverse = [{...regionalStops[1],id:'first'},...regionalStops.slice(1)];
  assert.deepEqual((await regionalPreview(reverse)).ids,reverse.map(s=>s.id));
  assert.equal((await regionalPreview([regionalStops[0],...regionalStops.slice(3)])).appliedPreferences.length,0);
});

test('invalid shared groups and an excessive detour leave the proposal alone', async () => {
  for(const zone_groups of [[['South Park'],['South Park']], [['South Park'],['Unknown']], [[],['Mountain Village']]]){
    assert.equal((await regionalPreview(undefined,{flowRows:[{...regional,zone_groups}]})).appliedPreferences.length,0);
  }
  const durations = regionalStops.map((_,i)=>regionalStops.map((_,j)=>i===j?0:j===i+1?60:240));
  assert.deepEqual((await regionalPreview(undefined,{durations})).ids,regionalStops.map(s=>s.id));
});

test('only the Placerville flow permits one extra crossing within the two-minute cap', async () => {
  const stops = [...regionalStops.slice(0,3), regionalStops.at(-1)];
  // AABC becomes ABAC. Joining the last stop to B instead gives AABB to ABAB.
  async function run(extra, two = false, rule = regional) {
    const durations = [
      [0, 1500, 1500 + extra, 1600],
      [1500, 0, 1600, two ? 1500 + extra : 1600],
      [1600, 1600, 0, two ? 1500 : 1600],
      [1600, 1600, two ? 1500 : 1600, 0],
    ];
    return regionalPreview(stops, { durations, flowRows:[rule] });
  }
  const accepted = await run(120);
  assert.deepEqual(accepted.ids, ['first','village','town','last']);
  assert.equal(accepted.appliedPreferences[0].id, regional.id);
  for (const result of [await run(121), await run(50, true), await run(120, false, {...regional,id:'other'})]) {
    assert.deepEqual(result.ids, stops.map(stop => stop.id));
    assert.equal(result.appliedPreferences.length, 0);
  }
});

test('route review cannot bypass the shared regional time limit', async () => {
  const durations = regionalStops.map((_,i)=>regionalStops.map((_,j)=>i===j?0:j===i+1?60:110));
  const result = await regionalPreview(undefined,{durations,review:async()=>({
    proposal:{order:[0,3,4,2,1,5]}, extraSeconds:500,
  })});
  assert.equal(result.reviewNote,undefined);
  assert.equal(result.appliedPreferences.length,0);
  assert.deepEqual(result.ids,regionalStops.map(s=>s.id));
});

test('the inbound road can cross Placerville without a delivery there, with or without a first pin', async () => {
  const ridgway = {id:'first',lat:38.15,lng:-107.75};
  const stops = [ridgway,...regionalStops.slice(1)];
  const paths = [];
  const approachRoad = async points => {
    paths.push(points);
    return [[-107.75,38.15],[-108.054,38.018],[-107.811,37.937]];
  };
  const pinned = await regionalPreview(stops,{approachRoad});
  assert.deepEqual(pinned.ids,['first','lawson','park','village','town','last']);
  const automatic = await regionalPreview(stops,{startAddress:'Grand Junction',approachRoad,
    yard:{lat:39.118,lng:-108.644}});
  assert.deepEqual(automatic.ids,pinned.ids);
  assert.deepEqual(paths,[
    ['-107.75,38.15','-107.811,37.937'],
    ['-108.644,39.118','-107.75,38.15','-107.811,37.937'],
  ]);
});

test('a bypass, failed road request or reverse departure cannot establish inbound flow', async () => {
  const stops = [{id:'first',lat:38.15,lng:-107.75},...regionalStops.slice(1)];
  for(const approachRoad of [
    async () => [[-107.75,38.15],[-107.811,37.937]],
    async () => { throw new Error('Connection lost'); },
  ]) {
    const result = await regionalPreview(stops,{approachRoad});
    assert.deepEqual(result.ids,stops.map(s=>s.id));
    assert.equal(result.appliedPreferences.length,0);
  }
  let calls=0;
  const reverse = [{...regionalStops[1],id:'first'},...regionalStops.slice(1)];
  await regionalPreview(reverse,{approachRoad:async()=>{calls++;return [];}});
  assert.equal(calls,0);
});

const westboundFlow = {
  id: 'ridgway-westbound', entry_bounds: [3797,-10778,3812,-10762],
  zone_groups: [['Ouray'],['Ridgway Proper'],['Log Hill']],
  max_extra_seconds: 120, explanation: 'Work west through Ridgway.',
};
const ouray = {id:'first',lat:38.02842,lng:-107.67328};
const east = {id:'east',lat:38.153184,lng:-107.755225};
const west = {id:'west',lat:38.157337,lng:-107.757188};
const village = {id:'last',lat:37.933207,lng:-107.851466};
const logHill = {id:'hill',lat:38.19554,lng:-107.78971};
const north = {id:'north',lat:38.18224,lng:-107.74836};
function ridgwayPreview(stops, options = {}) {
  return regionalPreview(stops,{flowRows:[westboundFlow],...options});
}

test('Ridgway works west from Ouray without Log Hill and respects the 120-second cap', async () => {
  const stops = [ouray,west,east,village];
  const run = seconds => ridgwayPreview(stops, {
    durations: stops.map((_,i)=>stops.map((_,j)=>i===j?0:i===0 && j===2?60+seconds:60)),
  });
  const accepted = await run(120);
  assert.deepEqual(accepted.ids,['first','east','west','last']);
  assert.equal(accepted.appliedPreferences[0].id,westboundFlow.id);
  assert.deepEqual((await run(121)).ids,['first','west','east','last']);
  assert.deepEqual((await ridgwayPreview(stops,{flowRows:[]})).ids,['first','west','east','last']);
});

test('Ridgway preserves the pinned town stop and unrelated stops while grouping Ouray, town and Log Hill', async () => {
  const stops = [{...east,id:'first'},north,logHill,west,east,{...ouray,id:'ouray'},village];
  const result = await ridgwayPreview(stops);
  assert.deepEqual(result.ids,['first','north','ouray','east','west','hill','last']);
});

test('Ridgway skips reverse trips, a missing approach, and a missing westbound exit', async () => {
  for (const stops of [
    [{...village,id:'first'},west,east,{...ouray,id:'last'}],
    [{...north,id:'first'},west,east,village],
    [ouray,west,east,{...north,id:'last'}],
  ]) {
    const result = await ridgwayPreview(stops);
    assert.deepEqual(result.ids,stops.map(s=>s.id));
    assert.equal(result.appliedPreferences.length,0);
  }
});

// Exercise the actual disabled seed rows as if enabled for one pilot account.
const localSql = fs.readFileSync(path.join(__dirname,
  '../supabase/migrations/20261224001000_telluride_local_flows.sql'), 'utf8');
const [downtown, mountain] = Array.from(localSql.matchAll(
  /\('([^']+)', array(\[[^\]]+\]),\s*'([^']+)',\s*(\d+), '([^']+)'/g),
  ([,id,b,g,l,explanation]) => ({id,entry_bounds:JSON.parse(b),zone_groups:JSON.parse(g),
    max_extra_seconds:Number(l),explanation}));
const approach = {id:'first',lat:38.016059,lng:-108.052641};
const southStop = {id:'south',lat:37.936191,lng:-107.813578};
const eastStop = {id:'east',lat:37.936695,lng:-107.80806};
const centralStop = {id:'central',lat:37.938327,lng:-107.810033};
const sanJoaquin = {id:'san',lat:37.93131,lng:-107.851171};
const core = {id:'core',lat:37.937071,lng:-107.845736};
const lawson = {id:'lawson',lat:37.94064,lng:-107.876935};
const exitStop = {id:'last',lat:38.016059,lng:-108.052641};
function localPreview(stops, options = {}) {
  return regionalPreview(stops,{flowRows:[downtown,mountain],...options});
}

test('Downtown uses south, east, central/north and respects block exceptions and pins', async () => {
  const stops=[approach,centralStop,eastStop,southStop,exitStop];
  assert.deepEqual((await localPreview(stops)).ids,['first','south','east','central','last']);
  for(const address of ['200 E Colorado Ave','110 East Columbia Avenue','556 W Colorado Ave']) {
    const central={...southStop,id:'block',address};
    assert.deepEqual((await localPreview([approach,central,eastStop,exitStop])).ids,
      ['first','east','block','last']);
  }
  const block={...centralStop,address:'300 E. Columbia Ave'};
  assert.deepEqual((await localPreview([approach,centralStop,{...block,id:'block'},exitStop])).ids,
    ['first','block','central','last']);
});

test('Mountain Village keeps Ski Ranch North early, San Joaquin inbound and Lawson Point on exit', async () => {
  const ski={id:'ski',lat:37.906445,lng:-107.882725};
  const stops=[ouray,lawson,core,sanJoaquin,ski,{...centralStop,id:'last'}];
  const preview=await localPreview(stops);
  assert.deepEqual(preview.ids,['first','ski','san','core','lawson','last']);
  assert.equal(preview.appliedPreferences[0].id,mountain.id);
  const north={...core,id:'north',address:'98 Aspen Ridge Drive'};
  assert.deepEqual((await localPreview([approach,north,core,exitStop])).ids,['first','core','north','last']);
  for(const address of ['457 Mountain Village Blvd','100 Victoria Drive']) {
    assert.deepEqual((await localPreview([approach,north,{...lawson,address},exitStop])).ids,
      ['first','lawson','north','last']);
  }
});

test('local guidance skips reverse entry, separate visits, disabled rules and excess time', async () => {
  const stops=[approach,centralStop,southStop,exitStop];
  const reverse={...approach,lng:-107.76};
  for(const order of [[reverse,...stops.slice(1)],[approach,centralStop,core,southStop,exitStop]]) {
    assert.equal((await localPreview(order)).appliedPreferences.length,0);
  }
  assert.equal((await localPreview(stops,{flowRows:[]})).appliedPreferences.length,0);
  for(const extra of [120,121]){
    const durations=stops.map((_,i)=>stops.map((_,j)=>i===j?0:i===0&&j===2?60+extra:60));
    const proposal=await localPreview(stops,{durations});
    assert.equal(proposal.appliedPreferences.length,extra===120?1:0);
  }
});

test('two local matches share a single allowance and cannot reorder the other area', async () => {
  const stops=[approach,lawson,sanJoaquin,centralStop,southStop,exitStop];
  const result=await localPreview(stops);
  assert.deepEqual(Array.from(result.appliedPreferences,r=>r.id),[mountain.id,downtown.id]);
  assert.deepEqual(result.ids,['first','san','lawson','south','central','last']);
  const reversed=await localPreview(stops,{flowRows:[mountain,downtown]});
  assert.deepEqual(reversed.ids,result.ids);
});

test('two local changes share 120 seconds measured from the original route',async()=>{
  const stops=[approach,lawson,sanJoaquin,centralStop,southStop,exitStop];
  for (const [extra,limit,expected] of [[50,120,2],[51,120,1],[50,100,1]]){
    const durations=matrix(stops,60);
    durations[2][1]+=70;
    durations[4][3]+=extra;
    const result=await localPreview(stops,{durations,flowRows:[downtown,{...mountain,max_extra_seconds:limit}]});
    assert.equal(result.appliedPreferences.length,expected);
    assert.deepEqual(result.ids,expected===2?['first','san','lawson','south','central','last']:
      ['first','san','lawson','central','south','last']);
    assert.equal(result.estimatedSeconds,300+(expected===2?120:70));
  }
});

test('regional grouping can unlock two local flows, without undoing the regional order',async()=>{
  const stops=[approach,centralStop,lawson,southStop,sanJoaquin,exitStop];
  const result=await localPreview(stops,{flowRows:[downtown,mountain,regional]});
  assert.deepEqual(result.ids,['first','san','lawson','south','central','last']);
  assert.deepEqual(Array.from(result.appliedPreferences,r=>r.id),[regional.id,mountain.id,downtown.id]);
});

test('a conflicting later sequence cannot undo an earlier one or claim credit',async()=>{
  const stops=[approach,centralStop,sanJoaquin,exitStop];
  const reverse={...regional,id:'z-reverse',zone_groups:[['Downtown Telluride'],['Mountain Village']]};
  for(const rows of [[reverse,regional],[regional,reverse]]){
    const result=await localPreview(stops,{flowRows:rows});
    assert.deepEqual(result.ids,['first','san','central','last']);
    assert.deepEqual(Array.from(result.appliedPreferences,r=>r.id),[regional.id]);
  }
});

const fruitaSql = fs.readFileSync(path.join(__dirname,
  '../supabase/migrations/20261224002000_fruita_continuous_flow.sql'), 'utf8');
const [,flowId,entryBounds,zoneGroups,timeLimit,reason] = fruitaSql.match(
  /values \('([^']+)', array(\[[^\]]+\]),\s*'([^']+)',\s*(\d+), '([^']+)'/);
const fruitaRow = {id:flowId,entry_bounds:JSON.parse(entryBounds),zone_groups:JSON.parse(zoneGroups),
  max_extra_seconds:Number(timeLimit),explanation:reason};
const gjStart = {id:'first',lat:39.118425,lng:-108.644585};
const gjFinish = {id:'last',lat:39.068535,lng:-108.566446};
const fruitaOne = {id:'one',lat:39.166784,lng:-108.757871};
const fruitaTwo = {id:'two',lat:39.153956,lng:-108.74172};
const gjOutside = {id:'other',lat:39.074347,lng:-108.572535,address:'Fruita, CO'};
const fruitaTrip = [gjStart,fruitaOne,fruitaTwo,gjFinish];
const matrix = (stops,value) => stops.map((_,i)=>stops.map((_,j)=>i===j?0:value));
function fruitaPreview(stops, options = {}) {
  return regionalPreview(stops,{flowRows:[fruitaRow],distances:matrix(stops,1000),...options});
}

test('Fruita closes a split visit without moving pinned endpoints or sorting the other area', async () => {
  const stops=[{...fruitaOne,id:'first'},gjOutside,fruitaTwo,gjFinish];
  const result=await fruitaPreview(stops);
  assert.deepEqual(result.ids,['first','two','other','last']);
  assert.equal(result.appliedPreferences[0].id,fruitaRow.id);
  assert.deepEqual((await fruitaPreview(stops,{flowRows:[]})).ids,stops.map(s=>s.id));
  assert.equal((await fruitaPreview([gjStart,fruitaOne,gjOutside,gjFinish])).appliedPreferences.length,0);
});

test('Fruita chooses the shorter road exit within the time cap, without a fixed last customer',async()=>{
  const distances=matrix(fruitaTrip,1000);
  distances[2][3]=3000;
  for (const extra of [120,121]){
    const durations=matrix(fruitaTrip,60);
    durations[0][2]+=extra;
    const result=await fruitaPreview(fruitaTrip,{durations,distances});
    assert.deepEqual(result.ids,extra===120?['first','two','one','last']:['first','one','two','last']);
  }
  distances[1][3]=4000;
  assert.equal((await fruitaPreview(fruitaTrip,{distances})).appliedPreferences.length,0);
  assert.equal((await fruitaPreview(fruitaTrip,{distances:undefined})).appliedPreferences.length,0);
});

test('Fruita does not trade away easier curb approaches to save distance',async()=>{
  const distances=matrix(fruitaTrip,1000);
  distances[2][3]=3000;
  const curbDurations=matrix(fruitaTrip,60);
  curbDurations[0][2]=100;
  const result=await fruitaPreview(fruitaTrip,{distances,curb:true,curbDurations});
  assert.deepEqual(result.ids,['first','one','two','last']);
});

const lotSql = fs.readFileSync(path.join(__dirname,
  '../supabase/migrations/20261224003000_north_avenue_lot_access.sql'), 'utf8');
const [,lotId,lotBounds,lotGroups,lotLimit,lotReason] = lotSql.match(
  /values \('([^']+)', array(\[[^\]]+\]),\s*'([^']+)',\s*(\d+), '([^']+)'/);
const lotRow = {id:lotId,entry_bounds:JSON.parse(lotBounds),zone_groups:JSON.parse(lotGroups),
  max_extra_seconds:Number(lotLimit),explanation:lotReason};
const gustave = {id:'gustave',name:'GUSTAVE A LARSON GRJ',address:'2930 NORTH AVE',lat:39.077673,lng:-108.509692};
const dalTile = {...gustave,id:'tile',name:'DAL TILE 250',address:'2930 N Ave Ste 3'};
const neighbor = {id:'neighbor',lat:39.076823,lng:-108.512385};
const lotTurn = (entering,good) => {
  const left = good === entering;
  const maneuver = {location:[-108.509446,39.07732],type:'turn',modifier:left?'left':'right',
    bearing_before:entering?(good?90:270):180,bearing_after:entering?350:(good?270:90)};
  return entering ? [{name:'North Avenue'},{name:'',maneuver},{maneuver:{type:'arrive',modifier:'left'}}]
    : [{name:''},{name:'North Avenue',maneuver}];
};
const lotPin = [gustave.lng,gustave.lat].join(',');
const neighborPin = [neighbor.lng,neighbor.lat].join(',');
function accessPreview(stops,options={}) {
  return regionalPreview(stops,{flowRows:[lotRow],lotSteps:([from,to])=>
    lotTurn(to===lotPin,from!==neighborPin),...options});
}

test('the shared lot uses confirmed North Avenue turns for either customer or a single visit to both',async()=>{
  for(const block of [[gustave],[dalTile],[gustave,dalTile]]){
    const stops=[gjStart,neighbor,...block,gjFinish];
    const result=await accessPreview(stops);
    assert.deepEqual(result.ids,['first',...block.map(s=>s.id),'neighbor','last']);
    assert.equal(result.appliedPreferences[0].id,lotId);
  }
});

test('the lot rule protects the exit, requires both legs and ignores unknown turns',async()=>{
  const stops=[gjStart,neighbor,dalTile,gjFinish];
  for(const lotSteps of [
    ([from,to])=>lotTurn(to===lotPin,from!==neighborPin && to!==neighborPin),
    ()=>lotTurn(true,true).slice(-1),
    ()=>{throw Error('offline');},
    ([,to])=>lotTurn(to===lotPin,true),
  ]){
    const result=await accessPreview(stops,{lotSteps});
    assert.deepEqual(result.ids,stops.map(s=>s.id));
    assert.equal(result.appliedPreferences.length,0);
  }
});

test('unrelated addresses, other tenants, disabled rules and pinned lot stops need no access requests',async()=>{
  let requests=0;
  const lotSteps=()=>{requests++;return [];};
  for(const stop of [{...gustave,address:'2931 North Ave'},{...gustave,name:'Other tenant'},{...gustave,lng:-108.45}]){
    await accessPreview([gjStart,neighbor,stop,gjFinish],{lotSteps});
  }
  await accessPreview([{...gustave,id:'first'},neighbor,gjOutside,gjFinish],{lotSteps});
  await accessPreview([gjStart,neighbor,gjOutside,{...dalTile,id:'last'}],{lotSteps});
  await accessPreview([gjStart,neighbor,gustave,gjFinish],{lotSteps,flowRows:[]});
  assert.equal(requests,0);
});

test('the two-minute cap still applies to driveway access',async()=>{
  const stops=[gjStart,neighbor,gustave,gjFinish];
  for(const extra of [120,121]){
    const durations=matrix(stops,60);
    durations[0][2]+=extra;
    const result=await accessPreview(stops,{durations});
    assert.equal(result.appliedPreferences.length,extra===120?1:0);
  }
});

test('Dev rule checks show each independent limit and never change the suggested order', async () => {
  const rule = { enabled:true, maxExtraSeconds:120, text:'Private driver wording',
    entry:[4000,-10800], earlier:[4200,-10800], later:[4100,-10800] };
  for (const [toTown, back, time, crossings] of [
    [40,170,'pass','pass'], [40,171,'blocked','pass'],
    [1600,40,'pass','blocked'], [1800,40,'blocked','blocked'],
  ]) {
    const diagnostics = [];
    // first → inbound → town costs 90s. For the crossing cases only first/inbound share a zone.
    const durations = [[0,40,toTown],[40,0,50],[toTown,back,0]];
    if (crossings === 'blocked') {
      durations[1][2] = 1600;
      durations[2][1] = 50;
    }
    const options = { curb:false, confirmed:[rule], durations };
    const plain = await preview({...options, diagnostics});
    assert.deepEqual(diagnostics, []);
    const traced = await preview({...options, dev:true, diagnostics});
    assert.deepEqual(traced.ids,plain.ids);
    assert.deepEqual(traced.calls,plain.calls);
    assert.match(diagnostics[0],new RegExp('Time .* · '+time));
    assert.match(diagnostics[0],new RegExp('Zone crossings .* · '+crossings));
    assert.equal(Boolean(traced.confirmedRuleNote),time==='pass' && crossings==='pass');
    assert.doesNotMatch(diagnostics.join(' '),/Private|unload|delivery|10800/);
  }
});

test('Dev distinguishes a missing approach, already preferred order and subsequent skipped rules', async () => {
  const rule = {enabled:true,maxExtraSeconds:120,text:'Test',
    flow:{approach:[4000,-10800],exit:[4300,-10800],preferred:[[4100,-10800],[4200,-10800]]}};
  const diagnostics = [];
  const options = {dev:true, diagnostics, curb:false, extra:[{id:'last',name:'End',lat:43,lng:-108}],
    finish:{kind:'stop',stopId:'last'},durations:[[0,10,50,90],[10,0,10,50],[50,10,0,10],[90,50,10,0]]};
  const reverse = {...rule, flow:{...rule.flow,preferred:[...rule.flow.preferred].reverse()}};
  await preview({...options,confirmed:[{...rule,enabled:false},
    {...rule,flow:{...rule.flow,approach:[3900,-10800]}},rule,reverse,rule]});
  assert.match(diagnostics.join(' '),/Disabled.*Approach area missing.*already in preferred order.*applied/s);
  assert.match(diagnostics.at(-1),/Remaining rules skipped/);
  diagnostics.length=0;
  await preview({...options,activeStopId:'first',confirmed:[rule]});
  assert.match(diagnostics[0],/Active stop/);
});

test('11 deliveries plus Home Base count both full matrices on each run', async () => {
  const deliveries = Array.from({length:11}, (_,i) => ({id:String(i),name:'Stop '+i,lat:40+i/100,lng:-108}));
  const durations = Array.from({length:12},(_,i)=>Array.from({length:12},(_,j)=>Math.abs(i-j)*60));
  const receipts = [];
  for(let i=0;i<2;i++) await preview({deliveries,durations,curbDurations:durations,startAddress:'Yard',receipts});
  for(const kind of ['matrix','curb_matrix'])
    assert.deepEqual(receipts.filter(([op])=>op===kind),Array(2).fill([kind,'completed',144]));
});
