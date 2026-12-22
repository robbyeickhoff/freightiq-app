import AsyncStorage from "@react-native-async-storage/async-storage";

// There is one installed native download. Never persist names, notes or geometry.
const key = "freightiq:offline-download-status:v1";
export const interrupted = "Download incomplete. Update the download to finish saving this route.";
const unverified = "Update this download to verify all parts of the route.";

export function missingDownloadParts(intel: boolean, zones: boolean, notes: boolean) {
  return [
    intel && "Some stop Intel was not saved.",
    zones && "Delivery Zone close-ups could not be saved.",
    notes && "Locked notes could not be saved offline.",
  ].filter(Boolean).join(" ");
}

export async function downloadWarning(owner: string, route: string) {
  try {
    const value = JSON.parse(await AsyncStorage.getItem(key) ?? "null");
    if (value?.owner !== owner || value.route !== route || typeof value.warning !== "string")
      return unverified;
    return value.warning as string;
  } catch {
    return unverified;
  }
}

// Write before installing maps so a process exit mid-download cannot produce
// a false Ready. A rejected native replacement preserves the previous maps.
export async function beginDownload(owner: string, route: string) {
  const previous = await AsyncStorage.getItem(key);
  const pending = JSON.stringify({ owner, route, warning: interrupted, startedAt: Date.now() });
  await AsyncStorage.setItem(key, pending);
  return {
    async rollback() {
      if (await AsyncStorage.getItem(key) !== pending) return;
      if (previous === null) await AsyncStorage.removeItem(key);
      else await AsyncStorage.setItem(key, previous);
    },
    async finish(warning: string) {
      if (await AsyncStorage.getItem(key) !== pending) throw new Error("Download changed.");
      await AsyncStorage.setItem(key, JSON.stringify({ owner, route, warning }));
    },
  };
}

export function clearDownloadStatus() {
  return AsyncStorage.removeItem(key);
}
