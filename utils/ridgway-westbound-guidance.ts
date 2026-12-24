import type { ScopedRoadPreference } from "./route-learning-scope";
import zoneData from "../routing-lab/src/data/telluride-route-zones.v1.json";

type Point = { lat: number; lng: number };

const downstream = new Set([
  "Placerville / Sawpit", "Wilson Mesa Ranch Zone", "Lawson Hill / Society",
  "Airport / Aldasoro", "Mountain Village", "Downtown Telluride", "South Park",
]);

const areas = zoneData.features.filter(({ properties }) =>
  properties.level !== "micro" && properties.level !== "group");

function contains(point: Point, ring: number[][]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x, y] = ring[i];
    const [px, py] = ring[j];
    if ((y > point.lat) !== (py > point.lat) &&
        point.lng < x + (px - x) * (point.lat - y) / (py - y)) inside = !inside;
  }
  return inside;
}

function nearBoundary(point: Point, ring: number[][]) {
  const scale = Math.cos(point.lat * Math.PI / 180) * 111320;
  return ring.slice(1).some(([lng, lat], i) => {
    const [previousLng, previousLat] = ring[i];
    const x = (previousLng - point.lng) * scale, y = (previousLat - point.lat) * 111320;
    const dx = (lng - previousLng) * scale, dy = (lat - previousLat) * 111320;
    const t = Math.min(1, Math.max(0, -(x * dx + y * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(x + t * dx, y + t * dy) < 75;
  });
}

export const mappedOperationalZones = new Set(areas.map(area => area.properties.name));

export function mappedZone(point: Point, skipEdges = false) {
  return uniqueZone(point, areas, skipEdges);
}

const microAreas = zoneData.features.filter(area => area.properties.level === "micro");
export function microZoneNames(parent: string) {
  return new Set(microAreas.filter(area => area.properties.parent === parent).map(area => area.properties.name));
}
export function mappedMicroZone(point: Point, parent: string) {
  return uniqueZone(point, microAreas.filter(area => area.properties.parent === parent), false);
}

type ZonePolygon = { properties: { name: string }; geometry: { coordinates: number[][][] } };

export function uniqueZone(point: Point, candidates: ZonePolygon[], skipEdges: boolean) {
  const matches = candidates.filter(({ geometry }) =>
    contains(point, geometry.coordinates[0]) &&
    !geometry.coordinates.slice(1).some(ring => contains(point, ring)));
  if (matches.length !== 1 || skipEdges && matches[0].geometry.coordinates.some(ring => nearBoundary(point, ring))) return;
  return matches[0].properties.name;
}

const operationalZone = (point: Point) => mappedZone(point, true);

export function ridgwayWestboundGuidance(points: readonly Point[], start: Point) {
  // Routing Lab LogHill.md documents Ridgway Proper → Log Hill → the westbound
  // corridor. Require all three areas and a start on the north approach.
  if (start.lat < 38 || start.lat > 40 || start.lng < -108.9 || start.lng > -107) return [];
  const zones = points.map(operationalZone);
  const ridgway = zones.flatMap((zone, index) => zone === "Ridgway Proper" ? [index] : []);
  const logHill = zones.flatMap((zone, index) => zone === "Log Hill" ? [index] : []);
  const west = zones.flatMap((zone, index) => zone && downstream.has(zone) ? [index] : []);
  if (!ridgway.length || !logHill.length || !west.length || operationalZone(start) === "Log Hill" ||
      ridgway.some(index => start.lat < points[index].lat)) return [];
  return [{ before: ridgway, after: logHill }, { before: logHill, after: west }];
}

export const RIDGWAY_WESTBOUND = "ridgway-westbound";

// Use the proposed trip, not the manifest order, to identify the outbound leg.
// A driver can pin a delivery in town on the way to Ouray.
export function westboundPreference(
  rule: ScopedRoadPreference, origin: Point, order: readonly Point[], movable: readonly Point[],
): ScopedRoadPreference | undefined {
  if (rule.id !== RIDGWAY_WESTBOUND || !("zoneKey" in rule)) return;
  const startZone = mappedZone(origin);
  if (downstream.has(startZone ?? "") || startZone === "Log Hill") return;
  const zones = order.map(point => mappedZone(point));
  const exit = zones.findIndex(zone => downstream.has(zone ?? ""));
  if (exit < 0 || (startZone !== "Ouray" && !zones.includes("Ouray"))) return;
  const keys = new Map<Point, string>();
  const eastings = new Set<number>();
  for (const [index, point] of order.entries()) {
    const zone = zones[index];
    if (zone !== "Ouray" && zone !== "Ridgway Proper" && zone !== "Log Hill") continue;
    if (index >= exit) return; // West End first or a return trip.
    if (!movable.includes(point) || !rule.zoneKey(point)) continue;
    if (zone === "Ridgway Proper") eastings.add(point.lng);
    keys.set(point, zone === "Ridgway Proper" ? String(point.lng) : zone);
  }
  if (!eastings.size || new Set(keys.values()).size < 2) return;
  const orderedRoads = ["Ouray", ...[...eastings].sort((a, b) => b - a).map(String), "Log Hill"];
  return { ...rule, orderedRoads, zoneKey: point => keys.get(point) ?? "" };
}
