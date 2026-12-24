# December 21 · FreightIQ field checks

Keep today’s working route intact. Use a separate test import when parked. Record the build number and result for each phone as checks are completed.

## Street names · December 23

| Check on the next native build | iPhone | Pixel |
| --- | --- | --- |
| Preview and navigate the turn from 29 Rd onto North Avenue. Verify North Ave on the turn card and current road label after turning. Have a passenger check or use simulation. | Pending | Pending |
| Import a fresh 2930 NORTH AVE. Confirm NORTH remains intact through review, Today’s Route, sequencing and navigation. Check the destination pin is unchanged. | Pending | Pending |
| Verify South St and West Blvd retain their names. North Crest Drive, North Otter Drive and North 12th Street should show N Crest Dr, N Otter Dr and N 12th St. A genuine N Road stays N Rd. | Pending | Pending |

## Town spelling · Live on the server

Use a fresh lookup on the installed app. Recheck Stop List may reuse the previous map result.

| Check | iPhone | Pixel |
| --- | --- | --- |
| Import 555 Chipeta Dr, Ridgeway, CO 81432. With one precise Ridgway result and all other details verified, expect Address located without a town warning. Check the pin and the original spelling in Edit. | Pending | Pending |
| Try the correctly spelled Ridgway as a control. Confirm the same location. | Pending | Pending |
| With a town typo and a conflicting ZIP, uncertain house number or multiple possible locations, confirm FreightIQ never silently picks a conflicting pin. | Pending | Pending |
| Keep the directional safeguard. If 600 N Pinecrest Dr, Ouray, CO 81427 returns 600 Pinecrest Dr, expect Street direction missing and a driver choice. | Pending | Pending |
| If 556 Badger Trl S returns both directions, verify South appears first, North warns, and neither is automatically chosen. | Pending | Pending |

## Combined shipments · Requires an updated app

| Check | iPhone | Pixel |
| --- | --- | --- |
| Import two shipments for CIE Gallery, 738 Main St and 738 Main Street, Ouray. Verify one stop retains both shipments and shows “2 shipments combined · 1 stop” in light blue in dark mode and darker blue in light mode. | Pending | Pending |
| Compare with a stop requiring a choice. The attention warning keeps its gold/orange color. For a combined stop needing review, the count stays blue and the warning stays separate. Saved stops keep their green status. | Pending | Pending |

## Smart Sequence · December 21 field result

- **iPhone passed** — Rob found the suggested order acceptable. He moved two stops ahead of another pair, preserving the order within each pair. The draft showed the revised four-stop order and captured the selected reasons for route flow, right turns, truck positioning and access between stops.
- **Both receipts verified** — December 21 at 08:19:59 and 08:43:45 Mountain (iPhone then Pixel per Rob, device type is not recorded). Two accounts, one driver repeating the same correction. Both reports have the same approach, original and revised order, and four reasons. Neither contains a reusable area rule. Both remain unassigned in Supabase.
- **Driver-confirmed Telluride inbound preference** — On normal inbound days from Ridgway via Placerville, favor Lawson Hill / Society Drive → Mountain Village / Elk Run → downtown Telluride. Rob confirmed the geography and road flow make this useful across customers. Respect conflicting appointments, pickups and pinned stops.
- **Review example** — Artistic Systems → Summit and Stone Design Gate C → Fortenberry & Ricks → John Lifton-Zoline. Both reports move the first pair ahead of the second. The order within each pair was unchanged. Keep both reports as submitted. The broader three-area preference comes from Rob’s confirmation and the Routing Lab history.
- **Pilot active · field checks pending** — The existing Placerville preference addresses a different decision. Compatible preferences can now share a single allowance in the local builds. Replay the three-area order with changed customers, reverse approaches and pinned stops. Check final deliveries with no following stop.

## Smart Sequence · combining approved rules · December 24

