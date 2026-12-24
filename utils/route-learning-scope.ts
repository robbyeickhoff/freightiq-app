import type { SharedRoadPreference } from "./shared-route-sequence";

type Point = { lat: number; lng: number };
export type LearningBounds = readonly number[];

export type ScopedRoadPreference = SharedRoadPreference & {
  entryBounds: LearningBounds;
} & (
  | { firstBounds: LearningBounds; secondBounds: LearningBounds }
  | { orderedRoads: readonly string[]; zoneKey: (point: Point) => string }
);

// Submit kilometer-scale cells instead of exact delivery pins.
export function learningCell(point: Point): [number, number] {
  return [Math.floor(point.lat * 100), Math.floor(point.lng * 100)];
}

export function inLearningBounds(point: Point, bounds: LearningBounds) {
  const [lat, lng] = learningCell(point);
  return lat >= bounds[0] && lng >= bounds[1] && lat <= bounds[2] && lng <= bounds[3];
}

export function learningRoadGroup(point: Point, preference: ScopedRoadPreference) {
  if ("zoneKey" in preference) return preference.zoneKey(point);
  if (inLearningBounds(point, preference.firstBounds)) return preference.firstRoad;
  if (inLearningBounds(point, preference.secondBounds)) return preference.secondRoad;
  return "";
}

// The entry is a direction of travel, not necessarily the first delivery.
// With an automatic first stop the yard may be well upstream of the entry.
export function matchesSharedApproach(
  origin: Point & { id: string },
  order: readonly (Point & { id: string })[],
  rule: ScopedRoadPreference,
  meters: (from: string, to: string) => number | null | undefined,
) {
  if (inLearningBounds(origin, rule.entryBounds)) return true;
  if (learningRoadGroup(origin, rule)) return false;
  const destination = order.find(stop => learningRoadGroup(stop, rule));
  if (!destination) return false;
  const direct = meters(origin.id, destination.id);
  if (direct == null || !Number.isFinite(direct) || direct <= 0) return false;

  // A stop in the entry area provides a road-network waypoint. Allow one
  // approximate learning cell for local access off the through road.
  return order.some(entry => {
    if (!inLearningBounds(entry, rule.entryBounds) || learningRoadGroup(entry, rule)) return false;
    const inbound = meters(origin.id, entry.id);
    const onward = meters(entry.id, destination.id);
    return inbound != null && onward != null && inbound > 0 && onward > 0 &&
      inbound < direct && onward < direct && inbound + onward <= direct + 1000;
  });
}
