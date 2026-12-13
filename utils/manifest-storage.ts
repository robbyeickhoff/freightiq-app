import AsyncStorage from "@react-native-async-storage/async-storage";
import * as FileSystem from "expo-file-system/legacy";
import { manifestKey, forgetManifestKey, sealDraft, openDraft, sealPage, openPage } from "./manifest-encryption";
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

const prefix = "fiq.manifest.v1:";
const binary = { encoding: FileSystem.EncodingType.Base64 };
const idPattern = /^[a-zA-Z0-9_-]+$/;
function folder(userId: string) {
  if (!FileSystem.documentDirectory || !idPattern.test(userId)) throw Error("Invalid manifest account");
  return FileSystem.documentDirectory + "manifest-intake/" + userId + "/";
}
function path(userId: string, id: string, legacy = false) {
  if (typeof id !== "string" || !idPattern.test(id)) throw Error("Invalid page ID");
  return folder(userId) + id + (legacy ? ".jpg" : ".enc");
}

// Use one queue for migration, key creation, reads, writes and sign-out. Never
// propagate native errors that might include a path or document contents.
let pending = Promise.resolve();
function serial<T>(action: () => Promise<T>): Promise<T> {
  const work = pending.then(action).catch(() => {
    throw Error("Could not access protected manifest storage. Unlock your phone and try again.");
  });
  pending = work.then(() => undefined, () => undefined);
  return work;
}

type Key = Awaited<ReturnType<typeof manifestKey>>;
async function writePage(userId: string, id: string, source: string, secret: Key) {
  const jpeg = await FileSystem.readAsStringAsync(source, binary);
  if (!jpeg) throw Error("Empty manifest photo");
  const uri = path(userId, id);
  const encrypted = await sealPage(userId, secret, id, jpeg);
  await FileSystem.writeAsStringAsync(uri, encrypted, binary);
  // Verify the actual bytes on disk before the original can be discarded.
  const stored = await FileSystem.readAsStringAsync(uri, binary);
  if (await openPage(userId, secret, id, stored) !== jpeg) throw Error("Page verification failed");
  return uri;
}

function parseDraft(userId: string, json: string, legacy: boolean): ManifestDraft {
  const draft = JSON.parse(json) as ManifestDraft;
  if (draft.version !== 1 || draft.userId !== userId || !draft.id ||
      !Array.isArray(draft.photos) || draft.photos.length > MANIFEST_MAX_PHOTOS ||
      !Array.isArray(draft.stops)) throw Error("Invalid draft");
  const seen = new Set<string>();
  for (const photo of draft.photos) {
    const uri = path(userId, photo.id, legacy);
    if (seen.has(photo.id)) throw Error("Duplicate page");
    seen.add(photo.id);
    // A new iOS container may have a different root. Never read the supplied
    // path, even for migration. Reconstruct it from the account and page ID.
    const suffix = "/Documents/manifest-intake/" + userId + "/" + photo.id + (legacy ? ".jpg" : ".enc");
    if (photo.uri !== uri && !(photo.uri.startsWith("file://") && photo.uri.endsWith(suffix)))
      throw Error("Invalid page path");
    photo.uri = uri;
  }
  return draft;
}

async function persist(draft: ManifestDraft, secret: Key, migrating = false) {
  const json = JSON.stringify(draft);
  const encrypted = await sealDraft(draft.userId, secret, json);
  if (migrating && await openDraft(draft.userId, secret, encrypted) !== json)
    throw Error("Draft verification failed");
  await AsyncStorage.setItem(key(draft.userId), prefix + encrypted);
}

export function saveManifestDraft(draft: ManifestDraft) {
  return serial(async () => {
    const { userId } = draft;
    for (const photo of draft.photos) {
      if (photo.uri !== path(userId, photo.id)) throw Error("Expected protected page");
    }
    const previous = await AsyncStorage.getItem(key(userId));
    if (previous !== null && !previous.startsWith(prefix)) throw Error("Migration required");
    await persist(draft, await manifestKey(userId, previous === null));
  });
}

