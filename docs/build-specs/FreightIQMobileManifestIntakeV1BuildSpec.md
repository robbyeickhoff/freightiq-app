# FreightIQ Mobile Manifest Intake V1 — Build Specification

## Document control

- Date: November 26, 2026
- Operating mode: Product → Build Specification
- Status: Implemented; both-phone intake/route/map acceptance passed November 29; owner standalone packaging approved
- Approved task: implement this specification; hosted deployment, Git publishing and releases remain separate gates
- Governing workflow: EngineeringPlaybook.md and ReleaseProcess.md
- Related work: FreightIQRoutingLabSlice2BuildSpec.md, FreightIQRoutingLabSlice3BuildSpec.md,
  FreightIQRouteBuilderV1BuildSpec.md, and the current Today’s Route implementation

## 1. Outcome

A driver photographs or selects manifest pages, gets a list of delivery stops linked to existing
FreightIQ Intel where available, and adds the list to Today’s Route. Addresses without a shared
FreightIQ stop remain private route entries. This works in places with no FreightIQ zones.

This slice establishes dependable intake. Automatic sequencing is the next separate slice:
truck access, delivery approach/backing setup, efficient order/right-turn flow, then optional
hours and delivery windows. This intake must preserve stable stop IDs and source evidence for
that later work without implementing an optimizer or moving Routing Lab lessons into production.

## 2. Inspected foundation

- Routing Lab already implements multi-photo extraction, field uncertainty, shipment grouping,
  corrections and manifest-derived Test Routes. It uses its own backend and owner access boundary.
- Reuse the extraction schema, prompt rules and pure grouping logic as appropriate; do not make
  mobile depend on the Lab’s login, browser Blob/FileReader code, database or deployed functions.
  Leave Lab files/fixtures and existing learning behavior unchanged in this slice.
- Mobile already includes Expo ImagePicker, ImageManipulator and FileSystem on SDK 57.
- `utils/todays-route.ts` supports 50 stops, shared stop IDs, private entries marked
  `freightIqStop: false`, execution state and manual ordering.
- `context/todays-route-context.tsx` serializes account-scoped writes but currently adds one stop
  at a time. Intake needs one serialized, all-or-nothing batch append.
- Shared-stop reads use `utils/freightiq-stop-reads.ts` and the guarded read API. Search is bounded;
  absence from its results is not proof that a shared stop does not exist anywhere in the database.
- Production mobile has no manifest extraction endpoint. Reusing Lab logic requires a separately
  reviewed mobile backend integration, not pointing the mobile client at the Lab project.

## 3. Driver flow

1. Open Today’s Route → **Import Manifest**. Keep manual Add Stop available.
2. Choose **Take Photo** or **Choose Photos**. Show page thumbnails; allow adding, removing and
   rearranging pages. Support up to eight pages, including iPhone HEIC inputs converted to JPEG.
3. Tap **Read Manifest** once. Show progress and preserve successfully read pages if another fails.
4. Present one stop list with simple labels: **FreightIQ stop**, **Private address**, or
   **Needs attention**. Show the extracted business/consignee and address together.
5. Clear matches are selected automatically. The driver can inspect/edit any entry; uncertain
   fields or competing matches need a choice. No mandatory confirmation for every clear match.
6. Tap **Add N Stops to Route** once. Open Today’s Route with an accurate added/already-present
   count. Do not start navigation automatically.

Use the app’s existing theme, address abbreviations, typography and accessibility conventions.
Business names stay intact. Source photo access is available from a flagged row without turning
ordinary review into a separate multi-step workflow.

## 4. Extraction and shipment grouping

Extract only consignee/business name, street address, city, region, postal code and optional PRO.
Retain source page ID and record index plus field review states from the Lab schema. An absent
PRO never blocks intake. Do not invent unreadable characters, locations, coordinates or fields.
An address-only delivery is allowed; its address can be its display name.

Preserve one extracted record per shipment before proposing physical stops. Combine clear duplicate
shipments at the same delivery; retain their source records. Do not automatically combine different
businesses, suites, buildings or delivery points merely because they share a base street address.
Possible duplicates can be merged or separated. Overlapping photos and repeated pages must not
produce repeated route stops. Handwritten corrections remain flagged until resolved.

