const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

function loadSearch(readGuardedFreightIq) {
  function load(file) {
    const exports = {};
    vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText, {
      exports, require: name => name === './freightiq-stop-reads'
        ? { readGuardedFreightIq } : load(path.resolve(path.dirname(file), name) + '.ts'),
    });
    return exports;
  }
  return load(path.resolve('utils/saved-stop-search.ts')).searchSavedStops;
}

const params = {
  p_search_text: '125 3rd Ave,, OFC, Montrose CO 81401',
  p_center_lat: 38.48, p_center_lng: -107.86, p_radius_meters: 10000, p_result_limit: 2,
};

test('saved-stop chooser retries the alternate street style and retains guarded search bounds', async () => {
  const calls = [];
  const controller = new AbortController();
  const expected = { id: 'same', address: '125 Third Avenue, Montrose, CO 81401' };
  const search = loadSearch(async (operation, args, signal) => {
    assert.equal(operation, 'search_stops');
    assert.equal(args.p_radius_meters, params.p_radius_meters);
    assert.equal(args.p_result_limit, params.p_result_limit);
    assert.equal(signal, controller.signal);
    calls.push(args.p_search_text);
    return /third/i.test(args.p_search_text) ? [expected, expected] : [{ id: 'other', address: '125 5th Ave' }];
  });
  const rows = await search(params, controller.signal);
  assert.equal(calls.join('|'), '125 3rd Ave, Montrose CO 81401|125 third Ave, Montrose CO 81401');
  assert.equal(rows.map(row => row.id).join(','), 'same,other');
});

test('an equivalent saved match or an ordinary business query uses one read', async () => {
  for (const query of [params.p_search_text, 'Campbel Supply']) {
    let calls = 0;
    const search = loadSearch(async () => {
      calls++;
      return [{ id: 'same', address: '125 Third Avenue, Montrose, CO 81401' }];
    });
    assert.equal((await search({ ...params, p_search_text: query })).length, 1);
    assert.equal(calls, 1);
  }
});

test('street retry admits the exact saved stop across towns and offers an omitted suite behind it', async () => {
  const calls = [];
  const peaks = {id:'peaks', address:'136 Country Club Dr. Mountain Village, Colorado 81435, United States'};
  const query = '136 Country Club Drive, Telluride, CO 81435';
  const search = loadSearch(async (_, args) => {
    calls.push(args.p_search_text);
    if (args.p_search_text === query) return [{id:'other',address:'110 Prospect Creek, Telluride, CO 81435'}];
    return [{id:'wrong',address:'136 Country Club Dr, Ouray, CO 81427'},
      {id:'state',address:'136 Country Club Dr, Mountain Village, UT 81435'},
      {id:'suite',address:'136 Country Club Dr Suite 3, Mountain Village, CO 81435'}, peaks, peaks];
  });
  assert.deepEqual(Array.from(await search({...params,p_search_text:query}),x=>x.id),['peaks','suite']);
  assert.deepEqual(calls,[query,'136 Country Club Drive']);
});

test('optional street search preserves primary results on failure and respects cancellation', async () => {
  for (const cancel of [false,true]) {
    const controller = new AbortController();
    let calls = 0;
    const search = loadSearch(async () => {
      if (++calls > 1) throw Error('offline');
      if (cancel) controller.abort();
      return [{id:'original'}];
    });
    const results = await search({...params,p_search_text:'136 Country Club Drive Telluride CO 81435'},controller.signal);
    assert.equal(results[0].id,'original');
    assert.equal(calls,cancel ? 1 : 2);
  }
});

test('street and city alone recover the saved resort without admitting unrelated stops', async () => {
  const peaks = { id: 'peaks', address: '136 Country Club Dr. Mountain Village, CO 81435' };
  const search = loadSearch(async (_, args) => {
    if (args.p_search_text.toLowerCase() !== '136 country club drive') return [];
    return [
      peaks,
      { id: 'other', address: '136 Country Club Dr, Ouray, CO 81427' },
      { id: 'state', address: '136 Country Club Dr, Mountain Village, UT 81435' },
      { id: 'zip', address: '136 Country Club Dr, Mountain Village, CO 81427' },
      { id: 'suite', address: '136 Country Club Dr Suite 3, Mountain Village, CO 81435' },
    ];
  });
  for (const query of ['136 country club drive, telluride', '136 Country Club Drive Telluride']) {
    assert.deepEqual(Array.from(await search({ ...params, p_search_text: query }), x => x.id), ['peaks']);
  }
  for (const query of ['136 Country Club Drive, Telluride, UT', '136 Country Club Drive, Telluride 81401']) {
    assert.equal((await search({ ...params, p_search_text: query })).length, 0);
  }
});

