# FreightIQ Smart Sequence — AI Review and Driver Learning V1 Build Specification

## Status

Approved December 8, 2026. Manifest validation, AI route review, personal
rule confirmation, and shared evidence collection are implemented locally.
Live AI replays and signed-in phone acceptance remain pending. The pilot
flag and production settings remain off until rollout is approved. Shared
candidate activation requires its own evidence and approval.

## December 27 · Monthly free routes

Verified drivers get three distinct Smart Sequence routes per Mountain Time calendar month, independent of manifest imports. Check before optimization and claim when a suggestion is ready. Reruns, endpoint changes and carrying forward the same route retain its creation identity. Starting fresh or replacing the route creates a new identity. Keep AI review, personal rules and enabled shared guidance on allowed routes. Keep manual sequencing and saved rule management available at the limit.

Exempt the same 24 early tester accounts on both platforms. Do not grant pilot membership or submission privileges to free accounts. See the December 27 section of the field checklist for acceptance. Backend allowances activated December 27. Updated store builds and driver acceptance remain pending.

## Objective

Give a driver who is new to an area a practical, efficient stop order on the
first attempt. Use the correct delivery pins, minimize estimated road travel,
and account for operational choices such as clearing a zone in one pass.
Improve future suggestions with lessons that apply to a different day's stops.

Receiving hours, service duration, load planning, and turn-by-turn truck
navigation are outside this build. Drivers retain control of the route order.

## Starting point

- Manifest import already uses AI to extract entries. The saved-stop-first
  lookup is implemented locally and awaits deployment and phone acceptance.
- Smart Sequence already uses Mapbox's directional drive-time matrix and
  OR-Tools. The hosted solver now allows one second per solve.
- Today's Route uses saved FreightIQ stop pins for matched deliveries and Mapbox
  pins for address-only deliveries. It refreshes saved pins in the background.
- Today's Route captures the before-and-after order and the driver's reasons.
  Existing pilot reports share approximate location cells. Routing Lab has
  documented zone and corridor knowledge, including the westbound Ridgway
  Proper → Log Hill → Telluride sequence.

## Phase 1 — Verify manifest inputs and establish the baseline

1. Verify that new imports, Save and Find Location, Retry Lookup, and Recheck
   Stop List run the same saved-stop-first lookup. Use the selected FreightIQ
   stop's coordinates in the drive-time matrix. Use a Mapbox address result
   when an eligible saved match is unavailable.
2. Test street variants such as `125 3rd Ave` and `125 Third Avenue`, handwritten
   corrections, office annotations, and duplicate shipments. Preserve separate
   deliveries when the addresses or units differ. Present credible ambiguous
   matches for driver confirmation before applying them.
3. Verify the pin snapshot that reaches Smart Sequence, including a saved pin
   edited after the stop was added. Verify the driver's chosen start, finish,
   and fixed deliveries. Capture a repeatable baseline for the same stops and
   matrix under the same route choices.
4. Record baseline drive time, miles, repeated service of a zone, and preview
   latency. Keep sampled route data in an approved private test workspace.

## Phase 2 — Review the proposed order

1. Generate the baseline with the existing solver and road matrix. Give the AI
   anonymous stop IDs, the proposed order, relevant road costs, route choices,
   and applicable approved routing knowledge. Use road geography and direction
   for grouping. Treat the mailing city as a clue.
2. Ask for a structured response containing any issue, the affected stop IDs,
   an optional alternate order, and a short explanation. Look for repeated
   service of one area, unnecessary backtracking, and missed documented
   corridor flow. Test unfamiliar areas with an empty local-rule set.
3. Validate alternate orders in FreightIQ. Require every delivery exactly once,
   preservation of the active stop and pinned deliveries, the chosen start and
   finish, and reachable legs. Recompute estimated time and mileage from the
   same matrix. Apply a bounded tradeoff for verified zone or corridor benefit.
   Measure the tradeoff on replays and get approval for the cap before enabling
   the reviewer for drivers.