Manifest text is data, never an instruction to the extraction service. It cannot authorize tools,
lookups outside this flow, messages, account changes or alterations to the extraction contract.
Validate responses server-side and again before client state changes; reject invalid page IDs,
unbounded records, malformed fields, incomplete/refused responses and unexpected response shapes.
Do not return excluded manifest fields in diagnostic evidence.

## 5. Shared-stop matching and private addresses

- Query bounded candidates through the existing guarded reads using the supplied address/locality
  and consignee. Use the manifest’s town/region, not the phone’s location, as the matching locality.
- Compare normalized house number, street, locality, region and available postal/suite information.
  Treat standard street/direction abbreviations as equivalent while preserving numeric fractions,
  unit distinctions and meaningful directional differences.
- Owner amendment November 28: auto-link one uniquely matching saved delivery address even when
  the manifest recipient differs from its saved business name. Use names to disambiguate multiple
  saved matches at that delivery address; never use name similarity or proximity in place of an
  address match. Preserve suite/unit, state, available ZIP and approved mailing-town checks.
  Source-address uncertainty and unresolved competing saved deliveries remain reviewable.
- Link saved stops by their real FreightIQ IDs and coordinates, retaining their existing Intel
  relationships. Do not modify a shared stop’s name, address, entrance or Intel during import.
- For unmatched addresses, use address geocoding with the supplied locality. A unique sufficiently
  precise address result can become a private route entry. Street/city centroids, missing house
  numbers, conflicting address components or multiple plausible locations need attention.
- Persist geocoding results only through Mapbox Geocoding with `permanent=true` and verified billing
  readiness, or another separately approved storage-permitted provider. Existing temporary search
  suggestions are not an approved source for persisted intake coordinates.
- Geocoded address points are destinations, not confirmed truck entrances. Keep existing delivery
  zone/entrance/navigation resolution for shared stops; do not claim new truck-access knowledge.
- If lookup fails, retain the extracted row and allow correction/retry. An unresolved destination
  is not silently dropped or navigated to guessed coordinates. Driver may explicitly exclude it
  and import the remaining ready stops.

No new shared stop is created automatically. No zone assignment or zone approval is required.

## 6. Route handoff

Add the ready list in page/record order after explicit grouping/reordering. Label it as the import
order; never call it optimized. Existing manual reordering remains available.

Use stable IDs: existing FreightIQ IDs for linked stops and durable private import-stop IDs for
unmatched addresses. Reimport checks include existing IDs plus normalized delivery identity;
coordinates alone must not merge distinct deliveries. Preserve private/shared identity on refresh.

Implement a batch append in the route context’s existing serialized write queue. Validate the
current account, route generation/date, final stop count and duplicate decisions at commit time.
Perform one persisted route update. Double-tap, re-open or retry cannot add the same stops twice;
if persistence fails, retain the draft and leave the previous route unchanged.

For a nonempty route, append new stops without replacing or reordering its existing stops. Show
already-present entries clearly. Keep existing completion, active-stop and arrival state intact.
For a stale route, reuse the existing keep/start-fresh decision before appending. If the resulting
route exceeds 50 stops, leave it unchanged and explain how many entries must be excluded.
Reimporting a completed delivery must not silently reset it to upcoming.

## 7. Privacy, persistence and service boundary

Initial rollout is limited to the owner and explicitly approved owner-controlled test accounts. Gate the mobile entry point and enforce the owner allowlist on the
server using authenticated identity; a client feature flag alone is not authorization.

Use a new mobile `extract-mobile-manifest` function within the mobile backend’s approved boundary.
Keep JWT verification enabled. Provider secrets stay server-only; no Lab service credentials,
service-role key or provider secret enters the app. Reuse the existing Responses API structured
extraction approach; verify current model availability and image/schema support before selecting
the deployed model. Model selection is server configuration, not a driver setting.

Process pages one at a time with bounded request/output size, timeouts and explicit retries.
Each prepared JPEG must fit the existing Lab’s 8,000,000-character data-URL ceiling; cap eight
photos per import and 100 shipment records per page. Validate these bounds server-side. Record
usage without manifest contents and enforce an owner-trial limit of 80 pages per authenticated
user per UTC day. A minimal private usage counter and atomic reservation helper may be introduced
for this limit; review its migration/grants separately. Exhausted quota makes no provider call.
No automatic retry loop after timeouts; preserve completed pages and offer an explicit retry.

