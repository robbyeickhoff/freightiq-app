# FreightIQ offline reliability • Build spec and checklist

Updated December 22, 2026 · iPhone and Android · Owner authorized Phases 1 and 2, the four follow-up fixes, Phase 3 investigation the same-driver account update fix and temporary server error handling. December 22 approval also covers Operations recovery, navigation exit protection and local diagnostics on both platforms. Physical acceptance and distribution remain separate.

**Driver goal.** Download a route at the terminal, lose signal, restart the app or phone after unlocking the device, and finish the day with the correct stops, progress and available guidance. Reconnect without losing work.

## 1. Keep the right driver signed in locally

The December 21 field incident interrupted access to a downloaded route. The original session refreshed on reconnect. A local simulation reproduced a failed renewal at startup and a missing route owner. The first sign-in screen preceded the 5:02 PM manual restart. See the Phase 3 timeline.

- [x] Reproduce cold launch with an expired access token and no connection.
- [x] Use the existing device-protected session and previously completed profile to select one account for local work after a retryable connection failure. Preserve app lock. Keep normal login for absent, unreadable, rejected or signed-out accounts.
- [x] Share that identity with Today’s Route. Preserve the current stop, order, progress and account isolation through startup, backgrounding and reconnect.
- [x] Recheck automatically. Keep the active screen on same-account renewal. End local access on sign-out or confirmed rejection. Ignore stale results after a switch.
- [x] Run automated checks on both platform branches, existing storage and route tests, TypeScript and diff review. Record limitations before Phase 2.

Keep Supabase responsible for server authorization and renewal. Never manufacture a session, extend token lifetime, log secrets, or duplicate stored credentials. A phone without service cannot learn about a remote revocation until it reconnects. No backend, schema or credential changes.

**Engineering result · December 21.** Implemented locally in the shared iPhone and Android code. A failed refresh request can release startup before the SDK finishes retrying. The app checks the protected account and profile, applies App Lock and loads that driver's route. The foreground checks again every 30 seconds while verification is pending and on resume. A failed logout preserves downloads and reports the failure. Offline logout still requires a connection to finish. The driver must see logout succeed before handing off the phone.

**Checks after Phase 2 follow-up.** 174 automated checks passed across both phases, with zero skips. The installed Supabase client used synthetic credentials and simulated network responses. Tests covered cold and warm starts, rejected renewals, profile failure, lock state, account switching, logout, route persistence, offline storage, iOS download and reroute callbacks, and sync conflicts in isolated PostgreSQL. TypeScript, focused ESLint and diff checks passed. Node 24 needed a temporary resolver for extensionless relative TypeScript imports in the route tests. No production service or device changes.

## 2. Audit the driver’s offline day

Trace each item from launch through reconnection. Record working behavior, gaps and remaining device tests. Isolate follow-up changes for review.

- [x] Today’s Route, saved progress, Complete, Skip and reorder.
- [x] Download readiness, map display, start, resume, reroute inside coverage and recovery outside it.
- [x] Saved Intel, Delivery Zones, private notes and Home Base.
- [x] Network-only controls, pending work and recovery without duplicate uploads or lost edits.

### Phase 2 follow-up checklist

Checked boxes above mean the code was traced. The boxes below track local implementation and engineering checks. Phone acceptance is separate.

- [x] **Start guidance promptly.** Offline startup uses cached restrictions immediately. A slow live check falls back after 1.5 seconds. Regression tests passed for stalled, offline, marked and unmarked roads.
- [x] **Use the same account for saved information.** Map, Stop Intel and downloaded notes now follow the route owner. Account isolation and locked-note checks passed.
- [x] **Keep edits visible.** Local edits and status use the route owner. Each upload batch verifies the driver online and rechecks ownership before clearing a receipt. Local storage and queue tests passed.
- [x] **Keep download warnings after restart.** Both screens check the persistent account and route result. Tests passed for partial completion, interrupted installs, cancelled replacement, retry, ownership and removal.

**Upgrade behavior.** Older downloads have no record of whether every part finished. Maps and saved data remain usable. Update the download once online to confirm readiness. A new route also requires a matching result. A failed native replacement restores the previous result. The road lookup limit only covers shared restrictions. It does not limit GPS acquisition or route calculation.

**Review log.** TypeScript and diff checks passed. Focused ESLint reported only the two existing unused tractor type bindings in Stop Intel. The tests use simulated accounts and network conditions. The exact cause of the iPhone interruption is still unknown.

**Phase 2 file inventory**

- Screens in `app/` — `active-navigation.tsx`, `(tabs)/(map)/index.tsx`, `(tabs)/stop.tsx`.
- Components in `components/` — `move-stop-editor.tsx`, `offline-route-download.tsx`, `offline-stops-sheet.tsx`, `route-plan-sheet.tsx`, `stop-sync-status.tsx`.
- Helpers in `utils/` — `offline-download-status.ts`, `offline-session.ts`, `stop-road-restriction.ts`, `stop-sync-local.ts`, `stop-sync.ts`.
- Checks in `tests/` — `navigation-road-marking-notice.test.mjs`, `offline-download-status.test.cjs`, `route-account-switch.test.cjs`, `stop-intel-storage.test.cjs`, `stop-sync-local.test.cjs`, `stop-sync-queue.test.cjs`.
- Tracking — this spec, `docs/CurrentBuild.md` and the iCloud copy of Offline Reliability.pdf.