4. Show the validated order in the existing preview and explain consequential
   changes briefly. Retain manual edits and explicit Apply Order. Return the
   baseline if the AI times out, returns invalid data, or produces no
   qualifying improvement. Set a bounded review deadline and measure the added
   wait time before field rollout.

## Phase 3 — Turn corrections into reviewable rules

December 28 · Home Base settings are available to signed-in drivers. In builds with
route learning enabled, verified drivers can submit eligible changes for private
review and confirm their own submission. Tester membership is independent of
submission access. Save for Me remains local. Sending a report never approves or
publishes it. The existing reviewer process controls shared guidance.

1. December 17 owner revision. Compare the suggested and final orders on
   Done. Group each independent changed section regardless of drag history.
   Show both orders, allow multiple reasons per section and offer Today Only
   before drafting. Exclude selected stops from draft context, saved rules
   and review submissions while keeping them on the route. Keep the editable
   explanation and the save or share decision per section.
   Two-stop swaps support personal rules and shared reports. They cannot
   establish direction-dependent guidance without separate approach evidence.
2. Store the confirmed wording alongside the conditions the solver evaluates.
   Include the area or corridor, applicable direction, affected stop groups,
   preferred order, weight, maximum extra driving, evidence, and rule state.
   Keep criteria tied to the actual road situation so a later manifest can
   match even when it has different stops.
3. Make confirmed personal rules visible to that driver with controls to
   disable or delete them. Match the conditions before adding a bounded soft
   preference to the solver. Explicit route choices take precedence. Preserve
   existing correction history and handle records created before this build.
4. Keep shared submissions as candidates. Combine agreeing corrections from
   independent drivers and replay each candidate against comparable routes,
   opposite-direction routes, and routes with different stops. Define evidence
   thresholds and conflict handling before shared activation. Support withdrawing
   guidance and seeing which active rules affected a suggestion. A personal
   confirmation alone activates the rule for that driver.

## Privacy and reliability

Reuse existing authenticated access and personal/shared visibility boundaries.
Send only the routing context needed for a review or candidate rule. Keep raw
manifests, customer identities, exact private stop data, and driver histories
out of shared rules. Keep correction saving and route preview usable when the
AI service fails. Log bounded diagnostic events and timing without customer
details. Verify any proposed provider data handling before enabling live calls.

## Acceptance and rollout

| Check | Evidence required |
| --- | --- |
| Manifest inputs | Replay the December 8 photo. Offer the saved Telluride Ski & Golf Warehouse match for handwritten 110 Prospect Creek and the Mountain Lodge match with OFC. Verify the numbered-street variants and distinct units. |
| Montrose field route | Compare the previous order, zone grouping, and AI review on the same 10-stop matrix. Run open finish and Home Base return. Show the cost of clearing Montrose in one pass and handling Marmot Drive outbound. |
| Generalization | Compare old manifests from more than one area, including a route without local rules. Check fixed first and last stops, a route already in progress, and direction changes. Report time, miles, zone revisits, and wait time. |
| Invalid review | Replays cover missing or duplicate IDs, unreachable legs, a pinned-stop violation, unreasonable extra driving, and AI timeout. The driver still receives a usable baseline when one is available. |
| Learning | Confirm a rule from one run, apply it to a matching run with different stops, and check it stays inactive on the opposite direction and for an unrelated account. Verify disable, delete, conflicting evidence, and shared withdrawal. |

Review the replay results before enabling the reviewer in owner testing.
Verify the install and workflows on iPhone and Pixel before broader rollout.
Keep manifest verification, reviewer rollout, and rule activation separately
testable. Commit, push, backend deployment, and builds each follow their
applicable approval gates.

## Review decisions

- Approve the three-phase sequence and the archived manifests used for comparison.
- Set the maximum added drive time and preview latency after reviewing measured
  baseline and candidate results.
- Approve the evidence threshold and activation process for shared rules before
  any shared candidate can affect another driver's route.


