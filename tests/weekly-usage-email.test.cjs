const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { createHandler, formatReport } = require("../supabase/functions/weekly-usage-email/handler.ts");

test("only authorized, explicit sends use the fixed mailbox and weekly key", async () => {
  const calls = [];
  const handle = createHandler("token","test", async (_, options) => {
    calls.push(options);
    return new Response(null, {status: calls.length === 1 ? 200 : 429});
  });
  const send = (preview, token = "token", rows = null) => handle(new Request("https://example.test", {
    method:"POST",headers:{"x-review-notification-secret":token},
    body:JSON.stringify({friday:"2027-01-01",rows,preview,to:"untrusted@example.test"})
  }));
  assert.equal((await send(false,"wrong")).status,401);
  assert.equal((await send(undefined)).status,400);
  assert.equal((await send(false,"token",[])).status,400);
  assert.match((await (await send(true)).json()).message.text,/pending/);
  assert.equal(calls.length,0);
  assert.equal((await send(false)).status,200);
  assert.equal((await send(false)).status,502);
  assert.deepEqual(JSON.parse(calls[0].body).to,["hello@freightiqapp.com"]);
  assert.equal(calls[0].headers["Idempotency-Key"],"freightiq-weekly-usage/2027-01-01");
  assert.deepEqual(calls[0].headers,calls[1].headers);
});

test("Mountain Fridays, missing data, frozen retries, and aggregate-only reporting", {
  skip: !process.env.FREIGHTIQ_TEST_PGLITE
}, async t => {
  const { PGlite } = require(process.env.FREIGHTIQ_TEST_PGLITE);
  const db = new PGlite();
  t.after(() => db.close());
  const file = fs.readdirSync("supabase/migrations").find(f => f.endsWith("_weekly_usage_email.sql"));
  await db.exec(`
    create schema private; create role anon; create role authenticated; create role service_role;
    create schema net; create schema vault; create schema cron;
    create table net._http_response(id bigint,status_code int);
    create table vault.decrypted_secrets(name text,decrypted_secret text);
    insert into vault.decrypted_secrets values('founding_driver_review_notification_secret','fake');
    create table net.sent(id bigserial,payload jsonb);
    create function net.http_post(url text,headers jsonb,body jsonb,timeout_milliseconds integer)
      returns bigint language sql as $$insert into net.sent(payload) values($3) returning id$$;
    create function cron.schedule(text,text,text) returns bigint language sql as $$select 1::bigint$$;
    create function public.test_now() returns timestamptz language sql stable as
      $$select current_setting('test.clock')::timestamptz$$;
    set test.clock='2027-01-02 00:00Z';
  `);
  await db.exec(fs.readFileSync("supabase/migrations/"+file,"utf8").replaceAll("now()", "public.test_now()"));
  const value = async expr => (await db.query("select "+expr+" as result")).rows[0].result;
  const run = () => value("private.email_weekly_mobile_usage(false)");
  assert.equal(await run(),null);
  assert.equal(await value("private.email_weekly_mobile_usage(true)"),1);
  assert.equal(await value("private.weekly_usage_payload() -> 'rows'"),null);
  await db.exec("set test.clock='2027-01-02 01:00Z'");
  assert.equal(await run(),2);
  await db.exec(`
    create table private.mobile_feature_usage(user_id int,is_dev boolean,feature text,first_month date,week_ending date);
    insert into private.mobile_feature_usage select 1,false,'manifest','2027-01-01','2027-01-01' from generate_series(1,4);
    insert into private.mobile_feature_usage values (2,true,'sequence','2027-01-01','2027-01-01');
    insert into net._http_response values(2,502);
  `);
  assert.equal(await run(),3);
  assert.equal(await value("(select payload from net.sent where id=2)=(select payload from net.sent where id=3)"),true);
  const data = await value("private.weekly_usage_payload()");
  assert.match(formatReport(data.friday,data.rows),/1 active driver · 4 manifest imports · 0 Smart Sequence routes/);
  assert.equal(data.rows.find(r=>r.period==="month_to_date").over_either,1);
  await db.exec("insert into net._http_response values(3,200)");
  assert.equal(await run(),3);
  await db.exec("set test.clock='2027-06-05 00:00Z'");
  assert.equal(await run(),4);
  assert.equal(await value("private.weekly_usage_payload() ->> 'friday'"),"2027-06-04");
  await db.exec("set test.clock='2027-06-05 01:00Z'");
  assert.equal(await run(),null);
});
