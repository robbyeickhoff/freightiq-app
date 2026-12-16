# FreightIQ field-test changes · December 15, 2026

## Mac retest checklist

- [ ] **High priority · Navigation** — Revisit East Serapio and the eight flagged arrivals in the 50-stop report with Rob. Compare where guidance ends with the actual truck unloading spot and saved DZ. See the Mac arrival comparison below.

Start with FHE. Run one test at a time while parked. Mark each phone separately and add any failure under its test with the exact query, actual result and build. Leave untested cases open.

- [x] Dec 16 · iPhone 17 Pro Max · FreightIQ Dev 1.0.2 (7) connected to the local Metro session with the matching changes.
- [x] Dec 16 · Pixel 8 · FreightIQ Dev 1.0.2 (1) connected to the same Metro session after a cold relaunch. Initial warm launch closed with “App react context shouldn’t be created before.” Recheck warm launch separately.
- [ ] Verify the test environment includes the updated manifest address lookup before judging public-address results. Record the version here.

Dec 16 · 224 focused automated checks passed on the Mac. Phone acceptance pending. Local public geocoding changes are outside the mobile bundle. Live function version unverified.

### New matching changes · phone tests pending

Local work after morning commit `b5d2eb6`. 203 automated checks passed. These changes have not been deployed or included in the morning builds. Tests use simulated results. Live directory and map coverage still need verification.

1. **Import today's manifest.** Use the December 15 Fruita photo. Expect eight stops from nine shipments. FHE USA LLC at 1597 Cipolla Way, Fruita, CO 81521 should offer saved FHE USA on Cipolla Rd for confirmation. Check the actual pin and saved stop identity. No duplicate or silent selection.
   - [x] iPhone · Dec 16 · Dev 1.0.2 (7) · Rob confirmed the import worked and FHE was offered for review.
   - [x] iPhone · Dec 16 · Confirmation highlighted Cipolla Way versus Cipolla Rd.
   - [x] iPhone · Dec 16 · Use Saved Stop turned the status green (“Saved FreightIQ stop”).
   - [x] iPhone · Dec 16 · Rob confirmed View on Map shows FHE USA and the pin is in the correct spot.
   - [x] iPhone · Dec 16 · Dev 1.0.2 (7) · 1597 Cipolla Way, Fruita, CO with name and ZIP cleared. Rob confirmed the title changed from “Unreadable delivery” to “FHE USA” after the local fix.
   - [x] Pixel · Dec 16 · Dev 1.0.2 (1) · Rob confirmed FHE appeared as a possible saved stop match on import.
   - [x] Pixel · Dec 16 · Confirmation highlighted Cipolla Way versus Cipolla Rd.
   - [x] Pixel · Dec 16 · After Use Saved Stop, Rob confirmed the card showed FHE USA and “Saved FreightIQ stop” in green with the manifest name and ZIP blank.
   - [x] Pixel · Dec 16 · Rob confirmed View on Map showed FHE USA with the pin in the correct location.
   - [x] Pixel · Dec 16 · Rob confirmed eight stops with both Crum Electric shipments combined into one stop.