## Implementation evidence — December 8

- Local manifest and database checks found the Telluride warehouse and Mountain
  Lodge fixtures. Numbered street variants match in both directions at lookup.
  Automated checks preserve distinct units and verify that a confirmed saved
  match supplies the saved coordinates before map lookup. The exact photo
  still needs signed-in device acceptance.
- Smart Sequence now requests current saved pins before building the matrix.
  Address-only stops retain their route pins. An unavailable directory read
  falls back to the pins on Today's Route.
- The offline reviewer validates candidate orders and measures their real cost.
  Run `node routing-lab/scripts/review-smart-sequence.mjs INPUT.json PROPOSAL.json`
  with anonymous matrix indices. Omit the proposal file to run the structured
  model comparison with an authorized model and local API key. The replay
  reports candidate costs alongside the baseline for review.
- On the 10-stop field replay with a Home Base return, moving Black Canyon
  Fire outbound added 2 min 20 sec and approximately 24 m versus the split
  order. Clearing Montrose and doing Marmot Drive outbound added 7 min 13 sec
  and about 2 mi. With an open finish the grouped baseline needed no alternate.
  These were supplied orders scored against live Mapbox road costs. They
  establish the tradeoffs to use when evaluating model output.
- Live model latency and output quality are still unmeasured. Local model
  credentials were unavailable. Review the authorized test model and data
  handling before sending live requests, then run the comparison before
  deciding the cap or exposing AI results in a driver preview.


## Integrated pilot

- The owner pilot uses the existing authenticated manifest backend. Route
  review sends anonymous stop indices, the road cost tables, and applicable
  ordering groups. It returns the road-time baseline on service failure or
  when the alternate order fails validation. The app checks every delivery,
  the chosen endpoints, pinned stops, costs, zone revisits, and applicable
  guidance from the same input before showing a reviewed order.
- The documented Ridgway Proper → Log Hill → westbound corridor is available
  to the reviewer when all three areas are present and the route approaches
  from the north. The matcher uses the existing Routing Lab polygons and
  skips ambiguous and boundary-adjacent points. The actual field pins were
  checked with Mapbox.
- Per-section correction reasons can draft an editable rule. Confirmed rules
  are stored on this phone per account and can be disabled or deleted from
  My Routing Rules. A personal rule matches coarse delivery and approach
  areas on later routes, honors pinned stops, and uses the existing
  two-minute personal detour budget. Exact-stop preferences still work.
- My Routing Rules shows the saved count, newest first. Each card starts
  collapsed and shows its status. New cards use available street or city
  and selected reasons. Older cards use saved examples and wording.
  On iPhone and Android, check that opening a card closes the previous
  one, scrolls the details into view when needed and keeps the full order,
  conditions, enable/disable and confirmed deletion accessible. Check
  the count after deletion and that reopening starts collapsed.
- Temporary Dev check on iPhone and Android · Open a preview with a
  locally saved rule and no active stop. Compare the rule number with
  My Routing Rules. Verify the match result, pinned deliveries, time
  difference against the road order and zone crossing counts. A rule
  already satisfied before shared guidance needs no detour check.
  Repeat with diagnostics off and identical inputs to verify the order
  stays the same. Keep the panel out of production. No diagnostic data
  is saved or sent. Remove the temporary trace after this investigation.
- Shared submissions can include coarse rule evidence. The private review
  summary counts independent accounts and opposing moves. Drafting,
  confirming, or sharing a rule does not publish it to other drivers.
- Local verification covers model failure, anonymous provider inputs,
  invalid model orders, the regular preview path, different-stop matching,
  opposite-direction rejection, private storage, and SQL permissions and
  evidence grouping. The model was simulated for these tests.
- The pilot needs an authorized live model configured on the existing
  backend, the approved reviewer detour cap, the owner app flag, and the
  database migrations. Live model replay, phone acceptance, and shared rule
  publication are pending.
