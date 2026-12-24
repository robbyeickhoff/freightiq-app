import geography from "../routing-lab/src/data/grand-junction-zones.v2.json";
import { uniqueZone } from "./ridgway-westbound-guidance";
import type { ScopedRoadPreference } from "./route-learning-scope";

export const FRUITA_FLOW = "fruita-continuous-flow";
const valley = geography.features.filter(area => area.properties.level === "parent");
export const valleyZones = new Set(valley.map(area => area.properties.name));
type Point = { lat: number; lng: number };
export const valleyZone = (point: Point) => uniqueZone(point, valley, false);

// Keep the rest of the route in its original relative order. Include the
// actual entry and exit legs in the comparison, even when the next area varies.
export function fruitaPreference<T extends Point>(
  rule: ScopedRoadPreference, baseline: T[], movable: T[],
  evaluate: (order: T[]) => { meters: number; curbPenalty: number } | undefined,
): ScopedRoadPreference | undefined {
  if (rule.id !== FRUITA_FLOW || !("zoneKey" in rule)) return;
  const local = baseline.filter(stop => rule.zoneKey(stop) === rule.firstRoad);
  if (local.length < 2) return;
  const first = baseline.indexOf(local[0]);
  const last = baseline.indexOf(local[local.length - 1]);
  const segment = baseline.slice(first, last + 1);
  const other = segment.filter(stop => !local.includes(stop));
  const original = evaluate(baseline);
  if (!original) return;
  const maxCurbPenalty = original.curbPenalty;
  let best = original;
  const selected: T[] = [];
  const consider = (stops: T[]) => {
    for (let i = 0; i <= other.length; i++) {
      const group = [...other.slice(0, i), ...stops, ...other.slice(i)];
      if (group.some((stop, j) => !movable.includes(stop) && stop !== segment[j])) continue;
      const candidate = [...baseline.slice(0, first), ...group, ...baseline.slice(last + 1)];
      const score = evaluate(candidate);
      if (!score || score.curbPenalty > maxCurbPenalty) continue;
      if (score.meters < best.meters ||
          (score.meters === best.meters && (score.curbPenalty < best.curbPenalty ||
            (!selected.length && other.length > 0)))) {
        best = score;
        selected.splice(0, selected.length, ...group);
      }
    }
  };
  // Try a single continuous visit, then each single-stop adjustment within it.
  consider(local);
  for (let from = 0; from < local.length; from++) {
    for (let to = 0; to < local.length; to++) {
      if (from === to) continue;
      const candidate = local.slice();
      candidate.splice(to, 0, candidate.splice(from, 1)[0]);
      consider(candidate);
    }
  }
  if (!selected.length) return;
  // Only this run's movable slots participate in the shared budget and review.
  const ranks = new Map<Point, string>();
  for (const stop of selected) if (movable.includes(stop)) ranks.set(stop, String(ranks.size));
  return { ...rule, orderedRoads: [...ranks.values()], zoneKey: point => ranks.get(point) ?? "" };
}
