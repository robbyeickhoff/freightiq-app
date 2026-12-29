const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs");
// Run against an isolated PostgreSQL engine; never a live FreightIQ database.
const engine = process.env.FREIGHTIQ_TEST_PGLITE;
test(
  "offline mutation migration: receipts, conflict guards, permissions and transaction rollback",
  { skip: !engine },
  async () => {
    const { PGlite } = require(engine);
    const db = new PGlite();
    try {
      await db.exec(`
 create schema auth; create schema private;
 create role anon; create role authenticated; create role service_role;
 create table auth.users(id uuid primary key);
 insert into auth.users values('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
 create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('request.user',true),'')::uuid $$;
 select set_config('request.user','00000000-0000-4000-8000-000000000001',false);
 create table public.mfi_stops(id text primary key,name text,address text,lat double precision,lng double precision,
 user_id uuid default auth.uid(),moderation_status text default 'visible',removed_at timestamptz,
 entrance_lat double precision,entrance_lng double precision);
 create table public.mfi_reports(id uuid default gen_random_uuid() primary key,stop_id text,user_id uuid default auth.uid(),updated_at timestamptz default now(),notes text);
 create function private.read_owned_freightiq_report(s text) returns jsonb language sql stable as $$
 select jsonb_build_object('id',r.id,'stop_id',r.stop_id,'user_id',r.user_id,'notes',r.notes) from public.mfi_reports r where r.stop_id=s and r.user_id=auth.uid() order by updated_at desc limit 1 $$;
 create function private.is_trusted_stop_editor() returns boolean language sql stable as $$ select false $$;
 create function private.can_move_freightiq_stop(s text) returns boolean language sql stable as $$ select exists(select 1 from public.mfi_stops where id=s and user_id=auth.uid()) $$;
 create function public.create_freightiq_stop_v1(s text,n text,a text,la double precision,lo double precision,c text,st text,co text) returns text language plpgsql as $$begin insert into public.mfi_stops(id,name,address,lat,lng) values(s,n,a,la,lo);return s;end$$;
 create function public.edit_freightiq_stop_v1(s text,n text,a text) returns boolean language plpgsql as $$begin update public.mfi_stops set name=coalesce(n,name),address=coalesce(a,address) where id=s and user_id=auth.uid();return found;end$$;
 create function public.set_founding_driver_delivery_zone(s text,la double precision,lo double precision) returns boolean language sql as $$ select false $$;
 create function public.set_referral_delivery_zone(s text,la double precision,lo double precision) returns boolean language sql as $$ select false $$;
 create function public.set_owned_freightiq_delivery_zone_v1(s text,la double precision,lo double precision) returns boolean language plpgsql as $$begin update public.mfi_stops set entrance_lat=la,entrance_lng=lo where id=s and user_id=auth.uid();return found;end$$;
 create function public.move_freightiq_stop_v1(s text,e jsonb,p jsonb) returns boolean language plpgsql as $$begin update public.mfi_stops set address=p->>'address',lat=(p->>'lat')::float,lng=(p->>'lng')::float where id=s and user_id=auth.uid();return found;end$$;
 create function public.save_freightiq_report_v1(s text,r uuid,t text,d text,a text,b boolean,f text,c text,n text,tr text,dt text,cn text,cp jsonb,ci text,pe jsonb) returns uuid language plpgsql as $$begin
 if r is null then insert into public.mfi_reports(stop_id,notes) values(s,n) returning id into r;else update public.mfi_reports set notes=n,updated_at=now() where id=r;end if;return r;end$$;
 `);
      await db.exec(
        fs.readFileSync("supabase/migrations/20261130174800_add_offline_stop_changes.sql", "utf8"),
      );
      await db.exec(fs.readFileSync('supabase/migrations/20261130175050_limit_offline_stop_sync_responses.sql','utf8'));
      await db.exec(
        fs.readFileSync("supabase/migrations/20261210131953_bound_offline_stop_sync_lock_wait.sql", "utf8"),
      );
      await db.exec(
        fs.readFileSync("supabase/migrations/20261210132548_avoid_waiting_on_offline_stop_sync_locks.sql", "utf8"),
      );
      await db.exec(
        fs.readFileSync("supabase/migrations/20261211031000_use_http_conflict_for_offline_stop_sync.sql", "utf8"),
      );
      await db.exec(`
        alter table public.mfi_reports add column approach_hint text,
          add column check_in_notes text, add column deliver_from_details text;
        create table public.operations_updates(message text);
      `);
      await db.exec(fs.readFileSync("supabase/migrations/20261229190600_filter_shared_driver_text.sql", "utf8"));
      const { rows: [syncFunction] } = await db.query(
        "select proconfig from pg_proc where oid = 'public.apply_offline_stop_change_v1(uuid,uuid,text,text,jsonb,jsonb,uuid)'::regprocedure",
      );
      assert.ok(syncFunction.proconfig.includes("lock_timeout=500ms"));
    let id = 1;
      const ids = () => `10000000-0000-4000-8000-${String(id++).padStart(12, "0")}`;
      const apply = async (change, kind, payload, expected = {}, after = null) =>
        (
          await db.query(
            "select public.apply_offline_stop_change_v1($1,'00000000-0000-4000-8000-000000000001',$2,$3,$4::jsonb,$5::jsonb,$6) as result",
            [change, "stop", kind, JSON.stringify(payload), JSON.stringify(expected), after],
          )
        ).rows[0].result;
      const creation = ids(),
        payload = { name: "Clark’s", address: "700 W Colorado", lat: 37, lng: -107 };
      const first = await apply(creation, "create", payload);
      assert.equal(first.saved, true);
      assert.deepEqual(await apply(creation, "create", payload), first);
      assert.equal(
        (await db.query("select count(*)::int as n from public.mfi_stops")).rows[0].n,
        1,
      );
      const edit = ids();
      await apply(edit, "details", { name: "Clark’s Market" }, { name: "Clark’s" }, creation);
      await assert.rejects(
        apply(ids(), "details", { name: "Wrong" }, { name: "Clark’s" }),
        (e) => e.code === "PT409",
      );
      assert.equal(
        (await db.query("select name from public.mfi_stops")).rows[0].name,
        "Clark’s Market",
      );
      // Replaying a rejected change must not create a report or leave a success receipt.
      const rejected = ids();
      for (let attempt = 0; attempt < 2; attempt++) {
        await assert.rejects(apply(rejected, "report", { notes: "I'll shoot you" }, { report: null }, edit),
          e => e.code === "22023" && e.message.includes("Remove direct threats"));
      }
      assert.equal((await db.query("select * from public.mfi_reports")).rows.length, 0);
      const report = ids(),
        posted = await apply(report, "report", { notes: "First" }, { report: null }, edit);
      await apply(report, "report", { notes: "First" }, { report: null }, edit);
      assert.equal(
        (await db.query("select count(*)::int as n from public.mfi_reports")).rows[0].n,
        1,
      );
      // Editing started against a phone snapshot. Only its exact receipt
      // reconciles the temporary ID once the earlier save has completed.
      const local = { report: { ...posted.state.report, id: report, updated_at: "2026-12-16T15:30:00Z" } };
      await assert.rejects(apply(ids(), "report", { notes: "Second" }, local), e => e.code === "PT409");
      await assert.rejects(apply(ids(), "report", { notes: "Second" }, local, ids()), e => e.code === "PT409");
      await apply(ids(), "report", { notes: "Second" }, local, report);
      // An intervening update must still win over a stale receipt.
      await assert.rejects(apply(ids(), "report", { notes: "Stale" }, local, report), e => e.code === "PT409");
      assert.equal(
        (await db.query("select notes from public.mfi_reports")).rows[0].notes,
        "Second",
      );
      assert.ok(posted.state.report.id);
    assert.deepEqual(Object.keys(posted.state),["report"]);
    // An unrelated preceding report must not authorize overwriting a newer DZ.
    await db.exec('update public.mfi_stops set entrance_lat=38,entrance_lng=-108');
    await assert.rejects(apply(ids(),'zone',{lat:37.1,lng:-107.1},{entrance_lat:null,entrance_lng:null},report),e=>e.code==='PT409');
    await db.exec('update public.mfi_stops set entrance_lat=null,entrance_lng=null');

      await apply(
        ids(),
        "zone",
        { lat: 37.1, lng: -107.1 },
        { entrance_lat: null, entrance_lng: null },
      );
      await db.exec(
        "select set_config('request.user','00000000-0000-4000-8000-000000000002',false)",
      );
      await assert.rejects(
        apply(ids(), "details", { name: "Not mine" }, { name: "Clark’s Market" }),
        (e) => e.code === "42501",
      );
      assert.equal(
        (await db.query("select name from public.mfi_stops")).rows[0].name,
        "Clark’s Market",
      );
      await assert.rejects(db.query(
        "select public.apply_offline_stop_change_v1($1,'00000000-0000-4000-8000-000000000002','stop','details','{\"name\":\"Not mine\"}','{\"name\":\"Wrong expected name\"}')",
        [ids()]),e=>e.code==='42501' && !e.detail);
      await db.exec("select set_config('request.user','',false)");
      await assert.rejects(
        apply(ids(), "details", { name: "No auth" }, { name: "Clark’s Market" }),
        (e) => e.code === "42501",
      );
      await db.exec("set role authenticated");
      await assert.rejects(db.query("select * from private.offline_stop_change_receipts"));
    } finally {
      await db.close();
    }
  },
);
