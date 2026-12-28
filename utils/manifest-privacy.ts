import { Alert } from "react-native";
import type { ManifestPhoto } from "./manifest-storage";

// Consent covers only the unread pages in this attempt. Never persist it.
export function confirmManifestUpload(photos: readonly ManifestPhoto[], signal: AbortSignal): Promise<boolean> {
  if (signal.aborted) return Promise.resolve(false);
  if (photos.every(photo => photo.result)) return Promise.resolve(true);

  return new Promise(resolve => {
    function finish(approved: boolean) {
      signal.removeEventListener("abort", cancel);
      resolve(approved && !signal.aborted);
    }
    function cancel() {
      finish(false);
    }
    signal.addEventListener("abort", cancel);
    Alert.alert(
      "Manifest Privacy",
      "FreightIQ sends a copy of each selected manifest page to OpenAI to identify your delivery stops. This includes everything visible on the page.\n\nOnly submit manifests you’re authorized to share.",
      [
        { text: "Cancel", style: "cancel", onPress: cancel },
        { text: "Agree & Continue", onPress: () => finish(true) },
      ],
      { cancelable: true, onDismiss: cancel },
    );
  });
}
