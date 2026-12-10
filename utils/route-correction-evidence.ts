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

export function scopeCorrectionOrder(before: string[], after: string[], selected: string[]) {
  if (!parseRouteCorrectionEvidence({ suggestedIds: before, chosenIds: after, reason: null })) return;
  const picked = new Set(selected);
  if (!picked.size || selected.some(id => !before.includes(id))) return;
  const untouched = before.filter(id => !picked.has(id));
  let next = 0;
  const scoped = after.map(id => picked.has(id) ? id : untouched[next++]);
  return sameDeliveryOrder(before, scoped) ? undefined : scoped;
}

export function crossedStops(before: string[], after: string[], movedId: string, candidates = before) {
  const from = before.indexOf(movedId);
  const to = after.indexOf(movedId);
  if (from < 0 || to < 0) return [];
  return candidates.filter(id => {
    const previous = before.indexOf(id);
    const current = after.indexOf(id);
    return id !== movedId && previous >= 0 && current >= 0 && (previous < from) !== (current < to);
  });
}

export function scopeRelativeCorrection(before: string[], after: string[], movedId: string, crossedId: string) {
  const scoped = before.filter(id => id !== movedId);
  const anchor = scoped.indexOf(crossedId);
  scoped.splice(anchor + Number(after.indexOf(movedId) > after.indexOf(crossedId)), 0, movedId);
  return scoped;
}

export function correctionPairs(before: string[], after: string[]) {
  const newPosition = new Map(after.map((id, index) => [id, index]));
  return before.flatMap((id, index) => before.slice(index + 1)
    .filter(other => newPosition.get(other)! < newPosition.get(id)!)
    .map(other => [other, id] as const));
}
