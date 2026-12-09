import { supabase } from "./supabase";
import type { SequenceReviewInput } from "./route-sequence-review";

export const sequenceAIEnabled = process.env.EXPO_PUBLIC_SEQUENCE_AI === "1";

async function request(action: string, input: unknown, signal: AbortSignal, timeoutMs: number) {
  if (!sequenceAIEnabled || signal.aborted) return;
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal.addEventListener("abort", abort, { once: true });
  const timeout = setTimeout(abort, timeoutMs);
  try {
    const { data, error } = await supabase.functions.invoke("extract-mobile-manifest", {
      body: { action, input },
      signal: controller.signal,
    });
    if (!error && !controller.signal.aborted && data && typeof data === "object") return data;
  } catch {
    // The road-time order and ordinary correction workflow remain usable.
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener("abort", abort);
  }
}

export function requestSequenceReview(input: SequenceReviewInput, signal: AbortSignal) {
  return request("review_sequence", input, signal, 4500);
}

export function requestSequenceRule(input: unknown, signal: AbortSignal) {
  return request("draft_sequence_rule", input, signal, 7000);
}
