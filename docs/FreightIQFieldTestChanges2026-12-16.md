# FreightIQ field-test changes · December 16, 2026

## Back at the Mac · Smart Sequence first

Local changes only. Record the build and server version before testing. Run one check at a time on both phones. Use Today Only for practice drafts.

- [x] Mac · 35 automated tests passed. Explanation checks covered 1,023 reason combinations including the hidden legacy Other option. TypeScript and lint passed.
- [ ] iPhone · Record build and results below.
- [ ] Pixel · Record build and results below.
- [ ] Verify the test server has the revised drafting instructions before judging generated wording.

| Test | Expected result | iPhone | Pixel |
| --- | --- | --- | --- |
| Move Bill Hallmark ahead of Telluride Deliveries, then Residential ahead of Telluride Ski & Golf Warehouse. | Both moves show the correct stop names and order. Each keeps its own reasons. | Pending | Pending |
| For Residential select only “Vehicle positioning – Better backing or maneuvering.” Tap Draft a Rule. | No extra question. The explanation describes easier backing or maneuvering at Residential. No guessed direction, backing side or benefit at the warehouse. | Pending | Pending |
| Add Right-turn advantage and Better road flow. Then try the separate setup reason. | All reasons come through. Only the setup choice introduces setup for neighboring stops. | Pending | Pending |
| Try each remaining reason alone, including Freight Access, time, pickup, pickup space and customer needs. | Each explanation is a complete sentence. A one-time move still gets an explanation without automatically creating a recurring rule. | Pending | Pending |
| Retry Nextran 7 → 5 with only road flow and right turns. Test unavailable drafting service on a disposable route. | Useful wording even without generated text. No bare labels or internal stop numbers. Edit Reasons and Today Only work. | Pending | Pending |

## Morning work and outstanding checks

- [x] Development phones · FHE confirmation survives recheck, the saved name and pin are correct, only one progress message appears, and the delivery editor clears the keyboard. FHE stays visible while typing 1597 Cipola. See [the morning results and remaining checks](FreightIQFieldTestChanges2026-12-15.md).
- [ ] Carry forward unfinished checks from that list, especially Inland Truck Parts merging after confirmation, multi-move learning when a stop returns to its original number, Home Base prompts and Pixel warm launch.
- [ ] High priority · Review East Serapio and the eight flagged arrivals from the 50-stop comparison against actual truck unloading locations and delivery zones.
- [ ] Next Android owner build · Verify the automated Mapbox key check runs before the build. Procedure updated in e056440.

## Awaiting review

- [ ] Address Search and Matching Reliability · Review the Desktop audit and build spec before changing search. Keep Elk Ridge Road, Highway 550 and the two Via Ferrata entries at 17 Ponderosa Trail as test cases.
- [ ] Saved business names · Add Stop → Stops on iPhone lost Colorado Custom Firepits at “Colorado custom fire p”. Local scoring drop reproduced. See Desktop audit Draft 2. After implementation, check both phones on Main Map and Add Stop in All and Stops. Type, dictate and erase “Colorado custom fire pits” near and far from Telluride. Keep the saved 765 Vance Dr result through every split ending. Verify “fire pump” does not keep a stale result.

## Automated search baseline · December 16

- [x] Ran [the local runner](../tests/search-lab/README.md) three times with identical case results. 1,585 checks, 408 unmet expectations. Existing seven suites passed 129/129. See FreightIQ Search Baseline 2026-12-16.json on the Desktop.
- [x] Reproduced distant Firepits loss, intermittent distant FHE prefixes, missing suffix and highway failures, uncertain optional name review and mixed-confirmation merging. No matching changes made.
- [ ] After separately approved fixes, compare the same cases before phone testing. Keep phone checks representative. Include split dictation from outside the local area, FHE while typing, both rural import labels and mixed automatic/manual merging.

## Search reliability · local retest after corrections

- [x] Original 1,585 checks all passed including 408 previous misses. Six newly reachable split checks also passed. 135 focused and 61 related tests passed. Desktop files named FreightIQ Search Comparison and FreightIQ Search Retest, December 16.
- [ ] Verify index use and latency with representative volume before release. Record the installed app, database search and manifest service versions before judging device results. These changes are currently local.
- [ ] iPhone and Pixel · Main Map and Add Stop, All and Stops. Dictate Colorado Custom Fire Pits away from Telluride. Type and erase fire p through fire pits. Verify the saved ID and pin at 765 Vance Dr. Check unrelated endings and nearby chain priority.
- [ ] Both phones · Type 1597 Cipolla W, Wa, Way and Cipola Rd. Verify FHE stays available, the type difference is visible and recheck preserves a confirmed choice.
- [ ] Both phones · Reimport Elk Ridge and Highway 550, check the pins with five-digit ZIP and ZIP+4. Verify ambiguous roads still offer choices. An uncertain name alone should permit a precise private pin and show Check business name.
- [ ] Both phones · Via Ferrata and Inland with one manual and one automatic resolution in both orders. Check first position, confirmed pin, both shipments, recheck, reopen, separate and route handoff. Keep different tenants and suites separate.

