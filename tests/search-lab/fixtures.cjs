// Answer key: stable fixture IDs, independent of the engine under test.
// Coordinates are artificial. Never use a live directory or geocoder here.
const compounds = [
  ["Colorado Custom", "Fire", "pits"],
  ["Summit", "Stone", "works"],
  ["Mesa", "Wood", "craft"],
  ["Highland", "Green", "house"],
  ["Delta", "Rail", "road"],
  ["Aspen", "Land", "scape"],
  ["Canyon", "Water", "proofing"],
  ["Valley", "Motor", "sports"],
  ["Westside", "Tool", "box"],
  ["Ridgeline", "Work", "shop"],
  ["Timber", "Hard", "ware"],
  ["Alpine", "Snow", "mobile"],
];
const rows = [],
  searches = [];
function add(id, name, address) {
  rows.push({
    id,
    name,
    address,
    lat: 38 + rows.length / 1000,
    lng: -108,
    moderation_status: "visible",
  });
}
function sample(id, group, q, partial = false) {
  for (const [zone, lat] of [
    ["near", 38],
    ["far", 41],
  ]) {
    searches.push({
      id,
      group,
      q,
      partial,
      zone,
      lat,
      key: group + "-" + zone + "-" + searches.length,
    });
  }
}
compounds.forEach(([brand, a, b], i) => {
  const id = "brand" + i,
    split = i % 2 === 1;
  const original = brand + " " + a + (split ? " " : "") + b;
  const alternate = brand + " " + a + (split ? "" : " ") + b;
  add(id, original, i === 0 ? "765 Vance Dr, Telluride, CO 81435" : 700 + i + " Sample Ave");
  add("neighbor" + i, brand + " " + a + " Supply", 900 + i + " Ridge Rd");
  sample(id, "exact", original);
  sample(id, split ? "join" : "split", alternate);
  sample(id, "hyphen", brand + " " + a + "-" + b);
  sample(id, "typo", original.slice(0, -2) + original.at(-1) + original.at(-2));
  sample(id, "repeat", original.slice(0, -1) + original.slice(-2));
  sample(id, "omission", original.slice(0, -3) + original.slice(-2));
  for (const [kind, term] of [
    ["original", original],
    ["alternate", alternate],
  ]) {
    // Include only the distinguishing part in the retention metric.
    const prefix = brand + " " + a;
    for (let j = prefix.length; j < term.length; j++)
      sample(id, kind + "-prefix", term.slice(0, j), true);
  }
});
add("fhe", "FHE USA", "1597 Cipolla Rd, Fruita, CO 81521");
add("unrelated", "Mesa Parts", "1597 Cherry Rd, Fruita, CO 81521");
add("bishop", "Bishop Lifting Products", "722 Scarlet St, Grand Junction, CO 81505");
add("crum", "Crum Electric", "726 Scarlet St, Grand Junction, CO 81505");
for (const q of [
  "1597 Cipolla Rd",
  "1597 Cipola Rd",
  "1597 Cipolla Way",
  "1597 Cipola Way",
  "1597 Cipolla Road",
])
  sample("fhe", "FHE", q);
for (const suffix of ["Dr", "Drive", "St", "Street"]) {
  sample("bishop", "Scarlet", "722 Scarlet " + suffix);
  sample("crum", "Scarlet", "726 Scarlet " + suffix);
}
const prefixes = new Set();
for (const end of ["Cipola Rd", "Cipolla Way", "Cipola Way"]) {
  const q = "1597 " + end;
  for (let n = 4; n < q.length; n++) prefixes.add(q.slice(0, n));
}
for (const q of prefixes) sample("fhe", "FHE-prefix", q, true);
add("hidden", "Colorado Custom Firepits", "765 Vance Dr");
rows.at(-1).moderation_status = "hidden";

const streetWords =
  "Ridge Hill Park Creek Lake Valley Canyon Meadow View Point Heights Springs Example Orchid Marigold Juniper".split(
    " ",
  );
const suffixes = ["Rd", "Dr", "St", "Ln", "Ave", "Way"];
const pairs = [];
for (const word of streetWords)
  for (const suffix of suffixes) {
    const base = "120 Sample " + word;
    pairs.push([base + " " + suffix, base]);
  }
const conflicts = [
  ["121 Main St", "120 Main St"],
  ["120 E Main St", "120 W Main St"],
  ["120 N Main St", "120 S Main St"],
  ["120 Pine St Unit 2", "120 Pine St Unit 3"],
  ["120 1/2 Pine Rd", "120 Pine Rd"],
  ["120 A Rd", "120 B Rd"],
  ["120 US Route 550", "120 State Route 550"],
  ["120 Highway 550", "120 Highway 551"],
  ["120A Main St", "120B Main St"],
  ["120 24 1/2 Rd", "120 24 3/4 Rd"],
];
// Ten distinct house numbers per conflict type. Do not count the reverse
// comparisons or the geocoder replay as additional distinct conflicts.
const negatives = Array.from({ length: 10 }, (_, i) =>
  conflicts.map((pair) =>
    pair.map((text) =>
      text.replace(/^12([01])/, (_, digit) => String(3100 + i * 10 + Number(digit))),
    ),
  ),
).flat();
const rural = [];
for (const [i, word] of [...streetWords, "Mill", "Grove", "Forest", "Bluebell"].entries()) {
  for (const kind of ["residential", "new-build"]) {
    const id = kind + "-" + i;
    const num = (kind === "residential" ? 4100 : 5100) + i;
    const base = num + " Juniper " + word;
    const street = base + " Rd";
    add(
      id,
      kind === "residential" ? "Residential Remodel" : "Residential New Build",
      street + ", Sample Town, CO 81435",
    );
    sample(id, "rural-exact", street);
    sample(id, "rural-expanded", base + " Road");
    sample(id, "rural-short", base);
    rural.push([id, street, base]);
  }
}
module.exports = { rows, searches, pairs, conflicts: negatives, rural };
