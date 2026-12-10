import AsyncStorage from "@react-native-async-storage/async-storage";

import bundledCatalog from "@/assets/navigation/verified-speed-limits.json";
import { containsOfflinePoint, type OfflineCoverage } from "@/utils/offline-route-corridor";
import { supabase } from "@/utils/supabase";

type Coordinate = [longitude: number, latitude: number];
type Segment = {
  road: string;
  direction: string;
  mph: number;
  source: string;
  verifiedOn: string;
  coordinates: Coordinate[];
};
type Catalog = { schemaVersion: 1; revision: number; segments: Segment[] };

const bundled = bundledCatalog as Catalog;
const key = (userId: string) => `freightiq:offline-speed-limits:v1:${userId}`;

function isCoordinate(value: unknown): value is Coordinate {
  return Array.isArray(value) && value.length === 2 &&
    value.every(Number.isFinite) && Math.abs(value[0]) <= 180 && Math.abs(value[1]) <= 90;
}

function parseCatalog(value: unknown): Catalog | null {
  if (!value || typeof value !== "object") return null;
  const catalog = value as Partial<Catalog>;
  if (catalog.schemaVersion !== 1 || typeof catalog.revision !== "number" ||
    !Number.isSafeInteger(catalog.revision) || catalog.revision < bundled.revision || !Array.isArray(catalog.segments) ||
    catalog.segments.length > 500) return null;
  if (!catalog.segments.every((segment) => segment &&
    typeof segment.road === "string" && segment.road.length > 0 &&
    ["northbound", "southbound", "eastbound", "westbound"].includes(segment.direction) &&
    typeof segment.source === "string" && segment.source.startsWith("https://") &&
    typeof segment.verifiedOn === "string" && /^\d{4}-\d{2}-\d{2}$/.test(segment.verifiedOn) &&
    Number.isInteger(segment.mph) && segment.mph >= 5 && segment.mph <= 85 &&
    Array.isArray(segment.coordinates) && segment.coordinates.length >= 2 &&
    segment.coordinates.length <= 5000 && segment.coordinates.every(isCoordinate))) return null;
  return catalog as Catalog;
}

async function readSaved(userId: string) {
  try {
    const value = await AsyncStorage.getItem(key(userId));
    return value ? parseCatalog(JSON.parse(value)) : null;
  } catch {
    return null;
  }
}

async function readPublished() {
  const { data } = supabase.storage.from("verified-navigation-data").getPublicUrl("speed-limits-v1.json");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2500);
  try {
    const response = await fetch(data.publicUrl, { signal: controller.signal });
    if (!response.ok) return null;
    return parseCatalog(await response.json());
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function saveOfflineSpeedLimits(
  userId: string,
  coverage: OfflineCoverage,
  check: () => Promise<void>,
) {
  const [published, saved] = await Promise.all([readPublished(), readSaved(userId)]);
  const current = published && published.revision >= (saved?.revision ?? bundled.revision)
    ? published : saved && saved.revision > bundled.revision ? saved : bundled;
  const segments = current.segments.filter(({ coordinates }) => coordinates.some(([longitude, latitude]) =>
    containsOfflinePoint(coverage, { longitude, latitude }),
  ));
  await check();
  await AsyncStorage.setItem(key(userId), JSON.stringify({ ...current, segments }));
}

export function removeOfflineSpeedLimits(userId: string) {
  return AsyncStorage.removeItem(key(userId));
}

export async function navigationSpeedLimits(userId: string) {
  const saved = await readSaved(userId);
  const source = saved ?? bundled;
  // Geometry is ordered in the direction of travel. Native guidance handles
  // every location update locally, even with the React screen in the background.
  return source.segments.map(({ mph, coordinates }) => ({
    mph,
    points: coordinates.map(([longitude, latitude]) => ({ longitude, latitude })),
  }));
}
