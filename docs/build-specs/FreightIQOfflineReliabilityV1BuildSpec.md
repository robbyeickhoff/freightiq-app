# FreightIQ offline reliability • Build spec and checklist

Updated December 22, 2026 · iPhone and Android · Owner authorized Phases 1 and 2, the four follow-up fixes, Phase 3 investigation the same-driver account update fix and temporary server error handling. Physical acceptance and distribution remain separate.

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
- [ ] Profile prolonged offline guidance on a physical iPhone through renewal, lock and resume. Compare memory and background activity before and after returning. If reports are inconclusive, review local-only timestamps for startup, foreground, memory warning, guidance state and renewal outcome before adding diagnostics. Exclude account details, tokens, stops and coordinates.
- [x] Leave the first redirect unresolved. The timeline distinguishes the manual restart from the earlier in-app interruption.
- [ ] On both phones, confirm that account rejection, account changes and explicit logout still block local access.
- [ ] Verify Driving Alerts offline and after reconnecting on both phones with test accounts. The iPhone Dev app deliberately stops alerts in the background. Use a production-equivalent configuration for this check. Confirm alert expiry, snapshot freshness and account isolation.

## 4. Physical acceptance

**iPhone preflight · December 22.** Rob confirmed App Lock on at 30 minutes in both Dev and production. He recalls possibly selecting restart-only in production. Whether an update changed the setting is unverified. No settings changed. Keep this separate from account sign-in and renewal tests.

**iPhone Dev route preparation · December 22.** Rob added one stop with saved delivery Intel and confirmed the offline download was complete. Rob confirmed live navigation started online. At about 4:58 AM MST Rob confirmed guidance continued with Airplane Mode on and Wi-Fi off, without warnings. The Mac still saw the original Dev process (PID 13138). Rob locked the iPhone for 30 seconds offline and resumed live navigation without a sign-in prompt. After restoring cellular and Wi-Fi, Rob confirmed uninterrupted navigation with no sign-in prompt or errors. Dev PID 13138 remained active. This confirms one short outage and return to service. The 30-minute App Lock threshold, server renewal and repeated outages remain unverified.

**iPhone Dev route preservation · Passed December 22.** After End Navigation, Rob saw the same stop, Start Route and Offline Ready. The route returns to editing by design.

**Pixel Dev route preparation · December 22.** Added one saved stop with Intel to the empty route without importing the pending manifest. Update Needed briefly appeared before Offline Ready. Download details confirmed saved Intel and reports. Started navigation with Driving Alerts off. Android reported no default network in Airplane Mode with Wi-Fi off. Live guidance continued. The same Dev process (PID 10144) survived 30 seconds of screen lock. Service restored while still locked. Android confirmed an active network and the same process. Rob confirmed guidance after unlocking online. Offline unlock remains unverified.

**Pixel Dev second outage and route preservation · Passed December 22.** With no default network, backgrounded Dev for 30 seconds with the screen unlocked. The existing task resumed live guidance offline. After Wi-Fi validated, guidance still showed Pioneer Materials West with no visible sign-in prompt or error. PID 10144 stayed active. End Navigation returned to Start Route with the same stop, Offline Ready, saved Intel and reports, and the untouched manifest draft. Airplane Mode off, Wi-Fi and mobile data on. USB provided Metro. This did not test credential renewal or standalone restart.

Use a separate test route while parked. Start online, confirm a completed download, record the next stop, then disable cellular and Wi-Fi. Use real renewal timing on both devices. Check the correct account after each step.

| Check | iPhone | Pixel |
|---|---|---|
| Lose service during guidance and stay offline through renewal | Initial loss passed, renewal pending | Initial loss passed, renewal pending |
| Lock and resume offline. Confirm App Lock, guidance and next stop before closing | 30-second resume passed, extended test pending | Offline background resume passed, offline unlock and extended test pending |
| Fully close and reopen offline. Verify the driver and route again | Pending | Pending |
| Verify active Driving Alerts through renewal, stale data, reconnect and expiry in a production-equivalent app | Pending | Pending |
| Open under stalled connectivity, verify App Lock and saved work, then reconnect | Pending | Pending |
| Restart device, unlock, open offline and verify app lock | Pending | Pending |
| Confirm next stop, saved Intel, map, directions and covered reroute | Pending | Pending |
| Complete, skip and reorder. Reopen and verify progress | Pending | Pending |
| Restore service, repeat signal loss and verify automatic recovery | First short reconnect passed, repeat pending | Two short outages passed, renewal pending |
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
| Driver Notes | Pending | Pending |
| Approach Details | Pending | Pending |
| Check-In / Driver Entrance | Pending | Pending |

- [x] Check-In / Driver Entrance now uses the same keyboard gap and height limits in its separate contact form. It measures the focused field as it grows, pauses on manual scroll and ignores delayed scrolls from other contact fields. The 500-character limit and draft handling are unchanged. Both development bundles include the change. TypeScript and 34 focused tests passed.
- [ ] In Contact / Check-In, test near the 500-character limit, switch to a contact field and back, verify the draft and cursor, and reopen the keyboard on both phones. Record results on page 8.

## 5. Release

- [ ] Review evidence, unresolved issues and the diff with Rob. Obtain device acceptance.
- [x] December 22 · Updated Navigate & Complete Stops locally for iPhone and Android. After End Navigation, edit the saved route and tap Start Route. Use Resume after an interruption while the route is still active.
- [ ] Review remaining offline Help Center guidance after phone testing.
- [ ] Commit, push, build and distribute only as separately authorized.

References include [route downloads](FreightIQOfflineRouteDownloadV1BuildSpec.md), [cached Intel](FreightIQOfflineStopSnapshotsV1BuildSpec.md), [field notes](../FreightIQFieldTestChanges2026-12-21.md), [Supabase client](https://supabase.com/docs/reference/javascript/initializing), [sign-out](https://supabase.com/docs/reference/javascript/auth-signout), [Supabase sessions](https://supabase.com/docs/guides/auth/sessions), [auth events](https://supabase.com/docs/reference/javascript/auth-onauthstatechange), [user verification](https://supabase.com/docs/reference/javascript/auth-getuser) and [Expo SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/).
