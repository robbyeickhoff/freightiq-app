import { fitSequenceRuleText } from "../supabase/functions/_shared/sequence-rule-text";
import { matchesFinalOrder, sameDeliveryOrder, type SequenceMove, routeCorrectionReasons, type RouteCorrectionReason } from "./route-correction-evidence";
import { learningCell } from "./route-learning-scope";
import type { TodayRouteStop } from "./todays-route";

type Cell = [number, number];
type RuleSettings = {
  id: string;
  text: string;
  maxExtraSeconds: number;
  enabled: boolean;
  exampleOrder?: string[];
  areaLabel?: string;
  reasonLabel?: string;
};

type RouteFlow = { approach: Cell; exit: Cell; original: Cell[]; preferred: Cell[] };
type StopOrder = { approach: Cell | null; exit: Cell | null; original: string[]; preferred: string[] };
export type ConfirmedSequenceRule = RuleSettings & (
  { flow: RouteFlow } | { stopOrder: StopOrder } | { entry: Cell; earlier: Cell; later: Cell }
);

const sameCell = (a: Cell, b: Cell) => a[0] === b[0] && a[1] === b[1];
const validCell = (value: unknown): value is Cell => Array.isArray(value) && value.length === 2 &&
  value.every((coord, i) => Number.isInteger(coord) && Math.abs(coord) <= (i === 0 ? 9000 : 18000));

export function parseConfirmedSequenceRule(value: unknown): ConfirmedSequenceRule | undefined {
  if (!value || typeof value !== "object") return;
  const rule = value as Partial<RuleSettings & { flow: RouteFlow; stopOrder: StopOrder; entry: Cell; earlier: Cell; later: Cell }>;
  if (typeof rule.id !== "string" || !rule.id || rule.id.length > 150 ||
      typeof rule.text !== "string" || !rule.text.trim() || rule.text.length > 300 ||
      typeof rule.enabled !== "boolean" || typeof rule.maxExtraSeconds !== "number" ||
      !Number.isInteger(rule.maxExtraSeconds) || rule.maxExtraSeconds < 0 || rule.maxExtraSeconds > 120) return;
  const settings = { id: rule.id, text: rule.text.trim(), enabled: rule.enabled, maxExtraSeconds: rule.maxExtraSeconds,
    ...(typeof rule.areaLabel === "string" && rule.areaLabel ? { areaLabel: rule.areaLabel } : {}),
    ...(typeof rule.reasonLabel === "string" && rule.reasonLabel ? { reasonLabel: rule.reasonLabel } : {}),
    ...(Array.isArray(rule.exampleOrder) && rule.exampleOrder.length >= 2 &&
      rule.exampleOrder.length <= 25 && rule.exampleOrder.every(name => typeof name === "string")
      ? { exampleOrder: rule.exampleOrder } : {}) };
  if (rule.stopOrder !== undefined) {
    const order = rule.stopOrder;
    if (!order || (order.approach !== null && !validCell(order.approach)) ||
        (order.exit !== null && !validCell(order.exit)) ||
        !Array.isArray(order.original) || !Array.isArray(order.preferred) ||
        order.original.length < 2 || order.original.length > 25 ||
        order.original.length !== order.preferred.length ||
        !order.original.every(key => typeof key === "string" && key.length > 0 && key.length <= 2048) ||
        new Set(order.original).size !== order.original.length ||
        new Set(order.preferred).size !== order.preferred.length ||
        !order.preferred.every(key => order.original.includes(key)) ||
        order.preferred.every((key, index) => key === order.original[index])) return;
    return { ...settings, stopOrder: order };
  }
  if (rule.flow !== undefined) {
    const { flow } = rule;
    if (!flow || !validCell(flow.approach) || !validCell(flow.exit) ||
        !Array.isArray(flow.original) || !Array.isArray(flow.preferred) ||
        flow.original.length < 2 || flow.original.length > 23 ||
        flow.original.length !== flow.preferred.length ||
        !flow.original.every(validCell) || !flow.preferred.every(validCell)) return;
    const original = flow.original.map(cell => cell.join(","));
    const preferred = flow.preferred.map(cell => cell.join(","));
    if (new Set([flow.approach.join(","), ...original, flow.exit.join(",")]).size !== original.length + 2 ||
        new Set(preferred).size !== preferred.length ||
        !preferred.every(cell => original.includes(cell)) ||
        preferred.every((cell, index) => cell === original[index])) return;
    return { ...settings, flow };
  }
  if (!validCell(rule.entry) || !validCell(rule.earlier) || !validCell(rule.later) ||
      sameCell(rule.entry, rule.earlier) || sameCell(rule.entry, rule.later) || sameCell(rule.earlier, rule.later)) return;
  return { ...settings, entry: rule.entry, earlier: rule.earlier, later: rule.later };
}

