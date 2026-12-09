import { learningCell } from "./route-learning-scope";
import type { TodayRouteStop } from "./todays-route";

type Cell = [number, number];
export type ConfirmedSequenceRule = {
  id: string;
  text: string;
  entry: Cell;
  earlier: Cell;
  later: Cell;
  maxExtraSeconds: number;
  enabled: boolean;
};

const sameCell = (a: Cell, b: Cell) => a[0] === b[0] && a[1] === b[1];
const validCell = (value: unknown): value is Cell => Array.isArray(value) && value.length === 2 &&
  value.every((coord, i) => Number.isInteger(coord) && Math.abs(coord) <= (i === 0 ? 9000 : 18000));

export function parseConfirmedSequenceRule(value: unknown): ConfirmedSequenceRule | undefined {
  if (!value || typeof value !== "object") return;
  const rule = value as Partial<ConfirmedSequenceRule>;
  if (typeof rule.id !== "string" || !rule.id || rule.id.length > 150 ||
      typeof rule.text !== "string" || !rule.text.trim() || rule.text.length > 300 ||
      typeof rule.enabled !== "boolean" || typeof rule.maxExtraSeconds !== "number" ||
      !Number.isInteger(rule.maxExtraSeconds) || rule.maxExtraSeconds < 0 || rule.maxExtraSeconds > 120 ||
      !validCell(rule.entry) || !validCell(rule.earlier) || !validCell(rule.later) ||
      sameCell(rule.entry, rule.earlier) || sameCell(rule.entry, rule.later) || sameCell(rule.earlier, rule.later)) return;
  return { id: rule.id, text: rule.text.trim(), enabled: rule.enabled, maxExtraSeconds: rule.maxExtraSeconds,
    entry: rule.entry, earlier: rule.earlier, later: rule.later };
}

export function draftSequenceRule(
  proposal: unknown,
  evidence: { cells: Cell[]; before: number[]; after: number[]; moved: number },
  id: string,
) {
  if (!proposal || typeof proposal !== "object") return;
  const { earlier, later, explanation } = proposal as { earlier?: number; later?: number; explanation?: string };
  const { cells, before, after, moved } = evidence;
  if (typeof earlier !== "number" || typeof later !== "number" || !cells[earlier] || !cells[later] ||
      (earlier !== moved && later !== moved) || before.indexOf(earlier) <= before.indexOf(later) ||
      after.indexOf(earlier) >= after.indexOf(later)) return;
  const position = (order: number[], cell: Cell) => order.findIndex(index => sameCell(cells[index], cell));
  const firstEarlier = position(after, cells[earlier]);
  if (firstEarlier >= position(after, cells[later]) ||
      position(before, cells[earlier]) <= position(before, cells[later])) return;
  const prior = after.slice(0, firstEarlier).reverse()
    .find(index => !sameCell(cells[index], cells[earlier]) && !sameCell(cells[index], cells[later]));
  if (prior === undefined) return;
  return parseConfirmedSequenceRule({
    id, text: explanation, entry: cells[prior], earlier: cells[earlier], later: cells[later],
    maxExtraSeconds: 120, enabled: true,
  });
}

export function applyConfirmedSequenceRule(
  order: TodayRouteStop[],
  rules: readonly ConfirmedSequenceRule[],
  fixedFirst: string | undefined,
  fixedLast: string | undefined,
  withinBudget: (candidate: TodayRouteStop[], seconds: number) => boolean,
) {
  const cells = new Map(order.map(stop => [stop.id, learningCell(stop)]));
  for (const rule of rules) {
    if (!rule.enabled) continue;
    const earlier = order.filter(stop => sameCell(cells.get(stop.id)!, rule.earlier));
    const later = order.findIndex(stop => sameCell(cells.get(stop.id)!, rule.later));
    const entry = order.findIndex(stop => sameCell(cells.get(stop.id)!, rule.entry));
    if (!earlier.length || entry < 0 || later <= entry ||
        order.indexOf(earlier[0]) <= entry) continue;
    const move = new Set(earlier.filter(stop => order.indexOf(stop) > later).map(stop => stop.id));
    if (!move.size) continue;
    const candidate = order.flatMap((stop, index) => index === later
      ? [...earlier.filter(item => move.has(item.id)), stop]
      : move.has(stop.id) ? [] : [stop]);
    if ((fixedFirst && candidate[0].id !== fixedFirst) || (fixedLast && candidate.at(-1)?.id !== fixedLast) ||
        !withinBudget(candidate, rule.maxExtraSeconds)) continue;
    return { order: candidate, rule };
  }
  return { order };
}
