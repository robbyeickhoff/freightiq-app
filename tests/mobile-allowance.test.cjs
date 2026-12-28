const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const crypto = require("node:crypto");
const engine = process.env.FREIGHTIQ_TEST_PGLITE;

function mobile(respond) {
  const calls = [];
  const modules = {
    "expo-crypto": {
      randomUUID: crypto.randomUUID, CryptoDigestAlgorithm: { SHA256: "sha256" },
      digestStringAsync: async (algo, text) => crypto.createHash(algo).update(text).digest("hex"),
    },
    "./supabase": { supabase: { rpc: (name, args) => ({ abortSignal: async () => {
      assert.equal(name,"mobile_allowance");
      calls.push(args);
      return { data: await respond(args.p_action) };
    } }) } },
  };
  const api = {};
  const code = ts.transpileModule(fs.readFileSync("utils/mobile-allowance.ts","utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  new Function("exports","require",code)(api, name => modules[name]);
  return { ...api, calls };
}

test("blocked and unavailable claims preserve the draft and route, pilots save normally", async () => {
  let saved = 0;
  for (const status of ["limit", null, "available", "unlimited", "included"]) {
    const phone = mobile(() => status);
    const save = phone.saveManifestWithAllowance("driver","draft",async () => { saved++; });
    if (["unlimited","included"].includes(status)) await save;
    else await assert.rejects(save,phone.AllowanceError);
  }
  assert.equal(saved,2);
  const p = mobile(() => "limit");
  await assert.rejects(p.allowance("driver","sequence","key","check"),/3 free Smart Sequence routes/);
});

test("failed phone storage releases just that claim, success seals it", async () => {
  for (const fail of [true,false]) {
    const phone = mobile(action => action === "claim" ? "claimed" : action === "cancel" ? "cancelled" : "included");
    const result = phone.saveManifestWithAllowance("driver","draft",async () => { if (fail) throw Error("storage"); });
    if (fail) await assert.rejects(result,/storage/);
    else await result;
    assert.deepEqual(phone.calls.map(x=>x.p_action),["claim",fail ? "cancel" : "finish"]);
    assert.equal(phone.calls[0].p_attempt,phone.calls[1].p_attempt);
    assert.match(phone.calls[0].p_item_key,/^[a-f0-9]{64}$/);
  }
});

test("monthly limits by driver, feature and Denver month, including all 24 exempt accounts", {skip:!engine}, async t => {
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
    create function public.test_now() returns timestamptz language sql stable as $$select current_setting('test.clock')::timestamptz$$;
    set test.clock='2027-07-01 05:59:59Z';
    ${sql("20261227232145_mobile_monthly_allowances").replaceAll("now()", "public.test_now()")}
    ${sql("20261228000701_mobile_allowance_remaining").replaceAll("now()", "public.test_now()")}
    set request.jwt.claim.sub='${id(25)}'; set role anon;
  `);
  const call = async (feature,n,action="claim",attempt=id(99)) =>
    (await db.query("select public.mobile_allowance($1,$2,$3,$4) as state",
      [feature,String(n).padStart(64,"0"),action,feature==="manifest"?attempt:null])).rows[0].state;
  const usage = async (feature, n=1, user=null) =>
    (await db.query("select public.mobile_allowance_remaining(coalesce($1::uuid,auth.uid()),$2,$3) as info",
      [user,feature,String(n).padStart(64,"0")])).rows[0].info;
  const signIn = n=>db.exec("reset role; set request.jwt.claim.sub='"+id(n)+"'; set role authenticated");
  await assert.rejects(call("manifest",1),/permission denied/);
  await assert.rejects(usage("manifest",1,id(25)),/permission denied/);
  await signIn(27);
  await assert.rejects(usage("sequence"),/Verified account/);
  await assert.rejects(call("sequence",1),/Verified account/);
  for(let i=1;i<=24;i++){
    await signIn(i);
    for (const f of ["manifest","sequence"]) assert.equal(await usage(f),null);
    for (const feature of ["manifest","sequence"]) for(let n=1;n<=5;n++)
      assert.equal(await call(feature,n),"unlimited");
  }
  await signIn(25);
  await assert.rejects(db.query("select * from private.mobile_allowance_uses"),/permission denied/);
  await assert.rejects(db.query("select public.mobile_allowance('sequence',p_user_id=>$1)",[id(1)]),/Verified account/);
  await assert.rejects(usage("sequence",1,id(26)),/Verified account/);
  assert.equal(await call("manifest",5),"claimed");
  assert.equal((await usage("manifest")).remaining,2);
  await call("manifest",5,"cancel",id(98));
  assert.equal(await call("manifest",5,"check"),"included");
  await call("manifest",5,"cancel");
  assert.equal(await call("manifest",5,"check"),"available");
  for (const f of ["manifest","sequence"]) {
    assert.deepEqual(await usage(f),{remaining:3,total:3,included:false,reset_seconds:1});
    for(let i=1;i<=5;i++) assert.equal(await call(f,i,"check"),"available");
    assert.equal(await call(f,1),"claimed");
    assert.deepEqual(await usage(f),{remaining:2,total:3,included:true,reset_seconds:1});
    if(f==="manifest"){
      await call(f,1,"finish");await call(f,1,"cancel");
      assert.equal(await call(f,1,"check"),"included");
    }
    assert.equal(await call(f,2),"claimed");
    assert.equal((await usage(f,3)).remaining,1);
    assert.deepEqual((await Promise.all([call(f,3),call(f,4)])).sort(),["claimed","limit"]);
    assert.equal(await call(f,1),"included");
    assert.equal(await call(f,5,"check"),"limit");
    assert.equal((await usage(f)).remaining,0);
    assert.equal((await usage(f,5)).included,false);
  }
  await signIn(26);
  assert.equal((await usage("sequence")).remaining,3);
  assert.equal(await call("manifest",1),"claimed");
  await signIn(25);
  await db.exec("set test.clock='2027-07-01 06:00:00Z'");
  for (const f of ["manifest","sequence"]) {
    assert.equal(await call(f,1),"included");
    assert.deepEqual(await usage(f),{remaining:3,total:3,included:true,reset_seconds:31*86400});
    for(let i=6;i<=8;i++)assert.equal(await call(f,i),"claimed");
    assert.equal(await call(f,9),"limit");
  }
  await db.exec("reset role");
  assert.equal((await db.query("select count(*) as n from public.route_learning_pilot_accounts")).rows[0].n,24);
});