- [x] Initial setup verified. All six rules were installed disabled. The existing active pair, 24 pilot memberships and 19 submissions remain. Pilot accounts can read enabled rules only.
- [x] Automated checks covered three simultaneous changes, reversed rule loading order, conflicts, and adjustments totaling 120 versus 121 seconds. All 455 stops and pinned endpoints survived the 48-manifest replay.
- [x] Physical iPhone 17 Pro Max and Pixel 8 · 34/34 routing checks passed on each in isolated Dev sessions with fixture rules and road costs. Covered the combined 120/121-second boundary, conflicting rules, crossing allowance, reverse approach, disabled guidance and driver preferences.
- [x] Both phones · Exercised the Smart Sequence screen through its button handlers with different sample labels. View Stop Order showed Placerville → San Joaquin → Lawson Point → South → Central → Final. All three explanations appeared once. Apply Order returned those same six stops once each to an in-memory test callback. No working route was saved or replaced.
- [x] Read-only backend check · Tested authenticated access as a contributor, a pilot with no submissions and a nonmember test identity. Both pilots could read the active preference, neither could read another driver's reports, and the nonmember saw no shared guidance. All six disabled rules stayed hidden.
- [x] Physical iPhone and Pixel · Compared the existing preference alone against adding local copies of all six hosted rules using fresh Mapbox road and curbside data for seven sample deliveries. Both moved East Colorado ahead of North Pine, preserved both endpoints, showed only the downtown explanation and returned the displayed order to the test callback. Estimated distance was unchanged to the nearest meter.
- [x] December 24 · Activated all six for the 24 pilot accounts. No membership changes. The existing Telluride preference and 19 reports remain. A pilot with no submissions could read all six. A nonmember saw zero.
- [x] iPhone 17 Pro Max and Pixel 8 · Each signed-in Dev app used a temporary check with the current app client and live backend. Each returned HTTP 200 with zero area rules before activation and all six afterward. Smart Sequence loaded all six plus the existing preference. Both regular Dev apps reopened.
- [ ] Field test · Check touch controls, confirmed driver overrides and persistence after reopening. Keep rule-off comparisons isolated from the live pilot. Receipt on these two phones does not verify older distributed builds.
- [x] August 15 replay · With neither rule, Placerville alone, downtown alone and both together, matching the driver took 3, 2, 4 and 3 moves respectively. Downtown alone reproduced the change. The west Colorado exception covers 100–599. Fox Valley at 650 falls in South, ahead of Kit at 556 and Overland at 100 in Central / North. The driver ran 100 → 556 → 650. From Monica through Opus, the combined and recorded orders both measured 7.56 miles in the cached road data. Overland has the same replay coordinates on September 16.
- [ ] Field check · Confirm Overland’s actual unloading point and whether 650 belongs on the outbound pass. Leave the rule unchanged pending confirmation.

Isolated comparison against the previous one-rule previews, with the same road data and pins. August 15 was the only changed route. The other 31 Telluride and all 16 Grand Junction orders stayed the same. No new rule was enabled for drivers.

## Smart Sequence route setup · December 23

- [x] iPhone Dev · Rob confirmed the updated setup labels, Home Base to Telluride Storage first and The Peaks last, then Link Up first with The Peaks still last after re-optimizing.
- [x] iPhone Dev · View Stop Order remained open as intended while Route Setup scrolled all three options into view.

- [ ] iPhone and Pixel. Start at Home Base. Check automatic order, first only, last only and both. Verify each selected delivery stays in position and the last drive segment ends at a customer.
- [ ] Change the first delivery to the previous last. Verify the last resets to automatic, rerun from Suggested Order, and clear either choice. Check starting from a delivery and keeping an active stop first.
- [ ] Confirm Home Base and custom addresses are absent from Last delivery. Check Help and verify Navigate to Home Base remains available after the last delivery.

## Shared area sequence · December 23 · Local only

- [ ] On iPhone and Pixel in a test environment, compare the same inbound route with the test rule off and on. Start at Placerville. Include South Park or Society Drive, Mountain Village and downtown Telluride. Check the proposed order and explanation when the rule changes the result. Verify every delivery appears once and pinned stops hold.
- [ ] Retry on a different pilot account with different customers and one area missing. Check the remaining two areas. Reverse the approach and disable the rule separately. Neither should force the inbound order. Pilot active.

December 23 local comparison · 32 Telluride routes, 286 deliveries. The September 8 replay improved from two moves to one. The other 31 orders were unchanged. Of 15 unconfirmed approaches, 14 lacked a qualifying Placerville entry stop and one exceeded the 1 km detour allowance. These are replay results only.

Use the same test account settings, starting point, first and last deliveries for each off/on pair. Keep the existing two-area preference enabled. On September 8 verify Carl Kelly precedes TSG Ski & Golf with the new rule on. Also test Grand Junction Home Base to Telluride via Placerville with no delivery in Placerville, both with Ridgway selected first and with automatic first. Record whether the approach matched separately from whether the order changed. Check the reverse direction stays inactive and all deliveries and pins are preserved.