Save the draft and prepared images in app-private, account-scoped device storage so backgrounding
or a normal restart does not lose progress. Do not store image bytes in AsyncStorage. Invalidate
late extraction/matching responses on account change, cancellation or draft replacement. Signing
out must remove this feature’s local sensitive draft/photos; never expose another account’s draft.
If interrupted during extraction, restore completed work and mark the interrupted page retryable.

Photos are transmitted only when Read Manifest is requested. Explain once in the intake flow that
photos are privately processed to read stops. This slice does not introduce cloud photo archives
or cross-device draft sync. Do not log photos, full addresses, PROs or raw provider responses.
After successful handoff or explicit draft discard, delete this feature’s local photo copies and
extraction draft; do not delete the originals in the phone library or remove added route stops.
Account deletion must clean up any feature-owned server usage rows introduced by this slice.

## 8. Implementation scope and sequence after specification approval

1. Implement pure extraction/grouping/matching and batch-append contracts with fixture tests.
   Adapt proven Lab behavior into mobile modules without importing its runtime/auth dependencies.
2. Add the themed Import Manifest screen, photo preparation and account-scoped local draft.
   Connect it to deterministic fixtures before calling paid services.
3. Implement and locally verify the authenticated extraction endpoint, usage limit and permanent
   address lookup integration. Use existing guarded stop reads; do not bypass shared-read protections.
   Do not add a new bulk stop export or broaden direct table grants.
4. Integrate the one-write route append and test the full flow locally on both phones.
5. Present the exact backend migration/function/configuration procedure and changes for the
   separate operational approval gate. Verify vendor docs again before deployment.
6. After approved deployment, repeat owner physical acceptance with actual manifest photos.
   Review the final diff. Commit/push, production builds and distribution remain separate gates.

Expected code areas: new mobile manifest screen and focused `utils/manifest-*` modules; Today’s
Route screen, route context/helpers; `supabase/functions/extract-mobile-manifest`; narrowly scoped
usage migration/helper if required; focused tests. App permission text/config changes only if
current camera/photo setup needs them. No SDK/dependency upgrade is part of this slice.

## 9. Acceptance

- iPhone and Pixel: camera and multi-photo selection, HEIC conversion, orientation, page reorder,
  denied permission, cancellation, dark/light themes and readable larger text.
- Known multi-page manifest: account for every visible shipment; verify expected unique deliveries,
  overlapping-page duplicates, identical base address with distinct suites/consignees, handwritten
  corrections and unreadable fields. No missing records hidden behind a successful import message.
- Shared stop matches reuse ID/Intel; name-only false positives and conflicting localities do not
  auto-link. Addresses without matches import privately without creating shared records.
- Outside mapped zones: complete extraction, address resolution and route handoff with no zone data.
- Nonempty/stale/active routes, existing/completed duplicates, repeated Add, storage failure,
  50-stop limit and account changes preserve the prior route when a batch cannot be committed.
- Background/restart/network loss restores completed work; only failed pages retry. Discard and
  successful import clean up feature-local photos without touching source library images.
- Unauthorized caller rejected before paid provider requests; server quotas, invalid/oversized
  payloads and malformed extraction responses tested. Verify grants/RLS for any new usage table.
- TypeScript, scoped lint, focused extraction/grouping/matching/append tests and diff review pass.
  Actual mobile-to-backend-to-route flow passes on both phones before owner production packaging.

## 10. Exclusions and gates

No optimizer, automatic lesson promotion, hours/window switches, zone dependency, shared-stop
creation, PDF/email/dispatcher integration, cloud photo history, general OCR assistant or CarPlay.
Do not change the running Routing Lab, current released navigation behavior, unrelated specifications,
or tester audiences. Draft approval is not deployment, credential configuration, commit, release or
acceptance. Public availability and wider testing require their own approval.

## References verified November 26

- Expo SDK 57 ImagePicker: https://docs.expo.dev/versions/v57.0.0/sdk/imagepicker/
- Supabase authenticated functions: https://supabase.com/docs/guides/functions/auth
- Supabase changelog: https://supabase.com/changelog.md
- OpenAI image inputs: https://developers.openai.com/api/docs/guides/images-vision
- OpenAI structured outputs: https://developers.openai.com/api/docs/guides/structured-outputs
- Mapbox storage-permitted geocoding: https://docs.mapbox.com/api/search/geocoding/#storing-geocoding-results

