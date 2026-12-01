import { supabase } from "./supabase";
import { queueStopChange, type StopChangeKind } from "./stop-sync-queue";
export async function saveStopChange(
  kind: StopChangeKind,
  stopId: string,
  name: string,
  payload: Record<string, any>,
  expected: Record<string, any> = {},
) {
  const { data } = await supabase.auth.getSession();
  const userId = data.session?.user.id;
  if (!userId) throw new Error("Sign in to save this change on your phone.");
  const saved = await queueStopChange({ userId, stopId, name, kind, payload, expected });
  if ((await supabase.auth.getSession()).data.session?.user.id !== userId)
    throw new Error("Account changed. The change is retained for the original account.");
  return saved;
}
