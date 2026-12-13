# FreightIQ Cameras Along Today’s Route V1 — Build Specification

**Status: Draft for Product Owner review — December 5, 2026**

**Workflow:** Specification review. Implementation requires approval. The active routing and navigation work remains governed by its existing specifications.

## 1. Driver experience

From Today’s Route, the driver taps **Cameras Along Route** before leaving or while parked. FreightIQ automatically lists available Colorado highway snapshots in the order the driver will pass them along the planned road route. The driver does not select cameras, build a favorites list, or sign in to COtrip.

Each location card shows the roadway and camera name, a snapshot, the view label when available, and the capture age when the source supplies a trustworthy timestamp. Group multiple views of one camera location in one card. Show one relevant available view first and let the driver open the other views on demand. Include a CDOT / COtrip source label and a link to the official map.

## 2. Source and data handling

- Use the [public COtrip camera catalog](https://api-511x-co.carsprogram.org/cameras/map-features). Discovery verified 999 location records in one response without a key, including Dallas Divide and Douglas Pass. Treat that count as a sample, not a guarantee.
- Normalize public Colorado highway features into source ID, coordinates, road identifier, display name, and available views. Keep the source's view label, image URL, capture timestamp, and broken status where supplied. Use still-image URLs or provided preview images. Skip video-only views in V1.
- Load catalog metadata on demand through a separate, shared metadata cache. Keep route matching on-device. The catalog request contains no stops, route coordinates, or driver identifiers. Allowlist HTTPS image hosts verified against the source catalog and fetch images directly on demand as cards become visible. Coalesce refresh requests and bound retries. Start with a proposed 15-minute metadata cache and confirm the cadence during the pilot.
- Keep the Operations Board CDOT subscription and ingestion independent. Public catalog access and sample images are verified. Before public release, review the applicable display and attribution terms for this source. The build does not depend on a reply to the prior inquiry to begin a pilot.

## 3. Route matching and ordering

Use the current full road-following route plan for the selected origin and ordered upcoming stops. FreightIQ remains authoritative for stop order. The existing route planner in `utils/route-plan.ts` returns combined coordinates and ordered legs, including long routes assembled in chunks. Reuse that plan through the existing route flow. Camera viewing adds no separate directions requests and does not depend on active navigation.

1. Find camera candidates near the road geometry. Use source route identifiers and existing route road information where available to distinguish parallel roads, ramps, and frontage roads. Start with a proposed 250-meter candidate search radius. Proximity alone is insufficient at ambiguous intersections. Omit ambiguous matches and confirm the threshold on pilot corridors before release.
2. Project each match onto the driven path and order by cumulative distance from the plan origin. Use known road direction to prefer the matching view. If an otherwise valid camera has only an opposite-facing view, label it accurately. Never infer a facing direction from the card’s position in the list.
3. Deduplicate by source camera ID and show each location at its first confirmed encounter. Use a stable ID to break ties. Keep distinct neighboring camera locations separate.
4. Recompute when a replacement plan is available after a route reorder, stop edit, completion, skip, removal, or origin change. Discard results for superseded plans. If no current road plan is available, show a prompt to use the existing route planning flow. Do not approximate with straight lines or show an old sequence as current.

## 4. Loading, freshness, and failure states

- Keep camera loading independent of the route screen and navigation. On weak signal, show the list as metadata becomes available and load images individually. A broken or slow view must not block neighboring cards. Offer a retry in the camera view.
- Use agency-provided capture time for age. Label missing or invalid capture times **Capture time unavailable**. Use a proposed 30-minute **Older image** label for the pilot and adjust using observed camera cadence. Never use fetch or catalog-update time as capture time.
- A previously loaded image may be shown with its original capture time when available. Indicate that refresh failed. If there is no usable image, show **Image unavailable**. V1 makes no offline snapshot guarantee and creates no image archive.
- Distinguish **No cameras found along this route**, **Camera service unavailable**, and **Route plan needed**. On a route that crosses the state line, show the covered Colorado segment and identify the view as Colorado coverage.

## 5. Scope boundaries

V1 is a foreground snapshot list on Today’s Route for Colorado. It excludes favorites, manual pin selection, other state feeds, video playback, background polling on the phone, alerts, image history, and condition or passability judgments. It does not modify route sequencing, route calculations, navigation, stop completion controls, or the existing offline route download.

## 6. Implementation sequence after approval

1. Verify the public catalog and a focused Western Colorado camera sample. Confirm view formats, age behavior, and the route-plan data available to match roads without changing navigation.
2. Implement catalog parsing and cache, then route matching and deterministic ordering. Verify representative routes and failure states before connecting the UI.
3. Add the Today’s Route entry point and snapshot list. Verify the pilot on physical iPhone and Android, including weak signal, before release review.

## 7. Acceptance criteria

- A Western Colorado pilot route with cameras loads an automatically ordered list with no manual camera selection. Compare known camera locations with the official COtrip map. Include CO-62 at Dallas Divide and test both driving directions where the route permits.
- Reversing or reordering a route produces the correct new camera order. Completing, skipping, or removing a stop uses the replacement plan. An older response arriving late cannot replace the current list.
- Parallel roads, crossings, loops, duplicate views, and a route beyond one directions-request chunk produce expected matches and stable ordering. An ambiguous camera is omitted.
- Fresh, older, unknown-time, and broken images render distinctly. A failed feed, empty route, no-camera route, mixed-state route, and weak-signal refresh are distinguishable.
- Opening or closing the feature does not change Today’s Route stops, the active stop, or navigation behavior. Camera requests do not send private route information to the source.
- Product Owner reviews the route match quality, the age label threshold, and the physical-device pilot before accepting V1.
