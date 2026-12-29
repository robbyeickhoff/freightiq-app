import { readAI } from "./cost.ts";
import { fitSequenceRuleText } from "./sequence-rule-text.ts";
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

const correctionReasonDefinitions = {
  "road-flow": "The driver preferred this stop order because the drive from one delivery to the next flowed better.",
  "next-stop-setup": "The driver preferred this stop order because it made it easier to approach this stop or the next one, or to leave the previous stop or this one.",
  "right-turn": "The driver preferred this stop order because taking a right turn made it easier to enter the stop, leave it on the way to the next delivery, or both.",
  "trailer-access": "The driver changed the stop order because of how the trailer was loaded. Delivering some freight first made it possible or easier to reach freight for later stops.",
  "time-constraint": "The driver changed the stop order to meet a time constraint, such as a delivery appointment, receiving hours, or a deadline later in the route.",
  pickup: "The driver changed the stop order to make a planned pickup later in the route more efficient.",
  "pickup-space": "The driver moved one or more deliveries earlier to free up enough trailer space for a pickup later in the route.",
  "customer-specific": "The driver changed the stop order to accommodate a particular customer’s needs or preferences.",
  "vehicle-positioning": "This order puts the truck in a better position for backing or maneuvering at the moved delivery itself. It does not establish a benefit at another stop.",
  other: "The driver changed the stop order for a reason outside the listed options. The reason is unspecified.",
} as const;
type CorrectionReason = keyof typeof correctionReasonDefinitions;
const draftReasonInstruction = "Explain the driver’s selected reason in plain language. One reason is sufficient. Cover every selected reason without repeating labels. Vehicle positioning always concerns the moved delivery itself, even with other reasons selected. Only describe setup for a previous or next stop when next-stop-setup is selected. Never guess approach direction, backing side, dock, driveway or specific maneuver. Keep the wording general when the stop order and selected reasons don’t establish a specific benefit.";

export function parseCorrectionAIInput(value: unknown) {
  if (!object(value) || !Array.isArray(value.cells)) return;
  const { cells, before, after, routeAfter, moved, reasons, ruleFormat } = value;
  const size = cells.length;
  if (size < 3 || size > 25 || !indices(before, size) || !indices(after, size) ||
      before.length !== size || after.length !== size ||
      new Set(before).size !== size || new Set(after).size !== size || !index(moved, size) ||
      before.indexOf(moved) === after.indexOf(moved) ||
      !Array.isArray(reasons) || !reasons.length || reasons.length > 10 ||
      reasons.some(reason => typeof reason !== "string" || !Object.hasOwn(correctionReasonDefinitions, reason)) ||
      !cells.every(cell => Array.isArray(cell) && cell.length === 2 &&
        cell.every((coord, i) => Number.isInteger(coord) && Math.abs(coord) <= (i === 0 ? 9000 : 18000)))) return;
  if (routeAfter !== undefined && (!indices(routeAfter, size) || new Set(routeAfter).size !== size)) return;
  return { cells, before, after, routeAfter, moved, reasons: reasons as CorrectionReason[], routeFlow: ruleFormat === "route_flow" };
}

export function correctionRulePairs(input: NonNullable<ReturnType<typeof parseCorrectionAIInput>>) {
  const { cells, before, after, moved } = input;
  const cellIds = cells.map(cell => cell.join(","));
  const pairs: { earlier: number; later: number }[] = [];
  for (const other of before) {
    if (other === moved || cellIds[moved] === cellIds[other]) continue;
    const [earlier, later] = after.indexOf(moved) < after.indexOf(other) ? [moved, other] : [other, moved];
    if (before.indexOf(earlier) <= before.indexOf(later)) continue;
    const position = (order: number[], stop: number) => order.findIndex(id => cellIds[id] === cellIds[stop]);
    const firstEarlier = position(after, earlier);
    if (position(before, earlier) <= position(before, later) || firstEarlier >= position(after, later)) continue;
    const hasApproach = after.slice(0, firstEarlier).some(id => cellIds[id] !== cellIds[earlier] && cellIds[id] !== cellIds[later]);
    if (hasApproach) pairs.push({ earlier, later });
  }
  return pairs;
}

type DraftOutcome = "no_eligible_pairs" | "model_declined" | "invalid_model_output";
type Provider = { record?: (state: string, value?: unknown) => void; fetch: typeof fetch; key: string; model: string };

