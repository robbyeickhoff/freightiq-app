import AsyncStorage from "@react-native-async-storage/async-storage";
import { AESEncryptionKey, AESKeySize, aesDecryptAsync, aesEncryptAsync } from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

import { sealedDataV1 } from "./sealed-data-v1";

export type IntelStorage = Pick<typeof AsyncStorage,
  "getItem" | "setItem" | "multiGet" | "multiSet" | "removeItem" | "multiRemove">;
type Pair = readonly [string, string];

const prefix = "fiq.intel.v1:";
const migration = "freightiq:intel-migration:v1";
const mobile = Platform.OS !== "web";
const options = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
  requireAuthentication: false,
};
const failure = () => new Error("Could not access saved stop Intel. Unlock your phone and try again.");

// Serializing just local operations keeps migration, key creation and index replacement
// from racing. Never hold this lock while waiting for the network.
let pending = Promise.resolve();
function locked<T>(work: () => Promise<T>): Promise<T> {
  const result = pending.then(work);
  pending = result.then(() => undefined, () => undefined);
  return result;
}

function scope(slot: string) {
  // Historical map entries have no reliable owner. Seal in place and retire them.
  // They must never become the first signed-in driver's Intel or offline downloads.
  if (/^mfi:stop:.+:v1$/.test(slot)) return "legacy";
  const owner = /^(?:mfi:offline-stops?:|freightiq:(?:stop-edit-base|stop-intel):v1:)([\w.-]+):/.exec(slot)?.[1];
  return owner ? "user." + owner : null;
}

async function keyFor(owner: string, create: boolean) {
  const name = "freightiq.intel.v1." + owner;
  let value = await SecureStore.getItemAsync(name, options);
  if (value === null && create) {
    // Don't generate a replacement key if this installation lost access to an existing one.
    const marker = "freightiq:intel-key:v1:" + owner;
    if (await AsyncStorage.getItem(marker) !== null) throw failure();
    const key = await AESEncryptionKey.generate(AESKeySize.AES256);
    const encoded = await key.encoded("base64");
    await SecureStore.setItemAsync(name, encoded, options);
    value = await SecureStore.getItemAsync(name, options);
    if (value !== encoded) throw failure();
    await AsyncStorage.setItem(marker, "1");
  }
  if (!value) throw failure();
  return AESEncryptionKey.import(value, "base64");
}

const context = (slot: string) => ({ additionalData: new TextEncoder().encode(prefix + slot) });
async function decrypt(slot: string, raw: string, key: AESEncryptionKey) {
  const bytes = await aesDecryptAsync(sealedDataV1(raw.slice(prefix.length)), key, context(slot));
  try {
    return new TextDecoder().decode(bytes);
  } finally {
    bytes.fill(0);
  }
}

// Avoid exposing native exceptions (which may contain full records) while
// preserving the caller's ordinary download limits and validation messages.
async function safe<T>(action: () => Promise<T>) {
  try { return await action(); } catch { throw failure(); }
}

function protectedStorage(owner: string, migrateOnly = false): IntelStorage {
  let secret: Promise<AESEncryptionKey> | undefined;
  const key = (create: boolean) => secret ??= keyFor(owner, create);
  const check = (slot: string) => {
    if (scope(slot) !== owner) throw failure();
  };

  async function write(entries: readonly Pair[], upgrade = false) {
    if (!entries.length) return;
    const cipher = await key(true);
    const encrypted: Pair[] = [];
    for (const [slot, value] of entries) {
      check(slot);
      const bytes = new TextEncoder().encode(value);
      try {
        const sealed = await aesEncryptAsync(bytes, cipher, context(slot));
        const raw = prefix + await sealed.combined("base64");
        if (upgrade && await decrypt(slot, raw, cipher) !== value) throw failure();
        encrypted.push([slot, raw]);
      } finally {
        bytes.fill(0);
      }
    }
    await AsyncStorage.multiSet(encrypted);
    const stored = new Map(await AsyncStorage.multiGet(encrypted.map(([slot]) => slot)));
    if (encrypted.some(([slot, raw]) => stored.get(slot) !== raw)) throw failure();
  }

  async function read(slots: readonly string[], tolerateCorrupt = false) {
    slots.forEach(check);
    const pairs = await AsyncStorage.multiGet(slots);
    const legacy: Pair[] = [];
    let upgraded: boolean | undefined;
    const result: [string, string | null][] = [];
    for (const [slot, raw] of pairs) {
      if (raw === null) {
        result.push([slot, null]);
      } else if (raw.startsWith(prefix)) {
        if (migrateOnly) continue;
        const cipher = await key(false);
        try {
          result.push([slot, await decrypt(slot, raw, cipher)]);
        } catch {
          if (!tolerateCorrupt) throw failure();
          result.push([slot, null]);
        }
      } else {
        // Never reinterpret a damaged value or a newer envelope as legacy JSON.
        upgraded ??= await AsyncStorage.getItem(migration) === "done";
        try {
          if (upgraded) throw failure();
          JSON.parse(raw);
        } catch {
          if (!tolerateCorrupt || migrateOnly) throw failure();
          result.push([slot, null]);
          continue;
        }
        legacy.push([slot, raw]);
        result.push([slot, raw]);
      }
    }
    await write(legacy, true);
    return result;
  }
  return {
    getItem: slot => safe(async () => (await read([slot]))[0][1]),
    multiGet: slots => safe(() => read(slots, true)),
    setItem: (slot, value) => safe(() => write([[slot, value]])),
    multiSet: entries => safe(() => write(entries)),
    removeItem: slot => safe(() => { check(slot); return AsyncStorage.removeItem(slot); }),
    multiRemove: slots => safe(() => { slots.forEach(check); return AsyncStorage.multiRemove(slots); }),
  };
}

