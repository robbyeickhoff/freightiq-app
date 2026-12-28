const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const engine = process.env.FREIGHTIQ_TEST_PGLITE;
const code = ts.transpileModule(fs.readFileSync("utils/navigation-disclosure.ts", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const flush = () => new Promise(resolve => setImmediate(resolve));

function phone(server, storage = new Map()) {
  const api = {};
  const modules = {
    "@react-native-async-storage/async-storage": { __esModule: true, default: {
      getItem: async key => storage.get(key),
      setItem: async (key, value) => storage.set(key, value),
    } },
    "./supabase": { supabase: { rpc: (name, args) => ({ abortSignal: async () => {
      assert.equal(name, "navigation_disclosure");
      return server(args.p_user_id, args.p_acknowledge);
    } }) } },
  };
  new Function("exports", "require", code)(api, name => modules[name]);
  return api;
}

test("only a confirmed free account sees the disclosure, including during lookup errors", async () => {
  for (const data of ["exempt", "acknowledged", null, undefined, "unknown", "show"]) {
    const device = phone(() => ({ data }));
    assert.equal(await device.needsNavigationDisclosure("driver"), data === "show");
  }
  for (const server of [() => { throw Error("offline"); }, () => ({ data:"show", error:{} })]) {
    assert.equal(await phone(server).needsNavigationDisclosure("driver"), false);
  }
});

test("preview never acknowledges, Got It syncs across phones, different accounts remain independent", async () => {
  const accepted = new Set();
  const server = (id, write) => {
    if (write) accepted.add(id);
    return { data: accepted.has(id) ? "acknowledged" : "show" };
  };
  const first = phone(server);
  assert.equal(await first.needsNavigationDisclosure("a"), true);
  assert.equal(await first.needsNavigationDisclosure("a"), true);
  assert.equal(accepted.size, 0);
  first.acknowledgeNavigationDisclosure("a");
  await flush();
  assert.equal(await first.needsNavigationDisclosure("a"), false);
  assert.equal(await phone(server).needsNavigationDisclosure("a"), false);
  assert.equal(await first.needsNavigationDisclosure("b"), true);
});

test("failed acknowledgment survives restart and retries without repeating the notice", async () => {
  const storage = new Map();
  const failed = phone(() => { throw Error("offline"); }, storage);
  failed.acknowledgeNavigationDisclosure("a");
  await flush();
  const requests = [];
  const fresh = phone((id, write) => {
    requests.push([id, write]);
    return { data: "acknowledged" };
  }, storage);
  assert.equal(await fresh.needsNavigationDisclosure("a"), false);
  await flush();
  assert.equal(await fresh.needsNavigationDisclosure("a"), false);
  assert.deepEqual(requests, [["a",true]]);
});

test("both platforms exempt all 24 testers, only verified drivers can acknowledge for themselves", {skip:!engine}, async t => {
  const { PGlite } = require(engine);
  const db = new PGlite();
  t.after(() => db.close());
  const sql = name => fs.readFileSync("supabase/migrations/"+name+".sql","utf8");
  const id = n => "00000000-0000-4000-8000-"+String(n).padStart(12,"0");
  await db.exec(`
    create schema auth; create schema private;
    create role anon; create role authenticated; create role service_role;
    create table auth.users(id uuid primary key, email_confirmed_at timestamptz,
      deleted_at timestamptz, is_anonymous boolean default false);
    grant usage on schema auth,private to authenticated;
    create function auth.uid() returns uuid language sql as $$ select current_setting('request.jwt.claim.sub')::uuid $$;
    ${sql("20261207131559_route_learning_pilot").split("create function public.route_learning_area_order")[0]}
    ${sql("20261223233000_shared_zone_flows").split("-- Owner review")[0]}
    insert into auth.users(id,email_confirmed_at) values ${Array.from({length:24},(_,i)=>"('"+id(i+1)+"',now())").join(",")};
    ${sql("20261220175101_verified_driver_access")}
    ${sql("20261227204410_preserve_early_tester_access")}
    insert into auth.users(id,email_confirmed_at) values ('${id(25)}',now()), ('${id(26)}',now()), ('${id(27)}',null);
    ${sql("20261228041644_navigation_disclosure")}
    set role anon;
  `);
  const call = async (n, write=false) => (await db.query(
    "select public.navigation_disclosure($1,$2) as status", [id(n), write])).rows[0].status;
  const signIn = n => db.exec("reset role; set request.jwt.claim.sub='"+id(n)+"'; set role authenticated");
  await assert.rejects(call(25), /permission denied/);
  for (let i=1; i<=24; i++) {
    await signIn(i);
    assert.equal(await call(i), "exempt");
    assert.equal(await call(i,true), "exempt");
  }
  await signIn(27);
  await assert.rejects(call(27,true), /Verified account/);
  await signIn(25);
  await assert.rejects(call(26,true), /Verified account/);
  await assert.rejects(db.query("select * from private.navigation_disclosure_acknowledgments"), /permission denied/);
  assert.equal(await call(25), "show");
  assert.equal(await call(25,true), "acknowledged");
  assert.equal(await call(25,true), "acknowledged");
  await signIn(26);
  assert.equal(await call(26), "show");
  await signIn(25);
  assert.equal(await call(25), "acknowledged");
  await db.exec("reset role");
  const count = async () => (await db.query("select count(*) as n from private.navigation_disclosure_acknowledgments")).rows[0].n;
  assert.equal(await count(), 1);
  await db.query("delete from auth.users where id=$1", [id(25)]);
  assert.equal(await count(), 0);
});
