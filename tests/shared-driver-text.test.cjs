const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const engine = process.env.FREIGHTIQ_TEST_PGLITE;

test("shared text checks stay narrow on inserts, edits and upserts", { skip: !engine }, async () => {
  const { PGlite } = require(engine);
  const db = new PGlite();
  try {
    await db.exec(`
      create schema private;
      create role anon;
      create role authenticated;
      create table public.mfi_reports(id int primary key, notes text, approach_hint text,
        deliver_from_details text, check_in_notes text, contact_name text, votes_up int);
      create table public.operations_updates(message text);
      insert into public.mfi_reports(id, notes) values (0, 'I will kill you');
      grant select, insert, update, delete on public.mfi_reports, public.operations_updates to authenticated;
    `);
    await db.exec(fs.readFileSync("supabase/migrations/20261229190600_filter_shared_driver_text.sql", "utf8"));
    await db.exec("set role authenticated");
    const allowed = [
      "Kill the engine. Back the hell up. Tight as shit for a 53' trailer.",
      "I'll shoot you a text with the door number.",
      "I’ll shoot the driver a photo of the gate.",
      "Dead end. Bomb cyclone warning. Black ice on the ramp.",
      "Driver threatened me and said I will kill you. Police notified.",
      "Gate code required. Call receiving at 555-0100. Dock 4.",
      "Access PIN 1234", "Check in at security.\nUse\tthe rear entrance.",
      "Road closure updates https://example.org/detour", "Free parking for drivers",
    ];
    for (const value of allowed) {
      await db.query("insert into operations_updates values ($1)", [value]);
      await db.query("update mfi_reports set approach_hint=$1 where id=0", [value]);
    }
    const rejected = [
      "I WILL   kill you!", "I'll stab the driver at the gate", "I’m gonna shoot you",
      "You are a fucking faggot!", "Claim your free bitcoin now https://example.org",
      "www.example.org guaranteed crypto returns", "hidden\u0007control",
    ];
    for (const body of rejected) {
      const check = e => e.code === "22023" && !e.message.includes(body);
      await assert.rejects(db.query("insert into operations_updates values ($1)", [body]), check);
      await assert.rejects(db.query("update operations_updates set message=$1", [body]), check);
      for (const field of ["notes", "approach_hint", "check_in_notes", "deliver_from_details"]) {
        await assert.rejects(db.query(`insert into mfi_reports(id,${field}) values(1,$1)`, [body]), check);
        await assert.rejects(db.query(`update mfi_reports set ${field}=$1 where id=0`, [body]), check);
      }
    }
    await db.exec(`
      insert into mfi_reports(id,notes) values (0,'I will kill you')
        on conflict(id) do update set notes=excluded.notes, votes_up=1;
      update mfi_reports set contact_name='I will kill you' where id=0;
    `);
    assert.deepEqual((await db.query("select id,notes,votes_up from mfi_reports")).rows,
      [{ id: 0, notes: "I will kill you", votes_up: 1 }]);
    assert.deepEqual((await db.query("select message from operations_updates order by message collate \"C\"")).rows.map(r => r.message), allowed.sort());
    await db.exec("update mfi_reports set notes=null; delete from mfi_reports");
  } finally {
    await db.close();
  }
});
