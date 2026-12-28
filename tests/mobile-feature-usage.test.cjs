const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const { createHash } = require("node:crypto");
const read = file => fs.readFileSync(file, "utf8");

function phone(storage = new Map(), dev = false) {
  const calls = [];
  const state = { user: "A", online: true };
  const modules = {
    "@react-native-async-storage/async-storage": { __esModule: true, default: {
      getItem: async k => storage.get(k),
      setItem: async (k, value) => storage.set(k, value),
      removeItem: async k => storage.delete(k),
    } },
    "expo-crypto": {
      CryptoDigestAlgorithm: { SHA256: "sha256" },
      digestStringAsync: async (algorithm, text) => createHash(algorithm).update(text).digest("hex"),
    },
    "./supabase": { supabase: {
      auth: { getSession: async () => ({ data: { session: { user: { id: state.user } } } }) },
      rpc: (name, args) => ({ abortSignal: async () => {
        assert.equal(name, "record_mobile_feature_usage");
        calls.push(args);
        if (!state.online) throw Error("offline");
        return { data: true };
      } }),
    } },
  };
  const api = {};
  const code = ts.transpileModule(read("utils/mobile-feature-usage.ts"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  new Function("exports", "require", "__DEV__", code)(api, name => modules[name], dev);
  return { ...api, calls, storage, state };
}

test("offline duplicate uses retain one receipt per feature and survive a restart and account switch", async () => {
  const a = phone();
  a.state.online = false;
  await Promise.all(["manifest", "manifest", "sequence"].map(kind => a.recordFeatureUsage("A", kind, "original-id")));
  assert.equal(JSON.parse([...a.storage.values()][0]).length, 2);
  assert.ok(![...a.storage.values()][0].includes("original-id"));
  const b = phone(a.storage);
  b.state.user = "B";
  await b.flushFeatureUsage("A");
  await b.flushFeatureUsage("B");
  assert.equal(b.calls.length, 0);
  b.state.user = "A";
  await b.flushFeatureUsage("A");
  assert.equal(b.calls.length, 2);
  assert.equal(b.storage.size, 0);
  assert.deepEqual(b.calls[0], a.calls[0]);
  assert.notEqual(b.calls[0].p_item_key, b.calls[1].p_item_key);
});

test("the same route has the same opaque key, and a fresh route has a different key", async () => {
  const p = phone();
  for (const key of ["original", "original", "replacement"]) await p.recordFeatureUsage("A","sequence",key);
  assert.equal(p.calls.length, 3);
  assert.equal(p.calls[0].p_item_key,p.calls[1].p_item_key);
  assert.notEqual(p.calls[0].p_item_key,p.calls[2].p_item_key);
  assert.deepEqual(Object.keys(p.calls[0]).sort(),["p_dev","p_feature","p_item_key","p_occurred_at","p_user_id"]);
  assert.equal(p.calls[0].p_dev,false);
  const dev = phone(new Map(),true);
  await dev.recordFeatureUsage("A","sequence","original");
  assert.equal(dev.calls[0].p_dev,true);
});

test("storage errors cannot reject a completed import", async () => {
  const p = phone({get() { throw Error("storage unavailable"); }});
  await p.recordFeatureUsage("A","manifest","draft");
  assert.equal(p.calls.length, 0);
});

const engine = process.env.FREIGHTIQ_TEST_PGLITE;
test("owner report counts distinct successes, separates Dev and allows fourth uses", {skip: !engine}, async () => {
  const { PGlite } = require(engine);
  const db = new PGlite();
  const a = "00000000-0000-4000-8000-000000000001";
  const b = "00000000-0000-4000-8000-000000000002";
  const migration = name => read("supabase/migrations/"+name+".sql");
  const report = read("scripts/mobile-usage-report.sql").replace(
    "date_trunc('month', now() at time zone 'America/Denver')::date", "date '2025-02-01'");
  const totals = async (sql=report) => (await db.query(sql)).rows[0];
  const log = (user, feature, n, at="2025-02-10T10:00Z", dev=false) => db.query(
    "select public.record_mobile_feature_usage($1,$2,$3,$4,$5)",
    [user,dev,feature,String(n).padStart(64,"0"),at]);
  try {
    await db.exec(`
      create schema auth; create schema private;
      create role anon; create role authenticated; create role service_role;
      create table auth.users(id uuid primary key, email_confirmed_at timestamptz,
        deleted_at timestamptz, is_anonymous boolean default false);
      grant usage on schema auth, private to authenticated;
      create function auth.uid() returns uuid language sql as $$ select current_setting('request.jwt.claim.sub')::uuid $$;
      ${migration("20261207131559_route_learning_pilot").split("create function public.route_learning_area_order")[0]}
      ${migration("20261220175101_verified_driver_access")}
      ${migration("20261227204410_preserve_early_tester_access")}
      ${migration("20261227214635_mobile_feature_usage")}
      insert into auth.users(id,email_confirmed_at) values ('${a}',now()),('${b}',now());
    `);
    assert.equal(Number((await totals()).active_drivers),0);
    await db.exec(`set request.jwt.claim.sub='${a}'; set role anon`);
    await assert.rejects(log(a,"manifest",1),/permission denied/);
    await db.exec("reset role; set role authenticated");
    await assert.rejects(db.query(report),/permission denied/);
    await assert.rejects(log(b,"manifest",1),/Wrong usage account/);
    await assert.rejects(log(a,"invalid",1),/check constraint/);
    for (const feature of ["manifest","sequence"]) {
      for (const n of [1,2,2,3,4]) await log(a,feature,n);
    }
    await log(a,"sequence",99,"2025-02-01T06:59:00Z");
    await log(a,"sequence",99,"2025-02-01T07:00:00Z");
    await log(a,"sequence",100,"2025-02-02T07:00:00Z",true);
    await db.exec(`reset role; set request.jwt.claim.sub='${b}'; set role authenticated`);
    await log(b,"sequence",1,"2025-02-01T07:00:00Z");
    await db.exec("reset role");
    const row = await totals();
    assert.deepEqual([row.active_drivers,row.manifest_imports,row.smart_routes,row.drivers_over_three_imports,
      row.drivers_over_three_routes,row.drivers_over_either_limit].map(Number),[2,4,5,1,1,1]);
    assert.equal(Number((await totals(report.replace("false as dev","true as dev"))).smart_routes),1);
    assert.equal(Number((await totals(report.replace("2025-02","2025-01"))).smart_routes),1);
    const friday = async time => (await db.query(read("scripts/weekly-mobile-usage-report.sql")
      .replace("now()", "timestamptz '" + time + "'"))).rows;
    await db.exec(`set role authenticated`);
    await log(b,"manifest",10,"2025-02-01T00:59:59Z"); // Jan 31, 5:59 PM MST
    await log(b,"manifest",11,"2025-02-01T01:00:00Z"); // next week, still January
    await log(b,"manifest",12,"2025-02-08T01:00:00Z");
    await log(b,"manifest",13,"2025-03-15T00:00:00Z"); // Mar 14, 6 PM MDT
    await db.exec("reset role");
    const [week, month] = await friday("2025-02-08T01:00:00Z");
    assert.deepEqual([week.manifest_imports, month.manifest_imports, week.smart_routes,
      month.smart_routes, week.active_drivers].map(Number), [1,0,2,1,2]);
    assert.equal(Number((await friday("2025-02-08T00:59:59Z"))[0].manifest_imports),1);
    assert.equal(Number((await friday("2025-02-15T01:00:00Z"))[1].over_either),1);
    assert.equal(Number((await friday("2025-03-15T00:00:00Z"))[0].manifest_imports),0);
    assert.equal(Number((await friday("2025-03-22T00:00:00Z"))[0].manifest_imports),1);
    await db.exec(`delete from auth.users where id='${a}'`);
    assert.equal(Number((await totals()).active_drivers),1);
  } finally {
    await db.close();
  }
});