function stopRuleKey(stop: TodayRouteStop) {
  return stop.freightIqStop === false && stop.manifestDeliveryKey
    ? `manifest:${stop.manifestDeliveryKey}`
    : `stop:${stop.id}`;
}

export function draftRouteFlowRule(
  proposal: unknown,
  evidence: { cells: Cell[]; before: number[]; after: number[] },
  id: string,
  stops?: TodayRouteStop[],
) {
  if (!proposal || typeof proposal !== "object" || !("explanation" in proposal) || typeof proposal.explanation !== "string") return;
  const { cells, before, after } = evidence;
  const start = before.findIndex((stop, index) => stop !== after[index]);
  if (start < 0) return;
  let end = before.length - 1;
  while (before[end] === after[end]) end--;
  const original = before.slice(start, end + 1).map(stop => cells[stop]);
  const preferred = after.slice(start, end + 1).map(stop => cells[stop]);
  const approach = cells[after[start - 1]];
  const exit = cells[after[end + 1]];
  if (original.some(cell => !cell) || preferred.some(cell => !cell)) return;
  // Area rules use consecutive areas rather than individual stops.
  const areaOrder = (stops: Cell[]) => stops.filter((cell, index) => index === 0 || !sameCell(cell, stops[index - 1]));
  const settings = { id, text: fitSequenceRuleText(proposal.explanation), enabled: true, maxExtraSeconds: 120,
    exampleOrder: stops && after.slice(start, end + 1).map(index => stops[index]?.name?.trim() || "Unnamed stop") };
  const areaRule = approach && exit ? parseConfirmedSequenceRule({
    ...settings, flow: { approach, exit, original: areaOrder(original), preferred: areaOrder(preferred) },
  }) : undefined;
  if (areaRule || !stops || stops.length !== cells.length) return areaRule;
  const keys = stops.map(stopRuleKey);
  return parseConfirmedSequenceRule({
    ...settings, stopOrder: {
      approach: approach ?? null, exit: exit ?? null,
      original: before.slice(start, end + 1).map(stop => keys[stop]),
      preferred: after.slice(start, end + 1).map(stop => keys[stop]),
    },
  });
}

// Rebuild the executable instruction from the captured move at each write.
// Only the explanation can be edited by the driver.
export function matchesCorrection(move: SequenceMove, stops: TodayRouteStop[], moved: string, rule?: ConfirmedSequenceRule) {
  const final = stops.map(stop => stop.id);
  if (!matchesFinalOrder(move, final, moved)) return false;
  return matchesRuleInstruction(move, stops, rule);
}

export function matchesSection(move: SequenceMove, stops: TodayRouteStop[], rule?: ConfirmedSequenceRule) {
  const ids = stops.map(s => s.id);
  if (ids.length < 2 || ids.length > 25 || new Set(ids).size !== ids.length ||
      !sameDeliveryOrder(move.after, ids) || sameDeliveryOrder(move.before, ids) ||
      move.before.length !== ids.length || new Set(move.before).size !== ids.length ||
      move.before.some(id => !ids.includes(id))) return false;
  return matchesRuleInstruction(move, stops, rule);
}

function matchesRuleInstruction(move: SequenceMove, stops: TodayRouteStop[], rule?: ConfirmedSequenceRule) {
  const final = stops.map(stop => stop.id);
  if (!rule) return true; // Reasons only
  const index = (id: string) => final.indexOf(id);
  const expected = draftRouteFlowRule({ explanation: rule.text }, {
    before: move.before.map(index), after: move.after.map(index), cells: stops.map(learningCell),
  }, rule.id, stops);
  return !!expected && sequenceRuleInstruction(expected) === sequenceRuleInstruction(rule) &&
    sameDeliveryOrder(expected.exampleOrder ?? [], rule.exampleOrder ?? []);
}

// Keep the reason tied to the selected move, even without generated prose.
// Compact phrases keep large selections within the stored 300-character limit.
const moveBenefits: Record<RouteCorrectionReason, [string, string]> = {
  "road-flow": ["keep the drive between deliveries flowing smoothly", "improve road flow"],
  "next-stop-setup": ["make it easier to leave the previous stop or approach the next one", "ease access between stops"],
  "right-turn": ["make it easier to enter or leave the stop with a right turn", "favor right turns"],
  "trailer-access": ["reach the freight more easily given how the trailer is loaded", "reach loaded freight"],
  "time-constraint": ["meet the timing requirements for this route", "meet timing needs"],
  pickup: ["fit a planned pickup into the route more efficiently", "fit in a pickup"],
  "pickup-space": ["free up trailer space before a pickup", "make room for pickups"],
  "customer-specific": ["accommodate the customer’s delivery needs", "meet customer needs"],
  "vehicle-positioning": ["position the truck for easier backing or maneuvering at this delivery", "ease backing or maneuvering here"],
  other: ["account for a reason outside the listed choices", "cover an unlisted need"],
};

