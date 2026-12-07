import AsyncStorage from "@react-native-async-storage/async-storage";

export type YardLocation = { label: string; lat: number; lng: number };

function yardKey(userId: string) {
  return `freightiq:dev:route-yard:${userId}`;
}

export async function readHomeBaseYard(userId: string) {
  return AsyncStorage.getItem(yardKey(userId));
}

export async function clearHomeBaseYard(userId: string) {
  await AsyncStorage.removeItem(yardKey(userId));
}

export async function searchYardAddresses(address: string, signal: AbortSignal, options: {
  permanent?: boolean;
  proximity?: { lat: number; lng: number };
} = {}) {
  const { permanent = false, proximity } = options;
  const token = process.env.EXPO_PUBLIC_MAPBOX_TOKEN?.trim();
  if (!token) throw new Error("Address search is unavailable.");
  const normalized = address.trim().replace(/^(\d+[a-z]?\s+\d+)(rd|road|st|street|ave|avenue|ln|lane|dr|drive|ct|court)\b/i, "$1 $2");
  const query = new URLSearchParams({
    q: normalized, types: "address", country: "US,CA", limit: permanent ? "1" : "5",
    autocomplete: permanent ? "false" : "true", access_token: token,
  });
  if (!permanent) query.set("proximity", proximity ? `${proximity.lng},${proximity.lat}` : "ip");
  if (permanent) query.set("permanent", "true");
  const response = await fetch(`https://api.mapbox.com/search/geocode/v6/forward?${query}`, { signal });
  if (!response.ok) throw new Error("Couldn’t look up the address. Try again.");
  const result = await response.json() as {
    features?: { geometry?: { coordinates?: number[] }; properties?: { full_address?: string } }[];
  };
  return (result.features ?? []).flatMap(feature => {
    const [lng, lat] = feature.geometry?.coordinates ?? [];
    const label = feature.properties?.full_address;
    return label && Number.isFinite(lat) && Number.isFinite(lng) ? [{ label, lat, lng }] : [];
  });
}

export async function saveHomeBaseYard(userId: string, yard: YardLocation) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const [confirmed] = await searchYardAddresses(yard.label, controller.signal, { permanent: true });
    if (!confirmed || confirmed.label !== yard.label) throw new Error("Couldn’t verify this address for saving.");
    await AsyncStorage.setItem(yardKey(userId), confirmed.label);
  } finally {
    clearTimeout(timeout);
  }
}
