import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { manifestNeedsReview } from "./manifest-intake";
import { loadManifestDraft } from "./manifest-storage";

type ManifestDraftSummary = {
  userId: string;
  hasDraft: boolean;
  stopCount: number;
  needsAttention: number;
};

export function useManifestDraftSummary(userId: string | null, enabled: boolean) {
  const [summary, setSummary] = useState<ManifestDraftSummary | null>(null);
  useFocusEffect(useCallback(() => {
    let active = true;
    if (!userId || !enabled) {
      setSummary(null);
      return;
    }
    // Keep this account's last result visible while refreshing on focus.
    void loadManifestDraft(userId).then(draft => {
      if (!active) return;
      const selected = draft?.stops.filter(stop => !stop.excluded) ?? [];
      setSummary({
        userId,
        hasDraft: Boolean(draft && (draft.photos.length || draft.stops.length)),
        stopCount: selected.length,
        needsAttention: selected.filter(stop => manifestNeedsReview(stop) || !stop.resolution).length,
      });
    }).catch(() => {
      // Let Import Manifest handle retrying a failed read. Don't strand the Route tab.
      if (active) setSummary({ userId, hasDraft: false, stopCount: 0, needsAttention: 0 });
    });
    return () => { active = false; };
  }, [userId, enabled]));
  // Account changes must not expose the previous account's pending-delivery count.
  return enabled && summary?.userId === userId ? summary : null;
}
