# FreightIQ field-test changes · December 7, 2026

## Quick review

### On the phones · iPhone 97 and Pixel 64

- [ ] **Import a manifest.** Check that a clear address with a cut-off name offers a possible saved stop. Look for **Review stop details** when confirmation is needed.
- [ ] **Set up Home Base from Suggest Order.** Save it and use Back. Confirm the route choices are still there.
- [ ] **Preview an order.** Expand Current Order and Suggested Order separately. Check hours and minutes, compact buttons, and the numbered drive segments.
- [ ] **Sequence on the Pixel.** Suggest Order appeared under Test Robby. Confirm a preview runs with Home Base and a pinned first delivery.

### Local changes · awaiting the next build

- [ ] **Smart Sequence.** Open it from Sequence Stops and check the setup title and Home Base return. Preview and apply an order.

- [ ] **Profile.** Verify the username and tractor type load and that a failed fetch gives you Try Again.
- [ ] **Navigate to Home Base.** Try Today’s Route and map search. With no address, open setup and confirm Back returns to where you started.
- [ ] **Home Base address.** Select a long result and check that the whole address wraps. Try Change Address.
- [ ] **Remember a reorder.** Move stops, tap Done, and try Skip, Remember for Me, and Share with Other Drivers. Try two groups with different reasons.
- [ ] **Map toggle.** Open a stop preview on Add Stop and the main map. Check that the toggle and close button have separate space.
- [ ] **Completed stops.** Check the compact name, Undo, and trash layout.
- [ ] **Route Complete (Dec 8).** With an offline download, finish the last stop. Check Clear Today’s Route, Navigate to Home Base, and Remove Download. Clear the stop list and confirm Remove Download is still available until you remove it.

### Tomorrow morning · December 9

- [ ] **Recents on iPhone.** On build 98, both a saved search result and a saved map pin opened successfully, but neither appeared in Recents. With the iPhone connected, open and close a saved stop from search, then check Recents under the empty search field with **All** or **Stops** selected. Repeat with a different saved stop from a map pin. If either entry is missing, check whether it was recorded and whether the search screen reads it back.
- [ ] **Recents follow-up.** Once both paths pass, verify Today’s Route also adds a saved stop, reopening moves it to the top, and **Clear** empties the list.

## Manifest import

- The first pass now looks for a saved FreightIQ stop when the scan is unsure of the name but confidently read the complete address. A strong candidate appears on the stop card for the driver to confirm. An uncertain address still requires review before lookup.
- Replaced “Check photo details” with “Review stop details” when the driver needs to verify the extracted fields.
- Added a regression test for the truncated Fortenberry & Ricks name. Phone verification with the original manifest is pending.
- Included in owner builds iPhone 97 and Pixel 64.

## Suggest Order

- Home Base setup opened from the start or finish choice now stays within Suggest Order. Back returns to the same setup and preserves the other selections. Saving selects Home Base for the endpoint the driver was setting up.
- Home Base opened from Profile still returns to Settings. Both entry points use the same setup form. Phone verification is pending.

- The Suggested Order preview now labels the comparison as estimated driving and explains that both estimates use the same route choices. The comparison uses Today’s Route’s upcoming order as its starting point. Current Order and Suggested Order each start collapsed with just the time and distance. Expand either card to see the numbered stops used in its estimate.
- Totals and drive segments now display hours and minutes for longer drives. Phone verification is pending.
- Made Show/Hide Drive Segments compact and gave Cancel the same outlined treatment as the other secondary buttons. Drive segments use compact rows showing the destination stop number, time, and distance. Tap a row to see where the drive starts. Only one segment expands at a time. A separate finish address is labeled Finish address. Phone verification is pending.

## Sequencing logic

- Added a curbside tie-breaker to the mobile sequencer. It uses the road provider’s curbside comparison for unfamiliar stops and keeps the displayed totals based on ordinary road estimates. The first pass allows up to 20 seconds of preference per leg and at most one minute of extra estimated driving for the route.
- The focused tests cover unfamiliar stops, an applicable learned unload preference overriding curbside, missing curbside results, and rejecting a large detour. Road-class weighting remains open. The curbside tie-breaker is included in the owner builds.

## OR-Tools comparison

