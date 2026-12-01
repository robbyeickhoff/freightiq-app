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
    setSummary(null);
    if (!userId || !enabled) return;
    void loadManifestDraft(userId).then(draft => {
      if (!active) return;
      const selected = draft?.stops.filter(stop => !stop.excluded) ?? [];
      setSummary({
        userId,
        hasDraft: Boolean(draft && (draft.photos.length || draft.stops.length)),
        stopCount: selected.length,
        needsAttention: selected.filter(stop => manifestNeedsReview(stop) || !stop.resolution).length,
      });
    }).catch(() => { if (active) setSummary(null); });
    return () => { active = false; };
  }, [userId, enabled]));
  // Account changes must not expose the previous account's pending-delivery count.
  return enabled && summary?.userId === userId ? summary : null;
}
