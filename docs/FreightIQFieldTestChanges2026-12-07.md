# FreightIQ field-test changes · December 7, 2026

## Manifest import

- The first pass now looks for a saved FreightIQ stop when the scan is unsure of the name but confidently read the complete address. A strong candidate appears on the stop card for the driver to confirm. An uncertain address still requires review before lookup.
- Replaced “Check photo details” with “Review stop details” when the driver needs to verify the extracted fields.
- Added a regression test for the truncated Fortenberry & Ricks name. Phone verification with the original manifest is pending.
- Changes are local and queued for a later mobile build.

## Suggest Order

- Home Base setup opened from the start or finish choice now stays within Suggest Order. Back returns to the same setup and preserves the other selections. Saving selects Home Base for the endpoint the driver was setting up.
- Home Base opened from Profile still returns to Settings. Both entry points use the same setup form. Phone verification is pending.

- The Suggested Order preview now labels the comparison as estimated driving and explains that both estimates use the same route choices. The comparison uses Today’s Route’s upcoming order as its starting point. Current Order and Suggested Order each start collapsed with just the time and distance. Expand either card to see the numbered stops used in its estimate.
- Totals and drive segments now display hours and minutes for longer drives. Phone verification is pending.
- Made Show/Hide Drive Segments compact and gave Cancel the same outlined treatment as the other secondary buttons. Drive segments use compact rows showing the destination stop number, time, and distance. Tap a row to see where the drive starts. Only one segment expands at a time. A separate finish address is labeled Finish address. Phone verification is pending.

## Sequencing logic

- Added a curbside tie-breaker to the mobile sequencer. It uses the road provider’s curbside comparison for unfamiliar stops and keeps the displayed totals based on ordinary road estimates. The first pass allows up to 20 seconds of preference per leg and at most one minute of extra estimated driving for the route.
- The focused tests cover unfamiliar stops, an applicable learned unload preference overriding curbside, missing curbside results, and rejecting a large detour. Road-class weighting and a phone replay of the original Placerville manifest remain open. No builds started.

## OR-Tools comparison

- Compared OR-Tools against the mobile sequencer locally with shared live Mapbox matrices. The Telluride test used the Routing Lab’s 11 public practice stops, a fixed first delivery and a Grand Junction round trip. Both matched at 22,717 seconds and 282.8 miles for drive time. With curbside costs, both selected the same order at 22,744 seconds and 282.8 miles. An explicit Placerville-before-Mountain Village constraint cost seven seconds over the fastest route.
- On six public Montrose stops, a simulated receiving deadline of 15:12 after departure was missed by the mobile order (28:50 arrival). OR-Tools arrived at 1:33, retained every stop, and added 1:53 of total driving. It also returned no route for an impossible deadline. Real receiving hours and unloading durations were outside this trial.
- Recommendation for the next Lab test is to model receiving windows, unloading time and trailer capacity in OR-Tools. The test used an isolated local environment. No app integration, builds, or deployment.
- Replayed the six distinct delivery addresses from the actual December 7 manifest photo with Home Base at both ends and Taylor Bluth fixed first. OR-Tools reproduced the phone’s stop order with the printed time ranges and no inbound preference. With both Placerville stops required inbound, total estimated driving increased by about 10 seconds at the same 288.3 miles. The replay assumed a 6 a.m. departure and excluded unloading time. It used fresh geocoded pins, including a medium-confidence Mountain Village address instead of the phone’s saved pin.

## OR-Tools integration

- Connected Suggest Order to an optional local OR-Tools service. The request contains numeric road costs and stop positions within the list. FreightIQ keeps the existing route edits and learned preferences, and uses its existing solver when the service is unavailable or returns an invalid order.
- Replayed the six-stop manifest through the mobile sequencing function and the real local HTTP service. It returned all six deliveries, preserved the chosen first delivery and Home Base round trip, and matched the 288.3-mile road-time order. TypeScript, lint, and the three existing curbside checks passed.
- For a local simulator run, install the pinned dependency from `route-solver/requirements.txt` into a Python virtual environment, run `python route-solver/index.py`, and launch Metro with `EXPO_PUBLIC_ROUTE_SOLVER_URL=http://127.0.0.1:8765/sequence`. The service only listens on the Mac. The installed app, a hosted endpoint, and receiving-hours input are pending.

- Prepared both owner production profiles to use the hosted solver. The service checks the same owner authorization as manifest import. Receiving-hours input is still pending.