export async function askSequenceAI(
  provider: Provider,
  mode: "review_sequence" | "draft_sequence_rule",
  input: NonNullable<ReturnType<typeof parseSequenceAIInput> | ReturnType<typeof parseCorrectionAIInput>>,
  signal: AbortSignal,
  onDraftOutcome?: (outcome: DraftOutcome) => void,
) {
  const review = mode === "review_sequence";
  const correction = "cells" in input ? input : undefined;
  const routeFlow = correction?.routeFlow === true;
  const pairs = correction && !routeFlow ? correctionRulePairs(correction) : [];
  if (!review && !routeFlow && !pairs.length) {
    onDraftOutcome?.("no_eligible_pairs");
    return null;
  }
  const fields = review ? {
    order: { anyOf: [{ type: "array", items: { type: "integer" } }, { type: "null" }] },
    explanation: { type: "string" },
  } : routeFlow ? {
    reusable: { type: "boolean" },
    explanation: { type: "string" },
  } : {
    pair: { anyOf: [{ type: "integer", enum: pairs.map((_, index) => index) }, { type: "null" }] },
    explanation: { type: "string" },
  };
  const result = await readAI(provider.fetch("https://api.openai.com/v1/responses", {
    method: "POST", signal,
    headers: { Authorization: `Bearer ${provider.key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: provider.model,
      store: false,
      max_output_tokens: 1800,
      instructions: review
        ? "Review anonymous stop indices for repeat visits to a zone or a missed approved before/after preference. Null costs mean unreachable. Preserve endpoints and pinned deliveries. Return an alternate order only for a concrete improvement, otherwise return null. Do not infer truck restrictions, access, receiving hours, or facts absent from the input."
        : draftReasonInstruction + " Write one or two complete sentences under 250 characters. " + (routeFlow
        ? "Review the suggested and edited route as a whole. Consider the approach, neighboring stops, the stops passed, and the onward leg together. Use selectedMoveOrder to identify which change the selected reasons explain. Write a short, reusable lesson for a driver facing the same route flow. Set reusable to false for a one-time change or when the reasons and order do not support a transferable lesson. Do not infer roads, actual turns, access conditions, or reasons absent from the input."
        : "Review the route flow first. Compare suggestedOrder with editedOrder, including the stops before and after movedStop and the stops it passed. editedOrderScope tells you whether the edited order includes all driver edits or only this move. Use selectedMoveOrder and reasons to attribute only this driver's selected move. Draft a plain-language lesson about its approach and onward flow when supported by the input. Then choose the supported pair by its zero-based position in pairs if it captures that lesson. Return a null pair if the move is one-time or the lesson cannot be represented by any supplied pair. Do not infer roads, actual turns, access conditions, or reasons absent from the input."),
      input: JSON.stringify(correction ? {
        suggestedOrder: correction.before,
        editedOrder: correction.routeAfter ?? correction.after,
        editedOrderScope: correction.routeAfter ? "all_driver_edits" : "selected_move_only",
        selectedMoveOrder: correction.after,
        movedStop: correction.moved,
        reasons: correction.reasons.map(code => ({ code, meaning: correctionReasonDefinitions[code] })),
        ...(!routeFlow ? { pairs } : {}),
      } : input),
      text: { format: { type: "json_schema", name: mode, strict: true, schema: {
        type: "object", additionalProperties: false, required: Object.keys(fields), properties: fields,
      } } },
    }),
  }), provider.record);
  if (!result) throw new Error("Sequence analysis unavailable.");
  const parts = result.output?.flatMap((item: { content?: unknown[] }) => item.content ?? [])
    .filter((item: unknown) => object(item) && item.type === "output_text");
  const unusableOutput = () => {
    onDraftOutcome?.("invalid_model_output");
    return null;
  };
  if (result.status !== "completed" || parts?.length !== 1 || typeof parts[0].text !== "string") return unusableOutput();
  let parsed: unknown;
  try {
    parsed = JSON.parse(parts[0].text);
  } catch {
    return unusableOutput();
  }
  if (!object(parsed) || typeof parsed.explanation !== "string") return unusableOutput();
  const explanation = review ? parsed.explanation.trim().slice(0, 300) : fitSequenceRuleText(parsed.explanation);
  if (review && "baseline" in input) {
    if (!indices(parsed.order, input.durations.length) || !explanation) return null;
    return { order: parsed.order, explanation };
  }
  if (routeFlow) {
    if (parsed.reusable === false) {
      onDraftOutcome?.("model_declined");
      return null;
    }
    if (parsed.reusable !== true || !explanation) return unusableOutput();
    return { explanation };
  }
  if (parsed.pair === null) {
    onDraftOutcome?.("model_declined");
    return null;
  }
  if (!index(parsed.pair, pairs.length) || !explanation) return unusableOutput();
  return { ...pairs[parsed.pair], explanation };
}
