import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { manifestAccess, manifestIntakeEnabled } from "./manifest-service";
// null means this account has not received its first result yet.
export function useManifestAccess(userId: string | null): boolean | null {
  const [access, setAccess] = useState<{ userId: string; allowed: boolean } | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (!userId || !manifestIntakeEnabled) return;
      const abort = new AbortController();
      void manifestAccess(abort.signal)
        .then((ok) => {
          if (!abort.signal.aborted) setAccess({ userId, allowed: ok });
        })
        .catch(() => {
          if (!abort.signal.aborted) setAccess({ userId, allowed: false });
        });
      return () => abort.abort();
    }, [userId]),
  );
  if (!manifestIntakeEnabled || !userId) return false;
  return access?.userId === userId ? access.allowed : null;
}