- Compared OR-Tools against the mobile sequencer locally with shared live Mapbox matrices. The Telluride test used the Routing Lab’s 11 public practice stops, a fixed first delivery and a Grand Junction round trip. Both matched at 22,717 seconds and 282.8 miles for drive time. With curbside costs, both selected the same order at 22,744 seconds and 282.8 miles. An explicit Placerville-before-Mountain Village constraint cost seven seconds over the fastest route.
- On six public Montrose stops, a simulated receiving deadline of 15:12 after departure was missed by the mobile order (28:50 arrival). OR-Tools arrived at 1:33, retained every stop, and added 1:53 of total driving. It also returned no route for an impossible deadline. Real receiving hours and unloading durations were outside this trial.
- Recommendation for the next Lab test is to model receiving windows, unloading time and trailer capacity in OR-Tools. The test used an isolated local environment. No app integration, builds, or deployment.
- Replayed the six distinct delivery addresses from the actual December 7 manifest photo with Home Base at both ends and Taylor Bluth fixed first. OR-Tools reproduced the phone’s stop order with the printed time ranges and no inbound preference. With both Placerville stops required inbound, total estimated driving increased by about 10 seconds at the same 288.3 miles. The replay assumed a 6 a.m. departure and excluded unloading time. It used fresh geocoded pins, including a medium-confidence Mountain Village address instead of the phone’s saved pin.

## OR-Tools integration

- Connected Suggest Order to an optional local OR-Tools service. The request contains numeric road costs and stop positions within the list. FreightIQ keeps the existing route edits and learned preferences, and uses its existing solver when the service is unavailable or returns an invalid order.
- Replayed the six-stop manifest through the mobile sequencing function and the real local HTTP service. It returned all six deliveries, preserved the chosen first delivery and Home Base round trip, and matched the 288.3-mile road-time order. TypeScript, lint, and the three existing curbside checks passed.
- For a local simulator run, install the pinned dependency from `route-solver/requirements.txt` into a Python virtual environment, run `python route-solver/index.py`, and launch Metro with `EXPO_PUBLIC_ROUTE_SOLVER_URL=http://127.0.0.1:8765/sequence`. The service only listens on the Mac. This command is for local simulator use. Owner builds use the hosted endpoint. Receiving-hours input is pending.

- Prepared both owner production profiles to use the hosted solver. The service checks the route-learning pilot membership. Receiving-hours input is still pending.

- Enabled sequencing for the existing Test Robby profile used on the Pixel. The hosted solver now checks the same pilot membership as the app. This access change works with the installed build. The Pixel stop-information refresh warning remains a separate field issue.
- Profile now shows loading or a Try Again action if profile details cannot be fetched, instead of displaying blank editable fields. Both Test Robby fields were verified in the hosted database. The installed Pixel build still needs a field check.
- Home Base and one-off finish address searches now show the selected address as wrapping text with a Change Address button. Search results and saved Home Base use the same abbreviations as the route preview. The original address and coordinates still drive routing. Pixel layout verification is pending.

- Sequence Stops now asks whether to remember manual changes when the driver taps Done. Skip keeps the saved route. Each reason can apply to selected stops, with an option to add another group. Personal preferences are device-local and only influence routes with matching stop pairs within a two-minute drive-time cap. Shared corrections use the existing pilot review queue. Phone verification is pending.

## Map layout

- Moved the satellite/street-map toggle into the stop preview header on Add Stop and the main map. The control has its own space alongside the preview handle and close action, clear of Recent Intel. Both layouts still need a phone check.
- Today’s Route now shows compact completed-stop cards with the stop name, Undo, and the trash icon. Tapping the name still opens stop details. Phone layout verification is pending.
- Replaced the always-visible Recent Intel card with Recents under an empty map search in All or Stops. Opening a saved stop preview, Intel, or Delivery Zone records it regardless of entry point. Reopening moves it to the top, and Clear affects only the signed-in account’s recent list. Recents remain available for the current app session. Phone verification is pending.

- Added Home Base navigation to Today’s Route, with a prominent button after the last delivery. Typing Home or Home Base in map search shows the same shortcut. With no saved address it opens setup, and Back returns to the originating screen. The shortcut uses the selected navigation app and keeps the yard outside the delivery count. Phone verification is pending.
