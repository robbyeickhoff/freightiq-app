// Additional SQL checks, kept outside the frozen baseline so counts stay comparable.
const test = require("node:test");
const assert = require("node:assert/strict");
const directory = require("./directory.cjs");

test("distant name variants survive the cap, without dropping conflicting terms or exposing hidden rows", async () => {
  const row = (id, name, lat = 38) => ({
    id,
    name,
    lat,
    lng: -108,
    address: "101 Sample Ave",
    moderation_status: "visible",
  });
  const db = directory([
    row("one", "Summit Outdoor Firepits"),
    row("two", "Summit Outdoor Fire Pits"),
    row("split", "Mesa Truck Parts"),
    row("short", "Co-op"),
    { ...row("hidden", "Summit Outdoor Fire P"), moderation_status: "hidden" },
    ...Array.from({ length: 14 }, (_, i) =>
      row("other" + i, "Summit Outdoor Fire Supply " + i, 41),
    ),
  ]);
  const find = async (q, limit = 10) =>
    (
      await db.read("search_stops", {
        p_search_text: q,
        p_center_lat: 41,
        p_center_lng: -108,
        p_radius_meters: 50000,
        p_result_limit: limit,
      })
    ).map((x) => x.id);
  assert.deepEqual(await find("Summit Outdoor Firepits", 1), ["one"]);
  assert.deepEqual(await find("Summit Outdoor Fire Pits", 1), ["two"]);
  assert.ok((await find("Summit Outdoor Fire P")).includes("one"));
  assert.ok(!(await find("Summit Outdoor Fire P")).includes("hidden"));
  assert.ok(!(await find("Summit Outdoor Fire Pump")).includes("one"));
  assert.ok((await find("Mesa Truckparts")).includes("split"));
  assert.ok((await find("Coop")).includes("short"));
});