test('city-only locality requires a matching town for ordinary street searches', async () => {
  const search = loadSearch(async (_, args) => args.p_search_text === '122 Main Street' ? [
    { id: 'near', address: '122 Main St, Delta, CO 81416' },
    { id: 'wanted', address: '122 Main St, Grand Junction, CO 81501' },
    { id: 'unknown', address: '122 Main St, Grand Junction' },
  ] : []);
  const results = await search({ ...params, p_search_text: '122 Main Street, Grand Junction' });
  assert.deepEqual(Array.from(results, x => x.id), ['wanted']);
});

test('typing and erasing state and ZIP keeps only the matching saved street and locality', async () => {
  const search = loadSearch(async (_, args) => args.p_search_text === '136 country club drive' ? [
    { id: 'peaks', address: '136 Country Club Dr. Mountain Village, CO 81435' },
    { id: 'other', address: '136 Country Club Dr, Ouray, CO 81427' },
    { id: 'suite', address: '136 Country Club Dr Suite 3, Mountain Village, CO 81435' },
  ] : []);
  const suffix = ', co 81435';
  for (const town of [' telluride', ', telluride']) {
    const base = '136 country club drive' + town;
    const steps = Array.from({ length: suffix.length + 1 }, (_, i) => base + suffix.slice(0, i));
    for (const query of [...steps, ...steps.reverse()]) {
      const results = await search({ ...params, p_search_text: query });
      assert.deepEqual(Array.from(results, x => x.id), query.endsWith('81435') ? ['peaks','suite'] : ['peaks'], query);
    }
    for (const end of [', u', ', ut 8', ', co 9', ', co 8142']) {
      assert.equal((await search({ ...params, p_search_text: base + end })).length, 0, end);
    }
  }
});

test('partial address words recover matching abbreviated streets only', async () => {
  const search = loadSearch(async (_, args) =>
    ['136 country cl', '136 country club dr'].includes(args.p_search_text) ? [
      {id:'other', address:'136 Country Cliff Rd, Ouray, CO 81427'},
      {id:'wrong', address:'136 Country Club Ct, Delta, CO 81416'},
      {id:'saved', address:'136 Country Club Dr. Mountain Village, CO 81435'},
    ] : []);
  for (const end of ['clu', 'club dri', 'club driv']) {
    const rows = await search({...params, p_search_text:'136 country ' + end});
    assert.deepEqual(Array.from(rows, x => x.id), end === 'clu' ? ['wrong', 'saved'] : ['saved'], end);
  }
});

test('Map and Add Stop recover a street-type variation with only the supplied locality and unchanged bounds', async () => {
  const fhe = {id:'fhe',address:'1597 Cipolla Rd, Fruita, Colorado 81521, United States'};
  const search = loadSearch(async (operation, args) => {
    assert.equal(operation,'search_stops');
    assert.equal(args.p_radius_meters,params.p_radius_meters);
    if (args.p_search_text !== '1597 Cipolla') return [];
    return [fhe, fhe, {id:'other',address:'1598 Cipolla Drive, Fruita, CO 81521'},
      {id:'unit',address:'1597 Cipolla Rd Unit 2, Fruita, CO 81521'},
      {id:'dir',address:'1597 E Cipolla Rd, Fruita, CO 81521'}];
  });
  for (const end of ['', ', Fruita', ' Fruita CO', ', Fruita, CO 8', ', Fruita, CO 81521']) {
    const rows = await search({...params,p_result_limit:5,p_search_text:'1597 Cipolla Way'+end});
    assert.deepEqual(Array.from(rows,r=>r.id),['fhe','unit','dir'],end);
  }
  for (const end of [', Delta, CO 81521', ', Fruita CO 81505']) {
    assert.equal((await search({...params,p_search_text:'1597 Cipolla Way'+end}))[0].id,'fhe');
  }
  for (const end of [', Delta CO 81416', ', Fruita UT', ', Fruita CO 814']) {
    assert.equal((await search({...params,p_result_limit:5,p_search_text:'1597 Cipolla Way'+end})).length,0,end);
  }
});