Road approach retest · Same 32 manifests and 286 deliveries, same endpoint pins, road matrices and solver orders. All 15 previously missed approaches matched. Twelve already followed the rule. August 19 and September 14 hit the zone crossing limit and August 15 exceeded the two-minute allowance. No further orders changed. With the regional rule on, September 8 still took one fewer move than with it off. All pins and stops retained. Twenty-five routes include a location flagged for verification.

December 23 crossing retest · With the Telluride flow enabled locally, one extra crossing and the unchanged two-minute cap reproduced all 32 experimental orders. Five moved closer to the recorded order and 27 stayed unchanged. Moves fell from 38 to 32. All 286 deliveries and pinned endpoints were preserved. Location flags remain on 25 routes. Pilot active. Field checks pending.

With the test rule enabled and the same first and last stops pinned, verify August 23 puts San Miguel Appliance and Society Conoco before Artisan Outdoor Kitchens. October 12 should put Alpine Lumber second. Confirm the inbound suggestion allows one extra crossing within 120 seconds, rejects two extra crossings or 121 extra seconds, and keeps every stop once. Check the reverse approach stays inactive.

- [ ] iPhone · Placerville crossing and time limits.
- [ ] Pixel · Placerville crossing and time limits.

### Gustave A Larson and Daltile · December 24 · pilot active, field checks pending

Compare rule off and on from Grand Junction Home Base with the same pinned deliveries. Check the stop list and the mapped approach and departure. Record any difference in Live Nav when driving the route. The preference changes the suggestion only. It cannot force a turn in navigation.

- [ ] iPhone · November 20, Walmart first and Lincoln Cabinets last. With the replay road data, expect Walmart → Gustave → Western Implement instead of Walmart → Western Implement → Gustave. Check the access explanation, eastbound left into 2930 North Ave and right out heading west.
- [ ] Pixel · Repeat November 20 with the same pins and verify the turns.
- [ ] iPhone · September 12, Loves Travel Stop first and Core & Main last. Check DAL TILE 250 matches. Keep the order if the alternative fixes the entry but sacrifices the right exit. Confirm no false explanation.
- [ ] Pixel · Repeat September 12 and verify both turns.
- [ ] Both phones · Try a different tenant, a different address, a pinned lot delivery, unavailable directions and a change above two minutes. No forced change. With both businesses together, retain both deliveries and preserve everyone else's relative order.

Local comparison · Same 16 complete manifests, all 169 deliveries and endpoint pins preserved. Only November 20 changed. Both preferred turns were present in the alternative, adding 30 estimated seconds and one move compared with the recorded order. Fifteen unchanged, including Daltile. Total moves rose from 48 to 49. Nine manifests have a location flag. Neither lot pin was flagged. No activation during this replay.

### Fruita continuous flow · December 24 · pilot active, field checks pending

Use matching test settings and the same starting point and endpoint pins for each rule-off and rule-on comparison. Verify the entire delivery list and both pins each time.

- [ ] iPhone · August 21 from Grand Junction Home Base, FHE first and Sequent last. Keep FHE → Red Deer Ironworks → Nextran together. With no adjustment, expect no new rule explanation.
- [ ] Pixel · Repeat August 21 and confirm the same stop order.
- [ ] iPhone · Test a split visit with multiple movable Fruita deliveries and a following Grand Junction delivery. Verify a qualifying adjustment groups Fruita and accounts for the next leg, leaves outside stops in relative order and explains the change. Change the next area and check the exit can change.
- [ ] Pixel · Repeat the split visit and exit checks.
- [ ] Both phones · Check one Fruita stop, a disabled rule, missing road distances, pinned endpoints, a conflicting saved rule and a detour over two minutes. Verify no forced return to Home Base or fixed customer sequence.

Local replay · The same 16 complete Grand Junction manifests, 169 deliveries. With the rule off and on, all orders were identical. Four matched exactly, one needed one move and the other eleven needed more, for 48 moves total. August 21 was the only route with multiple mapped Fruita deliveries and already matched. Nine manifests include a location flag. Pilot active.

### Downtown Telluride and Mountain Village · December 24 · pilot active, field checks pending

