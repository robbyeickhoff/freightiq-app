import { roadRequest } from "./cost-observation";
import { normalizeStreet } from "./address-identity";
import type { RouteCoordinate } from "./route-plan";

type Point = [number, number];
type Waypoint = { name: string; location: Point };
type Destination = { name: string; address: string; lat: number; lng: number };

function valid(p: unknown): p is Point {
  return Array.isArray(p) && p.length === 2 && p.every((v, i) => Number.isFinite(v) && Math.abs(v) <= (i ? 90 : 180));
}

function waypoint(p: unknown): p is Waypoint {
  return !!p && typeof p === "object" && "name" in p && typeof p.name === "string" && "location" in p && valid(p.location);
}

function distance(a: Point, b: Point) {
  return 111195 * Math.hypot((a[0] - b[0]) * Math.cos((a[1] + b[1]) * Math.PI / 360), a[1] - b[1]);
}

export function streetKey(label: string) {
  const raw = label.trim().replace(/\s+(?:(?:ste|suite|suit|unit|apt|apartment)\.?\s+|#\s*)[\w-]+$/i, "")
    .replace(/\b(rd|road|st|street|dr|drive|ct|blvd|ave|way)\.?\s+(?:grand junction|nucla|telluride|montrose|mountain village)(?: co)?$/i, "$1");
  return normalizeStreet("1 " + raw).slice(2)
    .replace(/^colorado hwy (\d+)$/, "co $1")
    .replace(/^co (\d+) hwy$/, "co $1")
    .replace(/^us (?:rte|hwy) /, "us ")
    .replace(/^(?:county rd|co rd|cr) (\d+[a-z]) ([ns])$/, "cr $1$2")
    .replace(/^(?:county rd|co rd) /, "cr ")
    .replace(/^(us|hwy) 6 and 50$/, "$1 6 50");
}

export function deliveryStreet(stop: Pick<Destination, "address" | "name">) {
  // Search results sometimes put the numbered street in the title and town in the subtitle.
  for (const text of [stop.address, stop.name]) {
    const match = text.split(/[,\n]/, 1)[0].trim().match(/^\d+[a-z]?(?:-\d+)?\s+(.+)$/i);
    if (match) return streetKey(match[1]);
  }
  return "";
}

function samples(pin: Point): Point[] {
  return [20, 65, 150].flatMap(radius => Array.from({ length: 8 }, (_, i): Point => {
    const angle = i * Math.PI / 4;
    return [pin[0] + Math.sin(angle) * radius / (111195 * Math.cos(pin[1] * Math.PI / 180)),
      pin[1] + Math.cos(angle) * radius / 111195];
  }));
}

// Only the active leg needs a routing waypoint. Keep the delivery pin and all saved data intact.
export async function arrivalWaypoint(stop: Destination, origin: RouteCoordinate, signal: AbortSignal,
  token = process.env.EXPO_PUBLIC_MAPBOX_TOKEN, request = fetch): Promise<RouteCoordinate | null> {
  const expected = deliveryStreet(stop);
  const pin: Point = [stop.lng, stop.lat];
  const start: Point = [origin.longitude, origin.latitude];
  if (!expected || !token || !valid(pin) || !valid(start) || signal.aborted) return null;

  async function read(path: string, points: Point[], options: string) {
    if (signal.aborted || !points.every(valid)) throw Error("Arrival lookup cancelled");
    const coords = points.map(p => p.map(n => n.toFixed(6)).join(",")).join(";");
    const matrix = path.startsWith("directions-matrix/");
    const response = await roadRequest(matrix ? "arrival_matrix" : "directions", matrix ? points.length - 1 : 1, () => request(`https://api.mapbox.com/${path}/${coords}?${options}&access_token=${encodeURIComponent(token!)}`, { signal }));
    if (!response.ok) throw Error("Arrival lookup unavailable");
    const data = await response.json();
    if (data?.code !== "Ok") throw Error("No arrival");
    return data;
  }
  async function endpoint(target: Point) {
    const data = await read("directions/v5/mapbox/driving-traffic", [start, target], "overview=false&steps=false");
    const end = data.waypoints?.[1];
    return data.routes?.length && waypoint(end) ? end as Waypoint : null;
  }
  try {
    const base = await endpoint(pin);
    const road = base && streetKey(base.name);
    if (!road || road === expected || /\b(?:(?:frontage|access|service|private) (?:rd|dr|ln|way)|driveway)$/.test(road)) return null;
    const points = samples(pin);
    const data = await read("directions-matrix/v1/mapbox/driving", [pin, ...points],
      "sources=0&destinations=" + points.map((_, i) => i + 1).join(";"));
    if (!Array.isArray(data.destinations) || data.destinations.length !== points.length) return null;
    const hits: Waypoint[] = data.destinations.filter((p: unknown, i: number) =>
      waypoint(p) && Number.isFinite(data.durations?.[0]?.[i]) && streetKey(p.name) === expected);
    const target = hits.sort((a, b) => distance(pin, a.location) - distance(pin, b.location))[0]?.location;
    if (!target) return null;
    const end = await endpoint(target);
    // Verify the street and stability of the snap, independent of distance to the building.
    if (signal.aborted || !end || streetKey(end.name) !== expected || distance(target, end.location) > 10) return null;
    return { longitude: target[0], latitude: target[1] };
  } catch {
    // Offline, rate limited or unavailable. Let native navigation route to the original pin.
    return null;
  }
}
