export type SequenceReviewInput = {
  /** Delivery IDs are anonymous matrix indices. Start/finish can share a yard index. */
  baseline: number[];
  start: number;
  finish: number | null;
  pinnedFirst: number | null;
  pinnedLast: number | null;
  durations: (number | null)[][];
  distances: (number | null)[][];
  zones: number[];
  /** Each approved preference places one group before the other for this run. */
  guidance: { before: number[]; after: number[] }[];
};

function sameMembers(candidate: unknown, baseline: number[]): candidate is number[] {
  return Array.isArray(candidate) && candidate.length === baseline.length &&
    new Set(candidate).size === baseline.length && candidate.every(id => baseline.includes(id));
}

function violatesGuidance(order: number[], { before, after }: SequenceReviewInput["guidance"][number]) {
  return before.some(id => order.includes(id) &&
    after.some(other => order.includes(other) && order.indexOf(id) >= order.indexOf(other)));
}

export function measureSequence(input: SequenceReviewInput, order: number[]) {
  const path = [
    input.start,
    ...order.filter(id => id !== input.start && id !== input.finish),
    ...(input.finish === null ? [] : [input.finish]),
  ];
  let seconds = 0;
  let meters: number | null = 0;
  for (let i = 1; i < path.length; i++) {
    const duration = input.durations[path[i - 1]]?.[path[i]];
    if (typeof duration !== "number" || !Number.isFinite(duration) || duration < 0) return;
    seconds += duration;
    const distance = input.distances[path[i - 1]]?.[path[i]];
    meters = meters !== null && typeof distance === "number" && Number.isFinite(distance) &&
      distance >= 0 ? meters + distance : null;
  }
  const visited = new Set<number>();
  let reentries = 0;
  let previous: number | undefined;
  for (const id of order) {
    const zone = input.zones[id];
    if (zone === undefined || zone === previous) continue;
    if (visited.has(zone)) reentries++;
    visited.add(zone);
    previous = zone;
  }
  const guidanceViolations = input.guidance.filter(rule => violatesGuidance(order, rule)).length;
  return { seconds, meters, reentries, guidanceViolations };
}

export function compareSequenceReview(input: SequenceReviewInput, proposal: unknown) {
  if (!proposal || typeof proposal !== "object") return;
  const { order } = proposal as { order?: unknown };
  if (!sameMembers(order, input.baseline)) return;
  if ((input.pinnedFirst !== null && order[0] !== input.pinnedFirst) ||
      (input.pinnedLast !== null && order.at(-1) !== input.pinnedLast) ||
      (input.baseline.includes(input.start) && order[0] !== input.start) ||
      (input.finish !== null && input.baseline.includes(input.finish) && order.at(-1) !== input.finish)) return;
  if (order.every((id, index) => id === input.baseline[index])) return;
  const baseline = measureSequence(input, input.baseline);
  const candidate = measureSequence(input, order);
  if (!baseline || !candidate) return;
  return { order, baseline, candidate, extraSeconds: candidate.seconds - baseline.seconds };
}

export function selectReviewedSequence(input: SequenceReviewInput, response: unknown) {
  if (!response || typeof response !== "object") return;
  const { proposal, extraSeconds } = response as { proposal?: unknown; extraSeconds?: unknown };
  if (typeof extraSeconds !== "number" || !Number.isFinite(extraSeconds) ||
      extraSeconds < 0 || extraSeconds > 600) return;
  const comparison = compareSequenceReview(input, proposal);
  if (!comparison || comparison.extraSeconds > extraSeconds) return;
  const { baseline, candidate } = comparison;
  if (candidate.reentries > baseline.reentries ||
      candidate.guidanceViolations > baseline.guidanceViolations ||
      input.guidance.some(rule => !violatesGuidance(input.baseline, rule) && violatesGuidance(comparison.order, rule))) return;
  const improvesFlow = candidate.reentries < baseline.reentries ||
    candidate.guidanceViolations < baseline.guidanceViolations;
  if (!improvesFlow && comparison.extraSeconds >= -0.01) return;
  return {
    order: comparison.order,
    note: candidate.reentries < baseline.reentries ? "Clears more stops in one pass."
      : candidate.guidanceViolations < baseline.guidanceViolations ? "Follows a matching local routing rule."
      : "Estimates less driving with the same route choices.",
  };
}
