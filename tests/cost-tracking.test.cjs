const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const read = name => fs.readFileSync(name, 'utf8');

function load(name, modules = {}, dev = false) {
  const api = {};
  const code = ts.transpileModule(read('utils/' + name + '.ts'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  new Function('exports','require','__DEV__',code)(api, key => modules[key], dev);
  return api;
}

test('preview, progress, restore, reroute, change and next delivery are distinct', () => {
  const api = load('cost-observation');
  const events = [];
  api.installObservation({record: op => events.push(op)});
  const event = api.guidanceCounter();
  for (const state of ['preview','loading','progress','started','progress','progress','started','costReroute','costRecovery','started'])
    event(state,'request','stop');
  event('started','new','stop');
  event('started','next','other');
  assert.deepEqual(events,['guidance_leg','reattach','reroute','route_change','guidance_leg']);
});

test('request keeps original account, error and result even if observer fails', async () => {
  const api = load('cost-observation');
  const events = [];
  api.installObservation({record(...args) { events.push(args); throw Error('storage'); }});
  const result = new Response(null,{status:429});
  const pending = api.roadRequest('directions',1,async () => result);
  const abort = new Error('timeout');
  abort.name = 'AbortError';
  const failed = api.roadRequest('arrival_matrix',24,async () => { throw abort; });
  api.installObservation({record: () => events.push('wrong user')});
  assert.equal(await pending,result);
  await assert.rejects(failed, e => e === abort);
  assert.deepEqual(events,[['directions','http_error',1],['arrival_matrix','cancelled',24]]);
});

test('offline receipts survive restart, remain bounded and replay only on original account', async () => {
  const storage = new Map(), calls = [];
  let user = 'a', online = false;
  function phone(dev) {
    const api = load('cost-observation');
    const queue = load('mobile-cost-usage',{
      './cost-observation':api, 'react-native':{Platform:{OS:'android'}},
      'expo-crypto':require('node:crypto'),
      '@react-native-async-storage/async-storage':{__esModule:true,default:{
        getItem: async k => storage.get(k), setItem: async (k,v) => storage.set(k,v),
        removeItem: async k => storage.delete(k),
      }},
      './supabase':{supabase:{
        auth:{getSession:async () => ({data:{session:{user:{id:user}}}})},
        rpc:(name,args) => ({abortSignal:async () => {
          calls.push({name,args});
          return {data:online};
        }}),
      }},
    },dev);
    queue.observeCosts(user);
    return {...api,...queue};
  }
  const first = phone(false);
  assert.deepEqual(first.costHints(),{platform:'android',build:'release'});
  await first.roadRequest('matrix',144,async () => new Response());
  const settle = () => new Promise(resolve => setImmediate(resolve));
  await settle();
  assert.equal(calls[0].name,'record_mobile_cost');
  const receipt = calls[0].args;
  assert.equal(receipt.p_units,144);
  online = true; user = 'b';
  await phone(false).flushCosts('a');
  user = 'a';
  await phone(true).flushCosts('a');
  assert.equal(calls.length,1);
  await phone(false).flushCosts('a');
  assert.deepEqual(calls[1].args,receipt);
  assert.equal(storage.size,0);
  online = false;
  const counter = first.guidanceCounter();
  for(let i=0;i<503;i++) counter('started','trip'+i,'private-stop');
  await settle();
  const raw = [...storage.values()][0];
  assert.equal(JSON.parse(raw).length,500);
  assert.ok(!raw.includes('private-stop'));
});

const engine = process.env.FREIGHTIQ_TEST_PGLITE;
test('private cost counters, access restrictions, retention and owner pricing', {skip:!engine}, async () => {
  const {PGlite} = require(engine);
  const db = new PGlite();
  const user = '00000000-0000-0000-0000-000000000001';
  const sql = read('supabase/migrations/20261229010309_private_cost_tracking.sql');
  const report = read('scripts/driver-cost-report.sql').replaceAll("date '2026-12-28'","date '2000-01-01'");
  try {
    await db.exec(`create schema auth; create schema private; create role anon;
      create role authenticated; create role service_role;
      create table auth.users(id uuid primary key); insert into auth.users values ('${user}');
      create function auth.uid() returns uuid language sql as $$select '${user}'::uuid$$;
      create function private.current_driver_is_verified() returns boolean language sql as $$select true$$;
      create schema cron; create function cron.schedule(text,text,text) returns int language sql as $$select 1$$;`);
    await db.exec(sql);
    const ai = `select public.record_service_cost('${user}',repeat('a',64),'ios','release','extract',
      'completed','gpt-5.6-terra','default',100,30,40)`;
    const mobile = `select public.record_mobile_cost('${user}',repeat('b',64),now(),'android','dev','matrix','completed',144)`;
    await db.exec('set role anon');
    await assert.rejects(db.exec(mobile),/permission denied/);
    await db.exec('reset role; set role authenticated');
    await assert.rejects(db.exec(ai),/permission denied/);
    await assert.rejects(db.exec('select * from private.cost_daily'),/permission denied/);
    await assert.rejects(db.exec(mobile.replace(user,user.slice(0,-1)+'2')),/Access denied/);
    for (const invalid of [mobile.replace('144','626'),mobile.replace('matrix','extract'),mobile.replace('144','null')])
      await assert.rejects(db.exec(invalid),/Invalid mobile cost/);
    await db.exec(mobile+';'+mobile+';reset role;set role service_role;'+ai+';'+ai+';reset role');
    const rows = (await db.query(report)).rows;
    assert.equal(rows.length,2);
    assert.ok(rows.every(row => row.calls===1));
    assert.equal(rows.find(r=>r.operation==='matrix').units,144);
    assert.equal(+rows.find(r=>r.operation==='extract').estimated_ai_usd_before_credits,0.000626);
    // Cover the alias and snapshot with cached review input and an uncached draft.
    await db.exec('begin');
    for (const [key, operation, model, usage, expected] of [
      ['e', 'review_sequence', 'gpt-4.1-mini-2025-04-14', '1564,1408,79', 0.0003296],
      ['f', 'draft_sequence_rule', 'gpt-4.1-mini', '360,0,54', 0.0002304],
    ]) {
      await db.exec(ai.replace("'a'", "'" + key + "'").replace('extract', operation)
        .replace('gpt-5.6-terra', model).replace('100,30,40', usage));
      const row = (await db.query(report)).rows.find(r => r.operation === operation);
      assert.equal(row.pricing, 'estimated');
      assert.equal(+row.estimated_ai_usd_before_credits, expected);
    }
    await db.exec('rollback');
    await db.exec(ai.replace("'a'","'c'").replace('gpt-5.6-terra','unlisted'));
    await db.exec(ai.replace("'a'","'d'").replace('100,30,40','null,null,null').replace('completed','incomplete'));
    for (const label of ['unpriced','missing usage'])
      assert.ok((await db.query(report)).rows.some(r=>r.pricing===label && r.estimated_ai_usd_before_credits===null));
    await db.exec("update private.cost_daily set day_utc=day_utc-90 where operation='matrix'; update private.cost_receipts set received_at=now()-interval '31 days'");
    await db.exec(sql.split('$job$')[1]);
    assert.equal((await db.query(report.replace('date-29','date-99'))).rows.length,3);
    assert.equal((await db.query('select * from private.cost_receipts')).rows.length,0);
    await db.exec('delete from auth.users');
    assert.equal((await db.query(report)).rows.length,0);
  } finally { await db.close(); }
});
