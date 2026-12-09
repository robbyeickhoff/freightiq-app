export type DirectNavigationDestination = {
  id: string; name: string; address: string; lat: number; lng: number;
  freightIqStop: boolean;
};

// Map navigation is a single destination, independent of Today's Route storage.
export function readDirectNavigation(raw: string | undefined): DirectNavigationDestination | null {
  if (!raw || raw.length > 6000) return null;
  try {
    const value = JSON.parse(raw);
    if (typeof value.id !== "string" || !value.id || typeof value.name !== "string" || !value.name.trim() ||
        typeof value.address !== "string" || typeof value.freightIqStop !== "boolean" ||
        !Number.isFinite(value.lat) || Math.abs(value.lat) > 90 ||
        !Number.isFinite(value.lng) || Math.abs(value.lng) > 180) return null;
    return { id: value.id, name: value.name, address: value.address, lat: value.lat, lng: value.lng,
      freightIqStop: value.freightIqStop };
  } catch { return null; }
}

export async function resolveHomeBaseDirectNavigation(
  yard: { label: string; lat?: number; lng?: number },
  lookup: () => Promise<{ label: string; lat: number; lng: number }[]>,
): Promise<DirectNavigationDestination | null> {
  const direct = (point: { lat?: number; lng?: number }) => readDirectNavigation(JSON.stringify({
    id: "direct:home-base",
    name: "Home Base",
    address: yard.label,
    lat: point.lat,
    lng: point.lng,
    freightIqStop: false,
  }));
  const saved = direct(yard);
  if (saved) return saved;
  const labelKey = (label: string) => label.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const matches = new Map<string, DirectNavigationDestination>();
  for (const candidate of await lookup()) {
    if (labelKey(candidate.label) !== labelKey(yard.label)) continue;
    const resolved = direct(candidate);
    if (resolved) matches.set(`${resolved.lat},${resolved.lng}`, resolved);
  }
  return matches.size === 1 ? [...matches.values()][0] : null;
}
