# FreightIQ morning checklist · Friday, December 11

Use this to test the December 10 fixes one at a time. Check off each item after it passes on the phone or phones listed. If something fails, record the phone, build number, and what you tapped.

## 1. Confirm what is ready

- [ ] Record the installed versions. **iPhone ______   Pixel ______**. The field versions were iPhone **103** and Pixel **69**. The app changes made afterward need newer test builds.
- [x] **Supabase restart and upgrade.** Postgres 17.12.0.002 and PostgREST 17.1 are live. The security alert health check passed, and the database showed zero lock waits when checked. A live route stop lookup and a rolled-back save test passed. The save test also confirmed the server rejects stale data.
- [ ] **Test the sync fix on both phones.** Install the FreightIQ Dev test builds for [iPhone](https://expo.dev/accounts/robbyeickhoff/projects/mfi/builds/e835af7a-36cc-444b-a6da-5196e1d1ef1a) and [Pixel](https://expo.dev/accounts/robbyeickhoff/projects/mfi/builds/44ce0326-f579-48b3-af42-b36c702f1205). These builds cover the sync fix. The app now recognizes both the old and new stale-edit responses. The new server response is pending phone verification and rollout compatibility.
- [ ] **Check the original iPhone queue.** In the regular FreightIQ app, open **Saved on this phone**. Check whether the Foreign Cars Inc changes clear or go to review. YX Tech had three recorded sync operations on the server. Foreign Cars Inc was still absent when checked after the upgrade.
- [x] **Same-area review and city/driver search are live.** Supabase recorded migrations 20261211122530 and 20261211122531. A same-area move and an apostrophe search passed backend checks.
- [x] **Latest FreightIQ Dev installed and launched on both phones.** The Mac served the current iPhone and Pixel bundles. First-import and rule-draft phone checks are next.

## 2. Sync, route, and offline download

- [ ] **Fresh save.** Edit a test stop online. Reopen it, confirm the new value, and check that **Waiting to sync** clears. Verify the server received it.
- [ ] **Busy or stale save.** Verify a temporarily busy save retries. Once the app and server changes are in place, verify a stale edit goes to **Needs review** and a later normal save can sync. Check that Today’s Route loads and the health check responds.
- [ ] **New pickup before sync.** Create a test stop and add it to Today’s Route before it syncs. The row should show **Saved on this phone**, keep **View Stop** and its map pin, then update after sync. A genuinely removed stop should still show unavailable.
- [ ] **Offline download with a pending pickup.** Download a route with that pickup and a synced stop. Roads and maps should save, and the synced stop should get its Intel. After the pickup syncs, retry and check for **Offline Ready**.
- [ ] **End Navigation.** End with stops remaining. Today’s Route should respond immediately, preserve the order, and let you start guidance again.

## 3. Manifest, search, and Smart Sequence

- [ ] **Verify Page.** Confirm the last page that needs review. Photos should collapse. Tap **Photos** to reopen them. This change needs a newer build.

- [ ] **First import.** **RUTHS TOFFEE** should pick Ruth’s Toffee. **651 W Pacific St** should offer **651 W Pacific Ave** for confirmation. **Montrose High School, 18436 6415 Ct** should offer its address without **Save and Find Location**.
- [ ] **Handwritten correction.** The YX Tech row at **398 S Davis St** should offer **Element 52** immediately. The printed **98 S Davis St** and the separate **232 E Pacific Ave** stop should stay distinct.
- [ ] **Map and Operations search.** Try **Ruth's Toffee**, **Ruth’s Toffee**, and **Ruths Toffee**. Check for the same saved stop. Search **232 E Pacific Ave** and check that the results and preview say **CO 81435**. Test city and driver apostrophes after their database update.
- [ ] **Smart Sequence.** Set Home Base for both ends and select the first delivery. Check the suggested order and that applying it keeps Today’s Route responsive. Pixel passed this route setup on December 10.
- [ ] **Reasons and rule review.** Choose reasons, then tap **Review Before Sending**. Check the explanation, editable draft, and explicit send. If the draft is unavailable, confirm the reasons-only preview. Reopen a sent row. Separately, send a move like **Element 52 from #7 to #6** within the same area. Verify **Right-turn advantage** is described as a benefit of taking a right turn.

## 4. Stop Intel and live navigation

- [ ] **Intel entry and back.** Open Stop Intel from the map preview and route. The orange **Add Missing Core Intel** button should appear only after loading and only for an incomplete stop. Open Core Intel directly on the first tap and verify **Back to Map** or **Back to Intel** returns where expected.
- [ ] **Contact / Check-In.** Check the collapsed view, then edit a contact, expand an existing number, and add another contact. **Save** and **Cancel** should return to the same scroll position. Check that the phone icon calls the intended number and the message bubble opens a text for mobile numbers. Check the route, map, Driver Reports, and offline Intel.
- [ ] **Stop and Delivery Zone controls.** Check light and dark themes in Manage Stop and the Delivery Zone editor. Check the 2D and 3D zone views, editor buttons, and return to Core Intel. Open **Add Intel** and check **Back to Intel**. Check the locked-note buttons and the red delete buttons through their confirmation screens.
- [ ] **Add Stop during guidance.** Search, open a preview, and try **View/Edit Intel**, **Core Intel**, and **Driver Reports**. Each should return to the same preview. Close it and tap **Resume** to return to guidance.
- [ ] **Expanded directions.** Short turns should have compact cards. The arrival row should show its own street address. Scroll to the end and check the collapse button and ETA panel, including with the sync banner visible.
- [ ] **Road and speed labels.** Check the live speed readout and the road label on **CO 145, CO 141, and 90 Road**. On westbound **CO 62**, check that **60 → 55** is still on the sign, **55 → 50** switches about **0.3 mile earlier**, and **50 → 55** switches about **0.1 mile earlier**. Verify offline after a restart when available.

## Still to do

- [ ] Review the **CO 145 and CO 141** voice memos against CDOT before adding those speed zones. The town data is collected for comparison.
- [ ] Decide on the street address in the **collapsed live arrival banner**. The address was added to the expanded list.

[Full December 10 field notes](FreightIQFieldTestChanges2026-12-09.md)