These support the proposed integration choices; they are not evidence that mobile secrets,
paid-service configuration or deployments have been created or approved.

## November 27 implementation checkpoint

- Separate OpenAI key created through secure setup and saved only to the owner-approved ignored
  `supabase/functions/.env.local`; no key value in repository, logs or mobile configuration.
- Mobile photo/review screen, account-scoped local draft and photo cleanup, owner access check,
  conservative matching/private geocoding and serialized batch route append implemented locally.
- Missing-record recovery uses the same delivery editor; partial pages require explicit source
  review. Retrying unread pages preserves prior editing/merge/split decisions.
- Local authenticated `extract-mobile-manifest` calls successfully read a synthetic three-record
  manifest; unsigned calls rejected. Permanent geocoding accepted on the existing Mapbox account;
  a public-address fixture produced two candidates with one exact/precise automatic selection.
- Local-only usage migration applied and tested: 80 extraction pages/day; bounded address lookup
  has a separate 400-request/day owner-trial ceiling. No manifest contents in usage records.
  Caller grants, RLS and account-deletion cascade pass local SQL checks.
- Existing active/arrival state remains intact on append; adding after a finished route creates a
  draft and does not restart guidance. Reimport uses ID and normalized delivery identity.
- Both phones connected for local acceptance. Physical acceptance is pending; no hosted migration,
  function deployment, hosted secret configuration, commit/push or production build performed.

### Local verification receipt

Thirty automated checks pass: 12 manifest extraction/grouping/matching/storage/backend checks plus
18 existing Today’s Route regressions. TypeScript, scoped lint (zero warnings/errors) and diff
whitespace checks pass. Local SQL quota/RLS/grants/deletion-cascade transaction passes and rolls
back its test account. Both physical phones are connected; owner screenshot/camera/import/append
acceptance is not yet recorded. No hosted service or release changed.

Changed implementation files: `app/import-manifest.tsx`; `app/(tabs)/(map)/todays-route.tsx`;
`context/todays-route-context.tsx`; `utils/todays-route.ts`; `utils/manifest-identity.ts`;
`utils/manifest-intake.ts`; `utils/manifest-service.ts`; `utils/manifest-storage.ts`;
`utils/use-manifest-access.ts`; `supabase/functions/extract-mobile-manifest/index.ts` and `handler.ts`;
`supabase/config.toml`; `supabase/migrations/20261128145008_add_mobile_manifest_usage.sql`;
`supabase/tests/mobile_manifest_usage.test.sql`; `tests/manifest-intake.test.cjs`;
`tests/manifest-storage.test.cjs`; `tests/mobile-manifest-handler.test.cjs`;
`docs/CurrentBuild.md` and this specification. All remain uncommitted. The ignored server env file
is intentionally outside Git and all mobile build inputs. Existing bot/training spec changes
remain unrelated and untouched.


## November 28 owner hosted-test checkpoint

Owner accepted local intake/route append on iPhone and Pixel and requested real saved-stop testing.
The owner request authorizes this feature’s hosted setup and reuse of its existing server key.
Verified procedure: inspect hosted objects/owner identity and baseline shared-data counts; add only
the reviewed usage migration; add only manifest-specific server configuration; deploy the reviewed
function with JWT verification and one-owner allowlist; verify grants/RLS/deletion cascade and
unsigned rejection; restart Dev against normal production configuration; repeat physical matching.
Current vendor references: Supabase changelog, functions/secrets and functions/auth-headers, verified
November 28. Existing SDK/dependencies, functions and credentials are preserved.

Migration 20261128145008 is applied; function extract-mobile-manifest v1 is ACTIVE with verify_jwt
true. Shared stops/reports remain 577/577. Isolated usage table is not client-readable; only server
role can reserve quota. Its no-policy advisor INFO is intentional. Provider key saved to Supabase
server settings under MOBILE_MANIFEST_OPENAI_API_KEY; local ignored source retained. No key values
in logs, Git or client configuration. Dev local-test mode is disabled; phones reopened. Hosted
physical owner/matching acceptance remains pending biometric unlock. Filled Review location button
and neutral status label address owner’s affordance feedback. Code remains uncommitted; release
and publishing are still separate gates. To disable the trial, clear only the manifest owner list.


