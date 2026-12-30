# December 21 · FreightIQ field checks

Keep today’s working route intact. Use a separate test import when parked. Record the build number and result for each phone as checks are completed.

## December 30 · Guided manifest review and Smart Sequence

- [x] Local validation passed all 1,050 tests, type checking and lint. New tests cover eligibility and status, business and unit warnings, stale matches, guided advance, import gates, duplicate counts and one-time setup. Inspected sample light and dark phone-width web renders. Native acceptance is pending.
- [ ] iPhone and Android separately, with System appearance in light and dark and larger text. Have a first-time driver import a multi-page manifest without help. Record where they hesitate. Check progress, ready count and first action without scrolling.
- [ ] Tap Review Stops. Check the first unresolved row opens, failed saves and cancelled choices stay put, and confirmed or excluded stops advance. Confirm manual expansion exits guidance. Try edit, merge, split, restore and reopening a draft.
- [ ] Check green saved and address-only stops, highlighted confirmations and red missing addresses. Compare a shared address with different business names, missing or conflicting suites, street type, direction and town. Keep the manifest name with Use Address Only. Check that changing a saved stop cannot silently confirm it.
- [ ] Missing deliveries, unreadable or partial photos and unfinished reads must block both add actions. Verify each flagged page against the list. Check for all shipments after completion and no unexpected duplicate stops.
- [ ] Try both add options, append and confirmed replacement. Check stale and active routes, single-stop and over-limit imports. Direct setup opens once for an eligible route. Cancel retains the imported order. Optimization requires a tap and changes require approval. Confirm usage counts and manual ordering still work.
- [ ] Apply Smart Sequence, then check Ready and start a separate test route. Confirm only the last applied starting mode carries over for the same driver with Home Base. Never carry over first or last delivery choices between routes or drivers.

## December 30 · Delivery Zone and saved Intel sync

- [x] Local database test reproduced the rejected first pin on another driver's visible stop. Retrying the original edit after the change saved the pin and three linked report edits with four receipts and one report. Replay and rollback passed. Existing and partial pins, hidden or removed stops, invalid pins and ineligible accounts stayed protected.
- [x] Automated iOS and Android queue tests covered existing and new saved edits, restarts, report order, conflicts, retry and discard isolation. All 1,042 tests passed, including four database release safeguards. Type and lint checks passed.
- [x] Production activated December 30 (eea5888). Verified completed backup and single-change preview. Live function matched GitHub, access grants were unchanged, and all 674 stops, 666 reports and 181 sync receipts matched before and after. 121 versions checked, zero pending. Home Depot’s zone was still empty.
- [ ] Home Depot recovery on the existing Android app. After activation, recheck that the zone is empty. Leave app data intact. With a connection, tap Retry Sync once and leave FreightIQ open. Confirm all four edits clear and verify the pin, Dock, 53-foot fit, delivery details and approach notes on the server. If blocked, keep all edits and capture the message.
- [x] Saved edits appearance. Rendered the shared screen with a sample blocked pin in light and dark system modes at phone width. Verified readable pin wording and separate Retry Sync and discard actions. All 1,044 tests passed, including both theme checks. These previews used React Native Web.
- [ ] On iPhone and Android, select System under Appearance and switch the phone between light and dark while Saved edits is open. Verify the screen follows the change, explicit Light and Dark settings still work, and long edits and buttons remain readable with large text.
- [ ] iPhone and Android separately on updated apps. Queue a pin and Intel offline, then have another authorized driver set the pin first. Reconnect and confirm only the pin stays paused, the report syncs once and the existing pin remains. Reopen and verify plain pin wording, no coordinates, no unavailable server action and Cancel retains edits. Confirm an empty zone still accepts a first pin.

## December 30 · iPhone 120 and Interstate business loops

- [x] Owner installed TestFlight 1.0.2 (120). Grand Junction import worked after a manual address correction. Smart Sequence ran, the owner adjusted one stop and the draft showed CED → QED → Johnstone Supply. Saving and submitting the rule were not verified.
- [x] Build 120 field issue · Three combined shipments showed no match for 2135 I 70 Business Loop. Search found TelTech Communications at 2135 I-70BL. Editing the address restored the match. Only one shipment listed Suite 6. A manual merge can independently clear suggestions when suite details differ.
- [x] Local regression · Reproduced the spelling mismatch before the fix. Shared iOS/Android tests now cover the saved pin, address-only choice, suite review, conflicting suites and separation from the main Interstate. All 1,035 tests passed, zero skipped. TypeScript and targeted lint passed. No live provider test or deployment.
- [ ] iPhone with fix · Run the checks below on a separate import and record the build. Build 120 predates the fix.
- [ ] Pixel with fix · Repeat the same checks and record the build.

Before merging, check that TelTech Communications at 2135 I 70 Business Loop Ste 6 offers the saved I-70BL pin without editing and flags the missing suite for review. Confirm TelTech Group Crossings keeps the address-only choice and never silently inherits Communications Intel. Verify different explicit suites and plain I-70 cannot select the loop pin automatically. If manually merging the three shipments, confirm the combined delivery requires review and all three shipment records remain.

## Apple 119 and Pixel 86

December 29 · Use this pass for the new signed builds. Earlier results below retain their actual build numbers. A Dev pass or simulation does not establish acceptance on 119 or 86. Record device, OS, build, time and outcome. Complete the work route before changing accounts or permissions. Protect unsynced work and offline downloads.

### December 29 · Apple 1.0.2 preparation after build 119

