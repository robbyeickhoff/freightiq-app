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

## Smart Sequence route setup · December 23

- [x] iPhone Dev · Rob confirmed the updated setup labels, Home Base to Telluride Storage first and The Peaks last, then Link Up first with The Peaks still last after re-optimizing.
- [x] iPhone Dev · View Stop Order remained open as intended while Route Setup scrolled all three options into view.

- [ ] iPhone and Pixel. Start at Home Base. Check automatic order, first only, last only and both. Verify each selected delivery stays in position and the last drive segment ends at a customer.
- [ ] Change the first delivery to the previous last. Verify the last resets to automatic, rerun from Suggested Order, and clear either choice. Check starting from a delivery and keeping an active stop first.
- [ ] Confirm Home Base and custom addresses are absent from Last delivery. Check Help and verify Navigate to Home Base remains available after the last delivery.

## Smart Sequence Phase 1 · Local changes, phone checks pending

- Both development bundles, TypeScript, targeted lint and 42 sequence tests passed. No live submission or store release.
- On iPhone and Pixel, open Order Changes and tap “What do these choices mean?” Verify the first-use cards, readable text, and Android Back where applicable.

- First-use explanations for Save for Me, Send for Review and Today Only. Check cancel returns without acting and the explanation remains accessible later.
- Offer “Also save this preference for me” when sending for review, selected by default. Check both choices, partial failures and duplicate prevention.
- With a test draft, verify retrying a failed send keeps the opt-out. If only the personal save fails, retry it without resending. Reasons alone should never offer a personal save.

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
