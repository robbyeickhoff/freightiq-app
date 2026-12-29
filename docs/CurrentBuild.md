# FreightIQ Current Build

## Purpose

This document captures the current active FreightIQ build effort.

It is intentionally short. It is not a backlog, roadmap, or historical record. Its purpose is to
answer one question:

> What should we be working on right now?

---

## Current Objective

### December 28 — Private cost measurement

[Approved specification](build-specs/FreightIQCostTrackingV1BuildSpec.md) · Backend measurement activated December 28 with approval. The mobile counters still need new builds and [field checks](FreightIQFieldTestChanges2026-12-21.md). No mobile release.

### December 22 — Offline reliability on both phones

[Build spec and checklist](build-specs/FreightIQOfflineReliabilityV1BuildSpec.md) · Phases 1 and 2 implemented locally. Phase 3 confirmed that sign-in appeared while build 111 was still running offline, before the 5:02 PM manual restart. The exact redirect remains unresolved. Same-driver updates, weak-signal startup and active Driving Alerts have local fixes on both platforms. The December 22 server error fixes passed local checks on both platforms. All 260 tests passed, including 48 temporary recoveries, 24 rejection controls and simulated 12-hour shifts. Next, test guidance through renewal, lock and resume before cold start on both phones. Physical profiling, background alert checks and owner acceptance remain open. No release.

## Previous objective

### December 12 — Encrypt cached stop Intel on mobile

[Mobile cache protection](build-specs/FreightIQOfflineStopSnapshotsV1BuildSpec.md#mobile-cache-encryption)
is in Dev. Both phones retained the downloads after conversion, and the test notes
were no longer readable in the checked stores. Pixel Map Tools listed all 12 stops.
Neither of the two route stops was downloaded, so the Pixel check used a saved map
result. With airplane mode on and Wi-Fi off, the December 3 copy showed all four
Core Intel fields, a saved Delivery Zone, a refresh reminder and one readable
Driver Report with voting disabled. All 12 downloads remained. The Pixel originally
needed a reopen to leave read-only mode. Dev now retries the open saved stop every
15 seconds and on app resume, keeping the copy read-only until live reads succeed.
Pixel Dev passed without a tap. By 13 seconds after restoring connectivity, the
banner cleared and Add Contact was enabled. All four fields, the saved Delivery Zone
and one report remained. On iPhone Dev, the existing download belonged to another
account and stayed separate. The active account saved an encrypted copy of Alpine
Lumber Company. Robby confirmed the saved time and read-only banner appeared offline
and live Intel returned automatically about three seconds after reconnecting.
No distribution approved.

### December 12 — Encrypt pending stop changes on mobile

Dev encrypts each account’s pending edits and conflict details when saving or
opening an older queue. Retries keep their original IDs and order. Both simulated
mobile paths recovered a lost confirmation after restart with one stop and one
receipt in an isolated database. On both the physical Pixel and iPhone, Dev stored
the offline report edit in an encrypted queue and cleared it automatically after
reconnecting. The Pixel took about a minute. The separate stop Intel cache is
covered above. No distribution approved.

### December 12 — Encrypt Today’s Route on mobile

[Route storage](build-specs/FreightIQActiveRouteExecutionV1BuildSpec.md#encrypted-mobile-route-storage)
passed Dev restart and offline reorder checks on both the physical iPhone and Pixel.
No distribution approved.

### December 12 — Encrypt mobile manifest drafts

[Approved draft protection](build-specs/FreightIQMobileManifestIntakeV1BuildSpec.md#encrypted-mobile-drafts)
covers local draft data and prepared page photos, migration and device checks. No release.

### December 12 — Temporary manifest photos

[Approved manifest privacy scope](build-specs/FreightIQMobileManifestIntakeV1BuildSpec.md#temporary-photo-cleanup)
covers local cleanup during import, including cancelled and failed imports. Keep resumable
drafts and original photos intact. The iPhone restart and discard checks passed.

### December 12 — Secure mobile login storage

[Approved scope](build-specs/FreightIQSecureLoginStorage.md) covers local session protection,
existing login migration and Dev testing. Release and distribution remain on hold.

### December 12 — Public form spam protection

[Approved scope](build-specs/FreightIQPublicFormSpamProtection.md) covers local implementation
and tests for Contact, Early Access and Founding Driver requests. Production rollout remains on hold.

### December 10 — Core and Contact Intel

Follow the [approved Core and Contact Intel Build Specification](build-specs/FreightIQCoreAndContactIntelBuildSpec.md).
Review direct Core Intel entry, Delivery Zone return, and inline Contact / Check-In on iPhone and Pixel.
Production builds remain on hold through the review of these changes and the December 9 improvements.

### December 9 — offline speed limits

Follow the [approved Offline Speed Limits V1 Build Specification](build-specs/FreightIQOfflineSpeedLimitsV1BuildSpec.md).
The first corridor is westbound CO 62 using CDOT route 062A. Review the iPhone
and Pixel behavior before publishing catalog updates or starting production builds.

### December 6 — manifest highway aliases

Local manifest geocoder retries numbered U.S. highway aliases such as CO-145,
SH-145 and Hwy 145 using the expanded road name. Existing lookup verification
still checks the house number, route family and number, and locality. The
candidate preserves the verified input street spelling for installed builds.
Live Mapbox replay found the same Sawpit Mercantile address with all three
aliases and the spelled-out version. Automated coverage includes CO 62,
another state, U.S. highways, Interstates, county roads and mismatched numbers.
The owner approved deploying only the manifest function. Version 6 is active, its
files match the reviewed source, and an unsigned request still returns HTTP 401.
On December 6, the owner confirmed the Sawpit lookup worked on the existing
phone build. No database migration or app build was required.


### December 5 — shared route sequencing V1 begins

The owner installed iPhone 95 and Pixel 62, then approved routing implementation.
The isolated Lab now has a local stop-order comparison that accepts directed road
travel times and applies a reviewed road preference to different stop IDs when
area and direction match. It reports what changed and which preference changed it.
The new fixture and existing proposal, zone-learning, macro-flow, and TypeScript
checks pass. The fixture uses synthetic roads and a simulated second driver's
stops. Live road inputs, reviewed Lab guidance, shared access between test
accounts, and Today's Route correction capture still need implementation.

### December 5 — Routing Lab Telluride new-stop baseline

The owner reviewed the Lab proposal for the 12-stop test manifest. The proposed order was
Ouray Community Center, Ouray County Museum, Ridgway Town Hall, Ridgway Public Library,
Placerville Post Office, Placerville Schoolhouse, Sawpit Mercantile, Sawpit Nested Telluride,
Mountain Village Police Department, North Village Center Parking, Wilkinson Public Library,
and Rebekah Hall.

The owner accepted the overall sequence and identified two minor preferences for this run:

- Placerville (swap 5 and 6): Schoolhouse first, then Post Office, to avoid a short
  backtrack while heading toward Telluride.
- Mountain Village (swap 9 and 10): North Village Center Parking first because it is
  deeper in the village. The Police Department is on the right on the way back out.

Neither swap would materially affect the day. The owner confirmed saving the adjusted
order and completing Driver Review after capturing the original proposal. Keep this test
feedback out of approved lessons until the same-manifest comparison with earlier lessons.

### December 5 — printed checklist retest

- The iPhone FreightIQ Dev build compiled with the updated native turn-list code and
  was installed and launched. The existing Pixel FreightIQ Dev app and the new iPhone
  Dev app both loaded the current local app code from Metro.
- Operations Map passed on both phones. From the Operations Board, the header cleared
  the status bar and Back returned to the board. The alert and location-picker entry
  points are separate checks in the December 3 follow-up below.
- Driving Alerts duration passed on both phones. The owner selected 8 hours and confirmed
  the setting was still selected after reopening Settings. The Start Route prompt also
  passed on both phones. The one-time 4-hour choice showed the correct end time in
  Operations, and Settings kept the 8-hour default.
- The in-app Driving Alerts expiry check passed on iPhone. The owner saw **Driving Alerts
  ended** and **Turn Back On**. Pixel expiry also passed. The owner received the background
  **Driving Alerts ended** notification and saw **Turn Back On** in Operations. The temporary
  90-second Dev timer was removed. Background reminder delivery on iPhone and early-stop
  cancellation are still pending.
- The owner approved the manifest lookup deployment separately. Version 5 is active with
  login required, and the hosted files match the reviewed code. Only the geocoder and its
  address matching helper changed. No paid Expo builds or database changes. All 50 manifest
  tests and TypeScript passed. Both device address checks passed.

### December 3 — connected-phone checklist

- [x] iPhone removed and re-downloaded the offline route successfully after one earlier app closure.
- [x] Owner accepted Offline Ready opening directly to the download list and the no-signal copy.
- [x] iPhone passed the airplane-mode View Route and Stop Intel checks.
- [x] Owner accepted the Pixel offline Delivery Zone close-up after updating the download.
  The first retest requested unavailable zoom-16 tiles. The follow-up caps zoom at the
  downloaded level and uses the app's theme.

The morning device checks started in FreightIQ Dev on the connected iPhone and Pixel.
The owner then confirmed the hosted Tom’s search correction before disconnecting the phones.

- [x] Pixel Save and find location matched One Touch after the owner corrected the address.
- [x] Pixel Exclude moved the stop to the bottom and Include restored its position.
- [x] Pixel Include collapses the restored stop card.
- [x] Pixel displayed the FreightIQ stop badge.
- [x] Pixel collapsed addresses look right for Telluride Film Festival and Telluride Storage.
- [x] Owner accepted the iPhone steps chevron.
- [x] Owner accepted the Pixel steps chevron spacing above the current-road label.
- [x] Owner confirmed selecting a manifest match saves it and collapses the card on
  both iPhone and Pixel during the December 5 retest.

### December 3 — field builds and manifest follow-up

- [x] Owner-only release commit `f6eeb77` pushed to `clean-main`. iPhone build 93 reached
  Team (Expo) and was installed by the owner. Android build 60 was submitted to Owner Field
  Test and was in review at the last verified Play Console check.
- [x] The owner reproduced the locked-note issue on iPhone build 93. Successful Face ID
  returned to Intel without revealing the note. Hotfix `693ff46` waits for the app to become
  active after biometric authentication and preserves the lock when the app backgrounds.
  iPhone build 94 was verified in the one-person Team (Expo) group. The Pixel hotfix job was
  canceled at the owner’s request. Build 60 predates that hotfix.
- [x] **Locked notes on iPhone 94:** Owner confirmed an existing note opens after Face ID.
  The top-right Close X and the Save and Delete button layout passed the owner’s check.
- [x] **Offline locked note on iPhone 94:** Owner confirmed the downloaded note opens
  without signal, is read-only, and locks on close. Reopening requires Face ID again.
- [x] **Monte Spor:** On December 5, the owner confirmed both spellings offered Norwood
  for review on iPhone and Pixel. Import or edit the stop as
  `35952 3900 Road, Redvale, CO 81431`. Verify `35952 39.00 Rd` works too. Both spellings
  should offer **Norwood, CO 81423** as a possible match and wait for a choice.
  The owner found the stop on re-import with the existing build. The cause of the original
  miss was unconfirmed. The local lookup replay offered Norwood for both versions.
  On the blurred re-import, **Review Details** held the lookup until confirmation. The
  owner used **Save and Find Location** without changing the address and saw the saved
  excavation stop in Norwood.
- [x] **New Horizon Mine:** On December 5, the owner confirmed Fifth and 5th offered the
  same pin on iPhone and Pixel. Use Save and Find with
  `27646 Fifth Road, Nucla, CO 81424` and repeat with `27646 5th Road`. Both should display
  the same estimated address for confirmation. Verify that changing the house number or
  changing Road to Avenue still fails the street identity check. The owner found the stop
  with **5th Road** on the existing build.
- [x] **Blurred manifest page verification and route import:** On December 5, the owner
  confirmed the warning kept **Add to Today’s Route** disabled until the flagged page
  was verified. After verification, all nine stops appeared in Today’s Route.
  San Miguel Power and the Norwood excavation business kept their saved FreightIQ matches.
- [x] **Reviewed photo appearance:** The owner saw the trash button beside the
  thumbnail and the gold **Page reviewed** status on December 5.
- [ ] **Remaining photo review checks:** Verify the two footer buttons are compact and
  centered and scan warnings remain red. **Read Remaining Pages** should be hidden
  once all photos are scanned and their records are processed. Check the add button label
  with both an empty and an existing route.
- [x] **Photo removal:** On December 5, the owner confirmed the stops and saved match
  stayed in the list after removing the source photo on both phones.
- [x] **Empty import and photo controls:** On December 5, the owner confirmed
  **Remove Import** was gray and ignored taps on a blank import. A fresh manifest
  photo imported successfully, and the thumbnail trash button opened the expected
  confirmation with Cancel and Remove Photo.
- [x] **Remove Import with a draft:** On December 5, the owner confirmed on iPhone
  and Pixel that Cancel kept the draft and confirmed removal cleared the draft while
  preserving all nine stops in Today’s Route.
- [x] **Add Manifest Photos multi-select:** On December 5, the owner confirmed two
  photos could be selected and both thumbnails appeared before reading on iPhone and Pixel.
- [ ] **Remaining photo picker coverage:** Verify Take Photo, Browse Files, picker
  cancellation, the eight-page limit, and preservation of edits when adding pages.
- [x] **Edit delivery safe area:** Owner confirmed the iPhone header now clears the status bar.
- [ ] **Edit delivery keyboard:** The owner confirmed the control works in Edit delivery.
  On Pixel, tap an address field and confirm
  **Hide Keyboard** appears. Dismiss with the button or the keyboard’s Done key and
  confirm the control disappears. Save and Find should return to the same draft.
- [ ] **Automatic manifest match:** Save and Find on an expanded stop such as San Miguel
  Power. A clear saved FreightIQ match should collapse the card after saving. A result
  that needs driver selection should leave the card open. On December 5, the owner
  confirmed the blurred San Miguel Power address correction worked on Pixel.
- [x] **Saved stop confirmation:** On December 5, the owner confirmed on iPhone and Pixel
  that the compact sheet highlighted **Unit A** for Artistic Systems and **Use Saved Stop**
  collapsed the card.
- [ ] **Saved stop confirmation edge cases:** Verify both values stand out when the town
  or ZIP differs, equivalent formatting stays quiet, and Cancel leaves the card open
  with the selection unchanged.
- [ ] **Photo removal, pending app builds:** Correct an address and choose a saved stop,
  then remove the only source photo. Confirm every stop, edit and selection survives,
  including after reopening the draft. Verify Source Photo only appears when a source is
  still present. Add another photo and confirm reading it preserves the existing edits and
  does not duplicate already-read shipment records.
- [x] **Offline Ready:** Owner confirmed on December 5 that the stop list starts directly
  below the green status and **Update Download** is hidden on both phones.
- [x] **Offline Download update prompt:** The owner confirmed adding a stop changed the
  route button, which opened the existing download with **Update needed** and
  **Update Download**.
- [x] **Offline update label:** The owner confirmed **Update Needed** looks good in the
  route footer. Screen reader label is **Offline Update Needed**.
- [x] **Offline stop status and update:** On December 5, the owner confirmed on iPhone
  and Pixel that Twin Peaks Lodge had a red status before the update and gold after it,
  and the route button returned to **Offline Ready**.
- [x] **Offline update review layout:** On December 5, the owner confirmed on iPhone
  and Pixel that the screen showed **1 stop needs an update**, the new stop was listed
  first, **Update Download** was at the top, and **Remove Download** was at the bottom.
- [ ] **Offline update review edge cases:** Verify the count and original route numbers
  with multiple affected stops, then confirm normal list order and no count after updating.
- [ ] **Offline download retry:** Verify an incomplete download offers **Retry Download**
  until a retry succeeds.
- [x] **Operations Map:** On December 5, the owner confirmed on both phones that
  the header clears the status bar and Back returns to the board.
- [ ] **Operations Map alternate entry points:** Check the map from active navigation
  and an alert, and verify canceling the location picker returns to the condition form.
- [x] **iPhone live turn list:** The owner confirmed the next-stop separator passed on
  December 5. During a multi-stop route, expand the
  top turn card and scroll past the arrival instructions. The separator above the following
  turns should say **Next stop · 152 Society Dr** or the destination’s street and unit from
  Today’s Route. Confirm the label advances to the right address after completing a stop
  and that the turn rows still scroll and collapse normally.
- [x] **Driving Alerts:** On December 5, both phones retained the 8-hour Settings
  choice, showed the correct Operations end time after a one-time 4-hour choice, and
  displayed **Driving Alerts ended** and **Turn Back On** in the expiry test.
- [ ] **Driving Alerts remaining coverage:** Check the default, remaining prompt paths,
  and cancellation of the reminder when stopping alerts early.

The manifest follow-up passed TypeScript and 50 focused tests. All four address spellings
were replayed against live Mapbox with the same lookup code verified on the hosted function.
Paid production builds remain on hold. No database migration is required for this follow-up.

### December 2 — owner field-test candidates

Owner confirmed the import and Start Route preview checks passed and approved commit,
push and new owner-only iPhone and Android production builds. Offline guidance and Intel
without a connection, live step-card scrolling, and iPhone Lock Screen review remain on
the field-test checklist.

December 2 field results and follow-up:

- [x] Route Preview stop count and markers passed on the owner's field test.
- [x] Expanded maneuver cards and scrolling passed on the owner's field test.
- [x] The iPhone navigation Lock Screen card passed the owner's field test.
- [x] Stop Preview opened from Today's Route and returned to it after Driver Reports and View/Edit Intel.
- [ ] Verify Offline Download stop details show a short address and one saved-status line.
- [ ] Verify locked notes open read-only in airplane mode on iPhone and Pixel, and are removed
  from the device on sign-out or download removal.
- [ ] Verify the locked note closes from the top-right X in both modes and Delete stays separate
  from Save and requires confirmation.
- [ ] Verify live View Route shows Offline Ready for downloaded routes and offline Stop Intel
  disables connected actions while downloaded Intel, reports, and locked notes can still open.
- [ ] Verify Today’s Route shows the FreightIQ stop badge on collapsed saved stops and the full stop type when expanded.
- [ ] On the next build, verify the centered up-chevron collapses the steps on both phones.
- [ ] On the next build, verify Retry lookup finds the saved stop after correcting an
  imported address. The owner already reproduced the original mismatch with One Touch Home.
- [ ] Verify Exclude collapses the manifest card and moves it below included stops. Reopen it
  and tap Include to restore its position among included stops.
- [x] Applied only migration 20261202163000. Live search found the saved business for Tom,
  Toms, and both apostrophe forms outside the nearby radius, and ranked it first near Montrose.
  All 604 saved stops remained, both name indexes were valid, and direct access stayed restricted.

### December 2 — connected-phone acceptance session

Owner is back on the Mac with both phones connected/unlocked. Preparing updated Dev builds
for yesterday's uncommitted scope. Android Dev build/install passed; iPhone native build is
blocked at linking by missing React Native symbols. The installed iPhone Dev app can
load the updated route screens from Metro. Updated native step cards still need an iPhone build.
45 focused manifest/offline/Lock Screen-data checks and TypeScript pass. Physical acceptance
is not yet claimed. Production91/58 preserved; no commit, push or store build/distribution.
Live Activity presentation requires a later production-capable candidate because Dev deliberately
disables activities. Keep the December1 checklist below as the acceptance queue.

- [ ] **Today’s Route polish:** amber Sequence Stops and Done buttons with icons and shorter
  helper text. Remaining stops show street and unit in compact rows. Repeated street lines
  show the full address for clarity. The next stop opens by default. Expanded rows show the
  full address, View Stop, Complete and Remove. The larger chevron stays at the right edge;
  Remove sits with the expanded actions. The footer groups download details, update/retry
  and removal under one offline control beside Manifest. Check layout and taps on both phones.

- Owner confirmed the Preview Card flash is fixed on entry and return.
- **Back to Stop styling:** owner confirmed the compact button.
- [ ] **Offline Download layout:** readiness and update action first. Stop coverage on demand. Successful downloads show only Offline Ready in the route footer.

- [ ] **Route stop preview:** View/Edit Intel and Driver Reports return through Back to Stop
  and preserve Route List or Route Map. Tapping the selected marker preserves the route preview.
  The header captures vertical drags before its tap control. Intel return refreshes the existing
  preview without recentering or replaying its opening animation when the stop stayed in place.
  Back to Stop uses the existing Map tab directly for unchanged stop coordinates to avoid
  replacing the preview screen. Verify those paths and the existing Delivery Zone return
  on both phones.

### December 1 — running review checklist after morning builds

- [ ] **Expanded navigation steps:** individual rounded maneuver cards with gaps, large arrows,
  bold distance above road/instruction and a visible Collapse Steps control. Native scrolling;
  expanded height fits above trip summary. iOS retains SDK table selection/data and reuses card
  views; Android retains existing step data. No shield/badge/routing changes. Android Kotlin
  compile passes; iOS card/delegate/controller-method typecheck against installed SDK and native
  syntax parse pass. Three road/step mapping/stationary-course regressions pass. Review both
  phones for scrolling, long roads/large text, current-step advancement, reroute and collapse.
  Changed native-navigation/FreightIQNavigation.swift, native-navigation-android/
  FreightIQAndroidNavigationView.kt, Active Route Execution spec and this list. Local/uncommitted,
  not installed in91/58; full iOS app build and physical acceptance remain pending.

- [ ] **Lock Screen navigation card:** larger arrow, prominent maneuver distance and road text;
  compact ETA/time/mileage to current stop. Dynamic Island layout/lifecycle unchanged. Optional
  state fields keep old payload compatibility. Widget typecheck against iPhone SDK, native syntax
  parse, two lifecycle/plugin checks and compiled Swift summary/compatibility test pass. Physical
  iPhone locked-screen/podcast/reroute/stale review remains pending. Local/uncommitted, not in91/58.
- **Field issue to monitor:** Dynamic Island missing during background navigation once; force-close,
  reopen/resume restored it. Cause unconfirmed. Owner will note preceding actions if it recurs.

**Test 5 passed:** owner confirms offline stop creation and reconnect sync passed in field use.
Test 4 (offline navigation/weak-signal route use) remains pending.

- [ ] **Whole-route offline Intel:** Download/Update also saves permitted core Intel, Delivery Zone
  coordinates and driver reports/notes for all remaining saved FreightIQ stops. One bounded guarded
  read retains existing limits/privacy; account-scoped copies are read back before Ready. Failure
  names stops and offers Retry Download; cancellation/account change stops follow-up work. Address-only
  entries retain route details without shared Intel. Inspection shows saved times; Update Download
  refreshes data. No database changes. TypeScript/scoped lint, seven orchestration checks, six coverage/message
  checks and five existing snapshot storage/privacy regressions pass;
  both-phone offline Intel/DZ/reports, restart, failure/retry and cancellation tests pending.
  Local/uncommitted, not in91/58. Existing per-stop offline limits preserved (50 saved stops/account,
  maximum500 reports per guarded batch); refusal cannot be labeled ready.
- [ ] **Offline download inspection:** compact rounded Offline Ready button opens a summary
  of installed road/map data and current stops inside/outside saved coverage. Separate View
  Download when update is needed. Whole-route Intel amendment above supersedes the original
  per-stop-only explanation.
  TypeScript, scoped lint, six offline coverage/message tests and diff check pass.
  Review on both phones; local/uncommitted, not in91/58.

**December 1 cold-start acceptance:** owner completely killed and reopened the app; all route
stops remained present and in the correct order. Test 6 passed. Test 4 (weak-signal/offline
route use) remains pending; Test 5 subsequently passed.

**December 1 field-test update:** owner reports navigation between stops and rerouting passed
without problems; voice guidance works in the background. Offline route/weak-signal use,
offline route use (test 4) remains pending; Test 5 subsequently passed. Saved sequence after
app reopening subsequently passed as recorded above. Do not mark these remaining checks accepted.

**Field acceptance — repeat import:** owner confirms backing out/reopening Review Manifest restores
the draft after the transient error. Adding the same seven deliveries reports zero added/seven
already in route clearly; no duplicates. Preserve current duplicate protection. Owner subsequently approved the append/replace/draft-footer follow-up below.


Owner requests a running list throughout today's field testing. Append new fixes here as they are
implemented; check boxes only after owner/device acceptance. Record investigation-only items as
pending rather than implemented. These follow-up changes are local/uncommitted and NOT in the
morning production candidates iOS91/Android58. Prior morning changes and release receipts remain
below and in ReleaseHistory.md.

- [ ] **View Route buttons:** Resume/Done, Edit Stops/Done Editing and Add Stop use matching
  compact rounded secondary buttons. Refresh Estimates is centered and fits its label. Existing
  actions unchanged; check appearance and taps on both phones. Local/uncommitted, not in91/58.
- [ ] **Navigation preview:** header shows N stops instead of final business name. Numbered map
  markers match the displayed request order; fit includes route and stop coordinates. Single-stop
  previews use 1 stop. Sizing, totals and navigation unchanged. TypeScript/diff pass; lint has only the existing
  unused abbreviateRoadText import warning.
  confirm numbering, legibility and full framing on both phones. Local/uncommitted, not in91/58.
- [ ] **Repeat-import flow (now approved):** Today’s Route shows compact Manifest draft · Review,
  with attention counts kept inside import. Importing into a populated route offers Add to Current
  Route / Replace Current Route / Cancel. Replacement warns about lost route stops/order/progress;
  saved FreightIQ stops remain. Validate and save replacement once without clearing first; protect
  active navigation, changed route/account, invalid inputs and overflow. Existing append duplicate
  handling retained; clear draft/photos only after successful route save. Clear Route stays below
  the list. Test both choices, cancellation, failure recovery and preserved progress on both phones.
  Validation:37 focused manifest/service/summary checks plus18 route regressions, TypeScript,
  scoped lint and diff pass. Physical acceptance pending; local/uncommitted, not in91/58.
- [ ] **Reopen manifest failure:** access/draft request exceptions no longer pretend owner access
  was denied. Separate connection/access-check and draft-loading messages with visible Try Again.
  Genuine allowed=false stays gated; no authorization bypass or draft deletion. Exact field trigger
  unconfirmed; test reconnect/reopen, retry success, account change and genuine denied access.
- [ ] **Clear Route button:** stays at the bottom of the list, now with visible background and
  red border/text. Existing confirmation and clearing behavior unchanged. Check appearance and
  Cancel on both phones. Repeat-import changes were separately approved after owner completed the tests.
- [ ] **Manifest matching progress:** header shows N stops read and a spinner with “Finding saved
  stops and addresses…” while lookups run; pending cards say “Looking for a match…” instead of
  Needs attention. Completed cards show their actual result. Final attention count appears after
  lookups finish. Covers initial import, Recheck Stop List and individual Save/Find lookup; clears
  pending UI on completion, cancellation/error and account change. Review progress on both phones,
  successful and failed lookups, cancellation and final attention count. Matching rules unchanged.
- [ ] **Sequencing Done button:** same compact visible background/border as Sequence Stops.
  Owner confirms sequencing works well in field use; this follow-up only changes Done styling.
  Verify Done remains obvious and returns to the normal route list with order retained.
- [ ] **Sequence Stops button:** visible compact button background/border; helper explicitly says
  “Use the Sequence Stops button to arrange the full route.” Review both phones, narrow layout and
  larger text; verify quick moves, entering sequencing and Done remain unchanged.
- [ ] **Possible saved-stop matching review:** collapsed card says “Needs attention · Possible saved
  stop match” when eligible saved candidates exist. Expanded view shows “Possible Match” and saved
  candidate cards before utility buttons; repetitive name/address explanation removed. Edit,
  Exclude/Include, Source photo, Retry lookup, Merge, Separate and Recheck Stop List use visible
  secondary buttons. Review Tanner Taylor/Bear Creek Lodge and Reid Rutherford Plumbing, multiple
  candidates, cancellation and explicit business-name confirmation. Matching/data guards unchanged.

Validation: both follow-up changes pass TypeScript, scoped lint and diff checks. Phone visual
review pending. Keep this list updated through the day and use it for the next Mac review.


### December 1 — follow-up manifest confirmation polish

Owner requests shorter saved-stop confirmation flow: collapsed unresolved eligible saved candidates
say Needs attention · Possible saved stop match. Expanded view shows Possible Match, then selectable
candidate cards before all utility actions. Suppress redundant same-address/name paragraph when
saved candidates are present; preserve photo-review direction, candidate town/ZIP notes and explicit
business-name confirmation dialog. Edit/Exclude/Source photo/Retry/Merge/Separate/Recheck controls
use existing secondary button styling. No lookup/selection/merge behavior changes. Local/uncommitted,
not included in91/58; both-phone visual acceptance pending.


### December 1 — follow-up Sequence Stops button polish

Owner requests an obvious Sequence Stops button for new users. Use the existing compact secondary
button treatment (visible border/background); helper now says “Tap or hold a stop number for quick
changes. Use the Sequence Stops button to arrange the full route.” Done and reordering behavior
unchanged. Local/uncommitted; not included in production91/58. Phone visual review pending.


### December 1 — owner-approved commit, push and production candidates

Owner approves committing/pushing this batch and starting replacement owner-only production builds
before leaving for work. Physical acceptance: route footer/wording, quick and compact sequencing
(order persists after Done), Meredith manual match, Artistic correct match/automatic merge,
Clark’s name-change confirmation, Element52 Intel, Pixel preview actions, both-phone Quick Intel
safe area, offline edit/save/reconnect sync and reopened preview values. Preview reconnect remained
stale during test; direct phone read succeeded and Dev reload/reopen restored values. Automatic
in-place refresh needs additional real-device retest; do not claim fully accepted. New offline stop
creation, download/update, navigation and cold-start sequence persistence remain field checks.
97 focused checks plus18 route regressions and isolated database checks passed; TypeScript passed.
Existing lint warning remains. Owner scope excludes unrelated bot-protection and training specs.
Build/distribution/install status will be recorded separately; no public or wider tester rollout.
Source dc9aee8 committed and pushed. iPhone91 finished/uploaded/processed and assigned only to
Team(Expo), Internal,1tester; notes saved/reloaded. Android58 finished, exact AAB verified and submitted in release13 to one-person Owner Field Test;
Publishing overview confirms58 / Changes in review. Google checks/approval/download pending.
Neither replacement installation nor production field acceptance confirmed. See ReleaseHistory.md.



### November 30 — running owner review checklist

Keep this checklist updated as today's fixes and polish are added. Check an item only after owner
visual/function acceptance; passing automated checks does not mark a phone review complete.

**Already delivered:** iPhone1.0.2(90) production build uploaded and installed by owner; Apple console
verified Team(Expo), Internal,1 tester, zero individual/external groups; test notes saved and verified.
Android1.0.2(57) built, verified and submitted to the one-person Owner Field Test track. Last verified
Play state: Changes in review; download availability has not been rechecked.

**Next-build improvements — implemented locally, uncommitted; Dev phone testing underway:**

**December 1 owner acceptance:** compact Sequence Stops looks good on both phones; moving stops
works and order remains after Done. Owner accepts revised route footer and Stops Remaining/helper
wording. App-reopen persistence, active-stop protection and the remaining manifest/offline checks
are still pending. No new production builds started.

- [ ] December 1 route wording: Stops Remaining replaces Upcoming. Normal-list helper says
  “Tap or hold a stop number for quick changes. Use Sequence Stops to arrange the full route.”
  Both quick moves and compact sequencing remain available. Owner confirmed Sequence Stops
  looks good on both phones, moves work and order persists after Done; reopen persistence
  and active-navigation protection remain pending. Wording visual review pending.

- [ ] December 1 Sequence Stops (approved): compact numbered business/street rows; hold to drag,
  tap to choose any upcoming position, Done returns to normal cards. Utility/start/completed controls
  hidden while arranging. Moves save immediately; active destination stays first/immovable.
  TypeScript, scoped lint, 18 route checks and diff pass. Review both phones and reload retention.
  Governing amendment: build-specs/FreightIQRouteBuilderV1BuildSpec.md.


- [ ] December 1 route-footer revision: owner rejected stacked utility pills on physical review.
  Import/Review Manifest and offline controls now share one compact inset surface with smaller
  labels; Start/Resume remains separate. TypeScript/scoped lint/diff pass; phone review pending.

- [ ] Quick Intel safe area: full-screen modal now owns its safe-area provider so its heading
  and close button clear the status bar/Dynamic Island. Verify opening, closing, scrolling and
  Save/Cancel on iPhone and Android. Physical review pending.

- [ ] Possible saved-stop match: Meredith Bagby6515CountyRd60M, Placerville81430 now offers
  the saved Residential Remodel/Telluride81435 location for manual confirmation. Expanded review
  says Possible saved stop match. Confirm location; both addresses remain visible. Confirm/reopen/
  Recheck/append, cancel and select located address instead. Never auto-link town/ZIP conflicts.


- [ ] Pixel8 stop-preview actions: Add Stop uses the space reserved for the absent tab bar;
  action shelf sits outside the scrolling details and cannot shrink. Icon/label tiles measure their
  natural height, so labels remain visible. Verify normal map and Add Stop at default/larger text,
  long business/address text, all action buttons, collapse/expand and return from Intel/DZ.


- [ ] Today's Route bottom controls: compact document button says Import Manifest with no draft and
  Review Manifest while a saved draft exists. Show selected stop count/needs-attention and Not added
  to route yet. Review empty/populated routes and returning from import; after successful addition,
  draft/photos are deleted and button returns to Import Manifest. No post-add archive/View Manifest.
- [ ] Offline Route bottom control: content-sized Download/Update Offline Route or Offline Ready
  control above primary Start/Resume navigation. Verify progress, cancellation, errors and removal;
  an old download with an empty route says Offline Route Saved rather than Update available.
- [ ] Business-led saved-stop matching: Artistic Systems with/without LLC and with missing unit or
  bare A identifies Artistic UnitA, never silently Distilling UnitB. Omitted unit with multiple eligible
  saved businesses requires driver choice. View Stop Intel must open the confirmed business.
- [ ] Saved-business confirmation: a different name at the same address cannot auto-link. Multiple
  eligible saved businesses require selection; confirmation shows both manifest/saved names and
  addresses and explains the route name. Legacy wrong links require review; changed/conflicting
  identity invalidates confirmation. Verify Clark’s Market/BCC, cancel, reopen and route addition.
- [ ] Incomplete saved addresses: Element52 links to its existing Intel/DZ using strong name, matching
  locality and nearby saved map location. Different branches/explicit unit conflicts remain reviewable.
- [ ] Automatic shipment merge: both Artistic entries become one delivery with both source shipments,
  first list position and explicit UnitA retained. Verify distinct units/exclusions/manual splits stay separate.
- [ ] Import versus route sequencing: delivery Move up control removed. Review section says
  Review your manifest here. Add other stops and arrange your route in Today’s Route. Source-photo Move page up
  also removed December 1 with owner approval. Page numbers/removal remain; route reordering unchanged.
- [ ] Manual Merge picker: Merge replaces Combine with next. Select any other included delivery
  above or below the starting stop, review both full addresses, then confirm. Starting stop keeps
  name/address/relative position and all shipments; combined location requires review again.
  Verify cancel, last-row merge, nonadjacent merge, excluded choices and Separate shipments.
- [ ] **Recheck Stop List**: renamed from Refresh saved stops; progress and retry messages agree.
  Rechecks all selected reviewable entries, including located/saved entries; newly created Black Dog
  is found, wrong links flagged for confirmation and confirmed same-delivery shipments combined. No photo reread, route append,
  route reordering or shared-stop creation. Verify edits/photos and private locations survive refresh/failure.
- [ ] Bottom utility control: compact Recheck Stop List below the cards. Add missing delivery removed;
  add pickups/other stops through Today's Route. Verify no manual-new-entry path remains in import.
- [ ] Correction editor keyboard: Edit delivery retains correction fields and Save/Cancel. Header Hide
  Keyboard stays visible; keyboard Done and dragging also dismiss it. Verify on both phone keyboards.
- [ ] Compact manifest cards: collapsed card shows business and street only, with disclosure chevron
  and subtle attention indicator. Tap row to reveal full address/unit/town/ZIP, match status and existing
  actions. Separate Details button removed. Review long names, expand/collapse, Map/Intel returns,
  editing/exclusion and adding the reviewed stops to the route.

**Validation recorded:**78 focused matching/intake/search/storage/service/draft-summary checks plus18 route checks,
TypeScript/scoped lint/diff checks pass. Layout changes pass TypeScript/lint. Phone visual/function
acceptance, final reviewed commit and replacement owner-only builds are pending. Unrelated bot/training
specifications are outside this batch and must stay untouched.

**November30 flow decision — approved and implemented locally:** Keep automatic draft/photo deletion
only after successful route append. No manifest archive or post-add View Manifest. Focus-aware,
account-scoped draft summary controls Import/Review label and pending message. Manifest/offline
utilities moved below route content, above primary navigation and tab bar. Three new summary tests
cover pending counts, return-after-clear, unread photos and stale account responses; existing storage
cleanup tests pass. TypeScript/scoped lint/diff checks pass. Phone visual acceptance pending.

**Missing-stop flow — final owner decision, implemented locally:** Remove Add missing delivery instead
of adding another map/search path inside import. Import reviews extracted deliveries only; Today's
Route already provides search/add for pickups and other additional stops. Helper text directs drivers
there for extra stops and sequencing. Correction editor retained only for existing extracted entries;
header Hide Keyboard, keyboard Done and drag dismissal added. Missing/stale edit IDs cannot append a
new entry. Supersedes the earlier map-picker proposal; no import-search mode built. TypeScript, scoped
lint and diff checks pass. Uncommitted, phone visual/function acceptance pending.

**Clark’s Market/BCC — implemented locally:** explicit saved-business confirmation now replaces
the earlier unique-address/different-name fallback. See the owner checklist above. No live records
or installed-route entries were changed. Phone acceptance remains pending.

**Agreed next development direction, not implemented in this batch:** geography/road-based sequencing
with right-side delivery/right-turn preference, sensible outward/return flow and zones as optional local
knowledge. Driver reviews proposed order; reviewed learning is a later connection. Current imports
retain manifest order. Further cleanup of expanded card actions is deferred beyond this first layout pass.


### November 30 — compact manifest review polish approved

Owner requests compact expandable cards showing business and street only, with full address/status/
actions inside. Import review now uses a whole-row disclosure with chevron, expanded accessibility
state and a small unresolved indicator; prior Details button and collapsed status/message blocks
removed. Existing detail actions preserved. Recheck Stop List and Add missing delivery moved below
all cards as compact tertiary controls that wrap to fit available width. Full-width Add to Route
confirmation stays distinct. No matching/data behavior changes in this polish. TypeScript/scoped
lint/diff checks pass. Local/uncommitted; physical visual acceptance and new owner builds pending.

### November 30 — approved business-led manifest matching correction

Owner approves combined fix for wrong/missed saved matches, duplicate shipments and live refresh.
Local implementation prioritizes compatible business names; recognizes legacy bare single-letter
unit suffixes; supports incomplete saved street addresses with town/state, known ZIP and500m map
confirmation; blocks conflicting explicit addresses/units and ambiguous branches. Same confirmed
saved identity merges shipments in first position with explicit-unit display; exclusions and manual
splits remain separate. Recheck Stop List performs fresh guarded reads for located/saved entries,
reuses location evidence, preserves edits/photos/evidence and reports individual network failures.

72 focused regressions plus18 route checks, TypeScript, scoped lint and diff checks pass. All code
changes uncommitted; both-phone acceptance and replacement owner builds pending. Installed90/57
retain old behavior. Preserve prior route-screen polish and unrelated bot/training specifications.
No database/shared-stop/credential/audience change or deployment. See manifest build spec receipt.


### November 30 — owner-only production manifest candidates built

Owner requests real production builds and existing owner-only group assignment. Runtime source
`2d5bbef50277a9e6fcbe9548884bd131e59ac840`; packaging source
`8b7550995dba8f39805bc9e767939b2d19d11dfa`, local clean-main, not pushed.
Both signed store builds finished: iOS1.0.2(90), EAS bbe6934f-60a6-45e9-a298-9558922967fd;
Android1.0.2(57), EAS cfa3a38d-4526-4766-bb4e-e43689723aac. Exact downloaded artifacts verify
production identity/backend, standalone bundle, manifest entry, native3D/navigation, valid signature
and debugging disabled. IPA has Live Activity extension, production entitlements and existing keys.
No Mac endpoint. Archive380 tracked files match committed source; canonical shared address helper
included; all other backend, generated native Dev projects, local env and unrelated docs excluded.

IPA SHA256:13131567dd9a770d9277899cb973ed5232a2cebbedbf7e5fad970c0a78a9ac7c.
AAB SHA256:c3d52a1a96787971fc7915e49980a6bcc5de2d282dd9b75bd787f2982a7530df.
iOS standard submission2f5c7839-ef87-406c-a9d4-82e895a0a486 succeeded. Enterprise-only changelog
option rejected the first scheduling attempt; standard exact-ID upload succeeded. Notes must be
saved in Apple console. Team(Expo) verified one internal owner tester before upload; session then
expired, final console audience check pending renewed sign-in. Owner confirms latest production
build installed on iPhone and supplies route-screen screenshot as polish feedback.
Android Owner Field Test verified one-person list selected, ten-person Internal Testers unchecked;
exact57 AAB uploaded,56 excluded. Publishing overview confirms exactly one Owner Field Test change
sent:57 / Changes in review; Google quick checks/review/download availability pending. No devices
lost versus56 (12,003 phones/6,224 tablets). Only optional deobfuscation warning.

Standalone Release Dev apps previously passed disconnected launch, retained twelve-stop route,
manifest entry, Intel/DZ/3D and navigation on both phones. New production real-drive testing remains
owner work. No public/wider distribution, sequencing or learning activation. Preserve bot/training specs.

Owner requests separate route-screen polish: remove edge-to-edge import strip, integrate manifest
as empty-route primary action and compact inset action for populated routes. Local implementation
in todays-route.tsx and shared manifest AppIcon; TypeScript, scoped lint and diff checks pass.
Uncommitted, not included in90/57, physical visual acceptance pending. No import/data behavior change.

### November 29 — manifest intake accepted; standalone owner field builds approved

Owner approves final review, commit and standalone build preparation after physical acceptance
on iPhone and Pixel. Both phones import the twelve-stop manifest, add12 stops/0 existing,
and pass Today’s Route/list/map inspection. Saved-stop Intel, map/return flows and clearer shared
green Stop/blue truck DZ pins are accepted. Pixel native3D imagery/returns verified; iPhone native3D
clear imagery/correct area/pins accepted after restoring its historical520m/35-degree/altitude220,
south-offset camera baseline. Owner explicitly defers closer iPhone zoom. Android camera unchanged.
Do not retune accepted framing. Temporary native diagnostics and phone log removed.

Intake reads up to8 photos, preserves shipment evidence, groups deliveries, matches saved stop IDs,
locates private addresses and appends atomically to account-scoped Today’s Route. Standard road
abbreviations, slight street-word spelling differences, omitted units and verified postal/municipal
town differences are shared matching behavior, not manifest-specific aliases. Contradictory explicit
addresses/units and ambiguous deliveries remain reviewable. Photos/drafts stay private; no shared
stop is created for a residence. iOS photo paths rebase safely after app container updates.

Hosted extract-mobile-manifest v4 is active with JWT verification and the existing owner/two-test
account allowlist. Server-only provider keys and content-free quota controls stay in place.
Previously approved deployed migrations:20261128145008 usage,20261128160357 guarded locality,
20261128170938 canonical address search. Shared data verified577 stops/577 reports at that deployment.
No new backend, auth, key or shared-record mutation is part of final packaging.

Final local verification:63 intake/search/geocoding/storage/availability checks and18 route checks
pass; TypeScript and diff checks pass; scoped lint has0 errors/4 pre-existing warnings. Both native
Dev builds pass and are installed. Native3D capability now requires compiled viewer plus key;
local iOS pods must be configured with the existing3D key before building. The four capability
checks cover stale JS config and native-unavailable behavior.

Current mobile import preserves manifest order: automatic sequencing and production use of Routing
Lab lessons are the next separate slice. Lab approval does not currently make lessons active in
mobile. Proposed future scope is road/truck-aware baseline order without zones plus applicable
approved knowledge and reviewed driver corrections; no optimizer/learning implementation here.

Commit only this approved intake/search/map work and related receipts. Preserve unrelated bot and
training specification changes. Standalone local Release copies of the Dev apps are approved for
these two phones using existing signing and real backend, with owner-only manifest flag enabled.
They must pass server-disconnected launch and phone checks before being called field-ready.
Commit and standalone build/install evidence is pending below; no store submission/distribution
or public release is authorized or performed.

### November 26 — accepted fixes approved for owner production candidates

Owner accepts repeat-search cleanup on both physical phones, iPhone road-name/readability fixes,
and Pixel navigation road names. Explicit approval to commit, push and create production builds
for established owner-only test groups. Seven focused checks, TypeScript, both native Dev builds
and diff review pass. Include map search cleanup, road-name-first live/preview labels and consistent
iPhone expanded-row styling. Preserve unrelated bot/scrape and training specifications. No backend,
credential or broader audience changes. Source `0dd1eaa5fb1c16d48174078cf657b325912b4994` pushed on clean-main. iPhone 1.0.2 (89)
finished, exact IPA verified, uploaded/processed; notes saved and only Team (Expo), Internal,
1 tester plus zero individual/external testers confirmed. Ready in TestFlight. Pixel 1.0.2 (56)
finished, exact AAB verified and submitted to established one-person Owner Field Test only.
Publishing overview confirms code 56 / Changes in review; Google approval and download availability
pending. Full receipts in ReleaseHistory.md. Production installation/real-drive acceptance remains
owner testing.

### November 26 — expanded iPhone step readability

Owner confirms live Patterson Rd name, but screenshot shows some expanded rows in small black
text against night background. Formatter captured transient UILabel defaults before SDK appearance.
Use consistent 30pt medium scaled primary text and explicit active navigation day/night colors;
secondary text also uses theme colors. SDK arrows, distances, row associations and routing unchanged.
Seven focused checks pass; refreshed iPhone build compiled, installed and launched.
Physical expanded-list scroll/reopen and day/night acceptance pending.
Uncommitted; unrelated work preserved.

### November 26 — physical testing and preview instruction consistency

Repeat-search accepted on both physical phones using test stops. Updated Dev native builds
installed on both. Owner screenshot then exposed preview Details still using provider instruction
name/reference pairs. Preview steps now carry supplied road name and reference; display removes
only that exact combined pair and applies existing abbreviations. Missing names retain provider
instructions. No routing, voice or stored data changes. Seven focused checks and TypeScript pass.
Refreshed iPhone and Pixel Dev builds compile, install and launch successfully.
Physical preview/live road-name acceptance pending. Uncommitted;
no production build or publishing requested. Unrelated specs preserved.


### November 25 — new search clears the previous stop preview

Owner reports overlapping search results and the old preview after selecting a stop and searching
again. Direct Codex Edit: focusing the map search clears the prior selection/entrance, hides its
preview, removes the temporary search pin and clears preview-return state without invoking
close-card navigation. Editing text also clears any still-selected preview. Shared map screen
covers iPhone and Pixel. Existing result selection still opens the newly selected stop.
TypeScript passes; scoped lint has zero errors and one existing hook-dependency warning.
Diff reviewed and whitespace check passes. Physical repeat-search acceptance pending.
Uncommitted, no new builds requested.
Unrelated specs and the separate pending road-name-first correction preserved.

### November 25 — Mapbox road name always precedes references

Owner approves the simpler rule: use Mapbox's supplied road name first on both platforms;
use a reference only when the name is missing. iOS destination references remain a final fallback.
Removed numeric/letter/highway exceptions. Native primary banners and expanded rows share the
same selectors. iOS actual step names precede exit names. Existing screen abbreviations apply.
Live Mapbox replays confirm North 1st Street / ref 26 and Patterson Road / ref F.
Updated regressions require the supplied name even when references are US 50, I 70 or CO 141;
missing/blank names still fall back without inventing a road name. Routing/voice unchanged.
Six display/navigation tests and executed Kotlin road-title/display checks pass. Diff reviewed and
whitespace check passes. Physical acceptance pending; uncommitted and not in iPhone 88 / Pixel 55.
No production build, commit or push requested for this later correction; unrelated specs untouched.

### November 25 — abbreviation owner candidates delivered

Both phones physically accepted refreshed Dev builds. Owner approved commit/push and production
candidates. Source `5294fc3e851c9b7c1779316774168b47768ad662` pushed on clean-main.
iPhone 1.0.2 (88) finished, exact IPA verified, uploaded/processed; field notes saved and only
Team (Expo), Internal, 1 tester plus zero individual/external groups confirmed. Ready in TestFlight.
Pixel 1.0.2 (55) finished, exact AAB verified and submitted to the existing one-person Owner Field
Test track only; Publishing overview confirms code 55 / Changes in review. Google approval and
installation availability pending. Full receipts in ReleaseHistory.md. Real-drive acceptance remains
owner testing. Unrelated bot/scrape/training specs remain untouched and excluded from archives.

### November 24 — app-wide street-type display abbreviations

Owner requests shorter road types across app displays, including live guidance and route list.
Engineering / Direct Codex Edit: shared display helper for common road types (Dr, St, Rd, Ave,
Blvd, Pkwy, Ln, Ct, Cir, Ter, Trl, Hwy, Fwy, Expy, Tpke, Pl, Sq, Cres, Aly). Format first street
line of full addresses; preserve locality, raw/editable addresses, search/routing data and spoken
Mapbox guidance. Address-only stop names format for display; business names remain unchanged.
Owner additionally approves N/S/E/W for directional street prefixes and suffixes across those
same displays. Shared TypeScript and native Swift/Kotlin formatting now applies these directions;
city names and business names remain intact. Standalone compass labels remain readable.
Equivalent Swift/Kotlin vocabulary covers native turn/expanded steps/current-road labels, iOS
Live Activity text and turn notifications. Provider basemap artwork/labels remain provider-owned.

TypeScript passes; scoped lint zero errors/three existing warnings. Six display/navigation tests
pass, including executed Swift cases and native table parity. Kotlin formatter compiled/executed
against the same regression cases; unsigned iPhone Debug build succeeds. Physical iPhone and Pixel visual acceptance passed November 25 on refreshed native Dev builds.
Owner approves commit, push and production builds for the established owner-only groups.
Production packaging/distribution pending; unrelated bot/training specifications remain untouched.

Changed files: utils/address-display.ts; tests/address-display.test.cjs;
native-navigation/FreightIQNavigation.swift; native-navigation-android/FreightIQAndroidNavigationView.kt;
utils/operations-board.ts; app/active-navigation.tsx; app/(tabs)/stop.tsx;
app/(tabs)/(map)/index.tsx; app/(tabs)/(map)/todays-route.tsx; app/(tabs)/(map)/search-collection.tsx;
app/(tabs)/(map)/operations.tsx; app/(tabs)/(map)/operations-compose.tsx;
app/(tabs)/profile/recently-removed-stops.tsx; components/route-plan-sheet.tsx;
components/quick-intel-sheet.tsx; components/move-stop-editor.tsx; docs/CurrentBuild.md.

### November 24 — owner candidates delivered; Pixel review pending

Source `bc0d0e4568af04346a02b84440654cd1d8b51880` pushed and local matches origin/clean-main.
iPhone 1.0.2 (87) finished, downloaded/verified, uploaded and processed; owner field notes saved.
Fresh App Store Connect view confirms only Team (Expo), Internal, 1 tester and zero individual
or external testers; ready for owner TestFlight installation. Pixel 1.0.2 (54) finished,
downloaded/verified and submitted
to existing one-person Owner Field Test only; Google review/availability pending. Full IDs and
verification/remaining gates in ReleaseHistory.md. No broader distribution or unrelated-spec changes.

### November 24 — owner approves publishing all yesterday/today fixes

Owner explicitly approves commit, push and both production candidates to existing owner-only
TestFlight Team (Expo) / Google Play Owner Field Test groups. Include nearby/partial address search,
confirmed-locality retry, Dev iPhone alerts cleanup, connector title/clipping, locked-note dark theme,
and Android preview-control spacing. Preserve unrelated bot/scrape and training specifications.
Twenty-eight focused checks, TypeScript and diff check pass; scoped lint has three existing
warnings (one map hook dependency and two unused stop variables). Dev alerts passed physical acceptance; final search and remaining polish acceptance
remain owner field testing, explicitly not reported as passed. Use established production navigation
profiles; no public/broader release, backend deployment or credential/platform reconfiguration.

### November 24 — confirmed-locality fallback for empty nearby address searches

Direct Codex Edit within approved nearby-search scope. Coordinate-only Mapbox suggests can return
zero addresses for a short number. If local address suggestions are empty, reverse-resolve the
phone/map center with existing Mapbox reverse service, retry using documented near=city,state,country,
keep the original query, bounds, session and cancellation. Cache confirmed locality up to five
minutes within 5km. Successful primary and explicitly targeted-town searches do not retry;
optional lookup failures preserve primary results. No guessed compass directions/new provider.
Partial street queries now discard unrelated fuzzy primary addresses before nearby ranking.

Live exact-phone-center helper verification: 240 returns 2403 Riverside Parkway, Grand Junction;
selected result retrieves valid coordinates. 240 S returns nearby South addresses; 240 S Mahone
returns only 240 Mahoney Drive, Telluride. Mapbox coverage is not exhaustive; numeric prefix
completions can include longer house numbers. Twenty-eight regression tests pass, TypeScript
passes, scoped lint zero errors/one existing unrelated hook warning; diff whitespace check passes.
Temporary diagnostics removed. Final phone acceptance and remaining yesterday polish checks
pending. No commit/push/build yet. Unrelated bot/training specifications must remain excluded.

### November 24 — phone capture exposes bare-number provider limitation

Owner selects All and enters 240: no results. Temporary Dev request capture confirms actual
phone center 39.07319,-108.48105, token present, discovery enabled, HTTP 200 with zero Mapbox
suggestions. Replayed exact center/bounds: address-only returns zero even without bbox;
unfiltered/unbounded returns Virginia/Florida/New York. Earlier approximate-center test returning
2403 Riverside Parkway did not establish phone acceptance. Do not call this fixed. Adding street
text returns nearby addresses. Do not fabricate direction guesses for number-only searches.
Temporary capture code removed. General nearby ranking and partial street changes remain;
bare-number autocomplete unresolved. No commit/push/build.

### November 24 — bare house-number nearby autocomplete correction

Owner reports 240 still returns Virginia/Florida/New York. Bare house numbers now use the same
regional bounds and address-only provider filter as directional address prefixes; no variation
requests or hardcoded address. Live provider check for 240 near Grand Junction returns a local
Grand Junction address (2403 Riverside Parkway), not nationwide matches. Seventeen helper/ranking
tests pass. Phone acceptance pending; no commit/push/build.

### November 24 — nearby-first unified location results and scope review

Owner approves nearby relevance first, FreightIQ preference among nearby matches, farther places
later, explicit town priority; asks to inspect Stops/Cities/Drivers. Direct Codex Edit: unify All's
stops and places ahead of Cities/Drivers. Group by <=50km, <=200km, farther, unknown distance;
within group FreightIQ first, then distance, text relevance, stable provider order. Target locality
present in query outranks phone proximity when identifiable in returned context/address.
Stops-only uses the same distance ordering, no three-stop display cap. Mapbox absent/null/negative
distance is unknown (not zero); full addresses retained; numbered street queries request address
results rather than city/postcode/POI suggestions. Existing retrieval/session/auth guards retained.

Repository city/driver SQL inspected: exact name, prefix, fuzzy similarity, then deterministic
name order; neither response contains coordinates. Those filters remain relevance-based and are
not falsely presented as proximity sorting. No backend change/deploy. Ranking is over returned
candidates, not a claim to exhaust all provider/database records.

Sixteen address/ranking tests pass; TypeScript and scoped lint pass with one existing unrelated
hook warning. Pending phone checks: All/Stops nearby order, saved-stop badge and selection,
Cities/Drivers filters, distant explicit town, 240 S progressive typing and address-variation pin.
No commit/push/build yet; preserve prior improvements and unrelated specifications.

### November 24 — partial address fallback acceptance correction

Owner further clarifies autocomplete should begin at 240 S and all map searches start nearby.
Standalone compass abbreviations expand before provider lookup (S to South, not Street), with
no direction removal before three street letters. Regional bounds apply to original partial
address query as well as retries. All map search requests use a cached phone position no older
than 120s/accuracy <=2000m when available and permitted; otherwise map center. No new permission
prompt or GPS subscription. Explicit locality remains unrestricted. Existing place sorting is
variation candidates first, then original name/address text tiers, distance within equal tiers when
provider distance exists, otherwise provider order. Source sections remain separate.
Eleven helper tests pass; partial phone acceptance remains pending.

During both-phone checks, owner enters 240 S Mahoney / 240 South Mahoney before Dr and sees
unrelated Mapbox suggestions. Owner approves extending fallback to this typing stage. Recognize
house number + explicit compass direction + street fragment (minimum three letters), even before
street suffix. For partial queries try directionless variation first; match exact house number and
street-word prefix, retaining explicit comma-separated locality/ZIP constraints. Label candidates
and preserve primary results/session/proximity/cancellation. At most two optional requests;
no road/address-specific hardcoding or automatic pin selection.

Owner retest then exposes unfinished-word rejection (Mahone) and distant primary prefix matches
suppressing retries. Partial matching now accepts the incomplete last word; partial queries still
try the directional variation even if a primary prefix matches elsewhere. Optional retries without
an explicit locality use a roughly 200km map-centered bounding box to keep suggestions regional;
queries with locality remain unrestricted. Original provider results remain below labelled matches.
Ten focused tests pass. Live checks for Mah/Maho/Mahon/Mahone and spelled South recover Telluride
first with Grand Junction map center. TypeScript and scoped lint pass (existing unrelated hook warning). Physical
Dev retest remains pending; no production build or commit yet. Prior full-address test passed once
owner typed Dr; Dev Driving Alerts background cleanup physically passed this morning. Remaining
pending features and unrelated work preserved.

### November 23 — Pixel preview satellite-control spacing

Owner screenshot shows fixed top=150 map-style button overlapping expanded stop preview/close.
Scoped map-layout correction for Android: anchor preview control below measured search input,
measure control height, reserve 12px gap and cap preview height within actual map viewport above
its bottom inset. Preview body scrolls when expanded so content remains reachable. Accessibility
preview top and height reserve the same control space; route Add Stop uses its actual search top.
iPhone control positioning unchanged. TypeScript and scoped lint pass (one existing unrelated hook
warning). Physical Pixel expanded/collapsed, large text, satellite toggle/close and route-add
inspection remain pending.
No commit or builds; preserve accumulated changes and unrelated specifications.

### November 23 — primary banner secondary-text clipping

Owner screenshot shows I 70 plus Green River duplicated/clipped above lane guidance. SDK source
sets primary numberOfLines=1 and baseline constraints when a secondary instruction exists.
FreightIQ override forced two lines and appended destinations, duplicating SDK's secondary label.
Scoped correction: preserve SDK primary line count; append optional destination detail only when
SDK provides more than one primary line. Separate secondary instruction and lane guidance remain
SDK-owned. Road-first title, connector label, arrow/distance unchanged. No route changes.
Unsigned iPhone Debug compilation and existing road-title/step-association checks pass. Physical
I 70/Green River plus long-road-name/lane-guidance inspection remains pending.
No new builds; preserve accumulated changes and unrelated specifications.

### November 23 — locked personal note theme polish

Owner reports white locked-note editor while using dark mode. Scoped Direct Codex Edit: reuse
existing stop-screen theme styles for the modal/safe area, keyboard-avoiding background, heading,
card, label, input and helper text. Placeholder, selection and iOS keyboard colors follow theme.
Create/edit share this editor. No note content, authentication, storage or privacy behavior changed.
Physical light/dark create/edit and keyboard inspection remain pending. Hold production builds;
leave accumulated navigation/search/Dev-alert and unrelated specification work intact.

### November 23 — unnamed connector banner destination label

Owner approves repeatable correction after direct Mapbox replay shows US 550 right turn onto
unnamed 33.266m connector, then right onto County Road 17 / CR 17. Direct Codex Edit to iPhone
primary banner only. Prefer the maneuver's own road metadata. If absent, an ordinary turn onto a
positive-length unnamed connector of at most 75m may show "To [road]" from the immediately
following non-arrival step in the same leg. No scanning farther steps, road-specific hardcoding,
route changes or arrow/distance changes. Other missing-name situations keep SDK instructions.

Swift resolver checks cover CR 17 plus unrelated Oak Street, named-road precedence, invalid/long
lengths, non-turns, missing following name and arrival rejection. Existing expanded-row association
checks and unsigned iPhone Debug compilation pass. Physical iPhone guidance acceptance remains pending.
Hold production builds; leave address fallback, Dev-alert cleanup and unrelated work intact.

### November 23 — iPhone Dev Driving Alerts background cleanup

Owner identifies Start Alerts used in Dev before production; blue iOS location indicator opens
Dev. Existing code requests its indicator and background task, independently of ActivityKit.
Owner explicitly selects: stop Dev alerts when leaving Dev, preserve production background alerts.
Direct Codex Edit: iPhone Dev bundle only; reconcile saved/orphan native alert tasks on UI launch,
stop on background, clear saved session through existing stop flow, no automatic restart. Serialize
Dev cleanup and invalidate in-flight starts so permissions/network/native-start/storage races cannot
leave a late alert task alive. Inactive permission dialogs do not trigger background cleanup.
Production iPhone and all Android variants retain their current background behavior. Native
navigation GPS and ActivityKit untouched. This addresses Driving Alerts, not every possible source
of a blue location indicator.

Five focused lifecycle tests cover startup/background/orphan cleanup, late native Start, unchanged
production and Android behavior. Physical Dev Start Alerts/background/return plus concurrent
production-alert checks remain pending. Changed root layout and operations-driving-alerts utility;
new tests/dev-driving-alert-lifecycle.test.cjs. No commit/push/build requested; hold production
builds as directed. Pending address fallback and unrelated bot/scrape/training work preserved.

### November 23 — address variation fallback

Owner approves general map address-search fallback after Mapbox fails the full 240 South Mahoney
Drive, Telluride address but returns 240 Mahoney Drive when South is omitted. Direct Codex Edit;
map search only (also used by route Add Stop), no provider switch or stop-editor changes.
Try original first. Only numbered street-address queries with a recognized suffix can retry, at
most twice: expanded street abbreviations and omission of a leading compass direction. Retain
house number, remaining street name, units and locality. Add only provider-returned matching
number/street/locality candidates, deduplicate by Mapbox ID, preserve original results and label
alternatives for driver confirmation. Same session/proximity/country and cancellation; optional
fallback failure preserves primary results. No automatic pin selection or fabricated coordinates.

Six focused tests, TypeScript and live provider replay pass: exact full address recovers Telluride
240 Mahoney Drive as a labelled alternative. Scoped lint has zero errors and one existing unrelated
hook warning. Physical iPhone/Pixel search/select/map-pin/route-add acceptance remains pending.
Changed map screen, new utils/address-search.ts, tests/address-search.test.cjs and this record.
Not committed/pushed/built. Preserve unrelated bot/scrape and training work.

### November 23 — production stale Island / cold-link recovery correction

Owner reports build 85 retains a crossed navigation-arrow Island after closing FreightIQ and
its tap opens a black screen. Inspection finds production orphan cleanup only on guidance start,
while cold Live Activity links enter active-navigation and its redirect can race the startup cover.
Engineering / Direct Codex Edit: clear prior-process navigation activities in AppDelegate launch
for both variants; normalize only initial navigation Live Activity links to normal startup before
router mount. Warm links and unrelated deep links remain unchanged. Keep Dev suppression and
production guidance activities. No route/GPS/rerouting changes. This does not promise execution
after iOS kills a process: old cards are explicitly ended when the app next launches.

TypeScript, four focused link/lifecycle/plugin checks and unsigned native Debug compilation pass.
Physical production force-close/Island-tap plus warm-navigation return remain verification gates.
Owner now approves commit/push and a new owner-only iPhone production candidate for work today.
Not included in build 85. Use the existing production-road-restriction-test profile and only
Team (Expo), Internal, 1 tester; no Android build or broader distribution.
Source `85522574eeaad97056dc6d9158ff267147273ee6` committed and pushed. iOS 1.0.2 (86),
EAS `d6510357-c889-426a-8dda-a2784bc6959e`, finished; submission
`e1695ede-4b99-47eb-a58b-449a3ee58628` succeeded. Apple processed build
`7e76c905-a204-449c-9ca2-c79f80318ff8`; saved field notes, only Team (Expo), Internal,
1 tester and zero individual testers verified. Ready for owner TestFlight installation.
Archive matches source, excludes local endpoints/unrelated work. IPA production identity/database,
standalone bundle, activity component, production entitlements and deep/strict signing checks pass.
Release method names are optimized/stripped; launch wiring verified in source/plugin tests rather
than claimed from binary symbols. SHA256:
`dc067fc4e73e82a53c66cc1fa6fb9be1318458000461447faa4e62cabfd05d24`.
Proof: `/tmp/fiq-owner-ios86-confirmation.jpg`. Phone acceptance remains pending. Pixel 53 unchanged.
Preserve unrelated bot/scrape and training specifications.

### November 22 — stationary course filter approved for owner iPhone field build

Owner approves making the tested low-speed course filter permanent, commit/push and a new
owner-only iPhone production candidate for Monday November 23. Engineering / Direct Codex Edit;
scoped correction only to iOS location input. Omit course/courseAccuracy below 1.5m/s or unknown
speed; retain coordinates, altitude, accuracy, speed, timestamp and source metadata. Moving fixes
at/above threshold pass through unchanged. Preserve compass updates, background-location mode
and start/stop lifecycle. Mapbox rerouting remains enabled; no G50 avoidance rule or map restriction.

Evidence: baseline reports stationary SDK deviation with ~1m displacement inside ~6m uncertainty
and noisy course/speed; preview warmup trial did not eliminate it and is not promoted. Course
trial captures zero reroutes over 151 fixes/135.8s, then cold-start End/force-close/reopen/start
passes with zero reroutes over 418 fixes/390.6s, exact live route length unchanged. These are
stationary acceptance only. Genuine moving missed-turn, low-speed maneuver and weak-signal/
offline recovery remain tomorrow's owner field checks, explicitly accepted as pending.

Permanent source contains no temporary diagnostic writers, capture data or warmup change. Focused
regressions verify speed boundary, unknown speed/course, original moving objects and retained fix
metadata. Native build, TypeScript, 16 focused checks and production archive inspection pass;
archive matches reviewed source and excludes local configuration, diagnostic writers and unrelated
files. Source review complete; committed/pushed as `94b77f215d01e7f8ba3941e4f7997294238a745d`.
iOS 1.0.2 (85), EAS `fae77543-6a63-493a-9147-f1186cc78421`, finished; submission
`ef1fce20-3ee5-4af2-892d-b9006562cd4e` succeeded. App Store Connect confirms processed
build `24a3bb21-80dd-48e3-9941-44167a38a970`, saved Monday field notes, only Team (Expo),
Internal, 1 tester and zero individual testers. Owner TestFlight installation is ready.
Package signature, production identity/database and absence of local endpoint/diagnostic writers
pass. SHA256 `03ced38fcdedbae30f4c366f9143e9e0569d991892d704da270f91d75467daa9`.
Clean permanent Dev binary also installed. Remaining Island identified by owner as regular
FreightIQ, not Dev; production navigation activity is intentionally retained. No additional code
change made for that report. Proof: `/tmp/fiq-owner-ios85-confirmation.jpg`.
Keep existing production-road-restriction-test profile and Team (Expo), Internal, 1 tester only.
Pixel 53 and broader distribution unchanged. Preserve unrelated bot/scrape and training files.
Diagnostic receipts stay private under /tmp; no backend/schema/credential changes.

### November 22 — Dev launcher Island follow-up

Owner reports an Island item opens Dev launcher, where long press does not expand. Process list
shows Dev navigation widget extension running. Creation source/time not established. Found Dev
Live Activities capability still enabled and existing cleanup only runs on Expo navigation module
creation/guidance startup, not guaranteed at disconnected launcher. Plugin now disables Dev's
capability and adds variant-guarded cleanup to native AppDelegate launch before JavaScript.
Equivalent generated local iOS files updated for native build. Plugin capability/launch/idempotence
and lifecycle checks pass. Native build passes; replacement Dev installed successfully and its
Info.plist confirms NSSupportsLiveActivities false. Owner confirms the Island is gone after
opening updated Dev and approves commit/push. Subsequent Dev guidance/no-recurrence remains
a normal regression check. Production candidates unchanged; unrelated specifications preserved.

### November 22 — owner production candidates submitted

Accepted source `68f889bec2ab120967c918c7f9231dcde27dd4e3` is committed and pushed to clean-main.
TypeScript, scoped lint and 44 focused checks pass. Both cloud builds finished; downloaded packages
passed production identity/database, standalone JS, absence of local test configuration, disabled
debugging and signature checks. Source archives preserved unrelated bot/scrape and training work.

- iOS 1.0.2 (84), EAS `783775b6-7986-479f-b377-6de12712ceba`, profile
  `production-road-restriction-test`; submission `f1fa35db-245a-4735-b344-95e589520bde`
  succeeded. App Store Connect confirms processed build, saved Monday test notes, only Team
  (Expo), Internal, 1 tester and zero individual testers. Ready for owner TestFlight installation.
- Android 1.0.2 (53), EAS `fbd42d44-e375-4e5e-9c5d-38dcd3e59226`, profile
  `production-android-navigation`; exact AAB uploaded and submitted to existing one-person
  Owner Field Test track only. Code 53 included, 52 excluded; full rollout within that track.
  Publishing overview confirms Changes in review, quick checks still running. Google approval
  and actual download availability remain pending. Supported-device counts unchanged, zero lost.
  Existing portrait notice deferred for the verified owner Pixel; missing deobfuscation mapping
  remains a nonblocking warning. No manifest/security/audience expansion.

Real Mapbox report submission, production Dynamic Island cleanup/tap, genuine missed-turn and
weak-signal/offline recovery, offline cold relaunch and next-stop progression remain Monday field
checks. Stationary Dev acceptance is not a substitute. No backend/schema/credentials change or
public release. Full IDs, package hashes and proof paths are in ReleaseHistory.md. Release receipt
bookkeeping does not change immutable binary source or require rebuilding these packages.

### November 22 — owner acceptance and owner production builds approved

Owner confirms both phones passed street-address card, Mapbox report menu/cancel, road-first
banner/expanded directions, Intel save/route/Resume and End/restart. iPhone Dev creates no Live
Activity. Corrected iPhone row/arrow mapping and selected highway route preservation both pass;
Start no longer crashes or silently switches to G50. Pixel route and expanded banner pass unchanged.
Mapbox real submission explicitly deferred to a real missing/wrong speed limit in new owner builds.
Owner approved production candidates for Monday November 23 work testing, lifting the build hold.
Final source review, TypeScript/scoped lint and 44 focused checks pass; latest native Dev compiles
and physical acceptance recorded above. Commit/push this accepted package, then use existing
production-road-restriction-test and production-android-navigation profiles. Distribution stays
Team (Expo) internal 1 tester / Owner Field Test 1 tester. Preserve unrelated bot/scrape and training
specifications. No backend/schema/credentials change. True offline cold restart, missed-turn/weak
signal recovery and production Live Activity cleanup remain field acceptance, not claimed passed.


### November 22 — iPhone startup reentrancy crash correction

Owner reports crash on Start Navigation after selected-route preservation. Downloaded crash
FreightIQDev-2026-11-22-075359.ips confirms stack overflow/excessive recursion; triggered stack
contains startGuidance → Mapbox setupNavigation/viewDidLoad → didMoveToWindow → startGuidance.
Selected-route resume synchronously reentered during Mapbox controller construction. Guard startup
with isStartingGuidance and reconcile final detached state after construction. Lifecycle regression
now simulates attached/detached callbacks while controller is still nil, retains route identity and
checks no replacement calculation. Recovery harness extraction bounded to callbacks (new feedback
and banner methods were incorrectly swept into its prior broad source range). Ten focused checks
pass. Native build passes; install/physical Start + selected-route acceptance pending. Crash artifact
/tmp/fiq-nov22-start-crash.ips. Only iPhone Swift, focused test harnesses and this record changed for
this fix; Pixel untouched. Uncommitted, no production builds/commit/push.


### November 22 — selected iPhone route preserved on reattachment

Second device trace identifies calculate-live-return as the replacement caller, not failed-reroute
recovery: request pixel-nav-fictional-4:1795358835103 previews/selects/starts 205401m highway route,
then calculate-live-return starts 202233m G50 route. Native view reattachment called calculate with
preview=false, causing a different route request. Correction retains chosen NavigationRoutes and
in-flight alternative choice for the same request; reattachment resumes those routes instead of
recalculating. New request clears cache. Live progress updates cached routes to preserve genuine
SDK reroutes; missed-turn recovery unchanged. No G50 rule or Android edit. Swift lifecycle harness
now verifies highway identity, no non-preview recalculation, in-flight alternative preservation and
new-request reset. Four focused regressions pass. Native compilation/install and owner highway
preview-to-live/Intel-return checks pending. Temporary capture source removed, traces in /tmp.
Uncommitted; no production builds/commit/push.


### November 22 — G50 route replacement captured

Device trace confirms preview-0, initial start-guidance and first progress identical at 205398m/
8668s using US50/Gunnison River Drive. Same request later starts guidance again at 202230m/8536s
with G50/G Road/Confluence; subsequent progress matches that replacement. This is an actual route
replacement, not merely row text. Initial trace did not identify caller. A second diagnostic build
adds selection / calculate-live-return / failed-reroute-recovery stages to distinguish lifecycle
recalculation from fallback. No routing changes made. Temporary instrumentation removed from
repository after compile; clean source snapshot /tmp/fiq-g50-clean-source.swift. Trace saved
/tmp/fiq-g50-route-trace.jsonl. Native build passes; repeat owner flow pending. Pixel unchanged;
no production builds, commit or push.


### November 22 — preview/live G50 discrepancy under investigation

Owner confirms corrected iPhone expanded arrow/name pairing passes. Both phones have same stop
order and fastest selection. iPhone preview Steps uses highway/Gunnison River Drive while live
expanded instructions include G50/G Road; Pixel stays highway. No G50 exclusion requested or added.
Inspection shows selected NavigationRoutes handed directly into UIKit and proactive faster/alternate
detection already disabled. This does not yet establish changed geometry versus SDK route-model/
visual-instruction differences. A temporary DEBUG capture build is installed on iPhone to record
preview candidates, selected start route and progress route, including maneuver coordinates/names/
visual/static instructions. Diagnostic source snapshot saved only in /tmp, temporary instrumentation
removed from repository immediately after build/install. Owner repeat preview/start required before
reading app-container trace. No routing setting, Pixel change, commit/push or production build.


### November 22 — correct iPhone expanded maneuver/road offset

Owner screenshot exposed regression in previous row-format follow-up: compact left/Aberdeen was
correct, but expanded right-arrow/Bismarck row was relabeled Aberdeen. Pixel explicitly passes;
no Android changes for this correction. Pinned SDK RouteStep documentation confirms visual
instructions on step i describe maneuver i+1. Original row mapping incorrectly used source step i.
Corrected list target offset for current and future legs, preserved SDK arrows/distances and arrival
rows, and removed secondary text read from the target's next-turn visual instructions. Regression
now includes Joalan depart → Aberdeen left → Bismarck right → D1/2 left and leg transitions. Four
focused checks pass. Native build/install/exact screenshot retest pending; no production build,
commit or push. Prior expanded-list acceptance is withdrawn until corrected phone verification.


### November 22 — expanded iPhone direction rows follow-up

Owner confirms first address/report menu checks passed iPhone and Pixel, and Pixel expanded top
banner is correct. iPhone expanded list still shows a destination city (Delta) instead of US 50.
Scoped correction only on iPhone: retain Mapbox table datasource/selection/distance behavior via
forwarding delegate and format each StepInstructionsView row from its own route maneuver. Same
road/reference formatter as live banner, with city/exit/secondary details smaller. No private SDK
properties or Android edits. Regression covers remaining/current and later-leg row mapping so
future rows never borrow the immediate next road. Four focused checks pass. Native compile,
replacement Dev install and exact owner retest pending. Production builds on hold; uncommitted.


### November 22 — both-phone Dev acceptance started

Owner returned to Mac and requested testing all pending navigation improvements. Both physical
phones are connected. Refreshed iPhone Dev native build and Pixel debug APK build pass; both
installed successfully and launched with the local Metro development-client URL. Metro process
3018 is development, both embedded-navigation flags enabled, LOCAL_TEST_MODE true and local
Supabase at 192.168.1.160:54321; local services healthy. Eight focused regressions pass. Physical
screen/flow acceptance has not yet been reported. Test street-address card, road-first/no-duplicate
turn banners, Pixel hierarchy, bottom-card Mapbox reporting/cancel and Intel/Resume regression;
iPhone Dev creates no Live Activity. Production cleanup acceptance stays pending; production
builds remain on hold. No commit, push, backend change or report submission.


### November 20 — Mapbox feedback in expanded navigation card

Owner approved Report a Map Issue at the very bottom of the expanded card on both phones after
inspection found iOS attribution-menu extension restricted. Existing information menu/Improve
this map and credits stay intact, no floating bubble. Shared JS triggers native feedback via a
monotonic view prop. Native snapshots capture only Mapbox content; metadata captured before
category/notes UI. Missing Speed Limit, Wrong Speed Limit and Other Map / Navigation Issue offer
optional notes and explicit Send to Mapbox; Cancel sends nothing. iOS uses distinct speed categories;
Android's pinned public preview UserFeedback API uses incorrect-speed subtype and explicit missing/
wrong label in description. Android metadata exceptions honor disabled telemetry; no setting changes.
Submission UI says SDK handoff, not confirmed backend receipt or instant correction. No production
reports sent during verification. Files: active-navigation screen, both native views, Android native
module, existing feedback spec and this record. Both native compilations, TypeScript and scoped lint
pass; all eight focused regressions pass after final source review. Physical UI/capture/cancel/submission
acceptance awaits owner's return to Mac. Changes uncommitted; production builds remain on hold.


### November 20 — duplicate road/shield follow-up

Owner screenshot shows 29 3/4 Road plus equivalent 29¾ shield. iPhone now prefers the readable
name for equivalent numeric references, normalizing fraction forms for comparison. Secondary text
uses structured destinations/exit codes instead of repeating SDK primary text containing the same
road/shield. Pixel likewise avoids repeating the full ordinary turn sentence below the road and
keeps structured exit/destination details and U-turn/roundabout qualifiers. Fraction regression
passes. Native recompile and phone visual acceptance pending. Uncommitted; production hold remains.

### November 20 — Pixel maneuver hierarchy polish

Owner confirms installed Pixel already shows US 50 and requests road first, distance below,
and a prominent bold turn arrow. Native guidance header now places the large bold instruction
above the smaller distance and increases/bolds the adjacent maneuver arrow. Same upcoming step
and distance source; no routing change. Physical layout acceptance pending; no production builds.


### November 20 — road-first live turn banners

Owner requested the upcoming road/highway be prominent rather than only a signposted city.
iPhone uses the supported visual-instruction delegate for the live primary label only, reading the
upcoming maneuver's highway reference/road name (roundabout exit name where supplied), with
signposted instruction in smaller text. Ramp destination reference is a fallback when road identity
is absent; never borrow the current road. Pixel now puts reference/name first for exits and ramps
as well as ordinary turns, preserving maneuver wording below in smaller text. Arrival/no-road data
keeps SDK instructions. No routing, arrow, distance or voice changes. Changes are in both native
navigation views, new road-title regression test and this record. Four focused Swift/return checks
pass; Android native Kotlin compilation passes. iOS native build passes, device acceptance
pending. Original field turn's exact response has not been captured. No release; production builds
remain on hold. Preserve other pending navigation polish and unrelated specs.

### November 20 — expanded navigation street-address polish

Owner requested the street number/name directly below the business name in the expanded live
navigation card. Shared iPhone/Android screen now shows the first comma/newline-delimited address
line in secondary text, wrapping as needed, and omits an empty address. Full stored address is
unchanged. Only app/active-navigation.tsx and this record changed for this correction. Physical
layout acceptance pending; uncommitted, production builds remain on hold.

### November 20 — Dynamic Island Dev interference correction

Owner explicitly requested a code fix for simultaneous Dev and production navigation activities.
Live Activities now start only in production. Dev module creation clears its own previous activities;
Dev guidance cannot create replacements. End Navigation clears all activities for that app, including
orphaned sessions, using a captured list so asynchronous cleanup preserves new guidance. Failed
activity creation remains retryable. Updated native helper/module, existing Live Activity spec and
new lifecycle regression check. Swift harness checks pass, as do the two navigation-return checks.
Physical updated-Dev cleanup and production Live Activity acceptance/native build remain pending.
Already installed Dev cannot be cleaned by production due to separate app ownership. Uncommitted;
no build, commit, push or distribution. Unrelated bot/scrape and training specs remain untouched.


### November 20 — owner candidates delivered / Pixel review pending

Source 4b93d1d73bd3c6dfae20bfe64c2b619d089ac1b0 remains the immutable source of iOS 83 and
Android 52. iPhone is processed and assigned only to Team (Expo), Internal, 1 tester, with saved
field notes. Android 52 finished and passed production identity/database, standalone JS, native
offline support, disabled-debugging and signature checks; SHA256
787da364089ad9bdda1a1c7a4400e192eb1e2207da3c793c83c65840b57ef4c1.
The exact AAB was uploaded to Owner Field Test as 52 (1.0.2) – Owner offline navigation test,
only build 52 included and prior 51 excluded, rollout 100% of the existing one-person audience.
Live tester list confirmed Owner Field Test (1) selected and Internal Testers (10) unchecked.
Final submission dialog confirmed one change. Google Publishing overview now shows Changes in
review with automated checks still running (up to 14 minutes at observation). This is not yet proof
of Play availability. Existing informational background-location declaration was not edited.
Supported device counts are unchanged; the known portrait feature notice was deferred using the
same owner-supported-Pixel rationale as build 51. No manifest or compatibility change was added.
The deobfuscation-file warning remains nonblocking. No alpha/internal/public track or external
TestFlight group changed. Rollback builds remain iOS 82 / Android 51. Release records follow the
binary source and do not require rebuilding. Release bookkeeping records this handoff;
physical standalone offline relaunch, missed-turn/reroute and offline next-stop field checks remain.

### November 20 — pushed source / iPhone owner build ready / Android building

Source 4b93d1d73bd3c6dfae20bfe64c2b619d089ac1b0 is pushed and synchronized on clean-main.
Only unrelated bot/scrape and training specs remain outside the commit. Final TypeScript/scoped
lint and 41 focused checks pass. Both EAS archive inspections excluded docs/backend/test fixtures
and local DB overrides and matched the committed app/native files.
iOS 1.0.2 (83), EAS 279363f9-ffcd-4caa-8860-161e0f34ff45, finished using the existing
production-road-restriction-test profile. Downloaded IPA confirms production identity/database,
standalone JS, navigation/offline content, disabled debugging and valid deep/strict signature.
SHA256 f31835763d1f84b0edc1f043d537687ac5e4673f5cfbd422346820385965e055.
Submission 826b8e1d-2a81-4c3b-99d2-96407cfcc047 completed. Live App Store Connect confirms
processing complete, field notes saved and Group (1): Team (Expo), Internal, 1 tester; no external
or individual testers. An initially stale zero-group view refreshed to the assignment created by
the submission; no external group was selected.
Android 1.0.2 (52), EAS 2f0cbb14-dc05-4f36-86ef-5fd573b91cd6, remains building under
production-android-navigation. Live Owner Field Test track confirms its 1-person list selected,
Internal Testers (10) unchecked; prior build 51 is available. A pre-existing unsent background-location
App content declaration was observed and left untouched; inspect final review scope before sending.
Android finished-package validation/upload and final release record remain pending. No production
backend change or broader release. Standalone offline relaunch and driving checks remain owner work.

### November 20 — owner acceptance / commit, push and owner builds approved

Rob confirmed End navigation and Start/new trip worked and that route selection versus Steps was
already checked earlier today. Both phones passed Intel edit/save/route/Resume and open-app
airplane-mode maps/directions with the lightweight downloads. Rob approved new production builds
for his owner testing and explicitly instructed commit and push first. Include only this tested
navigation/offline package, preserving unrelated bot/scrape and training specifications.
Final checks and scoped diff review precede direct clean-main commit/push. Owner-only candidates
use existing iOS production-road-restriction-test / Android production-android-navigation profiles.
Standalone offline cold relaunch, driving missed-turn rerouting, next-stop progression offline,
and download cancel/update failure recovery remain field checks; do not claim them passed.
No schema, credential or backend changes. No broader tester or public release.

### November 20 — both-phone lightweight offline acceptance

Rob reports the replacement download completed super fast on Pixel and in about four seconds on
iPhone. He then confirmed both phones passed starting navigation with the app left open, airplane
mode enabled and Wi-Fi disabled: the new street map and turn directions appear. Pixel's installed
region was verified complete at about 85 MB versus 425 MB before the style correction. Both-phone
Intel edit/save/route/Resume and Pixel Start Route transition also passed earlier today.
These are stationary open-app tests. Standalone offline force-close/relaunch, actual missed-turn
rerouting and next-stop progression offline remain unverified. All 41 focused checks pass and the
latest Pixel Dev build is installed; iPhone already used the matching Light/Dark styles. Changes
remain uncommitted. Production builds remain explicitly on hold; no commit/push or release.

### November 20 — lightweight Pixel download accepted for speed

Rob reported the same Pixel route finished super fast. Read-only store verification confirms the
replacement region complete at 83/83 resources, 85,167,959 bytes versus 425,384,553 previously
(about 80% smaller). Both Light/Dark style packs are complete. Region includes about 20.9 MB
routing, 9.4 MB streets and 54.9 MB vector terrain; no terrain DEM appears in its referenced tiles.
This verifies installed region size, not bytes transferred on a clean device: previously downloaded
routing data can be reused. iPhone repeat download and both-phone new-style airplane-mode visual
checks remain pending. No standalone cold-start/driving reroute acceptance or production release.

### November 20 — approved lightweight street-map parity

Rob confirmed Pixel started map and turn guidance with airplane mode on and Wi-Fi disabled.
ADB connectivity inspection confirmed no default internet network; USB reverse exposes only the
Metro port 8081. This is an offline-start/map pass while Dev remains open, not a standalone cold
relaunch or driving reroute pass. Both phones have passed the corresponding open-app offline check.
Rob approved removing heavy terrain downloads. Installed iOS SDK source confirms DayStyle and
NightStyle already use Light/Dark and match its offline descriptors. No iPhone code change needed.
Verified the live Mapbox Light v11/Dark v11 style documents use vector sources only, with no
terrain, raster DEM or satellite source. Pixel navigation now loads those same street styles,
honors the existing dark prop, and downloads both styles. Routing descriptor, zoom 6–14 and 5 km
corridor remain unchanged. Changed the Android navigation view, route module, offline helper and
existing offline spec/this record. Pixel Dev build compiles and is installed; all 41 focused
checks pass and diff whitespace check passes. Physical readability, speed,
ready-state and airplane-mode retest pending. Uncommitted; no production build or publishing.

### November 20 — Pixel download completes / terrain dominates size

Rob confirmed the max-zoom-14 corridor download completed but remains slow. Read-only inspection
of the Pixel's Mapbox store found the ready region complete (390/390 resources, 425,384,553 bytes).
Tile totals show terrain DEM about 369.7 MB, terrain vector about 28.5 MB, streets about 6.2 MB,
and routing about 20.9 MB. Terrain elevation alone is roughly 87% of the region payload. Android
uses Standard (not Satellite); iPhone offline descriptors currently use Light/Dark. A simpler 2D
street style matching the actual navigation renderer is the next recommendation; no style change
has been implemented or accepted. Preserve the completed region for airplane-mode visual/routing
verification. Pixel cold-start and rerouting remain unverified; production hold remains.

### November 20 — approved road-following offline coverage / device retest pending

Rob reported a very slow iPhone download and Pixel tile-count-limit failure for the same saved
Campbell Lane / Xcel Ophir stops. iPhone completed and started map/directions in airplane mode
without closing Dev. That is not a cold-start pass: the Metro-dependent Dev app cannot relaunch
without its server; standalone offline relaunch remains pending. Rob accepted Intel save/return/
resume on both phones, and Pixel's loading-transition correction.
Rob approved replacing the enclosing rectangle with coverage following the actual ordered roads;
stop selection remains deferred. Shared Turf buffer uses the existing 5 km margin, passes the same
polygon/multipolygon to both native loaders, and stores its shape for accurate Ready checks.
Existing rectangular downloads remain readable. Previous ready regions survive replacement
failure. Geometry tests cover bends, loops/holes, duplicate points and the CR63L detour.
Both native Dev builds compile and are installed on their physical phones. TypeScript/scoped lint
and all 41 focused checks pass. New dependencies are @turf/buffer and @turf/helpers. Changed the shared download control, new
utils/offline-route-corridor.ts, both native bridges/loaders, package manifests, focused tests and
this existing offline specification. Pixel repeated the same tile-count-limit failure after corridor installation. Read-only store
inspection found no ready region, only seven cached routing tiles and ample disk space. Added the
native failure type/message to Dev logging to identify the rejection; diagnostic build compiles.
Next diagnostic retry confirmed exact provider rejection: 780 Maps tile packs requested against
750 allowed. With no old ready region or disk-pressure evidence, removed the building-detail map
tier from both native descriptors (max zoom 16 -> 14); navigation descriptor and 5 km corridor are
unchanged. This follows Mapbox's documented town/road versus building-detail tile-pack ranges.
Both replacement Dev builds compile and are installed; all 41 focused tests pass. Device
download/visual/rerouting acceptance pending; uncommitted.
Production builds remain on hold. Leave unrelated bot/scrape and training specs untouched.

### November 20 — preview loading transition

Rob confirmed Pixel Start Route no longer throws, but briefly displays the native map before route
choices are ready. The shared screen now covers the native view with the themed loading background
until preview choices arrive (and while starting guidance), retaining existing loading text and Back.
Native calculation remains mounted. Changed `app/active-navigation.tsx` and this record; device
transition acceptance pending. No production build or publishing.

### November 20 — Pixel Start Route storage initialization failure

Physical Pixel retry captured the exact cause: Mapbox Common 24.35 throws an Error from
`TileStore.create(path)` while constructing the navigation view. The new Android offline helper
used that deprecated overload. Replaced it with checked `setRootPath(path)` followed by `create()`,
retaining the same directory and shared map/navigation store. Android development build and all
38 focused regression checks pass. Updated Pixel Dev app installed successfully; Start Route retest pending.
Changed `native-navigation-android/FreightIQOfflineRoute.kt` and this record; uncommitted.
Production builds remain on hold. This is not yet offline-download acceptance.

### November 19 — separate route selection and Steps actions

Rob clarified that choosing a preview route must not automatically open its steps. Each candidate
now has sibling tap targets: time/distance selects the route; Steps opens that candidate's details
without changing the selected navigation route. Closing Details retains the prior selection; Start
uses that selection. Map-line selection remains unchanged. Shared UI applies to both platforms.
Changed `app/active-navigation.tsx` and this record. TypeScript/scoped lint and 38 focused regression
tests pass. Both-phone tap-target/selection acceptance pending; uncommitted. Production-build hold
remains in effect. This supersedes the earlier whole-card-opens-Steps decision.

### November 19 — black navigation view after Intel / approved local correction

Rob reported iPhone 82 returned to a black native map with the React ETA card still visible after
editing/saving Intel and resuming; force-close/relaunch recovered. Source investigation found a
matching lifecycle path on both platforms: detachment stops the native view, reattachment recalculates
using the original preview request, while the JS screen already in guidance ignores preview events.
Rob approved the correction. A selected/started native request now retains preview=false across
reattachment; genuinely new request IDs still respect preview. Valid recent GPS updates retain the
latest origin for recovery. iPhone records selection before asynchronous alternative selection so
an intervening detach cannot reset the driver's choice to an ignored preview. The JS screen shows
Restoring navigation while guidance rebuilds, without adding a popup. Explicit End teardown stays.
Changed `native-navigation/FreightIQNavigation.swift`,
`native-navigation-android/FreightIQAndroidNavigationView.kt`, `app/active-navigation.tsx`,
`tests/navigation-view-reattach.test.mjs`, and this record, alongside the pending offline work.
Both native development builds compile; TypeScript/scoped lint pass and all 38 focused regression
tests pass. The test executes production iOS configure/selection/reattachment code and confirms a
new trip still previews; JS restoring-state handler is also executed. This verifies the code path,
not a physical reproduction of the reported incident. Both-phone Intel edit/save/resume and End/new
trip acceptance remain pending because the phones are away. No new production builds, commit/push,
backend or credentials changes; the user's production-build hold remains in effect.

### November 19 — offline download field failure / approved Android parity

Rob reported iPhone 82 failed Download with `DOWNLOAD: undefined reason` and Pixel has no control.
Confirmed Android was explicitly excluded by the offline specification and UI platform guard; the
Android native module exposed no download methods. Rob approved fixing iPhone and adding parity.
Added Android map/routing shared TileStore, download/progress/cancel/remove/coverage bridge and
persistent ready/pending state, preserving the previous region on failure. Enabled the shared UI.
iPhone now downloads both day/night style packs explicitly before the tile region, uses local
ideograph rasterization, distinguishes map/road/storage/limit failures, and uses an Expo exception
with a real reason. The old implementation swallowed the Mapbox failure; its generic Promise reject
created the Swift-source/undefined-reason text. The field download's exact underlying Mapbox cause
cannot be recovered from that screenshot and has not been reproduced. Do not call it resolved yet.
Installed SDK confirms descriptors with stylePackOptions can implicitly load styles; absence of an
explicit loadStylePack call alone was not proof of the failure. New sequence makes completion and
failure stages explicit. A shared message formatter removes native implementation details.
Both native development builds compile; TypeScript, scoped lint and 36 regression tests pass.
Changed paths: `components/offline-route-download.tsx`, `utils/offline-download-message.ts`,
`native-navigation/FreightIQNavigation.swift`, `native-navigation-android/FreightIQOfflineRoute.kt`,
`native-navigation-android/FreightIQAndroidRouteModule.kt`,
`native-navigation-android/FreightIQAndroidNavigationView.kt`,
`tests/offline-native-download.test.mjs`, `tests/offline-download-message.test.ts`,
`docs/build-specs/FreightIQOfflineRouteDownloadV1BuildSpec.md`, and this record.
Controlled production Swift callback tests cover success,
map/tile/incomplete failure, cancellation, busy rejection and preserving the previous ready region.
Real download, airplane-mode full restart, start/resume/reroute/next stop, cancel/update/remove and
large rural-route download tests remain pending on both phones; neither device is connected now.
No new production build, commit/push, database or credential change. Leave unrelated bot/scrape
specification work untouched. Scope is governed by Offline Route Download V1 specification.

### November 19 — owner production candidates delivered / Android review pending

Source commit `d9afa5747a80470dd0f4758b14f51ac6b166c79a` is pushed to `clean-main`.
Only unrelated bot/scrape specification work was excluded. iOS 1.0.2 (82), EAS build
`9e7162c2-cdee-499a-bca1-fb9d3b8f3ca2`, finished; the IPA confirms production bundle ID,
build 82 and the production database endpoint, with no local-test server endpoint. Submission
`954f1dd4-b785-4672-bbfd-8fdb0e845333` succeeded; Apple processing completed. Build detail confirms only Team (Expo), Internal, 1 tester;
What to Test notes saved directly in App Store Connect.
Android 1.0.2 (51), EAS build `da5a2e2b-cbac-45a3-9c8c-5a67ea820d2f`, finished from the
same commit. The AAB includes the production database endpoint and no local-test server endpoint;
SHA-256 `b8b26dd7bd969a18fcf8a997d5d2b6a8ee6cb5d8b6fc275e9763a208536aa679`.
The exact AAB was uploaded to Owner Field Test as release 51 (1.0.2) – Owner navigation field test.
Only build 51 is included; previous build 50 excluded. Release notes saved and rollout set to 100%
of the existing one-person closed-track audience. Submitted successfully: Publishing overview shows
Changes in review with automated checks still running. This is not yet proof of Play availability.
Google's nonblocking missing deobfuscation-file warning was reviewed. A pre-review compatibility
notice for existing android.hardware.screen.portrait was deferred using Proceed anyway, with the
reason that this is an owner-only supported-Pixel test and supported-device counts did not decline.
Review the portrait hardware requirement separately before broader device support; no manifest
changes were made in this release. iPhone 82 is ready in the one-person internal group; physical
installed-production driving
acceptance on both platforms is still pending. Rollback references remain iOS 81 / Android 50.
Confirmation screenshots: /tmp/fiq-owner-nov19-ios-confirmation.jpg and
/tmp/fiq-owner-nov19-android-confirmation.jpg. Both use the existing production navigation profiles. Initial Android local config
resolution needed the existing public Mapbox token passed to the CLI process; no token/config
changes were saved. The first iOS submission attempt with What to Test was rejected by Expo's
Enterprise-only changelog gate before scheduling; the standard submission succeeded, and notes
were saved in App Store Connect. Live audience check: Team (Expo) is an internal group with
one tester; Owner Field Test has its one-person list selected, Internal Testers (10) unchecked.
No external TestFlight assignment, alpha update, public release or new database change.

### November 19 — owner accepted / publishing approved

Rob accepted the development-phone flows, retained End/Resume preview behavior, and approved
commit/push plus production builds for his owner-only testing groups. Final TypeScript and 32
focused navigation/route regression tests pass; scoped lint has no errors and the known map
callback dependency warning. Native development builds compiled and were installed earlier today.
This acceptance supersedes the pending UI-review notes below. Missed-turn recovery and routing
consistency remain owner driving tests in the production candidates. Preserve the unrelated dirty
bot/scrape-protection specification. Publish only this navigation/map package plus the already
approved Apple SDK maintenance reminder; no new database change. Build with existing iOS
production-road-restriction-test and Android production-android-navigation profiles. Distribute only
to the one-person Team (Expo) TestFlight group and Google Play Owner Field Test, after verifying
live audience settings; no early-tester or public rollout.

### November 19 — map type control during address inspection

Keep a compact street/satellite toggle visible above the preview card while inspecting a selected
address or stop. It changes only the existing map type, retaining selection, zoom and card state.
Updated map screen; TypeScript/scoped lint checks pass with the existing dependency warning.
Physical review pending; uncommitted.

### November 19 — searched addresses can join the daily route

Approved three compact searched-address actions (stacked full-width after physical feedback showed
three columns truncated the labels): Create Stop, Navigate and Add to Route; removed
Edit Name and empty shared-Intel metadata. The searched-address action shows disabled Added to Route
when its coordinate ID is already in today's persisted route (including completed entries); removing
it restores Add to Route. Earlier-day routes do not show Added. Add to Route saves a coordinate-based address ID and
`freightIqStop: false` in the existing private local daily-route storage, without creating a shared
stop. The flag survives reload. Existing insertion order, duplicate protection, reordering, Complete,
Skip and Remove apply. Saved-stop refreshes exclude address entries; shared Intel/restriction reads
are skipped for those entries. Returning from a route address opens the searched-address card.
Changed the map and daily-route screens, active navigation, route-plan sheet, daily-route model and
focused tests. No backend/schema/native changes. TypeScript and regression checks pass; physical
acceptance of the three actions/address lifecycle is pending. Uncommitted; no production build.

### November 19 — final local regression pass / phone walkthrough pending

Both physical phones are connected. The latest combined direct-navigation, failed-reroute,
marking-notice, alert-status, route-plan and daily-route suite passes (30 tests); TypeScript passes.
Scoped lint has zero errors and the existing map callback dependency warning. Native iOS and Android
View Steps development builds compiled successfully and were installed earlier this morning.
Rob confirmed the left-side Details close button works. Awaiting both-phone direct-navigation
walkthrough before marking development-device acceptance complete. Driving missed-turn recovery
and route-choice consistency remain owner field tests. No commit/push or new production builds yet.

### November 19 — approved preview and steps visual cleanup

Simplified the shared preview to a compact destination header and rounded bottom panel with
time/distance, Start Navigation and a quiet return action. Tapping the route card opens Details
over the preview: safe-area spacing, a 44-point close target on the left (clear of the development gear), grouped rows, turn symbols, bold
distances and secondary instructions. Each maneuver's displayed distance now comes from the
preceding step in the same leg (distance before the maneuver); each leg starts with an origin row.
Updated `app/active-navigation.tsx`; no native payload or production configuration change.
TypeScript, scoped lint and the 29 existing navigation/route regression tests pass. Visual acceptance
on both physical phones remains pending. Uncommitted; no production build or upload.

### November 19 — map navigation is independent of Today’s Route (local correction)

Rob found Navigate on a searched-address preview persisted a generated UUID into Today’s Route,
where guarded stop reads correctly could not find a matching FreightIQ row. Map-card Navigate now
passes a validated one-destination request to active navigation without adding/activating/reordering
Today’s Route. Saved FreightIQ destinations still load their Intel/restrictions; unsaved addresses
skip that lookup. Starting, arriving and ending a direct trip do not mutate the daily route. Preview
cancel/loading return is Back to Map. Direct guidance hides daily-route Complete/Skip/Add/View Route
controls and unsaved-address Intel; End returns to the map. Existing test entries added by the old
behavior are not automatically deleted; remove them explicitly once.

The time/distance card now selects that candidate and opens its steps. Removed the third View Steps
button and the Route prefix before duration. Back to Preview preserves selection. This supersedes
the initial button placement. Shared UI applies to both platforms; existing native payload already
provides per-candidate steps, so no additional native rebuild is required for these refinements.
Changed `app/(tabs)/(map)/index.tsx`, `app/active-navigation.tsx`, `utils/direct-navigation.ts`,
`tests/direct-navigation.test.mjs`, this record and Active Route Execution specification.
Direct-navigation, startup-failure and marking-notice regressions pass (7 tests); TypeScript and
scoped lint pass with the pre-existing map dependency warning. Phone flow acceptance remains pending.
No production build, commit or push.

### November 19 — saved Ridgway local test destination

Added `local-nav-campbell-ridgway`, named 101 Campbell Lane (Local Test), only to the existing local
Docker database using the normal create-stop API under the fictional phone-test account. Coordinates
38.151186,-107.753118 match the prior Mapbox address lookup. Authenticated guarded route-stop read
returns the saved destination. No production data change. Search Campbell and use this saved result
instead of the earlier unsaved address result to inspect the same trip's steps on both Dev apps.

### November 19 — single route navigation control (local correction)

Rob found an upcoming-card Navigate control that looked active but was disabled for an unavailable
stop, and preferred the bottom Start/Resume control. Removed the duplicate Navigate actions from
upcoming list cards and the route-map next-stop card on both platforms. Bottom Start Route/Resume
remains the sole navigation entry on this screen; Complete, remove and stop inspection remain.
The screenshot's unavailable-stop status comes from a missing result in the route-stop read, not a
navigation-button handler failure; its precise stop/account/environment cause is not yet confirmed.
Changed `app/(tabs)/(map)/todays-route.tsx` and this record. No production build, commit or push.

### November 19 — View Steps before navigation (local implementation)

Rob approved View Steps on both route previews. Each native route choice now includes its own
ordered Mapbox instructions, distances and leg indices. Shared preview UI opens a scrollable steps
screen for the selected route; Back to Preview and Android system Back preserve selection. Viewing
steps never chooses a native route, starts guidance or alters stop order. Multi-stop lists identify
leg boundaries. Missing steps use an inline empty state, not a popup. Only Start Navigation applies
the selected native route. Changed `app/active-navigation.tsx`,
`native-navigation/FreightIQNavigation.swift`,
`native-navigation-android/FreightIQAndroidNavigationView.kt`, this record and Active Route Execution
specification. Both native development builds, TypeScript, focused lint and whitespace checks pass.
Updated development apps are installed on both physical phones. View Steps content, alternate-route
switching, Back to Preview selection preservation and subsequent Start acceptance remain Rob’s
on-phone check. No production build, commit or push yet.

### November 19 — owner navigation candidate verification in progress

Scope remains November 18 field fixes: consistent traffic-aware native requests, failed-reroute
recovery on both phones, and no navigation interruption for failed optional marking/alert-status
checks. All 29 focused Node/Swift regression tests, TypeScript, focused ESLint and whitespace checks
pass. Both native Debug builds pass; signed iPhone Dev app and Pixel debug APK installed on the
connected physical phones. Existing local Supabase is healthy; fresh Metro on port 8081 explicitly
uses local-test mode and LAN endpoint 192.168.1.160:54321. No production database change.
Physical preview → start guidance → expanded controls → End/Resume acceptance is pending Rob's
check (screen viewing works, remote tap controls currently fail). Real missed-turn driving remains
owner field acceptance. Commit/push and owner-only replacement builds have not started. Preserve
unrelated Bot Scrape Protection specification edits. The Apple SDK maintenance task remains deferred.

### November 18 — navigation warning audit (local correction)

Reviewed active guidance, native iOS/Android restriction/error paths, route startup, route plan,
Driving Alerts controls and app-level notification response handling for background-check failures
that could create misleading popups. One additional case: failed Driving Alerts status reads were
being treated as inactive and generated the start-alerts offer. Route startup now continues quietly
when that status is unknown. Known inactive alerts still get the owner-requested offer. Actual
loaded marking advisories, failed route/arrival saves, explicit action errors and destructive-action
confirmations remain; route-calculation failures use the existing retry screen. No other equivalent
failed-background-check hazard popup was found in these inspected navigation paths.
Changed `app/(tabs)/(map)/todays-route.tsx`, this record, and added
`tests/navigation-alert-status-failure.test.mjs`. No production build, commit or push.

### November 18 — no navigation warning for failed marking lookup (local correction)

Rob explicitly requested no popup or status message solely because road markings could not be
checked. Navigation continues normally. Only successfully loaded saved markings generate startup
advisories; cached markings still apply when available. Shared-read failures, empty cache and
unreadable local markings do not manufacture a restricted-road notice. The common navigation
screen also guards the alert with an actual loaded restriction. This replaces the intermediate
wording-only change. No backend, production build, commit or push.
Changed `app/active-navigation.tsx`, `utils/stop-road-restriction.ts`, regression
`tests/navigation-road-marking-notice.test.mjs`, and this status record. Phone acceptance remains
pending the next owner builds.

### November 18 — iPhone missed-turn rerouting investigation

Rob reported iOS 81 getting stuck/repeatedly recalculating after continuing on US 50 instead of
turning onto G50 toward 101 Campbell Lane. End Navigation and a fresh start recovered. This is
separate from the already implemented local traffic-profile alignment.
Inspection of the shipped source and pinned Mapbox UIKit callback confirms a recovery defect:
`willRerouteFrom` sets `isRerouting = true`; `didFailToRerouteWith` does not reset it and only
attempts a fresh route when `request.validRestriction` is true. An unrestricted request therefore
returns without recovery; progress continues but Live Activity updates remain suppressed until a
later successful reroute or restart. Mapbox's pinned SDK does deliver Failed events to that callback.
The restriction URL customizer returns the URL untouched when there are no active exclusion points.
This establishes a failed-reroute handling gap, not the cause of Mapbox's original failure or proof
of the exact G50 road-choice sequence. No device trace of the field incident is available.
Local correction: failed iOS reroutes clear the busy state and both platforms attempt one
fresh route from a recent raw GPS fix, including unrestricted routes. Ordinary recovery preserves
all requested remaining stops; restricted recovery keeps its existing one-leg advisory behavior.
Only one fallback runs at a time. A stopped/changed session or successful SDK reroute invalidates
older fallback results. iPhone Live Activity/turn notifications no longer resume stale instructions
while recovery is unresolved. Mapbox's normal off-route detection remains enabled.
The production Swift callbacks run in a controlled-router regression harness covering ordinary and
restricted routes, network failure, duplicate callbacks, stale GPS, end-navigation and SDK-success
races. Both local native compilations passed (iOS Debug and Android Kotlin), along with all 12 focused
recovery/route/navigation tests and diff whitespace checks.
Changed implementation: `native-navigation/FreightIQNavigation.swift`,
`native-navigation-android/FreightIQAndroidNavigationView.kt`; regression:
`tests/ios-reroute-recovery.test.mjs`; documentation: this file and
`docs/build-specs/FreightIQActiveRouteExecutionV1BuildSpec.md`. No production build, commit or push
requested. Physical
missed-turn/network-recovery acceptance on both phones remains pending the next owner builds.

### November 18 — consistent native navigation routing (local change)

Rob chose dependable, consistent routing without combining standard/traffic profile results.
Both native platforms now explicitly request traffic-aware driving. iOS initial routing, advisory
rerouting and navigator dataset are aligned; Android's existing traffic-aware default is explicit.
Existing preview alternatives, selected-route handoff and FreightIQ stop order are preserved.
Swift syntax parsing, 17 existing route/navigation tests and diff whitespace checks pass.
These edits are local and are not included in iOS 81 / Android 50. Native build/device acceptance,
commit/push and replacement distribution remain pending. Current live yard-to-Campbell Lane API
checks returned one option per profile, with no G50 detour; that did not reproduce the morning drive.

### November 18 — shared stop road sections, owner field test

Rob approved shared stop-specific road markings with creator-only editing/removal and independent
sections from other drivers on both platforms. Follow the approved extension in
[Stop-Specific Road Restrictions](build-specs/FreightIQStopSpecificRoadRestrictionsBuildSpec.md).
Preserve advisory navigation and existing local drafts. Verify ownership through two-account API
tests and physical-phone acceptance before production migration and owner build distribution.
Rob accepted the device changes and approved commit/push and owner-only iOS/Android production
builds on November 18. The candidate includes navigation controls, corrected Android upcoming-turn
instructions/notification icon, advisory shared road markings with creator ownership, automatic
conversion of existing markings, and Route/Navigation Help Center guides. Verification: signed
development builds on both phones, 54 database assertions, 24 focused mobile tests, TypeScript,
focused lint and public/private database lint pass. Real moving approach-warning acceptance remains
part of Rob's owner field test. Rob separately approved production migration
`20261118132025_shared_stop_road_sections`; it is deployed and verified. Existing stop/Intel counts, policies and advisor baseline are unchanged.
Owner candidates iOS 81 and Android 50 were built from verified pushed source commit
`686a5fd0599d057fe9c6a193708440b71d78e60e`. iOS 81 is processed and ready in TestFlight,
assigned only to Team (Expo), Internal, one tester. Android 50 is uploaded and submitted on
Owner Field Test only (one-user email list); Google shows Changes in review with quick checks
pending. Neither build was assigned to early testers. See ReleaseHistory.md for receipts.

### November 9 — internal authorization helper hardening deployed

The reviewed Supabase advisor follow-up found that authenticated clients did not need direct
execution of `private.can_contribute_operations(uuid)` or
`private.is_contributor_restricted(uuid)`. The focused migration now revokes only those two
grants. It deliberately retains authenticated private-schema usage plus direct execution of
`private.is_moderation_admin()` and `private.is_trusted_stop_editor()` because active RLS policies
call those helpers directly. No public function definition, policy, table permission, app code, or
user data changes.

The new 11-assertion transaction-only database test passes: both direct helper calls are denied,
the public Operations eligibility wrapper still succeeds for an eligible driver, the public
moderation wrapper preserves ordinary/admin behavior, and the two RLS-required helper grants
remain available. Existing Operations-contribution and stop-relocation suites pass; broader legacy
database suites still stop on their previously documented post-cutover direct-access assumptions
and are not evidence for this candidate. Public/private database lint and whitespace checks pass.
Independent boundary and candidate-diff reviews found no concrete bypass or regression. After Rob's
separate production approval, live preflight confirmed the exact two unnecessary grants and the
required moderation/trusted-editor grants, schema usage, policies, and guarded public wrappers.
Supabase installed hosted migration `20261109230525_restrict_internal_helper_execution`.
Post-deployment verification confirmed both unwanted grants are closed, all required grants and
policies remain, and the authenticated public Operations/moderation wrappers still execute without
permission errors. The expected 20 reviewed public-function advisor warnings remain unchanged; no
new security warning appeared. Commit and push remain separate approval gates.

### November 5 — End Navigation returns the route to editing

Rob found that End Navigation left the saved route active, so Today’s Route still
offered Resume, pinned the current stop, and inserted new stops first. End Navigation
now saves a draft before closing guidance, retaining stop order and completed stops.
New additions append after ending navigation or finishing the last stop. An interrupted
active route can still be resumed after reopening. All 15 route tests pass, including
save/reload and adding after ending or finishing. iPhone acceptance is pending.

### November 5 — local Navigate acceptance and Actions cleanup

Rob confirmed that Navigate opens embedded guidance from every available entry point on
his iPhone in FreightIQ Dev. He then found the empty guidance screen after removing the
only active stop from either Preview or Today's Route. The Actions menu now leaves
removal to View Route → Edit Stops and uses Hide Actions as its collapse label. When
guidance has no active stop, it explains that navigation has ended and offers Back to
the previous screen. Rob confirmed the Actions and end-state changes on iPhone. Edit Stops now uses a red
trash icon for the current and upcoming stops, with the existing confirmation prompt.
Rob confirmed the Edit Stops icon on iPhone. Today’s Route now uses the stop number
for drag and move options and a red trash icon for confirmed removal. The current stop
stays first. The Today’s Route changes are pending iPhone acceptance.

### November 4 — individual Navigate uses embedded navigation

Rob reported Build 65's individual Navigate action still opened Apple Maps and approved fixing it.
Updated the map and Today's Route Navigate handlers to use embedded navigation when installed.
The selected destination is saved as the current stop with remaining stops preserved; a searched
location is added to the saved route before guidance. Older builds without the native module
retain their external navigation path. The shared context saves destination and execution together,
retaining stale-route/account guards and the 50-stop limit. Reviewed the scoped diff and React
hook dependencies. TypeScript, all 13 saved-route tests and whitespace pass; scoped lint has no
errors and one pre-existing map callback dependency warning. Physical-device retest is pending.
Rob approved committing and pushing this fix after reporting a solid real-world day with
Build 65 and no additional issues. That field report covers the installed build, not this
unreleased Navigate correction; its physical-device retest remains pending. No new build
or distribution was requested.


### November 4 — private TestFlight candidate available

Reviewed source committed/pushed as `a793ae1`. Private iPhone build **1.0.1 (65)**
(`61f73f42-a79c-4f39-b1ad-b45c13aeaacb`) finished using `production-navigation-test`; the downloaded
IPA passed signing, entitlement, standalone bundle, scene, Mapbox and existing 3D configuration
inspection. Submission `ef5747fd-97a9-49cd-aeb9-d1ed92d08789` finished. The completed metadata job
waited through Apple processing, found exactly the requested `Team (Expo)` internal group and
confirmed build assignment. No external, public or Android release was requested. Full receipt
is in `ReleaseHistory.md`. Rob confirmed installation and reported that the real-world workflow was solid and user-friendly,
with no additional issues found during his busy day. The Navigate mismatch is tracked above; the main
local iPhone workflow passed as recorded below. Deferred: clearer standalone drag handle and
light/dark visual check. Real background reminders, arrival, rerouting, weak signal and ETA accuracy
are the next field checks.

### November 4 — local iPhone acceptance session

Rob passed the initial route-screen and plus/search/add checks, and accepted the overview layout
and scrolling. He then approved changing the overview's per-stop minutes/miles to measure from
the previous stop, while retaining cumulative ETA and whole-route totals. Applied that focused
display correction in `components/route-plan-sheet.tsx`; the first stop uses the current-location
leg. The navigation panel and saved route calculations are unchanged. TypeScript, focused lint,
all five route-plan tests and whitespace pass. Rob passed the phone metric retest.
Opening current-stop Intel and returning to navigation also passed. Rob flagged that the chevron
alone did not explain the action and approved an accent-colored `Stop Intel ›` label beside the
business name. Applied in `app/active-navigation.tsx`, retaining the tappable row and a minimum
44-point target. Rob accepted the Stop Intel label. He then approved enlarging the bottom-card
expansion target: the grabber and full ETA/minutes/miles area now toggle expansion, with a minimum
44-point target even before estimates load. Stop Intel, View Route and action buttons remain
separate targets. Rob passed the enlarged expansion target, add-during-navigation (new stop
becomes immediate destination), Skip for Now and Complete Stop tests. Reordering remaining stops
worked, but dragging above the current destination exposed a misleading drop position. Rob
approved pinning the current stop first. In `components/route-plan-sheet.tsx`, edit mode now places
the current stop in a separate fixed card outside the draggable viewport; only later stops are
drag data, and their saved order is appended after the pinned destination. Numbering, move options
and per-leg metrics retain their full-route indexes. Current-stop removal remains available.
TypeScript, focused lint, all 16 route/planning tests and whitespace pass. Rob accepted the pinned
current-stop fix. He also passed End Navigation/Resume, full app close/reopen with route recovery,
future-stop Intel without changing the active destination, and Remove Stop with advancement.
The main local workflow is accepted. Light/dark appearance, automatic arrival, real background
reminder timing/readability, rerouting, poor signal and driving ETA accuracy remain field checks.
Rob approved commit/push and a new private iPhone TestFlight candidate for his internal group only.
Final TypeScript, scoped lint (zero errors, two existing unused StopScreen tractor-type warnings),
all 28 route/planning/Operations Board tests and whitespace passed before publication.

Rob is home and approved local testing before the next internal candidate. Re-ran all 28 focused
route/planning/Operations Board tests, TypeScript and whitespace successfully. Rebuilt the current
navigation source in an isolated local development project, verified its signature, scene support,
Mapbox configuration and development bundle identifier, then installed over FreightIQ Dev on Rob's
paired iPhone. Launch succeeded, the process remained running, and the Mac server delivered the
current iOS bundle. TestFlight build 64 was not replaced. The development server is running at
`http://192.168.1.160:8081` for this physical acceptance session. Owner acceptance is recorded above;
actual driving/background timing remains field acceptance. The clearer standalone drag-handle
refinement remains deferred as agreed. Approved publication procedure: commit the reviewed scoped
changes on `clean-main`, push directly to `origin/clean-main`, build iOS using the existing opt-in
`production-navigation-test` profile, inspect the exact finished IPA, then submit that build using
the existing production submit profile with only `Team (Expo)` requested. Verify processing and
the internal-group metadata result. No Early Testers, Beta App Review, public or Android release.

### November 3 — approved route/navigation field-feedback corrections

Rob approved starting all eight field-feedback corrections. Local implementation now adds active
stops as the immediate destination, preserving the interrupted stop next; removes manual Arrived
controls; opens the existing stop Intel above guidance; adds the route-header plus/search entry;
moves Start/Resume and Driving Alerts into a compact bottom bar; uses stop-count headings and
ETA/min/mi columns; exposes drag handles with accessible move alternatives; and presents rounded
floating guidance/function panels. The native camera and map credits clear the bottom panel.
The existing build specification contains the approved field-feedback amendment.

Native background reminders now include direction text plus an opaque contrasting maneuver image,
and distance milestones with a cooldown. Mapbox's last-instruction-only reminders are disabled;
Operations notifications and the notification delegate are unchanged. iOS owns the outer banner.

Verified: 28 route/planning/Operations Board tests, TypeScript, focused ESLint (zero errors;
two pre-existing unused tractor-type warnings in StopScreen), whitespace, iPhone simulator native
compilation, and reminder-milestone/cooldown assertions against the actual Swift policy. Simulator
interaction opened Intel above guidance, returned to the same destination, completed a stop and
advanced to the next saved destination, and opened full-route estimates. The layout check exposed
and corrected an unconstrained route-list viewport hiding the new bottom bar; a fresh launch then
confirmed Resume opens guidance. No production test fixtures or backend changes.

Pending physical acceptance: actual drag/drop and long-route scrolling, adding a stop during a
drive, current/future stop Intel including saved/locked Intel and Delivery Zone viewing, light/dark
and large text, real background alert visibility/timing, weak signal, and final panel placement.
Simulator UI automation could not perform a scroll/drag gesture (Device Hub reported no available
window), so those are not claimed passed. Existing simulator notification keychain warning was
dismissed for UI checks; this is not a phone-notification acceptance result.

Changed files in this increment (all local/uncommitted):

- `app/(tabs)/(map)/todays-route.tsx`, `app/(tabs)/stop.tsx`, `app/active-navigation.tsx`
- `components/operations-driving-alert-control.tsx`, `components/route-plan-sheet.tsx`
- new `components/navigation-stop-intel.tsx`, `components/route-metrics.tsx`
- `native-navigation/FreightIQNavigation.swift`
- `utils/todays-route.ts`, `utils/route-plan.ts`
- `tests/todays-route.test.ts`, `tests/route-plan.test.ts`
- `docs/build-specs/FreightIQActiveRouteExecutionV1BuildSpec.md`, this document

No commit/push, cloud build, TestFlight group change, Android distribution or public release has
been performed for this increment. Build 64 remains the installed field candidate.
The temporary local test server and simulator guidance session were stopped after verification.

### Earlier November 3 groundwork

November 3 approved Operations posting adjustment before device testing: extracted the existing
board bottom area menu into `components/operations-area-picker.tsx` and reused it from
`app/(tabs)/(map)/operations.tsx` and `app/(tabs)/(map)/operations-compose.tsx`. Posting now offers
Near Me, the same account-scoped Recent Areas, and Browse by State. Selection maps the directory
scope ID to the existing posting slug; report text/category/location/expiration are preserved.
Board filtering behavior remains unchanged. No backend or native configuration changes.
TypeScript, focused ESLint, whitespace and all 12 Operations Board tests pass. Physical iPhone
and Pixel interaction checks, including draft preservation and location permission handling,
remain pending. These three files plus this document are the changes in this increment; all
remain local and uncommitted alongside the separate route work.

### November 2 — Active Route Execution V1

November 3 internal candidate receipt: approved source committed/pushed as `081d10e`. iPhone
production build 64 (`27dfb2bd-0a75-4628-b97d-77c3fe2dfe4b`) finished and the downloaded IPA passed
signature, production entitlement, standalone bundle, Mapbox, scene and existing 3D configuration
checks. Submission `fcbf88c1-f3ac-4350-94df-d722abf9d362` succeeded; its Apple metadata job confirmed
only the requested `Team (Expo)` group, which has automatic build access. No Early Testers,
public or Android distribution. Build 64 is the private field-acceptance candidate; Rob's
installation and real-world acceptance remain pending. See `ReleaseHistory.md` for the receipt.

November 3 private field-test candidate approved: Rob approved the compact navigation panel,
production iPhone build restricted to his sole internal testing group, and commit/push of the
route work plus accepted Operations selector. Navigation now keeps the map above a compact
ETA/time/distance/business panel; Stop Actions expands Arrived/Complete/Skip/Remove and Back to
Route, and Add Stop is inside Route & ETAs. Completion remains explicit. Added opt-in EAS profile
`production-navigation-test`, inheriting production credentials/environment and enabling embedded
navigation plus the SDK-57 scene startup fix. The default production profile remains unchanged.
All 26 focused route/planning/Operations tests, TypeScript and whitespace pass. Physical iPhone
already opened embedded Mapbox; new panel and scroll correction need ongoing acceptance. This
candidate is for Rob's field acceptance only, not Early Testers, Android or public release.

November 3 physical route-preview feedback: the third stop could not scroll fully into view.
The draggable list's outer container had no height constraint beneath the fixed header/map,
so its viewport extended past the screen. Constrained the list container and viewport to the
remaining space in `components/route-plan-sheet.tsx`. TypeScript, focused lint and whitespace
pass. Phone scroll retest pending; delivered through the running development server, no native
rebuild. This file and this document remain uncommitted with the route implementation.
The same preview now abbreviates Colorado to CO and omits trailing United States in displayed
stop addresses, per Rob's phone feedback. Saved addresses are unchanged. Focused lint and
whitespace pass; visual acceptance remains part of the ongoing phone test.

November 3 phone testing: Operations posting selector accepted by Rob on his iPhone. Starting the
saved three-stop route selected WestStar Aviation but did not open embedded navigation because
the installed development binary lacked the Mapbox module. Rob approved replacing FreightIQ Dev.
An isolated local Debug device build with Mapbox 3.34.1 and the inline module compiled successfully,
passed code-signature verification, and was installed over `com.robbyeickhof.mfi.dev` on the paired
iPhone. Reopened against the Mac development server. Production `com.robbyeickhof.mfi` was not
replaced; no TestFlight/store distribution, commit or push. Physical embedded-navigation acceptance
is pending. This focused build retains the unconfigured 3D fallback described below; combined
3D/navigation acceptance remains separate. Rob also flagged the full-width route-preview button
above the route title as visually awkward; its layout adjustment is pending.

The first physical build immediately failed to launch on iOS 27.0.1. Device crash
`FreightIQDev-2026-11-03-061623.ips` shows a main-thread SIGTRAP in
`___UIApplicationEvaluateRuntimeIssueForNoSceneLifecycleAdoption_block_invoke`, before JS or
Mapbox startup. Xcode 27.1 generated an SDK-57 legacy AppDelegate without a scene manifest.
Expo's documented SDK-57 fix is `expo-build-properties` `ios.enableSceneSupport: true` (runtime
support already present in expo 57.0.25). Installed SDK-compatible plugin 57.0.22 and enabled it
only for opted-in embedded-navigation builds. Clean prebuild in the temporary native copy now
generates `EXExpoAppSceneDelegate` manifest and `ExpoReactNativeFactoryProvider` conformance;
legacy window creation is removed. Source changes for this correction: `app.config.js`,
`package.json`, `package-lock.json`, and this document. TypeScript, whitespace and enabled/disabled
configuration checks pass. Corrected device build passed, signed verification passed, and the
replacement was installed over FreightIQ Dev. Live launch logs show React Native loaded the Mac
server bundle; process 27776 remained running across subsequent checks (the failed build exited
immediately). Rob's visual confirmation and embedded-navigation test remain pending. Production
was unchanged. All source changes remain uncommitted.

Rob approved starting the [Active Route Execution V1 build](build-specs/FreightIQActiveRouteExecutionV1BuildSpec.md)
after accepting the existing FreightIQ Route Builder as the foundation. The first usable milestone
is Today's Route -> Start -> embedded Mapbox navigation inside FreightIQ, followed by private
iPhone field testing to refine the interface. November 2 approval covers the agreed UX requirements,
technical preflight, and incremental local implementation under the specification. Commit/push,
account or billing changes, production builds, distribution, and release remain separate gates.

Begin with preflight and saved execution state, then the iPhone navigation integration. Preserve the
existing main-map search and Route Builder; use the same search flow when adding stops during
navigation. Navigation follows FreightIQ's appearance setting, including system light/dark mode.

The first local Slice 1 increment adds version-2 execution data and pure start, arrival and skip
transitions to the existing route utility. Existing completion/removal transitions reconcile the
active stop and finish time. Version-1 records migrate on read at the existing account-scoped key;
invalid execution metadata falls back to Draft while preserving valid stops. Eight focused route
tests and TypeScript pass. Provider command wiring, interaction serialization, driver controls and
physical restart acceptance remain pending; embedded navigation has not been installed. Changes
remain local and uncommitted.

The next local increment wires Start Route, manual Arrived and Skip through the existing provider
and adds execution controls to the Route list. Resume Navigation currently uses the existing external
navigation choice; Mapbox integration follows. Map summary/Intel now follow the saved active stop
even after reorder. Provider writes are queued and compute from the latest saved route; account
changes invalidate queued actions. Nine focused tests pass, including active-stop preservation
after reorder and unrelated completion. Physical tap, save-failure, rapid-action, account-switch and
cold-restart checks remain pending.

November 2 Mac validation: all 25 route/navigation regression tests, TypeScript, focused ESLint,
whitespace checks and iOS JavaScript export pass. Broader suite: 238/242 pass; four map-report-summary
tests fail because their extracted function references `loadCloudReportStatsForStops` outside the
test context. Both that test and map source match HEAD and were not changed by this work.
iPhone 18 Pro simulator boots but has no FreightIQ app installed. Subsequent inspection found
both FreightIQ and FreightIQ Dev already installed on the iPhone 17 Pro simulator
`94ED7E7C-E706-43C5-A090-8357C5F84239`. The existing Dev app was launched and Metro started
with local test mode; no native build was created. UI interactions and app cold-restart persistence
are still unverified. Automatic location arrival remains a future Mapbox
integration test; the current Arrived action is manual.

Subsequent November 2 simulator interaction checks passed using Xcode Device Hub, the actual
simulator UI host in this Xcode version. Dismissed the development-only notification keychain
LogBox that covered bottom actions. Through the app UI, created two fictional local stops
Route Execution Test A/B, added them to Today's Route and verified add confirmation, Start Route,
manual Arrived without completion, full terminate/relaunch restoring Arrived and 0/1 completed,
Complete yielding 1/1, Undo Complete, adding B, Skip A -> B active/A later, and Complete B -> A
active with 1/2 completed. Fixtures remain in the local test app/database for follow-up.
No new native build or production change. Device Hub controls and local Metro/database settings
were the test blockers; stop addition itself passed. Automatic arrival, native navigation,
rapid taps, storage failures and account switches still require separate verification.

November 2 first embedded iPhone increment: pinned Mapbox Navigation 3.34.1 resolved successfully.
An opt-in config plugin adds the two vendor SPM products and Expo's SDK-57 inline Swift module
to the application target; CocoaPods does not manage the Mapbox SDK. The isolated local iPhone
Simulator build passes. Enable only with `FREIGHTIQ_EMBEDDED_NAVIGATION=1`; normal production
configuration retains external navigation. Source additions: `app/active-navigation.tsx`,
`utils/embedded-navigation.ts`, `native-navigation/FreightIQNavigation.swift`, and
`plugins/withFreightIQNavigation.js`; integration edits: `app.config.js`, the existing route screen,
and route context (Mapbox arrival source). All remain uncommitted along with the saved-state slice.

Simulator UI checks: Resume opens real Mapbox road guidance inside FreightIQ; manual Arrived keeps
the stop Upcoming; Back to Route shows the saved arrival; Skip changes the active destination;
Complete saves completion and starts guidance for the remaining stop. System light/dark changes
update the FreightIQ controls and Mapbox appearance without replacing the active request.
The native controller is reused
for destination changes to avoid an older controller's asynchronous cleanup stopping new guidance.
SDK end-of-route dismissal is intercepted so arrival cannot complete or leave a delivery. Request IDs
filter outdated native callbacks. TypeScript, focused ESLint, nine route tests and whitespace pass.
The screenshot uses fictional local Route Execution Test A/B fixtures, not production route data.

This first integration requests only the active destination, so the SDK's ETA is for that stop.
It does not yet implement the full rolling multistop window, route-list ETAs, in-navigation search/edit,
native progress bridge, automatic-arrival acceptance, offline recovery, permission denial, account
switch/save-failure acceptance, or Android integration. Real-phone navigation and simultaneous
Driving Alerts/3D behavior remain unverified. The isolated build includes the existing 3D module's
unconfigured fallback, not an accepted combined 3D/navigation build. No cloud build, billing/account
change, commit, distribution or production deployment occurred for this increment.

November 2 full-route follow-up: added `components/route-plan-sheet.tsx`,
`hooks/use-route-plan.ts`, `utils/route-plan.ts`, and `tests/route-plan.test.ts`; updated the route
screen, active-navigation screen and Swift bridge. Full Route & ETAs is accessible before starting
and during navigation. It shows a road-following route, total driving duration/distance and cumulative
ETA per remaining stop; delivery/service time is explicitly excluded. Completed stops remain listed
separately. All 50 saved stops are included through overlapping 24-destination Directions requests;
partial/failed calculations do not produce a misleading total or modify the route. Active stop stays
first if a driver reorders the remaining queue. Preview refreshes on open/foreground or explicit retry.

Native guidance now receives a rolling window of up to 24 destinations. SDK multileg advancing is
explicitly denied; only a saved FreightIQ action rebuilds the window. Current-leg progress supplies
next-stop ETA/distance and updates the corresponding stop estimates in the full-route list. The SDK's
last-stop bottom banner is hidden. Tail-only changes outside the current native window do not restart
guidance. Totals cover the remaining driving route; they do not add an unrequested return to the yard.

Verification: local iPhone native build, TypeScript, focused ESLint and whitespace pass; 14 route and
planning tests pass, including 24/25/50-stop continuity, response ordering, cumulative ETAs and partial
response rejection. A live three-coordinate GJ planning check retained order, returned three positive
legs (about 6/10/10 minutes, 26 total) and 481 road geometry points. Simulator preview rendered the full
road route and both test-stop ETAs. Existing A/B fixtures share a coordinate, so their ETAs coincide.
Native multistop guidance showed a next-stop ETA; simulated GPS arrival marked B Arrived without
advancing, and driver Complete moved guidance to A. Opening Full Route & ETAs during guidance showed
remaining estimates plus the completed stop, and Close returned to the same active delivery.
A modal safe-area issue was found and corrected.
Physical driving, failure/offline recovery, in-navigation editing, background/alerts/3D combination,
Android native integration and release acceptance remain open. All route work remains local and
uncommitted; no cloud build or tester distribution was performed.

November 2 approved UX polish: navigation now has compact Route & ETAs, Add Stop and More
controls, with separate next-stop arrival/time/distance readouts. The route sheet supports adding,
removing and reordering remaining stops while the current destination stays active. Move offers
tap-based earlier/later options as well as the existing drag interaction. Add Stops reuses the
existing FreightIQ main-map search and stop-creation flow, stays open for additional stops, and
shows immediate added-name/count feedback. A newly created stop is added directly without the
unnecessary nearby-stop chooser or Intel detour. Normal main-map behavior remains unchanged.

Changed files in this increment: `app/active-navigation.tsx`, `components/route-plan-sheet.tsx`,
`app/(tabs)/(map)/index.tsx`, and this document. TypeScript, whitespace and 14 route/planning tests
pass. Focused lint has no errors and one existing main-map hook dependency warning. React review
covered hook lifetimes, queued writes, visible control labels and conditional search mounting.
Simulator UI verified: create C/D while navigating; immediate added confirmation; A/C/D -> A/D/C
through Move Earlier; remove C -> two remaining stops; search existing C and add -> three stops;
Resume returns to A guidance with arrival still saved and no completion. System light/dark updated
both controls and navigation. Fixtures are fictional local-only stops. Drag gesture itself remains
unverified because the Device Hub coordinate interface rejects drag; tap reorder passed. Physical
iPhone/weak-signal/large-text checks remain pending. This increment needed no native or cloud build.
All route changes remain uncommitted; production and tester builds were not changed.

3D Yard View has reached tester follow-up status based on Rob's November 2 report. Its existing
acceptance and distribution evidence is retained below; focused tester defects can be handled
separately. No new store-state verification is implied by this objective transition.

## Prior Work and Tester Follow-up

### October 28 — 3D Yard View V1 private acceptance and focused-view UX

Google Maps 3D Yard View is privately available in iPhone TestFlight Build 61. Production-device
testing across multiple saved Delivery Zones passed without a reported crash, marker, camera, or
return-flow defect. Android's corresponding dedicated native implementation now also has physical
Pixel acceptance; no Google Play audience has access.

The approved next increment keeps **View DZ** and **Edit DZ** as the two Intel actions. **View DZ**
opens focused 2D inspection, where the irrelevant locate-me and create-stop controls are replaced
with a labeled **3D** switch. The same 3D switch is available when focused DZ inspection is opened
from a stop preview card. The return action follows the entry point: **Back to Intel** from Intel and
**Back to Stop** from the preview card. Normal map controls and the existing DZ editing flow remain
unchanged.
Physical iPhone acceptance passed October 29 for all three real entry paths: a normal stop Preview
Card returned through **Back to Stop**, Intel returned through **Back to Intel**, and the expanded
next-stop Preview Card on the route map returned correctly. In every path the focused 2D screen
showed the new 3D control and the 2D/3D transition worked.

Physical Pixel acceptance passed October 31 after moving Android's 3D map into a dedicated native
activity and replacing terrain-relative markers with fixed-size geographic marker views. Daltile,
Jabil Engineering, Consolidated Electrical Distributors, and Telluride Ski & Golf Warehouse opened
without a gray-screen crash or MapConfigs authentication failure. Daltile passed repeated 2D/3D
transitions, marker anchoring and zoom checks, Android background/resume, cold app restart, Preview
Card -> View DZ -> 3D -> Back to Stop, and Intel -> View DZ -> 3D -> Back to Intel. Initial focused
2D rendering showed the green Stop and blue Delivery Zone markers correctly. TypeScript, focused
ESLint, and whitespace checks pass. Commit, push, production build, Google Play closed-test upload,
tester distribution, and release remain separate gates.

Initial Pixel testing authenticated successfully after the EAS signing certificate was added to
the already-restricted Android API key, but exposed an Android view-lifecycle defect: the first map
could remain on its loading screen and a later hidden/second view crashed because Google permits
only one active `Map3DView`. The local candidate now renders the native view only while the 3D
screen is focused and follows Google's create/callback/start/resume order. Replacement private EAS
development build `ea8450c9-4347-4558-bad3-88217ec9e726` completed and its APK was downloaded and
verified with SHA-256 `88d75c2c6859ac8c5cf072d1d2467363238b6acb64928a0edbd07c16958786b0`.
Installation and physical Pixel retest remain pending until the phone is reconnected.
The same local candidate also passed a clean iPhone Simulator native build and launch on October 29.
Using the dedicated local phone-test account and local Supabase fixtures, both authenticated entry
paths were exercised: Preview Card -> View DZ -> 3D showed **Back to Stop**, and Intel -> View DZ ->
3D showed **Back to Intel**. Both paths rendered live Google 3D imagery without crashing; the Intel
path also visibly rendered the green Stop marker and blue Delivery Zone marker. Simulator logs had
no FreightIQ fatal or crash entry. A development-only Expo Notifications keychain warning displayed
an error toast over the bottom controls, so the final return-button taps could not be completed in
this simulator run. Build 61 subsequently passed real-world physical-iPhone testing, including use
in a weak-signal area, with no reported crash, error, or 3D DZ workflow defect.

Rob approved the focused 3D DZ source publication and a new iPhone production candidate restricted
to his one-person internal TestFlight group. Commit `3c23d3c` was pushed to `origin/clean-main`.
EAS production build `3f30412e-b45c-41a1-b45e-47b059e188be` finished as FreightIQ 1.0.1 (61) from
that exact commit. The downloaded IPA passed deep/strict signature, bundle/version, production push
and TestFlight entitlement, disabled-debugging, and embedded 3D production-configuration checks;
SHA-256 is `6b77a3df0c43053fad0dd580e6df7dfb12f9b7dece38939d67f3426fb0b34fae`.
Submission `aee55868-7423-4ab0-8e35-a0fb025dd514` was accepted and processed by App Store Connect.
Initial live TestFlight verification showed Build 61 assigned only to `Team (Expo)` with one invite.
After physical-iPhone acceptance, Rob approved adding the existing `Early Testers` external group.
Build 61 was submitted with focused 2D/3D DZ testing notes and automatic notifications enabled.
App Store Connect now shows the build as **Testing**, assigned to `Team (Expo)` and `Early Testers`,
with eight external invites. `Early Testers 2` was not assigned, and no public App Review submission
occurred.

### October 26 — Canada Core Compatibility V1

An enthusiastic prospective tester in southern Saskatchewan exposed a bounded prerequisite: the
core FreightIQ stop workflow must support Canada correctly before he is invited. Rob approved the
[Canada Core Compatibility V1 specification](build-specs/FreightIQCanadaCoreCompatibilityV1BuildSpec.md)
on October 26. Government road-condition feeds, Canadian Operations expansion, internationalization
beyond the United States and Canada, and store/tester actions are excluded.

The local candidate now uses the same shared iPhone/Android locality contract for `US` and `CA`.
Mapbox suggestion searches remain geographically bounded to those two countries. Complete retrieved
locality is retained directly; incomplete selected results and manual pins use one reverse lookup at
the exact chosen coordinates. Create Stop displays the resolved country without asking the driver to
select it, never defaults an unresolved stop to the United States, and preserves City unknown.
Canadian province/country values flow through creation, city discovery, and Move Stop. The reviewed
Move Stop migration requires and atomically persists `country_code` while preserving the existing
authorization, concurrency, duplicate, Delivery Zone, and attached-Intel boundaries.

Live read-only Mapbox verification against Regina confirmed `CA`/Regina search results and the
coordinate fallback's `Regina`/`SK`/`CA` result. All 239 app tests and TypeScript pass. Focused ESLint
has no errors and one pre-existing hook warning. Rollback-only database verification passes 41 Move
Stop and 7 Canadian-create assertions; the candidate is installed only in the local Docker database
with no migration-history stamp, and public/private database lint is clean. Production, repository
publication, native builds, tester distribution, and the tester invitation remain untouched.

An iPhone Simulator launch check passed with its location set to Regina, Saskatchewan: FreightIQ
opened normally and centered the Apple map in Regina without a country selector. All 239 app tests,
the production-mode iOS JavaScript export, 7 Canada database checks, 41 move-stop checks, database
lint, and live locality checks across five Saskatchewan cities plus a Denver US control pass. The
repository-wide database runner still has unrelated pre-existing local
permission/configuration failures in older bot-protection and area suites; the Canada-adjacent
suites pass and those older fixtures were not changed. The remaining gates are the complete
Saskatchewan development flow, physical iPhone and Pixel acceptance, scoped diff approval, then
separately approved production migration, commit/push, native builds, owner build verification, and
TestFlight distribution.

Rob approved those bounded production/source/iPhone gates on October 26, with distribution limited
to his existing one-person internal TestFlight group. Production project `finjqunyuyfxiesumuxk`
was healthy. The normal CLI dry run remained blocked by the documented hosted-version mapping, so
no history repair or broad push was attempted. The exact Canada migration was installed once as
hosted version `20261026202504`; all 458 stops, 466 reports, and 19 Operations updates remained.
Canadian Move Stop, permissions, rollback-only create verification, and unchanged advisor results
passed. External Early Testers and public App Review remain excluded. Receipt:
`scripts/fixtures/canada-core-production-receipt-20261026.json`.

Canada source commit `e383933` was pushed to `origin/clean-main` with unrelated Routing Lab work
left unstaged. EAS iOS production build `c1ad1361-d7f2-4214-aacd-595d5d793367` finished as FreightIQ
1.0.1 (57) from that exact commit. The downloaded IPA passed deep/strict signature verification,
has the production push and TestFlight entitlements, disables debugging, and has SHA-256
`283b80bf827a231ef9a43a80b95c1ae1bd8030ea607a46c6e73f6cfc0222932e`. Submission
`04b6a69f-195d-4b30-a32d-53a7b590971c` was accepted by App Store Connect with only the existing
`Team (Expo)` internal group specified. The completed TestFlight metadata job found exactly that one
requested group and verified build 57 was assigned. Installed-iPhone acceptance remains pending;
Early Testers and App Review were not included. Receipt:
`scripts/fixtures/canada-ios57-release-receipt-20261026.json`.

### October 24 — Honest offline stop snapshots

Physical testing of the on-demand map-summary correction confirmed that the current **Save Stops for
Offline** action keeps marker identity/location but does not preserve the shared Driver Reports/Core
Intel a driver expects to use in a dead zone. Inspection also confirmed that `mfi:pins:v1` and
`mfi:view-cache:v1` are automatic working stores populated by map loads, new-stop creation, and older
view behavior. The user-facing **Cached Stops** count therefore mixes deliberate and automatic
entries. Normal logout does not clear the unscoped map/stop cache.

Rob approved investigation and preparation of a focused specification on October 24. The proposed
[Offline Stop Snapshots V1 specification](build-specs/FreightIQOfflineStopSnapshotsV1BuildSpec.md)
separates explicit account-scoped offline snapshots from working map data; includes stop location,
Delivery Zone, shared Core Intel, and current Driver Reports; visibly labels saved time and older
copies; excludes Locked Personal Intel and offline writes; purges snapshots on logout/account
deletion; and uses one bounded guarded server operation instead of per-stop bulk reads. The draft
allows at most 50 deliberately saved stops and 500 combined visible reports, refuses incomplete
batches rather than silently truncating them, and keeps earlier complete copies after failures.

Rob approved the specification and bounded local implementation on October 24. The local candidate
now uses a distinct versioned, account-scoped offline index whose entries point to complete snapshot
versions, so an interrupted replacement keeps the earlier index/copy. Map Tools shows only
deliberately saved offline stops, supports bounded current-view save, refresh, individual removal,
and remove-all, while Preview Card supports one-stop save. The Intel screen falls back to saved
location, Delivery Zone, shared Core Intel, and Driver Reports after live reads fail; it labels the
saved time, marks copies older than seven days for refresh, and keeps offline editing unavailable.
Explicit logout removes the active account's copies. Legacy pin/view caches remain map working data
and never count as offline saves.

Local migration `20261024142353_add_offline_stop_snapshots_v1.sql` adds one POST-only guarded
`offline_snapshots` operation. It accepts 1–50 unique available stops, excludes blocked/restricted
reports and Locked Personal Intel, refuses batches above 500 visible reports, and returns the whole
batch or no usable data. It does not change guard thresholds or expose a direct client bypass. The
migration and eight focused database assertions pass locally; private/public database lint reports
no errors. All 233 app tests and TypeScript pass. Focused ESLint has only the previously known
warnings. The complete legacy database harness still hits its previously known direct-call
permission assumptions after earlier assertions, so it is not counted as evidence for this
candidate. Physical iPhone testing on October 24 first exposed that the map Preview Card still used
live-only summary and Delivery Zone reads while offline. The corrected candidate now falls back only
to that account's deliberate saved snapshot after a live preview read fails, including Core Intel,
Driver Report count, votes, and Delivery Zone. The same saved stop then passed the iPhone Airplane
Mode Preview Card and full Intel-page checks.

The Pixel passed the same saved-stop Airplane Mode Preview Card and full Intel-page checks on
October 24. Physical iPhone and Pixel acceptance is complete. Production migration/deployment,
commit/push, native builds, tester distribution, and release remain separate gates.

Rob separately approved the production migration on October 24. Preflight confirmed the linked
project `finjqunyuyfxiesumuxk` was healthy and had a scheduled physical backup from approximately
three hours earlier. The normal broad CLI push remained intentionally blocked by the documented MDT
hosted-version mapping, so no history repair, `--include-all`, seed, or role push was attempted. The
exact committed migration (SHA-256
`339ef9a40d927bd2b0f7542ca5ae678b135bb8dbe514b3c055083fc95397b4b6`) was installed once through
the versioned Supabase migration interface as hosted version `20261024152452`. Production retained
all 444 stops, 457 reports, and 19 Operations updates. The new private snapshot function, guarded
dispatcher, and guard allowlist are installed; anonymous guarded access and direct authenticated or
service-role execution of the private reader remain denied. A rollback-only authenticated probe
returned one requested snapshot with three reports and no Locked Personal Intel, while the existing
stop-detail and stop-stats operations still returned normally. Advisor categories and counts matched
the pre-deployment baseline. No native build, tester distribution, or release occurred. Receipt:
`scripts/fixtures/offline-stop-snapshots-production-receipt-20261024.json`.

The production migration/deployment gate is complete. Native builds, tester distribution, and
release remain separate gates.

### October 23 — On-demand map report summaries

Rob approved a narrow client correction after a read-only investigation confirmed that his normal
use triggered security case `73a8470c-6717-4669-a202-e74292732626`. The 10:21–10:33 Mountain gateway
window showed 21 guarded library refusals; hourly shadow observations showed 105 `stop_stats` calls
returning 4,732 rows. Individual refused operations were not retained, so their precise breakdown is
unknown. The map's pins/refresh effect requested summaries for all cached pins, including unopened
stops, while the guard correctly charges those summaries as detailed reads.

The local candidate removes that bulk effect and requires one explicit selected stop for each
summary load. Opening/reopening a preview still refreshes that stop; existing cached marker stats
remain, but unopened markers no longer receive background cloud-summary refreshes. Missing/offline/
throttled reads preserve cached summaries and the existing preview error behavior. No server limits,
alerts, account exemptions, database changes, new permissions, or production changes.

All 226 tests, TypeScript, and focused ESLint passed. Five new regression tests cover on-demand
selection and success/missing/offline/throttled cache preservation. Physical iPhone acceptance
passed October 24 for ordinary map use, marker/search preview loading, reopen, return after an Intel
edit, and online recovery. The offline check exposed a separate existing product gap: **Save Stops
for Offline** stores map-pin identity/location but not shared Driver Reports/Core Intel, and the
displayed cached-stop count also includes automatically stored created stops and older view-cache
entries. True offline Intel snapshots, freshness labeling, account/privacy invalidation, and clear
separation between deliberate offline saves and working caches are documented as separate backlog
work and are not added to this security correction. Pixel acceptance passed the same map,
marker/search preview, reopen, Intel-return, and recovery checks on October 24. Both-phone
acceptance is complete. Commit/push and native release remain separate gates. See the existing
[bot-defense specification](build-specs/FreightIQBotScrapeProtectionV1BuildSpec.md).

### October 21 — Carrier-neutral nationwide Operations area directory

Real iPhone use of the COtrip/UDOT tester build confirmed that the flat six-area picker will not
scale as Utah and later territories are added. Rob supplied the current Grand Junction service
territory's Colorado outer checkpoints—Telluride, Ouray, Gunnison, Crested Butte, Hotchkiss,
Paonia, Rifle, Meeker, Craig, Rangely, Norwood, Nucla, Naturita, Gateway, Bedrock, and Paradox—and
defined the Utah operating corridor through Moab, Monticello, Blanding, and Bluff with an
approximate 50-mile east/west reach. Colorado edge towns require a practical 25–30 mile cushion and
route-aware boundary rather than hard town limits.

Montana tester use exposed that every driver currently sees the same six Colorado areas plus COtrip
and UDOT controls. Rob approved revising the
[Operations Area Directory V1 specification](build-specs/FreightIQScalableOperationsAreasV1BuildSpec.md)
around a carrier-neutral nationwide directory. Nearby, saved, and recent areas lead the experience;
states organize browsing; practical operating regions remain the posting leaves; unsupported
territory never falls back to Colorado; and official-source controls appear only where they can
return relevant data. Public freight-terminal directories may help discover working hubs, but
carrier codes, branding, transit-time maps, and claimed service boundaries do not become FreightIQ
product data.

The Product Owner approved the revised nationwide directory specification, the Colorado/Utah
practical-area model, the 160-mile Missoula pilot circle, and the bounded local implementation on
October 21. The local implementation now has server-owned hierarchy and geometry, legacy-area
membership, guarded directory and group reads, contextual official-source choices, practical-leaf
posting, and scope-aware map behavior. Existing six-area rows and old RPC behavior remain intact.
The focused directory database test, all 204 mobile tests, TypeScript, focused lint, and local
public/private database lint pass. On October 22, physical iPhone acceptance passed the simplified
picker: Near Me selected Grand Valley / I-70, state browsing exposed only the appropriate practical
areas, Recent Areas updated correctly, and Colorado, Utah, and Montana each showed only their
relevant source controls. Pixel acceptance passed the same focused flow on October 23: Near Me
selected Grand Valley / I-70, Moab and Missoula appeared in Recent Areas, and Colorado, Utah, and
Montana each exposed only their relevant source controls.

On October 23, after separate Product Owner approval, the two exact pending Supabase migrations
were deployed to production following confirmation of a scheduled physical backup. Production
verification preserved all 443 stops, 456 reports, 19 Operations updates, and the six legacy area
rows; installed the three approved directory groups and ten practical leaf areas; retained the
legacy official-read and posting interfaces; denied anonymous access to the new guarded reads; and
confirmed the report-timestamp backfill, trigger, geometry index, and source mappings. The advisor
comparison introduced no new warning-level findings. The currently distributed production app then
passed the backward-compatibility smoke test: Operations opened normally, legacy areas and source
filters loaded, official cards expanded and mapped correctly, return navigation worked, and an
existing stop's Driver Reports loaded normally. Native builds, tester distribution, and release
remain separate gates.

Later production use on October 22 confirmed that COtrip incidents remained healthy while the
planned-events endpoint was returning HTTP 500 responses. The existing single warning made that
partial upstream failure sound like all official data was unavailable. Rob approved a focused local
wording correction: when planned events alone are delayed, Operations now says that COtrip
planned-event information is delayed while live incidents and Driver Updates remain available. A
broader outage retains the existing general warning. All 213 mobile tests, TypeScript, focused lint,
formatting, and whitespace checks pass. Physical-iPhone acceptance passed October 23: the targeted
partial-outage fixture displayed the specific planned-events warning, and switching to Driver
Updates removed it. Pixel acceptance passed the same partial-outage and Driver Updates checks on
October 23. Commit/push, builds, and distribution remain separate gates.

Montana's official public MDT feeds are technically feasible, and Rob directed FreightIQ to proceed
without agency outreach. On October 23 Rob approved the completed technical source contract and its
bounded local implementation. The local candidate now ingests incidents, restrictions, non-routine
road conditions, and only truck-impacting construction; uses conditional polling and independent
last-trusted snapshots; preserves source isolation; and adds Montana-scoped **Official MDT** controls,
health, attribution, and notice behavior. Live official payload compatibility, 226 app tests, focused
COtrip/UDOT/area/MDT database tests, TypeScript, database lint, and ESLint passed (two pre-existing
unused-variable warnings remain in `app/(tabs)/stop.tsx`). Focused physical iPhone and Pixel
acceptance passed October 24: Montana source controls, live cards, expand/collapse, map return,
notice scrolling, both official links, filtering, refresh, background return, state isolation, and
freshness warnings behaved correctly. Normal cross-state area changes now silently reset an
inapplicable official source to Driver Updates; genuine feed-health warnings remain. Hosted
migration/function deployment, schedule activation, commit/push, native builds, distribution, and
release remain separate gates.

Rob approved the corrected production procedure on October 24 after preflight confirmed the existing
official-feed job already ran every 15 minutes. A scheduled physical backup from approximately two
hours earlier was visible before execution. Supabase installed hosted migration
`20261024140144_add_mdt_official_conditions`, deployed authenticated collector version 6, and kept
the existing 15-minute job active and unchanged. The first protected run returned HTTP 200 and
accepted 16 MDT events, 9 restrictions, 145 road-condition records, and 34 truck-impacting
construction records. A second run conditionally accepted all four feeds as unchanged. Missoula's
guarded read returned 133 relevant active records; all 204 stored MDT rows had distinct source IDs.
Anonymous and authenticated ingestion execution remained denied, service-role execution remained
allowed, legacy COtrip/official readers returned successful response codes, and the area-directory
contract remained version 1. COtrip incidents and both UDOT feeds refreshed normally. COtrip planned
events retained their last trusted snapshot during the already-known isolated upstream HTTP 500.
No new advisor warning, scheduler change, mobile build, tester distribution, or public app release
was introduced. Receipt: `scripts/fixtures/mdt-production-receipt-20261024.json`.

### October 22 — Per-field Driver Report freshness dates

Rob approved adding a separate freshness date beneath Delivery Details, Best Approach, Check-in
Notes, and Driver Notes on the Intel page. The local database now stamps only the text field that
actually changed; unchanged fields retain their prior date, cleared fields clear their date, and
existing content uses the report's last update as the best available historical date. Guarded shared
and owned-report reads expose only the four new dates alongside their existing fields.

The focused database and mobile contract tests, guarded owned-report security test, all mobile
tests, TypeScript, focused lint, database lint, formatting, and whitespace checks pass. Physical
iPhone acceptance confirmed that the four dates display under Driver Reports and editing only Driver
Notes updates only that field's date. Pixel acceptance passed the same four-date display and
Driver-Notes-only update check on October 23. The approved production migration and verification
completed with the nationwide directory rollout on October 23: all 456 reports survived, all four
timestamp columns backfilled without invariant failures, the field-update trigger is installed,
and guarded permissions remain bounded. Native builds, distribution, and release remain separate
gates.

### October 22 — Delivery Zone map legend

Early-tester feedback showed that the green stop marker and blue Delivery Zone bullseye were not
self-explanatory in Delivery Zone inspection mode. Rob approved a focused local clarification. The
inspection view now places a compact **Stop / Delivery Zone** legend above the existing return card,
using both words and distinct marker shapes rather than color alone. The blue map marker also has an
explicit Delivery Zone accessibility label. The normal map, marker coordinates, navigation, and
Delivery Zone data are unchanged. Focused tests, TypeScript, focused lint, formatting, and whitespace
checks pass. Physical-iPhone acceptance passed October 23: the legend was clear in Delivery Zone
inspection, disappeared after returning to the stop, and normal map controls remained functional.
Pixel acceptance passed the same Delivery Zone inspection and return flow on October 23.
Commit/push, builds, and distribution remain separate gates.

### October 19 — Official UDOT Traffic bounded local implementation

Rob approved extending the accepted COtrip Operations integration with the verified UDOT Traffic
Events and Current Road Conditions feeds. The local implementation adds independent Utah endpoint
ingestion and health, private source-aware storage, server-side encoded-polyline decoding,
geometry-based area matching, a conservative snapshot-count-collapse guard, backward-compatible
Colorado-only reads for existing app builds, and guarded source-aware reads for the updated app.
Routine UDOT Dry/Fair/no-restriction segments are omitted; actionable conditions retain the
Official UDOT Traffic label, compact card, map action, source notice, and separate COtrip/UDOT
filters. Rob approved making Driver Updates the first and default source, followed by COtrip, UDOT,
and the combined All view. Driver update content and Driving Alerts remain unchanged.

The live UDOT key is not stored in the repository or mobile app. TypeScript, focused lint, all 203
mobile tests, and whitespace checks pass. The migration applied cleanly to the existing local
COtrip schema; its rollback-only database test passed Utah source isolation, guarded permissions,
and the snapshot-collapse safeguard, and public/private database lint is clean. Physical iPhone and
Pixel acceptance passed October 23 against refreshed local fixtures: both UDOT event and actionable
road-condition cards loaded, details expanded and collapsed, View Map opened the blue official
marker, and the UDOT source notice opened, scrolled, and closed normally. Production secret storage,
hosted migration, function deployment, schedule activation, commit/push, builds, distribution, and
release remain separate gates.

### October 16 — Stop-search punctuation normalization implemented locally

Physical-iPhone use exposed that searching `st m` could return Northwest Machine Works Inc and 1150
West Market Street while omitting the existing St. Mary's Hospital stop. The accepted search
function preserved punctuation, so incidental literal `st m` fragments qualified while the period
in `St. Mary's` prevented the intended prefix match.

Rob approved the focused correction in the existing Search Relevance specification. The reviewed
implementation now normalizes punctuation and repeated whitespace for matching only,
preserves accented letters and saved display text, and ranks the normalized hospital-name prefix
above incidental name/address fragments. Two matching trigram indexes preserve the bounded,
index-assisted design. The guarded client route, permissions, result fields, map context, distance
ranking, limits, hidden-stop filtering and telemetry are unchanged.

All 21 focused database assertions and all 217 current guarded-cutover assertions pass; local
public/private database lint is clean, and query-plan evidence confirms the normalized name index is
eligible for the intended lookup. The older pre-cutover scrape-protection suite stops on direct-read
permissions intentionally removed by the later guarded-read closure; its current replacement passes.
No COtrip/Operations code or behavior changed. Final diff review, local app/device acceptance, any
hosted migration, commit/push, build, distribution and release remain separate gates.

October 18 iPhone testing passed `st m`, `st. m`, `St Mary`, and `St. Mary's`, with St. Mary's first.
It also confirmed that `Canyon` correctly has no saved-stop result in the local fixture while All
can still return outside place results. Testing then exposed that `St.` was rejected because
normalization left only two letters. Rob approved allowing two-character local saved-stop name
prefixes while keeping fragments, addresses, fuzzy/distant matching, cities, drivers, and nearby
places at three characters. The local follow-up now has a dedicated prefix index, 21 passing
database assertions, five passing app-readiness tests, passing guarded-read tests, TypeScript,
focused lint, database lint, whitespace checks, and an indexed two-character query plan. Updated
iPhone and Pixel acceptance passed on October 18. Both phones returned St. Mary's first for `St`,
`St.`, `st m`, and All-scope `St.`; incidental Machine/Market fragments stayed out of the
two-character results, and `S` showed the two-character guidance. The iPhone also passed `st. m`,
`St Mary`, and `St. Mary's`; `Canyon` correctly remained absent under Stops while All could return
outside place results. Metro showed no device errors. The three exact fictional phone-test stops
were removed afterward and zero matching fixtures remain. The focused local/device gate is complete.
Rob approved the hosted database gate on October 18. Migration
`20261016192006_normalize_stop_search_punctuation.sql` was applied by an isolated rollout package
that deliberately excluded the pending Official COtrip migration. Production verification kept all
433 saved stops unchanged, confirmed all three new search indexes are valid, preserved the existing
direct-access restrictions, and returned St. Mary's first for both `St.` and `st m`; one-character
search remained rejected. Public/private database lint is clean. Supabase advisors reported no
search-migration finding; their remaining notices are pre-existing and unrelated to this change.
The canonical broad migration command is intentionally still blocked by the older pending COtrip
migration, so it must not be forced or run with an include-all option. Rob approved committing and
pushing the reviewed search package on October 18. App build, distribution and release remain
separate approval gates. Until the app-side change is released,
existing app versions can benefit from the hosted `st m` and `St.` correction, while raw two-letter
`St` search still requires the updated app.

### October 15 — Official COtrip Conditions V1 local iPhone acceptance

Rob approved Gates 2–5 of the
[Official COtrip Conditions V1 specification](build-specs/FreightIQOfficialCOtripConditionsV1BuildSpec.md).
The active scope is local only: private normalized incidents/planned-events storage, complete
paginated ingestion with independent feed health, guarded authenticated reads, mixed Operations
cards/source filtering, supplied-point map presentation, the required CDOT disclaimer, and local
verification. A live key, production migration, deployed function, schedule, distribution build,
commit, and push remain separate approval gates.

The focused physical-iPhone check passed against local Supabase using sanitized incident and planned
event fixtures. Rob confirmed the Official COtrip source filter showed both cards, the complete CDOT
disclaimer was readable, and each card's View Map action opened the matching blue official marker.
The initial check exposed a missing authenticated execute grant between the guarded public RPC and
its private reader plus a missing initial success timestamp; both were corrected locally. The RPC
then returned both fixtures with healthy feed state. The app now also reports an official-read
failure instead of incorrectly showing “All clear.” Pixel acceptance remains pending. Production,
live credentials, deployment, scheduling, distribution, commit, and push remain unchanged.

Rob identified that the original “Source Info” label could make the CDOT disclaimer appear to cover
the entire mixed feed. The first approved local correction renamed it “About Official COtrip” and
stated that it applies only to cards labeled Official COtrip; Driver Updates remain separately
attributed to FreightIQ drivers. The iPhone check confirmed that distinction, then exposed that the
required legal paragraph still dominated the sheet and was unlikely to be read. The approved
follow-up keeps the first sheet short and practical, moves the unchanged required language behind
“Read the full required CDOT disclaimer,” and presents it in a separate scrollable view with larger
line spacing. Rob confirmed the revised summary and full-disclaimer views look good on the physical
iPhone. The Pixel then passed the same local flow: sign-in, Operations, Official COtrip filtering,
official fixture presentation, the short source explanation, the separately scrollable full CDOT
disclaimer, and official map behavior. Focused iPhone and Pixel presentation acceptance is complete.

### October 10 — Recoverable Stop Lifecycle V1 accepted on iPhone and Pixel

The complete lifecycle database/mobile diff and current Supabase guidance were reviewed. One bounded
Android edge case was corrected: the post-removal Undo/Done alert is now non-dismissible so a driver
cannot dismiss it and remain on a stop already hidden by the server. Four focused mobile contract
tests were added. Thirty-two database assertions, all 185 mobile tests, TypeScript, public/private
schema lint and diff whitespace checks pass; focused ESLint has no errors and retains only the two
existing `stop.tsx` unused-variable warnings.

The nineteen receipt-backed bot-defense, relocation and access-closure migration files now use the
exact versions already assigned by Supabase. Every SHA-256 remained unchanged, the local-only ledger
was aligned to the existing local schema, and linked history now matches through access closure.
Evidence: `scripts/fixtures/migration-version-reconciliation-20261010.json`.

Rob approved the exact two-file hosted package. The October 10 10:57:29 UTC physical backup was
confirmed before deployment. Supabase applied lifecycle version `20261009212734` and lint-cleanup
version `20261010140014`. Its optional pg-delta cache refresh timed out afterward, but independent
verification confirms success: linked history aligns, the follow-up dry run is empty, hosted
public/private schema lint has zero findings, and the rollback-only production transaction passed
grants, owner/non-owner removal, recovery listing, 30-day metadata, child-data preservation,
restoration, merge tombstone/moves and private audit checks. Independent cleanup counts are zero for
both disposable users, both stops, report, private note and lifecycle events. Receipt:
`scripts/fixtures/recoverable-stop-lifecycle-production-receipt.json`.

Physical iPhone and Pixel acceptance passed against the deployed backend using the existing SDK 57
development clients. Both phones passed delete, immediate Undo, Settings restoration, map/search
exclusion, recovery, merge, and persistence after a full app restart. The initial iPhone route test
found that deletion cleared map/search caches but left the locally persisted Today’s Route snapshot.
The approved correction now removes the deleted stop from Today’s Route before reporting success;
the focused lifecycle/route suite, TypeScript, formatting and diff checks pass, and both iPhone and
Pixel confirmed the stop remains absent after restart. Commit/push, native production builds and
distribution remain separate approval gates.

### October 10 — existing database lint findings cleaned locally

Rob approved fixing the three unrelated database-lint findings surfaced during Recoverable Stop
Lifecycle verification while the context was fresh. Generated local migration
`20261010140014_clean_database_lint_findings.sql` makes the two existing collection JSONB
initializers explicit, removes three unused driver-collection variables and rewrites the private
pause lookup to calculate the same salted actor key internally rather than requiring the linter to
invoke a separately revoked private helper. No grants, policies, thresholds, result shape, ordering
or exposed API changed. Full local public/private schema lint now reports no errors or warnings.
The collection functional suite passed 41 of 43 assertions; its two failures are the already-known
local anonymous-grant drift and all pagination/order/visibility checks passed. The security-response
suite confirmed the real guarded read and denial paths before encountering pre-existing synthetic
case state. This migration was subsequently deployed with the lifecycle backend as recorded above.
No threshold, API, grant or policy behavior changed.

### October 9 — Recoverable Stop Lifecycle V1 implemented locally

Walker Products investigation confirmed FreightIQ had no durable stop deletion/merge history. Rob
approved running the focused Recoverable Stop Lifecycle V1 build after accepting the Operations
candidates. Contract: `docs/build-specs/FreightIQRecoverableStopLifecycleV1BuildSpec.md`.

Local implementation replaces owner hard-delete with a 30-day recovery window, preserves attached
reports/votes/Delivery Zone/Locked Personal Intel, adds owner-only restore plus immediate Undo and
Settings > Recently Removed Stops, and retains merged sources as hidden audited tombstones. Private
lifecycle evidence excludes report/private-note/contact/DZ content. Removed rows lose the active
owner link so existing owner-readable paths cannot surface them; recovery ownership is stored
separately and restored atomically. No automatic purge is included.

The generated migration applied transactionally to the existing local database. Thirty-two focused
database assertions pass, including non-owner denial, normal-detail exclusion, stale-write denial,
child-data preservation, restoration and merge evidence. TypeScript passes; focused ESLint has zero
errors and only two pre-existing `stop.tsx` unused-variable warnings. Hosted migration, physical
iPhone/Pixel acceptance, commit/push, builds and distribution remain separate approval gates.

### October 9 — Operations release candidates accepted on iPhone and Pixel

Rob confirms the installed production candidates are accepted: iOS1.0.1(51) passed the Operations
smoke check and has also remained reliable through substantial ordinary iPhone use; Android1.0.1(32)
passed the corresponding Pixel smoke check. This is Product Owner physical-device acceptance of the
already-uploaded candidates, not a new build, upload, store submission or public rollout. The
Operations candidate acceptance gate is complete. No further Operations code or candidate release
is pending; any later stop-lifecycle protection is a separate future build.

### October 7 — Operations release candidates uploaded

Rob deferred App Lock changes and approved new builds with the accepted Operations fixes.
App Lock remains unchanged. Production-profile iOS51 and Android32 (version1.0.1) finished
from exact committed source3e01a362a7245a93b4be0f0c39f5afe06814f786 in isolated clean clone
`/tmp/freightiq-release-3e01a36-PvCumg`. Fresh npm ci applied all three existing patches;
131 committed mobile tests, TypeScript and focused layout lint passed. Both inspected archives
match all160 packaged source files; backend/site/local fixtures excluded. Existing signing reused.
iOS build: bfddd3fe-cfce-410d-aa68-56303f505ed4.
Android build: acf6475a-99bf-4ac3-9186-d90eee3d9334.
Builds and store submissions are verified below; installed-candidate acceptance passed October 9.
Existing TestFlight/closed Alpha destinations only; no public release or
audience expansion. Rob identified his personal Chrome profile; signed-in Play Console Alpha and
App Store Connect are now accessible. No backend changes.
iOS51 finished12:31:04UTC; downloaded exact IPA, ZIP integrity, production bundle identity,
version1.0.1/build51 and codesign deep/strict checks pass. SHA256:
60ec6594b697d7e808743cf7be2f6cd84c3f33f29f222ad822be8e980b479aa4.
First submission scheduling refused the optional changelog parameter (Enterprise-only); no
submission was scheduled. Retried the established submit procedure without that optional field;
release notes were entered in App Store Connect. No plan/credential changes.
Retry submission32075adb-7258-49ec-8c46-136ba533cc09 succeeded: Apple accepted iOS51;
TestFlight subsequently processed the build; installed-device acceptance passed October 9. Verified
IPA entitlements: production push, debugging disabled, beta-reports-active present.
App Store Connect now shows iOS51 processed, assigned to existing Team(Expo) internal group;
What to Test notes saved through the UI. Early Testers external group was not added. Android32
finished12:45:40UTC; exact downloaded AAB ZIP integrity passes,
manifest/config and JAR signature entries present (not a local cryptographic JAR verification).
SHA256:f35c70e76d0173efabb3630f00a5001b075aa3558c5d3c6586f5284d864951bc.
Manual Alpha upload passed store validation with zero blocking errors and one optional
deobfuscation-file warning. Supported-device counts unchanged; only32 included,31 excluded.
Publishing overview showed exactly one intended change: Closed testing - Alpha32(1.0.1).
Submitted and verified Changes in review, with Google quick checks still running. Existing
managed publishing off retained;100% applies only to the existing closed Alpha audience.
Android availability is not yet confirmed. No public production-track release or tester changes.
Evidence: /tmp/freightiq-ios51-testflight-20261007.jpg and
/tmp/freightiq-android32-review-20261007.jpg. Release notes/evidence updated; no further commit/push.
October9 follow-up: Rob accepted both installed candidates after iPhone and Pixel smoke testing;
substantial ordinary iPhone use also remained reliable. No further Operations candidate work remains.

### October 7 — Operations layout accepted on iPhone and Pixel

Resumed iPhone layout acceptance after Rob confirmed the prior Pixel checks were finished.
iPhone normal-size scrolling, filters/tabs, View Map/Report navigation, refresh, alerts start/stop,
offline readable retry and online recovery all passed by user report. The initial large-text check
failed (split title and clipped filter/tab labels); the approved correction passed the targeted
physical checks below. Prior normal-size passes remain valid.

Rob approved a focused correction. Operations now stacks area/link, feed options and retry at
fontScale >=1.5, uses a smaller base heading while retaining system scaling, wraps filter labels,
adds vertical breathing room and scrolls options within bounded filter modals. Only the controls
subtree is keyed by fontScale to remeasure text after a setting change; the feed and alert-session
component remain mounted. No scaling cap, backend, data or alert logic changes.
18 focused layout/refresh/driving-evaluation tests, TypeScript, focused ESLint and whitespace
checks pass. Rob confirmed iPhone large-text scrolling, readable/reachable alerts and feed,
both scrollable filter menus and selections, restoration to normal size, and increasing size again
without restarting. Screenshot05.13.57 confirms the corrected upper controls. Pixel then passed
font-size increase without closing, both filter menus/selections, readable alerts and reachable
feed, and normal-size restoration without clipping/gaps. These are user-reported physical results;
exact font-scale values and large-text offline retry rendering were not separately measured.
Changed this follow-up:
operations.tsx, operations-layout.test.ts and the existing CurrentBuild/Operations specification.
Rob approved scoped commit/push October7; validation and diff review passed. No build, release or
production change. Metro8081 is serving canonical local-test mode. Hold candidate builds for the
separate App Lock discussion. Unrelated backend/simulator work is excluded from layout publication.

### October 6 — simulator startup repair verified

Rob approved repairing the existing simulator environment only. Restarted canonical Metro8081
with its existing development/local-test settings (local Supabase192.168.1.160:54321, recording
mode false). Its previously failing iOS bundle request now returns HTTP200. Old Dev binary still
reproduced `MessageQueue` after that restart; its Hermes identifies itself as built for RN0.81.5,
while current locked native dependencies use RN0.86.3.

Built current tracked source and locked dependencies in an independent temporary copy, generated
the development identity, and installed only com.robbyeickhof.mfi.dev on iPhone17Pro/iOS26.5
simulator94ED7E7C-E706-43C5-A090-8357C5F84239. Final Debug simulator build uses local ad-hoc
signing (CODE_SIGN_IDENTITY=-); the initial unsigned build's notification-keychain warning did
not recur on the signed build's cold launch. No dependency upgrades or canonical native-project
regeneration. Existing package/config files remain unchanged.

UI verified: fictional local phone-test account sign-in, map, Canyon Peak search, complete4/4
Core Intel, saved DZ, both fictional reports; cold relaunch retains login and repeats search and
preview successfully without MessageQueue or the notification warning. This is simulator startup
acceptance, not physical-phone layout acceptance or push-notification verification.

Build/source and old simulator app/data backup: /tmp/freightiq-simulator-repair-qusfYR.
Metro remains running from /Users/robbyeickhoff/mfi. No production/phone app/DB data changes,
commit, push, distribution or video recording. Recording-mode loopback setup remains a separate
demo-session step; current verification reused the existing LAN local-test server.

### October 6 — Operations small-screen layout candidate

Local phone setup repair: fictional login succeeded but Operations returned403/42501 for missing
private-schema permission. All81 local private functions had default ACLs and supabase_admin
ownership. Their signatures/definition hashes exactly matched a read-only main-project reference.
Restored local private function client grants to that reference and migration-defined schema USAGE
for authenticated/service_role. Verified all81 code/grant matches, anon schema denial and
authenticated Operations HTTP200. No production mutation, threshold change or data reset.
Initial postgres-role attempt produced permission warnings; completed with existing local-owner
credentials without printing them. SQL: scripts/fixtures/local-private-permission-repair-20261006.sql.
This repairs the demonstrated failure, not a full local/hosted parity audit. Pixel retry succeeded
and displayed the existing expired-update notice instead of the connection error.

Post-cutoff user checks passed: stop details/Intel loaded normally and Operations refreshed without
error. Rob then approved the separate small-screen Operations fix. Build Mode: local layout
implemented, pending physical acceptance. Contract:
docs/build-specs/FreightIQOperationsBoardV1BuildSpec.md, October6 follow-up.

Upper controls now scroll with the existing list; excess spacing reduced; Operations-only compact
Driving Alerts keeps status and Start/Stop, stacking at larger text/narrow widths. No data-loading,
bot-defense, backend, alert-session or posting logic changed.35 focused tests, TypeScript, focused
ESLint and diff whitespace checks pass. These do not prove native visual fit.

Changed: app/(tabs)/(map)/operations.tsx, components/operations-driving-alert-control.tsx,
tests/operations-layout.test.ts, Operations Board spec and this document. All uncommitted.
Next: Pixel then iPhone Dev acceptance of scrolling, filters/tabs, refresh, error/empty/loading
states and alert controls at normal/larger text. No dev server started or new build/deploy performed.
Preserve unrelated dirty files. Commit/push/build/distribution remain separate gates.

### October 6 — approved production legacy-read closure complete

Rob chose immediate cutoff, accepted that older Android clients must update, and confirmed the
Android update email sent. He reports all current Apple users on50. Applied only the reviewed
22-function/five-table legacy EXECUTE/SELECT closure to main finjqunyuyfxiesumuxk, hosted migration 20261006120850. Local source20261006120822. No Routing Lab change.

Live-specific ACL/rollback captured first. Exactly44 grants removed;188 others preserved,
function definitions and guard/security settings/policies unchanged.78 actual HTTP probes passed:
56 legacy denials, all15 guarded stop operation types, Operations, anonymous denial, bulk429
with no data and previously read detail still usable. Service reads remain available.
Transaction-only create/edit/DZ/report/owner editor/Operations create-edit-resolve/Move Stop and
moderator list-pause-restore-audit checks passed; all writes rolled back. Disposable HTTP login,
session, short counters and synthetic SQL fixtures removed/absent. Live delivery health healthy,
no new advisor findings; homepage200. Existing advisor warnings are recorded, not silently fixed.

Receipt/ACLs/rollback/probe SQL: scripts/fixtures/hosted-cutover-20261006-\*.
Verifier: scripts/verify-hosted-guarded-cutover.mjs. No new inbox test or post-cutoff phone claim.
Next: brief installed-app search/detail and Operations refresh on Rob's current build; then
separately address deferred small-screen Operations layout and review backend source publication.
No new native build, website deployment, commit or push. Existing unrelated dirty work preserved.
Protections now close tested legacy bypasses and limit account bulk reads; not a scrape-proof claim.

### October 6 — installed phone acceptance and historical preflight (superseded above)

Rob confirmed iPhone1.0.1(50) installed and passed search/preview/details, DZ pan/zoom, route,
Operations/My Updates, alerts start/stop, offline fallback and online recovery. Actual Move Stop
preserved private note, driver note and Intel at the new address. Pixel updated through Play Store;
Rob accepted the version checkpoint without explicitly reading back31, then passed equivalent
checks, two newly added route stops and actual Move Stop. These are user-reported physical results,
not automated installed-binary inspection. Rob confirms both fictional stops deleted. Small-screen
Operations layout remains deferred, not part of access closure.

Rob authorized final bot-defense change. Release Mode: final-closure preflight, no mutation yet.
Live read-only main-project check confirms library/Operations guards enabled, guarded reader
callable by authenticated role, and legacy direct stop SELECT still open. Reviewed exact local
22-function/five-table closure and ordered release handoff in bot spec. That handoff requires a
support/cutover decision for older installed clients, whose reads fail after closure. Tester update
notification/completion and accepted cutoff timing have not been confirmed; resolve this material
user-impact gate before production revocation. No force-update mechanism found in scoped source
text search; not an exhaustive version-usage audit. Live-specific ACL capture/rollback and complete
post-closure verification remain required. No production control/settings/threshold change, commit,
push, or Routing Lab action this turn.

### October 5 — approved candidate uploads

Rob approved uploading iOS50 to TestFlight and Android31 to the existing closed-testing track.
EAS iOS submission5625ff17-d279-445e-8dbf-5717f86ecbb7 succeeded: binary accepted by App Store
Connect; Apple processing and TestFlight availability not yet verified. Existing EAS-held API key
reused, no credential setup or public App Review submission. App Store Connect browser session
expired; Rob asked to sign in for availability verification.
Android31 exact AAB uploaded through Chrome to existing Alpha release24. Build30 excluded,
same8-person tester list unchanged,100% limited to this closed track. Validation:0blocking errors,
one missing-deobfuscation-file warning; supported-device counts unchanged. Release notes saved.
Google submission confirmed by Publishing overview: Changes in review, only Alpha31(1.0.1),
quick checks running. Existing managed publishing off preserved; approved release can reach the
existing closed-test audience after review. Not yet available/installed. Proof screenshot:
/tmp/freightiq-android31-review-20261005.jpg. No public release or backend/legacy-read changes.
Next user action: sign in to the existing App Store Connect Chrome tab; verify TestFlight50
processing/availability and existing test group before phone installation. No new tester invitations.

### October 5 — approved native candidates built; upload gate next

Mobile commit51db93ca5cde8082979d746bc1eeb6dac063d3d4 is published on clean-main.
Rob separately approved native candidate builds. Both production-profile builds are FINISHED:
iOS1.0.1(50), EAS81c5cbe6-40bf-4f70-85fc-5eaff606b2ca; Android1.0.1(31),
EAS45a0deb2-73b7-4297-bace-9b86d6e40696. Submitted October5 at15:37UTC.
Built from isolated clean exact-commit clone /tmp/freightiq-release-51db93c-aDpbkX;
canonical excluded dirty work preserved. Fresh npm ci applies all three patches;127 independent
mobile tests and TypeScript pass. All43 reviewed runtime/test hashes match. Both fresh archives
match132 files under app/components/context(s)/hooks/utils/plugins/patches; backend/site/docs/tests/
fixtures/node_modules excluded. Only existing public map variables copied. EAS production environment
reports no plain-text/sensitive variables. Existing remote signing credentials reused with
freeze-credentials; remote build numbers incremented. No auto-submit, store upload, distribution,
backend changes or final legacy-read closure. iOS completed15:44:02UTC; Android16:00:12UTC.
Both exact artifacts downloaded to /tmp/freightiq-release-51db93c-ios50.ipa and
/tmp/freightiq-release-51db93c-android31.aab. iOS identity/version/production push entitlement and
deep/strict code signature verification pass. Android archive integrity passes and signature files
exist; local cryptographic JAR verification not performed because no Java runtime is installed.
Artifact hashes and EAS IDs recorded in ReleaseHistory. Upload through existing TestFlight/Play
Alpha routes is the next separate approval; installed acceptance on both devices remains pending.
Full archive comparison additionally confirms all160
packaged tracked files match the clean source on each platform (excluding EAS Git metadata and the
approved public-map .env).

### October 5 — mobile source publication approved

Rob approved committing and pushing the exact47-path mobile package defined in
scripts/fixtures/mobile-release-review-20261005.json. Refreshed origin confirms clean-main and
origin/clean-main start at1ee63bc with no divergence; index empty. Runtime/test hashes must still
match the review before staging. This approval is source publication only: no native builds,
distribution, database/settings changes or final legacy-read closure. Excluded dirty files remain
preserved and uncommitted. Commit/push success is reported only after Git confirms it.
Next gate after verified source publication: separately approved iPhone/Pixel candidate builds,
then focused installed acceptance before distribution.

### October 5 — mobile source review complete; publish/build gates remain

Release Mode, review/verification step. Reviewed the 26 changed mobile runtime/patch/packaging
files and 17 changed mobile-only test files listed with SHA256 in
scripts/fixtures/mobile-release-review-20261005.json against HEAD
1ee63bcacd68695d8ec8ed4ff9a4678d47533b94 on clean-main. No new release-blocking defect identified
in this scoped review; not a new full-repository security audit or production-protection claim.
Includes guarded reads/writes, complete collection handling, saved-copy/error behavior, Operations
privacy invalidation, existing Driving Alerts preservation, DZ touch fix, Create Stop name/modal
fixes, Move Stop/cache/route integration, and the two narrow dependency patches.

Fresh current-workspace tests177/177; independent mobile-only suite127/127; TypeScript passes;
lint0errors/2existing unused tractorType warnings. Both dependency patches reverse-check cleanly
against installed files (not a fresh-install replay). All133 mobile source/plugin/patch files still
match each previously inspected iOS/Android archive exactly. Direct shared stop/report/vote table
calls and legacy Operations/search/collection RPC patterns absent from app/components/context/utils.
This source search is not proof that production legacy access is closed; it remains open by design.

Proposed mobile publish scope: manifest's26 runtime entries +17 mobile-test entries +3 named
documentation files +the manifest itself. Backend/Routing Lab/website, MasterTODO/ReleaseHistory,
offline-outbox specification and other scripts remain untouched/unstaged. Three backend tests and
two cross-client tests stay outside this mobile commit because they require separately versioned
backend/website source; all were included in177-test workspace verification and none were weakened.

Next explicit approval: commit/push only this reviewed mobile package, after fresh hash/staged-diff
verification. Native builds/distribution and final legacy-read closure remain separate gates.
Installed production-candidate acceptance must cover launch/deep links, ordinary heavy-use
responsiveness, search/collections/preview, route order/navigation, Operations/Driving Alerts,
offline/refusal recovery, DZ gestures and Move Stop preserving Intel/route across restart.
No production/network-service changes, app code edits, staging, commit/push or builds this turn.
Changed only this document, bot spec and the new manifest; all remain uncommitted.

### October 5 — approved Move Stop backend installed

Installed only the reviewed relocation migration on finjqunyuyfxiesumuxk after Rob's explicit
approval. Hosted version20261005140608; source SHA2568c4e6b0117a934f74a6f855093a5faeceb142dcdd1b99911561e09d7e69b85c5.
Four function definition hashes match the locally tested candidate; private definer/public invoker,
empty search paths, authenticated-only execute confirmed. Two expected trigger WHEN clauses installed.
Table/RLS/stop-column ACLs, unrelated triggers, all old functions/ACLs, bot guard and security
configuration hashes unchanged. Anonymous denial and authenticated missing/non-owned-stop denials
pass in rollback-only SQL; existing legacy route read returns1row. No actual stop move or data backfill.
Security delivery health alltrue. Homepage/privacy200; private security route redirects signed-out
users. Advisors unchanged ignoring observation timestamps (12INFO/1anon/35authenticated/password
warning); no clean-security claim. No hosted HTTP move success or installed-phone acceptance claimed.
Receipt: scripts/fixtures/stop-relocation-production-receipt.json. Pre-client rollback retained;
not executed. No Routing Lab, policy/old-access closure, phone build, staging, commit or push.
Updated receipt, CurrentBuild, Move Stop spec and ReleaseHistory; uncommitted. Next: scoped mobile
source commit/release build approval and installed iPhone/Pixel acceptance before distribution.

### October 5 — Move Stop backend preflight and rollback ready for approval

Reviewed the exact existing relocation migration (SHA2568c4e6b0117a934f74a6f855093a5faeceb142dcdd1b99911561e09d7e69b85c5).
Read-only live checks confirm four new functions absent and the two original DZ-credit triggers
enabled. Captured exact live trigger definitions and dependency hashes. No production changes.
Fresh34 relocation assertions pass. Local-only install/test/pre-client-rollback rehearsal passes;
original local functions/ACLs/triggers/stop data/users/guard settings restored. Corrected a test-runner
cast error before successful rerun; no migration/source behavior change.

Prepared scripts/fixtures/stop-relocation-pre-client-rollback.sql and
scripts/rehearse-stop-relocation-release.mjs. Exact proposed production procedure, lock timeouts,
preservation checks, failure response and post-client recovery boundaries are in the Move Stop spec.
Next approval: install only this Move Stop backend migration on finjqunyuyfxiesumuxk. No backfill,
real stop move, read-access closure, policy change, Routing Lab work, commit/push or native build.
Hosted HTTP/installed production-candidate acceptance remain pending. Changed the two new scripts,
Move Stop spec and CurrentBuild; uncommitted and unstaged. Existing app access stays intact.

### October 5 — mobile packaging preflight; relocation backend dependency remains

Release Mode, preparation only. Fresh verification:177 app tests pass; TypeScript passes;
full Expo lint passes with the two existing unused tractorType warnings; diff check passes.
Using installed EAS CLI18.1.0 archive-only inspection (official Expo procedure), inspected
/tmp/freightiq-mobile-audit-9UkegE/ios. No native build or upload started.

Initial archive included backend/test fixtures and documentation. Tightened .easignore to exclude
/supabase, /scripts/fixtures, /tests, /docs, /output and /tmp from mobile upload. No source deletion.
Existing website/Routing Lab exclusions retained. New ios-reviewed and android-reviewed archives
each preserve all133 files under app/components/context/utils/hooks/constants/plugins/patches by
SHA256 comparison. Eight excluded roots absent in both. Existing .env has only the two public map
variable names; no values printed. Production profile and runtime local-mode rejection unchanged.
Archive inspection is not a native build or full release-code review.

Read-only live pg_proc lookup confirms public.can_move_freightiq_stop_v1 and
public.move_freightiq_stop_v1 are absent on finjqunyuyfxiesumuxk. The approved Move Stop UI calls
both. The production receipt deliberately excluded 20261004190247_move_stop_location.sql.
Therefore do not distribute this combined mobile candidate yet: separately review/rehearse and
approve the narrow relocation backend deployment before installed-candidate acceptance. Do not
remove the approved feature, push all migrations, or change legacy-access closure to work around it.
Next: relocation release preflight/rollback, scoped commit approval, native build approval and
installed iPhone/Pixel checks. Current production unchanged this turn. Changed .easignore,
CurrentBuild and bot spec; uncommitted and unstaged, unrelated edits preserved.

### October 5 — approved compatible website published and verified

Rob approved accepting the measured 118.307ms added hosted database cost and moving remaining
phone-network responsiveness acceptance into the required installed production-candidate phone
checks before distribution/final old-access closure. This is an explicit verification-order change,
not a claim that populated hosted HTTP/soak acceptance passed.

Published isolated package /tmp/freightiq-compatible-site-EYjUpT; production READY deployment
dpl_97XTsE6yPUKkgqyEuangYkp3rkPU, https://freightiq-site-nteszk8cs-freight-iq.vercel.app.
freightiqapp.com alias verified after promotion. Next 16.3.8, hosted build phase 28.390 seconds.
Hosted source comparison: exactly the six reviewed compatible-client source changes listed below,
plus regenerated tsconfig.tsbuildinfo. Existing public content, privacy, operator and dependency
patches retained. Base 32878d1 plus isolated changes; no exact release commit or git publish.

Signed-in browser checks pass: driver dashboard/contribution names, admin queue, reviewed history,
referrals (empty state), moderation and security review. No reward/moderation actions performed.
Security page shows detection/email enabled, fresh worker and no queued alert. Public homepage and
privacy HTTP200; signed-out driver/admin/security routes redirect to sign-in. Protection bypasses=0.
Initial deployment-specific one-hour error query returned no entries; short observation only.
Vercel team drains=0 (authenticated REST verification; connector lookup returned404).
Refreshed UptimeRobot shows Up for32m45s, last check1m4s, every-minute schedule.
Watchdog recovery inbox confirmation remains pending; existing monitor covers security mail health,
not general website runtime errors.

Website rollback target: dpl_5wLLBfBjf78ncQbKd4a2SvsAUsdx. Compatible website now depends on
guarded APIs: do NOT apply the pre-client guard-disable rollback blindly. Roll back the website
alias first if needed and assess backend policy separately. Existing phone clients' legacy grants
remain open; final bypass closure and compatible native builds/distribution remain separate gates.
No database/Routing Lab/relocation/native changes this turn. Updated CurrentBuild, bot spec and
ReleaseHistory only; all canonical edits remain uncommitted. Next: reviewed mobile release package
and applicable commit/build approvals, installed iPhone/Pixel acceptance, then final closure approval.

### October 5 — populated hosted database check complete; compatible site prepared

Rob approved continued verification. Added and locally validated
scripts/fixtures/bot-hosted-operations-capacity-20261005.sql, then executed on
finjqunyuyfxiesumuxk in one bounded transaction ending ROLLBACK. Reviewed relevant live triggers
first; no external side effects identified. Fixture namespace fq-capacity-20261005-b89775.
1,000 conditions, 20 authors plus reader, 1,000 linked stops and 5,000 confirmations; roughly
1.04MB full JSON. Seven complete refreshes per path (warmup plus six measured), alternating order,
authenticated SQL role, actual approved policy unchanged, no ANALYZE/planner/grant changes.

Every guarded refresh returned ten complete pages and exactly matched all legacy content.
Hosted database p95: guarded 160.7385ms, legacy 42.4315ms, added 118.307ms. Local preflight:
48.015ms versus 10.896ms. This is a small database-execution sample, NOT 1,000-condition HTTP,
concurrency/soak or phone-network acceptance. No new numerical performance pass threshold declared.
Before/after configuration/function/case/outbox fingerprints match; independent fixture users,
profiles, area, stops, conditions, confirmations, buckets and security minute counts all zero.
Nothing appeared in the live feed. No live policy change or email sent by this check.

Prepared isolated compatible website package at /tmp/freightiq-compatible-site-EYjUpT from the
preserved privacy-release source. Exactly six intended source differences: data.ts, driver-data.ts,
stop-data.ts, read-protocol.ts, founding-drivers/error.tsx and admin/referrals/page.tsx. Public content,
operator page, policy and dependency patches retained. Reviewed batching/auth/error behavior;
focused lint, TypeScript, production build (23 static pages), 21 protocol/wording tests and diff checks
pass. Not uploaded, published or signed-in hosted acceptance tested. Canonical website source unchanged.

Recommended verification-order adjustment, NOT yet approved: accept the measured 118ms added
database cost without another optimization cycle; check remaining real network behavior in the
already-required production-candidate phone smoke before distribution/final closure. No claim that
this replaces a populated hosted HTTP benchmark. Alternative requires separately scoped isolated
hosted test data/environment, not fake posts visible to drivers. Request this adjustment and isolated
compatible website publication approval together; native commit/build and final access closure remain
separate gates. Watchdog recovery inbox confirmation still pending (Up previously verified).
Changed canonical files this turn: SQL fixture, CurrentBuild and bot spec; uncommitted, no git publish.

### October 5 — compatibility-stage guards/detection enabled; HTTP smoke passed

Rob's Proceed after the privacy release approved the next activation step. Release Mode:
applied only the named columns in the three private guard/response configuration rows on
finjqunyuyfxiesumuxk; exact readback at 2026-10-05 11:47:35.943167 UTC. Values match
scripts/fixtures/bot-live-policy-candidate.json. Both new read guards and detection are now ON.
Older clients' table/function access is preserved: this is NOT final scraping protection.

Saved activation and pre-compatible-release rollback SQL under scripts/fixtures; locally exercised
both in an outer rollback with original phone configuration fingerprint restored. Before/after
hosted function/ACL, table/RLS, column ACL, salt, recipient, scheduler and existing-case fingerprints
match. Mail settings and worker left intact. Health now enabled/healthy with all component checks true.
UptimeRobot monitor 804172810 visibly Up; prior incident resolved after 9h5m29s. Recovery email inbox
confirmation requested, not yet received in this checkpoint.

New scripts/verify-hosted-bot-policy.mjs used disposable confirmed @example.invalid logins and
read existing data only; no stop/report/profile/Operations mutations. First run failed a test-only
null-versus-undefined assertion; its login was deleted. Corrected script passed actual hosted HTTP:
anonymous denial; three complete 50-detail batches; next 50 new details HTTP429 with null data;
repeat 50 details still accessible; legacy route reads still successful. Twelve sequential samples
per path: guarded 50-stop route p95 518.422ms; legacy p95 3693.591ms; Operations p95 322.471ms.
This small noisy sample is NOT evidence of speed improvement or full performance acceptance.
Operations returned zero current conditions, so representative populated-feed performance remains held.

Both disposable users, sessions, identities, library/Operations buckets, seen tokens, minute records
and cases independently verified absent. Ordinary pseudonymous shadow observations retain their
existing expiration schedule; no broad telemetry wipe. Security advisor matches previously recorded
12 informational/1 anonymous-definer/35 authenticated-definer/1 password-policy findings; not clean.
No schema/ACL changes or new advisor remediation attempted. Scripts syntax and diff checks pass.

Changed: three new activation/rollback/HTTP-check scripts, policy JSON status, CurrentBuild, bot spec
and ReleaseHistory. Uncommitted; no git publish, native builds, website release or Routing Lab change.
Next engineering gate: representative hosted workload/performance acceptance plus recovery email
confirmation; then separately approved compatible client release, followed by explicit old-access
closure. No new phone test requested at this checkpoint.

### October 5 — approved privacy-only publication complete

Rob approved the security/privacy wording and optional Driving Alerts background-location correction.
Published the policy with effective/updated date October 5, 2026. This changes disclosures, not
location behavior, permissions, retention, guard settings or app access.

Production READY: dpl_5wLLBfBjf78ncQbKd4a2SvsAUsdx,
https://freightiq-site-k4nj1enpu-freight-iq.vercel.app; freightiqapp.com alias verified.
Isolated source /tmp/freightiq-privacy-site-nBVu8d was copied from the preserved live source.
All 92 previous source files matched live hashes before preparation. Hosted source comparison
shows only app/privacy/page.tsx plus regenerated tsconfig.tsbuildinfo changed. The unrelated local
privacy social-image change was excluded from deployment and preserved in the nested worktree.
Rollback: dpl_DoFmagqMi5RWsDSK4sN5sjnTEgPS. No exact release commit; base remains 32878d1
plus the previously recorded operator/dependency changes and this privacy amendment.

Focused ESLint, TypeScript and isolated local/hosted production builds pass (Next 16.3.8,
23 static pages; hosted deployment build phase 23.856 seconds). Seven approved wording checks
pass against local rendered output and public /privacy (200); homepage 200; signed-out security
route 307 to sign-in. Staged URL was protected (302); no protection bypass created, current bypass
count zero. Deployment-specific initial one-hour error-log query returned no entries; this is a
short observation, not a long-running reliability claim. Drains not rechecked; watchdog recovery
remains outstanding. Hosted install emitted existing unrs-resolver install-script review warning.

Changed canonical files: nested app/privacy/page.tsx, CurrentBuild, bot spec and ReleaseHistory.
All repository edits remain uncommitted; no commit/push, native build, database or Routing Lab change.
Guards/detection remain OFF and unrestricted legacy reads remain OPEN; privacy publication does
not establish scraping protection. Next gate: explicitly approve exact live guard/detection settings
and bounded hosted HTTP/performance verification, before compatible clients and final access closure.
No physical-phone retest is needed for this text-only release.

### October 5 — privacy candidate and focused release checks

Prepared local-only freightiq-site/app/privacy/page.tsx security additions: coded identifiers,
coarse map-area/search-length observation metrics, distinct short-counter versus 30-day observation/
case retention, cleanup delay, account-deletion observation retention, separate email/provider/backup
lifecycles, Resend security emails and UptimeRobot monitoring. No effective-date change or publication.
The earlier spec draft underdescribed observation metrics; current code candidate corrects that.

Reviewed the six compatible website files and installed Next error-boundary contract (16.3.8 supplies
retry as used by the candidate). Reviewed mobile auth/router patches, read configuration and
Operations block/cache/alert changes. This is a focused review, not a claim that every line of the
large dirty mobile diff has received a new complete audit. Routing Lab migration and offline-outbox
planning remain excluded; no staging occurred.

Fresh verification: all 177 app tests pass; 861 bot SQL assertions pass with original definitions/
grants/local phone settings restored; 34 relocation assertions pass with fixtures rolled back;
mobile and website TypeScript pass; focused website ESLint and local production website build pass
(23 static pages). Root and nested diff checks pass. Node module-type warnings remain unchanged.

Provider documentation checked; do not promise inbox/provider copies follow database deletion.
Existing policy's foreground-only summary needs an accurate Driving Alerts disclosure before
publication. Proposed wording is in the bot spec; no location behavior/permission change authorized.
Next user gate: approve the narrow policy wording including this correction and its isolated
publication. Compatible website publication remains after guard configuration; no whole-checkout
deploy. No backend activation, hosted mutation, native build/distribution, commit or push this turn.
Changed this turn: nested privacy page and CurrentBuild/bot spec; all remain uncommitted.

### October 5 — live-policy/release package prepared, not activated

Added credential-free scripts/fixtures/bot-live-policy-candidate.json with the exact previously
tested request/metadata/detail/Operations allowances and warning settings. Updated the bot spec
with configuration-column scope, pre/post-release rollback differences, six remaining compatible
website files, separate relocation migration gate, and update/cutoff ordering. No live changes.
27 local protocol/health tests pass, including mobile/website parity and no old-read fallback.

Privacy review found the general policy lacks specific security-accounting/provider wording;
draft is in the spec only, not published. Provider/inbox retention and existing background-location
wording need reconciliation before approved publication. Current source has no identified forced
update flow; final closure must not assume old installations update automatically. Recommend an
announced update cutoff after compatible versions are available, subject to Rob's approval.

Next: complete privacy/provider review and exact release diff/package review before requesting
the specific live-settings/publication/build gates. No new phone test requested now. No protection
activation, website publication, native build/distribution, database change, commit or push this turn.
Candidate JSON and both documentation files remain uncommitted.

### October 5 — approved hosted rollback-only rehearsal PASSED

Rob explicitly approved this bounded hosted test. Completed on finjqunyuyfxiesumuxk at
2026-10-05 11:27:02 UTC (05:27:02 MDT). Reviewed live auth/stop trigger bodies first; seven relevant
guard/security function hashes match local. Reran local candidate successfully before execution.
Executed the complete reviewed SQL in one session, with known fresh random fixture IDs substituted
for inline random generation and a post-rollback completion SELECT for observable execution evidence.
All assertions passed: three complete 50-detail reads, null-data refusal for the next new detail,
repeat detail readable, sustained-warning case and one eligible-recipient outbox entry.

Independent post-test query confirms synthetic user/stops/buckets/seen/minutes/cases/outbox all zero.
Before/after configuration, function definition/ACL, table/column permission fingerprints match;
existing operator case stays version 2/unpaused and recipient count stays one. Mail worker fresh,
backlog clear, recording/retention/recipient checks true. Guards and detection remain OFF.
No test email dispatched, committed test data, app-access closure, builds, deployments or git publish.

This passes hosted database behavior only—not authenticated HTTP, network performance, global
activation, watchdog recovery, compatible release or final bypass closure. Next prepare the exact
production guard/detection configuration and rollback scope alongside privacy/client compatibility
gates; do not repeat phone testing or activate settings under this test approval. Documentation
updated; existing candidate and all local edits remain uncommitted.

### October 5 — rollback-only hosted rehearsal candidate prepared locally

Build Mode / verification preparation. Source inspection confirms shared singleton guard settings;
there is no test-account-only enablement. Do not claim an HTTP rehearsal is isolated while changing
global settings. Rob's Proceed authorized engineering preparation; no hosted test writes this turn.

Prepared scripts/fixtures/bot-hosted-rollback-rehearsal.sql and its strictly local runner,
scripts/check-hosted-rollback-rehearsal.mjs. Local execution passed: one fictional account/151 stops,
three complete 50-detail route reads, data-free 429 for the next new detail, repeat detail allowed,
and a synthetic sustained-warning case. Queue row count matches eligible configured recipients;
this is not a new email-delivery test. Accelerated minute history is explicitly synthetic.
Rollback verified with before/after configuration/function fingerprints and relevant row counts.
Docker Desktop was started for local verification; no Metro server or phone build was started.

Next approval is specifically the same rollback-only transaction on finjqunyuyfxiesumuxk after
live trigger/definition review and baseline capture. No commit, public fixtures, permission closure,
global activation visible to other sessions, external email, Routing Lab change or actual-user mutation.
Short row locks/load are still possible; use one-second lock timeout and bounded execution.
This does not replace authenticated hosted HTTP/performance acceptance, watchdog recovery, compatible
release or final closure. Those remain outstanding. Two scripts and current/spec documentation are
uncommitted; no hosted execution is claimed.

### October 5 morning — human operator acceptance passed; activation remains gated

Rob's screenshots confirm Decision saved and the synthetic case pause until 05:02:46 MDT.
He then confirmed Decision saved / No active moderator pause after Restore shared reading.
Read-only production verification confirms case 3814e9ce-6a54-451c-95c4-f6da7302c66a:
pause at 04:47:46 MDT (suspicious_collection, version 1), restore at 04:51:07 MDT
(review_complete, version 2), paused_until NULL. This proves the operator actions and audit,
not enforcement against a real driver. The exact synthetic case and its audit/outbox are retained.

At 05:11:28 MDT, both guards remain disabled with capacities NULL; detection remains disabled.
Mail is enabled, the dedicated one-minute worker job is active, and health reports worker_fresh,
recipient_ready, backlog_clear, recording_ok and retention_ok true. Overall healthy/enabled remain
false because detection is off. Watchdog recovery is NOT passed; do not bypass that requirement
or enable detection solely to turn the monitor green. Synthetic email remains accepted, one attempt;
actual inbox receipt was separately confirmed by Rob.

Read-only local package verification passes all 18 reviewed hashes (17 installed bot files,
one uninstalled relocation file). Existing migration receipt remains mandatory before any push.
This turn made no live changes and no client builds, commits or pushes. Documentation is uncommitted.

Next gate: a narrowly scoped hosted synthetic-account rehearsal, with bounded fixtures, exact
cleanup and rollback evidence, before selecting/enabling live guard configuration. Existing local
rehearsal scripts deliberately reject hosted targets; do not remove their safeguards or redirect them.
Then finish privacy/release review, compatible client publication and separately approved old-read
closure. Only the private operator website changes are published; other compatible website changes
are not implied by that deployment. No further broad phone test is requested at this checkpoint.

### October 5 morning — private security review page published and link verified

Rob approved the narrowly scoped website dependency security maintenance and publication.
Production deployment dpl_DoFmagqMi5RWsDSK4sN5sjnTEgPS is READY at
https://freightiq-site-bvzp49xwb-freight-iq.vercel.app; promoted to freightiqapp.com and verified
by CLI domain inspection and authenticated browser navigation. Hosted build took 44s.
Base is the exact previous live commit 32878d1d8f1437025459e9092b4c013b58d5d7a9, not local HEAD.
Only moderation/page.tsx, moderation/security/page.tsx, moderation/security/actions.ts,
package.json and package-lock.json differ from the live source. Other dirty website changes and
local-only content differences remain excluded. No commit or push.

Next/eslint-config-next 16.3.0 -> 16.3.8; Sharp 0.35.5/libvips 1.3.4, nanoid 3.3.20,
and compatible brace-expansion/js-yaml lockfile patches. Canonical nested package files updated.
Production dependency audit: zero known findings. Full audit: five high development-only entries
from braces -> micromatch -> fast-glob -> Next ESLint plugin/config remain; do not claim a clean
full audit. Independent investigator and reviewer found no concrete runtime bypass/regression.
No exploit or compromise was established; patched-version/audit checks are the security substitute,
not a live RCE test. No platform security protections were relaxed.

Verification: full ESLint and TypeScript pass; local and hosted production builds pass; ordinary
PNG resizing/encoding succeeds and malformed bytes are rejected. Staged HTTP checks: homepage 200,
logo optimizer 200, unapproved remote-image URL 400, unauthenticated security page 307 to sign-in,
invalid unauthenticated profile-image request 404. Live security-page signed-out redirect rechecked.
Signed-in existing moderator followed the exact email URL and reached the correct synthetic case
3814e9ce-6a54-451c-95c4-f6da7302c66a, displaying email accepted/one attempt, no pause, detection off,
queue enabled. No Apply pause/Restore action was submitted. New-deployment error-log query returned
no logs at that check; this is limited observation, not proof of error-free operation.

Vercel curl automatically created an automation-bypass token for staged verification. Its exact
creation timestamp was matched and that token revoked after verification (HTTP 200); follow-up
read shows zero automation bypasses. No secret was printed or retained in project source.
Rollback target retained: dpl_5naZnDvfqcrhyvfcqMK3oV99a3Uz (previous framework remains vulnerable;
rollback is emergency recovery, not a permanent security solution).

Next: Rob visually confirms Security review from his email; controlled operator-action acceptance,
watchdog recovery, guard configuration, compatible clients and final access closure remain gated.
No phone build, database mutation, driver-limit enablement, case pause or Routing Lab change.
All local source/documentation edits remain uncommitted.

### October 5 morning — security review website release held before upload

Rob approved publishing the private security review page and testing the alert link. Live route
inspection returned 404; last night's synthetic email was received, but its link opened ordinary
Content Moderation. Inbox delivery passed; operator-page acceptance has not passed.

Verified Vercel production deployment dpl_5naZnDvfqcrhyvfcqMK3oV99a3Uz, URL
freightiq-site-kyrc4s3wc-freight-iq.vercel.app, source commit
32878d1d8f1437025459e9092b4c013b58d5d7a9. Local website HEAD b1d9be9 differs in unrelated
content. Prepared an isolated export of the exact live source at
/tmp/freightiq-security-site-5ijuAh, overlaying only moderation/page.tsx and
moderation/security/{page.tsx,actions.ts}. Do not deploy the whole dirty nested website.
Focused ESLint and TypeScript pass. Vercel dry-run lists 90 source files, excluding node_modules
and .vercel. No upload, build deployment, domain promotion, commit or push occurred.

Release hold: npm audit of the unchanged production lockfile reports 10 vulnerable packages
(9 high, 1 critical); production-only audit reports next (critical), sharp and nanoid (high).
Next 16.3.0 falls in vendor advisory ranges GHSA-2xp9-vwfh-vxw4, GHSA-vcvr-r3jv-pc5j and
GHSA-p293-qw3h-jr36. This is version evidence, not proof of exploitability or compromise.
No next/og usage found; image optimization is used, without configured remote patterns.
Recommend a separately approved, narrowly scoped dependency security patch and repeat checks
before resuming publication. Do not silently upgrade dependencies or waive the warning.

Read-only hosted check: synthetic case 3814e9ce-6a54-451c-95c4-f6da7302c66a remains;
get_security_read_cases_v1 exists; stop/Operations guards and detection are false. No database,
notification, account-pause, phone build or Routing Lab changes in this session.

### October 4 evening — additive production groundwork installed, protection OFF

Rob explicitly approved the 17-file bot-only production preparation. Applied all 17 to
finjqunyuyfxiesumuxk at October 5 01:47:46–01:48:15 UTC (October 4 MDT), with per-migration
lock/statement timeouts of 5s/60s. This supersedes earlier "production unchanged" checkpoints below.
No relocation migration, Routing Lab change, client deployment, commit or push.

- Preserved all pre-existing 83 function definition/ACL fingerprints, 28 table ACL/RLS fingerprints,
  249 column ACLs, 53 policies and 20 triggers. Read-only authenticated-role stop/report/search/
  Operations probes execute; this is not a fresh physical production-app smoke test or write test.
- Stop and Operations guards disabled; limits/refills NULL; detection/mail/warning thresholds off/
  unconfigured; recipients, cases, outbox and guard counters empty. New guards correctly return
  NOT_CONFIGURED without data. No account paused. Four retention jobs installed as reviewed.
- All 13 new private tables have RLS; all 70 new functions deny anonymous EXECUTE. All 70 match
  local effective anon/authenticated/service permissions. The one summary-definition difference
  is now resolved locally: restored the exact reviewed 16-character display label, preserving its
  ACL. Its hash now matches production (1943af64640eb4b4ffc3eea9580be96f), completing 70/70 definition
  matches. Added an actual moderator-summary length regression; 861 local SQL assertions pass,
  with definitions/grants and phone policies restored after tests. No production correction needed.
- Security advisor reports expected authenticated SECURITY DEFINER interfaces and deny-by-default
  private tables; pre-existing rls_auto_enable exposure and leaked-password warning remain.
  Do not describe the hosted advisor as clean. See the bot spec for links and counts.
- Receipt: scripts/fixtures/bot-rollout-production-receipt.json records hashes, assigned live versions,
  baseline fingerprints and exclusions. Supabase assigned different timestamps than local filenames:
  reconcile history before any future CLI push; never blindly reapply these original files.

Next: reconcile deployment history mapping and prepare the bounded hosted verification,
notification delivery/operator/health-monitor setup. Configuration, mail delivery, compatible
app/site release and final access closure remain separately gated. Production is NOT protected
by the new guards yet. Existing app access is intentionally retained.

Notification readiness rechecked: hello@freightiqapp.com is confirmed and is not a
moderator; an existing moderator is available. After Rob's next Proceed, the dedicated security
worker and health Edge Functions were deployed as version 1 with gateway JWT verification enabled.
Worker remains disabled/unconfigured: an anonymous-JWT request returns 503 disabled; health denies
the missing separate secret with 401. Both reject requests without JWT at the gateway (401).
26 focused handler/delivery tests pass. No recipient, secret or security worker cron was configured;
both guards, detection and mail remain off, outbox empty. Existing six unrelated functions untouched.
The Founding Driver email system is a sender, not proof of an independent outage monitor. Live notification setup and an
independent monitor still require their explicit external-service/configuration gates.

### October 4 watchdog connected — delivery/recovery acceptance incomplete

Rob approved UptimeRobot Solo monthly and confirmed payment; dashboard shows Solo 10,
60-second capability and next renewal November 4. Verified hello@freightiqapp.com as the
saved up/down email channel. Existing public-site monitor remains unchanged.
With explicit health-key approval, installed only SECURITY_HEALTH_SECRET in production.
Actual endpoint probes: correct JWT plus health key -> 503 {healthy:false}; missing health
key -> 401; missing JWT -> 401. Disabled delivery/absent worker/recipient explain unhealthy.
No detection, mail, quota, recipient, scheduler, access grants or function code changed.
Rob created monitor 804172810 (FreightIQ security alert delivery). Saved settings re-read:
dedicated endpoint, one-minute interval, hello inbox, only HTTP 200 accepted, redirects off,
public anon JWT bearer authentication and populated private health header. Refreshed dashboard
shows Down with HTTP 503, incident 365327837653512850 starting October 4 20:42:23 MDT;
this matches the intentionally disabled sender, not an outage of the driver app.
Manual Test Notification returned 'Test notification sent'; Rob confirmed inbox receipt.
Rob also confirmed receipt of the automatic Down email. Recovery acceptance remains unverified.
The exact temporary local key file was removed after persisted settings and the real 503
response were verified; the installed server secret and monitor header remain intact.
No sender/detection/enforcement enablement occurred. Real recovery cannot pass while the
sender is intentionally disabled; never manufacture a healthy result by weakening the check.

### October 4 security sender configured — real inbox confirmation pending

Rob approved proceeding with sender configuration and synthetic delivery. Installed dedicated
SECURITY_ALERT_SECRET and SECURITY_ALERT_DELIVERY_ENABLED=true; private Vault entries
freightiq_security_worker_secret / freightiq_security_worker_anon support dedicated cron job 7,
freightiq-security-alert-every-minute (\* \* \* \* \*). Configured existing Gmail moderator to receive
mail at the confirmed hello@freightiqapp.com account, without adding moderator privileges.
mail_enabled=true; detection_enabled=false and both read guards remain false. Existing six cron
job command hashes/schedules/active states are unchanged. No function/client deployment or access
closure. 26 focused notification tests pass.

Synthetic case 3814e9ce-6a54-451c-95c4-f6da7302c66a uses a random actor key unrelated to a user,
no pause, and counters 20/100/3. Outbox d2c74b89-624f-4d53-9120-efa8e96779da was accepted on
attempt 1; real worker POST returned HTTP 200 accepted=1/held=0/retried=0. This is a transport
test, not proof of automatic suspicious-read detection or operator-link readiness. Rob was told
the normal subject represents a synthetic test. Preserve this named fixture until inbox/operator
checks are resolved, then delete only the named case and its dependent outbox.
Health now reports worker_fresh/recipient_ready/backlog_clear/recording_ok/retention_ok=true,
but enabled/healthy=false because detection is intentionally off. Do not weaken health logic or
enable detection merely to manufacture a recovery. Dedicated job 7 ran successfully at 02:47
and 02:48 UTC October 5; last_worker_at advanced to 02:48:00.742165 UTC without manual invocation,
and no pending mail remains. Actual inbox receipt and operator-link acceptance remain pending.
Rollback of this sender phase: disable only job 7 using cron.alter_job, set mail_enabled=false,
and SECURITY_ALERT_DELIVERY_ENABLED=false; leave prior jobs/guards/access unchanged.

### October 4 approved release-fix sequence

Build mode: local implementation/review/verification and production rollout preparation.
Rob approved completing engineering without routine approval pauses. Production mutations,
credentials/external services, commits/pushes and native build/distribution remain separate gates.
The major Route Builder redesign and small-screen Operations redesign are excluded.

- Create Stop now uses a retrieved Mapbox `feature_type === "poi"` to prefill a business name.
  Address, street, city, unknown and missing types leave the name blank. Preview labels, matching,
  address/locality, coordinates, required-name validation and save/navigation paths are unchanged.
- Changed: `app/(tabs)/(map)/index.tsx`, new `utils/stop-name-prefill.ts` and its test file.
  Eleven focused name/locality checks, TypeScript, focused ESLint and diff whitespace checks pass.
  New files pass Prettier. The map screen has one pre-existing unrelated formatting difference in
  the Operations filter around line 940; preserved rather than reformatting unrelated work.
  One test is a source-wiring assertion, not a native UI test.
- October 4 physical acceptance: both phones confirmed blank name for an address, required-name
  rejection and business-name prefill for a POI. iPhone created `iPhone Move Test` at 305 Colorado
  Avenue, saved Intel/DZ, and reopened the DZ with working map gestures. No speculative DZ rewrite.
- Rob superseded the relocation rules: change address/stop pin, place DZ at the new property or
  explicitly clear it, and keep existing Intel/reports/everything attached. No report versioning,
  current-Intel exclusions or condition detachment. Creator/existing trusted-editor access remains.
  The [Move Stop specification](build-specs/FreightIQMoveStopLocationV1BuildSpec.md) records this scope.
  **Implemented locally:** address selection, stop/DZ placement or clearing, atomic move, preserved
  Intel and cache/route refresh. 34 relocation SQL assertions, 860 bot-defense SQL assertions,
  166 app tests, TypeScript, focused lint (two existing warnings), diff check and local security
  advisor pass. Migration installed only in local Docker DB; stop/report/phone-policy fingerprints
  preserved. No migration-history stamp; production deployment remains separate. iOS Metro bundle
  includes the new flow. Both phones subsequently passed move 305 -> 205 Colorado Avenue, retained
  truck/delivery Intel, new DZ placement/edit gestures, restart/reopen, cancellation, and move back
  to 305 with explicit DZ clearing. iPhone Route updated in both directions. Pixel route-specific
  display/order was not separately tested; automated route snapshot tests cover order/completion.
  Operations records remain unchanged with independent coordinates/area; no scope expansion.

All changes remain uncommitted. Only the local relocation database migration was installed.
No production changes, native builds/distribution, hosted deployment or push.

### October 4 evening local finishing and rollout preflight

Physical follow-up: Rob confirmed Pixel reload/cold reopen and iPhone reload/cold reopen reached
the map without the former pre-mount warning. Deep-link acceptance is still distinct. Offline
preview check exposed another error: iPhone screenshot stack `_handleRequest` at bundle line
168773 maps exactly to auth-js transport catch's unconditional console.error before throwing
AuthRetryableFetchError. The existing auth-js patch now omits that duplicate console entry only
for recognized fetch/network failure messages; unexpected failures remain logged, and all errors
still propagate with their original type/message/retry behavior. No auth settings, credentials,
backend access or session storage changed. New `tests/auth-offline-logging.test.ts` covers native
iOS/Android strings, other standard fetch failures, unexpected-error logging and HTTP 401 refusal.
Physical offline retest passed on both phones after reload: Show Stops -> Airplane Mode -> marker
opened the preview without a red console error. iPhone explicitly showed Core Intel unavailable
and "Could not load reports. Tap to retry." Pixel confirmed the same check. After reconnecting and
closing/reopening the preview, both phones loaded Intel/reports normally. This does not establish
durable offline Intel storage. Latest app test count is 177; TypeScript also passed.

- Corrected long read waits to rounded-up minutes and singular one-second wording, without changing
  the exact retry duration, limits or retry behavior. Mobile/website protocol copies remain equal.
- Preview distinguishes checking, unavailable and actual zero reports. Missing summary rows no
  longer become zero reports. Error label invites opening the existing guarded report screen.
- Reproduced native Expo Router initial-link state notification before mount and after unmount.
  A version-specific `patch-package` fix defers only initial-link bookkeeping until commit;
  no warning suppression, dependency upgrade or deep-link routing rewrite. Six lifecycle tests pass.
  Both-phone startup/reload acceptance passed; deep-link acceptance remains separate and untested.
- Final checks: 175 app tests, 34 relocation + 860 bot-defense SQL assertions, 64 actual local HTTP
  closure probes and 11 HTTP/concurrency/worker scenarios pass. Cleanup fingerprints confirm original
  data, permissions and phone policies restored; only generated rehearsal fixtures were removed.
  Mobile/website TypeScript, focused lint, website build, local security advisor, patch reverse-check
  and diff checks pass. iOS/Android Metro bundles return 200 and contain all new fixes/local DB URL.
- Reviewed live metadata read-only: production history ends at 20260904141244, PostgreSQL 17.6;
  bot guard/case functions are not installed. No live mutation. Private-schema HTTP probe using
  existing public website configuration returned 401, so exposed-schema parity is NOT established.
- `scripts/fixtures/bot-rollout-manifest.json` records exact hashes of 17 additive bot migrations and
  separately marks the relocation migration (which changes two existing DZ trigger conditions).
  `node scripts/check-bot-rollout-package.mjs --local` verifies files without database access.
  This is a reviewed local package, not live migration approval or a fresh full-history replay.

After Rob signed in, read-only dashboard verification confirmed seven listed daily physical backups
(September 28–October 4); newest October 4 10:47:28 UTC, with Restore controls available. PITR is not
enabled. No restore was executed or recovery duration verified; a restore can lose later writes and
does not restore Storage objects. Data API exposes public and graphql_public, not private. Automatic
new-table exposure remains enabled; max rows is 1000, extra search path public/extensions. No settings
changed. All 18 manifest hashes rechecked successfully. See the bot spec for exact evidence/boundaries.
Next: separately approve the 17-file additive bot-defense production preparation, keeping existing
client access and enforcement/detection/mail off. Relocation is a separate migration scope.
Refresh live history and backup age immediately before execution. Supported deep-link and long-wait
minute wording checks remain distinct; startup/offline recovery need not be repeated.
Real inbox delivery, independent monitor,
operator acceptance, privacy disclosure approval, compatible release and final bypass closure remain
open. No repeat of the broad phone marathon. See the bot spec's evening handoff for details.

### Active Objective — Stop-read bot defense

**October 4 local finishing package verified (latest checkpoint).** Rob authorized completing
safe local implementation and verification without routine approval pauses. Build mode, direct
implementation/review/verification; production, credentials, external services, commits/pushes and
native release remain separately gated. No broad phone re-test is requested by this package.

- Closed the under-limit warning gap using admitted, deduplicated library charges, not repeated
  returned rows. Separate metadata/detail windows warn without automatically pausing a driver.
  An independent review caught spaced-burst evasion of the hourly minute condition; corrected and
  regression-tested. No new identifiers or longer retention added.
- Read-only production calibration found 399 stops / 414 reports. Historical Founding Driver events
  for Rob's confirmed driving account cover August 11–September 9 and deduplicate same-stop/day
  actions; they are not complete request traces. Proposed detail burst reduced from the earlier
  provisional 600 to **150 records**, replenishing **15/minute**. Other candidate values and residual
  extraction bounds are in the spec. Not enabled in production or substituted for phone-test policy.
- Accelerated heavy-use accounting test passes 2,520 actual SQL-interface reads over a simulated
  hour: 100 stop details, 500 reports, repeated 50-stop routes/map/stats/collection paging and 180
  complete 1,000-condition refreshes. Zero throttles or warnings. Tight extraction is refused after
  the initial detail allowance. This is synthetic coverage, not an hour-long soak or field telemetry.
- Actual HTTP final-cutover rehearsal: **64 checks pass** with 22 legacy/intermediate read functions
  and five shared tables closed. Exact effective ACLs, shared data and phone policy restored.
- Notification inbox can differ from the existing moderator account without granting new access.
  `hello@freightiqapp.com` and Rob's Gmail are confirmed; only Gmail is an existing moderator.
  No hosted recipient was configured and no real mail sent. Added an independently callable,
  authenticated delivery-health endpoint; external monitor setup still requires approval.
- **860 database assertions, 155 app/notification tests**, mobile/website TypeScript, focused
  website lint/build and local security advisor pass. Eleven HTTP/concurrency/worker/health
  scenarios pass. Actual local Edge runtime rejects unauthorized health probes and reports the
  disabled service unhealthy. Detection-enabled rich 1,000-condition benchmark adds **21.980 ms
  server p95**, within the existing 25 ms gate; no repeat hour-long soak was run.

Local detection/mail/warning thresholds remain off/unconfigured; zero recipients or active pauses.
Original generous phone-test guard policies, sessions and user-created fixtures remain. Temporary
Edge runtime verification server was stopped. All source changes are uncommitted. Production and
Routing Lab are unchanged. The spec contains this package's file inventory, failed-test corrections,
read-only hosted observations, numerical policy, privacy boundaries and ordered rollout gates.

Next: the already-requested app fixes can proceed without another broad bot-defense phone marathon.
Do not distribute a production client until its additive backend is installed/configured. Before
claiming protection: approve and verify real inbox delivery plus an independent health monitor,
confirm operator use, complete hosted configuration/parity checks, release compatible clients, then
separately approve/read back final closure. Existing Pixel startup, countdown and preview-status
release defects remain explicitly open. This supersedes the older “next phone step” entries below.

**October 4 priority correction, approved by Rob:** end repetitive phone contribution testing.
Focus completion on (1) verified closure of scraping bypasses, (2) actionable delivered alerts,
(3) measured limits with room for heavy legitimate use. These are acceptance gates, not a claim
that protection is deployed. Local engineering continues without routine approval pauses;
hosted changes, real mail/scheduler setup, native builds/releases and commit/push remain gated.

Latest results: both phones saved/reopened Intel during a pause and saw shared reports after early
restore. Pixel DZ move/save confirmed, and a persisted DZ was verified directly (new-position
reopen was not completed). Test case restored at version 7; no active test pause remains. Broader
phone repetition is deferred. Startup warning, countdown wording and iPhone unavailable/empty
status remain open release defects; do not count them as fixed.

Added a transaction-only final guarded-cutover test covering 22 old/intermediate read functions and
column/table reads. Its 205 assertions pass; full local security suite now **812 assertions** with
original definitions/grants and phone allowances restored. This supersedes the older six-function
closure rehearsal for scope, not for deployed evidence. Actual HTTP cutover, hosted parity and
service/GraphQL/Realtime paths still need final verification. No deployment migration was added.

Current development allowances are NOT proposed production limits. Calibration must measure
normal-driver traces and extraction volume together, not just request speed. Current detection
requires denials as well as volume/minutes, leaving under-limit collection outside its alert rule.
This needs resolution before claiming Rob is notified about sustained scraping. Alert recipient
requested; no real email, production detection or independent scheduler health alert enabled.

**October 3 latest checkpoint — integrated local security response candidate.** The approved
private case review, reversible shared-read pause/restore, and leased notification worker are now
implemented locally. Existing driver contribution paths remain separate. Detection and email are
OFF outside isolated rehearsals; no production thresholds, recipient, scheduler or real mail were
enabled. The earlier mechanism-only proof below is historical, not the current integration state.

Verification: 607 database assertions, 152 application/transport/worker tests, root and website
TypeScript, focused lint and local database security advisor pass. The actual HTTP rehearsal passes
ten scenarios, including concurrent read/action/worker requests, contributions during pause,
lost-response mail recovery against a fake provider, restore and moderator revocation. Local website
build and browser sign-in/review/pause/restore/audit/revocation checks pass. Two corrected rich
1,000-condition capacity runs add 18.697 and 17.641 ms at p95 (existing target <=25 ms); earlier
failures and benchmark-estimate correction are recorded in the build spec, not silently discarded.

**Physical testing paused at Rob's request October 3:** both phones confirmed stop-search and
Operations refresh refusal during the temporary pause, successful own Operations edits during it,
and restored stop search after automatic expiry. Pixel also confirmed Operations recovery. Manual
early restore, stop Intel/DZ contribution during this pause and human operator-page acceptance are
still pending. Resume by adding Bot Defense IPhone Test to the iPhone route (not yet confirmed),
then prepare the next bounded pause. Pixel startup produced an Expo Router pre-mount state-update
warning; dismissal restored normal map use, but the cause/fix and repeat-start acceptance remain open.
Long countdown wording also needs improvement. No new pause is active from this completed test.

Next: targeted human acceptance of the new pause/restore behavior on the existing FreightIQ Dev
iPhone and Pixel, plus the private operator screen. Do not repeat the already accepted broad app
tests. Prepare only a named fictional case for the existing phone-test account when Rob is ready;
do not promote that driver account to moderator. No new native build is needed for this local test.
The temporary automated browser account and its case/audit were deleted; phone fixtures/sessions
and generous local-only allowances remain. Metro and the loopback-only website preview remain
running. No hosted/Routing Lab action, deployment, native build, commit or push. Full changed-file
inventory, cleanup boundaries, evidence and remaining production gates are in the bot-defense spec.

On September 30, 2026, Rob approved the expanded local protection design in
`docs/build-specs/FreightIQBotScrapeProtectionV1BuildSpec.md`: account-wide read limits,
actionable alerts and reversible read-specific restrictions, with contributions kept separate.
Build mode; Direct Codex Edit in reviewable local packages. Production database changes, builds,
release, commit and push remain separately gated. This updates the session's objective; it does
not reopen or remove the previously completed Driving Alerts work.

The first mechanism proof passed 13 local HTTP checks, including 100 concurrent mixed requests,
persisted denials, session independence, batch disclosure accounting, safe internal failure,
pause/expiry and actual stop/report writes during read restriction. Synthetic fixtures were removed
and original stop/report/vote/private-note data, table grants and function definitions/grants matched
the baseline. That proof is not deployed protection. The reusable local guard described below is
the subsequent implementation; client integration and remaining contribution-read isolation still
follow, then alerts/operator UI, calibration, performance and physical-device acceptance.

The Intel save handler now skips the redundant shared-stop preflight and post-save report reload.
Its existing write operation remains authoritative for availability and ownership; confirmed saves
update the local cache and return to the map without another shared-library read. Handler tests
cover successful saves during read failure and retained entries on write failure; 329 database
assertions include missing/hidden-stop rejection. This is only save-path isolation: initial own-report
loading still needs integration. That handler-only unit made no server or production change.

The additive shared server guard is now implemented locally in
`supabase/migrations/20260930204213_add_shared_stop_read_guard.sql`. Its static dispatcher covers
all 15 existing bounded read operations while preserving their outputs and filtering. It shares
atomic account request/disclosure budgets, returns committed 429 denials, stores keyed short-lived
state, purges it, and removes it on account deletion. No production thresholds are selected: the
local configuration is restored to disabled/unconfigured after testing. Existing app/website callers
and old grants are deliberately unchanged, so this is not yet a non-bypassable system.

Verification: 375 database assertions and six actual HTTP scenarios pass, including 100 concurrent
mixed requests, session independence, contribution writes and correct denied-read telemetry.
The local security advisor reports no issues. Synthetic rehearsal data was removed and original
app-data fingerprints matched. Next: guarded client protocol and own-report loading, followed by
the remaining operator/rollout gates. No production change, commit or push.

The next bounded integration package now separates the Intel editor's own-report loading from
shared reports. A new authenticated owner-only function returns just the caller's editor fields;
it does not use the shared-read allowance or expose other drivers' reports, even to moderators.
The editor treats a failed own-report lookup as unknown (not a new report), retains entries, offers
manual retry, ignores stale responses and preserves an edit during shared refresh. Shared failures
retain already-loaded reports and show an explicit refresh failure instead of an empty-success state.
Only explicit cancellation/deletion discards an edit; changing stop/account resets scoped form state.

Verification now passes 400 database assertions, 64 app tests, TypeScript and seven real local HTTP
scenarios. The new HTTP scenario loads, updates and reopens the same owned report while shared reads
are throttled. Focused lint has zero errors and two existing tractor-state warnings; the local security
advisor reports no issues. Rehearsal fixtures were removed, original app-data fingerprints matched,
and guard configuration returned to disabled with no limits. This package is uncommitted and needs
targeted development-app acceptance. The candidate editor requires the additive own-report migration;
do not release it against a server without that migration. App/website shared-read guard wiring is
still next, not completed by this prerequisite. Production, Routing Lab and real-world limits remain
unchanged. Detailed changed-file inventory and remaining gates are in the bot-defense build spec.

The shared-read client integration is now a verified local candidate. Mobile map/search, collections,
stop detail/reports/reputation/stats, route reads, nearby duplicate discovery and Operations stop
search use the common guard; the website's shared stop summaries do too. No caller falls back to
the old read API on denial. Owned Intel reads/writes remain separate. Mobile messages expose the
server retry time, collection refusals preserve rows/cursors, route refusals preserve order, and
website load failures have a manual recovery screen. Multi-batch reads stop at the first failure.

Verification: 92 app/protocol/handler tests, 400 database assertions, eight actual local HTTP scenarios
(including both installed Supabase client versions), mobile/website TypeScript and the local website
build pass. Focused lint has zero errors and two existing mobile warnings; the local security advisor
reports no issues. Synthetic fixtures were removed with original app-data fingerprints unchanged.
The guard is again disabled/unconfigured: this candidate needs an explicit temporary local policy
before normal development-app tests. No numeric production limits were chosen or enabled.

Owner controls and owned Delivery Zone loading now use a small authenticated owner-only lookup,
independent of shared browsing limits. It returns seven editing fields, never other owners' stops,
and has no moderator override. Existing write permissions and map gestures are unchanged. Late
responses are ignored after stop/account changes. Verification passes 98 app tests, 427 database
assertions and nine actual local HTTP scenarios, including owned DZ read/write during throttle and
other-owner refusal. TypeScript passes; lint has only the two existing warnings; local security
advisor reports no issues. Synthetic data was removed, original data fingerprints matched, and
the guard returned to disabled/unconfigured. Targeted physical-device acceptance is still pending.

Repository review also confirmed that the Operations feed independently includes attached-stop
names/addresses and post coordinates, with no explicit response-row bound or joined-stop moderation
filter. This exposes an attached subset, not arbitrary stop lookup. No Operations/Driving Alerts
behavior was changed; its contract and hosted definition need review before any closure claim.

Operations dependency review is complete against repository code and the local database definition/
grants; hosted parity remains unverified. The existing Operations transaction suite passed with
rollback. The same feed serves board/map, foreground confirmation, Driving Alerts, duplicate checks
and own-history editing. Simply applying the library allowance or truncating the response could
interrupt contributions or silently discard alert conditions. The bot-defense specification now
records a proposed separate Operations read allowance, complete bounded-page loading, isolated
own-post/duplicate-check reads, residual scraping exposure and explicit acceptance gates. This
Operations behavior amendment was subsequently approved by Rob ("Approved Proceed"). Local
implementation is authorized; production and release remain separately gated.

The first Operations prerequisite is now implemented in the local database: an author-only,
single-post editor lookup returning eight explicit post fields, without joining shared stop metadata.
It preserves current seven-day/active-area own-history visibility and does not alter write permissions.
The editing screen now uses this lookup instead of downloading own history from the shared feed.
Failed/missing/malformed loads keep editing locked with retry/back actions; account changes and
late responses invalidate the loaded editor. Save checks the loaded post/account identity. All 104
app tests, TypeScript and focused lint pass. Physical acceptance is pending. Shared feed protection,
duplicate-check isolation and paging still follow; this is contribution isolation, not feed enforcement.
Verification and this package's file inventory are recorded in the bot-defense specification.

A private Operations active-feed paging prerequisite and pure complete-refresh assembler now pass
local verification. Pages carry a deterministic content fingerprint and explicit completion; a changed
eligible feed rejects continuation. The assembler rejects partial/mismatched/duplicate replies without
publishing a partial array. Hidden-stop labels are suppressed in this new private reader while the
independent condition remains. No client role can execute the reader, and no app caller uses it yet.
This is not the separate Operations limiter. Full-feed fingerprinting per page needs capacity testing
before public integration. Verification: 110 app tests, 474 database assertions and existing Operations
suite pass; TypeScript/focused lint pass; local advisor reports no issues. Device/HTTP acceptance is
pending. Details and changed files are in the bot-defense specification.

The additive Operations server guard is now implemented locally, with separate account-wide request
and returned-condition budgets. It wraps the private consistent-page reader, commits refusals with no
condition data, rejects GET/rollback preferences and preserves the independent library allowance.
Repeated returned conditions are charged again; thresholds still require normal-refresh calibration.
No client is wired to it yet, and the old feed is still open. Both guards are disabled/unconfigured
after rehearsal. Verification: 501 SQL assertions, existing Operations tests and 13 actual local HTTP
scenarios pass, including 100 concurrent Operations requests, session independence and owned-post
editing while refused. Original data fingerprints matched after cleanup; security advisor found no
issues. This is a verified local server candidate, not deployed protection.

Operations capacity gate found a paging inefficiency before integration. A rollback-only local SQL
benchmark compared 30 warmed complete refreshes at each of 100/500/1,000 conditions. Candidate p95
was 2.251/30.973/119.782 ms versus legacy 1.003/4.082/8.487 ms. Additional server time exceeds the
25 ms target at 500 and 1,000 conditions. It repeatedly constructs/fingerprints the full feed per
page. Controlled between-page mutation correctly returned conflict with no data. Original data,
configuration and counters were unchanged after rollback. Do not wire this reader into alerts yet.

The approved local performance fix now replaces full-feed JSON hashing with compact row-version
checks, referenced dependency versions collected once per page, and full details built only for the
requested page. No write triggers or contribution-path changes were added. The unchanged benchmark
passes its 25 ms added-server-p95 target twice: 1,000-condition complete refresh p95 fell to
30.806/30.183 ms (legacy 7.921/8.458 ms). This is a limited local synthetic result, not fleet or phone
acceptance. Lightweight whole-feed scans remain; richer stop/confirmation workloads and churn/soak
still need measurement before client integration. Physical table rewrites, unrelated changes to a
referenced row, and the UTC day boundary can conservatively reject a cursor; no partial feed is
published. Cursors never authorize access. All filters and permissions are rechecked per call.
Verification: 513 SQL assertions, existing Operations suite, 110 app tests and 14 local HTTP
scenarios pass, including an independently committed edit between pages. TypeScript/focused lint
pass; local security advisor reports no issues. Test fixtures were removed and original data and
disabled/unconfigured guard policies verified. Details and exact changed files are in the spec.

The richer Operations capacity check now fails the performance gate at 1,000 conditions. Two local
rollback-only runs used 20 authors, one attached visible stop per condition and five confirmations
per condition (including current yes/no and obsolete revisions). Guarded complete-refresh p95 was
72.498/83.405 ms versus legacy 9.919/9.791 ms, exceeding the 25 ms added-server target. Both runs
matched every returned field/ID against the legacy result and rejected post, attached-stop,
moderation, author-profile and effective-confirmation changes between pages with no data. The
diagnostic query plan showed a nested-loop join rescanning the 1,000-row confirmation summary
100 times per page (99,900 rejected comparisons); whole-feed version work also remains. This is
not production capacity or phone latency. A repeat of the simpler fixture is recorded in the spec.
Only benchmark/fixture/docs changed; all synthetic rows and temporary policy changes rolled back,
verified using expanded fingerprints. The benchmark now exits unsuccessfully on a missed timing
target instead of merely printing timings. App integration and the long soak remain on hold.

The approved follow-up removed the page-to-full-confirmation-summary join. Page rows now use the
existing indexed latest-yes lookup within the same statement snapshot. Candidate-area and scoped
author membership checks are evaluated as sets, and whole-feed confirmation version checks use
latest-yes lookups rather than grouping all matching confirmation records. No new indexes, write
triggers, access rules, limits or retention. The measured repeated summary scan is gone, but the
overall rich performance gate remains failed: two final rich runs at 1,000 conditions measured
40.494/46.972 ms guarded p95 versus 9.599/10.291 ms legacy (added 30.895/36.681 ms; target <=25).
The simple fixture still passes (29.567 vs 7.518 ms at 1,000). Content equality, churn rejection
and rollback checks pass. Remaining costs are full-feed version/dependency checks repeated per page.
Further query tweaks are paused for a consistency-design review; integration and soak stay held.
Validation: 517 database assertions, existing Operations suite, 110 app tests and 14 HTTP scenarios
pass; TypeScript and local security advisor pass. Full results and file inventory are in the spec.

The follow-up design review selected a read-only, stateless verification-chain direction for further
local work, not write-trigger invalidation or retained feed snapshots. A rollback-only prototype
checks the whole source at the start/end and carries an account/area-bound signed rolling hash
through bounded pages. It catches mixed downloads even if a temporary inserted row is removed
before final validation. No intermediate page may be published. Existing candidate/app code remains
unchanged; prototype helpers and the temporary reader replacement disappear at rollback/session end.
Fresh-statistics diagnostics did not fix the original reader's performance. The final prototype
passed content and 11 rejection scenarios, but its two rich 1,000-row added-p95 runs were
24.451 ms (pass) and 27.480 ms (fail). This is a promising direction, not stable capacity acceptance.
The proposed cursor protocol and later conflict detection require explicit contract review before
promotion. Five changed proof/documentation files and all evidence are listed in the specification.

The prototype follow-up now strictly validates cursor version, exact fields, JSON types, hashes,
numeric bounds and lifetime before using continuation state. Expanded rollback tests cover missing/
malformed and correctly signed invalid fields, key rotation, charged retries, varying page sizes,
empty/single-page completion, timezone changes and expired source rows. Existing content equality
and change/reversion checks still pass. Three new rich 1,000-row runs added 23.343, 24.152 and
23.959 ms p95 (all under the unchanged 25 ms target). This is narrow local headroom, not a soak,
network/concurrency or release pass; previous failures remain in the evidence. No app/migration
was changed. Original definitions, grants, data and guard state were verified restored each time;
the local security advisor reports no issues. Detailed protocol work remains before promotion.

September 30 overnight continuation: Rob authorized finishing safe local implementation/checks
without routine approval pauses before morning phone acceptance. The signed-chain contract is now
implemented in the local candidate, with the guarded complete-feed adapter used by Operations board,
map, foreground conditions and Driving Alerts. Own contribution history and boolean-only duplicate
review remain independent of shared browsing limits. Blocking a contributor invalidates local active
condition caches and stale refreshes; it clears old alert state without normally stopping the session.
No new retention, contribution triggers, increased timing target or truncated feed was accepted.

Current verification: 542 database assertions, existing Operations checks, 125 app tests, TypeScript,
focused lint and local security advisor pass. iOS/Android JavaScript/Hermes exports pass (not native
builds or device acceptance). Final rich 1,000-condition server runs add 21.442, 22.614 and 23.808 ms p95,
within the unchanged 25 ms target. Twenty actual local HTTP scenarios pass. The completed one-hour
soak FAILED its end-to-end speed gate: 120 complete refreshes over 3,600 seconds had no content or
uniqueness errors, but guarded p95 was 165.279 ms versus 21.309 ms legacy, an added 143.970 ms
(limit 100 ms; maximum guarded refresh 170.153 ms). Server-only timing did not predict total HTTP
refresh cost. Phone-test readiness is HELD; the morning fixture setup was not run. Do not test this
candidate as ready or increase the timing target to hide the miss.

Cleanup verified original app-data fingerprints unchanged. October 1 follow-up independently
confirmed both local guards disabled/unconfigured, all three bucket/seen tables empty, and no
morning fixture user. Metro remains running on port 8081; Mac IP remains 192.168.1.160. The bounded
overnight automation is paused. Rob resumed local completion in the morning. Page-level diagnostics
reproduced idle-sensitive timing and confirmed the historical test compared an idle candidate with
an immediately warmed legacy baseline. Giving both paths equal idle time raised the legacy result
from about 21 to 49–52 ms. The local rehearsal now has a separate equal-idle, alternating-order SDK
soak with the SAME 100 ms limit (also checked on paired differences). Historical results/mode remain
preserved. This measurement correction changes no runtime protection, bounds, grants or database
configuration. The corrected full soak also FAILED: 60 pairs over 3,613 seconds, candidate p95
167.831 ms, legacy 50.740 ms, added 117.091 ms and paired added p95 121.536 ms. Content and cleanup
checks passed. Output is saved at `/tmp/freightiq-balanced-soak-RbpNAZ`. Work continued rather than
waiving the gate. Query-only migration `20261001113222_optimize_operations_read_queries.sql`
removes repeated selection/serialization work and adds two partial read-order indexes; authorization,
signed continuation, visibility and accounting are unchanged. Rollback experiments and installed
candidate proofs preserve identical output and mutation rejection; installed rich 1,000-row server
added p95 is 15.633 ms. All 542 database assertions and Operations checks pass. The subsequent
six-pair idle HTTP diagnostic added 82.931 ms p95 (paired 88.291 ms), with all 20 HTTP scenarios
and cleanup passing. However, the full optimized equal-idle soak FAILED: 60 pairs / 3,612 seconds,
candidate p95 164.369 ms, legacy 51.159 ms, added 113.210 ms, paired added 121.727 ms. Content and
cleanup passed; output `/tmp/freightiq-optimized-balanced-soak-20261001.log`. The short diagnostic
queries database statistics immediately before the timed candidate and is not a reliable predictor
of the untouched idle path. A six-pair `--balanced-profile` now collects statistics only after both
timed reads, using the exact full-soak timing order. Investigation continues; phone setup is not run.
A separate final cache-race correction now prevents active
saved copies from being read while block cleanup is pending or has failed. Overlapping cleanup and
late reads are tested. All 127 app tests, TypeScript, focused lint and final iOS/Android JS exports
pass; no new native build or physical-device acceptance is implied.

October 1 approved gate revision (supersedes the phone-readiness holds above): Rob explicitly
approved documenting the performance miss and moving forward with local physical-phone testing.
The 100 ms added-p95 target remains a recorded benchmark target, not a hard entry condition for
this local phone-test phase. The latest full run FAILED that target: added 113.209667 ms
(13.209667 ms over), with paired added p95 121.727292 ms (21.727292 ms over). Historical failures
are not converted to passes; no new numerical threshold or production performance acceptance is
implied. Security, authorization, complete/correct data and cleanup checks remain mandatory.
Device responsiveness, freezes, errors and missing data remain acceptance checks. Stop further
timing optimization for this phase and prepare the existing FreightIQ Dev apps for acceptance.
Local phone setup now PASSED: existing fictional login, posting eligibility, all 201 synthetic
Operations conditions without duplicates, and guarded stop search. Temporary generous local-only
allowances are enabled intentionally for acceptance. Fixture expiry is October 2 at 14:27:25 UTC.
Metro was found stopped and restarted from the canonical repo on 8081 in development/local-test
mode, recording mode false, with local Supabase `http://192.168.1.160:54321`. Loopback/LAN Metro
status and LAN auth health passed. Local setup is ready for the existing FreightIQ Dev apps;
physical-phone acceptance is pending. Exact cleanup boundaries are in the build specification.

October 3 acceptance reconciliation: physical iPhone and Pixel Operations browsing, synthetic-feed
scrolling, category/map controls, confirmation, own post creation/edit/history, Driving Alerts
start/stop/refresh/background-return, offline/reconnect and Route retention passed as reported by Rob.
Both phones passed account-specific Operations throttling while own edits still saved, followed by
recovery. Synthetic-author blocking passed list/map, restart, offline/reconnect, refused-refresh and
recovery checks; the synthetic block was temporarily removed with Rob's knowledge for Pixel setup
and is now present again. All temporary exhaustion helpers were stopped and allowances restored.
The local guards remain enabled with generous test-only settings; this is not production calibration.
The two small UI fixes are local/uncommitted: singular "1 second" and friendly My Updates errors.
Pixel My Updates required an explicit Dev reload before its successful offline/retry retest.

October 3 follow-up closed the targeted stop-library and saved-alert device gaps: both phones
created an owned fictional stop, saved Core Intel and owned DZ edits under temporary library
exhaustion, and recovered normal reads. Pixel later saves were repeated with verified active-helper
timestamps after the first helper timed out; that ambiguous interval was not counted as proof.
Both phones then generated an actual unread Local Alert Test entry, blocked its synthetic author,
and confirmed removal while the Driving Alerts session remained active, including Home/return and
refresh. Rob explicitly stopped alerts on both phones afterward. The test limits are removed;
the synthetic contributor remains blocked. This does not prove all OS background notification
delivery/dismissal cases or offline draft/outbox behavior, which remain separate from these checks.
This phone-test batch is complete, not all bot-defense work. Next: continue the approved local
operator-alert/response work and associated verification. The small-screen Operations layout improvement
is explicitly queued after bot-defense work and before new builds, not mixed into these tests.
The October 3 local regression subset passed 97 tests; earlier 127/542 counts are historical runs,
not a new full-suite or database rerun. Detailed evidence and remaining gates are in the build spec.

October 3 operator-alert prerequisite: an isolated security-email transport and 16 fake-provider tests
now pass, along with TypeScript and focused lint. It sends no real mail and is not registered as an
Edge Function or wired to any database. Stable delivery keys/payloads support retries after an uncertain
send; automatic attempts stop at five and before the provider's 24-hour deduplication window expires.
No driver identity, stop content or query details are included in its message. Provider acceptance is
not inbox delivery. Persistent case creation, authorized recipient selection, atomic outbox claims,
moderator case routing, pause/restore, cleanup and actual inbox verification remain to be implemented
and tested. Existing phone fixtures, local guard settings, apps and production are unchanged.
Exact integration obligations and files are recorded in the build specification.

October 3 operator-response mechanism proof: 44 rollback-only database assertions now pass. It uses
the existing moderator role (not Founding Driver admin), version-checked actions, fixed reason codes,
15-minute/one-hour/24-hour expiring pauses, atomic action audit and immediate restore. Proof read
wrappers return compatible no-data refusals; actual stop creation, Intel saving and owned DZ editing
remain available. Case expiry, account deletion, revoked moderator access and simulated audit failure
are covered. The original data/configuration/counter and definition/grant fingerprints matched after
rollback. This is NOT installed pause enforcement: no app RPC, migration, scheduler or website was
changed. Case identity/retention design, real guard integration, concurrency/HTTP checks, outbox and
moderator UI remain next. The 16 email-transport unit tests also still pass. Details and changed files
are in the specification; no further phone test is needed for this isolated proof.

Actionable alerts/operator controls, production workload calibration, remaining device/browser acceptance,
hosted parity and separately approved release/bypass closure remain unfinished. Old direct/legacy
access is still open: this is not non-bypassable production protection. Production, Routing Lab,
credentials and retention are unchanged. Work is uncommitted; no push, native build or deployment.

### Previous Objective — Operations Driving Alerts V1

On September 15, 2026, the Product Owner approved the bounded local build in
`docs/build-specs/FreightIQOperationsNearbyAlertsV1BuildSpec.md`. Implement an explicit optional
Driving Alerts session, local half-mile condition checks and notifications, account-scoped unread
badge and board list, session controls, native configuration, and focused local validation. This
approval does not authorize native builds, external distribution, store changes, deployment,
database changes, commit, or push. Physical iPhone and Pixel acceptance follows a separately
approved development build and must check timing, battery, permissions, and navigation-app handoff.

The local candidate contains the explicit session controls, task-backed half-mile evaluator,
account-scoped unread badge and board list, notification-to-map destination, category preferences,
and local Help copy. The SDK 57 patch dependencies were aligned to satisfy Expo Doctor. TypeScript,
all 41 unit tests, iOS/Android JavaScript exports, and a clean isolated native prebuild pass;
lint has zero errors and the same four existing `app/(tabs)/stop.tsx` warnings.

The Product Owner separately approved installed development-build creation on September 16, 2026.
The first iOS attempt failed because its existing ad hoc profile lacked the Push Notifications
entitlement added by `expo-notifications`. Expo's credential workflow enabled that capability for
the development bundle and refreshed the ad hoc profile for the registered iPhone. The replacement
iOS development build `51ed7c92-f635-4cc2-ab73-12040366494f` and Android development build
`e2da693a-22fa-4d6e-b5be-c9ae632a36a8` both finished successfully as internal installable
artifacts.

On September 24, the Product Owner installed the corrected iOS development artifact and accepted
the first bounded physical-iPhone pass. A clean install passed the user-started notification and
location permission sequence, including the iOS delay needed to observe a newly saved **Always**
authorization; session start, background persistence while the app was briefly away, and manual
stop; foreground nearby-condition notification; notification-to-condition map handoff; account-
scoped unread badge creation and clearing; and cleanup of the temporary condition and test-account
eligibility. The same session physically accepted the Contact / Check-In new-phone keyboard fix and
the sign-in email keyboard fix. TypeScript, lint, formatting, all 41 focused tests, and diff checks
passed after the amendments. The Product Owner approved documentation, final review, commit/push,
and creation of a traceable standalone iOS preview artifact from the accepted commit. Commit
`ee85b5e` was pushed to `origin/clean-main`, and standalone iOS preview build 7
(`fa527c6c-eb8e-424d-bb0d-5dd0dc3822b7`) completed successfully from that exact commit for the
movement test. The Product Owner installed preview build 7 and accepted the real-world iPhone
movement test after all three test conditions along the driving route produced their expected
alerts.

Leave-and-return suppression, offline/stale recovery, navigation-app handoff, force-stop behavior,
practical battery effect, and the complete Pixel contract remain pending. No production candidate,
store submission, tester distribution, public release, database change, or privacy/store
declaration change is authorized by this acceptance.

### Completed Objective — Expo SDK 57 Upgrade

The Product Owner confirmed on September 7, 2026 that iOS 1.0.1 build 47 and Android 1.0.1 code 29
are installed and accepted on the physical iPhone and Pixel. That closes the installed-candidate
gate recorded below; authenticated live moderation remains a distinct operational check.

The Product Owner then approved the isolated Expo SDK 54 to SDK 57 maintenance workstream defined
in `docs/build-specs/FreightIQExpoSDK57UpgradeBuildSpec.md`. The scope is dependency and native
compatibility only. It does not add product features or authorize Supabase, website, Routing Lab,
EAS Update, development-build, production-build, tester, distribution, release, commit, or push
changes. Physical SDK 57 acceptance will require a separately approved development build after
local compatibility validation passes.

The bounded local upgrade is complete on September 7, 2026. FreightIQ now resolves Expo 57.0.17,
React Native 0.86.3, React 19.2.3, Expo Router 57.0.19, Reanimated 4.5.1, Worklets 0.10.1, and the
Expo-aligned supporting packages. Required compatibility work removed obsolete config flags,
registered the newly required static config plugins, migrated application React Navigation imports
to supported Expo Router entry points, retained the accepted map insertion safety patch on
react-native-maps 1.27.2, and made narrow TypeScript/API corrections without changing intended
product behavior.

Expo Doctor passes all 21 checks. TypeScript passes. Lint reports zero errors with the same four
pre-existing `app/(tabs)/stop.tsx` warnings. All 34 focused tests pass. Local iOS and Android
production JavaScript bundle exports and clean native prebuild regeneration pass. The production
dependency audit reports 22 transitive findings; forced remediation proposes incompatible
framework downgrades, so security remediation remains separate. No development or production
build, distribution, production system, commit, or push action was taken at that checkpoint.

The Product Owner then approved development-build creation. SDK 57 iOS development build
`1650e2eb-797a-49ad-af8f-18583ab0f5cc` and Android development build
`81073a88-0aad-4d39-9b74-03370e91c9cc` both finished successfully as internal installable
artifacts. The iOS artifact uses the existing development bundle and ad hoc profile containing the
Product Owner's registered iPhone; Android produced an APK. Completion does not establish
installation or physical acceptance. No production candidate, store submission, tester change,
commit, or push occurred.

Physical SDK 57 acceptance completed September 8. The iPhone passed the full focused smoke test.
The Android development artifact exposed a Hermes development-runtime failure, so Pixel acceptance
continued on signed internal preview artifacts. Physical testing then found and accepted narrow
compatibility fixes for stop-marker selection, the horizontal Preview Card action row, and Android
Create Stop keyboard avoidance. After repeated cloud-build testing failed to resolve the keyboard
case, a local EAS preview build using the project's existing Android signing credentials was
installed in place on the connected Pixel. The Product Owner confirmed that the complete Create
Stop card remains accessible above the keyboard and that the final Pixel checks pass. No production
candidate, store submission, tester change, commit, or push occurred.

### Completed Objective — Operations Board V1

The Product Owner approved the bounded local implementation contract on September 3, 2026:
`docs/build-specs/FreightIQOperationsBoardV1BuildSpec.md`. This slice adds an in-app, broad-region
Operations Board for current delivery conditions, eligible Founding Driver contributions,
foreground-only nearby-condition confirmation, and Operations-update handling in the existing
private moderation dashboard. It uses repository-backed additive Supabase migrations and local
verification. Production database migration, website deployment, mobile repository synchronization,
and production-candidate creation are complete. Tester assignment, installed-candidate acceptance,
broader distribution, and public release remain separately gated.
The accepted implementation includes the repository-backed database contract, Operations tab and active
count, broad-area feed, eligible contribution flow, temporary Operations map, foreground nearby
confirmation, offline cache and draft recovery, Operations reporting, and private moderation queue
support. TypeScript, lint, iOS and Android production bundle exports, local migration application,
and the website production build pass. Physical iPhone and Pixel checks are recorded below; the
final return-to-app expiration check passed September 5. The implementation was committed in
`7d6e9c7`, and the accepted Route Map interaction follow-up was committed in `5018117`.
Production-profile install acceptance remains a later gate.
The Product Owner approved **Active Conditions** as the shared current-feed label; **My Updates**
continues to identify the signed-in driver's own seven-day posting history.
The Product Owner separately approved the production database gate on September 3, 2026.
Migration `20260903232656_operations_board_v1.sql` is now synchronized with the production
FreightIQ Supabase project. The remote migration ledger matches locally, and anonymous table and
Operations RPC probes both fail with PostgreSQL permission code `42501` as intended. The required
privacy and community-guideline review added accurate Operations, foreground proximity,
confirmation, moderation, and retention disclosures locally; those website policy changes were deployed September 5 after separate approval (see publishing evidence below). Production mobile builds, distribution, and release remain separately gated.
Physical-iPhone review found that the initial Active Updates map pill looked like a second stop-layer
toggle and did not explain the destination clearly. The Product Owner approved replacing it with a
permanent Operations tab. The local candidate now uses a labeled Operations tab with an orange
active-update badge and removes the ambiguous map pill; nearby-condition prompts remain on Map.
Further physical-iPhone review refined the Operations landing screen into a compact horizontal area
selector, one full-width **Report a Condition** action, a separate **View Map** link, a neutral
Active/My Updates selector with a selected-state indicator, and a structured empty state. The
Product Owner accepted this landing-screen presentation for the current V1 candidate on September
3, 2026, with future visual refinements to be driven by continued use.
Physical-iPhone contribution review then corrected keyboard avoidance and dismissal, made expiration
selection explicit, and removed seconds from the expiration summary. The Product Owner successfully
posted the first production Grand Junction Weather / Road Conditions acceptance update and confirmed
that its Active Updates presentation looked correct on September 3, 2026. The same post then appeared
correctly under My Updates with its Edit and Resolve author controls. Editing loaded the existing
values, saved the revised message, and displayed the Edited indicator correctly. Operations map,
author resolution, and nearby-condition confirmation were tested in the subsequent acceptance steps.
Physical-iPhone Operations map review replaced the initial floating title controls with the Route
Map's fixed header structure, added an area and mapped-update subtitle, and introduced a visible
center target. A compact control now explains **Move the map to position the target** before the
**Report a Condition Here** action. The Product Owner accepted this Operations map presentation for
V1 on September 3, 2026. Pinned-condition creation, pin selection, author resolution, and
nearby-condition confirmation were tested in the subsequent acceptance steps.
The Product Owner then created a production Temporary Hazard from the map target and confirmed its
Active Updates entry and native orange map pin. Pin selection displayed the correct update card;
closing now resets the native annotation so the pin returns to normal size and can be selected
again. This complete pinned-condition map interaction passed on physical iPhone. Nearby-condition
confirmation acceptance remains pending.
The Product Owner then resolved the original Weather / Road Conditions acceptance update from My
Updates and confirmed the author-resolution flow on physical iPhone. The separately pinned
Temporary Hazard expired after its selected two-hour duration before the remaining
nearby-condition confirmation test.
Physical-Pixel review on September 4, 2026 confirmed that a signed-in driver who is not enrolled in
the Founding Drivers Program can view Operations but is not offered the contribution action. This
contributor-eligibility gate passed; the same non-enrolled account remains available to confirm a
new hazard authored by an eligible account.
The same review found that selecting a pin-required category from the board contribution flow gave
the driver no direct way to set its location. The local candidate now shows a clear required or
optional location state in the form, opens a dedicated **Set Location** map, and returns through
**Use This Location** with the area, category, message, and expiration draft preserved. Physical
Pixel acceptance of this corrected round trip remains pending.
Initial Pixel proximity review exposed a timing issue: the prompt query could choose an area before
the regular Map finished centering on the device, leaving an otherwise nearby update out of the
candidate set. The local candidate now loads the small active cross-area set for foreground
proximity evaluation and applies heading direction only while the device is moving. A stationary
driver already within the quarter-mile radius can therefore receive the prompt. Physical Pixel
acceptance remains pending.
The first diagnostic Pixel check correctly withheld the driver prompt because the newly authored
hazard was 6,092 meters from the device, outside the 402-meter radius. This exposed that the new
location picker began at the broad-area center. The picker now requests the driver's foreground
position when it opens, shows the device location, starts at a close working scale, and provides a
**Center on Me** recovery action. Temporary development diagnostics were removed after identifying
the cause. Physical Pixel acceptance of the current-location picker and an in-radius confirmation
remain pending.
After the author resolved the incorrectly placed hazard and reposted through the corrected picker,
the non-enrolled second account received the real **Still there?** prompt with **Yes** and **No**
actions while near the pin on a physical Pixel. Cross-account, in-radius prompt display therefore
passes. Confirmation submission and resulting board state remain to be checked.
The second account then submitted **Yes** successfully and the foreground prompt dismissed cleanly;
the hazard correctly remained active. The subsequent board check exposed that the feed did not
return the server-owned last-confirmed timestamp, so the card could not explain the successful
confirmation. Additive migration `20260904124148_operations_board_confirmation_state.sql` now adds
only the latest current-revision Yes timestamp to the caller-scoped board RPC, and the local card
renders it as **Confirmed just now**, minutes, hours, or date. The SQL executes locally, TypeScript
and lint pass for the Operations changes. The Product Owner approved the production database gate
on September 4, 2026, and migration
`20260904124148_operations_board_confirmation_state.sql` is now applied with matching local and
remote ledger entries. Production verification confirms anonymous execution remains denied,
authenticated execution remains granted, and the board function returns confirmation state.
Physical Pixel presentation remains pending.
The confirmation timestamp displayed correctly on Pixel, but reloading the regular Map while still
beside the pin showed the prompt again. The local candidate now stores account-scoped encounter
state on the device when a prompt is shown, includes a **Dismiss** action, suppresses repeats across
reloads while the driver remains nearby, and resets only after the device moves beyond the
half-mile boundary. After reloading on the physical Pixel, the prompt correctly remained hidden
while the same account and device stayed beside the pin. Same-encounter repeat suppression passes;
the reset boundary is isolated in `utils/operations-proximity.ts`. Deterministic tests now verify
that the first in-radius approach prompts, the same encounter stays suppressed, 805 meters clears
the encounter, a later approach prompts again, a revised update starts a new encounter, and an
out-of-radius or directionally invalid approach does not prompt. All three proximity test cases
pass locally, providing the leave-and-return evidence without requiring a physical drive solely for
acceptance.
Physical-Pixel review also opened **Report** from a non-owned Operations update and confirmed that
the existing Report Content screen presents the required reason choices, supporting helper text,
and an optional additional-notes field correctly. Report submission and private moderation-queue
handling remain pending.
The non-author test account then submitted a **Duplicate** report without additional notes. The
success notice appeared, the existing optional Block Contributor follow-up was declined, and the
hazard correctly remained visible in Active Updates while awaiting review. Driver-side Operations
report submission passes; private moderator queue and resolution remain pending.
The report then appeared in the local private admin moderation queue as an **Operations Update**
with reason **Duplicate**. The administrator saved a **Dismissed** decision with acceptance-test
notes; the item left Open reports, entered Decision history, and the valid hazard remained active.
The end-to-end Operations reporting and moderator-dismissal path passes.
The author then edited the active Temporary Hazard. Physical-Pixel review confirmed the card shows
**Edited** and no longer displays the Yes-confirmation timestamp from the prior revision. Current-
revision confirmation invalidation passes; the revised-update proximity prompt remains to be
checked with the second account. After switching back to the non-enrolled test account, the revised
hazard produced a fresh **Still there?** prompt on the physical Pixel. Revision-based encounter
reset passes.
The second account answered **No** on the revised hazard; the prompt dismissed and the update
correctly remained active with **Possibly cleared**. The first-No transition passes on physical
Pixel. Local database fixtures with isolated author and responder identities then verified the
remaining transactional rules: one responder cannot vote again inside a ten-minute server
cooldown, a later distinct Yes restores Active, the first No after that Yes returns to Possibly
cleared, and a second distinct current No resolves the update. Additive migration
`20260904132209_operations_confirmation_cooldown.sql` implements the missing server cooldown and
passes the local transaction test. The Product Owner approved its production database gate on
September 4, 2026. The migration is applied with matching local and remote ledger entries;
production verification confirms the cooldown is present, anonymous execution remains denied, and
authenticated execution remains granted.
With the active hazard already cached, physical-Pixel testing then enabled Airplane mode and
refreshed the Operations feed. The update remained readable and the screen identified it as an
offline copy with its saved time. Weak-service cached-feed presentation passes.
Physical-Pixel draft review then selected an area, category, note, and expiration, left the
contribution form without posting, and reopened it. All four values returned from the account-
scoped local draft. Draft recovery passes.
Pixel system settings confirmed Expo Go holds precise **Allow only while using the app** location
permission and no background-location permission. The Map proximity subscription now also observes
the application foreground state explicitly, removes the subscription and banner on background,
and starts a fresh foreground check only after return. Static checks pass; physical background and
return acceptance is deferred to the installed production-profile candidate because Expo Go owns
the native permission surface and cannot replace authoritative FreightIQ-binary verification.
Final local validation on September 4, 2026 passes the focused 30-test regression set, TypeScript,
mobile lint
with only the four pre-existing `app/(tabs)/stop.tsx` warnings, iOS and Android production bundle
exports, website lint and production build, linked production-schema lint, and `git diff --check`.
`npm audit --omit=dev` reports 42 existing Expo SDK 54 ecosystem advisories; the suggested forced
remediation includes the separately gated SDK 57 upgrade, so dependency versions were not changed
inside the Operations Board scope. Final scoped review corrected failed Map confirmations so a
server error remains visible instead of closing the prompt, closed a location-watcher cleanup race,
and made optional versus required form locations accurate. The remaining approved V1 items are now
implemented locally: a review-before-post step, advisory duplicate matches with an explicit
legitimate-post override, FreightIQ stop search and attachment, condition-category filters, and
account-scoped author notices for expired, resolved, possibly-cleared, and moderator-removed
updates. Additive migration `20260904141244_operations_board_lifecycle_details.sql` returns safe
stop and lifecycle display details, stores a brief author-visible moderation reason, validates that
posted coordinates belong to the selected broad area, snapshots trusted stop coordinates, and
serializes rate-limit checks per author. A clean local migration run, focused database fixture,
schema lint, TypeScript, mobile lint, 30 tests, both production bundle exports, and
`git diff --check` pass. The Product Owner approved the production database gate, and additive
migration `20260904141244_operations_board_lifecycle_details.sql` is applied with matching local
and remote migration ledgers. Production verification confirms the lifecycle column and returned
stop fields, serialized author posting limits, and area validation are present; anonymous board and
create execution remain denied while authenticated execution remains granted. Supabase advisors
reported no new Operations table/RLS or anonymous-access finding. Their Operations RPC warnings
describe the deliberately authenticated, server-authorized `security definer` boundary, and the
remaining advisor entries predate this lifecycle migration or are informational index suggestions.
The Operations-specific automated coverage now directly exercises two-hour and four-hour expiry,
End of Day across a daylight-saving transition, category filtering and the **All Conditions** reset,
regional, stop, nearby, and distinct-condition duplicate matching, and author notices for expired,
possibly-cleared, community-resolved, and moderator-removed updates.
The in-app Help Center now includes a dedicated **Operations Board** guide covering the shared and
personal feeds, area and condition filters, map pins, eligible-driver posting, required and optional
locations, FreightIQ stop attachment, expiration, review and duplicate advice, nearby Yes/No
confirmation, author controls, reporting, and the emergency-information boundary. The guide is
reachable through both existing Help Center navigation paths and uses the established expandable,
screen-reader-aware help layout. TypeScript, lint, and formatting checks pass after the addition.
The remote code review then added explicit selected-state announcements to area, category,
expiration, stop, and feed controls; raised compact filter targets to the app's 44-point minimum;
stacked search and footer actions at large system text sizes; labeled the condition and stop-search
fields; and added empty stop-search and retryable board/map failure states. Operations map markers
now expose their category, area, contributor, and message to assistive technology. The focused SQL
fixture also verifies the six-area contract, unsupported-area rejection, trusted stop snapshot,
safe returned stop details, and anonymous RPC denial. A final recovery review separated offline
caches by area and feed, suppresses expired cached conditions, rejects malformed saved drafts and
caches, validates coordinate pairs and bounds before submission, and gives Operations-specific
feedback after blocking a contributor. TypeScript, mobile lint with only the four pre-existing
stop-screen warnings, the 33-test regression set, the focused database fixture, both production
bundle exports, website lint and production build, and formatting checks pass. Physical large-text,
VoiceOver, and TalkBack acceptance remains pending.

### Operations acceptance consolidation — September 5, 2026

The Product Owner tested current Metro code through the September 4 development builds:
Android `91bee598-d007-442a-b1f4-1c59c8764ebf` and iOS
`4c1c3dc6-b828-4700-a188-e54ee3b10e3a`. These are not production-profile candidates.

Physical Pixel acceptance passed Area/Condition menus; note and search keyboard handling;
location selection and draft preservation; review, duplicate warning, board return, draft recovery,
Post Anyway, posting and resolution; stop search, attachment, removal, review address and map pin;
Resolved history; empty search, network failure with spinner completion, and search recovery.
The Product Owner read and checked every Operations Help Center section.
Larger-text board, menu, form and map checks passed on both phones at the selected font sizes.
Later iPhone header and chevron clipping was fixed and explicitly rechecked successfully.
The familiar Operations map control bar, satellite toggle and location-selection controls passed.
This evidence does not cover every possible font size or assistive technology.

Controlled expiration test `9712ab91-c21f-49b5-94ee-18214adec016` passed the author notice,
removal from Active Conditions, and Expired history display after its timer was shortened.
Separately authorized duplicate stop `1781638833163` was deleted after checking eight linked
tables; populated Mountain Lodge `1781638829465` was retained and search cleanup confirmed.

An Android linking warning after returning from Settings cleared on reload and did not repeat
in the next return check. Its root cause remains unconfirmed. iPhone returned without an error.
The Product Owner explicitly deferred VoiceOver/TalkBack for the pilot. Foreground/background
location lifecycle in a production candidate, denied permission, reduced motion and real-route
directional checks remain open. Search retry passed; the board's no-cache failure/retry state
was not explicitly tested. The later accepted-candidate record below supersedes the former pending
commit and production-build state. Distribution and public release remain separately gated.

### Completed Objective — Routing Lab Ridgway Manifest-Typo Classification Fix

An October 27, 2026 Telluride-route test exposed two manifest spelling errors on the Fortenberry &
Ricks stop: `PALOMINIO` instead of `PALOMINO` and `RIDGEWAY` instead of `RIDGWAY`. The Routing Lab
already understood the city spelling when matching some learned addresses, but did not apply that
correction before deciding whether polygon geocoding was allowed. It also did not recognize the
street-name spelling error. The bounded correction now normalizes both errors for geocoding and
canonical learned-address matching while preserving the original manifest text. Exact production
evidence for 380 Palomino Trail remains classified as `Ridgway Proper` and its canonical key is
corrected through a guarded Routing Lab-only migration.

The isolated Routing Lab migration is installed and verified in project `bnhtwtcoalfgqtcgxmsh`.
The exact Vercel deployment was promoted to `https://freightiq-routing-lab.vercel.app`; the live
alias returns HTTP 200 and the post-deploy error check is clean. Vite was updated from 8.1.5 to
8.1.6 and the transitive `source-map-js` package from 1.2.1 to 1.2.2 to clear their high-severity
development-tool advisories. The dependency audit reports zero vulnerabilities. Focused polygon,
zone-learning, macro-flow, proposal, taxonomy and reordering tests plus TypeScript, lint, build and
diff checks pass. The Product Owner confirmed signed-in phone acceptance on October 27, 2026.
Production FreightIQ mobile data and behavior remain unchanged.

### Completed Objective — Routing Lab Grand Junction Lesson-Replay Validation Fix

A September 11, 2026 real-workday Grand Junction route exposed a false replay conflict after the
Product Owner completed the route and approved its lessons. The macro-flow validator treated a
legitimate return to a previously visited Grand Junction parent zone as a prohibited duplicate,
even though Grand Junction parent-zone order is route-specific and all Grand Junction parents remain
one macro block. The bounded correction now allows repeated Grand Junction parent visits while still
requiring every active zone and rejecting any route that splits the Grand Junction block around a
non-Grand-Junction macro zone. Focused macro-flow regression coverage, TypeScript, lint, the complete
Routing Lab focused check set, production build, dependency audit, and diff checks pass. The Product
Owner accepted the local diff and separately approved deployment. Isolated
`propose-manifest-route` version 12 is ACTIVE with JWT verification retained and rejects unsigned
requests with HTTP 401. Signed-in phone acceptance passed when **Replay with approved lessons**
successfully regenerated the completed route. Commit and push remain separately gated.

### Completed Objective — Private Routing Lab Telluride Route Polygon Classification V1

The Product Owner approved the bounded implementation contract on September 2, 2026:
`docs/build-specs/FreightIQRoutingLabTellurideRoutePolygonClassificationV1BuildSpec.md`. This slice
converts the supplied Downtown Telluride, Mountain Village, and Placerville/Sawpit/Wilson Mesa/
Ridgway/Ouray/Log Hill maps into one checksummed polygon artifact. Learned-address and documented
road evidence remain authoritative; polygon classification is attempted only for supported-city
stops that remain unresolved. Every result still requires driver approval. Today’s nine-stop route
is the signed-in acceptance fixture: its four existing proposals must remain unchanged, Placerville
and Ouray should gain polygon proposals, and three Montrose stops must remain unresolved because no
Montrose polygon source exists. Database changes, sequencing, production FreightIQ, commit, and
push remain separately gated. The bounded implementation is complete with one
checksummed 23-polygon artifact and conservative unresolved-stop fallback. Focused Telluride and
unchanged Grand Junction polygon regressions, TypeScript, lint, build, zone learning, taxonomy,
macro-flow, route-reordering, dependency audit, Deno function validation, and diff checks pass. The
existing Vite large-chunk warning remains unchanged. The Product Owner accepted the bounded local
implementation and diff on September 2, 2026. The Product Owner separately approved deployment.
Isolated `classify-route-zones` version 12 is ACTIVE with JWT verification retained and rejects
unsigned requests with HTTP 401. After separate approval, only the preserved route's Zone Review
checkpoint was reset to `draft_setup`; its manifest, setup, and nine stops remain intact, and no
learned evidence existed or was changed. The Product Owner confirmed that signed-in acceptance
passed on September 2, 2026. Separately approved implementation commit `46bfba1` is pushed to
`clean-main`.

### Completed Objective — Private Routing Lab Grand Junction Geocoding and Polygon Classification V1

The Product Owner approved the bounded GJ-first specification on September 1, 2026. Its local
implementation contract is
`docs/build-specs/FreightIQRoutingLabGrandJunctionGeocodingPolygonClassificationV1BuildSpec.md`.
The proposed slice preserves exact and canonical learned evidence as authoritative, geocodes only
unmatched Grand Junction addresses through server-side Mapbox Permanent Geocoding, and uses a
versioned artifact derived from the approved GJ master KMZ to propose Parent and Micro Zones. Every
classification remains driver-reviewed; weak geocodes, boundary cases, overlaps, hierarchy
conflicts, and outside-map addresses remain explicit review work. Telluride polygons, route
sequencing, production FreightIQ, database migrations, and deployment are excluded. The local
implementation is complete and validated. Mapbox Permanent Geocoding billing readiness and the
isolated server-only `MAPBOX_GEOCODING_TOKEN` configuration were verified on September 1, 2026.
The isolated `classify-route-zones` Edge Function version 8 was then deployed and technically
verified with JWT verification retained. Routing Lab production deployment
`dpl_FtkiZSShhAzugSfPYrXd7Qh99sny` is READY and assigned to the production alias. Signed-in
acceptance exposed one bounded address-format defect: manifest addresses beginning with suite text
were rejected before polygon classification even when the physical street address was valid. The
local correction preserves the original manifest value and removes only a leading suite/unit prefix
from the provider query and house-number comparison. Focused DaVita regressions and the complete
local validation pass. The corrected isolated `classify-route-zones` function is active with JWT
verification retained and rejects unsigned requests. A live-provider diagnostic then proved that
the Mapbox account, pay-as-you-go billing, permanent-geocoding request, and Routing Lab token were
valid, while the stored Supabase secret fingerprint did not match that working token. The Product
Owner approved replacement of only `MAPBOX_GEOCODING_TOKEN`; its remote fingerprint now matches the
working token. Repeated signed-in acceptance classified 12 of 13 stops automatically: nine through
the GJ polygons and three through prior learned evidence. The remaining 519 Ligrani Lane stop
correctly stayed unresolved because the `gj-v1` geometry paired River Road with Hole A. The Product
Owner refined the source map so that the same accepted rooftop coordinate now falls under Downtown
/ The Hole and Hole A. A preserved `gj-v1` plus `gj-v2` records that correction, retains the
75-meter boundary-safety flag, excludes three non-polygon map markers, and passes the complete local
Routing Lab validation. The Product Owner approved the isolated server deployment on September 2, 2026. `classify-route-zones` version 11 is active with JWT verification retained and rejects
unsigned requests with HTTP 401. After the approved one-route Zone Review reset, signed-in
acceptance confirmed that 519 Ligrani Lane now classifies as Downtown / The Hole and Hole A under
`gj-v2`. Commit `4d90824` is pushed to `clean-main`, and local and remote were verified synchronized.

### Completed Objective — Private Routing Lab Ridgway Name Normalization

One approved, isolated Routing Lab terminology correction is locally implemented under
`docs/build-specs/FreightIQRoutingLabRidgwayNameNormalizationBuildSpec.md`. The active zone label
`Ridgway — North of Highway 62` is replaced by `Ridgway North`, while the physical boundary remains
documented as Ridgway-address stops north of Highway 62. Historical route state is normalized only
when read, so stored history is not rewritten. The proposal boundary preserves the verified
`Montrose → Ridgway North → Ouray → Ridgway Proper → Log Hill` flow and explicitly prevents the
broader Ridgway geography from collapsing Ouray's operational placement. No persisted Ridgway
parent, polygon runtime use, geocoding, database migration, production FreightIQ change, or
deployment is included. Focused compatibility and macro-flow regressions plus the full required
local Routing Lab validation pass. The Product Owner accepted the local implementation and diff on
September 1, 2026. Edge Function
deployment and Vercel production deployment were separately approved and completed.
`classify-route-zones` version 6 and `propose-manifest-route` version 9 are active with JWT
verification enabled and reject unsigned probes with HTTP 401. Vercel deployment
`dpl_3bL4Nma2RFWXinqmvtRbczVN6vws` is Ready and aliased at
`https://freightiq-routing-lab.vercel.app`; the alias returns HTTP 200, the served bundle contains
the canonical label and deliberate compatibility alias, and the post-deploy error scan is clean.
Signed-in phone acceptance passed on September 1, 2026 when the live Zone Review picker displayed
`Ridgway North` as intended. The Product Owner approved commit and push for closeout.

### Private Routing Lab — Canonical Physical-Address Learning

One approved, isolated Routing Lab improvement is in local implementation under
`docs/build-specs/FreightIQRoutingLabCanonicalAddressLearningBuildSpec.md`. It preserves the current
exact-address key as the first match, adds a separate canonical physical-address fallback for
harmless formatting differences, preserves original manifest address fields, retains collisions as
separate evidence, and returns conflicting canonical Parent or Micro-Zone evidence to driver review.
The isolated Routing Lab database migration and backfill are deployed and verified in project
`bnhtwtcoalfgqtcgxmsh`. All 86 existing evidence rows have canonical keys with zero backfill
mismatches. A follow-up compatibility migration lets the currently deployed website continue saving
its legacy evidence payload while validating canonical keys from the new client.
`classify-route-zones` version 5 is active with JWT verification enabled and an unsigned production
probe returns HTTP 401. `extract-manifest` remains version 1 and `propose-manifest-route` remains
version 8. The implementation commit, push, and isolated Routing Lab Vercel deployment are complete.
Production deployment `dpl_29rwuJbqjkKArAgPxGdzuoDbSeoZ` is Ready at
`https://freightiq-routing-lab.vercel.app`; both the deployment and production alias return HTTP
200, the served bundle contains the canonical-key client path, and the post-deploy error scan is
clean. Signed-in acceptance with a genuinely new Test Route remains pending. Mobile-app changes and
production FreightIQ Supabase changes remain unauthorized.

### Mobile Release Track

The September 2 tester-feedback corrections are accepted in Expo on physical iPhone and Pixel and
committed in `aa2499a`: Navigation Preference alignment, Map Tools and contact-screen theming,
removal of individual-stop report-count badges, and the prominent email-code Spam/Junk reminder.
The next mobile release step is production-profile candidate creation, followed by installed-device
verification. Candidate references and prepared tester notes are in `docs/ReleaseHistory.md` under
September 3. No new build or tester distribution has been performed for this correction set.

#### Previous External Navigation Candidate Work

Apple Maps destination identification is under one focused correction within the completed
Navigation App Choice contract, `docs/build-specs/FreightIQNavigationAppChoiceBuildSpec.md`.
Real-route use showed Apple Maps routing to the correct Mountain Village address while displaying
the broad nearby POI name Telluride Ski Resort, while Google Maps displayed only raw latitude and
longitude. The app now supplies the saved full address through each provider's documented directions
destination parameter for Apple Maps and Google Maps, with exact-coordinate fallback when an address
is unavailable. Waze remains coordinate-based under its documented contract. Focused URL regressions,
the existing route tests, TypeScript, and lint pass with no new errors. Physical-iPhone acceptance
confirmed that Apple Maps identifies both tested Mountain Village destinations by their street
addresses instead of Telluride Ski Resort. Expo-hosted Google Maps testing exposed a false
`canOpenURL` unavailable result before launch; explicit provider navigation now attempts the chosen
app directly and falls back only when the launch itself rejects. Google Maps destination display and
Pixel navigation then passed both affected Mountain Village addresses on physical devices. The
focused correction is accepted across Apple Maps on iPhone and Google Maps on iPhone and Pixel. It
was committed in `e435224`. Replacement iOS build 43 and Android version code 26 were created from
clean pushed commit `b8f4086`; iOS was uploaded to App Store Connect for processing, while Android
submission remains a separate gate. No tester assignment, public release, database, or production-
service change is included.

---

## Previously Completed Objective — Telluride-Area Micro-Zone Learning

Telluride-Area Micro-Zone Learning is production-complete and accepted. Its governing contract is
`docs/build-specs/FreightIQRoutingLabTellurideMicroZoneLearningBuildSpec.md`. The shared Routing Lab
taxonomy now contains all 30 approved Micro Zones: the existing 19 Grand Junction values, eight
Mountain Village values with Ophir first, and three Downtown Telluride values. Lawson Hill / Society
remains its own parent zone. Parent and Micro Zone stay separately reviewed and saved; preferred
sequence remains overridable, and historical parent-only routes remain readable.

Local static checks, frozen fixture and route regressions, clean database replay, 24 focused
database tests, production build, and dependency audit pass. Migration
`20260823233000_extend_telluride_micro_zone_learning.sql` is synchronized with Routing Lab project
`bnhtwtcoalfgqtcgxmsh`. `classify-route-zones` version 4 and `propose-manifest-route` version 7 are
active with JWT verification enabled and return HTTP 401 to unsigned probes. Vercel deployment
`dpl_8r2YFZ3eXYaHZ78XoHAFBwgejpiD` is Ready at
`https://freightiq-routing-lab.vercel.app`. Signed-in phone acceptance passed all Telluride-area
Micro Zone choices, required approval, proposal generation, saved-state recovery, and the focused
non-GJ-first picker ordering correction.

---

## Previously Completed Objective — Route Overview Map V1

Route Overview Map V1 is complete, accepted on physical iPhone and Pixel, and committed to
`clean-main` in `66a9834`. Its governing contract is
`docs/build-specs/FreightIQRouteOverviewMapV1BuildSpec.md`. The Product Owner selected the map-first
Option 1 direction and approved its complete Build Specification on 2026-08-23. Local implementation
is complete: the Route tab now presents numbered upcoming-stop markers, muted completed markers,
fit-to-route framing, a compact next-stop card, and accessible access to the accepted ordered list.
Marker selection reuses the existing Preview Card handoff, and next-stop navigation reuses the
existing provider flow. No route line, optimization, ETA, mileage, new dependency, backend,
production-service, or release change was added. TypeScript, lint, all ten focused route tests, and
local iOS and Android production bundles pass. The Product Owner accepted the physical-iPhone map
presentation on 2026-08-23 and requested one focused interaction cleanup: remove the false drag
handle from the fixed next-stop card, add explicit View Route and Navigate actions, return to the
map through a compact icon-and-label **Map** action in the list header, and remove the two redundant
full-width list controls.
The refined presentation was accepted on physical iPhone. One intermittent unhandled GO_BACK
warning appeared after moving between the route list and map: the Preview Card dismissal path could
request stack history after tab navigation had already removed it. Route-origin previews now return
deterministically to the Route tab, while collection-origin previews use stack history only when it
exists and otherwise return safely to the Map tab. Initial Pixel review found that route marker tracking stopped before the
Android map finished drawing, leaving the route map without markers. Android marker tracking now
remains active until the overview map reports ready and receives a longer final render window;
iPhone behavior is unchanged. The corrected Route map and markers then passed on Pixel, and the
Product Owner rechecked iPhone successfully. Route Overview Map V1 is accepted.

The September 5 interaction follow-up is accepted and committed in `5018117`. Route List and Route
Map stop previews now reopen reliably and return to their originating view with explicit back
labels. The Route Map adds a compact List control; the active Route tab and Next Stop information
return to Route List; Navigate remains the primary action; and the expandable Next Stop card shows
Truck Fit, Delivery Zone, Delivery Type, and Back In, with a single-column large-text layout and a
tappable Delivery Zone. TypeScript and all ten focused route tests passed, and the Product Owner
accepted the focused behavior on physical devices.

Route Builder V1 is complete, accepted on physical iPhone and Pixel, committed, and pushed to
`clean-main` in `8d3280b`. Its governing contract remains
`docs/build-specs/FreightIQRouteBuilderV1BuildSpec.md`. The accepted implementation adds one
account-scoped, device-local Today's Route, preserves direct single-stop navigation, lets drivers
add saved FreightIQ stops, manually reorder and complete them, and launch the next stop through the
existing navigation-app preference. It deliberately excludes optimization, Routing Lab logic,
cloud sync, manifests, sensitive Intel, automatic completion, full-route provider handoff, widgets,
and release changes. Route Builder V1, Route Overview Map V1, and the tappable Delivery Zone status
are included in the current iOS build 42 and Android version code 25 production-profile candidates.

Initial physical-iPhone review passed add-to-route, reorder, complete, and undo behavior. It exposed
a raw-text rendering warning in the persistent route-control label and an overly heavy Preview Card
and route-card action hierarchy. The label warning is corrected, and the separately approved visual
amendment now uses a balanced three-action Preview Card shelf with Driver Reports directly above
it, removes the redundant Delivery Zone detail row, and uses compact route-card actions, an unboxed
drag affordance, a More action, and restrained Clear Route treatment. The revised Preview Card was
accepted on physical iPhone. Route Builder now has a permanent center Route tab between Map and
Profile, with an upcoming-stop badge; the temporary floating map control has been removed. The new
tab was also accepted on physical iPhone. The Product Owner confirmed the full Pixel test flow
passed on 2026-08-23.

Installed-candidate acceptance for FreightIQ 1.0.1 remains a separate release-validation track.
Replacement production-profile candidates were created from clean pushed commit `b8f4086` on
2026-08-26 with the EAS message **External navigation destination fix b8f4086**:

- iOS build 43: EAS build `74e1941e-8cfa-4587-a27f-ba0c73b7785e`
- iOS submission: `82f7cfe6-344f-4cb4-ab5f-a58e7fb73574`
- Android version code 26: EAS build `6b584ea6-61b2-4e54-82aa-d4f1d94635f9`
- Android AAB: `/Users/robbyeickhoff/FreightIQ/Play Store Build Files/FreightIQ-1.0.1-android-v26-b8f4086.aab`
- Android AAB SHA-256: `0d4c07418e21eaefd54f935943a12d92d12b31349033356a93ddf05d896aa4e8`

Both builds finished successfully. The iOS submission uploaded build 43 to App Store Connect, where
Apple processing remains pending; no TestFlight group or public App Review submission was included.
The Android AAB passes ZIP integrity verification and has not been submitted to Google Play.
Installed acceptance, Android submission, tester assignment, and public App Store or Google Play
Production release remain separate gates.

The FreightIQ Recording Demo Environment remains an approved paused build. Its governing contract is
`docs/build-specs/FreightIQRecordingDemoEnvironmentBuildSpec.md`. It runs the actual FreightIQ
development app in Apple's iPhone Simulator against the existing local Supabase stack and adds one
reusable, clearly fictional Canyon Peak Industrial Supply fixture with complete demo Intel and two
fictional Driver Reports. One fictional password-capable account is created through the local Auth
admin API after a local database reset so the real signed-in app flow can be recorded. Recording
mode must be explicitly enabled, is restricted to development builds and loopback-only database
URLs, and fails closed when misconfigured. Production Supabase, production data and users,
credentials, builds, distribution, and release remain unchanged.

---

## Previously Completed Objective — Public Why and FAQ Pages

The public Why I Built FreightIQ and FAQ pages are complete, visually accepted, committed, pushed,
and deployed. Their governing contracts are `docs/build-specs/FreightIQWhyPage.md` and
`docs/build-specs/FreightIQFAQPage.md`. Both live routes and the updated sitemap return successfully,
and Google live tests passed before indexing was requested for the site's eight public pages.

---

## Previously Completed Objective

Privacy Guardrails & Help Center Refresh is implementation-complete and accepted on physical iPhone
and Pixel. Its governing contract is
`docs/build-specs/FreightIQPrivacyGuardrailsHelpCenterBuildSpec.md`. It adds a conservative local
warning before a full shared Driver Report save when explicit wording suggests a gate code,
password, passcode, or contextual access PIN. The driver can review, deliberately share anyway, or
authenticate and append the flagged fields to Locked Personal Intel. Shared fields are cleared only
after the private note saves successfully; all unrelated report edits remain intact. Existing Help
guides are refreshed for City & Driver Search and contribution privacy, with a new Privacy & App
Lock guide. The Additional Driver Intel contact editor also uses compact collapsed contact summaries
that expand individually for editing, while newly added contacts open automatically. No database,
Auth, analytics, website, deployment, distribution, or release change is included. Physical-device
acceptance passed the privacy warning, review, share-anyway, locked-note handoff, Help navigation,
collapsed contact summaries, expand/edit behavior, newly added contact behavior, and shared-versus-
owned report separation on iPhone and Pixel. TypeScript and lint have no errors and only the same 11
pre-existing warnings; focused detector checks and local iOS and Android bundles pass. Commit and
push remain separate approval gates.

---

## Earlier Completed Objective

Locked Personal Intel V1 is implementation-complete and accepted on physical iPhone and Pixel. The governing contract is
`docs/build-specs/FreightIQLockedPersonalIntelV1BuildSpec.md`. It adds one owner-only, stop-specific
note for information such as gate codes, kept completely separate from shared Driver Reports and
all search, attribution, moderation, Founding Driver, recognition, and analytics surfaces.

The approved design uses a dedicated Supabase table with strict owner-only Row Level Security and
requires the accepted native App Lock authentication every time note content is opened. Plaintext
is concealed on exit or backgrounding and is not stored in durable client state. Account deletion
must remove owned notes, and duplicate-stop merging must move an unambiguous owner note or block a
conflict without overwriting or silently deleting content. Client-side encryption and claims of
end-to-end or zero-knowledge protection are excluded from V1. Physical-device acceptance,
candidate builds, distribution, and release remain separate approval gates.

Local implementation is complete. The full database migration chain replays successfully; all 21
focused Locked Personal Intel tests and all 19 existing City & Driver Search regression tests pass;
public/private schema lint reports no errors; TypeScript and lint have no errors and only the same
11 pre-existing warnings; and local iOS and Android production bundles pass. The migration is
applied to production and verified with zero private-note rows, all owner-only policies and
least-privilege grants present, anonymous access denied, authenticated-only merge execution, no
error-level database-advisor findings, and synchronized migration history. The previously
mislabeled City Search migration was reconciled locally to production's existing
`20260812031045` version after its SQL content matched exactly. No stop, report, account, or user
note data changed. Physical iPhone and Pixel acceptance passed note creation, save, concealed
closed state, native biometric reopening, content display, and the protected editor. The Product
Owner accepted the visual presentation and core behavior on both platforms. Candidate builds,
distribution, and release remain separate approval gates.

---

## Earlier Completed Objective

Biometric Access V1 is implementation-complete and accepted in internal development builds on
physical iPhone and Pixel. Its governing contract is
`docs/build-specs/FreightIQBiometricAccessV1BuildSpec.md`. Core opt-in, sign-in enrollment,
cold-launch unlock, Settings controls, timing selection, and disable behavior passed on both
platforms. Existing Supabase authentication remains authoritative; no database, Auth setting,
production data, tester audience, or public-release state changed.

---

## Earlier Completed Objective — City & Driver Search

City & Driver Search V1 is implementation-complete, accepted, committed, and pushed to
`clean-main` in `30a608f`. It is ready to be included in a future production candidate build. No
new TestFlight or Google Play build has been created or distributed for this feature; candidate
creation, installed-build acceptance, distribution, and release remain separately approval-gated.

The approved 227-stop locality mapping and guarded production backfill are complete. Migration
`20260811111436_add_city_driver_search_foundation.sql` now adds the approved locality contract,
driver-confirmed write path, normalized indexes, Telluride–Mountain Village discovery relationship,
and four authenticated, security-invoker city/driver search functions. The focused local pgTAP
suite passes all 18 tests, schema lint reports no errors, and both advisors report no new error-level
finding. The two older local-replay defects were corrected without changing live production state:
fresh environments now skip admin provisioning only when the production admin account is absent,
and an optional Storage-policy comment no longer fails when the migration role does not own the
managed Storage table. A full clean `supabase db reset` now passes. Resetting to the migration before
Phase 2 removes the locality columns and functions, reapplying Phase 2 restores them, and all 18
tests pass again afterward. Phase 2 is locally and production verified. Candidate-build creation,
distribution, and release remain separate approval gates.

The Product Owner upgraded the organization to Pro, and a completed 2026-08-11 physical backup was
verified. The separately approved production schema migration was then applied and verified at
approximately 11:57 UTC. All
four nullable locality columns, four security-invoker search functions, grants, trigger, constraint,
and four indexes passed verification, and existing stop search remained callable. The separately
approved fixed-ID locality backfill was executed at approximately 12:18 UTC as one guarded
transaction. Production retains exactly 227 visible stops; all 227 match the approved city, state,
country, and `reviewed_backfill` source values, with zero null or partial locality tuples. The exact
mapping fingerprint, Telluride and Mountain Village distinction, Saturday Test, Burton exception,
existing authenticated stop search, and new authenticated city search all passed. No application
implementation or deployment was performed.

City & Driver Search Phase 3 is implemented in the existing map search surface. Engaging
search reveals the approved **All**, **Stops**, **Cities**, and **Drivers** scopes; All queries the
existing FreightIQ stop search, structured city search, privacy-safe driver search, and Mapbox
Nearby Places independently and renders only populated groups in the approved order. City and
driver rows show compact authoritative distinct-stop counts. Source failures remain isolated,
stale requests cannot replace newer query or scope state, and Stops or provider-only searches avoid
unneeded requests. The existing FreightIQ stop selection and Mapbox place-selection paths are
unchanged. TypeScript and lint pass with zero errors; lint retains only the same 11 pre-existing
warnings.

City & Driver Search Phases 4 and 5 are implemented through one shared, list-first
collection screen. City rows open authoritative stop collections with compact address, Core Intel,
and visible Driver Report summaries. Driver rows open privacy-safe attributable collections with
city and contribution-type summaries. Both start in List, switch to Map without changing the
result set, fit the collection rather than the driver's GPS position, and open a selected stop
through the existing map Preview Card before returning to the same collection. Loading, empty,
retry, large-list, and accessibility states are included. Representative authenticated production
reads returned three valid Grand Junction rows and three valid driver-contribution rows. TypeScript,
lint, and a local iOS Expo bundle pass; lint retains only the same 11 pre-existing warnings.

Focused physical-iPhone acceptance passed grouped All search, dedicated Stops, Cities, and Drivers
scopes, Grand Junction list and Map collections, Driver list and Map collections, existing Preview
Card selection, collection-preserving return, original query and scope return, and empty results.
Review identified two refinements that were implemented and retested: All now shows at most three
FreightIQ Stop rows before Cities and later groups while the dedicated Stops scope retains the full
bounded list, and compact scope-control spacing keeps Drivers fully visible. TypeScript and lint
still pass with zero errors and only the same 11 pre-existing warnings; the local iOS bundle passes.
The same focused search, City collection, Driver collection, List/Map, Preview Card, and return-flow
acceptance subsequently passed on the physical Pixel. Large-text, VoiceOver, TalkBack, reduced-
motion, and representative regression checks also passed. Regression review then found that City
collection Core Intel counts used legacy stop fields while the existing Preview Card used visible
shared Driver Reports plus the saved Delivery Zone. The correction was implemented through
`20260812031045_align_city_core_intel_with_preview.sql`, expanded the focused pgTAP suite from 18
to 19 passing tests, passed public/private schema lint, and was separately approved, applied, and
verified in production. Alpine Lumber now returns `4/4 Core Intel` with its one visible Driver
Report, matching the Preview Card; the function remains authenticated, security-invoker, bounded,
and block/restriction aware. No stop, report, user, or photo data changed. The complete application,
database correction, test, and documentation scope was committed and pushed in `30a608f`. No
candidate build, distribution, or release was performed.

---

## Completed Build Status

Phase 1 — Inspect and Map — is complete and was approved by the Product Owner on 2026-08-05.
The approved implementation contract reuses existing Auth users, profiles, stops, reports,
timestamps, and ownership; adds a small program-specific audit layer; keeps Supabase as the source
of truth; and divides Phase 2 into focused database units for enrollment/admin authority, meaningful
activity, qualifying-stop review, narrow Delivery Zone contribution, progress/rewards, leaderboard
totals, and profile images.

Phase 2 Unit 1 — Founding Driver admin authority and enrollment foundation — is complete. The
production migrations were applied, verified, and committed to `clean-main` in `c623fef` and
`b4177fd` on 2026-08-05. The Product Owner's existing Gmail FreightIQ account is the sole Founding
Driver admin. Drivers can read only their own enrollment and cannot modify program dates, status,
or reward fields. Rollback testing and live account-isolation testing passed. No drivers were
enrolled, no app or website code changed, and the optimized policy introduced no new security or
performance advisor findings.

Phase 2 Unit 2 — meaningful activity events and active-day calculation — is complete. The
production migrations were applied, verified, and committed to `clean-main` in `139d772` and
`4e7f214` on 2026-08-05. The database records only Stop Intel views, navigation starts, and Intel
contributions for active participants inside their 30-day window; ordinary app opens do not count.
Server-controlled timestamps and America/Denver calendar dates are enforced, repeated
same-action/same-stop activity on the same day collapses to one event, and unique active days are
available through an RLS-protected summary. Nonparticipants receive a harmless no-op. Rollback,
deduplication, date, account-isolation, admin-read, and cleanup tests passed. No drivers were
enrolled, no production activity rows were retained, and no app or website code changed. The
advisor-driven hardening removed the new callable-privileged-function warning and added both
foreign-key indexes; their initial unused-index notices are expected while the activity table is
empty. All remaining security and RLS performance warnings predate this unit.

Phase 2 Unit 3 — qualifying-stop contribution capture and Robby's quick-review workflow — is
complete. Production migration `20260805162610_add_founding_driver_stop_review.sql` was applied,
verified, and committed to `clean-main` in `9a7854b` on 2026-08-05. The database creates at most
one candidate per driver and stop only when a driver's action completes the four existing Core
Intel items: Truck Fit, Delivery Type, Back In, and Delivery Zone. It classifies new stops versus
completed existing stops, retains the completed fields and a small Core Intel snapshot, gives
Robby the four approved review states, returns clarified Intel to Pending after a correction,
prevents self-approval, and counts only `Counts` decisions. A narrow authenticated function lets
an active Founding Driver set a missing Delivery Zone on an existing stop without broader stop-edit
authority. Rollback, live isolation, new-stop, existing-stop, clarification/correction, duplicate,
nonparticipant, review, total, and cleanup tests passed. No drivers were enrolled, no test rows
remain, and no app or website code changed. Advisor scans found no new security warning or
actionable performance finding; initial unused-index notices are expected while the table is empty.

Phase 2 Unit 4 — progress and reward calculation — is complete. Production migration
`20260805164844_add_founding_driver_progress_rewards.sql` was applied, verified, and committed to
`clean-main` in `15c45ca` on 2026-08-05. The security-invoker progress view calculates live
active-day and approved qualifying-stop totals only inside each enrollment's program window,
remaining progress toward 10 active days, 10 stops, and 20 stops, $25 base eligibility, the
additional $15 bonus eligibility, and a maximum earned reward of $40. Qualification confirmation,
permanent status, payment status, and payment remain under Robby's control. Rollback and live
threshold, date-window, driver-privacy, nonparticipant, admin-visibility, and cleanup tests passed.
No drivers were enrolled, no test data remain, and no app or website code changed. Advisor scans
found no new Unit 4 security or performance finding; only the already-tracked project warnings and
expected unused-index notices remain.

Phase 2 Unit 5 — safe leaderboard totals — is complete. Production migrations
`20260805185917_add_founding_driver_leaderboard.sql` and
`20260805190119_harden_founding_driver_leaderboard.sql` were applied and verified on 2026-08-05.
The live leaderboard ranks participating drivers by approved qualifying stops, keeps tied drivers
tied, shows active days alongside each total, and exposes only rank, username, qualifying-stop
total, active-day total, and permanent Founding Driver recognition. Participating drivers and the
Founding Driver admin can view the same safe leaderboard; nonparticipants receive no rows. The
advisor-identified callable privileged function was removed from the exposed public API by using a
caller-level public wrapper over the locked private implementation. Rollback, live ranking, tie,
recognition, participant/admin access, nonparticipant, output-privacy, function-grant, hardening,
and cleanup tests passed. No drivers were enrolled, no test data remain, and no app or website code
changed. Advisor scans found no new Unit 5 security or performance finding; only the already-tracked
project warnings and expected unused-index notices remain.

Phase 2 Unit 6 — Founding Driver profile-image foundation — is complete. Production migration
`20260805193828_add_founding_driver_profile_images.sql` was applied, verified, and committed to
`clean-main` on 2026-08-05. The existing profile now has one optional fixed image path, and the
private `profile-images` bucket accepts only JPEG, PNG, and WebP images up to 5 MB. Enrolled
drivers can upload, replace, and remove only their own `{user-id}/profile` object. Active
participants and the Founding Driver admin can retrieve or sign authorized images, while bucket
listing, nonparticipant access, invalid paths, and cross-owner management are blocked. Robby's
admin account is authorized to remove an image through the Storage API without broader profile-edit
authority. Rollback and live ownership, retrieval, signing, replacement, path, listing, privacy,
moderation-policy, bucket-restriction, and cleanup checks passed. No driver was enrolled, no image
was uploaded, no test metadata remains, and no app or website interface changed. Advisor scans
found no new Unit 6 security or performance finding; only the already-tracked project warnings and
expected unused-index notices remain.

Phase 3 — Mobile Activity Capture — is implemented and accepted on 2026-08-06. The mobile app now
records Stop Intel views, successful navigation starts, and successful Intel contributions through
the already-live meaningful-activity function without blocking ordinary FreightIQ behavior.
Navigation attempts that do not open a provider and unsaved external search results do not create
activity. Delivery Zone saves use the narrow Founding Driver function for an active participant
completing a missing zone on an existing stop, then preserve the normal owner-only save path for
drivers outside the program. The existing report and Delivery Zone triggers remain responsible for
creating one reviewable qualifying-stop candidate and preventing duplicate stop credit.

TypeScript and lint completed with no errors; lint retained only the 11 pre-existing warnings on
untouched lines. Focused Expo Go acceptance passed on physical iPhone and Pixel. A nonparticipant
retained normal Stop Intel and navigation behavior. A controlled temporary participant produced
exactly one event for each approved activity type on a stop in one day, one active day, one
`completed_existing_stop` candidate, and one `new_stop` candidate with the expected four-field Core
Intel snapshots. Reopening and resaving unchanged Intel did not duplicate the event or candidate.
The active participant could set a missing Delivery Zone on a stop owned by another user without
receiving broader edit authority. The Pixel repeated the approved event, Delivery Zone, and
existing-stop path successfully. All temporary enrollments, stops, reports, activity events, and
contribution candidates were removed after verification; the controlled Auth account and profile
were preserved. No website, schema, Auth setting, build, distribution, deployment, or release
change was made.

Phase 4 — Robby's Admin Dashboard — is implemented and accepted on 2026-08-06. Live
migration `20260806111946_add_founding_driver_admin_access.sql` exposes only a caller-level boolean
admin check over the existing private admin authority; anonymous execution is denied, the existing
admin returns true, and a normal authenticated account returns false. The existing Next.js website
now has Supabase cookie-backed server sessions, a private admin sign-in, protected server-rendered
admin data, and server-authorized actions for enrollment, contribution review, date extension,
program status, qualification, payment preference, and final reward delivery. Each mutation
revalidates the caller as the Founding Driver admin and remains subject to the existing Row Level
Security policies. The dashboard uses the production FreightIQ Sunrise presentation and keeps the
admin route out of public navigation.

Browser acceptance passed existing-account sign-in, unauthorized-route redirection, sign-out, the
empty operating view, a controlled 30-day enrollment, live overview totals, clarification and
counted review decisions, a case-by-case date extension, 10-active-day/10-stop qualification,
permanent Founding Driver recognition without prematurely closing Active status, private payment
preference, rejection of premature final payment, Qualified status, and final Paid recording with
a server timestamp. Supabase verification confirmed each transition. All temporary enrollment,
activity, contribution, report, and stop data were removed; the controlled Auth account and profile
were preserved, and all program tables returned to zero rows. Website lint, TypeScript, the
production build, the unauthenticated-route smoke test, and the production dependency audit passed.
The website framework was updated from Next.js 16.2.4 to the current secure 16.3.0 release after the
dependency audit identified published framework and transitive production advisories. Website
source was committed and pushed in `6aaf868`. The existing Vercel Git integration automatically
created ready Production deployment `dpl_7hMvbWkdsAz86GzVGWBJBrFReThu` from that commit. No
real-driver enrollment, Auth-setting change, app distribution, or public app release was performed.

Phase 5 — Founding Driver Portal — is implemented and accepted on 2026-08-06. The existing Next.js
website now has a protected Founding Driver sign-in and driver dashboard for active, qualified, or
completed program participants. The dashboard shows the driver's program day and date window,
progress, reward and milestone status, contribution review state and notes, and the privacy-safe
leaderboard. Nonparticipants are signed out with the approved enrollment message, while the shared
sign-in continues to route the Founding Driver admin to the protected admin dashboard.

Drivers can optionally upload, replace, and remove a private JPEG, PNG, or WebP profile image up to
5 MB; the FreightIQ logo remains the default. First-upload acceptance exposed that Storage's
`INSERT ... RETURNING` flow also requires the new object to pass SELECT RLS. Production migration
`20260807041548_allow_initial_founding_driver_profile_image_upload.sql` now grants that metadata
access only for an enrolled driver's own fixed `{user-id}/profile` path and preserves the existing
operation-scoped participant and admin reads. Upload, replacement, removal, private retrieval,
nonparticipant rejection, signed-out redirects, TypeScript, lint, production build, dependency
audit, and advisor checks passed. The controlled Test Robby enrollment, image reference, and stored
object were removed after acceptance; the Auth account and profile were preserved. No website
deployment was manually initiated, but the existing Vercel Git integration automatically created
ready Production deployment `dpl_4ZyGWgg4GHo1LFyhJTAJ6j9Rj5Ze` from portal commit `c96ad46`.
No real-driver enrollment, Auth-setting change, app distribution, or public app release was
performed.

Phase 6 — End-to-End Verification — is complete and accepted on 2026-08-07. A controlled Test
Robby enrollment passed nonparticipant rejection, enrollment and Day 1, meaningful activity and
same-day deduplication, new-stop and completed-existing-stop candidates, clarification and
correction, counted review, duplicate-stop prevention, 9/9 below-threshold behavior, the 10/10 $25
qualification reward, the 10/19 bonus boundary, the 10/20 $40 maximum reward, admin qualification,
permanent Founding Driver recognition, final Paid recording, and driver/admin privacy isolation.
The driver website, admin dashboard, mobile app, and live Supabase totals agreed at every verified
checkpoint.

Physical-iPhone testing exposed and accepted three focused corrections. The website sign-in now
has an accessible password visibility control. FreightIQ search results now open the selected stop
directly, dismiss the keyboard reliably, and bound Preview Card cache/report loading so the card
cannot remain on `Checking…` indefinitely. The Intel Page now prefills existing shared Core Intel,
keeps another driver's unchanged values out of the current driver's report payload, and no longer
labels shared values as unsaved personal changes. Mobile TypeScript and lint passed with only the
same 11 pre-existing warnings. Website lint, TypeScript, and the production build passed. Supabase
advisors reported no new Phase 6 finding. All temporary enrollments, activity events,
contributions, reports, and 20 Phase 6 stops were removed; the Test Robby Auth account and profile
were preserved. The website password-visibility correction was pushed in `8cfea03`, and the
existing Vercel Git integration automatically created ready Production deployment
`dpl_RCZ5r8rZBsUMKEfsmbcd8YExLTs8` from that commit. No real-driver enrollment, Auth-setting
change, broader app distribution, or public app release was performed.

Phase 7 — Driver #1 Launch Readiness — was approved for implementation on 2026-08-08. The mobile
TypeScript check, website lint, website production build, and mobile lint all passed; mobile lint
retains only the same 11 pre-existing warnings already accepted in Phases 3 and 6. The current
Supabase changelog was reviewed for relevant breaking changes, and none invalidates the approved
Founding Driver implementation. The upcoming Data API default-grant enforcement is already met by
the program migrations' explicit table, view, and function grants.

`docs/operations/FoundingDriverLaunchRunbook.md` now defines the launch gates, in-person
walkthrough, enrollment and Day 1 checks, normal review and reward routine, stop conditions, and a
website-unavailable fallback. The fallback uses the same protected website locally against
production Supabase; if both hosted and local admin surfaces are unavailable, mobile contribution
capture continues while program-changing admin actions pause. Direct Table Editor and ad-hoc SQL
mutations are explicitly excluded from fallback operation. No application code, schema, production
data, Auth setting, deployment, distribution, or release state changed during this readiness unit.

The Product Owner approved the Founding Drivers public website amendment on 2026-08-08 after the
launch-gate review identified that the existing protected dashboard had no normal public entry point
and Program V0 explicitly excluded public recruitment. The approved amendment adds a public
`/founding-drivers-program` explanation page, visible website navigation, Member Sign In, and a
manual Request to Join flow that distinguishes Founding Driver interest from general Early Access.
It does not authorize automatic account creation, enrollment, a 30-day clock, deployment, live form
submission, or real-driver participation. Driver #1 enrollment remains paused.

The amendment implementation passed local website lint, TypeScript, production build, and visual
acceptance on 2026-08-08. The approved production migration
`20260808170330_add_founding_driver_request_type.sql` was applied and verified, preserving all 24
existing requests as `early_access` while adding the constrained `founding_driver` request type and
column-limited anonymous insert permission. Reconciled `notify-early-access` function version 7 is
active and distinguishes the two request categories. Supabase advisors reported no new amendment
warning. The backend source and active-build record were committed and pushed in `cc2a9be`; the
website was committed and pushed in `782602a`. The existing Vercel Git integration automatically
created ready Production deployment `dpl_FnF9AvWjA9zRyzNa3UnYe1LFt7G6` from the website commit.
Automated production checks confirmed the public page, navigation, Member Sign In route, and
general Early Access page with no build or runtime errors. No live request was submitted, no
applicant was enrolled, and Driver #1 remains paused pending production acceptance. Product Owner
production acceptance then passed the public page and controlled Request to Join flow. The request
was stored as `founding_driver`, displayed the approved success state, and sent the clearly labeled
`New FreightIQ Founding Drivers Program Request` notification. The controlled request row was
deleted after approval; all 24 existing `early_access` rows remain and no Founding Driver test
request remains. The amended public-website launch gate is complete without creating an account,
enrollment, or 30-day clock.

The Product Owner separately approved current candidate creation and private tester distribution
on 2026-08-08. The initial candidates were built from clean, pushed commit `2765f0d` with FreightIQ
version 1.0.1:

- iOS build 36 (`d6b12a51-ac4a-422b-862e-35e71a40629a`) completed successfully and was scheduled
  through EAS submission `2279ecba-06c6-481b-9ef2-deec14769473` for the existing internal
  TestFlight group. App Store Connect processed the build, TestFlight offered it as an update, and
  the Product Owner installed it on the physical iPhone. Acceptance passed launch and sign-in, map
  loading, search-result selection and keyboard dismissal, Preview Card hydration, Intel Page and
  Preview Card consistency, repeated stop opening, and session recovery after a full app close.
- Android version code 18 (`d0ffec5d-46e4-4072-8ec4-09279c7e4fc9`) completed successfully. Its
  signed 70 MB AAB was verified as a ZIP-format Android App Bundle with SHA-256
  `e50ad8597e9de33eef24979f0c27e959b78b4a212fa87d07fae0d595c5bb6578`. The Product Owner
  manually uploaded it to the existing Google Play Closed testing — Alpha track, and Google Play
  accepted the release for review. Physical-Pixel acceptance passed the functional smoke test but
  exposed a missing Profile tab icon specific to Android, so version code 18 was not accepted.

The missing icon was traced to the absent Android fallback mapping for the iOS `person.fill`
symbol. The approved one-line correction mapped it to Material Icons' `person`, passed TypeScript
and lint with zero errors and the same 11 accepted warnings, and was committed in `9d1bd17`.
Android version code 19 (`01343921-9bc5-4ff7-aa29-0f24a86cd614`) was built from that clean, pushed
commit. Its verified 70 MB AAB has SHA-256
`d41bb8f36180e7471085e7959ac2e42c16d4ce3e91888c282e4bf8205ca12f22`. The Product Owner uploaded
it to Google Play Closed testing — Alpha, installed the reviewed update on the physical Pixel, and
confirmed the Profile icon in inactive and selected states, Profile navigation, map search and
keyboard dismissal, Preview Card hydration, and session recovery after a full app close. Version
code 19 is the accepted Android candidate and was not promoted to Production.

No public app release, broader tester expansion, real-driver enrollment, production Auth change,
or production-data change occurred during the candidate-build units. The website was already live
through its automatic Git deployment.

The Phase 7 deployment-state reconciliation was completed on 2026-08-08 after direct Vercel
inspection showed that the approved website pushes had automatically deployed from `main`, contrary
to the earlier operating-state record. Production currently serves website commit `8cfea03` through
ready deployment `dpl_RCZ5r8rZBsUMKEfsmbcd8YExLTs8` on `freightiqapp.com`. The Founding Driver
sign-in route returns successfully, signed-out driver and admin requests redirect to that protected
sign-in route, no Vercel runtime errors were reported for the inspected 24-hour period, and a ready
rollback candidate exists. Reconciliation was read-only and caused no deployment or configuration
change.

Authenticated production-website acceptance passed on 2026-08-08. Production correctly rejected
the non-enrolled Test Robby account, allowed Robby's administrator account to open the dashboard,
and loaded the driver list, program statistics, and driver controls without error. After separate
Product Owner approval, Test Robby was temporarily enrolled, successfully opened the enrolled
driver dashboard, and was then changed to Withdrawn. A final sign-in attempt again returned the
expected not-enrolled message, confirming that no active test enrollment remained.

The focused duplicate-username cleanup was completed and committed to `clean-main` in
`225c412` on 2026-08-05. Both profile save paths trim usernames and show the approved friendly
duplicate message, and the matching repository migration preserves case-insensitive,
space-normalized uniqueness.

The approved Pre-Build Security Remediation was implemented and applied to production on
2026-08-02. Stop updates now require ownership or trusted-editor status; the Product Owner's
original account is the single initial trusted editor. Anonymous access to business contact and
check-in fields is closed, Early Access submissions are limited to applicant-controlled fields,
obsolete token-bearing Auth URL handling is removed, and the legacy entrance-photo bucket is
private with no app-user object policies. All seven archived objects and five stop references were
preserved. Database role tests, permission checks, mobile lint, website lint, and the website
production build passed. Focused physical-iPhone acceptance also passed. The website hardening was
committed and pushed in `be5836a`; the outer remediation was committed and pushed in `ae21a5b`.

The 2026-08-03 focused search correction is implemented locally and verified in production.
The first approved production migration exposed an ambiguous `id` reference during its first live
verification call and was immediately rolled back through a forward-only restoration migration.
The previous search function, security settings, execution grants, and nearby search behavior were
verified after restoration. The corrected forward migration qualifies both candidate ID sources and
is now live. Grand Junction searches returned Isun Skincare and Ridgway Animal Hospital; the
Ridgway `test` search returned all matching Grand Junction test stops; and nearby `ridgway` ordering
preserved Ridgway State Park. The function remains stable, security invoker, fixed to an empty
search path, and executable by the intended roles. Timed verification completed in roughly 47–115
milliseconds with cached reads and no writes. Advisors reported only the already-tracked security
and RLS performance notices. The app-side correction routes reconciled existing stops through the
direct FreightIQ selection path, loads report-backed core intel explicitly by stop ID, merges report
summaries rather than replacing the complete map cache, and shows an unresolved state rather than
false missing intel. Physical-iPhone acceptance passed direct FreightIQ selection, Mapbox-to-
FreightIQ reconciliation, distant name discovery, nearby ordering, new-place separation, and
Preview Card hydration. The distant Florida `test` result was confirmed as a legitimate FreightIQ
stop created by the Product Owner, not a search defect. Docker remains unavailable for a local
Supabase reset. The same focused acceptance matrix subsequently passed on the physical Pixel.

Authentication V2 is implemented, accepted locally, committed in `1a35d08`, and pushed to
`clean-main` on 2026-08-02. The completed work includes the central session gate, password-first
sign-in, confirmed-email account creation, in-app signup and recovery codes, temporary login-code
fallback, V2 onboarding handoff, approved Supabase authentication configuration, branded email
templates, and the password-changed notification. The working Resend SMTP configuration was
preserved.

The Product Owner's existing account completed password migration with the same Driver Profile,
201 reports, 7 votes, and 205 owned stops preserved. Session persistence, logout, rejection of the
former password, returning sign-in with the new password, used-code rejection, and full app close
and reopen passed on physical iPhone. A controlled new account completed confirmation, Driver
Profile and Tractor Type setup, welcome handoff, logout, and returning sign-in before its verified
test-only Auth and profile data were deleted. The Product Owner then restored the original account
successfully. Temporary LAN-specific Expo Go redirects were removed; only `mfi://auth` and
`mfi://update-password` remain in the production allow list.

The duplicate-existing-email edge case discovered during candidate validation was corrected and
accepted on 2026-08-03. FreightIQ now detects Supabase's confirmed-account duplicate response,
skips the invalid signup-code path, and opens Account Recovery with the existing email prefilled.
The Sign In, login-code, and password-recovery action hierarchy was polished without changing Auth
provider behavior. The focused duplicate-account route, return to Sign In, existing-password sign
in, and updated Auth presentation passed in Expo Go on physical iPhone and Pixel. The correction
was committed and pushed in `94f5863`.

The two reported website component-import errors were confirmed to be false cross-project errors:
the separate nested website repository passed its own TypeScript and lint checks, while the outer
mobile TypeScript project was incorrectly compiling it with the mobile `@/*` alias. The mobile
configuration now excludes `freightiq-site`, matching the existing `routing-lab` project boundary.
Repository-wide mobile TypeScript verification passes with no errors; focused website TypeScript
and lint checks also pass. The configuration correction and reconciled release documentation were
committed and pushed in `8e4afec`.

Personal standalone iPhone, Pixel, broader accessibility, and focused edge-case validation are now
complete. New-tester validation remains a separate release gate and does not reopen the accepted
implementation as active development.

The following focused workstreams were accepted on iPhone and Pixel, committed separately, and
pushed to `clean-main` on 2026-08-01:

- `0f2002d` — Location-aware Search Relevance
- `013225b` — Stop Preview Card return reliability
- `74fc484` — Driver Reports Preview Card presentation
- `e3a16fa` — Navigation App Choice
- `b9432fd` — Structured Contact / Check-In

The local branch and `origin/clean-main` matched at the start of this objective. Authentication V2
has now passed focused physical-iPhone acceptance, and the Product Owner approved its commit and
push on 2026-08-02. Installed-build validation remains separately gated.

Search Relevance and Structured Contact / Check-In include separately approved production database
migrations that were applied and verified. No EAS build, TestFlight or Google Play distribution,
deployment, or release was performed for this completed tranche.

The approved candidate builds were created and submitted on 2026-08-03:

- iOS build 34 (`092251f2-8b55-49bc-ba98-9cac72372168`) was submitted to TestFlight
  (`3ded67aa-f3af-4bee-adf4-3b3ab6c36568`) and is available to the internal Team (Expo) group.
- Android version code 16 / version 1.0.1 (`424f607a-160e-4648-9dc8-7658b83160db`) was downloaded
  from EAS and manually uploaded to the existing Google Play Closed testing – Alpha track. The
  release was submitted at 100% of that closed-test audience and is currently in Google Play review
  after its automated checks. It is not a Production-track or public release.

Google Play submission remains a manual Play Console workflow. EAS automated Android submission
is not configured because no Google service-account JSON key is assigned. The unused service
account created during the investigation has no JSON key and remains a separately approved cleanup
item; it is not part of the release path.

Build 34 and version code 16 remain valid records of the first candidate submission, but they
predate `94f5863` and are superseded for final acceptance. Do not use them to complete the remaining
release gates or expand distribution.

The Product Owner approved replacement candidate creation and tester-channel submission on
2026-08-03. Both replacements were built from clean commit `71bbe1b` with version 1.0.1:

- iOS build 35 (`1979b739-f72c-4984-a28d-4b138b514e40`) finished successfully and was uploaded to
  App Store Connect through submission `e17d4b10-ecfe-4a12-bc86-7529650084b7`. Apple accepted and
  processed the upload for TestFlight. It was not submitted for App Review or public release.
- Android version code 17 (`ad2d2820-97a6-4e87-83a6-76e1c58a4775`) finished successfully. Its
  signed AAB was downloaded and verified as a 70 MB ZIP-format Android App Bundle with SHA-256
  `7543cec4bc1371448d2fcefbd5006d6b9579aae684faae078f94e1fb464b9f62`. The Product Owner manually
  uploaded it to the existing Google Play Closed testing – Alpha track with version code 16 excluded.
  Google Play accepted the closed-test release for the full Alpha audience. It was not uploaded or
  promoted to another track.

On 2026-08-04, both replacements became available and were installed on the Product Owner's
physical iPhone and Pixel. Personal acceptance passed cold launch, session persistence, logout and
returning sign-in, password sign-in, email-code fallback, password recovery, duplicate-existing-
email recovery handoff, profile and contribution preservation, Search Relevance, Preview Card
hydration, native Navigation App Choice and preference persistence, offline sign-in recovery,
Light/Dark/System appearance, maximum text size, VoiceOver, TalkBack, and reduced-motion behavior.
The standalone search checks resolved Isun Skincare and Ridgway Animal Hospital as their existing
FreightIQ stops, hydrated their existing Intel, and cleared changed queries without stale results.

One Pixel Back gesture returned to Authentication immediately after the first password sign-in.
The session remained valid, and the behavior did not recur after cold launch, password sign-in, or
email-code sign-in; subsequent Back gestures minimized the app as expected. Treat this as a
non-reproduced observation to monitor rather than a confirmed defect. No profile, contribution, or
session data was lost.

### 2026-08-08–09 Weekend Build Closeout

The weekend completed four related product and readiness units. Founding Driver launch readiness
gained its controlled operating runbook, accepted private iPhone and Android candidates, and a
public website amendment with program explanation, Member Sign In, and manual Request to Join. The
Referral Program V1 then shipped across Supabase, mobile, and website with unique codes, QR and share
links, verified account association, progress, protected admin review, qualification, two $5 reward
records, and Paid tracking. Its full controlled acceptance passed without leaving test program data.

Stop Intel Contact / Check-In was amended to support multiple named contacts with typed phone
numbers while preserving the five-number report limit and legacy compatibility. The structure,
persistence, report grouping, call/message actions, editing, and deletion passed on physical iPhone
and Pixel.

The App Store Trust & Safety build added native Contact Support, Privacy Policy, Community
Guidelines, Blocked Contributors, report/block actions, moderator tooling, and permanent in-app
account deletion. The public support, privacy, deletion, and Community Guidelines pages are live;
the protected moderation queue, three production migrations, and authenticated deletion function
are deployed. Reporting, duplicate handling, blocking, unblocking, moderator resolution, and both
empty-account and contributed-data deletion scenarios passed. Hosted verification confirmed that
user-linked data was removed while approved neutral stop facts remained de-identified.

Physical testing exposed and resolved the Android Profile icon fallback, referral verification and
incoming-link handoff defects, a tab-navigation regression, report/block permission mismatches,
Support and Guidelines card spacing, iPhone and Android keyboard obstruction, and a false Driver
Reports empty state during loading. TypeScript and focused mobile lint pass with zero errors and the
same 11 pre-existing warnings.

---

## Remaining Release Gates

- Complete focused installed acceptance of iOS build 40 and Android version code 24, including the
  new external links, stale-session recovery, City & Driver Search, biometrics, referral handoff,
  and representative core regression checks.
- Verify the corrected Android launcher assets in installed Android version code 24.
- Validate Authentication V2, onboarding, Help Center effectiveness, and normal app use with a
  small new-tester group before any broader tester expansion.
- Continue monitoring Android Back behavior for recurrence; the single 2026-08-04 Authentication
  return was not reproduced in controlled password, email-code, cold-start, or root-Back checks.
- Complete broader large-text, VoiceOver, and TalkBack acceptance before any public-store
  submission.
- Obtain separate Product Owner approval before changing TestFlight groups, the Google Play closed-
  test audience, or any broader distribution state.

---

## Referral Program V1 — Accepted

The Product Owner approved Referral Program V1 for every FreightIQ user on 2026-08-08. The live
database now assigns each user a unique referral code, captures that code only during new-account
creation, tracks the 30-day 5-active-day / 5-approved-stop requirement, and creates two $5 rewards
after admin qualification. Controlled rollback tests verified qualification, rewards, privacy, and
the narrow Delivery Zone contribution path without leaving test records in Production.

The mobile app now provides a Refer a Driver screen with a scannable QR code and matching share
link, accepts and validates a referral code during account creation, and shows referral progress.
The website resolves `/join/{code}` invitation pages, and the existing admin area includes detailed
stop review, qualification, and payment controls.

The Product Owner completed the referral acceptance test on 2026-08-08. The QR invitation, new-
account association, referrer progress, accelerated 5-day and 5-stop progress, admin review,
qualification, both $5 rewards, and Paid recording all passed. The test also exposed and resolved
the missing post-verification referral handoff and a startup-routing regression. All temporary
activity, contributions, and rewards were removed after acceptance. Automated type, lint,
production-build, database, and security-advisor checks pass. The installed-app **Open in
FreightIQ** handoff remains pending verification during the next normal TestFlight build; no
special build is required solely for that check.

---

## Open Findings Outside the Completed Scope

- Graceful recovery from an invalid persisted Supabase refresh token is implemented. Physical
  testing on 2026-08-23 reproduced an Expo development error overlay before the existing recovery
  returned the app to a signed-out state. A narrow local patch now preserves Supabase's automatic
  invalid-session removal while suppressing that already-handled startup error, matching the newer
  Supabase Auth client behavior without a broader pre-release dependency upgrade. A simulated stale
  session cleared locally with no console error; patch replay, TypeScript, lint, and local iOS and
  Android production bundles pass. Expo then launched without errors on both physical phones. The
  correction is included in iOS build 40 and Android version code 24; installed-candidate recovery
  acceptance remains open.
- The focused place-search provider review remains open before any Mapbox replacement decision.
- The pre-existing `public.rls_auto_enable()` execution warning, unavailable-on-Free leaked-password
  protection, older RLS initialization-plan performance warnings, and API-key review remain
  separate security workstreams.

---

## Not Changing Without Separate Approval

- Supabase schema, policies, functions, or production data
- Authentication provider, password, rate-limit, email, or security settings
- Email-provider, SMTP, DNS, mobile redirect, or credential configuration
- EAS, TestFlight, Google Play, deployment, or release state

---

## September 5 review follow-up — historical pre-acceptance record

Implemented the three approved review fixes:

- Regular map refreshes Operations every 60 seconds while focused/active, including when the first response has no pins. Current prompts expire locally; refreshed reports update/remove visible prompts without reopening dismissed reports. Focus cleanup stops polling and location subscriptions.
- Operations map refreshes pins/cards every 60 seconds and removes expired pins/cards locally. Its reporting control uses the same posting-access RPC as the board.
- Possibly-cleared reports now transition to expired in My Updates and generate the expiration notice; resolved/removed labels retain precedence.

Changed files in this follow-up: `app/(tabs)/(map)/index.tsx`, `app/(tabs)/(map)/operations-map.tsx`, `utils/operations-board.ts`, `tests/operations-board.test.ts`, and this document. At this checkpoint, all remained uncommitted within the existing Operations candidate; the accepted-candidate record below supersedes that state.

Validation: 34 automated tests pass, including the possibly-cleared expiration regression. Lint reports no errors and the four existing stop.tsx warnings. Focused device acceptance still required for refresh without navigation and non-contributor map controls.

Website approval package remains four existing files in `freightiq-site`: `app/privacy/page.tsx`, `app/community-guidelines/page.tsx`, `app/founding-drivers/admin/moderation/page.tsx`, and `lib/moderation/types.ts`. These add Operations disclosures, contribution guidance, and moderation labels/types. Website build/lint passed during review; public live pages still have older wording. Authenticated live moderation is not verified. No website edits, publication, database changes, or releases performed in this follow-up.

## September 5 return-to-app follow-up

Device observations: non-contributor map reporting control hidden (passed); new nearby hazard prompt appeared on Pixel in about 30 seconds without navigation (passed); resolving it on iPhone removed the Pixel prompt in about 30 seconds (passed). A second test entered possibly-cleared status and sent the author notice. With explicit approval, only test report `eec1168d-3adc-474d-9820-db76af8b4f7b` had expiration shortened to `2026-09-05T14:26:02.849426Z`. It left Active Conditions but retained the possibly-cleared history label until reload; user had switched apps. Expired label after reload is accepted; automatic return-to-app behavior is not yet accepted.

Inspection found board polling/focus refresh without an AppState resume handler. Updated `app/(tabs)/(map)/operations.tsx` to refresh on foreground return, pause polling in background, and invalidate background/outdated focus requests before status notices/snapshot consumption. This document is the only other file changed in this follow-up. TypeScript and 34 automated tests pass; lint has no errors and the same four existing stop.tsx warnings. At this checkpoint, physical return-to-app expiration and commit remained pending; the accepted-candidate record below supersedes that state. No additional database or deployment actions were taken in this follow-up.

## September 5 accepted candidate and publishing approval

The return-to-app test passed: report `924dadaa-71e5-4f80-896f-644cf7c93880` (Background expiration test) was possibly cleared, then expired at `2026-09-05T14:49:03.195067Z` while FreightIQ was backgrounded. On returning without reload, the iPhone showed the expiration notice and Expired history label. This supersedes the pending follow-up acceptance above. All three review fixes now have device confirmation.

The Product Owner approved the mobile commit and website deployment package. Website commit `61545d3` (four policy/moderation files) was pushed to `main`; its automatic production deployment `dpl_Gogt5Jpuu5HBjmMUvywecZNqKhzc` is READY and aliased to `freightiqapp.com`. Live privacy and community-guidelines pages contain the new Operations wording. Previous production deployment `dpl_G49TCks3kQD7d3rMJHCWbnKKsbrq` remains the rollback reference. The reviewed Operations implementation was committed in `7d6e9c7`; the accepted Route Map interaction follow-up was committed in `5018117`. Both are pushed on synchronized `clean-main`.

Production candidates were then created from `5018117`: iOS version 1.0.1 build 47 completed and
was uploaded to App Store Connect, and Android version 1.0.1 code 29 completed as a verified AAB.
The Product Owner subsequently assigned the iOS candidate to the intended TestFlight groups and
uploaded the Android candidate to Google Play Closed testing — Alpha. Installed-candidate results,
current platform review state, broader distribution, and public release were initially recorded as
separate gates. On September 7, 2026, the Product Owner confirmed both candidates were installed and
accepted on the physical iPhone and Pixel. Current platform review state, broader distribution, and
public release remain separately gated and are not inferred here.

## Next Safe Step

Finish the approved manifest/search/map commit on clean-main, then create and install standalone
local Release Dev builds on the owner’s connected iPhone and Pixel. Verify cold launch without
Metro, owner manifest access, retained route, map/Intel/DZ/3D and navigation before Monday field use.
No public or wider tester distribution. Automatic sequencing with applicable reviewed Routing Lab
lessons is the next separately specified development slice after intake packaging.

### November 30 — final iPhone90 console verification

After owner restored the signed-in browser session, verified Apple build
3862ccb6-95be-4028-89b6-dc3aa70239a6,1.0.2(90): exactly one group, Team(Expo),
Internal,1 tester; Individual Testers0 and no external group attached. What to Test notes saved
and persisted after page reload, covering manifest/matching/private residences, map/Intel/DZ/3D,
route retention and navigation; explicitly states manifest order and no automatic sequencing/learning.
No audience changes or new binary upload. This supersedes the pending Apple audit/notes receipt above.

**November30 — missing Clark’s Market investigation (read-only):** current saved records show
BCC Construction at700WColorado, Telluride and Clark’s Market in Norwood, but no Telluride Clark’s
record in name/address/nearby searches, including removed records. Available lifecycle history has
no corresponding creation/deletion/merge event; earliest events are October10, so this cannot
prove whether an older record existed. No records changed. Separate follow-up for owner review:
map creation caches/displays the pin before server confirmation and still opens it after a sync
error; this can make a local-only pin appear saved. Cause of the reported Clark’s case is unproven.

**November30 — save-reliability investigation (behavior at investigation time):** current map
creation writes the pin to state and both local caches before awaiting server creation. Server errors
show Stop sync error, but execution still closes the form and opens the stop. There is no pending
creation queue or retry of these cached pins in the inspected creation/load paths. Show Stops
replaces visible pins with cloud results, so a local-only pin can disappear from that view while
remaining in local cache. The September24 revision ee85b5e already had this sequence; thrown
network errors there were only logged, while returned server errors showed an alert. This is a
confirmed pre-October10 failure path, not proof of Clark’s particular history.
The initial keep-form-open suggestion was rejected by the owner. The approved approach below
supersedes it: durable local capture, close normally, visible pending status and automatic retry.
Recovery of any pre-existing local-only pin requires inspecting that phone’s retained cache; current
cloud results cannot recover data never received. No device cache was read or modified in this check.

### November30 — offline creation and shared-stop edits (approved; implemented locally)

Owner approves durable local capture and automatic upload for new stops and edits. New creation,
business name/address, own Driver Intel/core Intel, Delivery Zone set/clear and Move Stop now save
an account-scoped queued operation before closing. Storage failure retains the form/details and
never claims success. Source files: map/index, stop screen, MoveStopEditor; stop-sync queue/local/
adapter utilities; stop-sync-status component and root layout; owned/stop read caching and move
permission cache. Legacy failed local pins are not automatically uploaded or guessed to be saved.

- [ ] Verify airplane-mode creation and edits on both phones: form closes; stop-level Waiting to sync
  and global saved-changes status remain visible; use the rest of the app normally. Previously read
  stop/own-report/editor values are cached per account; pending edits overlay stale server reads.
- [ ] Restore signal with app open: queued work retries every15seconds and requests time out after
 12seconds. Stop/Changes synced to FreightIQ appears only after server acknowledgement. Closing
  the app retains work; foreground/relaunch resumes. No background/terminated upload promise.
- [ ] Force-close/reopen during an ambiguous save; verify one shared stop/report, ordered edits and
  no duplicate replay. Switching accounts must not expose or submit the previous account's changes.
- [ ] Change a shared value on another device before offline edits upload. Conflict remains local
  Needs review; review shows server/local values and Apply My Change is an explicit choice. Permission
  failures stay pending for review. Unrelated queued operations cannot erase conflict baselines.
- [ ] Shared stop deletion/report deletion is held while its changes are queued. Locked Personal
  Intel, votes, deletion/restore and media upload are not queued by this feature. Offline editing
  requires previously loaded data; map/address search still requires its normal connectivity.

**Server requirement — deployed November30 after owner approval:** migration20261130174800_add_offline_stop_changes.sql
adds one private account/change-ID receipt table and authenticated apply_offline_stop_change_v1.
Existing contribution/ownership/relocation functions still authorize/validate each write. Atomic
receipts prevent duplicate creation and reports after dropped responses; row locks and expected
values reject intervening changes. Account ID is checked against the authenticated user. Neither
existing data nor existing RPC signatures are changed. The receipt table and sync function are now
live and verified; tightened response/permission migration20261130175050 is applied as well.
App packaging still requires the separate review/build gates and physical acceptance.

**Checks:**88 focused intake/search/storage/queue/local-save checks,7 owned-report-load checks and
18 route checks pass. Isolated PostgreSQL/PGlite migration test passes for operation replay, create/
report duplicates, conflict rejection (including cross-kind predecessor), permission/account checks
and rollback. It uses test fixtures for existing write APIs, so it does not replace a local full-schema
or live authorization verification. TypeScript passes; scoped lint has zero errors and three existing
map/Intel warnings. Reviewed diff; uncommitted; both-phone visual/weak-signal acceptance pending.

**Approval procedure for server work:** before any live mutation, verify current deployed function
signatures and schema read-only against this migration; inspect the new SQL/privileges, apply only
this additive migration after owner approval, then verify grants/RLS and owner-only test writes
including replay/conflict behavior. Preserve all existing stops/reports/Intel and tester audiences.
Commit/build/distribution remain separate gates. If deployed signatures differ, stop and re-verify.

**Read-only deployment preflight November30:** all eight delegated create/edit/report/move/DZ/own-
report function signatures match the prepared calls. The new apply function is not deployed. Vendor
procedure checked against Supabase database-functions and database-migrations documentation.
No live mutation performed. Migration file and local app changes are ready for owner review;
repository AGENTS requires explicit approval before database changes.

Files changed for this offline-save request: app/(tabs)/(map)/index.tsx; app/(tabs)/stop.tsx;
app/_layout.tsx; components/move-stop-editor.tsx; components/stop-sync-status.tsx;
utils/freightiq-stop-reads.ts; utils/freightiq-stop-writes.ts; utils/stop-sync-queue.ts;
utils/stop-sync-local.ts; utils/stop-sync.ts;
supabase/migrations/20261130174800_add_offline_stop_changes.sql;
tests/stop-sync-queue.test.cjs; tests/stop-sync-local.test.cjs; tests/stop-sync-database.test.cjs;
tests/owned-report-load.test.ts; docs/CurrentBuild.md; docs/MasterTODO.md. Earlier manifest work
and unrelated bot/training specifications are preserved; nothing staged, committed or deployed.

### November30 — approved offline-save server deployment completed

Owner approved applying the prepared server update. Live history records
20261130174800_add_offline_stop_changes and20261130175050_limit_offline_stop_sync_responses.
Local migration filenames were aligned to these server-recorded versions after CLI generation;
final deployed function body MD5 matches local exactly: a4f43090905f5d6bd5939dc0cf04b6ee.

The deployment review found excess shared-stop fields in contribution results. The narrow follow-up
checks details/move authorization before returning conflicts, rejects another owner's existing-DZ
overwrite before disclosure, and returns report-only/DZ-only receipt state for those contributions.
No existing RPC, stop, report, Intel or tester audience was changed by the additive migrations.

**Live rollback-only verification passed:** authenticated owner creation and same-ID replay;
report creation/replay and a second queued report edit; name-change stale-value conflict; DZ save
and cross-kind stale conflict; move through the real relocation function; mismatched-account
rejection; an ordinary other account's details/DZ denial without conflict contents; anonymous
execution denial and direct receipt-table read denial. No test data remains. Counts before/after:
592 stops,590 reports; zero receipts and zero offline-sync-verification stops after rollback.
The isolated PostgreSQL test was rerun against both migrations and passes.

**Permissions:** authenticated execute is granted; anonymous execute is denied. Private receipt
table has RLS and no authenticated/anonymous table access. Security advisor comparison adds two
expected notices: [private RLS table with no policies](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy)
(the table is deliberately inaccessible directly), and an [authenticated SECURITY DEFINER save endpoint](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable)
(necessary for private atomic receipts, restricted by auth/account checks and delegated write rules).
These are reviewed design notices, not a claim of zero advisor findings. Prior unrelated notices
remain outside this task. Vendor migration/function guidance was rechecked before execution.

**Next gate:** app changes are still uncommitted and absent from the installed phones. Perform
both-phone airplane-mode/foreground-return/relaunch/conflict acceptance on a new Dev build before
owner production packaging. No commit, push, mobile build or distribution performed in this approval.

### November30 — Mapbox speed-limit report while offline (investigated; pending device proof)

Owner saw Feedback submitted with no apparent signal. Current iOS code awaits the Mapbox feedback
API and shows success for a non-nil result; Android shows success when postUserFeedback returns
without throwing. Neither path writes a FreightIQ durable outbox nor confirms provider-side delivery
with a separate receipt/status. The pinned iOS SDK delegates to native telemetry; its header describes
the callback as occurring when feedback is sent to the server, but inspected public documentation
does not establish offline persistence/retry guarantees. Do not label the observed report lost,
confirmed delivered or durably queued without a controlled airplane-mode/restore/relaunch test.
This Mapbox path is separate from the new shared-stop sync queue. Code unchanged in this check;
add both-phone truthful status/offline feedback acceptance to owner review before any UI fix.
Vendor reference: https://docs.mapbox.com/ios/navigation/guides/advanced/feedback/

### November30 — Pixel8 preview action labels clipped (local fix, phone review pending)

Owner photo shows Add Stop preview footer icons with labels below the visible card. Inspection
found the embedded Add Stop map reserving the normal tab-bar92px bottom space, plus the action
shelf inside a capped ScrollView. Direct fix in app/(tabs)/(map)/index.tsx reclaims that unused space
(12px bottom inset in Add Stop; normal map retains92px), pins the unchanged action shelf outside
the detail ScrollView, sets it non-shrinking and removes the icon/label wrapper's flex:1 so intrinsic
label height is measured. The outer card owns the available-height cap, including at accessibility
text sizes; long details remain scrollable when needed while actions stay outside that scrolling
area. No font shrinking, action changes, map/search/navigation behavior or new builds.
TypeScript, scoped lint (zero errors; one existing hook warning) and diff checks pass. Only the map
screen and this running checklist changed for this request. Physical Pixel8 and iPhone review is
pending; uncommitted and not on installed phones.

Mapbox offline feedback follow-up is deferred at owner's request; no further investigation or fix
is planned in today's priority work.

**Owner constraint — iPhone preview sizing unchanged:** Pixel clipping fix is Android-only.
iPhone retains92px bottom offset in both map flows, its original scroll-contained action shelf,
original action-content flex sizing, and original large-text scroll-height cap. Only Android uses
the fixed action shelf, natural label height and reclaimed Add Stop bottom space. Verify both
platforms in next Dev build. Earlier general wording about a pinned shelf applies to Android only.

### November30 — Meredith Bagby / County Road60M unmatched saved stop

Read-only verification finds saved stop1790031046937, Residential Remodel Silver Pick Rd, at
6515 County Road60m, Telluride, Colorado81435, United States. No record disappearance here.
Live discovery finds that record for County Road/Rd60M, separated60 M,60M Road and Silver Pick Rd
queries at the saved point; searching Meredith Bagby alone finds none. Local final address filter
accepts County Road/Rd60M (and offers the differing saved business for confirmation) but rejects
County Rd60 M,60M Road and Silver Pick Rd wording. Those are diagnostic examples only: the actual
manifest street wording has not been supplied, so the cause is not yet confirmed. Asked owner for
the manifest address. Do not assume road aliases or relax numeric-road identity based solely on
house number. No matching code or shared data changed for this report.

### November30 — confirmed postal-town mismatch: possible saved match implemented

Owner manifest photo confirms Meredith Bagby,6515COUNTYRD60M, PLACERVILLE CO81430. Saved record
1790031046937 has the same street but TELLURIDE CO81435. This supersedes the earlier unknown-
manifest-wording note. Owner approves a concise possible-match message and explicit confirmation.

Changes: utils/manifest-intake.ts adds a separate possible-candidate path requiring exact normalized
house/street/direction/unit compatibility, same state and a saved point within5km of a component-
consistent manifest address point (the existing search radius). No street-typo/road-alias loosening
in this path. Such candidates never auto-resolve, even with the same business name. A selected
saved ID/name/address confirmation survives storage/Recheck and passes the final append guard.
The original manifest consignee/town/ZIP are preserved. Provider address alternatives remain
available when only possible saved matches exist. utils/manifest-service.ts prevents precise
provider geocoding from automatically bypassing the pending saved-match confirmation.
app/import-manifest.tsx labels the candidate Possible saved stop match, warns Town or ZIP differs
and uses Confirm this location? with the existing side-by-side manifest/saved-address dialog.

Tests updated: tests/manifest-intake.test.cjs and tests/manifest-service.test.cjs exercise the exact
Meredith example, confirmation persistence, same-name non-auto-match, private alternative, stale
identity, wrong house/road/state/unit/direction/distance, missing map evidence and precise-geocode
review/confirmed Recheck behavior.90 focused checks plus18 route checks, TypeScript, scoped lint
and diff checks pass. Existing manifest build specification amended. No backend/shared-stop data
changes; uncommitted and not on phones; both-phone review pending.

**December 1 photo review:** owner approved removing Move page up. Removed the control and its
page-swap handler; kept page numbering/removal and extraction unchanged. Scoped lint and diff
checks pass. Dev visual review pending; uncommitted.

**December 1 manifest physical review:** owner reports unclear dot/saved status. Replaced collapsed
dot with explicit Saved FreightIQ stop / Address located / Check photo details / Choose location /
Possible saved stop confirmation labels; clarified post-import extra-stop/sequencing instruction.
Read-only inspection of the iPhone draft confirms Element52 matched; Meredith has saved candidate
and explicit possible-match message; Artistic omitted-unit shipment awaits tenant confirmation,
UnitA shipment matched; Jagged extraction review flag prevents lookup until details confirmed.
No matching guards changed. TypeScript/scoped lint/diff pass; visual/function acceptance pending.

**December 1 confirmed matching:** owner confirms Meredith proposed saved-match selection works;
selecting correct saved Artistic business automatically combines its shipments. Merge discoverability
fix adds persistent N shipments combined · 1 stop on collapsed cards and an eight-second accessible
confirmation after a persisted merge. No merge/data behavior changed. TypeScript/lint/diff pass;
visual review pending.

**December 1 Colorado street display:** live guarded read confirms Jagged Edge1796054247263
address is correctly stored as223 E Colorado Ave, Telluride, CO81435. Global Colorado→CO display
replacements still existed in map preview/search, Today’s Route, search collection and route plan;
removed those replacements without mutating shared records. Creation form already limits region
replacement to suffix components. Six display checks (including state-named streets), TypeScript
and scoped lint pass (one pre-existing map hook warning); physical display review pending.
Jagged manifest photo-review flag is a separate pre-lookup gate, not evidence of missing saved data.

**December 1 Jagged review acceptance/copy correction:** owner confirms Save and Find Location
finds Jagged’s saved stop. Photo-review explanation now explicitly directs Review Details → Save
and Find Location; Edit renamed Review Details for flagged entries. Removed duplicate warnings and
misleading no-match fallback; hide disabled Retry lookup until photo details confirmed. Twenty-seven
intake checks including copy regression, TypeScript/scoped lint/diff pass. Local/uncommitted.

**December 1 offline-edit physical result:** owner confirms local save/sync message and edited
core Intel retained after airplane mode. Preview remained unavailable after reconnect: it did not
refresh its failed stats request on queue completion. Added visible-preview refresh on queue changes,
coalesced in-flight notifications, and15-second retry only while visible preview stats are failed.
No saved Intel overwritten or fabricated. Physical reconnect refresh retest pending.