### November 28 test-account access amendment

Owner explicitly approves both owner-controlled test accounts so device testing does not require
switching to the regular owner login. The regular owner remains allowed. Live iPhone session was
verified as Test Robby and added; authenticated hosted access now returns allowed=true. Pixel has
no active hosted session (401); second test email has been requested and that identity is not yet
authorized. JWT/authenticated identity checks, quota limits and existing guarded stop reads remain
unchanged. Configuration-only change; no mobile build or Git publishing performed.


### November 28 Pixel hosted test identity

Owner supplied the Pixel login and explicitly approved creating its hosted counterpart with the
same credentials after inspection proved the identity existed only locally. Used the Supabase
server Admin createUser API and documented password_hash migration support to preserve the existing
bcrypt password without exposing plaintext or changing the local account. Created only the hosted
auth identity and basic username/tractor profile, with ordinary authenticated role. Confirmed this
specific non-deliverable test email administratively; global confirmation/provider settings untouched.
No local test stops, reports, reputation or referral identity were copied. Shared stop count remains
577. Server manifest allowlist now includes the original owner and both approved test accounts.
Hosted Pixel identity/profile verified; physical password sign-in and access check pending retry.
No app source changes, rebuild, commit or push for this configuration step.


### November 28 saved-name matching acceptance correction

Owner rejects unnecessary review for clearly equivalent shortened/OCR business names. At a
matching delivery address, compatible names may contain additional words and one-character OCR
variations in long words, with multiple supporting words required. Unique selection remains
mandatory; unrelated names, ambiguous matches and suite differences are not promoted. Candidate
choices exclude other house numbers or road types. On reopening an existing draft, rematch its
cached candidates without extraction/provider requests and without replacing explicit selections
or exclusions. Source consignee text, addresses, records and photos remain intact. Screenshot
Franz regression and false-match/manual-preservation cases pass. Live read-only draft replay finds
three saved matches and seven review entries out of twelve; physical reopened-list check pending.


### November 28 prepared saved-locality lookup correction

San Juan Sound & Vision is saved with street/unit text and separate city/state fields. Guarded
route result rows currently omit structured locality. Prepared a narrow private-dispatcher change
that enriches only existing authorized bounded route rows with city/state/country. This does not
change result IDs/order, visibility, authentication, guard budgets, grants or other operations.
Candidate details stay behind the same guarded reader. Unit-first paperwork normalizes to the
same trailing unit for comparison. Local SQL verifies enrichment, unchanged original fields/row
selection, oversized request rejection and unauthenticated rejection; matching regressions pass.
Migration 20261128160357_include_guarded_route_stop_locality.sql is local-only, pending explicit
hosted approval. No hosted reader change or successful live San Juan match is claimed yet.


### November 28 approved hosted locality fix verification

Owner explicitly approved applying the prepared backend fix. Applied migration
20261128160357_include_guarded_route_stop_locality.sql and synchronized local filename to hosted
history. Hosted rollback-only checks pass for enriched output with original fields/row selection,
50-item cap and unauthenticated rejection. Compared exact dispatcher source outside the approved
branch, ACL and security configuration: unchanged. Shared stop/report counts remain 577/577.
Live resolve through signed-in iPhone selects San Juan Sound & Vision’s existing saved ID. This
verification does not change the draft or re-extract photos. Owner asked to tap Find location once
for UI acceptance. No commit, mobile production build or tester distribution performed.


### November 28 recipient/business name correction

After San Juan physical acceptance, owner identifies Robyn Shaw Tweed/Tweed Interiors as the same
saved delivery. Add a general exact-surname/business-prefix match only when there is one saved
candidate at the same delivery address. Do not rely on common business words, permit conflicting
units or resolve multiple saved candidates with that fallback. Suppress redundant geocoder address
choices when matching saved delivery choices exist. Preserve saved IDs/entrances and source fields.
Twenty feature checks pass, including Tweed, unrelated recipient, generic word, differing address,
unit and ambiguous-company cases. TypeScript and scoped lint pass. iPhone Dev refreshed for physical
Tweed acceptance; broad visual polish remains explicitly deferred by owner.


