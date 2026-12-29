# FreightIQ Master TODO

> **Purpose**
>
> This document is the authoritative inventory of FreightIQ's actionable work.
>
> It tracks active tasks, future work, maintenance, and completed milestones.
>
> Product direction belongs in **ProductVision.md**.
>
> Priorities and long-term planning belong in **MasterRoadmap.md**.
>
> Engineering standards belong in **EngineeringPlaybook.md**.
>
> This document answers one question:
>
> **"What work exists?"**

---

Last Updated: 2026-12-22

---

# Current Priorities

1. Real-World Testing & Product Polish

Continue learning from real-world driver usage while refining workflows, usability, and overall feel. Prioritize reducing friction over adding new features.

2. Professional Experience

Continue improving the quality, consistency, and polish of the application. Every interaction should feel simple, intentional, and professional.

3. Trusted Foundation

Strengthen reliability, security, release processes, and project infrastructure to build long-term confidence in FreightIQ.

4. Broader Tester Growth

Continue improving onboarding, tester communication, release workflows, and outreach readiness in
preparation for expanding the tester base.

---

# Active Work

## Canada Core Compatibility V1

- [x] Approve the focused
      [Canada Core Compatibility V1 specification](build-specs/FreightIQCanadaCoreCompatibilityV1BuildSpec.md)
      for shared iPhone/Android search, locality, create, and Move Stop behavior (October 26).
- [x] Implement the bounded local US/Canada search and locality contract without a country picker or
      government-feed expansion (October 26).
- [x] Verify live Regina Mapbox locality behavior, all 239 app tests, TypeScript, focused lint,
      41 Move Stop assertions, 7 Canadian-create assertions, and clean public/private database lint.
- [ ] Complete the Saskatchewan development flow; Regina iPhone Simulator launch/location passed.
- [ ] Complete focused physical iPhone and Pixel acceptance for Canadian search, create, reopen,
      reports, Delivery Zone, route, offline, move, and remove/restore behavior.
- [x] Deploy and verify the exact production database migration without altering migration history
      or record counts (October 26).
- [x] Publish source commit `e383933`, create iPhone production build 57, inspect the exact IPA, and
      upload it for the existing one-person `Team (Expo)` internal TestFlight group only.
- [ ] Install and verify that exact iPhone build before any external tester distribution.
- [ ] Keep the Saskatchewan tester invitation and external Early Testers distribution separate.

## Nationwide Operations Area Directory V1

- [x] Approve revising the focused
      [Operations Area Directory V1 specification](build-specs/FreightIQScalableOperationsAreasV1BuildSpec.md)
      around carrier-neutral nationwide areas and contextually relevant official sources.
- [x] Review and approve the revised directory/source contract (October 21).
- [x] Review the candidate Western Colorado and Utah outer service geometry.
- [x] Confirm Missoula as the Montana tester's terminal and first carrier-neutral pilot area.
- [x] Define a candidate Missoula Area using a roughly Grand Junction-sized 160-mile circle centered
      on the public terminal address without requesting additional tester work.
- [x] Review and approve the candidate Missoula Area circle (October 21).
- [x] Approve practical-area boundaries, names, overlap precedence, and legacy-area membership
      (October 21).
- [x] Review and separately approve the completed MDT source contract covering feed selection,
      normalization, attribution/disclaimer, 10-minute conditional polling/caching, and independent
      last-trusted-snapshot safeguards (October 23); no agency outreach is required.
- [x] Implement MDT ingestion, independent health, guarded Montana reads, mobile source controls,
      attribution/notice, and regression coverage locally (October 23).
- [x] Complete focused physical iPhone and Pixel acceptance for Official MDT, including cards,
      details, map return, notice/links, filters, refresh/background behavior, state isolation,
      freshness warnings, and silent fallback when changing to an area with different sources
      (October 24).
- [x] Implement the approved hierarchy, guarded group reads, spatial matching, mobile picker, and
      existing-client compatibility locally (October 21).
- [x] Review the complete local diff and complete focused iPhone acceptance (October 22).
- [x] Complete focused Pixel acceptance (October 23).
- [x] Separately approve, deploy, and production-verify the nationwide directory and Driver Report
      freshness migrations after confirming a current physical backup (October 23).
- [x] Smoke-test the currently distributed production app against the migrated production database
      and confirm legacy Operations and Driver Report reads remain compatible (October 23).
- [x] After confirming a current physical backup, deploy and production-verify the MDT migration and
      authenticated collector while retaining the existing 15-minute official-feed schedule
      (October 24). All four MDT feeds and legacy COtrip/UDOT readers passed backend verification.
- [ ] Keep native builds, tester distribution, and release as separate approval gates.

## Official COtrip + UDOT Conditions V1

- [x] Approve the focused incidents and planned-events build specification.
- [x] Complete and review the bounded local database, ingestion, guarded-read, Operations card,
      source-filter, map-marker, feed-health, disclaimer, and automated verification work.
- [x] Pass the focused physical-iPhone check for official cards, source filtering, disclaimer, and
      supplied-point map markers against sanitized local fixtures (October 15).
- [x] Complete the corresponding focused Pixel check (October 15).
- [x] Approve the UDOT Events and actionable Current Road Conditions specification and bounded local
      implementation (October 19).
- [x] Run the UDOT migration/database verification locally with rollback-only source-isolation,
      permission, snapshot-collapse, and database-lint checks (October 19).
- [x] Complete focused iPhone and Pixel acceptance (October 23).
- [ ] Separately approve any production secret, migration, deployment, schedule, device build,
      commit, or push.

## November 13 Stop Pin Follow-up

- [x] Create Stop passed on iPhone and Pixel: **Pin Looks Right**, **Adjust Pin**, and **Back/Cancel**.
      Reopening each saved stop confirmed the intended pin and address.
- [ ] Verify manual map-pin creation separately.
- [x] **Use This Stop Position** stayed steady in Move Stop on iPhone and Pixel.
- [x] **Move Stop and Save** worked on the first tap on iPhone and Pixel. Reopening confirmed the
      new address and pin, with the Delivery Zone replaced on one stop and cleared on the other.
- [x] Completed the initial pin investigation for CHS in Missoula and Lowe’s in Grand Junction.
      The Lowe’s street-address pin landed on the store roof and the business pin landed about
      235 meters north. The CHS business result returned 4570 N Reserve St, while CHS lists its
      Missoula retail store at 7719 Thornton Dr.
      Keep **Check Stop Location** as is. Revisit the mismatch flag if more cases like Lowe’s appear.

## October 4 Release Fixes

- [x] Accept the local Create Stop name-prefill correction on iPhone and Pixel (October 4).
      Address blank/required-name and business-name POI cases passed; iPhone creation saved.
- [x] Complete focused DZ gesture/save/reopen checks with the existing local freeze correction.
      iPhone new stop/DZ and both-phone relocation/DZ checks passed October 4.
- [x] Approve simplified Move Stop: update address/stop pin, place or clear DZ, retain attached Intel
      and reports unchanged; creator/existing trusted-editor authority (Rob, October 4 revision).
