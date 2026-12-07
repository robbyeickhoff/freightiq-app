# Shared Route Sequencing V1

Status: Road-time and Telluride guidance replays pass locally, including the second driver's Lab comparison screen. Today's Route has a development-only road-time suggestion preview. Shared guidance and correction capture in the app are pending.

## Outcome

A driver can bring a manifest to FreightIQ and get a practical stop order, even
in an unfamiliar area. Where other drivers have taught FreightIQ how the roads
work, their reviewed corrections improve the proposal for anyone routing there,
including drivers with different stop lists and accounts.

FreightIQ learns continuously from everyday use in Today’s Route. Routing Lab
provides starting knowledge and an isolated place to verify the learning loop.
The existing Telluride field runs are the benchmark. Use the saved 12-stop
comparison as one regression case. The owner does not need to repeat those
tests as part of implementation.

## First implementation

1. Review existing approved Lab corrections and their route evidence. Group
   repeated corrections that teach the same road or area preference. Retain the
   conditions, exceptions, and source evidence. Exact stop placements without
   a transferable reason remain usable as historical examples.
2. Turn supported preferences into reviewable rules scoped to a road, corridor,
   or area and a direction or route condition when relevant. Approve sanitized
   rule text for shared use separately from approving a private Lab lesson.
   Examples of rule shapes include finishing a corridor before leaving when
   re-entry is costly, and working a deeper stop before an exit-side stop when
   that improves onward flow. These examples are not approvals for specific rules.
3. Build an opt-in Lab proposal for a different test account and different
   stops. Use resolved pins, start and finish, and road travel information to
   produce a reasonable baseline without requiring saved zones. Apply approved
   local preferences only when today's route matches their conditions. Validate
   that each included stop occurs once. Keep the proposal editable.
4. Show which approved shared preferences affected the order and why. Compare
   guidance on and off with the same stops, starting conditions, and baseline
   so a change can be attributed to the guidance. Keep the original Lab
   proposal and exact-stop replay available for comparison.

## Telluride test candidates

On the normal inbound Telluride approach, finish Placerville / Sawpit before
Mountain Village, then finish Mountain Village before Downtown Telluride.
These are the two applicable preferences in `docs/routing/MacroZones.md`.
Excluding the practice run, saved Lab orders placed the areas in that order
on 26 of 26 runs containing the first pair and 37 of 37 containing the second.
Apply only to the normal inbound approach with the relevant stops present.
The wider route can have a different plan, and guidance applies only within
the permitted additional travel time.

Run the comparison from the repository root with
`node --env-file=.env routing-lab/scripts/verify-telluride-road-flow.ts`.
The 11-stop public practice list omits the potentially residential entry.
The replay used a two-minute test cap and added seven estimated seconds.
Outbound guidance made no change. The owner approved the two preferences for the
isolated Lab test. The rollback-only database test in
`routing-lab/supabase/tests/database/shared_road_flow_replay.sql` used the
existing private Lab policies with two authenticated role identities. It piped
the second driver's read-only preferences into the road replay using
`--guidance-stdin`. The second driver could see their own route and import,
but could not see the first driver's route, import, or private lesson.
Two temporary accounts also signed in with passwords against the local Lab
services. The second driver's signed-in API response supplied the same two
preferences to the replay, which preserved all 11 stops and added seven
estimated seconds. Both accounts and the local test tables were removed and
cleanup was verified. No hosted data changed.

The local development screen is enabled by
`VITE_ROUTING_LAB_ROAD_FLOW_TEST=true` with the local Supabase URL and the
second test account configured as the Lab's allowed email. The screen displays
both 11-stop orders and the explanation returned for the preference that moved
stops. Browser verification passed using the second driver's password sign-in.
The comparison endpoint rejected a request without a session. The endpoint
and panel are available only in the local development test.

## How usage improves the next route

On the December 6 iPhone replay of Thursday's route, the owner accepted the
overall order with Artisan Builders pinned first and Home Base at both ends.
The preview showed 539 estimated minutes and 319 miles for the suggestion.
The owner would move Boot Doctors in Placerville from seventh to third, before
Artistic Systems and the Telluride-area deliveries. Both passes go by the
stop, with no meaningful mileage or backtracking difference in the owner's
assessment. Completing the delivery inbound clears trailer space for possible
Telluride pickups. Record this as driver-reviewed evidence for breaking a
near tie when a delivery is already on the inbound path. The exact savings
of the correction were not measured.

Today's Route can preview a first-pass order in development builds. A draft
can start at the saved Home Base and optionally pin any delivery first. Without
Home Base, the first delivery is also the route's starting point. An active
route keeps its active stop fixed. The driver can leave the finish open, fix
a delivery as last, or return to a yard. A yard used at both ends counts as
one point toward the 25-point road-time request limit.
Apply Order saves through the existing manual sequencing path. The driver can
then use the same manual sequencing controls to make corrections. Live road
times were verified locally. The owner previewed and applied the suggestion
on iPhone before making the Boot Doctors correction.