## Live backend · December 16

- [x] Saved business search migration 20261216173717 applied. Verified deployed body, caller permissions, return format, synthetic query and no lock waits at post-check. Local rehearsal used 700 synthetic stops and checked index use and reversal.
- [x] extract-mobile-manifest v19 ACTIVE, JWT verification enabled, all six files verified, OPTIONS 200. Only geocoding and shared address comparison changed from v18. Smart Sequence server wording stayed at v18.
- [x] Current phone source with updated backend in local replay kept all prior passes and found 410/410 completed saved searches. Only 70/145 targeted private-address cases resolved automatically with the older client.
- [ ] On installed builds, verify real signed-in search and manifest import. Recheck the full checklist on the next mobile builds. Ranking, partial suffix fallback, grouping, review wording and client-side matching changes still need updated apps.

## Smart Sequence · December 16 field comparison

- [x] Current builds recognized the same two moves. With Vehicle positioning alone, both put the residential delivery before Telluride Ski & Golf Warehouse. iPhone showed RESIDENTIAL and repeated the reason. Pixel showed the street address and gave a generic explanation including a dock example. The driver wanted an eastbound approach for driver-side backing into the access road.
- [ ] Updated builds · Repeat on both phones with only Vehicle positioning. Verify the correct stop pair and the same concise explanation about easier backing or maneuvering at this delivery. No dock, assumed direction or next-stop setup. Check the residential label difference separately.

## Future idea · Live navigation · Low priority

- [ ] Consider a brighter, thicker line to the active delivery and a thinner, muted line for later stops. At the Marmot Dr approach to Ponderosa Dr, the left turn should stand out from the later path to the right. Keep the white arrow clear, draw the active line on top where paths overlap, and advance emphasis with the active stop. Compare FreightIQ orange and muted blue in day and night views. Colors undecided. Idea only.

## Navigation preview · December 16

- [x] iPhone simulator · Back to Route on the left restored the three stops. Start Navigation on the right opened guidance to Alpine Lumber. Updated tutorial captures in V3.
- [ ] Updated iPhone and Pixel builds · Check button order after opening and closing Steps, Back to Route, direct Back to Map and Start Navigation. Check larger text for wrapping.

## Home Base after the last delivery · Field test

- [x] Rob confirmed that tapping Navigate to Home Base after completing every stop displayed the Keep Route and Clear Route choices. Device unspecified.
- [ ] Verify the completed count, Cancel, Keep Route, Clear Route after guidance starts, and no prompt on an empty route on both phones.

## Review saved edits · December 16

- [x] Local UI · One collapsed card per stop, Stop Intel in header, changed values highlighted, confirmed discard only. Keep Server Version disabled without a differing populated server field. Retry Sync for unavailable comparisons. TypeScript, lint, 24 existing sync checks and isolated stale-report reproduction passed. Headless component checks passed.
- [ ] Both phones · Verify multiple stops, independent expansion, Stop Intel and return, linked edits, long names, larger text, empty contacts and real competing values. Use disposable stops for discard checks.
- [ ] Sync investigation · On weak signal, save Core Intel, add contacts and then delivery details while the first report finishes syncing. Compare temporary local report identity and server receipt. Reproduced a false conflict locally. No change to automatic retry logic. Verify genuine conflicts remain protected.
- [x] Rob reported five stops, two manually applied before the screenshots and no edits left to review afterward. Server recheck confirmed Via Ferrata contacts, parking lot and Mercantile instructions at 5:47 PM and Hatter contact at 5:48 PM. Three distinct report updates found that day. The cause and manual versus automatic resolution for each stop remain unconfirmed.
- [x] Isolated timing replay with iOS and Android storage settings, local report read, queue and database sync function. With the second edit open, acknowledging the first save before queuing the second triggered review. Keeping both edits linked succeeded. A competing update remained protected. Exact field incident unconfirmed. See the local fix below.

## Automatic report sync after an earlier save · December 16

- [x] Local code and isolated database replay. The open edit retains its original report reference even after the earlier save leaves the queue. Both save timings passed with iOS and Android storage settings. A real competing edit and missing receipt still triggered review. 72 tests passed, TypeScript passed, lint had two existing warnings in stop.tsx. No server changes.
- [ ] Updated iPhone and Pixel builds · On a disposable stop with weak service, save Core Intel, open contacts while the first save is pending, reconnect and let the first save finish before saving contacts. Add delivery details. Confirm automatic sync, all values after reopening and no false review. Repeat with both edits queued before reconnecting and with a Delivery Zone edit in between.
- [ ] Change the same report independently on a second device while the first is editing. Verify the first phone requests review and preserves both versions until a decision.