2. **Save and Find Location.** On the FHE row, keep the street, Fruita and CO. Clear the business name and ZIP. The saved stop should remain available for confirmation. Recheck Stop List before and after confirming. Verify the confirmed choice stays linked and the original shipment details survive.
   - [x] iPhone · Dec 16 · Dev 1.0.2 (7) · 1597 Cipolla Way, Fruita, CO without name or ZIP still offered FHE as a possible saved stop match.
   - [x] iPhone · Dec 16 · FHE remained a possible saved stop match after Recheck Stop List before confirmation.
   - [x] iPhone · Dec 16 · FHE stayed green after recheck without another confirmation.
   - [ ] iPhone · Verify shipment details.
   - [ ] Pixel · Dec 16 · Dev 1.0.2 (1) · FHE, 1597 Cipolla Way, Fruita, CO. With business name cleared, tapping Postal code hides the entire field behind the keyboard. Reproduced on Pixel 8. Android-only keyboard adjustment applied locally.
   - [x] Pixel 8 · Dec 16 · Verified directly on device that tapping Postal code shows the entire field, Save and find location and Cancel above the keyboard. Hide Keyboard restores the full form. 225 automated checks and TypeScript passed.
   - [x] Pixel · Dec 16 · Dev 1.0.2 (1) · Rob confirmed FHE remained a possible saved match for 1597 Cipolla Way, Fruita, CO with business name and ZIP cleared.
   - [x] Pixel · Dec 16 · FHE remained a possible saved stop match after Recheck Stop List before confirmation.
   - [x] Pixel · Dec 16 · FHE stayed green after recheck without a second confirmation.
   - [ ] Pixel · Verify shipment details.
   - [x] Pixel Dev 1.0.2 (1) · Dec 16 · Duplicate recheck progress (IMG_4156) fixed in the shared footer. Rob confirmed only one progress message appears. Six status checks, 225 automated checks and TypeScript passed.
   - [x] iPhone · Dec 16 · Rob confirmed one progress message during Recheck Stop List.
   - [x] iPhone · Dec 16 · Dev 1.0.2 (7) · FHE Edit delivery · Keyboard partly covered Postal code (05.24.27 screenshot). First fix revealed Postal code when focused, but clipped it from Business, flashed on drag and showed white corners (05.26.06 and 05.26.24). Revised iOS form uses native keyboard insets, shared State and Postal row where space allows, themed background and no drag dismissal. Rob confirmed all five fields visible with no flashing or white corners.
   - [x] Pixel · Dec 16 · Rob reported flashing and white keyboard corners on the earlier Android layout. Shared compact form and keyboard background applied locally. Business focus still partly covered both buttons at 130% font scale. Tightened Android spacing and removed duplicate bottom inset while the keyboard is open. Rob confirmed all five fields and both buttons fit with Business focused.
3. **Main Map and Route → Add Stop.** Try 1597 Cipolla Way and 1597 Cipolla Rd, then add Fruita, CO 81521. Compare All and Stops on both maps. Look for the saved stop, exact matches first, and a visible warning for differences. Try Cipola with one L. Check that a nearby unrelated address doesn't displace the right result.
   - [x] iPhone · Dec 16 · Main Map / All · FHE USA stayed first from 1597 through 1597 Cipolla Way. Saved stop and separate address result both showed 1597 Cipolla Rd with the street-type warning (05.37.43).
   - [x] iPhone · Dec 16 · Main Map / Stops · 1597 Cipolla Way kept FHE USA visible with the street-type warning.
   - [x] iPhone · Dec 16 · Main Map / Stops · 1597 Cipolla Rd kept FHE USA first and cleared the street-type warning.
   - [x] Passed on retest · iPhone Dev 1.0.2 (7) · Dec 16 · Main Map / All · 1597 Cipola Way (one L) initially returned only Cupola Way in Ohio. FHE USA missing. After the fix, Rob confirmed FHE USA ranked first.
   - [x] Passed on retest · iPhone Dev 1.0.2 (7) · Dec 16 · Main Map / All · 1597 Cipola Rd (one L) initially showed the correct public 1597 Cipolla Rd in Fruita with an address variation warning, then Chipola Rd in Alabama. Saved FHE USA missing (05.44.37). After the fix, Rob confirmed FHE USA ranked first with a variation warning.
   - Dec 16 · Local saved-stop lookup now retries by house number for eligible completed street queries after narrower matches fail. Original search bounds retained. Shared by both maps, Operations and nearby manifest searches. TypeScript and 292 automated checks passed. No deployment.
   - [x] Pixel · Dec 16 · Main Map / All · Rob confirmed FHE USA ranked first with a variation warning for 1597 Cipola Rd.
   - [x] Pixel · Dec 16 · Main Map / All · Rob confirmed FHE USA ranked first with a variation warning for 1597 Cipola Way.
   - [x] Pixel · Dec 16 · Route → Add Stop / All · Rob confirmed FHE USA ranked first with a variation warning for 1597 Cipola Way.
   - [x] iPhone · Dec 16 · Route → Add Stop / All · FHE USA first with a variation warning for 1597 Cipola Way.
   - [ ] Both phones · Add Stop · FHE disappeared at 1597 cipola after appearing through 1597 cipol. Public Fruita address remained. Local shared lookup now checks spelling before the street type is complete. 293 checks and TypeScript passed. Pending Pixel Add Stop, iPhone Add Stop Rd, and both Main Map typing checks.
   - [x] iPhone · Dec 16 · Add Stop / All · FHE stayed visible through 1597 cipola way and backspacing to 1597 cipol.
   - [ ] Pixel · Verify exact matching results separately.
   - [ ] iPhone
   - [ ] Pixel
