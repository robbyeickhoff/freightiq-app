# FreightIQ Apple App Store Release Audit

## Purpose

This document is the detailed readiness audit for releasing FreightIQ publicly through the Apple App Store.

It supplements `ReleaseProcess.md` rather than replacing it:

- `ReleaseProcess.md` governs the overall release workflow.
- This document defines Apple-specific requirements, evidence, and submission checks.

Apple does not require a minimum number of TestFlight users or a mandatory testing duration before public App Store submission. TestFlight remains FreightIQ's internal validation path.

## Status Markers

- `[ ]` Not verified
- `[~]` In progress
- `[x]` Verified with evidence
- `[N/A]` Not applicable

Do not mark an item verified from memory. Record the build, device, App Store Connect location, screenshot, test result, or repository path proving completion.

## December 29, 2026 · Free update 1.0.2 (119)

**Hold public submission.** [Build 119](https://expo.dev/accounts/robbyeickhof/projects/mfi/builds/8d26a4ec-6a32-4636-897c-609860ab83c3) is the candidate from clean-main commit `2ebc27827a29fbcb984a5f4f188d33c7772b5bcd`. TestFlight showed Testing with both external groups. [Distribution](https://appstoreconnect.apple.com/apps/6760375145/distribution/ios/version/deliverable) showed only 1.0, build 54. This was the pre-draft inspection. A later [1.0.2 draft](https://appstoreconnect.apple.com/apps/6760375145/distribution/ios/version/inflight) showed Prepare for Submission with manual release selected. See the device checklist for sign-in and publication status. Use the [device checklist](FreightIQFieldTestChanges2026-12-21.md#apple-119-and-pixel-86) for acceptance.

### Mac evidence

- [x] Verified the signed IPA with deep, strict signature checks. Store profile `production-road-restriction-test`, bundle `com.robbyeickhof.mfi`, iOS 16.4+, iPhone and iPad, SDK 26.5. Apple warning 90725 concerns SDK 27 starting April 2027. Recheck [requirements](https://developer.apple.com/support/upcoming-requirements/) at submission. The bundle contains the production Supabase project and route solver. No Routing Lab or personal rule debug heading found. Field check the enabled road section editor and ensure no development prompts appear.
- [x] Release suite 1,021 passed. Reran 81 focused checks with the local database enabled, all passed without skips. These cover access, usage, AI cost records, account changes, manifest handling, addresses and Recents.
- [x] Apple Business shows Free Apps Agreement active through March 8, 2027 under the individual seller. Paid agreement is new and separate. US and Canada available, current rating 13+ in both, older systems 4+ globally with exceptions. Apple standard license, third-party rights declared. Both Missing Info rows concern mainland China. Verify membership, submission role, rights and any entity change at final handoff.
- [x] Build reports no non-exempt encryption. Local route and stop protection uses Expo AES backed by Apple CryptoKit and CommonCrypto. TestFlight processed 119. No France distribution. Recheck [Apple export guidance](https://developer.apple.com/help/app-store-connect/reference/app-information/export-compliance-documentation-for-encryption) for any additional bundled encryption or territory change before answering for a new version.
- [x] Compared all 17 bundled privacy manifests with 115. Identical declarations. Disk space E174.1, boot time 35F9.1, file timestamps C617.1 and preferences CA92.1. No tracking flags set, tracking domains or tracking prompt found. Camera and photos now explain manifest use. Microphone key removed. Location text covers guidance and alerts. The inherited local-network string still names Expo Dev Launcher. Motion text is generic. Check that neither appears unexpectedly on a clean install.
- [x] [Privacy](https://freightiqapp.com/privacy), [support](https://freightiqapp.com/contact), [deletion](https://freightiqapp.com/delete-account), [guidelines](https://freightiqapp.com/community-guidelines) and marketing home responded successfully. Privacy covers OpenAI, Mapbox, account-linked cost estimates and 30-day receipt / 90-day daily record retention. Live cleanup job enabled and last run succeeded. Manifest and sequence handlers use store=false. Full pages go to OpenAI after consent. Sequence review uses numbered stops and matrices, drafting uses order changes and selected reasons. No real manifest uploaded for this audit.

### Required follow-up before submission

1. **Public text filtering.** [Guideline 1.2](https://developer.apple.com/app-store/review/guidelines/#user-generated-content) and [trust and safety section 4.7](build-specs/FreightIQAppStoreTrustSafetyBuildSpec.md) call for prevention. The shared Intel warning detects access secrets. Reports, blocking, restricted contributors, moderation and Operations posting limits exist. One moderation admin and four resolved complaints, none outstanding at inspection. Migration 20261229190600 is live. Both triggers were verified enabled on December 29. It checks new or changed Driver Report text (four fields) and Operations messages for a short list of direct threats, targeted slurs, scam pitches with links and invalid control characters. No external service, historical cleanup or change to intentional access-code sharing. Keep human review. Check the correction experience on devices. Offline validation code 22023 currently preserves the local copy with a generic review message. Confirm who monitors incoming reports and support.
2. **Deletion.** Settings shows consequences and requires confirmation. The active delete-account function is v12. Repository code checks identity, removes private files and neutralizes owned stops before deleting the login. Live database cascades cover reports, votes, notes, profiles, allowances and costs. Check that a partial failure after cleanup can be retried, and that only disconnected business/location details remain. Use a disposable account. See [Apple deletion guidance](https://developer.apple.com/support/offering-account-deletion-in-your-app/).
3. **Privacy published December 29.** Verified the [US](https://apps.apple.com/us/app/freightiq/id6760375145) and [Canadian](https://apps.apple.com/ca/app/freightiq/id6760375145) public labels at 22:01 UTC. App Functionality covers 16 types including linked Photos or Videos and unlinked Search History, Crash Data and Performance Data. Apple also displays eight unlinked Analytics entries for precise and coarse location, User ID, Product Interaction, Other Usage Data and all three diagnostic types. No tracking declared. Compare the final signed app against this published label before submission.
4. **Review access.** TestFlight has an Apple review username, password field populated and login code guidance. Replaced the November notes in the 1.0.2 draft and verified the saved text after reloading. The four contact fields and reviewer username match TestFlight. The earlier comparison used a redacted value. Re-entering the active Apple email cleared the Save button after a one-character edit enabled it. No credentials were changed. The Keychain password passed direct production sign-in and identity verification on December 29. Closed the isolated test session. On December 29 the owner signed into the 13-inch iPad simulator manually with the reviewer login. The map loaded and stayed visible through landscape and back to portrait. December 30 · Initial taps failed until the installed app was reopened. The session persisted. Both Telluride stops, satellite zones, Driver Reports, report/block choices, Settings entries, preview and simulated navigation worked. Cancel kept the sample manifest awaiting scan. A second iPad simulator reproduced the blocked taps manually. The invisible iPadOS Save Password layer intercepted Search and Route. Both simulators logged a keyboard presentation failure. December 30 · Physical iPhone Dev (7) passed Search, Route and map pan immediately after signing back in. Apple’s Save Password prompt appeared. Physical iPad behavior remains unverified. Retest first-login responsiveness and route estimates on the signed candidate. Live Apple reviewer confirmed, password configured, active, profile present, no verified MFA, unlimited access, last sign-in Dec 29. Former reviewer remains banned. Test the saved password in the app immediately before review. Use a different free account to test limits.
5. **Listing and launch.** Current subtitle “Real Driver Delivery Intel”, Navigation / Productivity, keywords and promo are relevant. The 1.0.2 draft now includes the two free limits, new workflow and safety disclaimer. Manual release and the listing fields persisted after sign-in. Current iPhone images show the older map and Operations, iPad shows the old map. December 29 · Do not use the rejected staged set. Replacement iPhone captures from the normal 119 simulator workflow (2ebc278) are in Desktop → FreightIQ 119 - Store Review → Tutorial workflow. See FreightIQ - Revised iPhone Review.pdf in FreightIQ iCloud. Owner accepted pages 1–7 and the revised page 8. Page 8 comes from the post-119 simulator fix for the Apple Maps credit. Use only with a matching signed build. The reviewer session is separate from Training. The iPad map captures are login evidence only. Five iPad originals captured through the reviewer workflow on December 30 are in Desktop → FreightIQ 119 - Store Review → iPad - owner review. Owner approved all five iPad screenshots December 30. Signed-build comparison and upload remain pending. The revised preview requires the post-119 fix. Check icon, [image sizes](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/), review contact, copyright, age answers, monitoring and emergency removal plan. Recommend retaining manual release. No public submission without owner approval.

### Listing changes entered for owner review

**Description addition** · Photograph your manifest, check the stops FreightIQ finds, then plan the order of your deliveries with Smart Sequence. Only upload pages you have permission to share.

The free version includes three manifest imports and three different Smart Sequence routes each month. You can still build and reorder routes by hand after reaching either limit.

**What’s New** · Import manifest photos, check deliveries and plan your route with Smart Sequence. Use turn-by-turn directions and see your heading on the compass. Search for a saved stop to see its pin first, then tap the pin to open Stop Intel.

**Keywords** · delivery,driver,trucking,freight,receiving,dock,route,stop,truck,map,backing,warehouse,manifest

**Promotional text** · Find the receiving entrance, check truck fit and read driver reports. Import your manifest and plan the order of your stops.

### App Review notes saved in the 1.0.2 draft

Use the email and password in the sign-in fields. Please avoid login codes and password recovery because mailbox access is unavailable. The review account has unlimited imports and sequencing. Regular free accounts receive three manifest imports and three distinct Smart Sequence routes per month.

On Map, search for Colorado Custom Firepits in Telluride, Colorado. Select the result and tap its pin. Open the Delivery Zone and Driver Reports to see truck fit, delivery type and backing information. Alpine Lumber Company in Telluride is another example. Both can be inspected remotely without driving. In stop details, Report an Issue opens reporting and contributor blocking. Moderators can hide content and restrict contributors. Profile → Settings includes Blocked Contributors, Privacy Policy and Delete Account.

From the map, add both stops to Today’s Route to preview the order and navigation. To try Import Manifest, use a fictional page with business names and street addresses. The app asks before sending the full page to OpenAI. Cancel keeps the draft. Review the stops before adding them. Location supports nearby results and active guidance. Driving Alerts are optional and use background location while active, including when the screen locks.

## 1. Apple Account and App Record

- [ ] Apple Developer Program membership is active.
- [ ] Required Apple agreements are accepted.
- [x] FreightIQ exists in App Store Connect under the correct account.
- [ ] App name, bundle identifier, SKU, primary language, seller name, countries, and release method are correct.
- [ ] Submission users have the required App Store Connect roles.

## 2. Production Build Readiness

- [ ] Candidate uses Apple's currently required Xcode and iOS SDK versions.
- [x] Version and build numbers are correct and unique.
- [ ] Build uses production backend and production configuration.
- [ ] No debug controls, test credentials, placeholder content, or unfinished features are exposed.
- [ ] Routing Lab and unreleased functionality are hidden or removed.
- [ ] App launches without crashing from a clean install.
- [ ] Sign-up, sign-in, sign-out, password reset, and session restoration work.
- [ ] Core map, search, stop preview, Delivery Zone, Quick Intel, photo, contribution, edit, vote, profile, and settings workflows work.
- [ ] Network failure, empty state, slow loading, and denied-permission behavior are understandable and recoverable.
- [ ] Support, privacy, and navigation links open correctly.
- [x] Exact production build, commit, version, and build number are recorded.

## 3. Physical-Device Verification

- [ ] Clean-install test completed on supported iPhone hardware.
- [ ] Upgrade test completed when applicable.
- [ ] Core regression test completed.
- [ ] Location, camera, and photo permissions tested for allow and deny paths.
- [ ] Account deletion tested with a disposable account.
- [ ] User-generated-content reporting and moderation path tested.
- [ ] Navigation handoffs tested for included providers.
- [ ] Known defects are documented and none are release-blocking.

## 4. Account Deletion

Apple requires apps that support account creation to let users initiate deletion of the entire account from inside the app.

- [x] Permanent account deletion is easy to find inside FreightIQ.
- [x] The flow clearly differs from sign-out or deactivation.
- [x] The user receives a warning and confirmation step.
- [ ] The account and associated personal data are deleted unless retention is legally required.
- [ ] Any delayed deletion process explains timing and completion.
- [ ] The app explains what happens to stop knowledge, votes, photos, attribution, and reputation after deletion.
- [ ] The production deletion flow has been tested end to end.
- [ ] The privacy policy accurately describes retention and deletion.

### FreightIQ Decision Required

FreightIQ must document how shared operational knowledge is preserved while contributor identity and personal account data are deleted or anonymized. Product behavior, backend behavior, privacy policy, and App Review explanation must agree.

## 5. User-Generated Content and Safety

FreightIQ includes driver-contributed text, photos, stop information, edits, and votes.

- [ ] Users can report offensive, unsafe, false, or inappropriate content.
- [ ] Reports identify the stop, contribution or photo, and reporting user.
- [ ] FreightIQ has a timely review and response process.
- [ ] Objectionable content can be removed or hidden.
- [ ] Abusive users can be blocked when applicable.
- [ ] Public contact information exists for safety and content concerns.
- [ ] Terms or contribution rules prohibit abusive, illegal, dangerous, and unrelated content.
- [ ] Photo rules address privacy, people, license plates, customer information, and unsafe imagery.
- [ ] Moderation ownership is established before public release.
- [x] Review notes explain reporting and moderation controls.

Voting, reputation, editing, and deletion do not automatically satisfy Apple's explicit reporting, moderation, blocking, response, and contact expectations.

## 6. Privacy and Data Disclosure

- [x] A public privacy-policy page is live without authentication.
- [x] The privacy policy is linked inside FreightIQ.
- [ ] The policy describes collected data, use, sharing, retention, deletion, and user choices.
- [ ] App Store Connect privacy answers match the production app and every included SDK or service.
- [ ] Location, account identifiers, contact information, user-generated content, photos, diagnostics, analytics, and device identifiers are disclosed accurately when collected.
- [ ] Supabase, maps, authentication, analytics, crash reporting, image storage, and other providers are included in the audit.
- [ ] Tracking data, if any, is declared and the required permission flow is implemented.
- [ ] Privacy wording agrees with account-deletion and retention behavior.

## 7. Permission Purpose Strings

- [ ] Location purpose strings clearly explain driver position, nearby stops, and delivery intelligence use.
- [ ] Camera purpose string explains delivery-location imagery contributions.
- [ ] Photo-library purpose string accurately explains selection or saving behavior.
- [ ] Permissions are requested when needed, not prematurely.
- [ ] FreightIQ remains usable where reasonably possible when permission is denied.
- [ ] Permission wording matches actual functionality and privacy disclosures.

## 8. Authentication and Review Access

### TestFlight Candidate Evidence — 2026-08-23

- FreightIQ 1.0.1 build 40 was created from commit `845dcb5` in EAS build
  `6fab9957-46c2-4cf9-af27-f7df5fa2a005`.
- EAS submission `6af5797b-4516-4fa4-bac8-223afdb251f6` uploaded build 40 to App Store Connect.
- The Product Owner submitted the required What to Test information for beta review and assigned
  build 40 to the Early Testers external group.
- This TestFlight beta distribution does not constitute public App Store submission or release.

### Route Builder Personal Field-Test Candidate — 2026-08-23

- FreightIQ 1.0.1 build 41 was created from pushed commit `3090c76` in EAS build
  `9a92b0e2-4d94-4d07-a30f-bee032ad9673`.
- EAS submission `73520507-d3a0-4d7a-8640-760d80b2e308` uploaded the finished build to App Store
  Connect for TestFlight processing.
- No TestFlight group was specified and Early Testers was not targeted. The Product Owner installed
  build 41 from TestFlight on the physical iPhone, confirming the personal installation path.
- Real-work Route Builder field acceptance remains pending and is separate from successful
  installation.
- No Android build, public App Store submission, or public release was authorized by this action.

### Route Builder and Tappable Delivery Zone Candidate — 2026-08-25

- FreightIQ 1.0.1 build 42 was created from pushed commit `d2327a8` in EAS build
  `d7a77a2f-a876-49dc-b537-20b90e04df08`.
- The EAS build message is **Tappable Delivery Zone and Route Builder field release**.
- The Product Owner confirmed build 42 as the current installed production-profile iPhone build.
- Build 42 does not contain the external-navigation correction committed in `e435224`.
- No public App Store submission or release is inferred or authorized by this build record.

### External Navigation Destination Fix Candidate — 2026-08-26

- FreightIQ 1.0.1 build 43 was created from clean pushed commit `b8f4086` in EAS build
  `74e1941e-8cfa-4587-a27f-ba0c73b7785e`.
- EAS submission `82f7cfe6-344f-4cb4-ab5f-a58e7fb73574` successfully uploaded build 43 to App
  Store Connect for Apple processing.
- No TestFlight group was specified, and no public App Review submission or release was authorized.
- Installed-build acceptance remains required after Apple processing completes.

- [ ] Apple reviewers can access all reviewable functionality.
- [ ] A stable demo account is available.
- [ ] The demo account does not require inaccessible SMS, email confirmation, employee approval, or location-specific activation.
- [ ] Review credentials are tested immediately before submission.
- [x] TestFlight **Test Information → Beta App Review Information** uses the current reusable review account rather than an operator or support mailbox.
- [x] TestFlight review notes explicitly direct reviewers to password sign-in and tell them not to use login-code or password-recovery paths when mailbox access is unavailable.
- [x] TestFlight Beta App Review Information and the public App Review Information are checked separately; updating one does not prove the other is current.
- [ ] Sign in with Apple compliance has been evaluated if third-party social login is offered.

## 9. App Store Product Page

- [ ] App name and subtitle are final.
- [x] Description explains FreightIQ without unsupported safety, routing, or performance claims.
- [x] Keywords and categories are appropriate.
- [ ] App icon matches the production build.
- [ ] Required iPhone screenshots show real app use and match the submitted build.
- [x] Support and privacy-policy URLs are live.
- [ ] Copyright is correct.
- [x] December 29 · Saved [Apple’s two new declarations](https://developer.apple.com/news/?id=yxkh08us) and verified both in a fresh App Information tab. Shared Location Yes covers map pins in Operations. Dating and Relationships No. Calculated rating stayed 13+ without an override.

The listing should explain that FreightIQ provides driver-contributed delivery-location intelligence. It must not imply guaranteed truck-safe routing, legal access, site safety, or perfect information unless the released product supports those claims.

## 10. App Review Information

- [ ] Review contact information is current.
- [x] Demo credentials entered and reviewer sign-in tested on the iPad simulator December 29. Repeat on the submission build before review.
- [x] Review notes provide precise steps to reach the core experience.
- [x] A prepared stop with representative Delivery Zone and Quick Intel data is identified.
- [x] Reviewer steps do not require driving, being in Colorado, changing physical location, or waiting for new content.
- [x] Review notes explain permissions, account deletion, reporting, and moderation.
- [ ] New or unusual functionality is explained.

### Suggested Review Path

1. Sign in.
2. Search for or open a prepared stop.
3. View Delivery Zone and Quick Intel.
4. Open a photo or contribution.
5. Add, edit, vote on, or report content as appropriate.
6. Open profile or settings.
7. Locate permanent account deletion.

## 11. Export Compliance

- [ ] Encryption questions are completed for the candidate build.
- [ ] Standard encryption, secure network connections, authentication, and included libraries are evaluated accurately.
- [ ] Required documentation is provided when necessary.
- [ ] Export-compliance configuration is correct when an exemption applies.
- [x] The build is not left in a missing-compliance state.

## 12. Legal, Support, and Operational Readiness

- [ ] Terms of Service or user terms are live where required.
- [ ] Support contact information is public and monitored.
- [ ] Privacy, safety, moderation, and deletion requests have owners and response processes.
- [ ] User-contributed photos and text have appropriate rights and contribution terms.
- [ ] Map data, imagery, trademarks, and third-party services are used under applicable licenses.
- [ ] Production monitoring covers crashes, authentication failures, backend errors, and severe reports.
- [ ] Rollback or emergency-removal response is understood.
- [ ] Launch communications do not overstate FreightIQ's capabilities.

## 13. Final Submission Gate

Do not submit until every release blocker below is verified:

- [ ] Exact production build personally verified.
- [ ] No known release-blocking defects.
- [ ] Permanent in-app account deletion works.
- [ ] User-generated-content safety controls satisfy release requirements.
- [ ] Privacy policy and App Store privacy disclosures match actual behavior.
- [ ] Permission purpose strings and denial paths are verified.
- [ ] Demo account and prepared review content work.
- [ ] Metadata and screenshots match the candidate.
- [ ] Export compliance is resolved.
- [x] Support and privacy pages work.
- [ ] Review notes are complete and specific.
- [ ] Release owner approves submission.

### Submission Record

- App version:
- Build number:
- Commit:
- EAS build:
- Submission date:
- Submitted by:
- Release method:
- Review status:
- App Review message or rejection reason:
- Resolution:
- Public release date:

## 14. Post-Approval Verification

- [ ] Correct build becomes available publicly.
- [ ] Clean public install is completed from the App Store.
- [ ] Sign-up, sign-in, map, search, stop, Intel, contribution, and navigation receive a smoke test.
- [ ] Privacy, support, and deletion links work in the public build.
- [ ] Crash, backend, support, and moderation channels are monitored.
- [ ] Launch issues are recorded and triaged.
- [ ] Release documentation is updated with the actual outcome.

## Known FreightIQ High-Risk Areas

1. Permanent in-app account deletion and treatment of shared contributions.
2. Explicit reporting, moderation, and abusive-user controls.
3. Accurate privacy disclosures across location, photos, user content, authentication, Supabase, maps, analytics, and diagnostics.
4. Reliable review account with prepared stop data that does not require physical travel.
5. Clear permission behavior and purpose strings.
6. Removal or hiding of unfinished functionality.

## Document Maintenance

- Recheck Apple's current requirements before every public submission.
- Keep Apple-specific detail here rather than expanding `ReleaseProcess.md` into a store-policy manual.
- Update `ReleaseProcess.md` only when FreightIQ's governing release workflow changes.
- Record product or backend work discovered by this audit in the appropriate build specification or work tracker; unchecked audit items do not automatically become approved build scope.
