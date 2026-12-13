// Preserve browser storage behavior. SecureStore is available on the mobile builds.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { emptyTodayRoute, parseTodayRoute, todayRouteStorageKey, type TodayRoute } from "./todays-route";

export async function readStoredTodayRoute(userId: string): Promise<TodayRoute> {
  const key = todayRouteStorageKey(userId);
  const raw = await AsyncStorage.getItem(key);
  const parsed = parseTodayRoute(raw);
  if (parsed) return parsed;
  if (raw) await AsyncStorage.removeItem(key);
  return emptyTodayRoute();
}

export async function writeStoredTodayRoute(userId: string, route: TodayRoute): Promise<void> {
  await AsyncStorage.setItem(todayRouteStorageKey(userId), JSON.stringify(route));
}

export async function clearStoredTodayRoute(userId: string): Promise<void> {
  await AsyncStorage.removeItem(todayRouteStorageKey(userId));
}