4. **Scarlet Drive versus Street.** Check Crum Electric at 726 and Bishop Lifting Products at 722, Grand Junction, CO 81505. Test import and both maps. A Street result for Drive should be reviewable. The two Crum shipments belong together. Bishop stays separate. Leave the other Scarlet businesses alone. Record whether the two stops have been recreated before testing, since that changes which results to expect.
   - [ ] iPhone
   - [ ] Pixel
5. **Review uncertain matches.** With a known test stop, try a missing direction, missing suite, one street typo, another business name, a different city with matching ZIP, then a different ZIP with matching city. Check that plausible choices require confirmation. Check that conflicting explicit suites, opposite directions and different building numbers never link automatically.
   - [ ] iPhone
   - [ ] Pixel
6. **Saved stop without a map result.** With the FreightIQ directory online, use a known saved address the map provider misses. Verify the saved choice still appears. If a provider miss cannot be reproduced, leave this open. Airplane mode also disables the directory.
   - [ ] iPhone
   - [ ] Pixel

### Morning changes · regression checks on the next build

These were exercised earlier. The boxes below track a fresh check after the matching changes.

- On both maps, type and backspace through 136 Country Club Drive, Telluride, CO 81435. Watch cl, clu, club, d, dri and partial ZIPs. The Peaks Resort and Spa in Mountain Village should stay discoverable. Check the town difference before confirming in import.
  - [ ] iPhone
  - [ ] Pixel
- Today's Route opens with stop cards collapsed. Home Base is compact. Import Manifest and Download Offline remain directly accessible. Back to Route returns from import.
  - [ ] iPhone
  - [ ] Pixel
- With a disposable test route, check Home Base Cancel and Keep Route. Add a Stop during navigation, finish the pickup, and verify the kept route remains separate. Repeat with Clear Route and verify ending navigation leaves the route empty. Never clear a working route for this test.
  - [ ] iPhone
  - [ ] Pixel

### Field observations to follow up

- **Second manifest · Inland Truck Parts, 2192 H Rd** — Local fix tested with “INLAND TRUCK PARTS COMPANY - G” and “INLAND TRUCK PARTS % DRIVETRAI”. Use the second route photo with the updated build. No manual Merge or Recheck should be needed.
  - [ ] iPhone — Confirm row 5 first. Six stops should remain. Confirm row 6 and expect five stops, with Inland in position 5 showing “2 shipments combined · 1 stop” and “Address located”. Check both shipment records and the existing Power Equipment pair.
  - [ ] Pixel — Confirm row 6 first, then row 5. Verify the same result. Reopen the import, split Inland, and reconfirm both addresses. The manual split should stick.
  - [ ] Verify different businesses or different suites at one address stay separate.