Compare each test with the local rules off and on. Keep the same first and last stops, with the deliveries being tested between them. Verify one copy of each delivery, unchanged pins and unrelated stops, the correct explanation when the rule changes the order, and no change beyond the two-minute or ordinary crossing limit.

- [ ] iPhone · Enter downtown from the west. Check South → East → Central / North, including the 200 and 300 blocks of E Colorado. Check reverse entry and a missing middle zone.
- [ ] Pixel · Repeat the downtown checks.
- [ ] iPhone · Check Ski Ranch North early, Benchmark and San Joaquin before the core, then Lawson Point on exit. Verify Victoria Drive and 457 Mountain Village Blvd remain eligible inbound. On November 3 expect Tanner Taylor → Chris Betts → BH Gas.
- [ ] Pixel · Repeat the Mountain Village checks.
- [ ] Both phones · Test both areas on one trip. Keep a qualifying Placerville adjustment ahead of local changes. Never stack two allowances. Check a disabled rule and a split visit.

Local replay · 32 manifests, 286 stops, pinned endpoints preserved. Mountain Village matched 12 and downtown matched four, with one overlap. November 3 improved from two moves to one. The other 31 stayed unchanged. Ten matched exactly, 17 needed one move and five needed more. Twenty-five manifests have at least one unverified location. Neither rule is live.

### Ridgway westbound · December 23 · pilot active, field checks pending

Compare the same route with Ridgway guidance off and on. Keep Ouray first and Mountain Village last. Include two Ridgway Proper stops with the western one suggested first and a time difference within two minutes. Expect the eastern stop first with the westbound explanation. Check once without Log Hill and once with Log Hill following town. Keep a pinned early town stop and Ridgway North in place. Check reverse travel and a missing Ouray approach stay inactive. Verify every delivery appears once and both pins hold.

- [ ] iPhone · Ridgway westbound, direction and pin checks.
- [ ] Pixel · Ridgway westbound, direction and pin checks.

Local replay with the Placerville rule on in both runs · 32 manifests and 286 deliveries. Nine matched the Ridgway rule. Eight already followed it. September 23 exceeded the two-minute cap by 333 seconds. Keep the original order in that case. No orders changed. Ten exactly matched the driver, 16 needed one move and six needed more. Twenty-five manifests have at least one unverified location.

### Placerville approach phone checks

- [ ] iPhone · September 8, no Placerville delivery, and reverse approach.
- [ ] Pixel · September 8, no Placerville delivery, and reverse approach.
- [ ] iPhone · Verify the approach matches on November 2 without changing the already correct order. Check a bypass and a failed optional road lookup after matrix loading. The preview should still open without forcing the rule.
- [ ] Pixel · Repeat the November 2, bypass and failed optional lookup checks.
- [ ] Both phones · Check August 15, August 19 and September 14 separately. Confirm approach recognition and unchanged crossing and time limits. Record unexpected preview delays.

## Shared approach · December 23 · Local only

- [ ] iPhone and Pixel with shared guidance enabled. From Grand Junction Home Base leave First delivery automatic, set Ouray Museum last and include Ridgway Town Hall, Placerville Schoolhouse, Mountain Village Police and Downtown Library. Verify Placerville before Mountain Village when within budget, all five stops once and Ouray last.
- [ ] Repeat with Ridgway fixed first. Confirm both pins hold. From the opposite direction verify the inbound rule stays inactive.

## Smart Sequence Phase 1 · Local changes, phone checks pending

- Both development bundles, TypeScript, targeted lint and 42 sequence tests passed. No live submission or store release.
- On iPhone and Pixel, open Order Changes and tap “What do these choices mean?” Verify the first-use cards, readable text, and Android Back where applicable.

- First-use explanations for Save for Me, Send for Review and Today Only. Check cancel returns without acting and the explanation remains accessible later.
- Offer “Also save this preference for me” when sending for review, selected by default. Check both choices, partial failures and duplicate prevention.
- With a test draft, verify retrying a failed send keeps the opt-out. If only the personal save fails, retry it without resending. Reasons alone should never offer a personal save.

## Smart Sequence Phase 2 · Routing Lab audit and offline checks

