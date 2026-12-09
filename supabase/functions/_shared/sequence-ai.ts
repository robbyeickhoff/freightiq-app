// The provider receives only anonymous matrix indices or coarse correction cells.
const index = (value: unknown, size: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 && value < size;
const indices = (value: unknown, size: number): value is number[] =>
  Array.isArray(value) && value.length <= size && value.every(item => index(item, size));
const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

export function parseSequenceAIInput(value: unknown) {
  if (!object(value) || !Array.isArray(value.durations)) return;
  const size = value.durations.length;
  const matrix = (rows: unknown, max: number) => Array.isArray(rows) && rows.length === size &&
    rows.every(row => Array.isArray(row) && row.length === size &&
      row.every(cost => cost === null || typeof cost === "number" && Number.isFinite(cost) && cost >= 0 && cost <= max));
  const { baseline, start, finish, pinnedFirst, pinnedLast, durations, distances, zones, guidance } = value;
  if (size < 3 || size > 25 || !matrix(durations, 86400) || !matrix(distances, 10_000_000) ||
      !indices(baseline, size) || baseline.length < 3 || new Set(baseline).size !== baseline.length ||
      !index(start, size) || ![finish, pinnedFirst, pinnedLast].every(item => item === null || index(item, size)) ||
      !indices(zones, size) || zones.length !== size || !Array.isArray(guidance) || guidance.length > 25 ||
      !guidance.every(rule => object(rule) && indices(rule.before, size) && indices(rule.after, size))) return;
  return { baseline, start, finish, pinnedFirst, pinnedLast, durations, distances, zones,
    guidance: guidance.map(({ before, after }) => ({ before, after })) };
}

const correctionReasons = new Set([
  "road-flow", "next-stop-setup", "right-turn", "trailer-access", "time-constraint",
  "pickup", "pickup-space", "customer-specific", "vehicle-positioning", "other",
]);

export function parseCorrectionAIInput(value: unknown) {
  if (!object(value) || !Array.isArray(value.cells)) return;
  const { cells, before, after, moved, reasons } = value;
  const size = cells.length;
  if (size < 3 || size > 25 || !indices(before, size) || !indices(after, size) ||
      before.length !== size || after.length !== size ||
      new Set(before).size !== size || new Set(after).size !== size || !index(moved, size) ||
      before.indexOf(moved) === after.indexOf(moved) ||
      !Array.isArray(reasons) || !reasons.length || reasons.length > 10 ||
      reasons.some(reason => !correctionReasons.has(reason)) ||
      !cells.every(cell => Array.isArray(cell) && cell.length === 2 &&
        cell.every((coord, i) => Number.isInteger(coord) && Math.abs(coord) <= (i === 0 ? 9000 : 18000)))) return;
  return { cells, before, after, moved, reasons };
}

type Provider = { fetch: typeof fetch; key: string; model: string };

export async function askSequenceAI(
  provider: Provider,
  mode: "review_sequence" | "draft_sequence_rule",
  input: NonNullable<ReturnType<typeof parseSequenceAIInput> | ReturnType<typeof parseCorrectionAIInput>>,
  signal: AbortSignal,
) {
  const review = mode === "review_sequence";
  const fields = review ? {
    order: { anyOf: [{ type: "array", items: { type: "integer" } }, { type: "null" }] },
    explanation: { type: "string" },
  } : {
    earlier: { type: ["integer", "null"] },
    later: { type: ["integer", "null"] },
    explanation: { type: "string" },
  };
  const response = await provider.fetch("https://api.openai.com/v1/responses", {
    method: "POST", signal,
    headers: { Authorization: `Bearer ${provider.key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: provider.model,
      store: false,
      max_output_tokens: 1800,
      instructions: review
        ? "Review anonymous stop indices for repeat visits to a zone or a missed approved before/after preference. Null costs mean unreachable. Preserve endpoints and pinned deliveries. Return an alternate order only for a concrete improvement, otherwise return null. Do not infer truck restrictions, access, receiving hours, or facts absent from the input."
        : "Draft one reusable driver routing preference from the selected move and supplied reason codes. Choose an earlier/later pair of stop indices whose relative order changed, involving moved. Do not invent place names, roads, or the driver's reason. Return null for both indices when the reasons describe a one-time change or when no transferable ordering is supported. Explain in plain language.",
      input: JSON.stringify(input),
      text: { format: { type: "json_schema", name: mode, strict: true, schema: {
        type: "object", additionalProperties: false, required: Object.keys(fields), properties: fields,
      } } },
    }),
  });
  if (!response.ok) throw new Error("Sequence analysis unavailable.");
  const result = await response.json();
  const parts = result.output?.flatMap((item: { content?: unknown[] }) => item.content ?? [])
    .filter((item: unknown) => object(item) && item.type === "output_text");
  if (result.status !== "completed" || parts?.length !== 1 || typeof parts[0].text !== "string") return null;
  const parsed: unknown = JSON.parse(parts[0].text);
  if (!object(parsed) || typeof parsed.explanation !== "string") return null;
  const explanation = parsed.explanation.trim().slice(0, 300);
  if (mode === "review_sequence" && "baseline" in input) {
    if (!indices(parsed.order, input.durations.length) || !explanation) return null;
    return { order: parsed.order, explanation };
  }
  if (!("cells" in input) || !explanation) return null;
  const { earlier, later } = parsed;
  if (!index(earlier, input.cells.length) || !index(later, input.cells.length) ||
      (earlier !== input.moved && later !== input.moved) ||
      input.before.indexOf(earlier) <= input.before.indexOf(later) ||
      input.after.indexOf(earlier) >= input.after.indexOf(later) ||
      input.cells[earlier].join(",") === input.cells[later].join(",")) return null;
  return { earlier, later, explanation };
}
