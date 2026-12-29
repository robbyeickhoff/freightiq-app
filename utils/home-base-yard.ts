import { roadRequest } from "./cost-observation";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { normalizeAddressText } from "./address-identity";
import { searchAddressVariations } from "./address-search";

export type YardLocation = { label: string; lat: number; lng: number };

function yardKey(userId: string) {
  return `freightiq:dev:route-yard:${userId}`;
}

function yardLocationKey(userId: string) {
  return `${yardKey(userId)}:location`;
}

export async function readHomeBaseYard(userId: string) {
  return AsyncStorage.getItem(yardKey(userId));
}

export async function readHomeBaseDestination(userId: string): Promise<{
  label: string; lat?: number; lng?: number;
} | null> {
  const [[, label], [, value]] = await AsyncStorage.multiGet([yardKey(userId), yardLocationKey(userId)]);
  if (!label) return null;
  if (value) {
    try {
      const yard = JSON.parse(value) as YardLocation | null;
      if (yard?.label === label && Number.isFinite(yard.lat) && Number.isFinite(yard.lng)) return yard;
    } catch {
      // The saved label is still usable by address-based navigation apps.
    }
  }
  return { label };
}

export async function clearHomeBaseYard(userId: string) {
  await AsyncStorage.multiRemove([yardKey(userId), yardLocationKey(userId)]);
}

export async function searchYardAddresses(address: string, signal: AbortSignal, options: {
  permanent?: boolean;
  proximity?: { lat: number; lng: number };
} = {}) {
  const { permanent = false, proximity } = options;
  const token = process.env.EXPO_PUBLIC_MAPBOX_TOKEN?.trim();
  if (!token) throw new Error("Address search is unavailable.");
  const results = await searchAddressVariations(address, async searchQuery => {
    const query = new URLSearchParams({
      q: searchQuery, types: "address", country: "US,CA", limit: permanent ? "1" : "5",
      autocomplete: permanent ? "false" : "true", access_token: token,
    });
    if (!permanent) query.set("proximity", proximity ? `${proximity.lng},${proximity.lat}` : "ip");
    if (permanent) query.set("permanent", "true");
    const request = () => fetch(`https://api.mapbox.com/search/geocode/v6/forward?${query}`, { signal });
    const response = await (permanent ? roadRequest("yard_permanent_geocode", 1, request) : request());
    if (!response.ok) throw new Error("Couldn’t look up the address. Try again.");
    const result = await response.json() as {
      features?: { geometry?: { coordinates?: number[] }; properties?: { full_address?: string; mapbox_id?: string } }[];
    };
    return (result.features ?? []).flatMap(feature => {
      const [lng, lat] = feature.geometry?.coordinates ?? [];
      const label = feature.properties?.full_address;
      return label && Number.isFinite(lat) && Number.isFinite(lng)
        ? [{ label, lat, lng, full_address: label, mapbox_id: feature.properties?.mapbox_id ?? label }] : [];
    });
  }, signal);
  return results.slice(0, permanent ? 1 : 5).map(({ label, lat, lng }) => ({
    label: String(label), lat: Number(lat), lng: Number(lng),
  }));
}

export async function saveHomeBaseYard(userId: string, yard: YardLocation) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const [confirmed] = await searchYardAddresses(yard.label, controller.signal, { permanent: true });
    if (!confirmed || normalizeAddressText(confirmed.label) !== normalizeAddressText(yard.label)) throw new Error("Couldn’t verify this address for saving.");
    await AsyncStorage.multiSet([
      [yardKey(userId), confirmed.label],
      [yardLocationKey(userId), JSON.stringify(confirmed)],
    ]);
  } finally {
    clearTimeout(timeout);
  }
}
