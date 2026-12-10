# FreightIQ field-test changes · December 9, 2026

## Local changes to review

- [ ] **My Routing Rules.** In Smart Sequence → Route Setup, tap **My Routing Rules** with no saved rules. Check that it opens, shows the empty message and explains how to save a first rule. Collapse it, then verify a saved rule appears after drafting and saving one. Check that the rule can still be disabled or deleted.

- [ ] **Suggested Order layout.** Run Smart Sequence. Check that the estimate and first stop are at the top, **View Stop Order** expands the list, and **Compare with Current Order** and **Drive Segments** expand from the same card. In **Route Setup**, verify the automatic first delivery still says **Let FreightIQ choose**. Change a choice and check that the bottom button becomes **Rerun Smart Sequence**. Rerun, then verify **Apply Order** and **Cancel**.

- [ ] **Back to Sequence.** Move stops, tap **Done**, and use the top-left chevron to inspect or edit the order. Tap **Done** again and check that unsaved moves still compare against the original proposal and saved moves do not prompt again. During the iPhone 101 field test, Four Seasons stayed ahead of Hotel as intended but was missing from Reasons after Brett moved earlier. Retest that Four Seasons appears as moved before Hotel even when its final number is still 7. Verify its reasons can be saved independently of Brett’s move.

- [ ] **Draft a Rule button.** With a reason selected, verify **Draft a Rule** uses the same gold outline as **Remember for Me** and **Send for Review**.

- [ ] **Two-step rule review.** Choose reasons and tap **Draft a Rule**. Verify **Save for Me**, **Send for Review**, and **Today Only** appear on the draft with matching compact orange outlines. Check **Edit Reasons**, and confirm reasons-only sharing remains available if a draft cannot be made. Shared review receives the reasons and proposed order. Written rule text stays on the phone.

- [ ] **Route-flow rules.** Draft a move across several stops and verify the lesson reflects the approach, changed part of the route, and exit. Save it and rerun with different stops in the same areas. Verify that a reverse approach, missing exit, or extra drive time over the existing budget leaves the sequence alone. Check that Send for Review records the full area pattern as a private candidate. Backend v12 and the candidate migration are live. Requires new owner builds for phone testing.

- [ ] **Recents on Map and Add Stop.** On both maps, confirm Recents is hidden when empty. With saved entries, tap the compact Recents control to expand or collapse it and check that the chevron changes direction. Typing or leaving search should close it. Clear should hide the control.

- [ ] **Reasons footer.** On iPhone and Pixel, check that **Skip**, **Skip Remaining**, and **Done** use the compact orange-outlined style. Verify Skip closes the reasons screen and keeps the edited route order.

- [ ] **Draft reason definitions.** Verify the picker shows **Freight Access** and omits **Other**. Backend v13 is live. Retest **Right-turn advantage** wording on both draft formats. The definition describes a right turn that helps the driver enter or leave a stop. Check the nine approved definitions.

- [ ] **Dynamic Island → Home Base.** Complete the last stop, start Home Base guidance, switch apps, then tap the Island. Check that the same guidance is still running. Repeat for a normal route stop and verify a stale Island tap after force-close launches normally.

- [ ] **Complete the final stop from guidance.** Confirm it saves completion and returns straight to Today’s Route with **All stops completed** and **Navigate to Home Base** visible. Also confirm completing an earlier stop advances to the next delivery.

- [ ] **Completed route layout.** Check the combined completion card and count, the Home Base button below the stop list, and the grouped actions with Clear Today’s Route last. Verify Import Manifest, Remove Download when available, and completed stop Undo.

- [ ] **Driving Alerts.** Check the expanded navigation card, Operations, and the Alerts menu on Today’s Route. Each should show **Turn Off** beside **On until** and the expiration time, and **Turn On** when alerts are off.

- [ ] **iPhone navigation speed limit.** Check the compact **SPEED LIMIT** sign as the posted limit changes. Check readability against the map and verify it hides when a limit is unavailable.

