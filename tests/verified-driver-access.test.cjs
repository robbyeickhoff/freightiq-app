const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const engine = process.env.FREIGHTIQ_TEST_PGLITE;

test("verified drivers get only their own pilot access without a second approval", { skip: !engine }, async () => {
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
      create function auth.uid() returns uuid language sql as $$ select '${id(3)}'::uuid $$;
      ${migration("20261207131559_route_learning_pilot.sql").split("create function public.route_learning_area_order")[0]}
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
  } finally {
    await db.close();
  }
});