### November 28 address-first owner amendment

Owner explicitly requests Rachel Ross/101 Campbell Lane to match the differently named saved
Sav A Tree stop. Simplify the selector: a unique exact saved delivery-address match takes priority
over recipient naming. Remove the separate surname exception. Names only select among multiple
saved candidates at that address. Preserve original consignee, selected saved ID/Intel, explicit
manual choices and exclusions; do not relax source-address confidence or address/unit checks.
Twenty-one feature checks pass, including unrelated recipient name, competing businesses, correct
name disambiguation and conflicting street/unit/state/ZIP cases. No hosted deployment required.


### November 28 street-type discovery correction

Live Rachel/101 Campbell Lane replay proves raw abbreviated LN search misses the saved LANE record,
while a street-prefix query finds it. Add a generic normalized prefix query before raw street/name
queries; exclude unit/street-type spelling from discovery only. Preserve all full-address/unit
checks for the final link. Deduplicate and bound searches to three times twenty rows; chunk existing
guarded detail reads at fifty IDs. Existing address-only resolutions expose Check saved stop for
explicit retry; no silent manual-selection replacement. Full authenticated live resolve now selects
Sav A Tree’s saved ID for Rachel’s address. Twenty-two feature checks pass; physical retry pending.


### November 28 shared address search and common-sense matching amendment

Owner approves standard road-form equivalence throughout saved-stop searching/matching, small
spelling errors and omitted manifest unit numbers. Use the shared USPS-standard suffix/direction
vocabulary (utils/address-terms.ts) for address keys; preserve original displayed/stored text.
Provider variations, client address ranking, manifest matching and route duplicate identities
reuse it. Shared SQL search uses the same vocabulary, covered by full parity tests, an expression
index and bounded local word-similarity candidates. Business names retain their original search
semantics; exact saved-address links do not depend on identical recipient names.

A single long street word may differ by one insertion/deletion/substitution/transposition when
all other address components agree. Prefer exact streets; do not fuzzy-match house numbers,
directions, road types or explicit units. Omitted units are compatible; differing supplied units
are not. Multiple saved tenants still use business names to disambiguate and otherwise stay
reviewable. Keep fractions distinct. Canonicalize older route-import keys during comparisons so
abbreviation-vocabulary upgrades do not create duplicate route deliveries.

Provide one explicit Check saved stops action for the entire current draft, preserving saved
selections/exclusions and preserving an existing address choice if no saved match is found.
Read-only full-manifest QA checks every extracted stop, rather than requiring owner discovery of
each mismatch. Hosted migration explicitly approved and applied as 20261128170938; no shared stop
records or Intel rewritten. Fifty feature checks and eighteen route checks pass, hosted rollback
fixtures pass; physical batch refresh acceptance remains pending. No publishing approval implied.


### November 29 residential delivery lookup correction

Owner confirms batch saved-stop refresh and directs investigation of the four remaining unsaved
residential addresses before Monday field testing. These remain private route deliveries. Shared
address identity now lives in the Edge-compatible shared helper, re-exported for mobile, so road
forms and typo semantics cannot drift between runtimes.

Use the supplied state/province/postal format to constrain country. Verify actual house/street
components, allowing omitted road suffix and a compass direction omitted by provider data (never
opposite supplied directions). After primary lookup fails, use one bounded fallback without unit
or direction for discovery; keep the source address and final unit conflict checks. Postal town
names may differ at the same ZIP. When both town and ZIP differ, verify the supplied postal area
in the same region/country and require the exact delivery point within 25 km of that area. A single
rooftop, parcel or known address point may auto-resolve after these component checks; interpolated
or ambiguous points remain reviewable. All provider calls reserve the existing daily quota, and
no manifest contents are logged. No new shared stop, auth change, secret or database change.

Four real-address local replays now resolve uniquely with live provider data and mobile matching.
Fifty-eight feature checks and eighteen route regressions pass; TypeScript/lint pass. Hosted update
and standalone packaging remain separate approval/physical acceptance gates. General UX polish
and automatic sequencing remain outside this correction.


