import AsyncStorage from "@react-native-async-storage/async-storage";
import { AESEncryptionKey, AESKeySize, aesDecryptAsync, aesEncryptAsync } from "expo-crypto";
import * as SecureStore from "expo-secure-store";

import { sealedDataV1 } from "./sealed-data-v1";
import { emptyTodayRoute, parseTodayRoute, todayRouteStorageKey, type TodayRoute } from "./todays-route";

const prefix = "fiq.route.v1:";
const keyName = (userId: string) => "freightiq.route.v1." + userId;
const options = {
  // An active route can change while the screen is locked during guidance.
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
  requireAuthentication: false,
};
const context = (slot: string) => ({ additionalData: new TextEncoder().encode(prefix + slot) });

// Settings logout and startup migration can run outside the provider's edit queue.
let pending = Promise.resolve();
function serialize<T>(action: () => Promise<T>): Promise<T> {
  const work = pending.then(action).catch(() => {
    throw Error("Could not access your saved route. Unlock your phone and try again.");
  });
  pending = work.then(() => undefined, () => undefined);
  return work;
}

async function routeKey(userId: string, create: boolean) {
  const name = keyName(userId);
  let encoded = await SecureStore.getItemAsync(name, options);
  if (encoded === null && create) {
    const key = await AESEncryptionKey.generate(AESKeySize.AES256);
    const value = await key.encoded("base64");
    await SecureStore.setItemAsync(name, value, options);
    encoded = await SecureStore.getItemAsync(name, options);
    if (encoded !== value) throw Error("Route key verification failed");
  }
  if (!encoded) throw Error("Route key unavailable");
  return AESEncryptionKey.import(encoded, "base64");
}

async function decrypt(slot: string, raw: string, key: AESEncryptionKey) {
  const bytes = await aesDecryptAsync(sealedDataV1(raw.slice(prefix.length)), key, context(slot));
  try {
    return new TextDecoder().decode(bytes);
  } finally {
    bytes.fill(0);
  }
}

async function encrypt(slot: string, json: string, key: AESEncryptionKey) {
  const bytes = new TextEncoder().encode(json);
  try {
    const sealed = await aesEncryptAsync(bytes, key, context(slot));
    return prefix + await sealed.combined("base64");
  } finally {
    bytes.fill(0);
  }
}

export function readStoredTodayRoute(userId: string): Promise<TodayRoute> {
  return serialize(async () => {
    const slot = todayRouteStorageKey(userId);
    const raw = await AsyncStorage.getItem(slot);
    if (raw === null) return emptyTodayRoute();

    const protectedRoute = raw.startsWith(prefix);
    const json = protectedRoute ? await decrypt(slot, raw, await routeKey(userId, false)) : raw;
    const route = parseTodayRoute(json);
    // Only absent data means an empty route. Fail closed so the provider offers Retry.
    if (!route) throw Error("Invalid saved route");
    if (!protectedRoute) {
      const key = await routeKey(userId, true);
      const encrypted = await encrypt(slot, raw, key);
      // Keep the original until the entire legacy record round-trips successfully.
      if (await decrypt(slot, encrypted, key) !== raw) throw Error("Route migration failed");
      await AsyncStorage.setItem(slot, encrypted);
      if (await AsyncStorage.getItem(slot) !== encrypted) throw Error("Route verification failed");
    }
    return route;
  });
}

export function writeStoredTodayRoute(userId: string, route: TodayRoute): Promise<void> {
  return serialize(async () => {
    const slot = todayRouteStorageKey(userId);
    const existing = await AsyncStorage.getItem(slot);
    const key = await routeKey(userId, existing === null);
    const encrypted = await encrypt(slot, JSON.stringify(route), key);
    await AsyncStorage.setItem(slot, encrypted);
  });
}

export function clearStoredTodayRoute(userId: string): Promise<void> {
  return serialize(async () => {
    await AsyncStorage.removeItem(todayRouteStorageKey(userId));
    // Once the record is removed, a key cleanup failure must not leave stale stops on screen.
    await SecureStore.deleteItemAsync(keyName(userId), options).catch(() => undefined);
  });
}