export function withIntelStorage<T>(userId: string, work: (storage: IntelStorage) => Promise<T>) {
  if (!mobile) return work(AsyncStorage);
  return locked(() => {
    if (!userId) throw failure();
    return work(protectedStorage("user." + userId));
  });
}

// Logout and Clear Offline Stops must work even if the index or device key
// is unavailable. Include interrupted downloads, never the sync queue or edit bases.
export function clearDownloadedIntel(userId: string) {
  return locked(async () => {
    if (!userId || !/^[\w.-]+$/.test(userId)) throw failure();
    const slots = (await AsyncStorage.getAllKeys()).filter(slot =>
      slot === "mfi:offline-stops:" + userId + ":v1" ||
      slot.startsWith("mfi:offline-stop:" + userId + ":"),
    );
    if (slots.length) await AsyncStorage.multiRemove(slots);
  }).catch(() => { throw failure(); });
}

// One pass also protects rarely opened stops and old accounts. Re-read each small
// batch under the lock so an edit or removal made during the pass always wins.
export async function migrateStopIntel() {
  if (!mobile || await AsyncStorage.getItem(migration) === "done") return;
  const groups = new Map<string, string[]>();
  for (const slot of await AsyncStorage.getAllKeys()) {
    const owner = scope(slot);
    if (!owner) continue;
    if (!groups.has(owner)) groups.set(owner, []);
    groups.get(owner)!.push(slot);
  }
  let failed = false;
  for (const [owner, slots] of groups) {
    for (let i = 0; i < slots.length; i += 12) {
      const batch = slots.slice(i, i + 12);
      const migrate = (keys: string[]) => locked(() => protectedStorage(owner, true).multiGet(keys));
      try {
        await migrate(batch);
      } catch {
        // Isolate a corrupt entry so it cannot leave unrelated records unprotected.
        for (const slot of batch) {
          try { await migrate([slot]); } catch { failed = true; }
        }
      }
    }
  }
  if (failed) throw failure();
  await AsyncStorage.setItem(migration, "done");
}

// Working copies are optional. A cache failure cannot undo a confirmed queue
// save, prevent a live read or turn an ordinary preview into an offline save.
export function workingIntel(userId: string | null) {
  const slot = (id: string) => mobile ? "freightiq:stop-intel:v1:" + userId + ":" + id : "mfi:stop:" + id + ":v1";
  return {
    async getItem(id: string) {
      if (!userId && mobile) return null;
      return withIntelStorage(userId ?? "", store => store.getItem(slot(id))).catch(() => null);
    },
    async multiGet(ids: string[]): Promise<[string, string | null][]> {
      if (!userId && mobile) return [];
      const pairs = await withIntelStorage(userId ?? "", store => store.multiGet(ids.map(slot)));
      const values = new Map(pairs);
      return ids.map(id => [id, values.get(slot(id)) ?? null]);
    },
    async setItem(id: string, value: string) {
      if (!userId && mobile) return;
      await withIntelStorage(userId ?? "", store => store.setItem(slot(id), value)).catch(() => undefined);
    },
    async removeItem(id: string) {
      if (!userId && mobile) return;
      await withIntelStorage(userId ?? "", store => store.removeItem(slot(id)));
    },
  };
}