export function correctionExplanation(reasons: readonly RouteCorrectionReason[]) {
  const unique = [...new Set(reasons)];
  const sentence = (compact: boolean) => {
    const parts = unique.map(reason => moveBenefits[reason][compact ? 1 : 0]);
    const last = parts.pop();
    const lead = parts.length ? parts.join(", ") + (parts.length > 1 ? ", and " : " and ") : "";
    return last ? `Use this order to ${lead}${last}.` : "";
  };
  const full = sentence(false);
  return full.length < 300 ? full : sentence(true);
}

// If generated prose leaves out a selected reason, use the complete local wording.
const reasonTerms: Record<RouteCorrectionReason, RegExp> = {
  "road-flow": /flow|backtrack|driv|detour|travel/i,
  "next-stop-setup": /previous|next|approach|exit|leav/i,
  "right-turn": /right[- ]turn|turn right/i,
  "trailer-access": /freight|load|pallet/i,
  "time-constraint": /tim|deadline|appointment|hours/i,
  pickup: /pick[- ]?up/i,
  "pickup-space": /room|space|capacity/i,
  "customer-specific": /customer|recipient|consignee/i,
  "vehicle-positioning": /backing|maneuver/i,
  other: /unlisted|unspecified/i,
};

const mentionsStopNumber = /\bstops?\s*(?:(?:no\.?|numbers?)\s*|#\s*)?(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\b|\b\d+(?:st|nd|rd|th)\s+stop\b/i;

// Wording is optional. The actual preference always comes from the driver's
// scoped move and must pass the same validation before the driver can save it.
export function draftCorrectionRule(
  proposal: unknown,
  evidence: { cells: Cell[]; before: number[]; after: number[]; moved: number; reasons: RouteCorrectionReason[] },
  id: string,
  stops: TodayRouteStop[],
) {
  const { before, after, moved, reasons, cells } = evidence;
  const validOrder = (order: number[]) => order.length === stops.length &&
    new Set(order).size === stops.length && order.every(i => Number.isInteger(i) && i >= 0 && i < stops.length);
  if (stops.length < 2 || stops.length > 25 || cells.length !== stops.length ||
      !validOrder(before) || !validOrder(after) || before.indexOf(moved) === after.indexOf(moved) ||
      !reasons.length || reasons.some(reason => !Object.hasOwn(routeCorrectionReasons, reason))) return;
  const generated = draftRouteFlowRule(proposal, evidence, id, stops);
  if (generated) {
    // A single reason has an exact explanation. Positioning never implies a
    // maneuver at a neighboring stop, even in a multi-reason draft.
    const text = generated.text;
    const useGenerated = reasons.length > 1 && !reasons.includes("vehicle-positioning") &&
      reasons.every(reason => reasonTerms[reason].test(text)) &&
      !mentionsStopNumber.test(text) && /[.!?]$/.test(text) && !text.includes(" · ") &&
      (reasons.includes("next-stop-setup") || !/\b(previous|next) (stop|delivery)\b/i.test(text));
    return useGenerated ? generated : { ...generated, text: correctionExplanation(reasons) };
  }
  // Don't turn a missed appointment or today's pickup into a recurring rule.
  if (!reasons.every(reason => ["road-flow", "right-turn", "next-stop-setup",
    "vehicle-positioning", "trailer-access"].includes(reason))) return;
  const explanation = correctionExplanation(reasons);
  return draftRouteFlowRule({ explanation }, evidence, id, stops);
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

type Explain = (reason: string) => void;

function applyRouteFlow(order: TodayRouteStop[], cells: Map<string, Cell>, flow: RouteFlow, explain?: Explain) {
  let approach = order.findIndex(stop => sameCell(cells.get(stop.id)!, flow.approach));
  const exit = order.findIndex(stop => sameCell(cells.get(stop.id)!, flow.exit));
  if (approach < 0 || exit <= approach + 1) {
    explain?.(approach < 0 ? "Approach area missing" : exit < 0 ? "Exit area missing" : "Approach and exit do not bracket the stops");
    return;
  }
  while (approach + 1 < exit && sameCell(cells.get(order[approach + 1].id)!, flow.approach)) approach++;
  if (exit <= approach + 1) {
    explain?.("No stops between approach and exit");
    return;
  }
  const between = order.slice(approach + 1, exit);
  const routeAreas = between.map(stop => cells.get(stop.id)!);
  const grouped = routeAreas.filter((cell, index) => index === 0 || !sameCell(cell, routeAreas[index - 1]));
  if (grouped.length !== flow.preferred.length ||
      !flow.preferred.every(cell => grouped.some(area => sameCell(cell, area)))) {
    explain?.("Different areas between approach and exit");
    return;
  }
  if (grouped.every((cell, index) => sameCell(cell, flow.preferred[index]))) {
    explain?.("Matched · already in preferred order before shared rules");
    return;
  }
  return [
    ...order.slice(0, approach + 1),
    ...flow.preferred.flatMap(cell => between.filter(stop => sameCell(cells.get(stop.id)!, cell))),
    ...order.slice(exit),
  ];
}

function applyStopOrder(order: TodayRouteStop[], rule: StopOrder) {
  const keys = order.map(stopRuleKey);
  if (rule.original.some(key => keys.indexOf(key) !== keys.lastIndexOf(key))) return;
  const start = keys.indexOf(rule.original[0]);
  const end = start + rule.original.length;
  if (start < 0 || !rule.original.every((key, index) => keys[start + index] === key)) return;
  const approachMatches = rule.approach === null ? start === 0
    : start > 0 && sameCell(learningCell(order[start - 1]), rule.approach);
  const exitMatches = rule.exit === null ? end === order.length
    : end < order.length && sameCell(learningCell(order[end]), rule.exit);
  if (!approachMatches || !exitMatches) return;
  return [
    ...order.slice(0, start),
    ...rule.preferred.map(key => order[keys.indexOf(key)]),
    ...order.slice(end),
  ];
}

export function applyConfirmedSequenceRule(
  order: TodayRouteStop[],
  rules: readonly ConfirmedSequenceRule[],
  fixedFirst: string | undefined,
  fixedLast: string | undefined,
  withinBudget: (candidate: TodayRouteStop[], seconds: number) => boolean,
  trace?: (index: number, reason: string, candidate?: TodayRouteStop[]) => void,
) {
  const cells = new Map(order.map(stop => [stop.id, learningCell(stop)]));
  for (const [index, rule] of rules.entries()) {
    if (!rule.enabled) {
      trace?.(index, "Disabled");
      continue;
    }
    let candidate: TodayRouteStop[] | undefined;
    if ("flow" in rule) {
      candidate = applyRouteFlow(order, cells, rule.flow, trace && (reason => trace(index, reason)));
    } else if ("stopOrder" in rule) {
      candidate = applyStopOrder(order, rule.stopOrder);
      if (!candidate) trace?.(index, "Exact stops, order or neighboring areas do not match");
    } else {
      const earlier = order.filter(stop => sameCell(cells.get(stop.id)!, rule.earlier));
      const later = order.findIndex(stop => sameCell(cells.get(stop.id)!, rule.later));
      const entry = order.findIndex(stop => sameCell(cells.get(stop.id)!, rule.entry));
      if (!earlier.length || entry < 0 || later <= entry || order.indexOf(earlier[0]) <= entry) {
        trace?.(index, "Entry or delivery areas do not match");
        continue;
      }
      const move = new Set(earlier.filter(stop => order.indexOf(stop) > later).map(stop => stop.id));
      if (!move.size) {
        trace?.(index, "Matched · already in preferred order before shared rules");
        continue;
      }
      candidate = order.flatMap((stop, position) => position === later
        ? [...earlier.filter(item => move.has(item.id)), stop]
        : move.has(stop.id) ? [] : [stop]);
    }
    if (!candidate) continue;
    if ((fixedFirst && candidate[0].id !== fixedFirst) || (fixedLast && candidate.at(-1)?.id !== fixedLast)) {
      trace?.(index, "Matched · conflicts with first or last delivery");
      continue;
    }
    const accepted = withinBudget(candidate, rule.maxExtraSeconds);
    trace?.(index, accepted ? "Matched · applied" : "Matched · rejected", candidate);
    if (accepted) return { order: candidate, rule };
  }
  return { order };
}

export function sequenceRuleInstruction(rule: ConfirmedSequenceRule) {
  if ("flow" in rule) {
    const { approach, exit, original, preferred } = rule.flow;
    return JSON.stringify(["flow", approach, exit, original, preferred]);
  }
  if ("stopOrder" in rule) {
    const { approach, exit, original, preferred } = rule.stopOrder;
    return JSON.stringify(["stopOrder", approach, exit, original, preferred]);
  }
  return JSON.stringify(["area", rule.entry, rule.earlier, rule.later]);
}