- [ ] Implement and verify [Move Stop Location V1](build-specs/FreightIQMoveStopLocationV1BuildSpec.md)
      within that simplified scope, without report history or Route Builder redesign.
      Local implementation, automated checks and focused iPhone/Pixel relocation acceptance passed
      October 4. Final release diff approval remains pending; Pixel route-specific display/order was
      not separately observed. Local database only; production unchanged.
- [ ] Accept the October 4 native startup patch and preview/wait wording on physical phones.
      Both-phone reload/cold-open and offline preview error/recovery passed October 4. Supported
      deep-link and long-wait minute wording checks remain; automated regression tests pass.
      Auth transport patch omits duplicate expected-network logs only; errors still propagate.
- [x] Approve and install the 17-file additive bot-defense production preparation (October 4).
      Verified current backup/schema/history; existing access preserved, guards/detection/mail off.
      Exact assigned versions and hashes in bot-rollout-production-receipt.json; relocation excluded.
- [x] Reconcile original migration filenames with Supabase-assigned deployment versions before any
      CLI push. Completed October 10 with all 19 receipt hashes preserved; linked history aligns and
      dry run lists only Recoverable Stop Lifecycle V1 plus the later lint-cleanup migration.
- The major Route Builder redesign remains deferred by Rob; only destination synchronization belongs
  to relocation. Bot-defense production and release gates remain separate.

## Operations Driving Alerts

- [x] Approve the bounded [Operations Driving Alerts V1 specification](build-specs/FreightIQOperationsNearbyAlertsV1BuildSpec.md).
- [x] Complete local app implementation, native configuration, and static verification.
- [x] Review the scoped diff, approve development builds, and create iOS/Android internal artifacts.
- [x] Accept the clean-install iPhone permission flow, stationary notification, tap-through, unread
      state, session controls, and related Contact / Check-In and sign-in keyboard fixes.
- [x] Create traceable standalone iOS preview build 7
      (`fa527c6c-eb8e-424d-bb0d-5dd0dc3822b7`) from accepted commit `ee85b5e`.
- [x] Install preview build 7 on the registered iPhone and pass the real-world movement test with
      three successful alerts along the driving route.
- [ ] Test leave-and-return suppression, offline/stale recovery, navigation handoff, force-stop
      behavior, practical battery effect, and the complete Pixel contract.
- [ ] Complete separate privacy and store declaration work before external distribution.

## Real-World Testing

### Goals

- Continue learning from real-world driver usage before expanding major features.
- Validate that recent design improvements reduce friction and improve confidence.
- Use tester feedback to drive polish and refinement.

### Active Tasks

- [x] Approve the [Telluride Route Polygon Classification V1 Build Specification](build-specs/FreightIQRoutingLabTellurideRoutePolygonClassificationV1BuildSpec.md).
- [x] Complete and locally validate the bounded Telluride-route polygon implementation.
- [x] Review and accept the bounded local implementation and diff.
- [x] Separately approve, deploy, and technically verify isolated `classify-route-zones` version 12
      with JWT verification retained and unsigned requests rejected with HTTP 401.
- [x] Reset only the preserved route's Zone Review checkpoint while retaining its manifest, setup,
      and nine stops; verify no learned evidence existed or changed.
- [x] Complete signed-in acceptance on the preserved nine-stop September 2 Telluride route;
      confirmed passed by the Product Owner on September 2, 2026.
- [x] Obtain separate Product Owner commit/push approval and push implementation commit `46bfba1`
      to `clean-main` on September 2, 2026.

- [ ] Continue gathering tester feedback.
- [ ] Observe real-world driver workflows.
- [ ] Identify friction points during normal use.
- [ ] Validate recent workflow improvements.
- [ ] Continue collecting installation and onboarding feedback.
- [ ] Verify Help Center effectiveness with new users.
- [ ] Confirm onboarding successfully communicates FreightIQ's value proposition.
- [ ] Evaluate whether users naturally discover and use the Help Center.
- [ ] Validate Authentication V2 with new testers in installed iPhone and Android builds.

## App

### User Experience

#### Onboarding V2

##### Goals

- Reduce friction before users reach the map.
- Shift detailed education from onboarding into the Help Center.
- Clearly communicate FreightIQ's unique value rather than individual features.

##### Active Tasks

- [x] Review the current onboarding screens with fresh eyes.
- [x] Simplify the onboarding experience.
- [x] Ensure onboarding communicates FreightIQ's unique value.
- [ ] Validate onboarding with new testers.

#### Profile Screen Polish

##### Goals

Continue improving the profile experience to feel simple, clean, and native.

##### Active Tasks

- [x] Refine button styling.
- [x] Improve visual hierarchy.
- [x] Improve spacing and grouping of actions.
- [ ] Continue Apple-quality polish.

---

#### Authentication Screen Polish

##### Goals

Give the completed Authentication V2 screens one consistent, intentional visual hierarchy without
changing their accepted behavior.

##### Active Tasks

- [x] Polish the lower action area of the Welcome Back screen so Forgot Password, Create Account,
      and Email Me a Login Code Instead use consistent alignment, spacing, sizing, and interaction
      treatment.
- [x] Prevent duplicate usernames after trimming surrounding spaces and ignoring capitalization,
      and show a friendly “That username is already taken” message.

---

#### Help Center V2

##### Goals

Continue refining FreightIQ's in-app documentation experience.

##### Active Tasks

- [x] Polish the Help Center cards and shared guide presentation.
- [x] Update Help Center copy and educational content for Intel V2.
- [x] Refresh Help Center guidance for City & Driver Search, App Lock, Locked Personal Intel, and
      shared-sensitive-information warnings; accept the updated guides on iPhone and Pixel.
- [ ] Validate Help Center effectiveness through real-world testing.
- [ ] Continue improving overall Help Center user experience.

---

#### Navigation Review

##### Goals

Create a navigation experience that feels consistent throughout the application.

##### Active Tasks

- [x] Review and correct navigation consistency through Mobile Redesign V2 and the focused Stop
      Preview Return workstream.
- [ ] Validate navigation through continued real-world testing.

##### Live Navigation Polish · Implemented locally, awaiting phone checks