Capture FreightIQ's suggested order, the order the driver chooses, and the
reason when a meaningful correction needs one. Use ordinary route edits and
completed runs as evidence. A difference in actual order may reflect what
happened that day; use the driver's reason or repeated supporting examples
before treating it as a reusable preference. A repeated pattern can strengthen a proposed preference.
A one-off remains specific to that run. Conflicting corrections go back to
review. Shared guidance carries the reviewed road-level reason, its conditions,
and its provenance. Keep raw manifests, customer names, private notes, and
driver histories in their existing private scope. Shared sequencing should
never require a new driver to read another driver's route.

The development app records the accepted suggestion and subsequent explicit
reorders of the same upcoming deliveries in the device's existing route
record. The driver can add a reason in Sequence Stops. A later reorder clears
the earlier reason so it cannot be attributed to a different change. This
live record is replaced by a new accepted suggestion. Adding a reason also
archives the correction privately on the device, per signed-in driver, so it
survives a new route. The local archive keeps the latest 30 reviewed entries.

`node --env-file=.env routing-lab/scripts/verify-telluride-road-flow.ts --driver-correction`
reconstructs the Boot Doctors change as a test fixture and reviews a candidate
scoped to the inbound approach. It applies the sanitized preference to 11
different practice stops and adds seven estimated seconds. The fixture checks
that unapproved, conflicting, and wrong-direction evidence cannot publish
the preference. The local replay does not publish a real preference or read
the phone's archive. On December 7 the owner confirmed that **Free up space
for pickups** remained visible after tapping **Done** and reopening
**Sequence Stops** on iPhone. The iPhone correction reason check passed.
The owner then confirmed the polished iPhone flow worked and looked good after
the Home Base setup links and same-route correction retest were added.
The owner's exported summary confirmed the seventh delivery moved to third
with the pickup-space reason. The local `--correction-stdin` replay used that
actual summary and moved the different Placerville/Sawpit deliveries before
Mountain Village, preserving all 11 stops for seven extra estimated seconds.
The mobile learning flow uses private reports and reviewed guidance. Drivers
can submit a correction from anywhere. The submission contains the reason and
the before/after order of approximate, kilometer-scale location cells. Stop
identifiers, names, addresses, and exact pins stay on the device. A reviewer
defines the entry area and two groups to order, with a maximum travel-time
allowance. The same process applies in any area without prebuilt zones. The
current matcher requires a fixed first delivery in the reviewed entry area
and applies at most one preference to a draft proposal. Opposing reviewed
evidence withdraws the guidance until reviewed again.

The two-account mobile replay passed locally with real road times and different
stops in both areas. Placerville Schoolhouse moved ahead of Mountain Village
for 11 extra estimated seconds. Mesa Mall moved ahead of Canyon View Park in
the Grand Junction fixture for 16 extra estimated seconds. A different first
delivery outside the entry area did not apply either rule. Review access,
private source data, and conflict withdrawal also passed. The town evidence
was a test fixture. Hosted deployment and field distribution are pending.

Run `node --env-file=.env routing-lab/scripts/verify-mobile-learning-pilot.mjs`
from the repository root against the local test services.

Give corridor backtracking a cost based on actual extra driving. A small town
loop can be sensible. Favor easy turns and fewer crossings where the road data
supports it. A signal or another easy way back onto the main road can make an
opposite-side stop worthwhile. A right-hand preference must never become a
universal side-of-road rule. Where turn or crossing information is unavailable,
use the available road travel evidence and disclose the uncertainty.

## Acceptance

- With all local knowledge disabled, a new area with no saved zones still gets
  a complete, editable proposal. Check a long corridor and a town route.
- A different test account with a different stop list benefits from a reviewed
  rule derived from earlier Lab work. Show the original order, the new order,
  and the matching rule. Include an example with no shared rule match.
- Verify a rule does not apply when the direction or route condition differs.
  Check that short town backtracking and a viable signal-assisted return are
  allowed when they improve the route. Preserve equivalent orders.
- Use existing Telluride evidence and the saved comparison to guard against
  regressions. Keep the comparison route's own corrections out of the reference
  lessons for that replay.
- In an isolated test of the app learning flow, start with no Lab lesson for an
  area. One test driver corrects the order through Today’s Route. Review the
  resulting road preference and verify a second driver with a different
  manifest can benefit. Repeat with supporting and conflicting evidence.
- Verify the other account can get the approved guidance without seeing private
  source routes. Verify that unapproved and conflicting corrections do not
  change a shared proposal.

## Release boundary

Build and verify in stages. First prove the shared proposal in the isolated
Lab. Then wire suggestions and correction capture into Today’s Route and prove
that the app generates new evidence that improves a later proposal. Both are
required for V1. Production data changes, promotion of real lessons into a
shared catalog, and production builds require their own approval.
