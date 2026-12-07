import { useEffect, useState } from "react";
import { routeLearningPilotEnabled } from "./route-learning-pilot";
import { supabase } from "./supabase";

export function useRouteLearningPilotAccess(userId: string | null) {
  const [authorizedId, setAuthorizedId] = useState<string | null>(null);
  useEffect(() => {
    if (!routeLearningPilotEnabled || !userId) return;
    const controller = new AbortController();
    void supabase.from("route_learning_pilot_accounts").select("user_id")
      .eq("user_id", userId).abortSignal(controller.signal).maybeSingle().then(({ data }) => {
        if (!controller.signal.aborted && data?.user_id === userId) setAuthorizedId(userId);
      });
    return () => {
      controller.abort();
      setAuthorizedId(null);
    };
  }, [userId]);
  return routeLearningPilotEnabled && userId !== null && authorizedId === userId;
}
