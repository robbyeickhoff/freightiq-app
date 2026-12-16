export const routeCorrectionReasons = {
  "road-flow": "Better road flow",
  "next-stop-setup": "Better setup for previous or next stop",
  "right-turn": "Right-turn advantage",
  "trailer-access": "Freight Access",
  "time-constraint": "Time constraint",
  pickup: "Pickup",
  "pickup-space": "Free up space for pickups",
  "customer-specific": "Customer-specific reason",
  "vehicle-positioning": "Vehicle positioning",
  other: "Other",
} as const;

export type RouteCorrectionReason = keyof typeof routeCorrectionReasons;

export type RouteCorrectionEvidence = {
  suggestedIds: string[];
  chosenIds: string[];
  reason: RouteCorrectionReason | null;
  additionalReasons?: RouteCorrectionReason[];
};

function stopIds(value: unknown): value is string[] {
  return Array.isArray(value) && value.length >= 3 && value.length <= 25 &&
    value.every(id => typeof id === "string" && id.length > 0) && new Set(value).size === value.length;
}

export function sameDeliveryOrder(first: readonly string[], second: readonly string[]) {
  return first.length === second.length && first.every((id, index) => id === second[index]);
}

export function hasRouteCorrection(evidence: RouteCorrectionEvidence) {
  return !sameDeliveryOrder(evidence.suggestedIds, evidence.chosenIds);
}

export function correctionReasons(evidence: RouteCorrectionEvidence | undefined): RouteCorrectionReason[] {
  return evidence?.reason ? [evidence.reason, ...(evidence.additionalReasons ?? [])] : [];
}

export function parseRouteCorrectionEvidence(value: unknown): RouteCorrectionEvidence | undefined {
  if (!value || typeof value !== "object") return;
  const { suggestedIds, chosenIds, reason, additionalReasons } = value as Partial<RouteCorrectionEvidence>;
  if (!stopIds(suggestedIds) || !stopIds(chosenIds) || suggestedIds.length !== chosenIds.length ||
      chosenIds.some(id => !suggestedIds.includes(id))) return;
  const savedReason = reason && Object.hasOwn(routeCorrectionReasons, reason) &&
    !sameDeliveryOrder(suggestedIds, chosenIds) ? reason : null;
  const extra = savedReason && Array.isArray(additionalReasons)
    ? [...new Set(additionalReasons.filter(item => item !== savedReason && Object.hasOwn(routeCorrectionReasons, item)))]
    : [];
  return { suggestedIds, chosenIds, reason: savedReason, ...(extra.length ? { additionalReasons: extra } : {}) };
}

export function updateRouteCorrection(
  evidence: RouteCorrectionEvidence | undefined,
  before: string[],
  after: string[],
) {
  if (!evidence || sameDeliveryOrder(before, after)) return evidence;
  // Only learn from an explicit reorder of the same delivery set.
  if (!sameDeliveryOrder(evidence.chosenIds, before)) return evidence;
  return parseRouteCorrectionEvidence({ ...evidence, chosenIds: after, reason: null }) ?? evidence;
}

export function correctionPositionSummary(evidence: RouteCorrectionEvidence) {
  if (!evidence.reason || !hasRouteCorrection(evidence)) return null;
  const positions = new Map(evidence.suggestedIds.map((id, index) => [id, index + 1]));
  return {
    reason: routeCorrectionReasons[evidence.reason],
    ...(evidence.additionalReasons?.length ? { additionalReasons: evidence.additionalReasons.map(reason => routeCorrectionReasons[reason]) } : {}),
    suggestedOrder: evidence.suggestedIds.map((_, index) => index + 1),
    chosenOrder: evidence.chosenIds.map(id => positions.get(id)),
  };
}

export type SequenceMove = { before: string[]; after: string[] };

export type Crossing = SequenceMove & { moved: string; other: string };
export type ReviewMove = SequenceMove & { moved: string; keys: string[] };

// A drag is a series of adjacent crossings, just like repeated taps. Keep
// the last driver action for each pair, even if the other stop moved it back.
export function recordSequenceMove(moves: Map<string, Crossing>, moved: string, before: string[], after: string[]) {
  const from = before.indexOf(moved), to = after.indexOf(moved);
  if (from < 0 || to < 0 || from === to || !stopIds(before) || !stopIds(after) ||
      !sameDeliveryOrder(before.filter(id => id !== moved), after.filter(id => id !== moved))) return;
  const step = Math.sign(to - from);
  let current = before;
  for (let pos = from; pos !== to; pos += step) {
    const other = current[pos + step];
    const next = [...current];
    next[pos] = other;
    next[pos + step] = moved;
    const key = JSON.stringify([moved, other].sort());
    moves.delete(key); // keep chronological order on a re-crossing
    moves.set(key, { moved, other, before: current, after: next });
    current = next;
  }
}

// Only the selected stop can move. Every stop in the proposed preference
// must occur in that relative order in the final route, even after later edits.
export function matchesFinalOrder(move: SequenceMove, final: string[], id: string) {
  const { before, after } = move;
  if (!stopIds(before) || !stopIds(after) || !stopIds(final) ||
      before.length !== final.length || after.length !== final.length ||
      before.some(key => !final.includes(key)) || !before.includes(id) || !after.includes(id) ||
      !sameDeliveryOrder(before.filter(key => key !== id), after.filter(key => key !== id))) return false;
  const from = before.indexOf(id), to = after.indexOf(id);
  if (from === to) return false;
  const preferred = after.slice(Math.min(from, to), Math.max(from, to) + 1);
  return sameDeliveryOrder(preferred, final.filter(key => preferred.includes(key)));
}

export function confirmedMoves(original: string[], final: string[], history: Map<string, Crossing>) {
  const result = new Map<string, ReviewMove>();
  if (!stopIds(original) || !stopIds(final) || original.length !== final.length ||
      original.some(id => !final.includes(id))) return result;
  let previous: ReviewMove | undefined;
  for (const [key, crossing] of history) {
    const { before, after, moved, other } = crossing;
    // A swap that returned to Smart Sequence's order teaches nothing.
    if ((original.indexOf(moved) < original.indexOf(other)) === (final.indexOf(moved) < final.indexOf(other)) ||
        !matchesFinalOrder(crossing, final, moved)) continue;
    // Keep a multi-stop draft only while all its relationships still hold.
    // Otherwise keep each surviving piece with its own reasons and decision.
    // The stored instruction accepts at most 23 stops including the mover.
    if (previous?.moved === moved && previous.keys.length < 22 && sameDeliveryOrder(previous.after, before) &&
        matchesFinalOrder({ before: previous.before, after }, final, moved)) {
      previous.after = after;
      previous.keys.push(key);
    } else {
      previous = { before, after, moved, keys: [key] };
      result.set(key, previous);
    }
  }
  return result;
}

export function correctionPairs(before: string[], after: string[]) {
  const newPosition = new Map(after.map((id, index) => [id, index]));
  return before.flatMap((id, index) => before.slice(index + 1)
    .filter(other => newPosition.get(other)! < newPosition.get(id)!)
    .map(other => [other, id] as const));
}
