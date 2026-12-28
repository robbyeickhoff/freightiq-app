import * as Crypto from "expo-crypto";
import { supabase } from "./supabase";

type Feature = "manifest" | "sequence";
type Action = "check" | "claim" | "finish" | "cancel";
export class AllowanceError extends Error {}
class MonthlyLimit extends AllowanceError {}

const limitMessage = {
  manifest: "You’ve used all 3 free manifest imports this month. Your draft is saved. Add stops manually or try again on the first of next month.",
  sequence: "You’ve used all 3 free Smart Sequence routes this month. You can rerun a previous route or sequence stops manually. You’ll get 3 more on the first of next month.",
};

export async function allowanceKey(userId: string, feature: Feature, identity: string) {
  if (!userId || !identity) throw new AllowanceError("Sign in and reopen your route to try again.");
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, JSON.stringify([userId, feature, identity]));
}

export async function allowance(userId: string, feature: Feature, key: string, action: Action,
  signal?: AbortSignal, attempt?: string) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timeout = setTimeout(abort, 6000);
  signal?.addEventListener("abort", abort, { once: true });
  try {
    if (signal?.aborted) throw Error();
    const { data, error } = await supabase.rpc("mobile_allowance", {
      p_user_id: userId, p_feature: feature, p_item_key: key, p_action: action, p_attempt: attempt ?? null,
    }).abortSignal(controller.signal);
    // During rollout only the verified tester roster can substitute for a missing RPC.
    if (error?.code === "PGRST202" && !controller.signal.aborted) {
      const member = await supabase.from("route_learning_pilot_accounts").select("user_id")
        .eq("user_id", userId).abortSignal(controller.signal).maybeSingle();
      if (!member.error && member.data?.user_id === userId) return "unlimited";
    }
    if (error) throw error;
    if (data === "limit") throw new MonthlyLimit(limitMessage[feature]);
    if (data === "unlimited" || data === "included" || (action === "check" && data === "available") ||
        (action === "claim" && data === "claimed") || (action === "cancel" && data === "cancelled")) return data;
    throw Error();
  } catch (error) {
    if (error instanceof AllowanceError) throw error;
    throw new AllowanceError("Couldn’t check your monthly allowance. Check your connection and try again.");
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abort);
  }
}

// Only called after the route has passed validation and at least one stop is new.
export async function saveManifestWithAllowance(userId: string, draftId: string, save: () => Promise<void>) {
  const key = await allowanceKey(userId, "manifest", draftId);
  const attempt = Crypto.randomUUID();
  let status;
  try {
    status = await allowance(userId, "manifest", key, "claim", undefined, attempt);
    await save();
  } catch (error) {
    if (status === "claimed" || (!status && !(error instanceof MonthlyLimit)))
      await allowance(userId, "manifest", key, "cancel", undefined, attempt).catch(() => {});
    throw error;
  }
  if (status === "claimed") void allowance(userId, "manifest", key, "finish", undefined, attempt).catch(() => {});
}

export async function remainingAllowance(userId: string, feature: Feature, identity: string, signal: AbortSignal) {
  const key = await allowanceKey(userId, feature, identity);
  if (signal.aborted) return null;
  const { data, error } = await supabase.rpc("mobile_allowance_remaining", {
    p_user_id: userId, p_feature: feature, p_item_key: key,
  }).abortSignal(signal);
  // Null is the normal response for unlimited accounts. Never guess from local usage.
  if (error || !data || !Number.isSafeInteger(data.total) || data.total < 1 ||
      !Number.isSafeInteger(data.remaining) || data.remaining < 0 || data.remaining > data.total ||
      typeof data.included !== "boolean" || !Number.isSafeInteger(data.reset_seconds) || data.reset_seconds < 1) return null;
  return { remaining: Number(data.remaining), total: Number(data.total),
    included: Boolean(data.included), resetSeconds: Number(data.reset_seconds) };
}
