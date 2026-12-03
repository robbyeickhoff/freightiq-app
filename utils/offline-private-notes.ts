import AsyncStorage from "@react-native-async-storage/async-storage";
import { AESEncryptionKey, AESSealedData, aesDecryptAsync, aesEncryptAsync } from "expo-crypto";
import * as SecureStore from "expo-secure-store";

const copyKey = "freightiq.offline-private-notes.v1";
const keyOptions: SecureStore.SecureStoreOptions = {
  requireAuthentication: true,
  keychainAccessible: SecureStore.WHEN_PASSCODE_SET_THIS_DEVICE_ONLY,
  authenticationPrompt: "Unlock offline personal notes",
};
type EncryptedCopy = { owner: string; notes: [string, string][] };
let writes: Promise<unknown> = Promise.resolve();
let revision = 0;

function serialize(action: () => Promise<void>) {
  const result = writes.then(action, action);
  writes = result.catch(() => {});
  return result;
}

async function readCopy(): Promise<EncryptedCopy | null> {
  const raw = await AsyncStorage.getItem(copyKey);
  return raw ? JSON.parse(raw) : null;
}

async function removeCopy() {
  try {
    if (await SecureStore.isAvailableAsync()) await SecureStore.deleteItemAsync(copyKey, keyOptions);
  } finally {
    await AsyncStorage.removeItem(copyKey);
  }
}

export function clearOfflinePrivateNotes() {
  revision++;
  return serialize(removeCopy);
}

export function replaceOfflinePrivateNotes(
  owner: string,
  loadNotes: () => Promise<readonly { stop_id: string; note: string }[]>,
  check: () => Promise<void>,
) {
  const started = ++revision;
  const verify = async () => {
    await check();
    if (started !== revision) throw new Error("Offline note download cancelled.");
  };
  return serialize(async () => {
    await verify();
    await removeCopy();
    const notes = await loadNotes();
    await verify();
    if (!notes.length) return;
    if (!SecureStore.canUseBiometricAuthentication()) throw new Error("Biometric unlock unavailable.");
    const key = await AESEncryptionKey.generate();
    const encrypted: EncryptedCopy = { owner, notes: [] };
    for (const { stop_id, note } of notes) {
      await verify();
      const bytes = new TextEncoder().encode(note);
      try {
        const sealed = await aesEncryptAsync(bytes, key, {
          additionalData: new TextEncoder().encode(JSON.stringify([owner, stop_id])),
        });
        encrypted.notes.push([stop_id, await sealed.combined("base64")]);
      } finally {
        bytes.fill(0);
      }
    }
    await verify();
    try {
      await SecureStore.setItemAsync(copyKey, await key.encoded("base64"), keyOptions);
      await verify();
      await AsyncStorage.setItem(copyKey, JSON.stringify(encrypted));
    } catch (error) {
      await removeCopy();
      throw error;
    }
  });
}

export async function hasOfflinePrivateNote(owner: string, stopId: string) {
  await writes;
  const copy = await readCopy();
  return copy?.owner === owner && copy.notes.some(([id]) => id === stopId);
}

export async function unlockOfflinePrivateNote(owner: string, stopId: string) {
  const started = revision;
  await writes;
  const copy = await readCopy();
  const encrypted = copy?.owner === owner && copy.notes.find(([id]) => id === stopId)?.[1];
  if (!encrypted || started !== revision) return null;
  const encodedKey = await SecureStore.getItemAsync(copyKey, keyOptions);
  if (!encodedKey || started !== revision) return null;
  const key = await AESEncryptionKey.import(encodedKey, "base64");
  const bytes = await aesDecryptAsync(AESSealedData.fromCombined(encrypted), key, {
    additionalData: new TextEncoder().encode(JSON.stringify([owner, stopId])),
  });
  try {
    return started === revision ? new TextDecoder().decode(bytes) : null;
  } finally {
    bytes.fill(0);
  }
}

export function invalidateOfflinePrivateNote(owner: string, stopId: string) {
  revision++;
  return serialize(async () => {
    const copy = await readCopy();
    if (copy?.owner !== owner) return;
    const notes = copy.notes.filter(([id]) => id !== stopId);
    if (notes.length) await AsyncStorage.setItem(copyKey, JSON.stringify({ owner, notes }));
    else await removeCopy();
  });
}

export function clearOfflinePrivateNotesForOtherAccount(owner: string | null) {
  return serialize(async () => {
    const copy = await readCopy();
    if (copy && copy.owner === owner) return;
    revision++;
    await removeCopy();
  });
}
