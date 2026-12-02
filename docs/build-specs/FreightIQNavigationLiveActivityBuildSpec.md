# FreightIQ Navigation Live Activity

Status: Dev checks passed, internal TestFlight verification pending

Operating mode: Engineering
Delivery: Direct Codex Edit, private iPhone verification first

## Driver experience

While embedded turn-by-turn guidance is active, show one FreightIQ Live Activity. Its Lock Screen card shows the maneuver arrow, street or instruction, distance to the maneuver, and ETA to the current stop. The compact Dynamic Island shows the arrow and distance as space allows. Both surfaces open the current navigation screen in the same app variant that started guidance, after unlocking if required.

## Implementation

Use ActivityKit and a WidgetKit extension with distinct Dev and production bundle identities. Configure extension embedding and signing in the native build workflow. Use the active Mapbox session's native maneuver and leg progress as the source, including when JavaScript is suspended. Publish meaningful changes at a bounded cadence and mark guidance stale if updates stop. Replace the displayed instruction when the route changes or a reroute starts. Clear the activity on arrival at the current destination, End Navigation, or session teardown, and start it again when guidance for the next stop begins. Respect disabled or dismissed Live Activities. Keep existing turn notifications available.

Use the initiating app variant's URL scheme and verify the navigation session on return. If guidance has ended, open Today's Route. Keep updates on device and omit customer names and delivery addresses from the Lock Screen card. The full interactive map remains inside the unlocked app. iOS controls Dynamic Island placement alongside media and may limit update frequency.

## Acceptance

- Install the private Dev build alongside regular FreightIQ. Verify the Lock Screen card and compact and expanded Dynamic Island views during real guidance.
- Check that turns and ETA update while locked, reroutes replace the old turn, and stale instructions clear or become visibly stale.
- Tap both surfaces and verify the initiating build and correct guidance session open. Repeat with a podcast playing.
- Verify arrival, advancing to the next stop, ending navigation, disabled Live Activities, and reopening after interruption. Confirm existing turn alerts still work.
- Review the native diff and build results before physical acceptance. Production build and distribution require their separate release steps.

## November 20 — production-only activity correction

Owner reported Dev and production navigation activities competing during field work and explicitly
requested a code fix. Navigation Live Activities are now production-only. Dev keeps embedded
guidance but does not create Dynamic Island or Lock Screen navigation cards; module startup and
attempted guidance startup clear activities belonging to Dev. Production End Navigation clears all
of its navigation activities, including activities no longer held by the current controller.
Activity creation failure remains retryable. Each app can only clean up its own activities; the
already installed Dev activity requires running the updated Dev app once. Production cannot remove
another installed app's activity. Verify updated Dev startup clears its old card, Dev guidance
creates none, and production guidance/tap/End Navigation still work. Native build and physical
acceptance remain pending; no release authorized by this correction alone.

## November 22 — Dev launcher cleanup follow-up

Owner reports an Island item still opens Dev's connection screen after both-phone acceptance.
Connected process inspection shows Dev navigation widget extension still running; this does not
establish when the activity was created. Found cleanup only on Expo module creation and guidance
start, neither guaranteed in the launcher without Metro. Run the existing variant-guarded cleanup
from native AppDelegate launch, before JavaScript. Set NSSupportsLiveActivities false for Dev in
the config plugin; keep true for production. Existing navigation creation guard remains. Verify
Dev cold launch at connection screen clears its old activity, then Dev navigation creates none,
and regular build 84 still opens its own navigation. Production candidates unchanged.

Native Dev build and install pass; owner confirms the Island is gone and approves commit/push.
Plugin regression checks cover variant capabilities, pre-JavaScript launch placement, idempotence
and missing launch anchor. Existing activity lifecycle checks pass. No replacement production build.

## December 1 — approved Lock Screen readability polish

Improve only the Lock Screen card: prominent maneuver arrow and maneuver distance,
clear road/instruction, then compact ETA, remaining time and mileage to the current
stop from native leg progress. Keep customer names/addresses out. Hide metrics when
stale or rerouting/unavailable. Preserve Dynamic Island layout, lifecycle, update cadence,
return link and production-only behavior. Optional new state fields remain compatible
with older activity payloads. Native widget compile and lifecycle checks precede physical
production iPhone review with lock/unlock, podcast, reroute and stale states.