export function loadManifestDraft(userId: string): Promise<ManifestDraft | null> {
  return serial(async () => {
    const raw = await AsyncStorage.getItem(key(userId));
    if (raw === null) return null;
    const legacy = !raw.startsWith(prefix);
    const secret = await manifestKey(userId, legacy);
    const json = legacy ? raw : await openDraft(userId, secret, raw.slice(prefix.length));
    const draft = parseDraft(userId, json, legacy);
    if (legacy) {
      // Until the single metadata replacement succeeds, every old JPEG stays
      // usable. A restart can safely repeat any interrupted page writes.
      for (const photo of draft.photos)
        photo.uri = await writePage(userId, photo.id, photo.uri, secret);
      await persist(draft, secret, true);
      const check = await AsyncStorage.getItem(key(userId));
      if (!check?.startsWith(prefix) ||
          await openDraft(userId, secret, check.slice(prefix.length)) !== JSON.stringify(draft))
        throw Error("Draft migration failed");
    }
    // Also finish deletion after a restart between committing and cleaning up.
    if (draft.photos.length) {
      const files = new Set(await FileSystem.readDirectoryAsync(folder(userId)));
      for (const photo of draft.photos) {
        if (!files.has(photo.id + ".jpg")) continue;
        const old = path(userId, photo.id, true);
        if (!legacy) {
          const sealed = await FileSystem.readAsStringAsync(photo.uri, binary);
          if (await openPage(userId, secret, photo.id, sealed) !== await FileSystem.readAsStringAsync(old, binary))
            throw Error("Unverified old page");
        }
        await FileSystem.deleteAsync(old, { idempotent: true });
      }
    }
    return draft;
  });
}

export async function keepManifestPhoto(
  userId: string,
  id: string,
  source: string,
  commit: (uri: string) => Promise<boolean>,
): Promise<boolean> {
  const target = path(userId, id);
  let copied = false;
  let saved = false;
  try {
    await serial(async () => {
      const previous = await AsyncStorage.getItem(key(userId));
      if (previous !== null && !previous.startsWith(prefix)) throw Error("Migration required");
      const secret = await manifestKey(userId, previous === null);
      await FileSystem.makeDirectoryAsync(folder(userId), { intermediates: true });
      await writePage(userId, id, source, secret);
    });
    copied = true;
    // commit queues its own write and checks that the account is still current.
    saved = await commit(target);
    return saved;
  } catch (error) {
    if (copied) {
      try {
        const draft = await loadManifestDraft(userId);
        saved = draft?.photos.some(photo => photo.id === id) ?? false;
      } catch {
        saved = true;
      }
    }
    throw error;
  } finally {
    if (!saved) await removeManifestPhoto(userId, target).catch(() => undefined);
  }
}

export function clearManifestDraft(userId: string) {
  return serial(async () => {
    const root = folder(userId);
    await AsyncStorage.removeItem(key(userId));
    const results = await Promise.allSettled([
      FileSystem.deleteAsync(root, { idempotent: true }),
      forgetManifestKey(userId),
    ]);
    if (results.some(result => result.status === "rejected")) throw Error("Incomplete cleanup");
  });
}

export function removeManifestPhoto(userId: string, uri: string) {
  return serial(async () => {
    const root = folder(userId);
    if (uri.startsWith(root) && /^[a-zA-Z0-9_-]+\.enc$/.test(uri.slice(root.length)))
      await FileSystem.deleteAsync(uri, { idempotent: true });
  });
}

export function manifestPhotoData(userId: string, photo: Pick<ManifestPhoto, "id" | "uri">) {
  return serial(async () => {
    if (photo.uri !== path(userId, photo.id)) throw Error("Invalid page");
    const secret = await manifestKey(userId, false);
    const sealed = await FileSystem.readAsStringAsync(photo.uri, binary);
    return "data:image/jpeg;base64," + await openPage(userId, secret, photo.id, sealed);
  });
}
