import { correctionPairs, hasRouteCorrection, parseRouteCorrectionEvidence, type RouteCorrectionEvidence } from "./route-correction-evidence";

export function applyPersonalRoutePreferences(
  order: string[],
  records: readonly RouteCorrectionEvidence[],
  fixedFirst: string | undefined,
  fixedLast: string | undefined,
  withinBudget: (order: string[]) => boolean,
) {
  let current = order;
  const accepted: (readonly [string, string])[] = [];
  for (const record of records) {
    const evidence = parseRouteCorrectionEvidence(record);
    if (!evidence?.reason || !hasRouteCorrection(evidence)) continue;
    const pairs = correctionPairs(evidence.suggestedIds, evidence.chosenIds)
      .filter(([first, second]) => current.includes(first) && current.includes(second));
    if (!pairs.length) continue;
    const constraints = [...accepted, ...pairs];
    const remaining = [...current];
    const candidate: string[] = [];
    while (remaining.length) {
      const index = remaining.findIndex(id => !constraints.some(([first, second]) =>
        second === id && remaining.includes(first)));
      if (index < 0) break;
      candidate.push(...remaining.splice(index, 1));
    }
    if (remaining.length || (fixedFirst && candidate[0] !== fixedFirst) ||
        (fixedLast && candidate[candidate.length - 1] !== fixedLast) || !withinBudget(candidate)) continue;
    current = candidate;
    accepted.push(...pairs);
  }
  return current;
}