- [x] App Store Connect showed 1.0.2 in Prepare for Submission with manual release selected. Entered the description, monthly limits, promotional text, keywords and What's New. Save returned disabled with matching field values. Reopened after sign-in and confirmed the saved listing, including both monthly limits. No submission or new build.
- [x] December 29 · Published all nine privacy changes. Verified all 16 types on the public [US](https://apps.apple.com/us/app/freightiq/id6760375145) and [Canadian](https://apps.apple.com/ca/app/freightiq/id6760375145) pages at 22:01 UTC after both refreshed. App functionality includes 13 linked types and three unlinked types. All eight Analytics entries appeared under Data Not Linked to You. No tracking declared. Version 1.0.2 remained in Prepare for Submission.
- [x] Review access · Active Apple reviewer has confirmed email, password set, profile, no verified MFA and a Dec 29 sign-in. Both Telluride sample stops are visible. The repository's reviewer isolation transaction passed and rolled back for both active store reviewers, including offline contributions, reports, votes, road sections and Operations.
- [x] Replaced the inherited November App Review notes in 1.0.2 and verified the full text after reloading. The four contact fields matched TestFlight. Manual release remained selected.
- [x] December 29 · Active Apple reviewer username matches TestFlight and the 1.0.2 draft. The earlier mismatch came from a hidden field. The previous reviewer remains blocked. Both sets of reviewer notes direct Apple to password sign-in.
- [x] December 29 · The Apple reviewer password from Keychain passed production password sign-in and account verification through the FreightIQ authentication service. Closed the isolated test session. The owner then signed in manually on the 13-inch iPad simulator. Verified the map loaded and remained signed in through landscape and back to portrait.
- [ ] Verify the saved password through the app immediately before submission and open the sample stops. Never delete the review account.
- [x] Account deletion · Active v12 matches the repository. Checked live deletion relationships and locally simulated four partial failures followed by successful retries (profile image, entrance photo, stop cleanup and login deletion). No real account deleted. End-to-end cleanup, sign-out and failed subsequent login still need a disposable account.
- [x] Server · Both shared-text triggers are enabled. Prior production checks accepted normal driver language and rejected threats and scam links. The 40 focused moderation, offline sync and account-switch tests passed with no skips. All 120 migration versions matched in the read-only deployment check.
- [ ] Membership · Dec 27 conversion authorization is the latest message found in Apple case 30000014618062. US and Canadian listings still show an individual seller. Check for Apple confirmation and verify signing availability before the next build.

### Device and listing checks

- [x] [Mac audit and reviewer drafts](AppleAppStoreReleaseAudit.md#mac-evidence) · Signed 119 compared with 115. All 17 privacy files unchanged. Camera and library wording updated, microphone key removed. Apple agreement, store page, live privacy label, reviewer configuration and server checks recorded. Focused rerun passed 81/81 including database checks.
- [x] Prior evidence · 118 driver approved the compass in both modes, address-only selection without unrelated Intel, photo review and nine ready stops from ten shipments. Both Dev phones resumed guidance after lock without a duplicate start. AI usage for import, sequencing, rerun and draft was verified on both Dev accounts. Simulated Home Base return passed at different levels on each phone.
- [x] December 29 · Superseded the rejected staged screenshot set. Rebuilt the Release simulator app from 2ebc278 with the 119 navigation and 3D Yard configuration. Verified the installed app bundle on both simulators. Used a copy of the iPhone 17 Pro Max tutorial simulator and the signed-in FreightIQ Training account. Used normal search and taps to add Alpine Lumber, Franz Klammer Lodge and Parcel & Print. Confirmed Clear Route is fully visible with three stops. Captured Intel, satellite Delivery Zone, the calculated order, route preview and simulated guidance. The practice manifest read 11 stops. Both bottom actions were visible. Checked eight original iPhone captures and rendered PDF pages. Verified the iCloud Drive copy on the Mac.
- [x] December 29 · Owner accepted pages 1–7 and the revised page 8. Removed the preview sheet’s 18-point overlap after 119. Verified the revised Release simulator app on iPhone 17 Pro Max through Today’s Route → Start Route → Keep Off. Apple Maps and Legal, all three pins, Steps and both bottom buttons visible. All 1,023 tests, type check and focused lint passed. Pages 1–7 rendered identically in the revised PDF.
- [ ] Next signed iPhone build · Check the Apple Maps credit and controls with one and multiple route choices. Check 3D Yard on hardware separately because simulator imagery was blurry. The three-stop screenshot does not establish whether longer lists clip Clear Route on devices.
- [x] Mac rerun · 1,027 passed, zero skipped with the local database and both Home Base arrival checks enabled. Type check passed. This includes monthly limits and exempt accounts. Physical acceptance is separate.
- [x] Prepared eight approved originals in Desktop → FreightIQ 119 - Store Review → 1.0.2 - iPhone - requires preview fix. Verified exact file matches, 1320 × 2868 and every pixel fully opaque. Only the revised preview is included. No upload.
- [x] Installed the existing revised simulator app on the 13-inch iPad simulator. Its executable and JavaScript match the revised iPhone simulator app byte for byte. Confirmed Welcome back.
- [x] December 30 · 13-inch iPad simulator, Apple reviewer. Search and Route initially ignored XCTest taps after sign-in. A second empty full-screen window was present. Cause unconfirmed. Reopening the installed app preserved the session and restored input. Used XCTest test-without-building.
- [x] Searched for Colorado Custom Firepits and Alpine Lumber Company in Telluride, opened pins, Quick Intel and both satellite Delivery Zones. Opened Firepits Driver Reports and Report an Issue and saw the report/block option. Confirmed Settings lists Privacy Policy, Blocked Contributors and Delete Account. No reports, blocks or account changes.
- [x] Added both stops to an empty route. Estimates loaded with a simulated Telluride location. Kept Driving Alerts off. Checked numbered preview, unobscured Apple Maps credit and both buttons. Started Mapbox navigation, saw west heading, speed limit and expanded turns continuing past the orange Next Stop divider. End Navigation returned to both stops.
- [x] Sample manifest · Read Manifest showed the full-page OpenAI notice. Cancel kept Page 1 awaiting scan. Removed only the test draft and test route, verified the empty route and returned to Map. Cleared simulated location. No AI scan or Smart Sequence run in this walkthrough.
- [x] Five reviewer-session originals in Desktop → FreightIQ 119 - Store Review → iPad - owner review. Verified 2064 × 2752, opaque, byte-identical copies and all five rendered pages of FreightIQ - iPad Review.pdf. Verified the local iCloud Drive copy. No separate Training login used.
- [ ] December 30 · Fresh Apple reviewer login on iPad (A16), iPadOS 26.5. **Failed automated check** in the same running app before relaunch. Search did not focus, Route did not open and map drag did not pan. UIKit logged all three gestures going to UITextEffectsWindow instead of the app window. Owner reproduced the failure manually. At 05:24–05:25, A16 manual taps went to UITextEffectsWindow while taps on the working 13-inch simulator reached UIWindow. Both ran iPadOS 26.5 with identical executable and JavaScript bundle. The 13-inch app had already been reopened. Physical iPad behavior and the trigger remain open.
- [x] December 30 · Identified the tap blocker. Both iPadOS 26.5 simulators logged “Keyboard cannot present view controllers” for UIKeyboardHiddenViewController_Save after the password-saving service ended (13-inch Dec 29 21:15:11, A16 Dec 30 05:21:22 MST). A16 hit tests at Search and Route reached SFPasswordSavingRemoteViewController. On the reopened 13-inch simulator the password controller was absent and the overlay returned no hit at Search.
- [x] December 30 · Physical iPhone, FreightIQ Dev 1.0.2 (7). Owner signed out and back in. Apple’s Save Password prompt appeared. Before relaunch, Search opened the keyboard and accepted typing, Today’s Route opened normally and the map panned. The freeze did not reproduce.
- [x] December 30 · Compared first sign-in logs on both iPadOS 26.5 simulators. The map calls `locate(false)` on focus and requests permission when undecided. On the 13-inch and A16 respectively, location access was requested 28 ms and 27 ms after Apple started preparing Save Password. Both displayed the location alert before Apple logged the password presentation failure. The overlap is confirmed. Causation and physical iPad impact remain open.
- [x] December 30 · FreightIQ Login Lab (fresh A16, iPadOS 26.5, same app and reviewer, location already denied). No location prompt logged. Save Password appeared and stayed visible after the owner's Not Now attempts. Apple's password service registered two touches. One XCTest tap on Not Now dismissed it. In the same process without relaunch, map pan moved Denver, Search showed filters and Today's Route opened. The same keyboard presentation warning occurred here, so that warning alone does not identify a lockup.
- [x] December 30 · Both blocked sign-ins ended Apple's password service with a host session error before the driver answered the location prompt. Login Lab did not show that immediate error. Verified matching executable and JavaScript hashes on all four simulator installations.
- [x] December 30 · Login Lab, same process after Save Password closed. Reset only simulated FreightIQ location permission. Opened Map from Route, saw the location prompt and chose Don’t Allow. Today’s Route opened, the map panned and typing Nucla returned search results. This tests separate prompts, not an app fix.
- [x] December 30 · Location Lab, clean A16 with location allowed before sign-in. Same reviewer and permission outcome as the two blocked runs. No competing location prompt or immediate password service failure. Same keyboard warning. XCTest dismissed Save Password with Not Now. Pan, Nucla search results and Today’s Route passed without relaunch (PID 3746). Both overlapping runs failed and both preconfigured runs passed after automated dismissal. Strong evidence for a prompt timing issue on these simulators. Manual dismissal and fresh physical-device sign-in remain unverified.
- [x] December 30 · Local Apple map change. Opening or resuming the map checks existing permission silently. The new iOS test failed before the fix (two requests) and passed after (zero until Center). All 30 focused location, map and search tests, type check and targeted lint passed. Android's first map request and explicit navigation requests remain covered. Simulator-only bundle verified on both fresh iPads.
- [x] FreightIQ Check A16 · Fresh sign-in with permission undecided. Save Password appeared alone, XCTest dismissed Not Now, the map panned and Nucla results loaded. Opening Today’s Route triggered location access 28 seconds after the password request. XCTest declined, Center gave Settings guidance, and Route remained responsive without relaunch.
- [x] Pre-fix investigation · Opening even an empty Route tab requested location if undecided. Reproduced after resetting simulated permission. Debugger traced this to the offline coverage check initializing FreightIQOfflineRoute and FreightIQNavigationLocationInput in native-navigation/FreightIQNavigation.swift. Separate from the initial Map focus fix.
- [x] Check A16 · With location allowed via simulator settings, reopening centered automatically on simulated Grand Junction.
- [x] FreightIQ Check Pro · Clean 13-inch iPad. Save Password appeared by itself, XCTest dismissed Not Now, and the map showed Denver before permission. Tapping Center opened the location prompt 25 seconds after the password request.
- [x] Check Pro · After the owner selected Allow While Using App the map centered on simulated Grand Junction. Pan, Nucla search results and Today’s Route worked in the original process without relaunch. Both fresh simulator logins passed with the local fix. Physical devices and signed release pending.
- [x] December 30 · Apple onboarding update, local only. Existing second welcome page offers Use My Location or Skip. Permission settles before sign-in. Skip, denial and an unavailable request still lead to sign-in. Map focus stays silent and the offline coverage initializer no longer asks for location. Android retains Get Started. Focused tests 33/33, broader tests 245 passed, 2 skipped (PGlite and Kotlin), type check and targeted lint passed.
- [x] Fresh simulator Dev installs · Check A16 reached sign-in via Skip without asking for location. Check Pro showed Apple’s location prompt only after Use My Location and advanced after Allow While Using App. Login Lab A16 reached sign-in after Don’t Allow. No simulated permission overrides used for these Dev installs.
- [x] Updated Dev A16 · Skipped location during setup. After reviewer sign-in, XCTest dismissed Save Password with Not Now. Denver fallback, empty Today’s Route, return to Map, pan and Nucla results all worked without a location request. Center triggered the first prompt. Allow While Using App centered on simulated Grand Junction. No relaunch.
- [x] Updated Dev Pro · Allowed location during onboarding. After reviewer sign-in, XCTest dismissed Save Password with Not Now. Automatic Grand Junction centering, pan, Nucla search results and empty Today’s Route passed without another permission prompt or relaunch.
- [x] December 30 · Physical iPhone 17 Pro Max, reinstalled Dev 1.0.2 (7). Initial connection to the development server failed before onboarding. After relaunch, the owner selected Use My Location and Allow While Using App before reviewer sign-in. Manually dismissed Save Password with Not Now. Map centered on actual location, pan worked, Nucla opened the keyboard and returned results, and Today’s Route opened without freezing or asking again. No restart after sign-in. Skip and Don’t Allow remain untested on hardware.
- [ ] Signed Apple candidate · Verify Allow, Skip and Don’t Allow on clean installs, including a manual Save Password dismissal. Check location recovery, an offline route download and live navigation startup on hardware.
- [ ] Check manual Not Now dismissal with location undecided on a clean device. Both simulator checks above used automated taps. Verify immediate Search, Route and pan without relaunch.
- [ ] Recheck a fresh password sign-in on a physical iPad with AutoFill enabled. Record whether the Save Password prompt appears. Immediately test Search, Route and map pan before restarting. A resumed session does not cover this case.
- [ ] Next signed candidate · Test Search and Route immediately after fresh sign-in before relaunch, then repeat with normal location access. Check for a stalled map or estimates. Compare both approved sets against the signed version before upload.
- [x] December 30 · Owner approved all five iPad screenshots, bringing the approved selection to eight iPhone and five iPad originals. No upload.
- [x] December 29 · Saved Shared Location Yes and Dating and Relationships No. Reopened App Information and verified both answers. Calculated rating remained 13+.
- [ ] Owner review · Review listing copy, compare selected screens with the signed app and verify the final listing after upload.
- [x] Local only · 1,023 tests passed, zero skipped. Isolated database tests covered the four shared report fields and Operations, including edits, unchanged historical text, rollback, allowed delivery wording, targeted abuse, threats and scam links. Offline replay was rejected without a receipt. Queue tests retained the draft for review and let another stop sync.
- [ ] On devices with controlled test accounts · Confirm ordinary Intel, check-in instructions, road alerts and access-code warnings still work. Confirm a blocked submission stays out of public views. Check the correction message and successful resubmission in both apps.
- [ ] Offline on each phone · Reconnect with a rejected test report and another stop waiting. Confirm the draft remains available, the other stop syncs and correction or discard clears the pending item without duplication. Record whether the generic review message is sufficient.
- [ ] Before submission · Verify deletion and review access, align Apple privacy declarations and review the remaining [submission gates](AppleAppStoreReleaseAudit.md#13-final-submission-gate). No approval to publish implied.

### During ordinary use

| Check | iPhone 119 | Pixel 86 |
| --- | --- | --- |
| Confirmed iPhone production 119 on December 30 via device inventory. Confirm Pixel build. Reopen after update, lock, switch apps and reconnect. Correct stop and next stop remain. No unexpected login or blank screen. | Pending | Pending |
| Search for Colorado Custom Firepits and reopen via Recents. Pin visible first, tap opens its Intel. Verify 995 Main St, Nucla, CO 81424 and original address pin. | Pending | Pending |
| Check compass at low speed and across north, both map modes, speed sign, turn card and Next Stop. Pixel should show SPEED above LIMIT. | Pending | Pending |
| Real Home Base arrival. Driver report, installed build numbers unconfirmed. | Passed on iPhone | Passed on Pixel without lockup |
| Verify weak signal, rerouting, empty Route and Map → Route responsiveness after arrival. | Pending | Pending |

### At home with a test route

| Check | iPhone 119 | Pixel 86 |
| --- | --- | --- |
| Upgrade first. Separately test clean startup with safe test data, sign-up, sign-in, password reset, sign-out and restored sessions. No unexpected network, motion, microphone or Dev prompts. | Pending | Pending |
| Use fictional pages. Deny camera, choose an image, then grant camera. Cancel consent and reopen. Check no upload or usage on cancel. Agree once, verify unread pages, R0 removal, same-address businesses and merged shipments. | Pending | Pending |
| Deny and restore location. Check optional alerts, lock, notification, expiry and stopping while guidance continues. Check map telemetry choice, privacy link and navigation provider handoff. | Pending | Pending |
| Edit Home Base, set first and last deliveries, sequence and apply. Verify order. Submit a private test rule with a dedicated account. Interrupt confirmation, reconnect and verify one receipt, preserved order and no public guidance. | Pending | Pending |
| Regular free account · Check first navigation notice, three separate imports and three distinct sequences, reruns, cancellation, fourth-use limits, offline retry and manual edits. Cross-device last-use case below. | Pending | Pending |
| Early tester · Fourth distinct use succeeds. Switch accounts and check no bleed of drafts, Intel, Recents, rules or Home Base. Verify counters and no double-count on resume. | Pending | Pending |
| Store reviewer · Follow the appropriate password walkthrough. Check remote stop search, Delivery Zone, Driver Reports, Add to Route and preview. Confirm a test contribution stays private through refresh and offline sync from a separate driver session. | Pending | Pending |
| Controlled test content · Report, block, unblock and check moderation. Use only a dedicated disposable account for permanent deletion. Check private data, attribution, old session and sign-in afterward. Never delete the reviewer or working account. | Pending | Pending |

The Apple decision uses the iPhone candidate and applicable shared tests. Record Android separately. Retain the detailed cases below, including tests that require a controlled network or local month rollover.

## December 29 · Manifest carrier code

- [x] Reader version 27 active. All seven deployed files matched local source. Sign-in enforcement verified (401). All 17 reader tests passed, including simulated repeated and single-row R0 results. The clean Pixel retry preceded activation.

- [x] iPhone 118 after activation · No R0 prefixes appeared in the reviewed names. The number in ELENA 3760 LEVIN remained. Page 1 showed 9 shipments and page 2 showed 1. Both Christy Sports shipments combined into one stop, leaving 9 stops ready to add.
- [ ] iPhone · Check leading zeros in PRO numbers, raw names before matching and preservation of existing drafts and routes.
- [ ] Pixel · Repeat after activation with a multi-row page and single-row continuation. Check R0 before matching, numbers in names, PRO leading zeros, addresses, counts, combined shipments and existing drafts and routes.

## December 29 · Map Recents

- [x] iPhone 118 · Reopening the Nucla address returned to its pin. Colorado Custom Firepits opened the correct Intel from Recents, but the automatic card obscured the pin.
- [ ] Updated iPhone and Pixel · From both saved-stop search and Recents, confirm the map centers on the marker with Intel closed. Tap the marker to open the correct Intel. Repeat with the stop layer on and off, including a clustered location. Check Add Stop and route previews still open directly.

| Check on an updated build | iPhone | Pixel |
| --- | --- | --- |
| Select a street address on Map and reopen search under All. | Passed on 118. The Nucla address appeared with the pin icon and Address label. | Pending |
| Confirm Recents shows “995 Main St, Nucla, CO 81424” for an address and uses the same format beneath saved business names. Reopen the original pin. | Failed on 118. Local fix passed automated checks. Retest on next build. | Pending |
| Check Map and Add Stop. Confirm only All, Stops, Cities and Drivers appear and try a search in each. Typing without choosing a result adds nothing. | 118 showed all four filters on Map. Searches, typing only and Add Stop pending. | Pending |
| Open a street address and a saved business at the same address. Under All, check the pin and truck icons. Reopen the address and confirm the original map pin without business Intel. Reopen the saved stop and tap its pin to check Intel. | Pending | Pending |
| Stops shows only saved entries. Cities and Drivers hide Recents. Reopen an item to move it to the top without duplication. The 11th distinct location replaces the oldest. | Pending | Pending |
| Switch apps and return with the session still running. Check the list survives. Check account separation and Clear. Add an entry, fully close FreightIQ and reopen to confirm an empty list. | Pending | Pending |

## December 29 · Import review actions

| Check on an updated build | iPhone | Pixel |
| --- | --- | --- |
| Expand Your Manifest & Privacy under the title before adding photos and during review. Check all details. Cancel upload consent and confirm no upload starts. | 118 confirmed placement under the title during review. Expansion, initial placement and consent cancellation pending. | Pending |
| Check the introductory tip on a fresh import. During review, photos come first with the gold-outline Add Manifest Photos below. Open a thumbnail and cancel photo removal. | 118 confirmed photos above the stop list with the outlined Add Manifest Photos below the photos. Fresh tip and thumbnail checks pending. | Pending |
| Check page number, 1 shipment and multiple shipments beside thumbnails at normal and large text sizes. Confirm Page read for complete scans and red Unable to read photo with recovery instructions for unreadable ones. | 118 showed both shipment counts beside thumbnails and green Page read on page 2. Large text and unreadable photo pending. | Pending |
| For amber Review required, cancel the centered orange Verify This Page confirmation. The page must still need review. Confirm, reopen Photos and check green Page verified. | 118 showed amber Review required and centered orange Verify This Page. Review completed. Cancel and reopened status pending. | Pending |
| Check the top summary for 9 stops and 1 photo needing review, multiple photos, simultaneous stop issues, excluded stops and a scan in progress. Ready to add appears only after required checks pass with stops selected. | 118 showed 10 stops, 1 flagged photo and 6 stop issues initially, then 9 stops and 1 flagged photo after matching. Exclusions and scan in progress pending. | Pending |
| A partial scan identifies the page above the gold-outline Review Photos button. Open it, compare deliveries and verify the page. Add stays disabled until all required checks pass. | Passed on 118. Page 1 identified. Add stayed disabled until review finished. | Pending |
| Unreadable and unread pages give different instructions. When several pages need review, resolving one updates the next page number. | Pending | Pending |
| With photo and stop issues together, photo guidance comes first. After review, confirm the first stop number needing attention. Recheck Stop List appears only for stops eligible for another lookup. | Pending | Pending |
| Confirm the ready count for one, several and excluded stops. With no stops selected, Add stays disabled. When ready, only the filled orange Add to Today’s Route and red-outline Remove Import remain at the bottom. | 118 showed 9 ready with orange Add and separated red-outline Remove. Single, excluded and zero selections pending. | Pending |
| At normal and large text sizes, check centered instructions, readable labels and twice the usual gap above Remove Import. It scrolls with the list. Cancel removal and check that the draft stays intact. | 118 driver approved the centered instructions, spacing and buttons. Large text, scrolling and cancel removal pending. | Pending |

## December 29 · Different businesses at one address

Reported on iPhone 117. The fix requires updated builds. Run each check separately.

| Check | iPhone | Pixel |
| --- | --- | --- |
| Gold Mountain Gallery at 135 W Colorado Ave shows Tribe Interior Design and Address match when the map returns that address. Neither is preselected. | 118 offered both choices. Driver chose Address match. Initial selection state unconfirmed. | Pending |
| Choose Address match, reopen the draft and add to Today’s Route. Verify the gallery name and location, with no Tribe Stop Intel attached. | 118 confirmed the gallery on Today’s Route without Tribe Intel. Separate draft reload pending. | Pending |
| With no map result and one exact saved address, select Use location only. Confirm the saved pin is used without linking its business or changing the saved record. | Pending | Pending |
| 300 Mahoney Dr keeps its address option and the saved stop's direction and unit warning. Without a map result, do not offer the mismatched unit as an exact pin. | 118 showed Address located. Unit warning and missing map result pending. | Pending |
| A single matching business and address still resolves normally. | 118 showed saved matches including Telluride Ski and Golf and Mountain Village. Automatic selection pending. | Pending |

## Live navigation display · Both phones in progress

- [x] December 29 · iPhone 117 field feedback. Driver approved the inset speed limit sign.
- [x] Larger compass · Local unsigned iOS build and Android debug Kotlin compilation passed. Direction helpers passed all eight headings, boundaries, wraparound and invalid or low-speed readings.
- [x] December 29 · iPhone 118. Driver approved the larger compass appearance and reported normal operation during live navigation.
- [x] iPhone 118 · Driver verified direction letters and red north indicator in both map modes.
- [ ] iPhone · Verify north crossing and low-speed behavior in step 2 below.
- [ ] Updated Pixel · Driver photo showed a wide single-line speed sign and arrow control. Check stacked SPEED and LIMIT, bold speed limit, inset rim and the new compass in live navigation. Confirm large text does not clip the sign.
- [ ] Updated Pixel · Check the new compass against step 2 below.

- [x] Local iOS build and Android Kotlin compilation passed. Both compass helpers passed all eight directions, half-sector boundaries, north wraparound, invalid fixes and low speeds.
- [x] December 29 · iPhone Dev 1.0.2 (7). GJ preview and live guidance opened. The 05:27 screenshot shows the amber pin and NEXT STOP label with the full address in white on navy between the arrival card and the next turn. No clipping on this single-line example.
- [x] iPhone Dev · Driver preferred the updated orange divider.
- [x] December 29 · iPhone Dev 1.0.2 (7). Driver confirmed tapping the street name expanded the directions.
- [x] December 29 · iPhone Dev 1.0.2 (7). After locking and unlocking, the driver confirmed guidance resumed at the correct stop without interruption. Navigation cost counts remain unverified.
- [ ] iPhone Dev · Tap the turn arrow, distance, gray handle and secondary next-turn row. Check one toggle per tap, scrolling and swipe gestures.
- [x] Pixel Dev · Tap on street name expanded directions. Tap on arrow collapsed them.
- [ ] iPhone Dev · Check long addresses, final stop, collapse and reopen, stop advancement, speed sign and moving compass.
- [x] December 29 · Pixel Dev 1.0.2 (1). Live guidance opened and the expanded list reached the only delivery on the saved route.
- [x] December 29 · Pixel Dev 1.0.2 (1). After adding a second stop, the driver confirmed the orange NEXT STOP divider showed the correct address and directions continued to that stop.
- [x] December 29 · Pixel Dev 1.0.2 (1). Driver confirmed navigation worked after locking the phone for at least 15 seconds and unlocking. Cost counts remain unverified.
- [ ] Pixel Dev · Check speed sign and moving compass.

For each phone, record results individually. Use a test route with multiple stops.

1. Check a posted limit for an even white rim around the inset rounded black line. Verify the current speed remains legible with and without a posted limit.
2. Check the heading against a known direction of travel in both map modes. East should display E in either mode. Check the slightly larger compass at the top of the right-hand controls. Confirm the letters are upright, tick marks are clear, and the other controls remain aligned without overlap. Tap to switch modes. North-up should keep the red tip at the top. Heading-up while traveling east should place it at the left. Watch for smooth movement through north. Below about 3.4 mph or after five seconds without a fresh fix, the letters should change to a dash and the button should still work. Check that the heading returns when moving.
3. While parked, expand directions and scroll beyond arrival. Check the FreightIQ orange (#F39A3F) pin and NEXT STOP label, white address wrapping and correct first maneuver and distance for the next leg. Check the final stop has no extra divider. Collapse and reopen, then check the updated list after advancing a stop.

## Home Base return · Empty Today’s Route · Field arrival passed on both phones

- Pixel field report after the last stop and Home Base navigation. The header and tabs
  remained visible with a center spinner even after Map → Route. iPhone showed the empty
  route. Which manifest check stalled is unknown. Track separately from the Dev blank window.
- [x] Pixel recovery confirmed by the driver on the existing build. Force-closing FreightIQ
  and reopening it restored Today’s Route. The new fix was not installed during this check.
- [x] Removed the shared screen wait. 284 focused tests passed. Ten local render checks
  with simulated hooks covered pending access, pending draft, denial, draft and no draft
  in both route views. TypeScript and focused lint passed.
- [x] December 28 MST · Pixel 8 production build 84 recorded Home Base arrival, stack back
  and screen removal at 7:55:38 PM. Android recorded manual task removal at 9:13:48 PM.
  No matching Android manifest request appeared around arrival. The logs do not identify
  which check was pending or why. The driver confirmed recovery after relaunch.
- [x] December 29 · Pixel 8 Dev, isolated reproduction with the actual Route screens
  (82b026e and working copy) and both manifest hooks. Used synthetic empty route, offline
  controls, Home Base destination, simulated arrival/back and controlled service responses.
  With no prior result, stalling access or draft loading reproduced the old spinner even
  after Map → Route. Stalling only the access refresh after an initial success did not.
- [x] Pixel 8 Dev · Revised screen showed map, offline placeholders and Home Base through
  both stalls, simulated return and background/resume. Opened the test map and Home Base
  destinations. Failed access hid import. Normal access showed Import Manifest. A 12-second
  delay kept the screen usable and then showed draft Review. Existing draft also showed Review.
  Screenshots and events saved privately on the Mac. No actual navigation or live draft writes.
- [x] December 29 · Pixel Dev 1.0.2 (1). Driver confirmed completing the first stop advanced guidance to the second. Completing the second returned to the correct completed route screen.
- [x] December 29 · Pixel Dev 1.0.2 (1). Driver cleared the completed route and started Home Base guidance. Simulated arrival by invoking the native markArrival handler on the active direct Home Base trip. Guidance closed. Today’s Route showed no stops, saved draft Review, one offline stop and Home Base. Map → Route returned to the same screen without a persistent spinner. GPS detection was bypassed.
- [x] Driver confirmed real Home Base arrival worked on both phones. The Pixel did not repeat the previous day’s black screen and spinner. Installed versions were not reported.
- [ ] Pixel · Repeat under poor connectivity, including Map → Route.
- [x] December 29 · iPhone Dev 1.0.2 (7). Driver completed and cleared the route. Dev closed during the first debugger attachment before arrival. Cause unconfirmed. Relaunched and restarted direct Home Base guidance. With ETA displayed, simulated the matching arrived event at the app’s onState handler. The active navigation view unmounted and the Route tab showed Build today’s route, Find Stops on Map, Import Manifest and Navigate to Home Base without a spinner. Map → Route passed again.
- [ ] iPhone · Check guidance shutdown and Map → Route under weak connectivity.
- On each phone verify map access, saved offline controls when available and Home Base
  work without waiting for manifest checks. Verify Import Manifest stays hidden without
  access and a saved draft shows Review once loaded. Confirm completed stops stay completed.

## December 28 · Individual usage costs · Dev checks completed for AI, field checks pending

December 28 local suite passed 1,012 tests with no failures or skips. Backend active. The development builds below are separate from TestFlight 116 and Play 84. See December 29 physical Dev results below. Use dedicated test accounts and record the builds, date and results. Preserve the active work route.

- [x] Local AI fixtures covered all three operations, unavailable usage, incomplete output, old clients and a failed tracking write. Local database checks covered duplicate delivery, cached input pricing, unknown rates, account isolation, deletion and cleanup SQL. The local scheduler was simulated.
- [x] Local phone simulations covered two 11-stop runs with Home Base (144 normal and 144 curbside elements each time), canceled and failed calls, guidance progress, reattachment, reroute recovery and offline account switching.
- [x] December 28 Mountain Time. Applied 20261229010309_private_cost_tracking and verified all seven files of extract-mobile-manifest v26, with JWT verification enabled. Unsigned access returned 401. Rollback-only checks counted two identical AI receipts once, 144 iOS matrix elements and one Android guidance start. Zero test receipts remained. All 25 verified grants matched before and after. Allowance use stayed unchanged.
- [x] Private tables have row security and block ordinary reads. Only the backend can submit AI receipts. Daily cleanup is scheduled at 04:17 UTC for 30-day keys and 90 UTC days of totals. Report ran with no live rows yet. No manifest contents, stop names, prompts, coordinates, credentials or route identifiers in the new counters.
- [x] Updated the local website policy with account-linked operating cost estimates, retries, outcomes, platform, development or release status, excluded content, offline reporting and 30/90-day retention. Verified the rendered privacy page, 8 security tests and a clean production build. The original working folder had stale generated types for retired tutorial previews. Publication verified below.
- [x] [Apple’s public label](https://apps.apple.com/us/app/freightiq/id6760375145) shows linked User ID, Product Interaction, Other Usage Data and Other Diagnostic Data under App Functionality only. App Store Connect required sign-in, so unpublished answers remain unverified.
- [x] [Play Console Data safety preview](https://play.google.com/console/u/0/developers/9092050232663016094/app/4972874470058532885/app-content/data-privacy-security) lists only approximate and precise location for app functionality. The saved form omits account and activity information. No edits were saved in either store.
- [x] December 29 · Verified the [live privacy policy](https://freightiqapp.com/privacy) includes account-linked operating costs and 30/90-day retention. The first cost cleanup ran successfully at 04:17 UTC on December 29.
- [x] 119 audit recorded the recommended changes for linked Analytics against [Apple’s categories](https://developer.apple.com/app-store/app-privacy-details/) for User ID and Usage Data, plus diagnostic outcomes. Keep the existing Apple release review below.
- [ ] Correct [Google Data safety](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en) for the distributed testing tracks. Include User IDs and App interactions for analytics. Reconcile email, other profile data, submissions, photos, diagnostics, device identifiers, shared data and optional collection with the actual app and SDKs. Verify both previews before release.
- [x] Repeated local app checks. All 1,012 tests passed. TypeScript, backend checks, Swift syntax, lint and both Android configuration checks passed.
- [x] Pixel development APK compiled for arm64. Signature, development package, Mapbox key, native reroute events and camera permission verified. Microphone permission absent.
- [x] iPhone development app compiled for arm64 with Mapbox Navigation 3.37.0. Verified the copied app’s signature, development bundle ID, Mapbox key, native reroute events, manifest camera and photo prompts, and no microphone prompt. Both development JavaScript exports contain the cost counters.
- [x] December 29 · Updated Dev apps installed from current local source with 3D Yard included. Both connected to the development server. Store apps left intact. The December 28 packages predate the display and route fixes.
- [x] Saved-route startup in Dev 1.0.2. Driver confirmed the prior GJ route on iPhone (7). Pixel 8 (1) showed Pioneer Materials West and Offline Route Saved. This checks startup only. Home Base return and weak connectivity remain pending.
- [x] December 29 · Two distinct Dev accounts. Live guidance counts before preview, during Home Base preview and after starting once were 18 → 18 → 19 on iPhone and 4 → 4 → 5 on Pixel. Both held on recheck. These count guidance starts, not provider charges.
- [x] December 29 · Both Dev phones resumed Home Base guidance after a 15-second lock. Live checks at 05:53 MST, including a per-account recheck, showed unchanged guidance starts (iPhone 19, Pixel 5) and directions calls (iPhone 18, Pixel 3). The separate iOS reroute total rose from 4 to 6 during the broader test window. No pre-lock reroute snapshot to attribute the change to resume.
- [x] December 29 · iPhone Dev, driver selected yesterday’s manifest and reported 11 stops. Two completed extraction calls, 6,540 input tokens, zero cached, 956 output, no missing usage. Owner report estimate $0.024552 before credits. Pixel Dev had no extraction calls. This verifies AI reporting only, not the monthly import count.
- [x] December 29 · iPhone Dev, first suggestion before applying. One normal and one curbside matrix returned 144 elements each. One completed GPT-4.1 mini review used 1,564 input tokens and 58 output tokens, none cached or missing. The initial report lacked that rate. Retested below. Manual estimate $0.0007184 at https://developers.openai.com/api/docs/models/gpt-4.1-mini. Pixel Dev recorded neither calculation nor review. Unlimited iPhone account had zero sequence allowance claims and two distinct Dev routes this month before the rerun.
- [x] December 29 · iPhone Dev rerun after Cancel. Standard and curbside totals each rose from 144 to 288 elements. Two AI reviews in total. Monthly distinct Dev route count held at two. Unlimited account, so this did not exercise free limits.
- [x] iPhone Dev · Personal rule checks started collapsed on the existing suggestion after refresh. Expanded and collapsed via the row. Apply Order remained available. TypeScript, focused lint and 44 tests passed.
- [ ] Pixel Dev · Confirm personal rule checks start collapsed when diagnostics exist. On both platforms check a fresh rerun resets the row and release builds omit it.
- [x] December 29 · Driver applied the iPhone order and reported all 11 stops on Pixel Dev. Android recorded two completed extraction calls, 6,540 input tokens, zero cached, 1,172 output, no missing usage and an estimated $0.027144 before credits. Each phone recorded 11 saved lookups and nine geocoding calls under separate unlimited accounts. Pixel baseline before sequencing was zero standard, curbside and AI review calls today and one distinct Dev route this month.
- [x] December 29 · Pixel Dev first 11-stop suggestion before applying. One standard and one curbside matrix returned 144 elements each. One completed GPT-4.1 mini review used 1,564 input tokens (1,408 cached) and 79 output, no missing usage. Estimated $0.0003296 at the rates above. Monthly distinct Dev routes increased from one to two. iPhone stayed at two. Neither unlimited account consumed a sequence allowance.
- [x] December 29 · Pixel Dev rerun after Cancel, same 11 stops and settings. Before applying, standard and curbside totals each increased from 144 to 288 elements and completed AI reviews from one to two. No missing AI usage. Monthly distinct Dev routes stayed at two. iPhone totals were unchanged. Both accounts were unlimited, so free-account enforcement was outside this test.
- [x] December 29 · iPhone Dev, move 9 → 11. One completed GPT-4.1 mini draft, 360 input tokens, zero cached, 54 output, no missing usage. Manual estimate $0.0002304 at the rates above. Zero review submissions for that account today. Pixel Dev had zero drafts before the Pixel test.
- [x] December 29 · Pixel Dev recorded one completed GPT-4.1 mini draft, 360 input tokens, zero cached, 61 output and no missing usage. Manual estimate $0.0002416 at the rates above. iPhone Dev remained at one draft. Both accounts had zero submissions for review today.
- [x] December 29 · Updated the [owner report](../scripts/driver-cost-report.sql) for GPT-4.1 mini and its April 14 snapshot using [standard prices](https://developers.openai.com/api/docs/models/gpt-4.1-mini) of $0.40 input, $0.10 cached input and $1.60 output per million tokens from the December 28 start of tracking. Ran it read-only against both live Dev accounts and independently recalculated totals from tokens. Ten completed calls across six daily rows, no missing or unpriced AI usage in this test. Estimates exclude credits and Mapbox.
- [x] Local regression suite passed 1,013 tests with zero skips. TypeScript passed. Pricing tests cover the snapshot with cached input and the alias without cached input. Unknown models and missing usage still have no dollar estimate.
- [x] Both Dev accounts read the same prior 11-stop manifest, optimized twice and drafted once without submitting. The driver used the prior manifest instead of a synthetic page. The Home Base guidance checks were separate.
- [ ] Field check the cost of advancing to another stop and rerouting. Test late delivery, offline replay, failed requests and account changes on physical phones. Local duplicate, access, deletion, retention, reporting failure and offline tests passed.

| December 29 Dev AI estimate | iPhone | Pixel |
| --- | ---: | ---: |
| Manifest, two calls | $0.0245520 | $0.0271440 |
| Smart Sequence, two reviews | $0.0010272 | $0.0007216 |
| One rule draft | $0.0002304 | $0.0002416 |
| Total | $0.0258096 | $0.0281072 |

- [ ] Compare the [owner report](../scripts/driver-cost-report.sql) with matching UTC days after provider reporting catches up. Check late receipts and missing prices. Count reroute starts separately from guidance legs. Separate estimated individual cost from the actual account invoice and shared free tiers.

| Field check | iPhone | Pixel |
| --- | --- | --- |
| Separate release from dev, work from test account, and known tags from unknown clients | Dev confirmed, release pending | Dev confirmed, release pending |
| Preview, start, complete and advance. Lock, resume, reroute and edit without counting progress callbacks as new legs | Preview, start and resume passed. Other counts pending | Preview, start and resume passed. Other counts pending |
| Run 11 stops plus Home Base. Expect 144 normal and 144 curbside elements for two complete square responses. Repeat and verify additional calculations with one distinct route | Passed, two runs and no extra distinct route | Passed, two runs and no extra distinct route |
| Separate arrival matrix, directions, paid geocoding and saved-stop checks. Distinguish failed or canceled requests | 9 geocodes, 11 saved lookups. Other checks pending | 9 geocodes, 11 saved lookups. Other checks pending |
| Reconnect offline, replay a receipt and switch accounts. Verify no duplicates, lost route, cross-account totals or changes to tester access | Pending | Pending |

## December 28 · Route continuity after updating

Robby reported these results during the workday. Both phones were updated. The iPhone update came through TestFlight. Record OS versions and confirm the Pixel version code on the phone at home.

| Field check after update | iPhone 116 | Pixel 84 |
| --- | --- | --- |
| Existing route resumed without rebuilding it | Passed | Passed |
| Correct active stop confirmed | Pending | Passed |
| Live navigation running on the resumed route | Passed | Passed |
| Completed a stop successfully | Pending | Passed |
| Advanced to the correct next stop | Pending | Pending |

### Earlier today, before these updates

- [x] iPhone · Imported 11 deliveries. Six saved-stop matches needed review due to name or address variations. Other addresses resolved. With Home Base and both end deliveries selected, Smart Sequence matched the intended order exactly.
- [x] Pixel · Added pickups before sequencing and made one manual adjustment. The server received the Parcel & Print before Smugglers Brew Pub rule once despite the warning. The new confirmation behavior still needs testing on both builds.
- [x] Release checks · Verified build 116’s signature, revised manifest permission text, removal of the microphone prompt and 17 unchanged privacy files against 115. Apple processed 116 without a privacy warning. Verified the Android 84 bundle and embedded Mapbox key. These checks do not establish runtime permission behavior.

### Historical at-home plan · 116 and 84 · See the updated pass above

Use a separate test route and fictional manifest after work. Keep the working route and account intact. Record each phone separately. Detailed cases below remain open unless individually verified.

| Check | iPhone 116 | Pixel 84 |
| --- | --- | --- |
| Reopen after locking and switching apps. Verify current stop, next stop and no blank screen. Check reconnect while parked. | Pending | Pending |
| Deny camera and select a photo instead. Allow camera and take a test page. Check no microphone prompt. Cancel Manifest Privacy, verify the draft remains, then agree and read. | Pending | Pending |
| Verify Home Base in Settings and Route Setup, choose first and last deliveries, optimize and apply. Confirm the endpoints and no tester limits. | Pending | Pending |
| Check a normal rule receipt and an interrupted response with a dedicated test account. Verify a single submission and preserved order per the confirmation section below. Keep test guidance out of public use. | Pending | Pending |
| Check location denial and recovery, Driving Alerts on lock and stop, map telemetry choice and the privacy link. Use a fresh permission state separately if needed. | Pending | Pending |

Keep free-account and reviewer sign-in checks separate from the driver route. Verify account isolation, monthly usage and the one-time navigation notice on the signed builds. Use only a disposable account for deletion. Earlier development results remain recorded below. Assess real weak-signal guidance and automatic arrival during normal driving.

## Apple privacy and photo permissions · December 28

- [x] Website deployment 5y1mGKz2H4aHXqKVr88WKrCVLu6m. Verified the live login
  notice, seven-day queue retention, business contact and Mapbox disclosures.
  Chrome landed on Your choices and privacy requests from both #your-privacy-choices
  and #your-choices. Contact, account deletion and community guidelines returned 200.
- [x] Published and verified 13 data types in App Store Connect and checked the US
  product page for app 6760375145. Version 1.0 build 54 already accepts stop reports
  with contact names, phone numbers and physical addresses. All three are declared
  as linked to the user for App Functionality, with no tracking.
- [x] Checked the generated iOS settings for manifest-specific camera and photo
  prompts and no microphone prompt. Android excludes RECORD_AUDIO and the image
  picker library declares CAMERA. The new wording requires a new native build.
- [x] Compared signed candidate 119 with 115. See the Mac audit for required reason APIs, tracking declarations and retention settings. Repeat for a replacement build.
- [ ] Verify runtime telemetry choices and provider handling before final disclosure approval.
- [ ] At the version change, update Apple’s live label for the new collection.
  Apple asks for the currently distributed version and publishes label edits immediately.
  Include Photos or Videos for manifest pages (App Functionality). Confirm linkage
  against account and provider handling. Include Crash Data and Performance Data
  for Mapbox (unlinked in build 115). Include App Functionality and Analytics
  for these, Other Diagnostic Data, Product Interaction, Other Usage Data, User ID,
  Precise Location and Coarse Location. Retain account linkage where FreightIQ
  itself links the data. Check the final preview against the actual release.
- [ ] Signed iPhone and Pixel, separately. Deny camera access and recover by choosing
  a photo. Allow camera, take a synthetic manifest photo, verify no audio prompt,
  and run the consent checks below. Verify navigation map information opens the
  telemetry opt-out. Confirm the privacy choices link lands on the right heading.

## Store reviewers and login alerts · December 28

Live server checks passed on December 28, 2026. No mobile build required.

- [x] Migration `20261228160728`. Tested both store reviewers and a regular driver
  in rolled-back transactions. Reviewer stops (including offline creates and edits),
  reports, votes, road sections and Operations posts stayed out of driver results.
  Driver stops and reports remained visible. The retired account was still banned.
- [x] Migration `20261228161839` and `notify-login-code` v1. A temporary account
  requested a real code and then signed in by password. Resend reported both
  notices delivered to the owner. The follow-up means the same account signed in
  within one hour of the latest request. It cannot establish who used a code.
- [x] Verified scheduled processing and manually advanced the same queue during
  testing. A delayed network record matched on retry by request ID. Unit and SQL
  checks covered ambiguous matches, missing authorization, duplicate events,
  late sign-ins, fixed recipient, code exclusion and delivery checks without resending.
- [ ] Renew project-only read access to logs before March 28, 2027 and verify
  location and network lookup. Alerts continue without those details if unavailable.
- [ ] iPhone and Pixel field check pending. Use separate reviewer and driver sessions.
  Verify a reviewer contribution stays private after refresh and offline sync,
  driver content still loads, and a normal login works without waiting for alerts.

## Home Base and routing submissions · Free release

December 28 · Activated migration `20261228124022`. The hosted preview listed only this
migration and the follow-up preview was empty. Existing migration history was preserved.

Tested on physical Dev phones using separate sessions for the same temporary verified free
account. Automated checks ran the settings and rule prompt handlers with simulated taps,
synthetic stops and a local draft. They used live address lookup, phone storage, authenticated
submissions and database receipts. The tests did not sign either regular driver out, inspect
the visual layout or use the signed store builds.

| Check | iPhone 17 Pro Max Dev 1.0.1 (7) | Pixel 8 Dev 1.0.2 (1) |
| --- | --- | --- |
| Account outside tester roster. Manifest and sequence allowances available. | Passed | Passed |
| Settings links to the account’s Home Base form. Save, read back address and pin, edit and clear using device storage. | Passed | Passed |
| Send edited rule. Exact wording and selected reason returned privately with no approval. | Passed | Passed |
| Save for Me only, Send for Review with personal copy off, and combined choice. Check saved rule and report counts separately. | Passed | Passed |
| Repeat the same submission after a successful write. Confirm one receipt and no duplicate. | Passed | Passed |
| Recheck six unique test reports across the same account. Clear test Home Base and personal rules. | Passed | Passed |

Live checks after cleanup · Removed the temporary account and all six test reports. No
allowance claims. Original counts restored to 20 reports, six enabled area rules and one
enabled pair. All 24 original tester IDs matched. Each returned unlimited for both features,
hidden counters and exempt navigation disclosure. Driver approval, scope assignment, update
and delete privileges remain unavailable. Isolated database tests also verified cross-account
privacy and rejection of unverified accounts.

December 28 · Submission confirmation on iPhone and Android

The Pixel showed an unconfirmed submission at 9:48 AM Mountain. The server recorded one
pending report with the exact draft and all four reasons. The phone-side cause is unknown.
The shared client now checks the driver's receipt once with a fresh four-second timeout
after an uncertain result. This check never resends the rule.

- [ ] iPhone signed build · Run the confirmation checks below.
- [ ] Pixel signed build · Run the confirmation checks below.

Use a test account. Verify normal success, then interrupt the response after the server saves
a same-area swap. Restore connectivity for the receipt check. Expect Sent for Review, one
report and the selected personal-save behavior. With no connection or a mismatched receipt,
expect the warning, today's order intact and a retry that creates no duplicate.

Remaining signed-build checks on both phones

- [ ] Verify the actual Settings → Home Base screen, Today’s Route shortcut and Smart Sequence starting point after an edit.
- [ ] Switch accounts and check Home Base and personal rule isolation. Verify tester screens.
- [ ] Use a real route change to check the review confirmation, lost-connection message and retry without publishing test guidance.

## Location permission disclosures · Free release

Use a fresh permission state on a test device for each first-use path. Record the build and OS.
Verify system wording in a new native build. Use a signed build for background behavior because
iPhone Dev intentionally ends alert sessions in the background.

| Check | iPhone | Android |
| --- | --- | --- |
| First foreground request describes nearby stops, road conditions, directions and optional alerts on iPhone. Android uses system wording. Deny and check recovery. | Pending | Pending |
| From Operations, Settings and navigation, Turn On explains precise background location, on-device alert checks, screen lock, selected duration and stopping. Not Now leaves alerts off without requesting permissions. | Pending | Pending |
| From Today’s Route with alerts off, Keep Off continues without requesting background permission. Change Duration displays the disclosure before starting. Verify every option and cancel are reachable at large text size. | Pending | Pending |
| Agree to alerts. Verify notifications and foreground access precede background access where needed. Check iPhone Always wording for active navigation and alerts. Verify Android Settings handoff, denial and retry. | Pending | Pending |
| With permissions granted, switch apps and lock the phone. Check alert session status, notification and Turn Off or expiry. Confirm stopping alerts does not interrupt active navigation. | Pending | Pending |

## Manifest Privacy · Free release

Use synthetic pages. Check upload counts without logging page contents. Test both a free account and an early tester.

| Check | iPhone | Android |
| --- | --- | --- |
| Choose several pages. Read Manifest shows one Manifest Privacy alert naming OpenAI and explaining full-page sharing. No page upload before agreement. | Pending | Pending |
| Cancel, then reopen. All draft pages and stops remain, usage is unchanged and no page was sent. Check Android Back dismissal too. | Pending | Pending |
| Agree & Continue reads unread pages only, once per batch. Adding valid new stops spends one free import. Testers stay unlimited. | Pending | Pending |
| Retry failed pages or add pages. Ask again before sending. Resume Import with all pages read skips the alert and sends no images. | Pending | Pending |
| Interrupt while awaiting consent. A stale approval must never upload after switching accounts or reopening. At the free limit show the limit message without requesting consent. | Pending | Pending |

## Built-in navigation disclosure · December 27

Activated live migration `20261228041644` on December 27. Tested on iPhone 17 Pro Max Dev 1.0.1 build 7 and Pixel 8 Dev 1.0.2 build 1. Both phones ran the preview component with sample routes, live authenticated sessions and real device storage. The test recorded the selected route and start action without launching guidance. The original sessions and routes stayed intact.

| Check | iPhone | Pixel |
| --- | --- | --- |
| Preview alone shows no notice. Start Navigation shows the approved text and Got It before starting. | Passed live | Passed live |
| Got It records one acknowledgment and one start action for the selected route. Next preview skips the notice. | Passed live | Passed live |
| Original signed-in tester proceeds without seeing or saving the notice. | Passed live | Passed live |
| Android Back closes the notice without starting or acknowledging. | N/A | Passed live |
| Acknowledge on iPhone, then open a fresh Pixel preview on the same free account. Reverse on a second free account. | Passed both directions | Passed both directions |
| Check actual guidance on a route, single destination and Home Base. Verify external navigation and ongoing guidance are unaffected. | Pending | Pending |
| Offline or slow lookup permits guidance. Retry on the next online preview. A failed acknowledgment sync should retry without a repeat prompt on that phone. | Pending on device | Pending on device |

Verified all 24 original accounts under their individual database permissions before and after phone testing. Both read and acknowledgment requests returned exempt, with zero tester acknowledgment records and unlimited access to both monthly features. Each temporary free account recorded exactly one acknowledgment. Removed both test accounts, their acknowledgment records and their device storage entries. Reloaded both Dev apps.

## Monthly free allowances · December 27

### Live allowance checks on physical phones

December 27, 2026. Supabase migration `20261227232145`, manifest service v24 and the production route solver were active. Used one temporary verified free account in isolated sessions on iPhone 17 Pro Max (Dev 1.0.1 build 7) and Pixel 8 (Dev 1.0.2 build 1). Ran the Dev app’s allowance code and production service requests with synthetic stops, an in-memory save and synthetic travel times. Existing sessions and routes stayed intact.

| Check | iPhone | Pixel |
| --- | --- | --- |
| Free account had no tester membership, could access manifests and read six enabled shared rules | Passed | Passed |
| Successful import claims on one shared account | Second | First and third |
| Failed save returned the allowance | Passed | Pending |
| Fourth import blocked before save, with Smart Sequence still available | Passed | Passed |
| New routes processed by production solver and counted once | First and third | Second |
| Fourth new route blocked and first route still solved after the limit | Passed | Passed |
| Services rejected over-limit page extraction, AI review and new solver request | Passed | Passed |
| Original signed-in tester retained manifest access and unlimited status on four distinct checks per feature | Passed | Passed |

The live database showed exactly three uses per feature for the free account. Deleting the temporary account cleared all six. The same 24 verified tester accounts returned unlimited for both features before and after testing. No store build was released.

### Monthly limit messages · December 27

Checked the physical Dev phones above using the real Import Manifest and Smart Sequence components. The test supplied a temporary draft, sample stops and a simulated monthly limit response. No live imports, usage claims or changes to tester access. Verified complete text and native screen positions on both devices and inspected Pixel screenshots. No iPhone screenshot was available. The temporary test screens were removed after verification.

| Check | iPhone | Pixel |
| --- | --- | --- |
| Tap Read Manifest at the limit. The complete message states that 3 free imports were used, the draft is saved, and the driver can add stops manually or retry next month. | Passed, 3 lines | Passed, 4 lines |
| Tap Optimize My Route with Route Setup collapsed. The message explains the 3-route limit, reruns, manual sequencing and next month’s reset. | Passed, 4 lines | Passed, 4 lines |
| With 12 stops, expand Last delivery and tap Optimize My Route. Read the full message immediately above the buttons without scrolling. | Passed on retest | Passed on retest |
| Repeat with First delivery expanded. | Passed | Passed |
| Repeat with My Routing Rules expanded and eight sample rules. | Passed | Passed |
| Scroll the list to the bottom. The message stays fixed above both buttons. Tap Cancel and reopen Smart Sequence. The message should be gone. | Passed | Passed |

December 27 retest on the same two physical Dev phones. The original Last delivery check failed on both because the message appeared below the screen. After moving feedback into the fixed footer, all four layouts showed the complete four-line message with both action buttons visible. Native text and button measurements confirmed a 12-point gap on iPhone and about 12 dp on Pixel. The limit response was simulated. Real draft retention and the complete signed-in workflow remain separate checks.

### Monthly usage display · December 27

Physical Dev phones used temporary sample data and simulated allowance responses. Both were reloaded afterward. The live roster still matched all 24 verified early testers. Local database tests covered both features, all 24 exemptions, account isolation, canceled imports, reruns and the Denver month boundary. Live migration `20261228000701` activated the read-only lookup. All 24 original verified testers returned unlimited for both features and no count under their own account permissions. Anonymous access to the lookup and direct driver access to usage records were both denied.

| Check | iPhone | Pixel |
| --- | --- | --- |
| Open Import Manifest and Smart Sequence. Each title has its own count of 2 of 3 left this month. | Passed, simulated | Passed, simulated |
| At zero routes left, an already counted route explains that reruns are included. | Passed, simulated | Passed, simulated |
| Unlimited response hides both counters. | Passed, simulated | Passed, simulated |
| Free account counts down 3 → 2 → 1 → 0 separately for each feature on resume or preview. | Passed live | Passed live |
| Failed save, duplicate draft and failed optimization leave the count unchanged. | Passed live | Passed live |
| Block fourth import and fourth new route. Keep the route limit message above Optimize My Route. Allow an existing route at zero. | Passed live | Passed live |
| Switch each display from free to tester and back. Check hidden counts on tester and restored counts on free. | Passed with isolated live sessions | Passed with isolated live sessions |
| Hide counts on network failure and refresh after reconnect. | Passed with simulated failure and live recovery | Passed with simulated failure and live recovery |
| Share allowances between phones on one verified free account. Check counts after refresh. | Passed, refreshed imports and reopened Smart Sequence | Passed, foregrounded both screens |
| Verify full sign-out and sign-in, reopening offline, and iPhone background to foreground refresh. | Pending | Sign-out and offline reopen pending |
| Check Denver month reset on device. | Pending | Pending |

December 27 · Pixel 8 Dev 1.0.2 build 1. Tested the app screens with the signed-in tester and a temporary verified free account. The phone used live allowance checks and claims with sample stops, in-memory saves and simulated planner results. Two route claims used the allowance helper directly. The third used Optimize My Route and updated the preview automatically. Reopening the same route at zero allowed another preview. The fourth new route showed the full limit message above the button. Read Manifest showed the limit with the sample draft still visible. The tester received unlimited access and no count for both features. Network failure was limited to the temporary client. Full photo processing, persistent draft recovery and actual route calculation were outside this display test.

The live ledger showed three imports, three routes and no unfinished saves. Removed the temporary account and confirmed all six records were gone. Reloaded the Pixel and verified the original 24 testers still had unlimited access and hidden counts on both features. The iPhone was untouched.

#### December 27 · iPhone and cross-device retest

iPhone 17 Pro Max Dev 1.0.1 build 7 and Pixel 8 Dev 1.0.2 build 1 used one temporary verified free account in isolated sessions. Both phones ran the real display and allowance code against live records. Test inputs used sample stops, in-memory saves and simulated solver results. The test did not replace either driver's route or login.

- Imports counted on iPhone, Pixel, then iPhone. A failed iPhone save left three available. Repeating the first draft on Pixel left two. Both phones displayed the same counts after refresh and blocked Read Manifest at zero with the draft visible. Routes still showed three available.
- A failed iPhone optimization left three routes. Pixel and iPhone claimed one each through the allowance helper. Optimize My Route on iPhone counted the third and updated the preview. Both phones could rerun that route at zero. A fourth new route showed the limit on both, above Optimize My Route. Counts were checked on refresh, not by background push.
- The iPhone hid both counters for the signed-in tester and restored them with the free session. A simulated request failure hid the counts until a successful live refresh. Both original tester sessions returned unlimited. The temporary ledger contained three imports, three routes and zero pending saves. Removed the test account and confirmed zero leftover records and all 24 original testers still unlimited with no counters.
- **Open Pixel issue.** Before this retest the foreground Dev app showed a black screen with system bars. Android showed an extra full-screen app window while the app still reported tabs. Home and resume did not clear it. Back and reopening restored the map. During recovery, Android logged native screen removal warnings for index and tabs. Cause unconfirmed. Recheck after leaving Dev idle with Smart Sequence open and after a reload. No production reproduction confirmed.

#### December 27 · Pixel black screen follow-up

The black screen and navigation warning did not recur in these checks. Keep the original incident open for monitoring.

| Pixel 8 check | Dev 1.0.2 (1) | Production 1.0.2 (82) |
| --- | --- | --- |
| Return from Home with Import Manifest open | Passed | Passed |
| Leave the route map in the background for about 70 seconds, resume and close it | Passed | Passed |
| Use Android Back from the main map and reopen | Passed | Passed after fingerprint unlock |
| Lock the phone with the route map open and return after unlocking | Passed | Not tested |

The extra Android window also appeared during normal route map use and closed with the map. Its presence alone does not identify the cause. The exact Smart Sequence scenario remains untested because Dev had one upcoming stop and production had all 12 completed. Both routes stayed intact.

### Remaining driver checks

Use a separate free test account and a parked test route. Record results through the actual screens. Keep the original tester memberships and working routes intact. Use a local database for clock changes.

| Check | iPhone | Pixel |
| --- | --- | --- |
| Free account can open Import Manifest and Smart Sequence. Confirm manual route editing and navigation still work. | Pending | Pending |
| Review multiple pages, cancel, reopen and recheck. No allowance used. Invalid stops, a failed save and a duplicate-only import must leave the count unchanged. | Pending | Pending |
| Add three separate manifests with new stops. Each counts once. On the fourth, verify the explanation, retained draft and unchanged route. Smart Sequence still has its own allowance. | Pending | Pending |
| Optimize one route twice with different selections, then carry it forward. It counts once. A failed calculation or cancellation before a result counts zero. Confirm the preview works even if never applied. | Pending | Pending |
| Optimize two more fresh routes. Block a fourth fresh route while preserving manual sequencing, saved rules and reruns of previously counted routes. Verify AI and enabled shared guidance on an allowed route. | Pending | Pending |
| With one use left, try two distinct items on the same account across phones at once. Only one new item succeeds. Restart and switch accounts to check isolation. | Pending | Pending |
| Simulate Mountain Time month rollover. Check three fresh imports and three fresh routes and no charge for repeating a previously counted item. | Pending | Pending |
| Lose connectivity during the check. Show a retry and preserve route and draft. Reconnect and retry the same item without a second charge. | Pending | Pending |
| Early tester completes a fourth import and fourth distinct route without a monthly block. Verify the original 24 memberships remain unchanged and that Dev events stay out of Friday reports. | Pending | Pending |

Local checks passed on December 27. Two independent PostgreSQL sessions competed for the third import and the third route. In both cases only one new claim succeeded and a repeat stayed included. The live roster matched the original 24 verified accounts. These checks do not replace the phone checks above.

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
- Route cameras were handed off for planning. No camera feature is included in these checks.
