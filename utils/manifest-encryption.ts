import {
  AESEncryptionKey, AESKeySize, aesDecryptAsync, aesEncryptAsync,
} from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { sealedDataV1 } from "./sealed-data-v1";

const options = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  requireAuthentication: false,
};
const name = (userId: string) => "freightiq.manifest.v1." + userId;

// Call under the manifest storage queue. A missing key on an encrypted draft
// must never be silently replaced with a new one.
export async function manifestKey(userId: string, create: boolean) {
  const slot = name(userId);
  let value = await SecureStore.getItemAsync(slot, options);
  if (value === null && create) {
    const generated = await AESEncryptionKey.generate(AESKeySize.AES256);
    const encoded = await generated.encoded("base64");
    await SecureStore.setItemAsync(slot, encoded, options);
    value = await SecureStore.getItemAsync(slot, options);
    if (value !== encoded) throw Error("Manifest key verification failed");
  }
  if (!value) throw Error("Manifest key unavailable");
  return AESEncryptionKey.import(value, "base64");
}

export function forgetManifestKey(userId: string) {
  return SecureStore.deleteItemAsync(name(userId), options);
}

// Authenticate the account, file type and page identity, not the iOS container path.
function context(userId: string, pageId?: string) {
  return { additionalData: new TextEncoder().encode(JSON.stringify(["manifest-v1", userId, pageId ?? null])) };
}

export async function sealDraft(userId: string, key: AESEncryptionKey, json: string) {
  const bytes = new TextEncoder().encode(json);
  try {
    const sealed = await aesEncryptAsync(bytes, key, context(userId));
    return await sealed.combined("base64");
  } finally {
    bytes.fill(0);
  }
}

export async function openDraft(userId: string, key: AESEncryptionKey, value: string) {
  const bytes = await aesDecryptAsync(sealedDataV1(value), key, context(userId));
  try {
    return new TextDecoder().decode(bytes);
  } finally {
    bytes.fill(0);
  }
}

// The native crypto and file APIs both accept Base64, avoiding a JS byte array
// for each full-size photograph. The file itself contains binary ciphertext.
export async function sealPage(userId: string, key: AESEncryptionKey, id: string, jpeg: string) {
  const sealed = await aesEncryptAsync(jpeg, key, context(userId, id));
  return sealed.combined("base64");
}

export function openPage(userId: string, key: AESEncryptionKey, id: string, value: string) {
  return aesDecryptAsync(sealedDataV1(value), key, { ...context(userId, id), output: "base64" });
}
