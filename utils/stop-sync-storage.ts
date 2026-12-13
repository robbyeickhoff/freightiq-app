import type AsyncStorage from "@react-native-async-storage/async-storage";
import { AESEncryptionKey, AESKeySize, aesDecryptAsync, aesEncryptAsync } from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

import { sealedDataV1 } from "./sealed-data-v1";
import type { StopChange } from "./stop-sync-queue";

export type QueueStorage = Pick<typeof AsyncStorage, "getItem" | "setItem" | "removeItem">;
const prefix = "fiq.sync.v1:";
const options = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
  requireAuthentication: false,
};
const storageError = () => new Error("Could not access saved stop changes. Please try again.");

function parseChanges(raw: string, userId: string): StopChange[] {
  const items = JSON.parse(raw);
  if (!Array.isArray(items) || items.some(item =>
    !item || item.userId !== userId || !item.id || !item.stopId || !item.payload || !item.expected ||
    !["create", "details", "report", "zone", "move"].includes(item.kind) ||
    (item.state !== "waiting" && item.state !== "review")
  )) throw storageError();
  return items;
}

async function queueKey(name: string, create: boolean) {
  let encoded = await SecureStore.getItemAsync(name, options);
  if (encoded === null && create) {
    const key = await AESEncryptionKey.generate(AESKeySize.AES256);
    const secret = await key.encoded("base64");
    await SecureStore.setItemAsync(name, secret, options);
    encoded = await SecureStore.getItemAsync(name, options);
    if (encoded !== secret) throw storageError();
  }
  if (!encoded) throw storageError();
  return AESEncryptionKey.import(encoded, "base64");
}

// Called inside the queue lock. Never keep this handle across a network request.
// Use the same verified key for the entire read/modify/write transaction.
export async function openStopQueue(userId: string, storage: QueueStorage) {
  const slot = "freightiq:stop-changes:v1:" + userId;
  const name = "freightiq.sync.v1." + userId;
  const mobile = Platform.OS !== "web";
  const context = () => ({ additionalData: new TextEncoder().encode(prefix + slot) });
  let key: AESEncryptionKey | undefined;

  async function decrypt(raw: string, secret: AESEncryptionKey) {
    const bytes = await aesDecryptAsync(sealedDataV1(raw.slice(prefix.length)), secret, context());
    try {
      return new TextDecoder().decode(bytes);
    } finally {
      bytes.fill(0);
    }
  }

  async function save(items: StopChange[], migrating = false) {
    try {
      if (!mobile) return await storage.setItem(slot, JSON.stringify(items));
      if (!items.length) {
        await storage.removeItem(slot);
        if (await storage.getItem(slot) !== null) throw storageError();
        await SecureStore.deleteItemAsync(name, options).catch(() => undefined);
        return;
      }
      key ??= await queueKey(name, true);
      const json = JSON.stringify(items);
      const bytes = new TextEncoder().encode(json);
      try {
        const sealed = await aesEncryptAsync(bytes, key, context());
        const encrypted = prefix + await sealed.combined("base64");
        if (migrating && await decrypt(encrypted, key) !== json) throw storageError();
        await storage.setItem(slot, encrypted);
        if (await storage.getItem(slot) !== encrypted) throw storageError();
      } finally {
        bytes.fill(0);
      }
    } catch {
      // Native errors can include serialized customer data.
      throw storageError();
    }
  }

  try {
    const raw = await storage.getItem(slot);
    if (raw === null) return { items: [] as StopChange[], save };
    if (mobile && raw.startsWith(prefix)) {
      key = await queueKey(name, false);
      return { items: parseChanges(await decrypt(raw, key), userId), save };
    }
    // Validate old queues before upgrading. Never regenerate their change IDs,
    // expected values or dependencies, even after a lost server response.
    const items = parseChanges(raw, userId);
    if (mobile) await save(items, true);
    return { items, save };
  } catch {
    throw storageError();
  }
}
