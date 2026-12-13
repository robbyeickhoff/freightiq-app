import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  AESEncryptionKey, AESKeySize, aesDecryptAsync, aesEncryptAsync,
} from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { sealedDataV1 } from "./sealed-data-v1";

// Supabase can save more than a Keychain entry can hold. Keep only a random
// key there. Driving Alerts must be able to refresh after the first unlock.
const options: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
  requireAuthentication: false,
};
const prefix = "fiq.auth.v1:";
const keyName = (name: string) => `freightiq.auth.v1.${name}`;
const context = (name: string) => new TextEncoder().encode(prefix + name);

// A refresh or sign-out must not be overtaken by an earlier migration.
let pending = Promise.resolve();
function serialize<T>(operation: () => Promise<T>): Promise<T> {
  const result = pending.then(operation).catch(() => {
    // Supabase may log storage errors. Never forward native errors or input.
    throw new Error("Could not access secure sign-in storage. Please reopen FreightIQ and try again.");
  });
  pending = result.then(() => undefined, () => undefined);
  return result;
}

async function decrypt(name: string, value: string, encoded: string) {
  const key = await AESEncryptionKey.import(encoded, "base64");
  const sealed = sealedDataV1(value.slice(prefix.length));
  const bytes = await aesDecryptAsync(sealed, key, { additionalData: context(name) });
  try {
    return new TextDecoder().decode(bytes);
  } finally {
    bytes.fill(0);
  }
}

async function save(name: string, value: string, migrating = false) {
  const id = keyName(name);
  let encoded = await SecureStore.getItemAsync(id, options);
  if (encoded === null) {
    const generated = await AESEncryptionKey.generate(AESKeySize.AES256);
    const secret = await generated.encoded("base64");
    await SecureStore.setItemAsync(id, secret, options);
    encoded = await SecureStore.getItemAsync(id, options);
    if (encoded !== secret) throw new Error("Key verification failed");
  }
  const key = await AESEncryptionKey.import(encoded, "base64");
  const bytes = new TextEncoder().encode(value);
  try {
    const sealed = await aesEncryptAsync(bytes, key, { additionalData: context(name) });
    const encrypted = prefix + await sealed.combined("base64");
    // Use one replacement at the original key. No second plaintext copy to
    // rediscover on restart, and no remove-before-write window during upgrade.
    if (migrating && await decrypt(name, encrypted, encoded) !== value)
      throw new Error("Session verification failed");
    await AsyncStorage.setItem(name, encrypted);
  } finally {
    bytes.fill(0);
  }
}

export const authStorage = {
  getItem(name: string) {
    return serialize(async () => {
      const stored = await AsyncStorage.getItem(name);
      if (stored === null) return null;
      if (!stored.startsWith(prefix)) {
        // Only Supabase's legacy JSON values qualify for migration.
        if (!stored.startsWith("{") && !stored.startsWith('"')) return null;
        await save(name, stored, true);
        return stored;
      }
      // Failed reads throw without removing anything. Missing keys (e.g. a
      // backup restored on another phone) require a new sign-in.
      const encoded = await SecureStore.getItemAsync(keyName(name), options);
      if (encoded === null) return null;
      try {
        return await decrypt(name, stored, encoded);
      } catch {
        return null;
      }
    });
  },
  setItem(name: string, value: string) {
    return serialize(() => save(name, value));
  },
  removeItem(name: string) {
    return serialize(async () => {
      await AsyncStorage.removeItem(name);
      await SecureStore.deleteItemAsync(keyName(name), options);
    });
  },
};
