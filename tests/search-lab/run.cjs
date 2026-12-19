// Run from repo root with local Docker running. No network services or credentials.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");
const { execFileSync } = require("node:child_process");
const fixtures = require("./fixtures.cjs");
const db = require("./directory.cjs")(fixtures.rows);
const results = [];
const start = performance.now();
const rankingTimes = [];
const percentile95 = (values) =>
  values.slice().sort((a, b) => a - b)[Math.ceil(values.length * 0.95) - 1];
function check(group, id, expected, actual, extra = {}) {
  results.push({ group, id, expected, actual, pass: expected === actual, ...extra });
}
const cache = new Map();
let invoke,
  read = db.read,
  provider,
  stored;
function load(file) {
  const key = path.resolve(file.endsWith(".ts") ? file : file + ".ts");
  if (cache.has(key)) return cache.get(key);
  const exports = {};
  const req = (name) => {
    if (name === "./freightiq-stop-reads")
      return { readGuardedFreightIq: (...args) => read(...args) };
    if (name === "./supabase")
      return { supabase: { functions: { invoke: (...args) => invoke(...args) } } };
    if (name === "@react-native-async-storage/async-storage")
      return {
        __esModule: true,
        default: {
          multiSet: async (rows) => {
            stored = rows;
          },
        },
      };
    if (name === "./manifest-storage") return {};
    assert.ok(name.startsWith("."), "Unexpected dependency " + name);
    return load(path.resolve(path.dirname(key), name));
  };
  const js = ts.transpileModule(fs.readFileSync(key, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(
    js,
    {
      exports,
      require: req,
      URL,
      Response,
      AbortController,
      Date,
      Set,
      Map,
      Error,
      __DEV__: true,
      URLSearchParams,
      setTimeout,
      clearTimeout,
      fetch: (...args) => provider(...args),
      process: { env: { EXPO_PUBLIC_MAPBOX_TOKEN: "offline" } },
    },
    { filename: key },
  );
  cache.set(key, exports);
  return exports;
}
const { searchSavedStops } = load("utils/saved-stop-search");
const { rankLocationSearchResults: rank } = load("utils/location-search-ranking");
const { sameGeocodedStreet } = load("utils/address-identity");
const { geocodeManifestAddress } = load("supabase/functions/extract-mobile-manifest/geocoding");
const m = load("utils/manifest-intake");
const { resolveManifestStop } = load("utils/manifest-service");
const signal = new AbortController().signal;
const stats = {};
async function directory() {
  const calls = new Map();
  read = async (op, args, s) => {
    const entry = calls.get(s);
    entry.count++;
    const rows = await db.read(op, args);
    assert.ok(rows.length <= args.p_result_limit && !rows.some((r) => r.id === "hidden"));
    if (entry.count === 1) entry.first = rows.some((r) => r.id === entry.id);
    return rows;
  };
  const cases = await Promise.all(
    fixtures.searches.map(async (t) => {
      const s = new AbortController().signal,
        info = { count: 0, id: t.id };
      calls.set(s, info);
      const found = await searchSavedStops(
        {
          p_search_text: t.q,
          p_center_lat: t.lat,
          p_center_lng: -108,
          p_radius_meters: 50000,
          p_result_limit: 10,
        },
        s,
      );
      const items = found.map((r) => ({
        ...r,
        source: "freightiq",
        distanceMeters: r.distance_meters,
      }));
      const tick = performance.now();
      const pos = rank(items, t.q).findIndex((r) => r.id === t.id) + 1;
      rankingTimes.push(performance.now() - tick);
      const withPlaces =
        rank([...items, { source: "place", name: t.q, distanceMeters: 100 }], t.q).findIndex(
          (r) => r.id === t.id,
        ) + 1;
      const detail = {
        stage: !pos ? "retrieval" : !t.partial && pos > 3 ? "ranking" : "visible",
        calls: info.count,
        first: info.first,
        position: pos,
        withPlace: withPlaces,
        zone: t.zone,
        partial: t.partial,
      };
      check(
        "search/" + t.group,
        t.key,
        t.id,
        pos && (t.partial || pos <= 3) ? t.id : pos ? "below-top-3" : "missing",
        detail,
      );
      return detail;
    }),
  );
  for (const area of ["near", "far", "combined"]) {
    const group = cases.filter((r) => !r.partial && (area === "combined" || r.zone === area));
    stats[area] = {
      completed: group.length,
      returned: group.filter((r) => r.position).length,
      top3: group.filter((r) => r.position && r.position <= 3).length,
      mixedTop3: group.filter((r) => r.withPlace && r.withPlace <= 3).length,
    };
  }
  stats.rankingP95ms = Number(percentile95(rankingTimes).toFixed(3));
  stats.directoryCalls = cases.reduce((n, r) => n + r.calls, 0);
  stats.sqlBatches = db.batches();
  read = async () => [];
}
async function run() {
  await directory();
  await manifest();
  await otherPaths();
  await require("./comparison.cjs")({ load, connect: fn => { invoke = fn; }, makeStop, signal, check });
  assert.ok(new Set(fixtures.searches.map((t) => t.id)).size >= 50);
  assert.ok(fixtures.searches.length >= 500 && fixtures.rural.length >= 10);
  assert.ok(new Set(fixtures.conflicts.map((pair) => JSON.stringify(pair))).size >= 100);
  assert.equal(new Set(results.map((r) => r.group + ":" + r.id)).size, results.length);
  const counts = {};
  for (const r of results) {
    const item = (counts[r.group] ??= { pass: 0, total: 0 });
    item.total++;
    if (r.pass) item.pass++;
  }
  const revision = execFileSync("git", ["rev-parse", "--short", "HEAD"], {
    encoding: "utf8",
  }).trim();
  const report = {
    revision,
    elapsedMs: Math.round(performance.now() - start),
    stats,
    counts,
    results,
  };
  console.table(counts);
  console.log(stats);
  if (process.argv[2]) {
    assert.ok(process.argv[2].endsWith(".json"));
    fs.writeFileSync(process.argv[2], JSON.stringify(report, null, 2) + "\n", { flag: "wx" });
  }
  if (process.argv[3]) {
    const previous = JSON.parse(fs.readFileSync(process.argv[3], "utf8"));
    const key = (r) => r.group + ":" + r.id;
    const old = new Map(previous.results.map((r) => [key(r), r]));
    const changes = [];
    for (const row of results) {
      const last = old.get(key(row));
      if (!last || last.expected !== row.expected)
        changes.push([key(row), "new or changed expectation"]);
      else if (
        last.actual !== row.actual ||
        last.position !== row.position ||
        last.stage !== row.stage ||
        last.first !== row.first ||
        last.serverAuto !== row.serverAuto ||
        last.choices !== row.choices ||
        last.withPlace !== row.withPlace ||
        last.calls !== row.calls
      )
        changes.push([key(row), last.actual, row.actual, last.calls, row.calls]);
      old.delete(key(row));
    }
    console.log("Changed outcomes or calls:", changes.length, "Removed checks:", old.size);
    if (changes.length) console.table(changes);
    if (old.size) process.exitCode = 1;
  }
  const failures = results.filter((r) => !r.pass);
  console.log(results.length, "checks,", failures.length, "unmet expectations");
  if (failures.length || stats.combined.mixedTop3 < 0.98 * stats.combined.returned)
    process.exitCode = 1;
}
run().catch((err) => {
  console.error(err);
  process.exitCode = 2;
});

function makeStop(id, name, street, city = "Sample Town", postalCode = "81435") {
  const shipment = {
    sourceRecordIndex: 1,
    consigneeName: name,
    streetAddress: street,
    city,
    state: "CO",
    postalCode,
    proNumber: id,
    consigneeReviewState: "confident",
    addressReviewState: "confident",
  };
  const page = m.validateManifestPage(
    { sourcePhotoId: id, status: "complete", shipments: [shipment] },
    id,
  );
  return m.groupManifestPages([page])[0];
}
async function replay(
  id,
  street,
  name,
  city,
  postalCode,
  expected,
  accuracy = "rooftop",
  confidence = "exact",
  discoveryStreet,
  alternateDirection,
) {
  const stop = makeStop(id, "Residential", street, city, postalCode);
  if (id === "name-review") stop.shipments[0].consigneeReviewState = "needs_review";
  const zip = postalCode.slice(0, 5);
  const feature = {
    properties: {
      mapbox_id: "sample",
      feature_type: "address",
      name,
      full_address: name + ", " + city + ", Colorado " + zip + ", United States",
      coordinates: { latitude: 38, longitude: -108, accuracy },
      context: {
        address: { name },
        place: { name: city },
        postcode: { name: zip },
        region: { region_code: "CO" },
        country: { country_code: "US" },
      },
      match_code: {
        address_number: "matched",
        street: "matched",
        place: "matched",
        postcode: "matched",
        region: "matched",
        country: "matched",
        confidence,
      },
    },
  };
  let calls = 0,
    server;
  invoke = async (_, { body }) => {
    if (body.action === "saved_stops") return { data: { candidates: [] } };
    assert.equal(body.action, "geocode");
    server = await geocodeManifestAddress(body.address, {
      token: "fixture-only",
      signal,
      reserve: async () => true,
      fetch: async (url) => {
        calls++;
        const q = url.searchParams.get("q");
        const recovered = !discoveryStreet || q === [discoveryStreet, city, "CO", postalCode].join(", ");
        const features = recovered ? [feature] : [];
        if (recovered && alternateDirection) {
          const other = structuredClone(feature);
          const p = other.properties;
          p.mapbox_id = "other";
          p.name = p.context.address.name = alternateDirection;
          p.full_address = p.full_address.replace(name, alternateDirection);
          p.coordinates.latitude += 0.01;
          features.unshift(other);
        }
        return Response.json({ features });
      },
    });
    return { data: server };
  };
  const result = await resolveManifestStop(stop, signal);
  assert.ok(server && calls);
  const choices = m.manifestChoicesForStop(result);
  if (alternateDirection) {
    check("import/direction-order", id, "sample,other",
      choices.map(c => c.id.replace(/^geocode:/, "")).join(","));
  }
  const actual = result.resolution ? "auto" : choices.length ? "review" : "missing";
  check("import/" + expected, id, expected, actual, {
    calls,
    returned: server.candidates.length,
    serverAuto: !!server.autoCandidateId,
    choices: choices.length,
    stage: !server.candidates.length
      ? "server-filter"
      : !choices.length && !result.resolution
        ? "phone-filter"
        : actual,
  });
}
function grouping() {
  const cases = [
    ["care", "Via Ferrata Solutions C/O Clin", "Via Ferrata Solutions", "17 Ponderosa Trl", 1],
    ["inland", "Inland Truck Parts Company - G", "Inland Truck Parts % Drivetrai", "2192 H Rd", 1],
    ["tenant", "River Appliance", "Mountain Glass", "215 Main St", 2],
    ["suites", "Sample Hardware", "Sample Hardware", "215 Main St", 2],
  ];
  for (const [id, a, b, street, want] of cases)
    for (const flags of ["00", "01", "10", "11"]) {
      const stops = [a, b].map((name, i) => {
        const label = street + (id === "suites" ? " Unit " + (i + 1) : "");
        const s = makeStop("1234" + i, name, label);
        return {
          ...s,
          reviewed: flags[i] === "1",
          resolution: {
            id: "point" + i,
            freightIqStop: false,
            name: label,
            street: label,
            address: label + ", Sample Town, CO 81435",
            lat: 38,
            lng: -108,
            city: "Sample Town",
            state_code: "CO",
            postal_code: "81435",
          },
        };
      });
      const merged = m.coalesceManifestStops(stops);
      const key = id + "-" + flags;
      check(want === 1 ? "merge/expected" : "merge/protected", key, want, merged.length);
      const again = m.coalesceManifestStops(JSON.parse(JSON.stringify(merged)));
      check(
        "merge/shipments",
        key,
        "12340,12341",
        again
          .flatMap((s) => s.shipments.map((x) => x.proNumber))
          .sort()
          .join(","),
      );
      if (merged.length === 1) {
        const split = m
          .splitManifestStop(merged[0])
          .map((s) => ({ ...s, resolution: merged[0].resolution }));
        check("merge/split", key, 2, m.coalesceManifestStops(split).length);
      }
    }
}
function identity() {
  const saved = {
    id: "fhe",
    name: "FHE USA",
    address: "1597 Cipolla Rd, Fruita, CO 81521",
    lat: 38,
    lng: -108,
    freightIqStop: true,
  };
  for (const [id, name, street, expected] of [
    ["exact", "FHE USA", "1597 Cipolla Rd", "auto"],
    ["suffix", "FHE USA LLC", "1597 Cipolla Way", "review"],
    ["typo", "FHE USA", "1597 Cipola Way", "review"],
    ["address-only", null, "1597 Cipolla Rd", "review"],
    ["house", "FHE USA", "1598 Cipolla Rd", "reject"],
  ]) {
    const stop = { ...makeStop(id, name, street, "Fruita", "81521"), candidates: [saved] };
    const result = m.selectManifestMatch(stop, [saved]);
    check(
      "identity",
      id,
      expected,
      result ? "auto" : m.manifestChoicesForStop(stop).length ? "review" : "reject",
    );
    if (expected === "review") {
      const accepted = {
        ...stop,
        resolution: saved,
        confirmedSavedStop: { id: saved.id, name: saved.name, address: saved.address },
      };
      check(
        "recheck",
        id,
        saved.id,
        m.refreshManifestSavedMatches([JSON.parse(JSON.stringify(accepted))])[0].resolution?.id ??
          "lost",
      );
    }
  }
}
async function manifest() {
  for (const [family, rows, expected] of [
    ["suffix", fixtures.pairs, true],
    ["conflict", fixtures.conflicts, false],
  ]) {
    rows.forEach(([a, b], i) => {
      check(family + "/forward", String(i), expected, sameGeocodedStreet(a, b));
      check(family + "/reverse", String(i), expected, sameGeocodedStreet(b, a));
    });
  }
  for (const long of [false, true]) {
    const tail = long ? "-plus4" : "-zip";
    await replay(
      "elk" + tail,
      "164 Elk Ridge Rd",
      "164 Elk Ridge",
      "Telluride",
      long ? "81435-0001" : "81435",
      "auto",
    );
    await replay(
      "highway" + tail,
      "31599 Highway 550",
      "31599 US Route 550",
      "Ridgway",
      long ? "81432-0001" : "81432",
      "auto",
      "parcel",
      "high",
    );
    await replay(
      "elk-control" + tail,
      "164 Elk Ridge",
      "164 Elk Ridge",
      "Telluride",
      long ? "81435-0001" : "81435",
      "auto",
    );
    await replay(
      "highway-control" + tail,
      "31599 US Route 550",
      "31599 US Route 550",
      "Ridgway",
      long ? "81432-0001" : "81432",
      "auto",
      "parcel",
      "high",
    );
  }
  for (const [i, [street, returned]] of fixtures.pairs.entries())
    await replay("suffix-" + i, street, returned, "Sample Town", "81435", "auto");
  for (const [i, [street, returned]] of fixtures.conflicts.entries())
    await replay("conflict-" + i, street, returned, "Sample Town", "81435", "missing");
  for (const [id, street] of fixtures.rural)
    await replay(id, street, street, "Sample Town", "81435", "auto");
  await replay(
    "name-review",
    "17 Ponderosa Trl",
    "17 Ponderosa Trl",
    "Sample Town",
    "81435",
    "auto",
  );
  for (const [id, street, returned] of [
    ["post", "556 Badger Trl S", "556 Badger Trail South"],
    ["pre", "556 S Badger Trl", "556 South Badger Trail"],
  ]) {
    await replay("direction-" + id, street, returned, "Ridgway", "81432", "auto",
      "rooftop", "exact", "556 badger trl");
  }
  for (const [id, input, matched, other] of [
    ["trailing", "556 BADGER TRL S", "556 S Badger Trl", "556 N Badger Trl"],
    ["leading", "556 South Badger Trail", "556 Badger Trl S", "556 Badger Trl N"],
  ]) {
    await replay("moved-" + id, input, matched, "Ridgway", "81432", "review",
      "rooftop", "exact", "556 badger trl", other);
  }
  grouping();
  identity();
}

async function otherPaths() {
  const { searchNearbyAddressSuggestions: suggest } = load("utils/address-search");
  // Separate the ranking experiment from SQL recall. Five closer competitors.
  for (const t of fixtures.searches.filter(
    (t) => t.zone === "far" && !t.partial && t.id.startsWith("brand"),
  )) {
    const target = fixtures.rows.find((r) => r.id === t.id);
    const decoys = Array.from({ length: 5 }, (_, i) => ({
      source: "freightiq",
      name: target.name.split(" ")[0] + " Supply " + i,
      distanceMeters: 1000 + i,
    }));
    const ranked = rank(
      [...decoys, { ...target, source: "freightiq", distanceMeters: 300000 }],
      t.q,
    );
    const position = ranked.findIndex((r) => r.id === t.id) + 1;
    check("crowded/" + t.group, t.key, true, position > 0 && position <= 3, { position });
  }
  const { saveHomeBaseYard } = load("utils/home-base-yard");
  for (const [id, street, base] of fixtures.rural) {
    const q = street + ", Sample Town, CO 81435";
    const label = base + " Road, Sample Town, CO 81435";
    let calls = 0;
    const list = await suggest(
      q,
      async () => {
        calls++;
        return [{ mapbox_id: id, full_address: label }];
      },
      async () => null,
      signal,
    );
    check("map/exact", id, id, list[0]?.mapbox_id ?? "missing", { calls });
    check("map/calls", id, 1, calls);
    provider = async () =>
      Response.json({
        features: [{ geometry: { coordinates: [-108, 38] }, properties: { full_address: label } }],
      });
    stored = undefined;
    await saveHomeBaseYard("sample", { label: q, lat: 38, lng: -108 }).catch((err) => {
      if (!err.message.includes("verify this address")) throw err;
    });
    check("yard/verify", id, label, stored?.[0]?.[1] ?? "rejected");
  }
  const town = ", Ridgway, CO 81432";
  const recovered = await suggest("556 Badger Trl S" + town,
    async q => q.toLowerCase() === "556 badger trail" + town.toLowerCase()
      ? ["N", "S"].map(d => ({ mapbox_id: d, full_address: "556 Badger Trl " + d + town }))
      : [],
    async () => null, signal);
  check("map/retry", "badger", "S", recovered.map(r => r.mapbox_id).join(","));
  for (const house of ["722", "726"]) {
    const town = ", Grand Junction, CO 81505";
    const list = await suggest(
      house + " Scarlet Dr" + town,
      async (q) =>
        q === house + " Scarlet" + town
          ? ["722", "726"].map((n) => ({
              mapbox_id: n,
              full_address: n + " Scarlet Street" + town,
            }))
          : [],
      async () => null,
      signal,
    );
    check("map/retry", house, house, list.map((r) => r.mapbox_id).join(","));
  }
  for (const code of [429, 503]) {
    invoke = async () => ({ error: { context: new Response("{}", { status: code }) } });
    let outcome = "returned";
    try {
      await resolveManifestStop(makeStop("quota", "Sample", "200 Test Rd"), signal);
    } catch (err) {
      if (!err.message.includes("HTTP " + code)) throw err;
      outcome = "service-error";
    }
    check("recovery", String(code), "service-error", outcome);
  }
  const ctrl = new AbortController();
  let calls = 0;
  await suggest(
    "722 Scarlet Dr",
    async () => {
      calls++;
      ctrl.abort();
      return [];
    },
    async () => null,
    ctrl.signal,
  );
  check("recovery", "cancel", 1, calls);
  for (const [id, street] of [
    ["ordinal", "120 Third St"],
    ["letter", "120 K Rd"],
    ["fraction", "637 24 1/2 Rd"],
    ["suite", "120 Main St Unit 3"],
    ["direction", "120 North Pine St"],
  ]) {
    const equivalent = {
      ordinal: "120 3rd St",
      letter: "120 K Road",
      fraction: "637 24 ½ Road",
      suite: "120 Main Street #3",
      direction: "120 N Pine St",
    };
    check("address/variants", id, true, sameGeocodedStreet(street, equivalent[id]));
  }
}
