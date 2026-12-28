const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const engine = process.env.FREIGHTIQ_TEST_PGLITE;

test("existing testers retain account access while new verified drivers stay outside the pilot", { skip: !engine }, async () => {
  const { PGlite } = require(engine);
  const db = new PGlite();
  const migration = name => fs.readFileSync("supabase/migrations/" + name, "utf8");
  const id = n => "00000000-0000-4000-8000-00000000000" + n;
  const check = async (...expected) => assert.deepEqual(
    (await db.query("select user_id from public.route_learning_pilot_accounts order by user_id")).rows.map(r => r.user_id),
    expected.map(id)
  );
  try {
    await db.exec(`
      create schema auth; create schema private;
      create role anon; create role authenticated; create role service_role; create role signup_writer;
      create table auth.users(id uuid primary key, email_confirmed_at timestamptz,
        deleted_at timestamptz, is_anonymous boolean default false);
      grant usage on schema auth to signup_writer, authenticated;
      grant select, insert, update on auth.users to signup_writer;
      create function auth.uid() returns uuid language sql as $$ select current_setting('request.jwt.claim.sub')::uuid $$;
      ${migration("20261207131559_route_learning_pilot.sql").split("create function public.route_learning_area_order")[0]}
      set request.jwt.claim.sub = '${id(3)}';
      insert into auth.users(id,email_confirmed_at) values ('${id(1)}',now()),('${id(2)}',now()),('${id(3)}',null);
      insert into public.route_learning_pilot_accounts values ('${id(1)}');
      ${migration("20261220175101_verified_driver_access.sql")}
    `);
    await check(1,2);
    await db.exec("set role authenticated");
    await check();
    await assert.rejects(db.exec(`insert into public.route_learning_pilot_accounts values ('${id(3)}')`), /permission denied/);
    await db.exec(`
      reset role; set role signup_writer;
      insert into auth.users values ('${id(4)}',null,null,false), ('${id(5)}',now(),null,false),
        ('${id(6)}',now(),now(),false), ('${id(7)}',now(),null,true);
      update auth.users set email_confirmed_at=now() where id='${id(3)}';
      update auth.users set email_confirmed_at=now() where id='${id(3)}';
      reset role;
    `);
    await check(1,2,3,5);
    await db.exec("set role authenticated");
    await check(3);
    await db.exec(`
      reset role;
      update auth.users set email_confirmed_at=null where id='${id(3)}';
      update auth.users set deleted_at=now() where id='${id(5)}';
    `);
    await check(1,2);

    await db.exec(migration("20261227204410_preserve_early_tester_access.sql"));
    await db.exec(`insert into public.route_learning_preferences
      (id, entry_bounds, first_bounds, second_bounds, max_extra_seconds, explanation, enabled)
      values ('example','{1,1,2,2}','{3,3,4,4}','{5,5,6,6}',30,'Example',true)`);
    await check(1,2);
    const asDriver = async (n, ...visible) => {
      await db.exec(`reset role; set request.jwt.claim.sub = '${id(n)}'; set role authenticated`);
      await check(...visible);
      const rules = await db.query("select id from public.route_learning_preferences");
      assert.equal(rules.rows.length, visible.length);
      await db.exec("reset role");
    };
    // Both platforms, the manifest service and the solver read the same row.
    await asDriver(1,1);
    await asDriver(2,2);
    await asDriver(1,1);
    await db.exec(`
      set role signup_writer;
      insert into auth.users values ('${id(9)}',now(),null,false), ('${id(8)}',null,null,false);
      update auth.users set email_confirmed_at=now() where id in ('${id(8)}','${id(1)}');
      reset role;
    `);
    await check(1,2);
    await asDriver(9);
    await asDriver(8);
    await db.exec("set role authenticated");
    await assert.rejects(db.exec(`insert into public.route_learning_pilot_accounts values ('${id(8)}')`), /permission denied/);
    await db.exec("reset role");
    for (const [suspend, restore] of [
      ["email_confirmed_at=null","email_confirmed_at=now()"],
      ["is_anonymous=true","is_anonymous=false"],
      ["deleted_at=now()","deleted_at=null"],
    ]) {
      await db.exec(`update auth.users set ${suspend} where id='${id(1)}'`);
      await asDriver(1);
      await db.exec(`update auth.users set ${restore} where id='${id(1)}'`);
      await asDriver(1,1);
    }
    await db.exec(`insert into public.route_learning_pilot_accounts values ('${id(8)}')`);
    await asDriver(8,8);
    await db.exec(`delete from public.route_learning_pilot_accounts where user_id='${id(8)}';
      update auth.users set email_confirmed_at=now() where id='${id(8)}'`);
    await asDriver(8);
    await db.exec(`delete from auth.users where id='${id(1)}'`);
    await check(2);
  } finally {
    await db.close();
  }
});