- **Archive** — 74 completed manifests, 688 approved stop classifications, 687 completed stops and one marked unable. Of 199 approved lessons, 76 concern route flow and 123 concern vehicle positioning. Keep these categories separate.
- **Telluride** — The separate zone evidence table covers all three areas for 15 completed routes. Full approved route reviews cover 20. All 20 Lab proposals, adjusted orders and recorded completion sequences followed Lawson Hill / Society → Mountain Village → downtown. The Lab prompt already instructed this order. This is one driver's history. Check partial routes separately (Society before Mountain Village 25/25, Mountain Village before downtown 37/37, including full routes).
- **Exceptions** — Ouray preceded all Ridgway Proper deliveries in 15/18 completed sequences with both. Airport preceded all Downtown / The Hole deliveries in 0/5 Grand Junction sequences with both, including one interleaved route. Avoid universal rules for those pairs.
- **Zone matching** — Of 553 completed-route address records, 155 had earlier confirmed matches. All 155 agreed on the parent zone, including 71 in the three Telluride areas. On a separate sample of 23 accepted map pins in those areas, the existing mobile zone helper matched 12 and skipped 11. None of those 23 had earlier matching evidence. Keep ambiguous pins unresolved. Test repeat addresses and new customers separately.
- **Controlled comparison** — Used the mobile review input parser and selector with anonymous stop indices from each of the 20 completion sequences. Moved downtown ahead of Society and Mountain Village in test inputs, supplied the recorded order as the proposed fix, assigned equal leg times and distinct stop zones. Accepted 20/20 fixes with both ordering checks and 0/20 without. Rejected 40/40 conflicting first/last pins and 20/20 proposals adding 121 seconds against a simulated 120-second cap. No live model or real road costs in this test.
### December 21 · Nine-stop road-time replay

- Rob confirmed Home Base start, CIE Gallery pinned first, open finish. Excluded the crossed-out delivery and grouped the two gallery shipments. Used three current saved pins (Society, Pilot Knob and 6th Ave), Mapbox address estimates elsewhere and the same typical driving and curb approach matrices for both runs. The five reported areas matched the submitted correction. No original phone matrix or full GPS trace was available.
- Local Smart Sequence solver with curb preference reproduced the submitted section. Both runs started CIE Gallery → Pinecrest → 6th Ave → Chipeta → Golden Eagle. The reconstructed order before Golden Eagle is unverified apart from the first stop.
- Baseline then ran Pilot Knob → W Colorado → Society → Elk Run (167.91 miles, 4h24m51s total). A separate search using the same costs and requiring Society before Elk Run and Elk Run before both town stops found Society → Elk Run → Pilot Knob → W Colorado (168.51 miles, 4h29m22s). Difference +0.60 mi and +4m31s. Estimates exclude service, maneuvering and any return. Test assigned areas explicitly. No live AI or automatic zone inference.
- The mobile review check rejected the alternative at 120 seconds and accepted it at 271 and 300 seconds with both preferences. With no guidance it rejected it even at 300 seconds. These were test limits. No live limit changed. All four stops fell in one mobile travel-time group.
- Rob's guidance for further tests — urban boundaries are approximate. Favor nearby groups, respect trailer access and allow easy manual changes. Weigh long rural backtracking by road cost. Compare changed customers, reverse approaches, missing areas, pinned deliveries and conflicting preferences before activation. Avoid adopting a universal time limit from one day.

### December 21 · Full road paths and return comparison

- Same nine stops and pins, CIE Gallery fixed first. Reconstructed with the mobile route planner’s Mapbox driving settings and full geometry. Times below exclude service. These are estimates, not GPS observations. The earlier +4m31s was a matrix estimate only. Do not use it to set a new guidance limit.
- Open finish, original suggestion vs Rob’s order — 167.92 mi / 3h59m29s vs 168.65 mi / 3h59m14s. The original repeats the town approach before Society. Rob serves Society before Elk Run and repeats the Elk Run approach before town.
- Same orders plus drive home — 301.94 mi / 6h34m46s vs 301.88 mi / 6h35m20s. Both repeat the two local branches. No material full-day driving difference in this example.
- Reran the local solver with Home Base fixed as finish — 299.94 mi / 6h36m13s by full directions. Ouray, Society, Elk Run, W Colorado, Pilot Knob, Chipeta, Golden Eagle, Home Base. Both Ridgway deliveries shift to the return. Separately test a through-Gateway loop and other out-and-back days. Preserve driver choice of endpoint.
- Check road access on the reconstructed Pilot Knob delivery (South Sunset Ridge Drive) and the Elk Run gate. Three delivery pins came from current saved stops. Other locations were address lookups. No live phone trace, traffic or maneuver observations were used.

