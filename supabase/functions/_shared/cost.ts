// Never pass the request, response contents, credentials or coordinates to storage.
export type Service = "extract" | "review_sequence" | "draft_sequence_rule" | "permanent_geocode" | "saved_lookup";
type Metric = {
  actor: string; operation: Service; platform: string; build: string; outcome: string;
  model: string; tier: string; input: number | null; cached: number | null; output: number | null;
};
export type CostSink = (metric: Metric, responseId?: string) => void;
const tag = (x: unknown) => typeof x === "string" && /^[a-zA-Z0-9._:-]{1,120}$/.test(x) ? x : "unknown";
const units = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0 && n <= 100000000;

// Isolate each provider attempt, including transport failures and incomplete results.
export function observe(actor: string, hints: Record<string,unknown>, sink?: CostSink) {
  return (operation: Service, outcome: string, value?: any) => {
    if (!sink) return;
    try {
      const input = value?.usage?.input_tokens;
      const cached = value?.usage?.input_tokens_details?.cached_tokens;
      const output = value?.usage?.output_tokens;
      const known = units(input) && units(cached) && cached <= input && units(output);
      sink({
        actor, operation, outcome,
        platform: hints.platform === "ios" || hints.platform === "android" ? hints.platform : "unknown",
        build: hints.build === "dev" || hints.build === "release" ? hints.build : "unknown",
        model: tag(value?.model), tier: tag(value?.service_tier),
        input: known ? input : null, cached: known ? cached : null, output: known ? output : null,
      }, typeof value?.id === "string" && value.id.length ? value.id : undefined);
    } catch { /* Measurement must never change the result. */ }
  };
}

export async function readAI(pending: Promise<Response>, record?: (status: string, value?: unknown) => void) {
  let value;
  try {
    const response = await pending;
    if (!response.ok) {
      record?.("http_error");
      return null;
    }
    value = await response.json();
  } catch (error) {
    record?.("unconfirmed");
    throw error;
  }
  record?.(value?.status === "completed" ? "completed" : "incomplete", value);
  return value;
}

export async function costKey(id?: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(id || crypto.randomUUID()));
  return Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2,"0")).join("");
}