See [field checks](FreightIQFieldTestChanges2026-12-21.md#live-navigation-display--both-phones-pending) before marking these complete.

- [ ] On iPhone and Android, add a thin black line just inside the white speed limit sign.
      Follow the rounded corners and leave a narrow, even white rim on all four sides,
      like the Apple Maps 40 mph reference. Keep the adjacent current speed display unchanged.
- [ ] Add a live compass to iPhone and Android navigation that shows the driver's
      direction of travel in both map modes. For example, when driving east, the compass
      should read E even when the vehicle arrow points straight up in heading-up mode.
      Keep the existing orientation button behavior unchanged.
- [ ] On iPhone and Android, make the “Next stop” divider in the expanded turn list
      easier to spot between arrival and the first turn toward the next stop. Keep the
      turn instructions visually prominent. Use a slightly taller navy strip with gently
      rounded corners. Place a small FreightIQ orange location pin on the left, followed
      by an orange “NEXT STOP” label and the address in bold white.

---

#### Route Builder V1

##### Goals

Give drivers a dependable, manually ordered Today's Route without claiming to optimize freight
sequence or duplicating Routing Lab intelligence.

##### Active Tasks

- [x] Approve the focused [Route Builder V1 Build Specification](build-specs/FreightIQRouteBuilderV1BuildSpec.md).
- [x] Implement the account-scoped local route, saved-stop addition, center Route tab,
      accessible manual ordering, completion, next-stop navigation, stale-day handling, and safe stop
      reconciliation.
- [x] Pass TypeScript, focused route tests, lint with only the existing warning baseline, and local
      iOS and Android production bundles.
- [x] Complete focused physical iPhone and Pixel acceptance and approve the implementation for
      commit and push.

---

### Stop Intel Contribution Workflow

#### Goals

Validate the completed Intel V2 experience through real-world driver use before making further structural changes.

#### Active Tasks

- [ ] Continue real-world validation of Operational Essentials.
- [ ] Validate whether Back In should remain before Delivery Zone.
- [ ] Observe whether drivers naturally use Additional Driver Intel.
- [x] Validate Intel V2 on Android and additional screen sizes.
- [x] Update Help Center guidance to reflect Intel V2 before the next broader tester release.
- [x] Collapse saved Contact / Check-In cards into compact summaries that expand individually for
      editing, with newly added contacts opening automatically; accept on iPhone and Pixel.

### Map

##### Goals

Continue improving map reliability, stop discovery, and rendering performance.

##### Active Tasks

- [x] Complete the approved 2026-08-03 Search Relevance and Preview Card hydration correction,
      including production migration recovery, corrected server-side search verification, strong
      distant FreightIQ name/address matches, nearby ordering, new-place separation, and reconciled
      Preview Card hydration on physical iPhone and Pixel.
- [ ] Continue monitoring stop-marker loading and color accuracy.
- [ ] Continue monitoring repeated Show/Hide Stops interactions for stability.
- [ ] Continue monitoring repeated Preview Card interactions for stability.
- [ ] Validate the polished Nearby Stops workflow with broader tester use.
- [ ] Conduct a focused place-search provider review comparing Mapbox, Google Places, and platform-specific Apple/Google search before deciding whether to keep or remove Mapbox. Review result quality, storage rights, pricing, attribution, cross-platform consistency, and migration risk.

---

### Code Cleanup

##### Goals

Reduce development noise while preserving useful diagnostics.

##### Active Tasks

- [ ] Remove temporary debug logging.
- [ ] Remove leftover development logging.
- [ ] Preserve useful diagnostics while reducing console noise.

## Website

### Goals

Continue improving FreightIQ's public presence through a professional, trustworthy, and easy-to-understand website.

### Active Tasks

#### User Experience

- [x] Add, visually accept, and deploy the public `/why` page telling FreightIQ's founder story,
      linked from the homepage and footer and included in the sitemap.
- [x] Add, visually accept, and deploy the public `/faq` page with common driver questions, a
      compact collapsible layout, a footer link, and sitemap coverage.
- [ ] Continue production monitoring of the completed Sunrise System website and its Contact and
      Early Access forms.

## Security & Trust

### Goals

Strengthen the systems, infrastructure, and safeguards that quietly build user confidence. Most of this work will never be visible to drivers, but they should experience the results every time they use FreightIQ.

### Active Tasks

- [x] Add an in-app pathway for users to initiate deletion of their FreightIQ account and associated personal data.
- [ ] Complete [Recoverable Stop Lifecycle V1](build-specs/FreightIQRecoverableStopLifecycleV1BuildSpec.md).
      Local migration, owner removal/restore, private lifecycle evidence, merge tombstones, immediate
      Undo and Recently Removed Stops are implemented. Hosted deployment and physical iPhone/Pixel
      acceptance passed October 10, including the corrected Today’s Route removal behavior. Scoped
      commit/push, native production builds and distribution remain separately gated.

#### Small-Screen Operations Usability

- [x] Improve and accept Operations on small screens: upper controls scroll, spacing is reduced,
      Driving Alerts remains readable and reachable, and larger-text filter controls remain usable.
      Focused iPhone/Pixel layout acceptance passed October 7; installed iOS51/Android32 Operations
      smoke checks and Product Owner candidate acceptance completed October 9.

#### Offline Contribution Reliability

- [ ] After Bot Scrape Protection V1, design and build coordinated offline capture/upload for
      Operations posts, new stops and Intel updates. Preserve drafts, distinguish local from uploaded
      state, prevent duplicate retries, respect Operations expiry, and handle Intel attached to a
      not-yet-uploaded stop. The existing Operations Offline Outbox draft is input, not an approved
      three-flow implementation contract; review the combined specification before implementation.
      November30: owner separately approved the bounded new-stop/shared-Intel edit path. Local
      queue/status/conflict handling and additive server receipt migration are prepared; server
      deployment is approved, applied and verified; both-phone weak-signal acceptance is pending. Operations outbox,
      media and Locked Personal Intel are outside this narrower implementation.

#### Security Audit

- [x] Harden and verify production stop-write Row Level Security, constraints, and grants.
- [x] Review and approve the Bot Scrape Protection V1 behavior contract and complete its read-only
      production verification gate.
- [ ] Implement and verify bounded authenticated stop-data reads, removal of broad anonymous
      enumeration, shadow abuse monitoring, and driver-safe progressive enforcement without
      limiting stop creation.
  - [x] Build and locally verify the bounded authenticated read foundation and migrate current
        mobile/website read consumers.
  - [x] Replace current mobile stop/report/vote mutation paths with locally verified, bounded
        server operations that continue working after simulated client table-grant closure.
  - [ ] Stage the actual legacy-grant closure behind compatible installed-build acceptance and an
        approved older-client rollout/rollback plan.
  - [x] Add and locally verify the privacy-approved, 30-day, alert-only shadow telemetry candidate;
        no production numerical enforcement threshold, throttle, or block is enabled.
  - [x] Complete October 2–3 targeted iPhone/Pixel Operations throttle, contribution, offline and
        blocked-author visibility checks using local fictional fixtures; see the build spec for
        exact coverage and exclusions. This does not complete release gates.
  - [x] Complete targeted final-candidate iPhone/Pixel stop-library contribution/throttle and
        saved-unread-alert removal while a Driving Alerts session remains active (October 3).
  - [ ] Finish operator alerts/response tools, hosted parity and production calibration before cutover.
- [ ] Complete the broader Supabase Row Level Security review outside the accepted stop-write scope.
- [x] Restrict shared stop updates to stop owners and approved trusted editors.
- [x] Restrict anonymous business contact and check-in field access.
- [x] Constrain Early Access inserts to applicant-controlled fields.
- [x] Make the legacy entrance-photo bucket private, remove app-user policies, and preserve its
      archived objects without exposing them in the app.
- [x] Remove obsolete token-bearing Auth URL session handling while preserving in-app code flows.
- [ ] Review anonymous and authenticated execution access to `public.rls_auto_enable()`.
- [ ] Review Authentication permissions and enable leaked-password protection when supported.
- [ ] Review older RLS initialization-plan performance warnings.
- [ ] Review API key management.
- [x] Prioritize, document, implement, and verify the approved pre-build security-remediation scope.
- [x] Complete focused physical-iPhone acceptance for the approved pre-build security remediation.

---

#### Driver Data Protection

##### Goals

Help drivers contribute useful operational knowledge without accidentally sharing sensitive information. Shared Driver Reports must remain separate from any future owner-only Private Intel feature.

##### Active Tasks

- [ ] Discourage gate codes in shared Driver Reports.
- [ ] Discourage alarm codes in shared Driver Reports.
- [ ] Discourage access credentials in shared Driver Reports.
- [ ] Encourage operational delivery guidance instead of sensitive information.
- [ ] Evaluate warning prompts before saving potentially sensitive information.
- [ ] Preserve the rule that private credentials must never appear in shared reports, search results, contribution attribution, Founding Driver views, or public/admin recognition surfaces.

---

#### Reliability

##### Goals

Continue improving reliability so FreightIQ consistently behaves as drivers expect.

##### Active Tasks

- [ ] Continue monitoring Android stability.
- [ ] Continue monitoring production reliability.
- [ ] Investigate recurring issues discovered during real-world testing.

## Professional Email & Communications

### Goals

Maintain the completed professional email foundation and finish the supporting communication assets
and account organization needed for tester growth.

### Active Tasks

#### Communication Assets

- [ ] Update email signatures.
- [ ] Update tester communication templates.
- [ ] Update business cards with the professional email address.
- [ ] Audit FreightIQ for any remaining obsolete Proton email references.

---

#### Account Organization

##### Goals

Ensure FreightIQ's communication accounts remain simple, maintainable, and clearly owned.

##### Active Tasks

- [ ] Review the long-term Proton account structure.
- [ ] Determine which addresses should remain primary accounts versus aliases.
- [ ] Document the final communication account strategy.

## Release Process

### Goals

Establish a consistent, repeatable release process that produces reliable builds, clear tester communication, and confidence before every release.

### Active Tasks

#### Build Verification

- [x] Prepare the approved replacement iPhone and Android candidates and place them in TestFlight
      and Google Play Closed testing – Alpha for installed-build validation.
- [ ] Verify the corrected Android launcher assets in the next Android candidate build.
- [x] Verify Navigation App Choice installed-app detection in native iPhone and Android candidates.
- [x] Verify standalone iPhone stability and dynamic text-size behavior outside Expo Go.
- [ ] Continue verifying iPhone builds before release.
- [ ] Continue verifying Android builds before release.
- [ ] Continue refining the TestFlight release workflow.
- [ ] Continue refining the Google Play release workflow.
- [ ] Keep release checklists up to date as the process evolves.

---

#### Tester Communication

- [ ] Continue improving tester communication workflows.
- [ ] Maintain reusable Android tester email templates.
- [ ] Investigate unreliable Google Play tester notification emails.
- [ ] Verify testers receive release instructions when expected.

---

#### Release Readiness

- [ ] Review release process before broader tester expansion.
- [ ] Verify release documentation remains current.
- [ ] Continue simplifying the release process while maintaining reliability.

## Engineering & Maintenance

### Goals

Maintain a reliable, maintainable, and well-engineered codebase while continuing to improve the development workflow.

### Active Tasks

#### Expo & Dependencies

- [ ] **Before April 2027: update iOS production builds to Xcode 27 / iOS 27 SDK or newer.**
      Apple accepted Build 81 but sent advisory ITMS-90725 because it used the iOS 26.5 SDK.
      Rob deferred this maintenance on November 18 to preserve the current routing/navigation
      field-test focus. Revisit by February 2027, verify current Apple/Expo requirements, pin a
      supported build image, and verify the finished package plus physical-iPhone launch,
      navigation and Live Activity behavior before owner-only TestFlight distribution.
      This is deferred maintenance, not authorization to change or release a build.
      References: https://developer.apple.com/app-store/submitting/ and
      https://docs.expo.dev/build-reference/infrastructure/.
- [x] Complete the approved isolated Expo SDK 54 to SDK 57 upgrade and physical iPhone/Pixel
      acceptance defined in
      [FreightIQExpoSDK57UpgradeBuildSpec.md](build-specs/FreightIQExpoSDK57UpgradeBuildSpec.md).
- [ ] Keep Expo SDK and supporting packages current after the SDK 57 upgrade.
- [ ] Verify iOS after dependency updates.
- [ ] Verify Android after dependency updates.
- [ ] Separate maintenance updates from feature work.

---

#### Development Workflow

- [ ] Continue refining the Product Owner → Approved Build Specification → Direct Codex Implementation → Review workflow.
- [ ] Continue improving reusable component architecture.
- [ ] Continue reducing duplicate implementations.
- [ ] Continue improving project documentation.

---

#### Code Quality

- [x] Resolve the false website demo import failures by excluding the separate nested website
      repository from the mobile TypeScript project; verify mobile TypeScript plus website TypeScript
      and lint independently.
- [ ] Continue reducing technical debt where appropriate.
- [ ] Continue simplifying implementations without changing behavior.
- [ ] Continue protecting stable production code during refactors.

## Routing Lab

### Goals

Advance the isolated Routing Lab in approved vertical slices without allowing it to displace
higher-priority adoption, reliability, tester, or release work. Routing Lab is an important
long-term FreightIQ capability and remains active when time allows. Slices 1, 2, and 3 are
complete. The connected manifest-to-Test-Route learning loop is deployed in the independent
Routing Lab production environment and ready for real-workday field use.
Field-trial readiness is measured against the
[Routing Lab Field Metrics](routing/RoutingLabFieldMetrics.md) scorecard.

- [ ] Complete the approved canonical physical-address learning fallback through its separately
      approved database, Edge Function, website, and live-acceptance gates.
  - [x] Deploy and verify the isolated Routing Lab database migration, canonical-key backfill, and
        legacy website save compatibility.
  - [x] Deploy and verify `classify-route-zones` version 5 with JWT verification retained.
  - [x] Deploy and technically verify Routing Lab production deployment
        `dpl_29rwuJbqjkKArAgPxGdzuoDbSeoZ`.
  - [ ] Complete signed-in live acceptance with a genuinely new Test Route.

### Active Tasks

- [x] Review and approve the focused
      [Grand Junction Multi-Parent Flow design](design/RoutingLabGrandJunctionMultiParentFlow.md).
      The documented
      perfect-load order is `Yard → Fruita → West → River Road → Airport → Downtown / The Hole → East → Yard`;
      implementation must treat it as a soft, explainable preference and must not learn one-day
      trailer-loading exceptions as permanent macro flow.
- [x] Review and approve the bounded
      [Grand Junction Multi-Parent Flow V1 Build Specification](build-specs/FreightIQRoutingLabGrandJunctionMultiParentFlowV1BuildSpec.md)
      before any implementation begins.
- [x] Complete and locally verify the approved Grand Junction Multi-Parent Flow V1 implementation.
- [x] Review and approve the scoped Grand Junction Multi-Parent Flow V1 diff.
- [x] Separately approve, deploy, and technically verify the isolated `propose-manifest-route`
      update before signed-in live acceptance or any Git action.
- [x] Complete signed-in live acceptance with a mixed-parent Grand Junction Test Route and verify
      that the proposal follows the documented active-parent order rather than manifest order.
- [x] Approve the separate Git gate for the accepted Grand Junction Multi-Parent Flow V1 work.

- [x] Review and approve the focused [Grand Junction Geocoding and Polygon Classification V1 Build
      Specification](build-specs/FreightIQRoutingLabGrandJunctionGeocodingPolygonClassificationV1BuildSpec.md).
- [x] Verify Mapbox Permanent Geocoding billing readiness and configure the isolated server-only
      `MAPBOX_GEOCODING_TOKEN` secret; replace the mismatched stored value after a direct permanent-
      geocoding request proved the working token and verify the remote fingerprint.
- [x] Deploy and technically verify isolated `classify-route-zones` version 8 with JWT verification
      retained.
- [x] Deploy and technically verify Routing Lab production deployment
      `dpl_FtkiZSShhAzugSfPYrXd7Qh99sny`.
- [x] Redeploy and technically verify the leading-suite address correction in isolated
      `classify-route-zones` version 9 with JWT verification retained.
- [x] Repeat signed-in acceptance with a genuinely new Grand Junction Test Route and verify 12 of
      13 stops receive proposals while one genuine Parent/Micro geometry conflict remains unresolved.
- [x] Convert the Product Owner's refined GJ master KMZ into the preserved `gj-v1` plus local
      `gj-v2` geometry candidate; verify 519 Ligrani Lane resolves to Downtown / The Hole and Hole A
      while retaining the boundary-adjacent safety flag.
- [x] Deploy and technically verify `gj-v2` in isolated `classify-route-zones` version 11 with JWT
      verification retained and unsigned requests rejected with HTTP 401.
- [x] Repeat signed-in acceptance for `gj-v2` and verify 519 Ligrani Lane classifies as Downtown /
      The Hole and Hole A after an approved one-route Zone Review reset.
- [ ] Advance through the separate Git gate.

- [x] Establish the isolated Routing Lab application and validation boundary.
- [x] Load and replay the frozen GR-001 baseline proposal.
- [x] Track the active route and stop outcomes.
- [x] Capture out-of-order route corrections and driver reasons.
- [x] Implement end-of-day lesson review and approval.
- [x] Approve the expected GR-001 sandbox lesson.
- [x] Rerun GR-001 and verify the approved lesson changes the next proposal.
- [x] Verify fixture reset behavior and complete the Slice 1 acceptance matrix on the private
      deployed phone experience.
- [x] Add ordered multi-photograph manifest intake with HEIC preparation and previews.
- [x] Extract only the approved business or consignee, address, and optional PRO fields through the
      server-only Routing Lab boundary.
- [x] Propose driver-reviewed physical-stop groupings with uncertainty, editing, merging,
      separation, removal, and manual addition.
- [x] Save private manifest photographs, extraction evidence, corrections, and confirmed stops;
      restore unfinished work after refresh or sign-in and delete only the selected import.
- [x] Complete the controlled two-photograph Slice 2 acceptance matrix and verify that production
      FreightIQ, GR-001, and sandbox lessons remain unaffected.
- [x] Complete Slice 3 Unit 1: separate reusable Test Route behavior from the frozen `GR-001`
      fixture, introduce stable identifier-based domain types, and prove the accepted fixture remains
      unchanged.
- [x] Complete Slice 3 Unit 2: hand confirmed manifest stops into a separate draft Test Route and
      add persistent route setup.
- [x] Complete Slice 3 Unit 3: propose operational zones, expose uncertainty, and require driver
      approval of every classification before sequencing.
- [x] Complete Slice 3 Unit 4: generate and validate the structured route proposal, then support
      driver review and planned-correction reasons.
- [x] Complete Slice 3 Unit 5: run manifest-derived routes through the reusable execution and
      correction loop with refresh recovery.
- [x] Complete Slice 3 Unit 6: review real-route lessons, record driver-approved correction impact
      and vehicle positioning, and verify scoped lesson replay.
- [x] Complete the controlled Slice 3 acceptance matrix while preserving `GR-001`, manifest
      evidence, and production FreightIQ isolation.
- [x] Approve the focused [Grand Junction Micro-Zone Learning Build Specification](build-specs/FreightIQRoutingLabGrandJunctionMicroZoneLearningBuildSpec.md), including the 19-zone candidate taxonomy, canonical `Downtown / The Hole` parent, and preferred-not-fixed sequence model.
- [x] Complete the local Grand Junction Micro-Zone implementation: primary-parent setup context,
      parent-first review, validated private exact-address evidence, learned proposals, preferred
      baseline proposal context, compatibility, clean replay, and focused checks.
- [x] Complete Product Owner diff and interface approval for Grand Junction Micro-Zone Learning.
- [x] Separately approve, apply, and production-verify the one Grand Junction Micro-Zone Learning
      migration without seeds or role changes.
- [x] Separately approve, deploy, and verify `classify-route-zones` version 3 and
      `propose-manifest-route` version 6 with JWT verification preserved.
- [x] Separately approve, deploy, and verify Vercel production deployment
      `dpl_9RdZCdBuYctqZqvhT7ywmyMyYPkp` and its canonical production alias.
- [x] Complete signed-in live phone acceptance for primary-parent setup, parent/Micro Zone review,
      cross-parent exceptions, save/reload, learned proposals, and preferred-but-overridable ordering.
- [x] Approve and complete the
      [Telluride-Area Micro-Zone Learning Build Specification](build-specs/FreightIQRoutingLabTellurideMicroZoneLearningBuildSpec.md):
      add Ophir as Mountain Village's first preferred Micro Zone, expose all eight Mountain Village and
      three Downtown Telluride Micro Zones through the shared review and exact-address learning system,
      preserve historical parent-only routes, and keep Lawson Hill / Society as its own parent zone.
- [x] Production-verify migration `20260823233000_extend_telluride_micro_zone_learning.sql`,
      `classify-route-zones` version 4, `propose-manifest-route` version 7, and Vercel deployment
      `dpl_8r2YFZ3eXYaHZ78XoHAFBwgejpiD`; complete signed-in phone acceptance including the focused
      non-GJ picker-order correction.
- [x] Run the first real-workday Routing Lab field trial and capture only observed friction,
      incorrect behavior, or unreliable learning for focused follow-up.
  - [x] Correct the false approved-lesson replay conflict for a legitimate return to a Grand
        Junction parent zone while preserving the continuous Grand Junction macro-block guard.
  - [x] Deploy and technically verify isolated `propose-manifest-route` version 12 with JWT
        verification retained and unsigned requests rejected with HTTP 401.
  - [x] Complete signed-in phone acceptance: **Replay with approved lessons** successfully
        regenerated the completed September 11 Grand Junction route.
  - [ ] Advance the accepted replay correction through the separate Git gate.

## Feature Backlog

### Goals

Capture approved feature work that aligns with FreightIQ's long-term product direction but is not part of the current development focus.

### User Experience

#### Offline Stop Cache

- [x] Design and implement a true driver-usable offline stop snapshot that includes the last successfully loaded
      shared Driver Reports/Core Intel, a visible **Offline copy** and **Last updated** time, honest
      stale-data treatment, reconnect refresh, and account/logout/block privacy invalidation. Preserve
      the stricter Locked Personal Intel boundary. Draft prepared October 24 in
      [Offline Stop Snapshots V1](build-specs/FreightIQOfflineStopSnapshotsV1BuildSpec.md). The
      specification and bounded local candidate were approved October 24; iPhone and Pixel acceptance,
      production backend installation, documentation, commit, and push completed October 24. Native
      builds and tester distribution remain separate gates.
- [x] Separate deliberately saved offline stops from automatically maintained working data. Audit and
      migrate the current `PINS_KEY` / `VIEW_CACHE_KEY` behavior so newly created stops and older map
      view entries do not silently inflate the user-facing **Cached Stops** count or imply deliberate
      offline availability. The accepted implementation keeps those stores as working map data and
      counts only explicit account-scoped snapshots as offline saves.

#### Near-Term Search Expansion

- [x] Implement [City & Driver Search V1](build-specs/FreightIQCityDriverSearchV1BuildSpec.md)
      and push it to canonical `clean-main` in `30a608f`:
      use the existing map-search entry point, grouped All results, and All / Stops / Cities / Drivers
      scope controls.
- [x] Open city results as list-first FreightIQ stop collections with compact counts and an optional
      Map view; focused physical-iPhone acceptance passed.
- [x] Open driver results as list-first collections of all visible, durably attributable shared
      contributions with compact distinct-stop counts and an optional Map view.
- [x] Complete the focused City & Driver Search functional acceptance flow on physical iPhone and
      Pixel, including grouped scopes, both collection types, List/Map, Preview Card, and return state.
- [x] Complete remaining integrated acceptance for large text, VoiceOver, TalkBack, reduced motion,
      and representative regression cases before commit, push, build, or release.
- [x] Correct and production-verify City collection Core Intel completeness so visible shared
      Driver Report values and the saved Delivery Zone match the existing Preview Card; Alpine Lumber
      now returns `4/4 Core Intel` with one visible Driver Report, and all 19 focused database tests
      pass.
- [x] Define the approved V1 result labels, privacy boundaries, ranking direction, list-first
      collections, and scope-control interaction; combined city/driver filtering remains outside V1.
- [x] Complete the authorized City & Driver Search V1 Phase 1 read-only production, repository,
      provider, locality, attribution, and trust-boundary investigation.
- [x] Review and approve the Phase 1 structured-locality, reviewed-backfill, authenticated-function,
      permission, and future locality-capture contract before implementation.
- [x] Prepare the read-only, stop-ID-specific existing-stop locality mapping: 223 of 237 visible
      stops approved and 14 approved deletion candidates held out of the backfill.
- [x] Review and approve the exact existing-stop locality mapping before generating any production
      backfill operation.
- [x] Complete the read-only production dependency audit for the 14 approved deletion candidates:
      seven linked reports and one entrance-photo object require controlled cleanup.
- [x] Prepare the recoverable production cleanup procedure for the 14 deletion candidates.
- [x] Review, separately approve, execute, and production-verify the complete cleanup procedure:
      14 stops, seven linked reports, and one entrance-photo object removed; protected keep records
      preserved.
- [x] Complete the focused Product Owner decision review for the 21 held locality exceptions: eight
      resolved and thirteen marked as deletion candidates.
- [x] Implement the approved Telluride–Mountain Village discovery relationship locally without
      rewriting factual Mountain Village locality values.
- [x] Review and approve the four stops created after the original locality snapshot: Sheridan
      Opera House and Zinque Design as Telluride, La Piazza del Villaggio Ristorante as Mountain
      Village, and Ouray County Road & Bridge as Ridgway.
- [x] Prepare the exact guarded 227-stop production locality backfill runbook and preserve its
      separate execution approval gate.
- [x] Complete City & Driver Search V1 Phase 2 local database readiness: clean replay, pre-Phase-2
      removal, forward restoration, 18 focused tests, schema lint, and both advisors verified.
- [x] Prepare the exact production schema migration runbook and verify the linked dry run contains
      only the one approved Phase 2 migration with no seed or role changes.
- [x] Resolve the production-backup gate by upgrading to Pro and verifying a completed physical
      backup; apply and production-verify the separately approved Phase 2 schema migration with 227
      visible stops preserved and zero locality rows populated.
- [x] Separately approve, execute, and production-verify the exact guarded 227-stop locality
      backfill; all approved locality tuples match, no null or partial visible tuple remains, and both
      existing stop search and new city search pass authenticated smoke checks.
- [ ] Complete installed-build acceptance of City & Driver Search V1 in iOS build 40 and Android
      version code 24 before broader tester expansion or public release.
- [ ] Recent Cities.
- [ ] Save Today's Stops.

---

#### Biometric Access

- [x] Add optional biometric unlock to the FreightIQ mobile app after Near-Term Search Expansion is complete. Use Face ID on supported iPhones and the Android system biometric prompt for fingerprint or supported face authentication.
- [x] Treat biometrics as a secure device-local unlock for the driver's existing Supabase session, not as a replacement account system. Require a normal sign-in first and preserve email/password recovery and fallback.
- [ ] Add passkey sign-in to the Founding Drivers Dashboard when the supporting Supabase implementation is mature enough for production use. Allow the device to unlock the passkey with Face ID, fingerprint, supported face authentication, or screen lock.
- [ ] Verify session handling, device enrollment and removal, fallback, recovery, logout, lost-device behavior, and iPhone/Android compatibility before release.
- [x] Complete the Biometric Access V1 implementation and core physical iPhone/Pixel acceptance before building Locked Private Intel so the secure device-unlock foundation can inform protection of gate codes and other owner-only information. Preserve system-fallback, lockout, and broader accessibility checks as release acceptance gates.

---

### Driver Experience

- [x] Build the approved Locked Personal Intel V1 contract: one owner-only stop note in a dedicated
      Supabase table, strict Row Level Security, biometric confirmation on every protected open,
      immediate concealment on exit/background, account-deletion cleanup, and conflict-safe stop
      merging. The threat model is complete; V1 uses owner-only Supabase access plus device unlock and
      makes no end-to-end or zero-knowledge encryption claim.
- [x] Add conservative shared-sensitive-information safeguards that warn on explicit gate-code,
      password, passcode, and contextual access-PIN wording and offer an authenticated handoff to
      Locked Personal Intel without losing unrelated report edits; accept on iPhone and Pixel.
- [x] [Operations Board V1](build-specs/FreightIQOperationsBoardV1BuildSpec.md): implemented and
      accepted for the six broad pilot regions with self-expiring conditions, eligible Founding Driver
      contributions, map pins, foreground nearby confirmation, offline recovery, reporting, private
      moderation, and lifecycle handling. Committed in `7d6e9c7`; iOS build 47 and Android code 29 were
      created from follow-up commit `5018117`. Installed-candidate acceptance and broader distribution
      remain release gates in `docs/CurrentBuild.md`.
- [x] [Route Builder V1](build-specs/FreightIQRouteBuilderV1BuildSpec.md): accepted on physical
      iPhone and Pixel, committed, and pushed in `8d3280b`.
- [x] [Route Overview Map V1](build-specs/FreightIQRouteOverviewMapV1BuildSpec.md): accepted on
      physical iPhone and Pixel and committed in `66a9834`. The selected map-first view shows numbered
      upcoming stops, muted completed stops, fit-to-route framing, explicit list and navigation actions,
      and direct Preview Card access without optimization or road-valid routing claims.
- [ ] [Return to FreightIQ Live Activity](design/ReturnToFreightIQLiveActivity.md) — iOS: after
      handing a stop off to Apple Maps, Google Maps, or Waze, provide a persistent Lock Screen and
      Dynamic Island control that deep-links back to the active route context. Treat this as a one-tap
      return experience, not automatic app reopening when navigation ends. Do not prepare a Build
      Specification or begin implementation until Route Builder completes at least one week of
      real-world field testing and the recurring return problem is confirmed.
- [ ] **Share a Stop** — Confirmed future feature for iPhone and Android. From Stop Details,
      let a driver copy or send a single link using the phone’s share menu. Open the stop in
      FreightIQ when installed, respecting the recipient’s access. Otherwise open a mobile
      webpage without requiring an account. Show the business name, address, saved delivery
      location on a map and a Download FreightIQ button. Let the sender choose a stop contact’s
      name and phone number to include. Decide how to protect contact details on forwarded links
      before implementation. Exclude private notes, access codes and driver identities. FreightIQ
      has no separate driver entrance pin. A directions button remains undecided.
- [ ] Improve Driver Reports consumption.
- [ ] Continue refining route knowledge workflows.

---

### Fleet Experience

- [ ] Fleet manager tools.

---

### Intelligence

- [ ] AI-assisted delivery intel.
- [ ] Operational knowledge preservation features.

---

# Parking Lot

### Goals

Preserve worthwhile ideas without allowing them to distract from FreightIQ's current priorities.

Ideas in the Parking Lot are intentionally unscheduled. They may eventually move into the Feature Backlog, or they may remain here indefinitely.

### AI & Intelligence

- [ ] AI Assistant.
- [ ] AI Route Intelligence.
- [ ] Manifest Scan / Route Intel Lookup.
- [ ] Operational Analytics.
- [ ] Route Knowledge Extraction.

---

### FreightIQ Widgets

- [ ] Explore home-screen and Lock Screen widgets after Route Builder is functional.
- [ ] Start with a small and medium **Next Stop Widget** showing the consignee, shortened address,
      key non-sensitive notes or hazard flags, ETA or stop number, and a deep link to that stop in
      FreightIQ.
- [ ] Consider a medium or large **Today's Route Snapshot** with completed and remaining stop
      counts, the next two or three stops, and a rough time-remaining estimate.
- [ ] Consider **Stop Notes / Hazards**, **Daily Progress**, and **Quick Actions** widgets for
      glanceable stop guidance, route progress, opening the next stop, adding a note, marking a stop
      complete, and viewing the full route.
- [ ] Consider Lock Screen accessory formats: circular stop count or initials, rectangular next
      consignee plus a short note, and inline next-stop text.
- [ ] Keep private information such as gate codes off widgets while the device is locked. Show only
      non-sensitive notes or a generic private-note indicator until the device is unlocked.
- [ ] Use the Sunrise System visual language: charcoal background with restrained copper and
      sunrise-orange highlights.

---

### Fleet Operations

- [ ] Dispatcher workflows.
- [ ] Fleet manager platform.
- [ ] Saved Routes.

---

### Future Intelligence

- [ ] Weather Intelligence.

---

### Future Opportunities

- [ ] Evaluate ideas discovered during real-world testing that do not yet justify active development.
- [ ] Continue collecting long-term product ideas without allowing them to disrupt current priorities.

---

# Completed Milestones

## Product

### Help Center V1

Completed

- ✓ Established reusable Help Center architecture.
- ✓ Completed Getting Started.
- ✓ Completed Finding Stops.
- ✓ Completed Understanding Stop Intel.
- ✓ Completed Contributing Stop Intel.
- ✓ Completed Using the Map.
- ✓ Standardized Help Center layout and navigation.

---

### Intel V2

Completed

- ✓ Established Operational Essentials: Truck Fit, Delivery Type, Back In, and Delivery Zone.
- ✓ Standardized Truck Fit and simplified contribution.
- ✓ Added the Delivery Zone satellite preview, full-map view, and focused management workflow.
- ✓ Retired Delivery Zone photos.
- ✓ Created Additional Driver Intel.
- ✓ Created Manage Stop with business-name and address editing.
- ✓ Added clear report save states and keyboard-safe form behavior.
- ✓ Aligned Driver Reports with the Intel hierarchy.
- ✓ Completed physical-iPhone functional and polish validation.

---

### Preview Card V2

Completed

- ✓ Mirrored the four Operational Essentials in a two-column summary.
- ✓ Added truthful checking and loading states.
- ✓ Simplified and reorganized Preview Card actions.
- ✓ Added a polished close control.
- ✓ Stabilized stop visibility and repeated Preview Card interactions.
- ✓ Completed physical-iPhone functional and polish validation.

---

### Map Stop Discovery Polish

Completed

- ✓ Prevented unloaded stops from temporarily appearing as red no-intel stops.
- ✓ Stabilized Show/Hide Stops visibility behavior.
- ✓ Polished the Nearby Stops selection sheet.
- ✓ Visually separated Cancel from selectable stop rows.
- ✓ Verified repeated stop-selection workflows on a physical iPhone.

---

### Map Redesign

Completed

- ✓ Reduced visual clutter.
- ✓ Improved map controls.
- ✓ Simplified map workflows.
- ✓ Improved overall organization.

---

## App

### App Store Trust & Safety

Completed

- ✓ Added in-app Support, Privacy Policy, Community Guidelines, reporting, contributor blocking,
  moderation, and permanent account deletion.
- ✓ Deployed and verified the required production database migrations, authenticated account-
  deletion function, and public website policy changes.
- ✓ Verified reporting, duplicate-report handling, blocking and unblocking, moderation,
  keyboard behavior, and permanent account deletion on physical iPhone and Pixel devices.
- ✓ Verified hosted deletion of disposable accounts with and without contributed stop data,
  preserving neutral stop facts only after de-identification.
- ✓ Accepted and pushed the implementation in `73e8fda` on 2026-08-09; installed-candidate and
  broader accessibility acceptance remain release gates in `docs/CurrentBuild.md`.

---

### Founding Driver Program V0

Completed

- ✓ Implemented protected enrollment, meaningful activity, qualifying-stop review, progress,
  rewards, leaderboard totals, profile images, mobile capture, and driver/admin web portals.
- ✓ Added the approved public Founding Drivers explanation, Request to Join flow, Member Sign
  In, and production operating runbook.
- ✓ Completed database isolation, rollback, website, mobile, production, and physical-device
  acceptance without enrolling Driver #1 or starting a participation window.
- ✓ Preserved enrollment and real-driver launch as separate operational approval gates.

---

### Referral Program V1

Completed

- ✓ Added permanent personal referral codes, share links, QR invitations, account-creation
  attribution, 30-day qualification tracking, protected review, and two $5 rewards.
- ✓ Completed controlled end-to-end referral acceptance, including qualification, rewards,
  payment recording, privacy, and cleanup of temporary production records.
- ✓ Corrected the Android cold-start referral handoff and pushed the narrow fix in `175264d` on
  2026-08-09; installed Android candidate acceptance remains a release gate.

---

### Contact Support

Completed

- ✓ Added Contact Support under Settings through the live FreightIQ website form with an email
  fallback.
- ✓ Verified native presentation and focused keyboard behavior on physical iPhone and Pixel
  devices as part of the App Store Trust & Safety build.

---

### Authentication V2

Completed

- ✓ Replaced the email-code-first entry experience with familiar email-and-password sign-in while
  preserving the temporary one-time-code fallback.
- ✓ Added confirmed-email account creation, in-app eight-digit confirmation and recovery codes,
  password visibility controls, an eight-character minimum, and neutral authentication errors.
- ✓ Added the central session gate, correct new-user and returning-user routing, reliable logout,
  session persistence, and graceful invalid-refresh-token recovery.
- ✓ Applied the approved production Supabase password policy, redirect allow list, branded email
  templates, and password-changed notification while preserving the working Resend SMTP setup.
- ✓ Verified the Product Owner's existing-account migration with the same profile, 201 reports,
  7 votes, and 205 owned stops preserved.
- ✓ Completed the controlled physical-iPhone new-account journey through confirmation, profile
  setup, welcome handoff, logout, returning sign-in, test-account cleanup, and restoration of the
  original account.
- ✓ Accepted and pushed the implementation in `1a35d08` on 2026-08-02; standalone-platform,
  accessibility, and broader-tester validation remain release gates.
- ✓ Corrected the duplicate-existing-email path, polished the Auth action hierarchy, and accepted
  the focused flow on physical iPhone and Pixel in Expo Go; pushed in `94f5863` on 2026-08-03.

---

### Mobile Redesign V2

Completed

- ✓ Established the System, Light, and Dark theme foundation and shared application shell.
- ✓ Refreshed map controls, search overlays, Preview Card, Quick Intel, Stop Intel, Profile, and
  Help Center presentation.
- ✓ Completed iPhone and Pixel accessibility, large-text, appearance, and interaction validation.
- ✓ Integrated the approved FreightIQ V2 mobile icon assets.
- ✓ Accepted Mobile Redesign V2 as complete on 2026-08-01.

---

### August 1 Focused Build Tranche

Completed

- ✓ Implemented and verified location-aware Search Relevance on iPhone and Pixel.
- ✓ Restored the correct saved-stop Preview Card across Intel, Reports, Delivery Zone, creation,
  deletion, and merge return paths.
- ✓ Improved the Driver Reports Preview Card action and accepted its responsive iPhone and Pixel
  presentation.
- ✓ Added device-local Navigation App Choice with platform-specific defaults and accessible
  provider selection.
- ✓ Added structured Contact / Check-In fields, legacy compatibility, typed Call/Message actions,
  and verified production data preservation.
- ✓ Committed and pushed the five focused workstreams separately to `clean-main` on 2026-08-01.

---

### Delivery Zone Migration (Phase 1)

Completed

- ✓ Renamed user-facing Truck Entrance terminology to Delivery Zone.
- ✓ Updated Delivery Area Photo terminology.
- ✓ Completed initial UI migration.

---

### Reusable Components

Completed

- ✓ Created reusable MapButton component.
- ✓ Reduced duplicated navigation UI.
- ✓ Reinforced one-source-of-truth component philosophy.

---

### Navigation Architecture

Completed

- ✓ Validated Expo Router navigation behavior through an isolated Navigation Lab.
- ✓ Established shared Help Center navigation architecture using context-specific navigation handlers.
- ✓ Completed Profile Help navigation workflow.
- ✓ Separated Welcome Help from the authenticated application experience.
- ✓ Simplified the Welcome experience by routing Help through the root navigation.
- ✓ Updated the primary onboarding action from "Explore Map" to "Use FreightIQ."
- ✓ Verified navigation behavior through real-world iPhone testing.
- ✓ Documented the application navigation architecture and shared navigation pattern.

---

## Website

### Sunrise System Website Redesign

Completed

- ✓ Redesigned and production-verified the homepage, Real Example, How It Works, Early Access,
  Contact, Delete Account, and Privacy Policy pages.
- ✓ Added the shared header, footer, navigation, and Sunrise System visual foundation.
- ✓ Verified responsive layouts, keyboard interaction, required-field validation, and production
  Contact and Early Access submissions.
- ✓ Confirmed Contact and Early Access notifications at `hello@freightiqapp.com`.
- ✓ Added repository-backed sitemap and robots metadata.
- ✓ Completed the currently actionable Google Search Console and DNS setup, including valid root
  and `www` configuration and sitemap submission.

---

### Website Icon Infrastructure

Completed

- ✓ Replaced the legacy blue-pin and Vercel-placeholder website icon assets with the approved
  FreightIQ Sunrise icon.
- ✓ Added and production-verified the conventional root favicon, versioned favicon, PNG icon,
  Apple touch icon, and legacy preview-image compatibility paths.
- ✓ Verified the Sunrise icon in Mac Safari tabs and bookmarks.
- ✓ Accepted that an existing iPhone Safari bookmark may retain cached Vercel artwork through
  iOS or iCloud bookmark metadata; the production assets are correct and no further engineering
  work is planned for that device-side cache artifact.

---

### Professional Email Identity

Completed

- ✓ Connected `freightiqapp.com` to Proton Mail.
- ✓ Established and verified `hello@freightiqapp.com` with SPF, DKIM, and DMARC.
- ✓ Migrated the website and primary public communications to the FreightIQ address.

---

### Early Access System

Completed

- ✓ Early Access request workflow.
- ✓ Supabase integration.
- ✓ Email notification workflow.
- ✓ Production deployment.
- ✓ Early Access communication improvements.

---

## Engineering

### Field Notes and Repository Handoff

Completed

- ✓ Established individual Field Note capture and End-of-Day Review workflows.
- ✓ Created the authoritative Field Notes Action Queue.
- ✓ Added repository synchronization verification before reporting local status.
- ✓ Added the Mac home-handoff workflow for synchronized Action Queue review.

---

### Development Workflow

Completed

- ✓ Adopted direct Codex repository inspection and implementation.
- ✓ Preserved Build Specification approval gates.
- ✓ Preserved diff review and physical-device testing.
- ✓ Preserved user ownership of staging, commits, and syncing.
- ✓ Added Route Boot to the repository Operating System.

---

### Prior TypeScript Cleanup

Completed

- ✓ Resolved the previously tracked mobile TypeScript errors.
- ✓ Supercluster typings installed.
- ✓ Restored a clean TypeScript build for that milestone; the current website demo import failures
  are tracked separately under active Code Quality work.

---

## Release

### Mobile Build Packaging Corrections

Completed

- ✓ Reduced the EAS mobile build archive.
- ✓ Excluded generated Android assets so future EAS builds regenerate the approved launcher icon.
- ✓ Preserved physical verification of the regenerated icon as a next-build acceptance gate.

---

### Build 28

Completed

- ✓ Verified iPhone release.
- ✓ Verified Android release.
- ✓ Released TestFlight Build 28.
- ✓ Released Google Play Closed Testing Version Code 9.
- ✓ Refined release workflows.
