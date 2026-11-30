import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { manifestAccess, manifestIntakeEnabled } from "./manifest-service";
export function useManifestAccess(userId: string | null) {
  const [allowed, setAllowed] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setAllowed(false);
      if (!userId || !manifestIntakeEnabled) return;
      const abort = new AbortController();
      void manifestAccess(abort.signal)
        .then((ok) => {
          if (!abort.signal.aborted) setAllowed(ok);
        })
        .catch(() => {});
      return () => abort.abort();
    }, [userId]),
  );
  return allowed;
}
