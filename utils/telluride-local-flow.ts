import { mappedMicroZone, mappedZone } from "./ridgway-westbound-guidance";
import type { ScopedRoadPreference } from "./route-learning-scope";

type Point = { lat: number; lng: number; address?: string };

export function localArea(id: string) {
  if (id === "downtown-telluride-west-entry") return "Downtown Telluride";
  if (id === "mountain-village-inbound") return "Mountain Village";
}

// The Lab's physical block and road exceptions take precedence over polygon edges.
export function localZone(point: Point, area: string) {
  const zone = mappedMicroZone(point, area);
  if (!zone) return;
  const street = (point.address ?? "").toUpperCase().replace(/[.,]/g, " ");
  if (area === "Downtown Telluride") {
    const block = street.match(/\b(\d+)\s+(EAST|E|WEST|W)\s+(COLORADO|COLUMBIA)\s+AVE(?:NUE)?\b/);
    if (block && Number(block[1]) >= 100) {
      if (block[2].startsWith("E")) return Number(block[1]) >= 300 ? "Zone 2 East" : "Zone 3 Central / North";
      if (block[3] === "COLORADO" && Number(block[1]) < 600) return "Zone 3 Central / North";
    }
  } else {
    if (/\bVICTORIA DR(?:IVE)?\b/.test(street)) return "Mountain Village West";
    if (/\b457 MOUNTAIN VILLAGE (BLVD|BOULEVARD)\b/.test(street)) return "Mountain Village East";
    if (zone === "Mountain Village East" && /\b(SUNNY RIDGE|COUNTRY CLUB|ASPEN RIDGE|VISCHER)\b/.test(street))
      return "Mountain Village North";
  }
  return zone;
}

// These upstream zones feed the western highway approach even when the
// previous pin (Ouray or Log Hill, for example) lies east of the first stop.
const upstream = new Set(["Ouray", "Ridgway Proper", "Ridgway North", "Log Hill",
  "Placerville / Sawpit", "Wilson Mesa Ranch Zone", "Lawson Hill / Society",
  "Airport / Aldasoro", "South Park"]);

export function matchesLocalVisit(rule: ScopedRoadPreference, start: Point, order: Point[], movable: Point[]) {
  const area = localArea(rule.id);
  if (!area || !("zoneKey" in rule)) return false;
  const keys = order.map(stop => rule.zoneKey(stop));
  const first = keys.findIndex(Boolean);
  if (first < 0) return false;
  const approach = first ? order[first - 1] : start;
  const previous = mappedZone(approach);
  if (rule.zoneKey(approach) || previous === area) return false;
  const viaHighway = upstream.has(previous ?? "") ||
    (previous === "Mountain Village" && area === "Downtown Telluride");
  if (!viaHighway && approach.lng >= order[first].lng) return false;
  // Never swap freight between separate visits to town.
  let last = keys.length - 1;
  while (!keys[last]) last--;
  for (let i = first + 1; i < last; i++) {
    if (keys[i]) continue;
    const other = mappedZone(order[i]);
    if (other && other !== area) return false;
  }
  return new Set(movable.map(stop => rule.zoneKey(stop)).filter(Boolean)).size >= 2;
}
