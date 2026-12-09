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

function operationalZone(point: Point) {
  const matches = areas.filter(({ geometry }) =>
    contains(point, geometry.coordinates[0]) &&
    !geometry.coordinates.slice(1).some(ring => contains(point, ring)));
  if (matches.length !== 1 || matches[0].geometry.coordinates.some(ring => nearBoundary(point, ring))) return;
  return matches[0].properties.name;
}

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
