import { startupRecovery } from "./supabase";
import { queueStopChange, type StopChangeKind } from "./stop-sync-queue";
export async function saveStopChange(
  userId: string | null,
  kind: StopChangeKind,
  stopId: string,
  name: string,
  payload: Record<string, any>,
  expected: Record<string, any> = {},
) {
  if (!userId || userId !== startupRecovery.localDriver()) throw new Error("Sign in to save this change on your phone.");
  const saved = await queueStopChange({ userId, stopId, name, kind, payload, expected });
  if (startupRecovery.localDriver() !== userId)
    throw new Error("Account changed. The change is retained for the original account.");
  return saved;
}
