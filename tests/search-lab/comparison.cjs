// Same synthetic provider addresses through map discovery and end-to-end import.
// Neither the phone's saved-stop reads nor the server's provider calls go online.
module.exports = async function comparison({ load, connect, makeStop, signal, check }) {
  const { searchNearbyAddressSuggestions } = load("utils/address-search");
  const { geocodeManifestAddress } = load("supabase/functions/extract-mobile-manifest/geocoding");
  const { resolveManifestStop } = load("utils/manifest-service");
  const { manifestChoicesForStop } = load("utils/manifest-intake");
  const opposites = { N: "S", S: "N", E: "W", W: "E", NE: "SW", SW: "NE", SE: "NW", NW: "SE" };
  for (const [direction, opposite] of Object.entries(opposites)) {
    for (const road of ["Badger Trl", "Aspen Dr", "Pine Rd", "Cedar Ln", "Willow Ave"]) {
      const base = "556 " + road;
      const street = base + " " + direction;
      const moved = "556 " + direction + " " + road;
      const other = "556 " + opposite + " " + road;
      const stop = makeStop("123456", "Example Depot", street, "Ridgway", "81432");
      for (const [kind, names, expected] of [
        ["exact", [street, other], "auto:0"],
        ["moved", [other, moved], "review:1,0"],
        ["incomplete-first", [base, other, moved], "review:2,1,0"],
        ["number-unverified", [moved, other], "review:0"],
        ["other-tenant", [street], "review:saved,0"],
        ["low-confidence", [street], "review:0"],
        ["opposite-only", [other], "reject:"],
        ["wrong-number", ["557 " + road + " " + direction], "reject:"],
      ]) {
        const id = road + "-" + direction;
        const features = names.map((name, i) => ({
          properties: {
            name,
            mapbox_id: String(i),
            feature_type: "address",
            full_address: name + ", Ridgway, CO 81432",
            coordinates: { latitude: 38 + i * 0.001, longitude: -108, accuracy: "rooftop" },
            context: {
              address: { name },
              place: { name: "Ridgway" },
              region: { region_code: "CO" },
              country: { country_code: "US" },
              postcode: { name: "81432" },
            },
            match_code: {
              place: "matched",
              postcode: "matched",
              street: "matched",
              address_number: kind === "number-unverified" ? undefined : "matched",
              confidence: kind === "low-confidence" ? "low" : "high",
            },
          },
        }));
        const map = await searchNearbyAddressSuggestions(
          street,
          async () => features.map(({ properties: p }) => ({ ...p, address: p.name })),
          async () => null,
          signal,
        );
        let calls = 0;
        connect(async (_, { body }) => {
          if (body.action === "saved_stops")
            return {
              data: {
                candidates:
                  kind === "other-tenant"
                    ? [
                        {
                          id: "saved",
                          name: "Other Tenant",
                          address: features[0].properties.full_address,
                          lat: 38,
                          lng: -108,
                          city: "Ridgway",
                          state_code: "CO",
                        },
                      ]
                    : [],
              },
            };
          if (body.action !== "geocode") throw Error("Unexpected operation");
          calls++;
          return {
            data: await geocodeManifestAddress(body.address, {
              signal,
              token: "fixture",
              reserve: async () => true,
              fetch: async (url) => {
                const p = url.searchParams;
                const rows =
                  p.get("types") === "postcode"
                    ? []
                    : kind === "incomplete-first" && !p.has("q")
                      ? features.slice(0, 1)
                      : features;
                return Response.json({ features: rows });
              },
            }),
          };
        });
        const result = await resolveManifestStop(stop, signal);
        const choices = manifestChoicesForStop(result);
        const mode = result.resolution ? "auto" : choices.length ? "review" : "reject";
        const ids = choices.map((c) => c.id.replace(/^geocode:/, ""));
        const mapIds = new Set(map.map((c) => c.mapbox_id));
        const visible = names.every((_, i) => mapIds.has(String(i)));
        check(
          "compare/" + kind,
          id,
          expected,
          visible ? mode + ":" + ids.join(",") : "map missing",
          { calls },
        );
        if (kind === "low-confidence") {
          const before = calls;
          await resolveManifestStop(result, signal, { fresh: true });
          check("compare/fresh", id, 1, calls - before);
        }
      }
    }
  }
};