November 29 hosted verification receipt: owner explicitly approved updating the lookup service.
extract-mobile-manifest v4 is ACTIVE with verify_jwt=true; deployed entrypoint auth/owner configuration
matches the prior version. Full twelve-stop read-only lookup replay from both signed-in physical
phone runtimes returns twelve located deliveries, seven saved IDs and zero attention entries.
Five unsaved deliveries remain private. Replay leaves the owner draft/shared records untouched.
On-screen batch refresh acceptance and standalone work build remain pending; uncommitted.


### November 29 approved inspection actions

After owner confirms 12/0 on screen, provide explicit inspection actions in expanded stop details:
View Stop Intel opens the existing embedded Intel viewer for the matched saved ID with Back to
Manifest. View on Map opens the resolved private coordinate in a native map modal with marker,
source recipient/address and Back to Manifest. Preserve the underlying mounted draft, expanded
row and scroll position; native Back/accessibility escape dismiss private map preview. No new
shared stop, route navigation or draft replacement. Reuse NavigationStopIntel rather than creating
a parallel Intel page. Clear previews on account change. Only unresolved entries offer Retry lookup;
only eligible unresolved entries enable the batch Retry unresolved lookups action. Physical opening
and return checks are required on both phones before acceptance. General visual redesign deferred.

### November 29 owner correction — map controls and familiar symbols

Owner requests Street/Satellite in manifest location preview, rejects square S symbols, and
requests green route-preview pins with yellow route lines unchanged. Preview now offers explicit
Street/Satellite buttons. Shared 2D stop symbol returns to a round green marker with a strong
outline; the DZ target remains blue. Route-plan sheet native pin color is green. TypeScript,
scoped lint and diff checks pass; physical acceptance pending. Uncommitted, no release.

### November 29 — teardrop marker refinement

Owner requests familiar teardrop pins instead of oversized circles and the existing map/satellite
icon control over the map. Shared 2D stop marker now uses a 36x48 outlined green teardrop with a
white center; each stop anchor follows the tip, retaining exact coordinates. Compact legend pin
uses the same artwork. Blue DZ targets retain center anchors. Manifest map control now floats
at bottom right using AppCard/AppButton/AppIcon, consistent with DZ maps. Changed source:
components/freightiq-map-markers.tsx, app/import-manifest.tsx,
components/navigation-delivery-zone.tsx, app/(tabs)/stop.tsx, app/(tabs)/(map)/index.tsx.
TypeScript and diff checks pass; scoped lint has no errors and three existing warnings.
Phone visual acceptance pending. Work remains uncommitted; no release.

### November 29 — owner accepts marker pair and approves shared use

Single-screen blue truck DZ pin and green Stop pin accepted physically. Approved shared rollout
removes preview flags and replaces all shared 2D DZ bullseyes, including legends and Intel preview
maps, with the truck teardrop and tip anchors. Native 3D uses matching colors/dot/truck symbols and
equal sizes. TypeScript, diff and both native Dev builds pass; scoped lint has three existing
warnings/no errors. All-flow physical acceptance pending. No coordinate, route or database change;
uncommitted and no production release.

### November 29 — iPhone 3D visual acceptance

Owner screenshot at09:57 confirms the restored accepted camera baseline renders clear imagery
with green Stop and blue truck DZ pins in the correct area. Owner says much better and explicitly
defers closer initial zoom. Retain this framing without further tuning. Camera diagnostic code and
phone log removed; no data changes. Work remains uncommitted and unreleased.

### November 29 — both-phone manifest-to-route acceptance

Owner imports the twelve-stop matched/located manifest on iPhone, confirms12 added/0 existing,
and accepts Today's Route plus View on Map. Owner repeats the Pixel add/list/map test and reports
looks good. Both-phone batch append/list/map physical acceptance passes. Automatic sequencing is
not inferred. Final source review, commit/push, standalone builds and distribution remain separate
pending gates. No release occurred.

### November 29 — final review and private standalone packaging approved

Owner approves final review/commit and standalone build preparation.63 feature checks plus18 route
checks pass; TypeScript/diff pass; scoped lint0 errors/4 existing warnings. Only the approved
manifest/search/map changes are included; unrelated bot/training documents remain unstaged.
Private local Release Dev builds use existing signing/backend configuration with manifest flag
explicitly enabled. Physical server-disconnected acceptance remains required. No public release,
store submission or Routing Lab production lesson/optimizer activation.