test('both map searches recover a typo or omitted detail while rejecting contradictory details', async () => {
  for (const [street,expected] of [['726 N Scarlet Dr Unit 5','726 Scarlet Dr'],['726 Scarlt Dr','726 Scarlet Dr']]) {
    const search = loadSearch(async (_, args) => args.p_search_text.includes(',') ? [] :
      [expected,'722 Scarlet Dr','726 S Other Dr','726 S Scarlet Dr Unit 4'].map((line,i) =>
        ({id:String(i), address:line+', Grand Junction, CO 81505'})));
    const result = await search({...params,p_search_text:street+', Grand Junction, CO 81505'});
    assert.equal(result[0]?.id,'0');
    if (street.includes('Unit')) assert.deepEqual(Array.from(result,c=>c.id),['0']);
  }
});

test('one missing L recovers nearby FHE for Rd and Way without widening the search', async () => {
  const fhe = {id:'fhe',address:'1597 Cipolla Rd, Fruita, CO 81521'};
  for (const suffix of ['rd','way','way, Fruita, CO 81521']) {
    const calls = [];
    const signal = new AbortController().signal;
    const search = loadSearch(async (op, args, token) => {
      calls.push({op,args:{...args},token});
      if (args.p_search_text !== '1597') return [];
      return [{id:'other',address:'1597 Cherry Rd, Fruita, CO 81521'},
        {id:'neighbor',address:'1598 Cipolla Rd, Fruita, CO 81521'},fhe,fhe];
    });
    const rows = await search({...params,p_search_text:'1597 cipola '+suffix},signal);
    assert.deepEqual(Array.from(rows,r=>r.id),['fhe']);
    assert.deepEqual(calls.filter(c=>c.args.p_search_text==='1597'),
      [{op:'search_stops',args:{...params,p_search_text:'1597'},token:signal}]);
  }
});

test('house-number retry respects conflicting address details and does not run on exact hits', async () => {
  const fhe={id:'fhe',address:'1597 E Cipolla Rd Unit 2, Fruita, CO 81521'};
  const calls=[];
  const search=loadSearch(async (_,args)=>{
    calls.push(args.p_search_text);
    return ['1597','1597 E Cipolla Rd Unit 2'].includes(args.p_search_text)?[fhe]:[];
  });
  assert.equal((await search({...params,p_search_text:'1597 E Cipolla Rd Unit 2'}))[0]?.id,'fhe');
  assert.ok(!calls.includes('1597'));
  for(const query of ['1597 W Cipola Rd','1597 E Cipola Rd Unit 3','1597 Cipola Rd, Fruita, UT 81521','1597 Cipola Way, Denver, CO 80202']){
    assert.equal((await search({...params,p_search_text:query})).length,0,query);
  }
});

test('saved stop stays visible while typing and erasing a typo before the street type', async () => {
  const fhe={id:'fhe',address:'1597 Cipolla Rd, Fruita, CO 81521'};
  const calls=[];
  const search=loadSearch(async (_,args)=>{
    const q=args.p_search_text.toLowerCase();
    calls.push(q);
    if (q==='1597') return [fhe,{id:'other',address:'1597 Cherry Rd, Fruita, CO 81521'},
      {id:'wrong',address:'1598 Cipolla Rd, Fruita, CO 81521'}];
    return '1597 cipolla rd'.startsWith(q)?[fhe]:[];
  });
  for (const end of ['rd','way','road']) {
    const text='1597 cipola '+end;
    const steps=Array.from({length:text.length-3},(_,i)=>text.slice(0,i+4));
    for (const q of [...steps,...steps.reverse()]) {
      calls.length=0;
      const rows=await search({...params,p_search_text:q});
      assert.equal(rows[0]?.id,'fhe',q);
      if (q.includes('cipola')) assert.equal(rows.length,1,q);
      else assert.equal(calls.length,1,q);
    }
  }
  for(const q of ['1597 cipola xyz','1597 cipola 12','1597 cipola, Denver','1597 cipaxa']){
    assert.equal((await search({...params,p_search_text:q})).length,0,q);
  }
});
