import type { SharedRoadPreference } from "./shared-route-sequence";

type Point = { lat: number; lng: number };
export type LearningBounds = readonly number[];

export type ScopedRoadPreference = SharedRoadPreference & {
  entryBounds: LearningBounds;
  firstBounds: LearningBounds;
  secondBounds: LearningBounds;
};

// Submit kilometer-scale cells instead of exact delivery pins.
export function learningCell(point: Point): [number, number] {
  return [Math.floor(point.lat * 100), Math.floor(point.lng * 100)];
}

export function inLearningBounds(point: Point, bounds: LearningBounds) {
  const [lat, lng] = learningCell(point);
  return lat >= bounds[0] && lng >= bounds[1] && lat <= bounds[2] && lng <= bounds[3];
}

export function learningRoadGroup(point: Point, preference: ScopedRoadPreference) {
  if (inLearningBounds(point, preference.firstBounds)) return preference.firstRoad;
  if (inLearningBounds(point, preference.secondBounds)) return preference.secondRoad;
  return "";
}
