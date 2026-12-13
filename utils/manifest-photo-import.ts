import { Image } from "react-native";
import * as Crypto from "expo-crypto";
import * as FileSystem from "expo-file-system/legacy";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import { MANIFEST_MAX_PHOTOS } from "./manifest-intake";
import { keepManifestPhoto, type ManifestDraft } from "./manifest-storage";

type PickedPage = { uri: string; width?: number; height?: number };

// A newly committed page can mount its thumbnail while the next page is
// resizing. Share one lane for large image work, separate from the storage
// lock used inside both operations.
let images = Promise.resolve();
export function queueManifestImages(work: () => Promise<void>): Promise<void> {
  const next = images.then(work);
  images = next.catch(() => undefined);
  return next;
}

// Expo's pickers and resizer generate UUID files in these shared cache folders.
// Only accept a direct child returned by this operation. Never scan the folder.
const cacheFilename = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}(?:\.[a-z0-9]*)?$/i;

export function importManifestPhotos(...args: Parameters<typeof importBatch>) {
  return queueManifestImages(() => importBatch(...args));
}

async function importBatch(
  source: "camera" | "library" | "files",
  assets: readonly PickedPage[],
  draft: ManifestDraft,
  isCurrent: () => boolean,
  commit: (next: ManifestDraft) => Promise<boolean>,
) {
  const pending = new Set<string>();
  function track(uri: string, folder: "DocumentPicker" | "ImagePicker" | "ImageManipulator") {
    const cache = FileSystem.cacheDirectory;
    if (!cache?.startsWith("file:///")) return;
    const prefix = cache + folder + "/";
    if (uri.startsWith(prefix) && cacheFilename.test(uri.slice(prefix.length))) pending.add(uri);
  }
  async function release(uri: string) {
    if (!pending.delete(uri)) return;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const info = await FileSystem.getInfoAsync(uri);
        if (info.exists && !info.isDirectory) await FileSystem.deleteAsync(uri, { idempotent: true });
        return;
      } catch {
        // Retry once. Do not mask the original import error or interrupt other cleanup.
      }
    }
  }

  for (const asset of assets) track(asset.uri, source === "files" ? "DocumentPicker" : "ImagePicker");
  try {
    if (!isCurrent()) return;
    const remaining = MANIFEST_MAX_PHOTOS - draft.photos.length;
    if (assets.length > remaining)
      throw new Error(`This manifest has room for ${remaining} more ${remaining === 1 ? "photo" : "photos"}.`);
    let next = draft;
    for (const [index, asset] of assets.entries()) {
      if (!isCurrent()) return;
      const { width, height } = asset.width && asset.height && asset.width > 0 && asset.height > 0
        ? { width: asset.width, height: asset.height }
        : await Image.getSize(asset.uri).catch(() => {
            throw new Error("Could not open this image. Choose a different image file.");
          });
      if (!isCurrent()) return;
      const prepared = await manipulateAsync(
        asset.uri,
        [{ resize: width > height ? { width: Math.min(width, 2600) } : { height: Math.min(height, 2600) } }],
        { compress: 0.88, format: SaveFormat.JPEG },
      );
      track(prepared.uri, "ImageManipulator");
      if (!isCurrent()) return;
      const id = Crypto.randomUUID();
      const saved = await keepManifestPhoto(draft.userId, id, prepared.uri, async (uri) => {
        if (!isCurrent()) return false;
        next = { ...next, photos: [...next.photos, { id, uri }] };
        return commit(next);
      });
      if (!saved) return;
      await release(prepared.uri);
      if (!assets.slice(index + 1).some(page => page.uri === asset.uri)) await release(asset.uri);
    }
  } finally {
    // Includes picker results that arrived after cancellation and any pages never processed.
    for (const uri of pending) await release(uri);
  }
}