### Ridgway · Flexible area and return timing checks

- Same nine stops, yard return and pinned first stop. Held Society → Elk Run → Pilot Knob → W Colorado fixed. Fresh directions with steps, relative to both Ridgway stops outbound (301.88 mi). Golden Eagle outbound and Chipeta returning added 0.17 mi and about 3m04s. Both on return saved 1.94 mi but added about 43s. Estimates vary by request. No observed truck times.
- Replayed right turns from CO 62 to South Lena and back to CO 62 for the return Chipeta delivery. Verify access on site. Mapbox uses a conditional U-turn near Golden Eagle in all three variants. Do not infer truck suitability from the estimate.
- Golden Eagle was 54 m inside the Ridgway Proper polygon, skipped by the mobile 75 m edge check. Chipeta matched. The current Ridgway / Log Hill guidance does not fire here. In the travel-time grouping both deliveries share a group. The solver adds six minutes for another crossing, and a separate review rejects increased reentries.
- Controlled review against the fixed-finish solver order used test-only Golden Eagle before Society guidance. Even a 600 s allowance rejected the split. Test matching by travel direction and incremental access cost instead of assuming a repeat visit requires extra driving. Roughly 35.5 mi of road geometry was retraced between the Ridgway corridor and Telluride in every variant. Check through-Gateway loops separately. Keep explicit pins, stop preservation and reachable legs mandatory.

## Smart Sequence · December 23 owner review

### 1 of 7 · Grand Junction, shared lot at Gustave A Larson and Daltile

- **Approved by Rob as an optional access preference.** For deliveries to either business at this lot, favor approaching eastbound on North Avenue and turning left into the property. Favor turning right onto North Avenue to leave westbound. A right turn in is difficult, as is a left turn out across North Avenue.
- Applies even if the other stops change. Do not generalize to all North Avenue deliveries or force an order for Discount Tire and Jonas Balloga.
- December 23 reports at 10:49:31 and 11:12:04 Mountain show the same change. The shared-lot scope comes from Rob’s clarification. Original reports remain pending and unchanged. The shared driveway check is implemented locally. Pilot active. Field checks pending.

### 2 of 7 · Mountain Village Boulevard

**Approved by Rob as a geographic flow preference.** When entering Mountain Village, favor completing deliveries on the south side of Mountain Village Boulevard before reaching the Village Core. Complete deliveries on the north side while working back out. Favor right-hand turns and continuous road flow.

- Applies across customers. Allow for trailer access, delivery requirements and driver-selected stops. Returning along the same road is expected.
- Six related reports from December 9, 14, 16 and 22. The side-of-road guidance comes from Rob’s review. The reports alone cannot verify individual driveway access. Original reports remain unchanged. Local implementation uses the mapped micro zones and documented road exceptions. Pilot active. Field checks pending.

### 3 of 7 · Telluride regional flow

**Approved by Rob as a shared regional preference.** When approaching Telluride from Placerville, favor completing deliveries at South Park, Society Drive / Lawson Hill, followed by the broader Mountain Village area, then downtown Telluride. Preserve continuous road flow and minimize unnecessary trips between these areas.

- The broader Mountain Village zone includes the Ski Ranches. Apply across customers while respecting driver selections and delivery constraints.
- Four related reports from December 9, 17 and 21. The approved wording supersedes the narrower December 21 example. Original reports remain unchanged. Pilot active. Verify the three-area sequence in the field.

### 4 of 7 · Ridgway westbound

**Approved by Rob as a directional preference.** When traveling from Ouray toward Telluride, favor completing Ridgway deliveries while progressing west toward Dallas Divide. Preserve continuous road flow and favor right-hand turns whenever practical.

- Two matching December 16 reports moved an eastern stop ahead of a western one. Implemented locally for iPhone and Pixel. Pilot active. Field checks pending. Original reports remain unchanged.

### 5 of 7 · Fruita

**Approved by Rob as a geographic flow preference.** When delivering in the Fruita area, favor a continuous geographic flow that minimizes unnecessary backtracking, favors right-hand turns and positions the driver for an efficient departure toward the next delivery area.

- One December 15 report. No required business, street, first stop or last stop. Original report unchanged. Implemented locally for both phones. Pilot active.

### 6 of 7 · Downtown Telluride