- **Smart Sequence in Grand Junction.** The first four stops stayed in order. Nextran moved 7 → 5, then the S Road delivery moved 8 → 7 ahead of FHE. Better road flow, right turns and a better return to Home Base with FHE last.
- **Second Grand Junction route** — Driver accepted the suggested order with zero corrections. Driver reports best results with Start at Home Base and First Stop selected.
- [ ] Replay the same stops with the same finish and start at Home Base. Compare using a fixed first delivery with letting FreightIQ choose it. Record changes needed, backtracking, miles and time.
- [x] Removed only the incorrect 12:03:24 Mountain time report. Verified the Nextran report, seven other reports and all shared preferences were unchanged. Eight reports passed location and order consistency checks, including both flow candidates and the same-area manual order. Older reports lack an independent final route for checking driver intent.
- [x] **Overlapping moves · local tests** — Verified all 29,136 sequences of two and three moves on five stops and four moves on four stops. Checked missing, reversed, duplicate and incorrectly attributed changes. Also tested a 25-stop drag and reopening saved rules in test storage.
- [ ] **Both phones · same stop number** — Start A B C D E. Move D before B, C before D, then E before D. Finish A C E D B. Check D still appears as fourth with D before B. Reject any D before C draft. Check that going back after handling one decision leaves the others available. Repeat by tapping instead of dragging.
- [ ] **Pixel before retesting** — Inspect My Routing Rules for an existing S Road before Nextran rule. Disable it if confirmed wrong. The shared cleanup cannot change phone-only rules.
- [ ] **Both phones on the updated build** — Starting from Co-op → FHE → Nextran → S Road, make both moves. Expect Nextran → Co-op → FHE for the first draft and S Road before FHE for the second. Verify the saved personal order, repeat with tap moves, undo a move and check that no reversed rule is offered. Avoid sending test submissions into shared learning.
- **Vehicle positioning.** Recheck after moving a stop in Smart Sequence. Confirm whether Save for Me and Draft a Rule are available and reachable. The earlier Mountain Lodge screenshot showed only Skip. Fix status unverified.
- **225 E Serapio Dr, Telluride.** Navigation investigation deferred. The pin appeared correct but the preview ended on Basque Blvd. Compare the last steps against the supplied Apple Maps screenshot showing Albert J Rd, E Serapio Dr and a final sharp left. Check preview and actual guidance separately.
- **Address preview card.** Review Create Stop, Navigate and Add to Route against the current button style. Design update pending.

## Pixel report · Nextran Truck Centers

The Pixel showed “A rule draft is unavailable for this move” after Nextran moved from 7 to 5 with Better road flow and Right-turn advantage. The exact cause of the failed request is unknown. Both platforms share this screen. The local fix uses the selected reasons as editable wording for eligible moves if generated wording is unavailable. The normal order checks and driver confirmation still apply. One-time reasons alone should never create a fallback rule.

- [ ] Pixel — Repeat Nextran 7 → 5 with the second move 8 → 7. Check that only Nextran's move is explained. Edit the draft, tap Save for Me, and verify the saved order in My Routing Rules on this phone.
- [ ] iPhone — Repeat with the same order and reasons. Check normal generated wording, editing and saving.
- [ ] Both phones — After loading the reason screen, test losing the connection before Draft a Rule. Check the two reasons and editable order remain available. Check Today Only without saving or sharing. Try Again should retain selections when no draft is available.
- [ ] Revisit Vehicle positioning on Mountain Lodge. The wording fallback covers this reason. Check button visibility separately.

## Mac arrival comparison · experiment only

The standalone tool lives in tests/arrival-lab. It compares Mapbox traffic-aware routes with a candidate approach. It does not run the native phone navigation SDK, write a DZ, change a route or verify truck access. Test thresholds are exploratory. Use the same approach and test a start already on the delivery street. Confirm the endpoint visually with Rob before considering any change to navigation.

- [x] Reproduce Basque versus East Serapio from three origins. Compare the final stretch to the supplied Apple screenshot.
- [x] Check Country Club, Raptor, both Scarlet addresses and Cipolla. Cipolla Way needed an address check. Test Cipolla Road separately.
- [ ] Compare more known good side-road deliveries, warehouses and long driveways. Include places where the correct receiving road differs from the postal address.

- [x] Run 50 distinct saved stops including 21 residential or build-related stops. All returned routes. Eight ended at least 100 m from the pin, seven of those residential. Recheck 11 cases from a second origin. Fresh residential lookups matched 17 of 21 initially and three more with input variations.
- [ ] Review cases 2, 3, 6 and 14 in the private Mac arrival report against actual truck access and saved DZs. The only alternate still ended 421 m from the DZ. No automatic switching or live changes.

## Home Base after the last stop · local change

- [ ] iPhone — Complete every stop on a disposable route. From Today’s Route, choose Navigate to Home Base. Check the completed count, Cancel, then Keep Route. Verify completed stops remain. Repeat with Clear Route and verify stops clear only once guidance starts. With an empty route, verify no prompt.
- [ ] Pixel — Repeat the completed and empty route checks. Verify one completed stop uses singular wording. Check the unfinished route prompt still shows the remaining count and Home Base from main map search still skips this prompt.
