import AsyncStorage from "@react-native-async-storage/async-storage";
import * as FileSystem from "expo-file-system/legacy";
import { type ManifestPageResult, type ManifestStop, MANIFEST_MAX_PHOTOS } from "./manifest-intake";

export type ManifestPhoto = {
  id: string;
  uri: string;
  result?: ManifestPageResult;
  error?: string;
  reviewedPartial?: boolean;
};
export type ManifestDraft = {
  version: 1;
  userId: string;
  id: string;
  photos: ManifestPhoto[];
  stops: ManifestStop[];
};
const key = (userId: string) => `freightiq-manifest-v1:${userId}`;
const folder = (userId: string) =>
  `${FileSystem.documentDirectory}manifest-intake/${encodeURIComponent(userId)}/`;
let writes = Promise.resolve();
// Serialize draft writes and cleanup so a late save cannot recreate a signed-out draft.
export function saveManifestDraft(draft: ManifestDraft) {
  const work = writes
    .catch(() => {})
    .then(() => AsyncStorage.setItem(key(draft.userId), JSON.stringify(draft)));
  writes = work;
  return work;
}
export async function loadManifestDraft(userId: string): Promise<ManifestDraft | null> {
  await writes.catch(() => {});
  const raw = await AsyncStorage.getItem(key(userId));
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as ManifestDraft;
    if (
      v.version !== 1 ||
      v.userId !== userId ||
      !Array.isArray(v.photos) ||
      v.photos.length > MANIFEST_MAX_PHOTOS ||
      !Array.isArray(v.stops)
    )
      return null;
    const root = folder(userId);
    const photos: ManifestPhoto[] = [];
    for (const photo of v.photos) {
      if (typeof photo.id !== "string" || !photo.id || /[\\/]/.test(photo.id) ||
        photo.id === "." || photo.id === ".." || typeof photo.uri !== "string") return null;
      const filename = `${encodeURIComponent(photo.id)}.jpg`;
      const currentUri = root + filename;
      if (photo.uri === currentUri) { photos.push(photo); continue; }
      // iOS may move the data container when updating the app. Resolve only the
      // same account's known photo ID inside the current private Documents folder.
      const oldSuffix = `/Documents/manifest-intake/${encodeURIComponent(userId)}/${filename}`;
      if (!photo.uri.startsWith("file://") || !photo.uri.endsWith(oldSuffix)) return null;
      const info = await FileSystem.getInfoAsync(currentUri);
      if (!info.exists) return null;
      photos.push({ ...photo, uri: currentUri });
    }
    // Do not write during load: a queued sign-out cleanup must not be resurrected.
    return { ...v, photos };
  } catch {
    return null;
  }
}
export async function keepManifestPhoto(
  userId: string,
  id: string,
  source: string,
): Promise<string> {
  const root = folder(userId);
  await FileSystem.makeDirectoryAsync(root, { intermediates: true });
  const target = `${root}${encodeURIComponent(id)}.jpg`;
  await FileSystem.copyAsync({ from: source, to: target });
  return target;
}
export function clearManifestDraft(userId: string) {
  const work = writes
    .catch(() => {})
    .then(async () => {
      await AsyncStorage.removeItem(key(userId));
      await FileSystem.deleteAsync(folder(userId), { idempotent: true });
    });
  writes = work;
  return work;
}
export async function removeManifestPhoto(userId: string, uri: string) {
  if (uri.startsWith(folder(userId))) await FileSystem.deleteAsync(uri, { idempotent: true });
}
export async function manifestPhotoData(uri: string) {
  return (
    "data:image/jpeg;base64," +
    (await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 }))
  );
}