**What already uses local data.** Today's Route and the Home Base shortcut use the route owner. Stops, completion, skip and order persist in account storage. Saved speed limits have a bundled fallback. Starting a new download, finding a new address and fetching fresh shared information still need service. Stop coverage alone cannot establish that every detour will work. Test native map display, restarting guidance, rerouting inside coverage and a clear recovery path outside coverage on both phones.

## 3. Investigate the December 21 interruption · In progress

- [x] Check the [field timeline](../FreightIQFieldTestChanges2026-12-21.md) for iPhone build 111. The earlier backend review recorded a successful refresh at 3:48:44 PM MST. Around 5 PM the driver saw sign-in. At 5:32:13 PM the original session renewed before manual login. No logout request was seen between 3:30 and 5:36 PM.
- [x] Check the Mac for device reports. No matching incident in the local MobileDevice reports, Xcode product files or diagnostic reports. Xcode listed the iPhone as unavailable.
- [ ] Check current TestFlight reports for 1.0.2 (111). The existing page showed a dash. Loading crash feedback required Apple sign-in. This leaves the crash count unknown.

- [x] Replay the timing with pre-fix source at `43625c2`, the installed auth client, synthetic storage, simulated time and a disconnected network. These are isolated startup and resume tests, not a replay of the shipped binary. The one-hour lifetime comes from local configuration. Actual device expiry is unknown.

| Minutes since renewal | Fresh start offline | Already running, then resumed |
|---|---|---|
| 45, 55 | Correct driver loaded | Not tested |
| 65, 71, 80, 100 | Sign-in screen, no route owner loaded | Driver retained and App Lock checked |

At 71 minutes the clock would read 4:59:44 PM. In all four expired starts the client reported a retryable network error, kept the stored session and emitted no sign-out event. The same session recovered when connectivity returned. This explains how reopening could repeat the lockout. The connected phone evidence below rules out that restart as the original trigger.

- [x] Trace navigation and resume. Detaching the iOS navigation view can stop guidance. Its reattachment and the normal foreground callback have no direct sign-in redirect. Background Live Activity and turn updates warrant profiling. No memory leak has been established.
- [x] Rerun focused checks using the cached Kotlin compiler. 118 passed with zero skips, including Android Home Base arrival. These overlap earlier coverage.

### Remote follow-up · December 21

- [x] Exercise four paths on both platforms with ten simulated network outcomes each. The 80 observations used the working tree startup and resume decisions, installed auth client, isolated profile client, fake storage and simulated time. Both platforms agreed. These are observations, not 80 successful recoveries.
- [x] Hold the first request open for two seconds in eight additional runs. All six cold starts waited. Both resumes kept the app available. Once the request failed offline, all eight reached or retained the app with App Lock enabled. A hanging request still delays startup.
- [x] Run six isolated background tests using the actual task callback, owner check and alert stop logic with fake native services. On both platforms, a valid session passed the owner check. With renewal due, offline launch and resume both stopped alerts and removed the owner pointer. Session renewal alone did not restore the pointer. The app stayed signed in locally. These tests ended at the owner check for valid sessions.

| Simulated condition | Observed result |
|---|---|
| No service and repeated offline checks | The locally fixed app retained access and App Lock. The same driver recovered online. |
| HTTP 502, 503 or 504 during renewal or user verification | Local startup worked with a previously verified profile. |
| HTTP 408, 429 or 500 during renewal | The installed auth client cleared the synthetic session and returned to sign-in. |
| Same three responses during user verification, or any of the six during profile lookup | Startup displayed sign-in while the stored session remained. |

