# Search baseline

From the mobile repository root with dependencies installed and the local supabase_db_mfi Docker container running, use a new output filename each time.

```sh
node tests/search-lab/run.cjs /tmp/search-before.json
node tests/search-lab/run.cjs /tmp/search-after.json /tmp/search-before.json
node --test tests/{address-identity,address-search,location-search-ranking,saved-stop-search,manifest-intake,manifest-geocoding,manifest-service}.test.cjs
```

The first two commands print counts, write case-level results and return 1 for unmet expectations. The second also compares outcomes and calls by case ID. Inspect removed cases and changes to the answer key. The December 16 baseline intentionally fails. An exception or absent report is a runner error.

- fixtures.cjs defines the expected matches independently. Keep existing IDs stable when adding cases. Use synthetic data only. IDs ending in a number in the search groups reference the searches array index. Add new cases at the end.
- directory.cjs extracts the current SQL functions from repository migrations. It redirects their names and stop table to temporary objects, using the local PostGIS and trigram extensions. Each batch rolls back. Check the extraction if migrations change. Hosted access guards, indexes and latency are outside this test.
- run.cjs loads actual TypeScript without starting a phone. It tests directory results with the saved-search retries, saved ranking and a simulated public competitor. The separate crowded test supplies the target directly with five closer distractors. Partial queries measure visibility only. Timing covers the in-memory ranking step alone.
- comparison.cjs runs the same synthetic addresses through map suggestions and manifest lookup. It checks displayed order, review versus automatic selection, competing saved tenants, wrong numbers, opposite directions and explicit retries. Its calls count measures mobile geocode requests, not individual provider queries.
- The original import tests feed controlled provider responses to the geocoder and mobile resolver with an empty saved directory. Address conflicts intentionally challenge the matcher even when the simulated provider claims confidence. Separate tests exercise saved identity, recheck, grouping, address suggestions, yard verification and recovery. In merge IDs 0 means automatically located and 1 means manually confirmed, in shipment order.
- Counts overlap across layers. Compare like groups. This does not measure live provider coverage, actual customer frequency, photo reading, keyboard events, request races, or full on-device route handoff. No deployment or build is triggered.
