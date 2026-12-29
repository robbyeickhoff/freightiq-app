import { roadRequest } from "./cost-observation";
import type { ScopedRoadPreference } from "./route-learning-scope";
import type { TodayRouteStop } from "./todays-route";

export const NORTH_AVENUE_ACCESS = "gustave-daltile-north-avenue";
export const lotMovements = ["North Avenue eastbound", "2930 North Avenue", "North Avenue westbound"];
type Point = { lat: number; lng: number };
type Step = { name?: string; maneuver?: {
  location?: number[]; type?: string; modifier?: string; bearing_before?: number; bearing_after?: number;
} };

function sharedLot(stop: TodayRouteStop) {
  if (Math.abs(stop.lat - 39.0779) > 0.0015 || Math.abs(stop.lng + 108.5096) > 0.0015) return false;
  if (stop.id === "1786934923244" || stop.id === "1775853151505") return true;
  return /\b2930\s+(?:north|n)\.?\s+ave(?:nue)?\b/i.test(stop.address) &&
    /\b(?:gustave?\s+(?:a\.?\s+)?larson|dal[\s-]*tile)\b/i.test(stop.name);
}

// Look at the driveway maneuver, not the relative positions of the customers
// or the final "arrive" instruction, which can describe the side of the road.
function preferredTurn(steps: Step[], entering: boolean): boolean | undefined {
  const indices = steps.map((_, i) => i);
  for (const i of entering ? indices.reverse() : indices) {
    const m = steps[i]?.maneuver;
    if (m?.type !== "turn" || !m.location || !Number.isFinite(m.location[0]) ||
        !Number.isFinite(m.location[1]) || Math.abs(m.location[0] + 108.50945) > 0.00065 ||
        Math.abs(m.location[1] - 39.07732) > 0.0003) continue;
    const street = steps[entering ? i - 1 : i]?.name ?? "";
    if (!/^(north|n)\.?\s+ave(?:nue)?\.?$/i.test(street)) continue;
    const driveway = entering ? m.bearing_after : m.bearing_before;
    if (driveway == null || !Number.isFinite(driveway) ||
        (entering ? Math.min(Math.abs(driveway), Math.abs(360 - driveway)) > 45 : Math.abs(driveway - 180) > 45)) continue;
    const heading = entering ? m.bearing_before : m.bearing_after;
    if (heading == null) return;
    const east = Math.abs(heading - 90) <= 35;
    const west = Math.abs(heading - 270) <= 35;
    if (entering ? east && m.modifier === "left" : west && m.modifier === "right") return true;
    if (entering ? west && m.modifier === "right" : east && m.modifier === "left") return false;
  }
}

export async function northAvenuePreference(
  rule: ScopedRoadPreference, baseline: TodayRouteStop[], movable: TodayRouteStop[],
  yard: Point | undefined, token: string, signal: AbortSignal,
  cost: (order: TodayRouteStop[]) => number,
): Promise<ScopedRoadPreference | undefined> {
  const lot = baseline.filter(sharedLot);
  if (!lot.length || signal.aborted || lot.some(stop => !movable.includes(stop))) return;
  const index = baseline.indexOf(lot[0]);
  if (baseline[index + lot.length - 1] !== lot[lot.length - 1]) return;
  const rest = baseline.filter(stop => !lot.includes(stop));
  // Keep both legs comparable. Never manufacture an exit by adding a trip home.
  if ((!index && !yard) || index === rest.length) return;
  const candidates = rest.flatMap((_, at) => {
    if (at === index || (!at && (!yard || !movable.includes(rest[0])))) return [];
    const order = [...rest.slice(0, at), ...lot, ...rest.slice(at)];
    const seconds = cost(order);
    return Number.isFinite(seconds) ? [{ order, at, seconds }] : [];
  }).sort((a, b) => a.seconds - b.seconds).slice(0, 2);
  if (!candidates.length) return;

  const controller = new AbortController();
  const abort = () => controller.abort();
  signal.addEventListener("abort", abort);
  const timeout = setTimeout(abort, 2500);
  async function check(from: Point, to: Point, entering: boolean) {
    const path = [from, to].map(p => [p.lng, p.lat].join(",")).join(";");
    const response = await roadRequest("directions", 1, () => fetch(`https://api.mapbox.com/directions/v5/mapbox/driving/${path}?steps=true&overview=false&geometries=geojson&access_token=${encodeURIComponent(token)}`,
      { signal: controller.signal }));
    if (!response.ok) return;
    const data = await response.json();
    const steps = data.routes?.[0]?.legs?.[0]?.steps;
    if (data.code === "Ok" && Array.isArray(steps)) return preferredTurn(steps, entering);
  }
  async function score(at: number) {
    const [into, out] = await Promise.all([
      check(rest[at - 1] ?? yard!, lot[0], true),
      check(lot[lot.length - 1], rest[at], false),
    ]);
    return into === undefined || out === undefined ? undefined : Number(into) + Number(out);
  }
  try {
    const before = await score(index);
    if (before === undefined || before === 2 || controller.signal.aborted) return;
    const results = await Promise.all(candidates.map(c => score(c.at).catch(() => undefined)));
    if (controller.signal.aborted) return;
    const best = results.findIndex(score => score === 2);
    const improved = best >= 0 ? best : results.findIndex(score => score !== undefined && score > before);
    if (improved < 0) return;
    // Keep the verified neighbors intact through the shared solver and review.
    const ranks = new Map<Point, string>();
    for (const stop of candidates[improved].order) if (movable.includes(stop)) ranks.set(stop, String(ranks.size));
    return { ...rule, orderedRoads: [...ranks.values()], zoneKey: point => ranks.get(point) ?? "" };
  } catch {
    return;
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener("abort", abort);
  }
}