No evidence establishes that a server error occurred during the incident. The earlier renewal of the original session makes permanent session loss a weaker explanation. Keep [server error handling](https://supabase.com/docs/guides/auth/debugging/error-codes) separate from the observed transport failure. Preserve explicit rejection and sign-out. No app changes during this investigation.

### Connected iPhone investigation · December 21

- [x] Before installing anything, confirm the unlocked phone is reachable. Read only relevant system crash reports using Xcode or `devicectl` with the `systemCrashLogs` domain. Check FreightIQ production `com.robbyeickhof.mfi` build 111 separately from the Live Activity extension and the Dev app. Normalize timestamps to Mountain time. December 21 at 4:30–5:35 PM MST spans December 21 at 23:30 through December 22 at 00:35 UTC.
- [x] Check the iPhone for crash, watchdog, restart and [memory termination reports](https://developer.apple.com/documentation/xcode/identifying-high-memory-use-with-jetsam-event-reports) around 4:30–5:35 PM MST. Match the time, process and termination reason. Presence in a process list alone proves nothing.
- [x] Confirmed production 1.0.2 (111) on the paired phone alongside separate Dev and Release Check apps. No matching app crash, watchdog, memory termination or panic report for 4:30–5:35 PM MST. The 5 PM daily analytics file had no FreightIQ match.
- [x] At 2:07:42 PM MST the memory report showed FreightIQ active. iOS terminated a different process. FreightIQ’s process ID differed at the 10:06 PM check, indicating a relaunch somewhere in that interval. This alone cannot place it near 5 PM. The three earlier CPU reports covered builds 107 and 108 with no action taken.

### System timeline · Production build 111 · Mountain time

- [x] FreightIQ kept the same process from the start of the review at 4:20 PM until 5:02:40 PM. It reported no network route. After foregrounding at 4:48:28 PM the app ended its navigation Live Activity at 4:48:32 PM. A text field gained focus at 4:48:34 PM. That field alone cannot identify a screen.
- [x] FreightIQ logged retryable offline authentication errors beginning at 4:49:56 PM and again through 5:00:08 PM in that process. These do not establish a rejected account or the exact instant of redirection.
- [x] Two text fields received focus starting at 5:02:16 PM with the same dimensions and sequence seen after relaunch. Rob confirmed he saw sign-in **before** closing the app. iOS recorded a user-initiated quit at 5:02:40 PM, a new launch at 5:02:41 PM and immediate network failure. The original session renewed at 5:32:13 PM. No evidence of an iOS kill causing the first prompt.
- [x] Inject four auth events into the old and local root listeners during simulated guidance with an unavailable profile service. In eight checks, INITIAL_SESSION and TOKEN_REFRESHED left guidance alone. Same-driver SIGNED_IN redirected the old code to sign-in and left local guidance alone. Before the follow-up, USER_UPDATED redirected both versions after a lookup failure. No recorded event name proves either path fired in the field.

### Same-driver account updates · Implemented locally on both platforms

- [x] Confirmed deletion of the temporary system log archive. No raw phone logs included here.
- [x] Reproduced the redirect using the installed auth client and a simulated account update followed by a failed profile read. The previous listener cleared App Lock, dropped the pending verification and routed to sign-in.
- [x] In the shared root listener, preserve the active screen, lock and verification when SIGNED_IN or USER_UPDATED identifies the current driver outside the sign-in flow. No profile lookup is needed for this event. Password recovery retains control. Normal sign-in, driver changes, sign-out and rejection handling remain separate.
- [x] Replayed INITIAL_SESSION, TOKEN_REFRESHED, SIGNED_IN and USER_UPDATED during simulated guidance. No local handler redirected the same driver. The two new client regression cases failed on the pre-change listener and passed after the fix. Expanded suite of 149 checks passed with zero skips, including logout, rejected renewal, account switching, guidance and offline storage. TypeScript and targeted ESLint passed. Counts overlap earlier runs.
- [x] Investigated likely event sources. The explicit mobile updateUser call is in password recovery, which already controls its own routing. There is no logged USER_UPDATED event from the incident. Keep the exact trigger open.
- [x] Four additional simulations used the installed SDK’s real retry timers, synthetic sessions expiring after 127 seconds, mocked network and storage, and the shared root listeners. Ran iOS and Android with and without a successful account update immediately before disconnecting. Each saw 31 failed requests, applied App Lock on resume at 130 seconds, kept the same account and renewed at about 145 seconds without a sign-in redirect. Outage alone produced no USER_UPDATED or SIGNED_OUT. These did not mount native views or run real navigation.
- [x] Repeated the four event types 250 times each during pending verification in eight offline scenarios. Reconnection still distinguished the original driver from a rejected session. These simulations are separate from the 149-check suite.

### Overnight follow-up · Local work complete, phone testing pending

- [x] Preserve existing Driving Alerts through stalled or retryable renewal. Allow 1.5 seconds total for session and refresh checks. Use only the same protected account, active alert session and unexpired reports from a snapshot at most 30 minutes old. No offline enrollment. A late refusal stops only the original alert session. Recheck permissions, account and expiration on location updates.
- [x] Bound startup network waits. Session, driver and profile checks share three seconds. Local storage and App Lock still have to finish. Require the same protected driver and prior profile completion. Honor late account rejection or incomplete setup while that driver still awaits verification.
- [x] Simulate 12 hours on each platform. Five-minute resume intervals with the installed auth client yielded eight successful renewals per platform and no sign-out. Separate minute-by-minute Driving Alerts tests cycled coverage every 90 minutes, delivered eight distinct report revisions per platform and stopped at shift expiry.
- [x] Passed 184 automated checks, targeted lint and TypeScript. Eight additional stalled-request runs reached the app with App Lock enabled by the 3.3-second observation on both platforms. These tests use synthetic accounts, network responses and phone services. They cannot confirm native background behavior or establish why build 111 showed sign-in.

### December 22 · Server error investigation and implementation

- [x] Compared current shared startup and resume decisions with an isolated prototype using auth-js 2.98.0, simulated time, mock HTTP responses and synthetic accounts. Each run covered iOS and Android, cold renewal, return from background, user verification and profile lookup. No native UI or live service was involved.
- [x] Before the December 22 fix, the app kept access in 18 of 48 temporary cases. During renewal, 408, 429 and 500 removed the saved session on both cold start and resume (12 cases). During user verification the same responses showed sign-in while preserving storage (6 cases). During profile lookup those three plus 502, 503 and 504 showed sign-in with storage intact (12 cases).
- [x] In the prototype all 48 temporary cases retained the same driver and App Lock and recovered after service returned. All 24 simulated 400, 401 and 403 controls blocked entry. Four additional 429 renewal checks honored a simulated 120-second Retry-After without extra network attempts and recovered afterward. The simulated clock shortened SDK retry waits. Production timing remains untested.
- [x] Implemented locally for iPhone and Android. Temporary responses (408, 429, 500, 502, 503, 504) during renewal now reach the SDK as retryable failures before it can remove the session. Supabase continues to manage credentials. Account verification and profile lookup allow the existing local startup path for these responses. Keep the protected account, completed profile and App Lock checks. A profile refusal (401 or 403) invalidates the saved setup flag and blocks entry even when delayed. A response for an older driver cannot redirect the new one.
- [x] Honor Retry-After seconds and dates independently for renewal, user verification and the setup profile read. A 429 without a usable delay waits 30 seconds. Deadlines live in memory and reset on process restart. Login, logout, edits and unrelated profile reads remain separate.
- [x] Verified the implementation with 260 automated checks, zero skips, TypeScript, focused ESLint and diff checks. This includes all 48 temporary failure cases with recovery, all 24 blocking controls, cooldown checks and delayed profile results. Tests used synthetic storage, the installed SDK, mock HTTP and simulated time. The SDK can continue retrying locally while a server wait is active. Actual phone timing is pending.

No evidence ties these simulated responses to the December 21 incident. See [Supabase Auth errors](https://supabase.com/docs/guides/auth/debugging/error-codes) and [session handling](https://supabase.com/docs/guides/auth/sessions).

### Remaining checks

- [ ] Prioritize a running-app test. Leave a downloaded route active offline across renewal, lock and resume, then check active guidance, route ownership, App Lock and reconnection before closing the app. Repeat with an intentional restart separately.
- [ ] Profile prolonged offline guidance on a physical iPhone through renewal, lock and resume. Compare memory and background activity before and after returning. Review the local event history for startup, foreground, memory warning, guidance state and successful renewal alongside device logs. Exclude account details, tokens, stops and coordinates.
- [x] Leave the first redirect unresolved. The timeline distinguishes the manual restart from the earlier in-app interruption.
- [ ] On both phones, confirm that account rejection, account changes and explicit logout still block local access.
- [ ] Verify Driving Alerts offline and after reconnecting on both phones with test accounts. The iPhone Dev app deliberately stops alerts in the background. Use a production-equivalent configuration for this check. Confirm alert expiry, snapshot freshness and account isolation.

## 4. Physical acceptance

**iPhone preflight · December 22.** Rob confirmed App Lock on at 30 minutes in both Dev and production. He recalls possibly selecting restart-only in production. Whether an update changed the setting is unverified. No settings changed. Keep this separate from account sign-in and renewal tests.

**iPhone Dev route preparation · December 22.** Rob added one stop with saved delivery Intel and confirmed the offline download was complete. Rob confirmed live navigation started online. At about 4:58 AM MST Rob confirmed guidance continued with Airplane Mode on and Wi-Fi off, without warnings. The Mac still saw the original Dev process (PID 13138). Rob locked the iPhone for 30 seconds offline and resumed live navigation without a sign-in prompt. After restoring cellular and Wi-Fi, Rob confirmed uninterrupted navigation with no sign-in prompt or errors. Dev PID 13138 remained active. This confirms one short outage and return to service. The 30-minute App Lock threshold, server renewal and repeated outages remain unverified.

**iPhone Dev route preservation · Passed December 22.** After End Navigation, Rob saw the same stop, Start Route and Offline Ready. The route returns to editing by design.

**Pixel Dev route preparation · December 22.** Added one saved stop with Intel to the empty route without importing the pending manifest. Update Needed briefly appeared before Offline Ready. Download details confirmed saved Intel and reports. Started navigation with Driving Alerts off. Android reported no default network in Airplane Mode with Wi-Fi off. Live guidance continued. The same Dev process (PID 10144) survived 30 seconds of screen lock. Service restored while still locked. Android confirmed an active network and the same process. Rob confirmed guidance after unlocking online. Offline unlock remains unverified.

**Pixel Dev second outage and route preservation · Passed December 22.** With no default network, backgrounded Dev for 30 seconds with the screen unlocked. The existing task resumed live guidance offline. After Wi-Fi validated, guidance still showed Pioneer Materials West with no visible sign-in prompt or error. PID 10144 stayed active. End Navigation returned to Start Route with the same stop, Offline Ready, saved Intel and reports, and the untouched manifest draft. Airplane Mode off, Wi-Fi and mobile data on. USB provided Metro. This did not test credential renewal or standalone restart.

**December 22–23 overnight · Both Dev apps.** More than six hours offline with stationary guidance. The Mac slept from low power during a 31-minute sampling gap. Both app processes were unchanged across the gap. Both returned from offline Operations to guidance without Resume. iPhone showed a cached board and a retryable offline authentication error in the Dev console. The exact caller is unconfirmed. Pixel showed unavailable areas. Neither required sign-in. Refresh requests succeeded after reconnect at 04:12:02 MST (Android client consistent with Pixel) and 04:12:27 (iPhone Dev). Both retained the stop and showed Start Route and Offline Route Saved after End Navigation. Keep This Route restored Offline Ready on both without downloading again. Weak service, extended background lock, explicit account checks and standalone restart remain separate.

**December 23 · Pixel production follow-up.** Today’s Route showed “Could not load stop information. Please try again.” after the offline restart despite readable saved Intel. The warning remained after Wi-Fi validated and cleared on Try Again. No sign-in was needed. The download removal prompt opened inadvertently and was canceled. The screen still confirmed offline maps, 6 completed stops and 3 saved stops. Airplane Mode off, Wi-Fi restored. Earlier-day route retained.

- [x] December 23 · Updated Today’s Route on both platforms. Temporary read failures show saved route details and retry automatically while visible, backing off to 30 seconds. Successful reads clear the notice. Account and rate-limit messages remain distinct. TypeScript, focused lint, both Dev exports and 182 tests passed.
- [ ] iPhone and Pixel Dev · Page 13 of Offline Reliability.pdf. Use a partially downloaded route offline. Verify saved Intel opens, the notice clears after reconnect without Try Again and missing online details are never presented as verified.
**December 23 · iPhone Dev interrupted during the Very Bad Network test (MST).** This was a shortened trial using the overnight Dev process, not the full 15-minute control. Guidance started 04:51:30. Operations opened 04:56:09, current data 04:56:12. Rob reported that pull-to-refresh appeared normal, then saw the Home Screen. Three memory warnings at 04:58:31 were the final recorded events. PID 1932 was present at 04:58:42 and absent at 04:58:57. No recorded sign-out or normal guidance end in that interval. No matching termination report visible at 05:00. Cause unknown. The December 22 production return to Today’s Route remains a separate symptom.

- [x] Saved the navigation trace. On relaunch (PID 2411), Face ID opened the map without a sign-in prompt. Rob confirmed the original stop and bottom-right Resume on Today’s Route. No matching iOS termination report visible at 05:10 MST.
- [x] December 23 iPhone Dev · Rob confirmed Resume opened route preview. Start Navigation restored guidance to the correct destination. Device trace recorded Resume at 05:10:32, session renewal at 05:10:51 and guidance start at 05:11:23 MST. Recovery passed. Unexpected termination remains unresolved.
- [x] December 23 iPhone Dev control · Normal connection and Very Bad Network both returned directly to guidance. In the second trial, Operations opened at 05:16:00, loaded current conditions at 05:16:01 and returned at 05:23:10 MST. Rob tried pull-to-refresh and manual Near Me. PID 2411 stayed active without another recorded memory warning. Rob disabled the conditioner afterward. No confirmed stalled request, no reproduction of the earlier exit.
**December 23 follow-up · iPhone Dev** — The original process reported three memory warnings within 57 milliseconds, 118 seconds after returning to the foreground. No matching termination report was visible on the morning recheck. The Mac required administrator access to collect historical device logs. The readings below come from the replacement process (2411), not the one that exited.

- [x] Compared the saved Activity Monitor recordings. The short normal Operations sample had a median footprint of 746.9 MiB. During the seven-minute weak-network Operations repeat, the first and last minute medians were 752.2 and 751.0 MiB. Near Me did not trigger sustained growth. CPU stayed active with the board covering guidance. This run did not reproduce a stalled refresh or rule out a brief spike in the original process.
- [x] Reviewed the Dec 22 production CPU report. It covered 09:07–09:10 MST and recorded no termination. It does not explain the 10:45 navigation interruption or the Dec 23 Dev exit.
- [ ] Capture memory from the start of a parked session through a verified stalled refresh and return to guidance. Compare active guidance alone with Operations covering guidance. Correlate pending network reads, memory warnings and exit reports. In builds 113 and 81 the eight-second UI timeout does not itself cancel the underlying read. Do not infer an exit cause from warnings alone.

**December 23 · Isolated Operations replay after builds 113 and 81** — Ran the current board load, deadline and manual Near Me handlers with simulated time, unresolved reads and delayed location. The cached board appeared at eight seconds. Three refreshes one minute apart left 4, 8 and 12 simulated requests pending when the transport never completed. Late responses did not overwrite the cached board. A late Near Me result selected the nearby area after a newer manual selection. These findings are independent of the unconfirmed termination cause. The simulation did not measure native memory or actual network timeouts.

**December 23 · Shared iPhone and Android fixes, local only**

- [x] Cancel the four board reads on timeout, replacement, backgrounding or leaving Operations. Three simulated stalls left zero reads outstanding after each eight-second deadline with an abort-aware test transport. Saved conditions remained available. Leaving mid-refresh cancelled the request without publishing old results.
- [x] Ignore stale Near Me results and errors after another selection, dismissal or leaving the board. Simulated delayed GPS preserved the manual area and saved preference. Normal Near Me still selected the nearby area.
- [ ] iPhone and Pixel separately, parked with guidance active. Stall a refresh and verify saved conditions, retry, then return to the same guidance during a pending refresh. Check recovery with service restored.
- [ ] On both phones, choose another area while Near Me is pending. Verify the choice persists. Close the picker or leave Operations during a lookup and verify no delayed alert.
- [ ] Compare memory during a fresh launch with and without Operations under normal service and Very Bad Network.

- [ ] Dallas Divide replay · Parked with a downloaded test route and active guidance visible for 15 minutes. Simulate delayed and dropped traffic while connected. Try Operations → Near Me and return during a stalled request. Repeat during complete loss and recovery. Confirm uninterrupted guidance to the same stop without Resume or sign-in. Restore normal networking. Do not post a report.

Use a separate test route while parked. Start online, confirm a completed download, record the next stop, then disable cellular and Wi-Fi. Use real renewal timing on both devices. Check the correct account after each step.

| Check | iPhone | Pixel |
|---|---|---|
| Lose service during guidance and stay offline through renewal | Passed overnight in Dev, renewed on reconnect | Passed overnight in Dev, renewed on reconnect |
| Lock and resume offline. Confirm App Lock, guidance and next stop before closing | 30-second offline unlock passed after overnight guidance, long lock pending | 30-second offline unlock passed after overnight guidance, long lock pending |
| Fully close and reopen offline. Verify the driver and route again | Dec 23 production 112 · Face ID passed without sign-in. All 6 completed stops and 3 saved stops retained. Rob opened one saved stop and verified its Intel. Account identity not separately checked. | Dec 23 production 80 · Android confirmed offline cold launch and biometric success. No sign-in prompt. 6 of 6 completed and all three saved stops opened with 4 of 4 core fields. Account identity not separately checked. |
| Verify active Driving Alerts through renewal, stale data, reconnect and expiry in a production-equivalent app | Pending | Pending |
| Open under stalled connectivity, verify App Lock and saved work, then reconnect | Pending | Pending |
| Restart device, unlock, open offline and verify app lock | Pending | Pending |
| Confirm next stop, saved Intel, map, directions and covered reroute | Pending | Pending |
| Complete, skip and reorder. Reopen and verify progress | Pending | Pending |
| Restore service, repeat signal loss and verify automatic recovery | Short and overnight reconnect passed in Dev | Short and overnight reconnect passed in Dev |
| Check a delayed marked-road lookup and an unmarked road | Pending | Pending |
| Unlock a downloaded note and verify isolation after switching | Pending | Pending |
| Save an edit, restart, reconnect twice and check for one upload | Pending | Pending |
| Interrupt download, reopen both views, retry and remove | Pending | Pending |
| Test sign-out, rejection and switching with isolated test accounts | Pending | Pending |

### December 22 · Additional Driver Intel keyboard checks

- [x] Implemented locally in the shared stop form. Both development bundles include the change. All 32 focused tests and TypeScript passed. Lint reported only two pre-existing unused tractor type variables. Native keyboard and cursor behavior still need physical verification.
- [ ] Tonight before going offline, use a test stop in Dev. Type six lines, paste a longer paragraph, then dictate a sentence. Confirm the cursor and last line stay above the keyboard. Scroll back, edit an earlier line, switch fields and reopen the keyboard. Check for unwanted jumps, lost text or repeated words. Discard only the test edits. Record each result on page 8 of the iCloud checklist.

| Field | iPhone | Pixel |
|---|---|---|
| Driver Notes | Dec 23 Dev · Long paste and typing passed. Dictation pending. | Dec 23 Dev · Long typed note visible above keyboard. |
| Approach Details | Dec 23 Dev · Long paste and typing passed. | Dec 23 Dev · Long typed note visible above keyboard. |
| Check-In / Driver Entrance | Dec 23 Dev · Long note and field switch passed. | Dec 23 Dev · Switched fields and typed at the end near the limit. Final line visible. |

- [x] Check-In / Driver Entrance now uses the same keyboard gap and height limits in its separate contact form. It measures the focused field as it grows, pauses on manual scroll and ignores delayed scrolls from other contact fields. The 500-character limit and draft handling are unchanged. Both development bundles include the change. TypeScript and 34 focused tests passed.
- [ ] In Contact / Check-In, test near the 500-character limit, switch to a contact field and back, verify the draft and cursor, and reopen the keyboard on both phones. Record results on page 8.

### December 22 · Dallas Divide live navigation interruption

- [x] Rob reported losing live guidance near 10:45 AM MST in weak service. Signal returned briefly. Rob confirmed the iPhone returned to Today’s Route.
- [x] Production logs show iPhone build 112 renewed its existing session at 10:43:48 AM and passed the account check at 10:43:50 AM. An Operations request succeeded at 10:46:13 AM. No server logout appeared from 10:30 to 10:48 AM. These events cannot establish what happened on screen.
- [x] Follow-up through 11:17:52 AM MST. Build 112 Operations requests succeeded at 10:52:49, 11:07:09, 11:12:21 and 11:17:24. The 14-minute gap between requests does not measure signal loss. No backend logout or failed auth request appeared. The same iPhone session last renewed at 10:43:48, so renewal during the gap remains untested. Android traffic last seen at 10:51:27 could not confirm Pixel recovery.
- [x] Driver clarified the first interruption. Parked after fitting chains, he tried to open Operations Board in very weak service to report Dallas Divide conditions. The board was inaccessible. Today’s Route appeared and Resume restarted guidance. No sign-in or visible app exit. Guidance continued through the later stretch without service.
- [x] Rob recalls both December 21 and 22 interruptions after roughly 10–15 minutes parked with poor or no service. He has not seen the same interruption while moving through dead zones. Rob confirmed the iPhone stayed unlocked with live navigation visible on both occasions. The duration is approximate. December 21 showed sign-in before manual close. December 22 returned to Today’s Route with Resume. The December 21 foreground event alone does not establish a screen unlock.
- [x] Pixel field observation from Rob. No cellular plan. It uses the iPhone’s Personal Hotspot and automatically locks after a few minutes. On unlock, Rob saw live guidance still running before reconnecting to the hotspot. He checked the Pixel less frequently. Continuous operation during the locked interval is unverified.
- [ ] First reproduce on iPhone, then Pixel. Away from any arrival point, stay parked for at least 15 minutes with the screen on, unlocked and live guidance visible throughout. Leave Operations closed and avoid switching apps. Test no service and intermittent service separately. Record any change before the first tap, timing, active stop, guidance, sign-in and Resume state. Compare with a connected parked run and simulated motion under the same network conditions. Keep the locked-screen test separate as a control.
- [ ] Repeat the parked test with the iPhone unlocked on cellular and the Pixel on its hotspot with normal auto-lock. Check Pixel guidance immediately upon unlock before reconnecting. Record whether Wi-Fi stayed connected without internet, disconnected or rejoined automatically. Repeat with both screens awake to isolate the effect of locking. Record each phone’s guidance separately.
- [ ] Before updating the iPhone, check available device logs for 10:25–10:55 AM MST. Compare process lifetime, foregrounding, board presentation, navigation cancellation, active stop state and auth events.
- [ ] On both phones after 15 minutes parked with guidance visible and the screen unlocked, confirm guidance is still running, then open Operations Board under slow or dropping service, let requests stall or fail, then return. Repeat offline and on reconnection. Verify the same guidance session and active stop remain without tapping Resume. Do not publish a report.
- [ ] Test intermittent service and recovery during guidance on both phones in addition to extended airplane mode. Check guidance continuity and route preservation separately from sign-in.

### December 22 · Dallas Divide investigation without devices

- [x] Confirmed Resume appears for active execution. Closing the screen can leave the route active. Neither a failed Operations read nor the navigation error handler directly returns to Today’s Route. The installed iOS Mapbox 3.34.1 cancellation callback traces to cancel controls. The iPhone stack allows a back gesture. No evidence identifies the actual exit.
- [x] Simulated a failed getUser on board open using the shared board’s lookup and load functions with a selected area. Initial load and pull to refresh skipped cached updates and cleared loading without setting a load error. The empty list can say “All clear for now”. With a known driver, the same offline read displayed the saved report. This test did not reproduce a navigation exit.
- [x] Simulated the installed stack router with tabs, active guidance and Operations. One back action returned to guidance. Two returned to tabs. This only demonstrates a possible path. No evidence of two actions on the phone.
- [x] Focused local suite passed 178 checks with no failures. Android Home Base arrival skipped because kotlinc was absent from PATH.
- [ ] Check that unavailable identity or connectivity never looks like confirmed clear conditions. Test saved reports for the verified driver only and recovery after reconnect without leaving the board.
- [ ] Trace screen removals separately from guidance errors, route state, user actions and native dismissal. Check the return from Operations under delayed response and verify a single return leaves guidance active.

### December 22 · Operations and navigation safeguards on both platforms

Local implementation only. These changes are absent from owner builds 112 and 80. The cause of the original interruption remains open.

- [x] Operations uses the same local driver identity as Today’s Route. Changing accounts remounts the board. Each refresh bounds its wait to eight seconds. Failed reads show the driver’s timestamped saved copy when available or an unavailable state. An unavailable posting check alone cannot discard a successful conditions read. Stale replies cannot replace a newer refresh.
- [x] Repeated taps on the board controls are guarded. During active guidance, an ordinary Back or pop requests confirmation. Keep Navigating leaves guidance up. Leave closes the screen and keeps the delivery route active. Explicit End Navigation still ends route execution. A native close behind Operations requests a retry instead of popping the board.
- [x] Settings → Contact Support → View Recent Events shows up to 160 local event timestamps and fixed labels from the last 24 hours. Older entries are filtered on read and dropped on the next write. No automatic upload, free-form errors, accounts, tokens, stops or coordinates. These records cannot reconstruct events before installation.
- [x] Local checks passed. 245 navigation, session and related tests plus 100 Operations and route tests with no skips, including Swift and Kotlin arrival checks. TypeScript, focused lint, diff checks and both development bundle exports passed.
- [ ] iPhone and Pixel separately. Test weak and absent service with and without a saved board. Check timestamp, unavailable message, Try Again, reconnection and account switch. Verify no reports from another account. Do not send a condition.
- [ ] Each phone. Open the board twice rapidly, return twice rapidly and verify the same stop and guidance. Check system Back or swipe, Keep Navigating, Leave, explicit End Navigation, Home Base arrival and sign-out. Verify the route panel’s upper Resume closes the panel, lower Resume reopens the active route and Start Route follows an intentional end.
- [ ] Each phone. Check local events offline and after relaunch. Compare event times with device logs and make sure only timestamps and fixed labels appear. Repeat the parked and prolonged tests above before acceptance.

Implementation files in this pass include `app/(tabs)/(map)/operations.tsx`, `app/(tabs)/(map)/todays-route.tsx`, `app/active-navigation.tsx`, `app/_layout.tsx`, `app/(tabs)/profile/contact-support.tsx`, `utils/navigation-trace.ts`, `tests/navigation-interruption.test.cjs`, `tests/direct-navigation.test.mjs`, `tests/offline-session.test.cjs`, `tests/operations-refresh-integration.test.ts` and this checklist.

### December 22 · Manifest review before going offline

- [x] Shared iOS and Android review cards show imported units and offer optional Intel for a saved stop at the same address in a different unit. Both Dev bundles exported. TypeScript, focused lint and 186 manifest and address tests passed.
- [ ] Use updated Dev on both phones with an empty test draft. Owner builds iPhone 112 and Android 80 predate this change. Record each result on page 9 of the iCloud checklist. Preserve the active route.
- [ ] iPhone · Import the December 22 photo. Verify ACCO Unit 1A and Link Up Unit C. Open Wagner Custom Skis Unit 1B through the blue View Delivery Intel link. Return to the manifest and recheck. Confirm ACCO retains its name, unit and original map pin with no merge, extra warning or change in readiness.
- [ ] Pixel · Repeat the same import, unit, Intel, return and recheck tests.

- [x] Dec 23 iPhone Dev · Screenshots confirm ACCO Unit 1A with the street and saved status, plus Link Up Unit C. Rob created ACCO yesterday. Different-unit Intel remains untested on device.
- [x] Dec 23 Pixel Dev · ACCO Unit 1A and Link Up Unit C visible. ACCO now directly matched its own saved stop, so the optional Wagner link was inapplicable. Different-unit link still needs a separate example on device.

### December 22 · Possible duplicate deliveries

- [x] Rob confirmed that choosing the same saved stop combined all three Todd shipments on the existing build. The new optional blue suggestion uses the existing merge confirmation. Both Dev bundles exported, TypeScript and focused lint passed, and 187 tests passed.
- [ ] iPhone Dev · On page 10 of the iCloud checklist, use the Dec 22 test draft. Verify one blue suggestion for Todd Pasternak and Todd Pastemak at 650 S Park Rd. Cancel and verify 1 + 2 shipments remain. Confirm Merge and verify 3 shipments at one stop. On a fresh import, select the same saved stop and verify the automatic merge still works.
- [x] Dec 23 iPhone Dev · One blue Todd duplicate suggestion and a blue two-shipment count. Rob confirmed Cancel kept both Todd entries separate. Merge produced six stops and three shipments at one Todd stop.
- [x] Dec 23 iPhone Dev · Rob selected Telluride Storage after Recheck and confirmed both remaining matches worked (SNICE Carvings to The Peaks Resort and Spa, Link Up Alpine Fitness to its saved stop).
- [x] Dec 23 · Rob verified Recheck Stop List restored the lost suggestion on iPhone. Shared manual merge now retains only common saved suggestions for matching addresses and units, requiring confirmation. 179 manifest tests, TypeScript and focused lint passed.
- [x] Pixel Dev · Earlier attempts lost the match. After a fresh development bundle, manual Merge on split and rechecked Todd rows (2 + 1) immediately showed Telluride Storage and three shipments, without another Recheck or automatic selection.
- [ ] iPhone and Pixel Dev · Repeat the blue duplicate shortcut on a fresh original import after loading the updated code. Verify Telluride Storage appears immediately for all three shipments before Recheck.
- [x] Dec 23 Pixel Dev · One blue duplicate suggestion. Cancel retained 1 + 2. Merge combined three with review required. On a fresh import selecting Telluride Storage for both combined all three automatically. No route import.

### December 22 · Street and unit in route and navigation views

- [x] Updated shared display formatting for unit-first addresses. Both Dev bundles exported, TypeScript and focused lint passed, and 268 automated tests passed. Stored addresses, coordinates and sequence calculations are unchanged.
- [x] Dec 23 iPhone Dev · Rob confirmed Today’s Route shows ACCO’s street and Unit 1A after import.
- [x] Dec 23 iPhone Dev · Rob confirmed Sequence Stops showed ACCO’s street and Unit 1A before and after dragging it to another position.
- [ ] iPhone Dev · Page 11 of Offline Reliability.pdf. While parked and online, use a separate test route with ACCO. Check 620 Mountain Village Blvd · Unit 1A before and after moving it in Sequence Stops, in collapsed and expanded Today’s Route rows and the next-stop card, then in live navigation and the directions list. Verify the pin and a regular street address. End test guidance.
- [ ] Pixel Dev · Repeat page 11 on Android. Preserve the active route on both phones.

### December 22 · Exact wording in Smart Sequence review reports

- [x] Live migration 20261222155442 added optional submitted_rule_text to private reports. All 17 existing reports verified unchanged. A rolled-back test verified exact multiline text, retry protection, old inserts, length limits and restricted reads. Earlier wording cannot be recovered from the reports.
- [x] Updated Dev code verifies the server copy before confirming a send. Reasons-only reports omit the wording. Personal saving remains independent. Both bundles exported, TypeScript, focused lint and 51 tests passed.
- [ ] iPhone Dev · Online before offline testing, use a genuine preference that is new to this phone. Edit the draft with two lines and punctuation, copy it, send once with personal saving on and check My Routing Rules. Record results on page 12 of Offline Reliability.pdf.
- [ ] Pixel Dev · Repeat with personal saving off. Check that no new personal rule appears.
- [ ] Reviewer · Compare both private reports with the exact final text, including punctuation and line breaks. Verify the reasons and order, one report per send, and no automatic publication. Owner builds 112 and 80 predate this change.

### December 22 · Location recovery after restarting the phone

Owner approved shared iPhone and Android recovery. The iPhone opened over the Denver fallback and reported disabled access despite Always. Apple Maps and a fresh FreightIQ launch located the driver. The startup exception is unknown. No confirmed connection to the earlier guidance interruption.

- [x] Separate permission denial, device services off and temporary location failure. Retry temporary failures, recheck on Locate and resume, and protect a driver-selected map position. Use fresh fixes for routing.
- [x] Local checks passed. All 230 selected tests passed without skips, including six location recovery cases. TypeScript, focused lint and both development bundle exports passed. Denver remains the fallback when no location is available. A fresh Locate can retry after timeout.
- [ ] iPhone and Pixel separately, parked. Restart the phone with access allowed. Open FreightIQ immediately. Check automatic recovery, then Locate without restarting. Pan or select a stop during recovery and verify the map stays put until Locate.
- [ ] Each phone. Check denied permission and system location off separately. Restore each original setting and verify Locate works without force closing. Check FreightIQ wording.
- [ ] Each phone. Repeat after an offline launch. Check route calculation and navigation startup, then parked guidance and Operations through a signal loss. Record build, times and results separately.

## 5. Release

- [ ] Review evidence, unresolved issues and the diff with Rob. Obtain device acceptance.
- [x] December 22 · Updated Navigate & Complete Stops locally for iPhone and Android. After End Navigation, edit the saved route and tap Start Route. Use Resume after an interruption while the route is still active.
- [ ] Review remaining offline Help Center guidance after phone testing.
- [ ] Commit, push, build and distribute only as separately authorized.

References include [route downloads](FreightIQOfflineRouteDownloadV1BuildSpec.md), [cached Intel](FreightIQOfflineStopSnapshotsV1BuildSpec.md), [field notes](../FreightIQFieldTestChanges2026-12-21.md), [Supabase client](https://supabase.com/docs/reference/javascript/initializing), [sign-out](https://supabase.com/docs/reference/javascript/auth-signout), [Supabase sessions](https://supabase.com/docs/guides/auth/sessions), [auth events](https://supabase.com/docs/reference/javascript/auth-onauthstatechange), [user verification](https://supabase.com/docs/reference/javascript/auth-getuser) and [Expo SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/).