- [ ] **Offline speed limits on CO 62.** On iPhone and Pixel, download a westbound route over Dallas Divide. Restart with cellular data off and verify that the limit follows the CDOT transitions at 9.401, 6.247, and 4.021. Check that normal Mapbox behavior resumes off the verified stretch and when traveling eastbound. Verify a failed refresh preserves saved data, and removal clears the route's speed-limit download.

- [ ] **Live navigation speed.** On iPhone and Pixel, check the gold current-speed number and its unit beside the white posted-limit sign. Check that the readout works by itself where the posted limit is unavailable, clears after a GPS dropout, and stays in the upper-left corner below the turn instructions.

- [ ] **Stop Intel buttons.** Check the compact gold-outlined Edit Core Intel and locked-note actions in both note states. Verify View DZ and Edit DZ keep their side-by-side sizing and Additional Intel stays full-width. Confirm Delete My Report is a compact red-outlined button and opens its existing confirmation.

- [ ] **Core Intel and Contact / Check-In (December 10).** Open Core Intel in one tap from incomplete and complete map previews. Switch directly to a different stop and verify its first tap opens Core Intel. Check the gold-outlined Edit Core Intel or Add Core Intel action in the summary. Confirm Back to Map restores the open preview and Back to Intel returns to Stop Intel. Change a core choice, view or edit the Delivery Zone, and confirm the choice is retained. Check 2D, 3D and offline zone viewing where supported. Verify the Delivery Zone editor follows the app theme. On Stop Intel, confirm Contact / Check-In starts collapsed. Add, cancel, save and reopen a contact and check-in instructions. The page should keep its scroll position when entering the editor, expanding a contact, or adding another contact. Save and Cancel should return to the scroll position where editing began. Verify other report values stay saved and Additional Intel still opens its remaining fields.

## Owner field tests

- [x] **Today’s manifest on iPhone 101.** Eight addresses resolved and the other two offered the correct saved FreightIQ stops despite different business names.
- [x] **Today’s manifest on Pixel 68.** It found the same addresses and saved stops as iPhone 101. Pixel also reproduced the missing third move on the reasons screen.
- [ ] **AI routing pilot on both profiles.** Run Smart Sequence and verify the live review ran. Make a repeatable correction, draft a rule, and check the wording and saved rule. Use the normal iPhone profile and the existing Pixel profile. AI-enabled owner builds are iPhone 101 and Pixel 68.
- [ ] **Brett Porterfield draft on iPhone 101.** Stop 8 → 6 returned “No rule draft is available.” Retry returned the same message. Both backend calls returned within the draft timeout. The submitted correction confirms Brett’s 8 → 6 move supplies two valid stop pairs. Current responses do not log whether the model declined or the result failed validation. Backend v11 is live for the owner pilot. AI reviews the suggested order, edited order, moved stop, and reasons before choosing a supported rule. Build 101 sends the selected move in the context of the full stop list. The local app update sends the final order with every edit and needs the next builds. Logs distinguish no eligible pair, model decline, invalid output, provider error, and timeout. Both AI actions still reject signed-out requests. Retry from iPhone 101 before marking passed.
- [x] **Send for Review on iPhone 101.** Brett’s correction card collapsed and showed **Sent for Review** after both draft attempts failed.
- [x] **Remember for Me on iPhone 101.** Stosch Dembitsky’s card saved and the edited order persisted after Done.
- [x] **Pixel 68 rule drafting.** Initial attempts returned immediately and had no matching backend event. After reconnecting the hotspot and resetting the sequence, the Pixel displayed an editable draft. The backend logged `draft_ready` and HTTP 200 in 4.7 seconds. A second draft was complete but again said to avoid a right turn. Draft generation passed. Right-turn wording remains open. Backend v12 sends the bare `right-turn` code without the driver-facing label or its meaning. It checks draft format and the selected order, so reversed wording can pass. Proposed fix: define the reason explicitly and reject drafts that reverse it. Retest both draft formats.
- [ ] **Yesterday’s manifest.** Re-import the same image and check whether it reads 110 Prospect Creek and offers Telluride Ski & Golf Warehouse. Investigate the earlier 110-to-120 scan variation separately.
- [ ] **Map Recents.** Open a saved stop from search and a different one from a map pin. Check both under the empty search field.