**Approved by Rob as a restatement of existing guidance.** When entering Telluride from the west, favor completing deliveries on the south side of town while traveling eastbound. Work toward the furthest eastern delivery, then complete deliveries on the north side while traveling westbound out of town. Favor right-hand turns and continuous road flow.

- Three related December 10–11 reports. [Downtown Telluride](routing/DowntownTelluride.md) already specifies South → East → Central / North. Retain its detailed guidance. The local implementation reuses the mapped Downtown zones. Pilot active. Field checks pending. Original reports are unchanged.

### Comparison with existing Routing Lab knowledge

- Groups 3, 4 and 6 reinforce [macro flow](routing/MacroZones.md) and downtown guidance. Group 2 adds a road-side preference within [Mountain Village](routing/MountainVillage.md). Preserve the eight micro zones, including Ski Ranch North early in the sequence.
- Group 1 adds shared-lot access detail to a prior East B Gustave lesson. Group 5 is general [Fruita](routing/GrandJunctionFruita.md) guidance. Retain the specific Nextran hard rule separately.
- Group 7 remains open. The December 8 report combines a move from last to second with a local swap, with pickup space among the reasons. Compare those separately before inferring a new rule.

## Smart Sequence Phase 3 · Discussion pending

- Discuss learning from final deliveries without a following stop.
- Discuss driver consensus, contradictory evidence and when to withdraw a shared preference.

## Offline navigation interrupted by sign-in · Open, high priority

- Dec 21, iPhone 111, around 5 PM MST. A parked driver returned to a sign-in screen after navigating offline with a downloaded route. Sign-in required signal. The route remained available after login.
- Last successful refresh before the gap was 3:48:44 PM. At 5:32:13 PM the original session refreshed successfully just before a new login. No logout request appeared in the 3:30–5:36 PM auth logs. A retryable refresh failure at startup can lead to sign-in. The precise reason for the first redirect remains unverified.
- Connected iPhone review at 10:06 PM MST. Verified production build 111. No matching crash, watchdog or memory termination report around 5 PM. FreightIQ was active in the 2:07 PM memory report, which recorded a different process being terminated. A changed process ID indicates FreightIQ launched again before the evening check. The system timeline below narrows down the restart.
- System log review, MST. The same FreightIQ process ended the navigation Live Activity at 4:48:32 PM and logged retryable offline auth errors from 4:49:56 PM through 5:00:08 PM. Rob saw sign-in before closing the app. iOS recorded his manual quit at 5:02:40 PM and relaunch at 5:02:41 PM with no network route. Test the in-app failure before manually restarting. See the [Phase 3 analysis](build-specs/FreightIQOfflineReliabilityV1BuildSpec.md).
- Local reproduction (no device test yet). Ran the shared startup, resume and route identity callbacks with the installed Supabase client, synthetic storage and an accelerated offline clock on both platform branches. A cold launch needing a refresh sent the driver to sign-in and the route loader received no driver ID. No sign-out event fired. The saved session refreshed when connectivity returned. Warm resume retained the driver and app lock. Missing and rejected sessions stayed signed out. Test both the login screen and account-scoped route loading after any fix.
- Pending on iPhone and Pixel with a separate test route while parked. Download online, start guidance, disconnect fully through a refresh interval, lock and resume, then separately test a cold launch offline. Verify the same driver can access the download, resume guidance and reconnect without entering credentials. Check app lock, explicit sign-out, confirmed revocation on reconnect and account isolation.

## Home Base arrival · Passed on the evening return

- Rob reported that navigation ended automatically just as he pulled into the yard. A brief Home Base arrival prompt appeared. The timing felt accurate.
- Phone and build were unspecified. This confirms the arrival behavior on this trip only. Offline sign-in remains open.

## Verification and release notes

- Production manifest service v23 is active. All six files matched the tested source. Sign-in enforcement stayed enabled and a signed-out request returned HTTP 401. All 177 manifest tests passed. A signed-in production import remains unverified.
- Home Base and Help Center shipped to TestFlight 111. Rob verified Home Base and the setup tutorial link on both owner builds. Android 78 was submitted to closed Alpha. Confirm Google availability separately. These builds predate the blue label.
- Release procedure updated in 1af7d29. Explicit early tester requests skip owner-only testing. Reuse a matching verified Android bundle. No phone retest needed for the procedure itself.