test("verified free drivers and testers can submit private reports without review privileges", { skip: !engine }, async () => {
  const { PGlite } = require(engine);
  const db = new PGlite();
  const migration = name => fs.readFileSync("supabase/migrations/" + name, "utf8");
  const id = n => "00000000-0000-4000-8000-00000000000" + n;
  const asDriver = n => db.exec(`reset role; set request.jwt.claim.sub = '${id(n)}'; set role authenticated`);
  const submit = `insert into public.route_learning_reports
    (report_key,reason,before_cells,after_cells,submitted_rule_text)
    values ('same-key','road-flow','{1,1,3,3,5,5}','{1,1,5,5,3,3}',$1)
    on conflict do nothing returning submitted_rule_text`;
  const reports = async () => (await db.query("select submitted_rule_text, reviewed_scope from public.route_learning_reports")).rows;
  try {
    await db.exec(`
      create schema auth; create schema private;
      create role anon; create role authenticated; create role service_role;
      create table auth.users(id uuid primary key, email_confirmed_at timestamptz,
        deleted_at timestamptz, is_anonymous boolean default false);
      grant usage on schema auth to authenticated;
      create function auth.uid() returns uuid language sql as $$ select current_setting('request.jwt.claim.sub')::uuid $$;
      ${migration("20261207131559_route_learning_pilot.sql")}
      ${migration("20261220175101_verified_driver_access.sql")}
      ${migration("20261222155442_capture_submitted_rule_text.sql")}
      insert into auth.users values ('${id(1)}',now(),null,false);
      ${migration("20261227204410_preserve_early_tester_access.sql")}
      insert into auth.users values ('${id(2)}',now(),null,false), ('${id(3)}',null,null,false),
        ('${id(4)}',now(),null,true), ('${id(5)}',now(),now(),false);
    `);
    await asDriver(2);
    await assert.rejects(db.query(submit, ["Before rollout"]), /row-level security/);
    await db.exec("reset role");
    await db.exec(migration("20261228124022_verified_driver_routing_submissions.sql"));
    for (const n of [2, 1]) {
      await asDriver(n);
      assert.deepEqual(await reports(), []);
      const wording = "Driver " + n + " — favor right turns.";
      assert.deepEqual((await db.query(submit, [wording])).rows, [{ submitted_rule_text: wording }]);
      assert.equal((await db.query(submit, ["Retry"])).rows.length, 0);
      assert.deepEqual(await reports(), [{ submitted_rule_text: wording, reviewed_scope: null }]);
      assert.equal((await db.query("select * from public.route_learning_pilot_accounts")).rows.length, n === 1 ? 1 : 0);
      for (const sql of [
        "update public.route_learning_reports set reviewed_scope='approved'",
        "delete from public.route_learning_reports",
        "update public.route_learning_preferences set enabled=true",
        "select public.review_route_learning_report(auth.uid(),'same-key','test',null,null,null,0,'test')",
      ]) await assert.rejects(db.exec(sql), /permission denied/);
    }
    for (const n of [3, 4, 5]) {
      await asDriver(n);
      assert.deepEqual(await reports(), []);
      await assert.rejects(db.query(submit, ["Blocked"]), /row-level security/);
    }
    await db.exec("reset role; set role anon");
    await assert.rejects(reports(), /permission denied/);
    await assert.rejects(db.query(submit, ["Blocked"]), /permission denied/);
    await db.exec("reset role");
    assert.equal((await reports()).length, 2);
    assert.equal((await db.query("select * from public.route_learning_preferences")).rows.length, 0);
  } finally {
    await db.close();
  }
});
