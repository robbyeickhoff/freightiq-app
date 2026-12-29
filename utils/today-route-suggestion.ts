import { roadRequest } from "./cost-observation";
import { NORTH_AVENUE_ACCESS, northAvenuePreference } from "./north-avenue-access";
import { FRUITA_FLOW, fruitaPreference } from "./fruita-flow";
import { applyPersonalRoutePreferences } from "./personal-route-preferences";
import { sameDeliveryOrder, type RouteCorrectionEvidence } from "./route-correction-evidence";
import { readOrToolsOrders } from "./ortools-route-sequence";
import { exactRouteOrder } from "./exact-route-order";
import { compareSharedSequences } from "./shared-route-sequence";
import { searchYardAddresses, type YardLocation } from "./home-base-yard";
import { calculateRoutePlan } from "./route-plan";
import { inLearningBounds, matchesSharedApproach, learningRoadGroup, type ScopedRoadPreference } from "./route-learning-scope";
import { applyConfirmedSequenceRule, type ConfirmedSequenceRule } from "./confirmed-sequence-rules";
import { localArea, matchesLocalVisit } from "./telluride-local-flow";
import { RIDGWAY_WESTBOUND, ridgwayWestboundGuidance, westboundPreference } from "./ridgway-westbound-guidance";
import { selectReviewedSequence, type SequenceReviewInput } from "./route-sequence-review";
import type { TodayRouteStop } from "./todays-route";

export const MAX_SUGGESTION_STOPS = 25;

const ZONE_NEIGHBOR_SECONDS = 25 * 60;
const ZONE_CROSSING_PENALTY_SECONDS = 6 * 60;

function deliveryZones(ids: string[], travelSeconds: (from: string, to: string) => number) {
  // A delivery joins a zone only when it is close by road to every member.
  // This keeps a string of neighboring stops from merging distant towns.
  const zones: string[][] = [];
  for (const id of [...ids].sort()) {
    const zone = zones.find(members => members.every(member =>
      Math.max(travelSeconds(id, member), travelSeconds(member, id)) <= ZONE_NEIGHBOR_SECONDS,
    ));
    if (zone) zone.push(id);
    else zones.push([id]);
  }
  return new Map(zones.flatMap((zone, index) => zone.map(id => [id, index] as const)));
}

export type RouteSuggestionFinish =
  | { kind: "open" }
  | { kind: "stop"; stopId: string }
  | { kind: "yard"; address: string; location?: YardLocation };

export async function suggestTodayRoute(
  stops: TodayRouteStop[],
  activeStopId: string | null,
  signal: AbortSignal,
  finish: RouteSuggestionFinish = { kind: "open" },
  startAddress?: string,
  firstStopId?: string,
  preferences: readonly ScopedRoadPreference[] = [],
  solverAccessToken?: string,
  personalPreferences: readonly RouteCorrectionEvidence[] = [],
  review?: (input: SequenceReviewInput, signal: AbortSignal) => Promise<unknown>,
  confirmedRules: readonly ConfirmedSequenceRule[] = [],
  diagnosticLines?: string[],
  allowanceKey?: string,
) {
  const token = process.env.EXPO_PUBLIC_MAPBOX_TOKEN?.trim();
  const selectedFirstId = activeStopId ?? firstStopId;
  const fixedFirst = selectedFirstId
    ? stops.find(stop => stop.id === selectedFirstId)
    : startAddress ? undefined : stops[0];
  if (!token || (!fixedFirst && (selectedFirstId || !startAddress)) ||
      stops.length < 2 || stops.length > MAX_SUGGESTION_STOPS) {
    throw new Error("Route suggestion unavailable.");
  }

  async function findYard(address: string) {
    const [location] = await searchYardAddresses(address, signal);
    if (!location) throw new Error("Address not found. Check Home Base or search again.");
    return location;
  }
  const startYard = !activeStopId && startAddress ? await findYard(startAddress) : undefined;
  const start = startYard ? { id: "yard-start", ...startYard } : fixedFirst!;
  const sequencingStartId = fixedFirst?.id ?? start.id;
  const lastStop = finish.kind === "stop" ? stops.find(stop => stop.id === finish.stopId) : undefined;
  if (finish.kind === "stop" && (!lastStop || lastStop.id === fixedFirst?.id)) {
    throw new Error("Choose a delivery other than the fixed first stop.");
  }
  const finishYard = finish.kind === "yard"
    ? finish.location ?? (startYard && finish.address === startAddress ? startYard : await findYard(finish.address))
    : undefined;
  const sharedYard = startYard && finishYard &&
    startYard.lat === finishYard.lat && startYard.lng === finishYard.lng;
  const yardFinish = finishYard ? { id: sharedYard ? start.id : "yard-finish", ...finishYard } : undefined;
  const matrixPoints = [
    ...stops,
    ...(startYard ? [start] : []),
    ...(yardFinish && !sharedYard ? [yardFinish] : []),
  ];
  if (matrixPoints.length > MAX_SUGGESTION_STOPS) {
    throw new Error(`This start and finish support up to ${MAX_SUGGESTION_STOPS - (matrixPoints.length - stops.length)} deliveries.`);
  }
  const indices = new Map(matrixPoints.map((stop, index) => [stop.id, index]));
  if (indices.size !== matrixPoints.length || matrixPoints.some(({ lat, lng }) =>
    !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180,
  )) {
    throw new Error("Route stop locations are unavailable.");
  }

  const coordinates = matrixPoints.map(({ lat, lng }) => `${lng},${lat}`).join(";");
  type RoadMatrix = { durations?: (number | null)[][]; distances?: (number | null)[][] };
  async function readMatrix(annotations: string, requestSignal: AbortSignal, approaches?: string): Promise<RoadMatrix> {
    const query = new URLSearchParams({ access_token: token!, annotations });
    if (approaches) query.set("approaches", approaches);
    const response = await roadRequest(approaches ? "curb_matrix" : "matrix", matrixPoints.length ** 2, () => fetch(
      `https://api.mapbox.com/directions-matrix/v1/mapbox/driving/${coordinates}?${query}`,
      { signal: requestSignal },
    ));
    if (!response.ok) throw new Error("Road travel times are unavailable.");
    return await response.json() as RoadMatrix;
  }
  const curbController = new AbortController();
  const abortCurb = () => curbController.abort();
  signal.addEventListener("abort", abortCurb);
  if (signal.aborted) abortCurb();
  const curbTimeout = setTimeout(abortCurb, 4000);
  const curbRead = readMatrix("duration", curbController.signal, matrixPoints
    .map(point => point.id === "yard-start" || point.id === "yard-finish" ? "unrestricted" : "curb")
    .join(";")).catch(() => undefined);
  let result: RoadMatrix;
  let curb: RoadMatrix | undefined;
  try {
    [result, curb] = await Promise.all([readMatrix("duration,distance", signal), curbRead]);
  } finally {
    clearTimeout(curbTimeout);
    abortCurb();
    signal.removeEventListener("abort", abortCurb);
  }
  function travelSeconds(from: string, to: string) {
    const row = indices.get(from);
    const column = indices.get(to);
    return row === undefined || column === undefined ? Infinity : result.durations?.[row]?.[column] ?? Infinity;
  }

  const finishId = lastStop?.id ?? yardFinish?.id;
  const movable = stops.filter(stop => stop.id !== fixedFirst?.id && stop.id !== lastStop?.id);
  const movableIds = movable.map(stop => stop.id);
  function findOrder(cost: typeof travelSeconds) {
    const exact = exactRouteOrder(movableIds, sequencingStartId, finishId, cost);
    if (exact) return { ...exact, exact: true };
    const { proposedIds, proposedSeconds } = compareSharedSequences({
      stops: movableIds.map(id => ({ id, roadKey: "" })),
      startId: sequencingStartId,
      finishId,
      areaKey: "",
      travelSeconds: cost,
    }, []);
    return { ids: proposedIds, seconds: proposedSeconds, exact: false };
  }
  const zones = deliveryZones(stops.map(stop => stop.id), travelSeconds);
  function zoneCrossing(from: string, to: string) {
    return Number(zones.has(from) && zones.has(to) && zones.get(from) !== zones.get(to));
  }
  function roadCost(from: string, to: string) {
    return travelSeconds(from, to) + ZONE_CROSSING_PENALTY_SECONDS * zoneCrossing(from, to);
  }

  function curbCost(from: string, to: string) {
    const seconds = travelSeconds(from, to);
    const curbSeconds = curb?.durations?.[indices.get(from)!]?.[indices.get(to)!];
    return typeof curbSeconds === "number" && Number.isFinite(curbSeconds) && Number.isFinite(seconds)
      ? roadCost(from, to) + Math.min(20, Math.max(0, curbSeconds - seconds))
      : roadCost(from, to);
  }
  const solverOrders = await readOrToolsOrders(sequencingStartId, movableIds, finishId,
    roadCost, curb?.durations ? curbCost : undefined, signal, solverAccessToken, allowanceKey);
  const roadOrder = solverOrders?.road ?? findOrder(roadCost);
  const fixedPrefix = fixedFirst ? [fixedFirst] : [];
  const fixedSuffix = lastStop ? [lastStop] : [];
  const originalOrder = [...fixedPrefix, ...movable, ...fixedSuffix];
  const originalSeconds = [...movable, ...fixedSuffix].reduce((total, stop, index, order) =>
    total + travelSeconds(order[index - 1]?.id ?? sequencingStartId, stop.id), 0,
  ) + (yardFinish ? travelSeconds(originalOrder[originalOrder.length - 1].id, yardFinish.id) : 0);
  const deliveryById = new Map(stops.map(stop => [stop.id, stop]));
  const proposedOrder = [
    ...fixedPrefix,
    ...roadOrder.ids.map(id => deliveryById.get(id)!),
    ...fixedSuffix,
  ];
  function scoreOrder(order: TodayRouteStop[], cost: typeof travelSeconds) {
    const ids = [...order.filter(stop => stop.id !== fixedFirst?.id).map(stop => stop.id),
      ...(yardFinish ? [yardFinish.id] : [])];
    return ids.reduce((sum, id, index) => sum + cost(ids[index - 1] ?? sequencingStartId, id), 0);
  }
  const fastest = roadOrder.seconds < scoreOrder(originalOrder, roadCost) - 0.01 ? proposedOrder : originalOrder;
  const baselineCrossings = scoreOrder(fastest, zoneCrossing);
  // Curbside routing gives a road-based signal for easier turns. Cap each penalty
  // and the total drive-time tradeoff so it can only influence a close decision.
  const curbOrder = curb?.durations ? solverOrders?.curbside ?? findOrder(curbCost) : undefined;
  const curbCandidate = curbOrder
    ? [...fixedPrefix, ...curbOrder.ids.map(id => deliveryById.get(id)!), ...fixedSuffix]
    : fastest;
  const preferredCurbside = scoreOrder(curbCandidate, zoneCrossing) <= baselineCrossings &&
    scoreOrder(curbCandidate, travelSeconds) <= scoreOrder(fastest, travelSeconds) + 60 &&
    scoreOrder(curbCandidate, curbCost) < scoreOrder(fastest, curbCost) - 0.01;
  const baseline = preferredCurbside ? curbCandidate : fastest;
  // Temporary Dev-only trace. Use the same baseline and matrix as the actual checks.
  const trace = typeof __DEV__ !== "undefined" && __DEV__ ? diagnosticLines : undefined;
  if (activeStopId) trace?.push("Active stop · saved rules skipped");
  else if (!confirmedRules.length && !trace?.length) trace?.push("No saved rules on this device");
  function recordDecision(index: number, reason: string, candidate?: TodayRouteStop[]) {
    let line = `Rule ${index + 1} · ${reason}`;
    if (candidate) {
      const crossings = scoreOrder(candidate, zoneCrossing);
      const seconds = scoreOrder(candidate, travelSeconds);
      const base = scoreOrder(fastest, travelSeconds);
      const cap = confirmedRules[index].maxExtraSeconds;
      const delta = seconds - base;
      line += `\nTime ${Number.isFinite(delta) ? (delta > 0 ? "+" : "") + Number(delta.toFixed(2)) + "s" : "unavailable"} (limit +${cap}s) · ${seconds <= base + cap ? "pass" : "blocked"}`;
      line += `\nZone crossings ${baselineCrossings} → ${crossings} · ${crossings <= baselineCrossings ? "pass" : "blocked"}`;
    }
    trace?.push(line);
  }
  const confirmed = !activeStopId
    ? applyConfirmedSequenceRule(baseline, confirmedRules, fixedFirst?.id, lastStop?.id, (candidate, cap) =>
      scoreOrder(candidate, zoneCrossing) <= baselineCrossings &&
      scoreOrder(candidate, travelSeconds) <= scoreOrder(fastest, travelSeconds) + cap,
      trace ? recordDecision : undefined)
    : { order: baseline };
  if (trace && confirmed.rule && confirmed.rule !== confirmedRules.at(-1)) {
    trace.push("Remaining rules skipped after first accepted rule");
  }
  const ordinaryFlow = (rule: ScopedRoadPreference) =>
    rule.id !== RIDGWAY_WESTBOUND && rule.id !== FRUITA_FLOW && rule.id !== NORTH_AVENUE_ACCESS && !localArea(rule.id);
  const ordinaryPreferences = preferences.filter(ordinaryFlow);
  async function matchApproaches() {
    const origin = fixedFirst ?? start;
    const stopsAhead = fixedFirst ? baseline.slice(1) : baseline;
    const paths = new Map<number, ReturnType<typeof calculateRoutePlan>>();
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal.addEventListener("abort", abort);
    const timeout = setTimeout(abort, 2500);
    try {
      const matched = await Promise.all(ordinaryPreferences.map(async rule => {
        if (matchesSharedApproach(origin, baseline, rule, (from, to) =>
          result.distances?.[indices.get(from)!]?.[indices.get(to)!])) return true;

        // A driver can pass through an entry area without delivering there.
        // Only inspect the inbound road up to the first affected delivery.
        if (signal.aborted || learningRoadGroup(origin, rule)) return false;
        const groups = new Set(movable.map(stop => learningRoadGroup(stop, rule)).filter(Boolean));
        if (groups.size < 2) return false;
        const end = stopsAhead.findIndex(stop => learningRoadGroup(stop, rule));
        if (end < 0) return false;
        let path = paths.get(end);
        if (!path) {
          path = calculateRoutePlan({ latitude: origin.lat, longitude: origin.lng },
            stopsAhead.slice(0, end + 1), token!, controller.signal);
          paths.set(end, path);
        }
        const plan = await path.catch(() => undefined);
        return !!plan?.coordinates.some(({ latitude, longitude }) =>
          inLearningBounds({ lat: latitude, lng: longitude }, rule.entryBounds));
      }));
      return ordinaryPreferences.filter((_, i) => matched[i]);
    } finally {
      clearTimeout(timeout);
      signal.removeEventListener("abort", abort);
    }
  }
  // Each adjustment starts from the accepted order. Its budget always starts
  // from the original road solution, including the final automated review.
  const matchingPreferences: ScopedRoadPreference[] = [];
  const appliedPreferences: { id: string; explanation: string }[] = [];
  const protectedOrders: Map<string, number>[] = [];
  const roadSeconds = scoreOrder(fastest, travelSeconds);
  let allowance = 120;
  let crossings = baselineCrossings;
  let sharedOrder = confirmed.order;

  function preservesOrder(stops: readonly { id: string }[], ranks: Map<string, number>) {
    let last = -1;
    for (const stop of stops) {
      const rank = ranks.get(stop.id);
      if (rank === undefined) continue;
      if (rank < last) return false;
      last = rank;
    }
    return true;
  }

  function applyFlow(rule: ScopedRoadPreference) {
    if (matchingPreferences.some(previous => previous.id === rule.id)) return;
    matchingPreferences.push(rule);
    const groups = rule.orderedRoads ?? [rule.firstRoad, rule.secondRoad];
    const stops = movable.map(stop => ({ id: stop.id, roadKey: learningRoadGroup(stop, rule) }));
    const ranks = new Map<string, number>();
    for (const stop of stops) {
      const rank = groups.indexOf(stop.roadKey);
      if (rank >= 0) ranks.set(stop.id, rank);
    }
    if (new Set(ranks.values()).size < 2) return;
    if (preservesOrder(sharedOrder, ranks)) {
      // Already correct. Protect it without claiming it changed the route.
      protectedOrders.push(ranks);
      return;
    }
    const current = sharedOrder.filter(stop => stop.id !== fixedFirst?.id && stop.id !== lastStop?.id);
    const cap = Math.min(allowance, rule.maxExtraSeconds);
    const crossingLimit = rule.orderedRoads && rule.id === "telluride-from-placerville"
      ? baselineCrossings + 1 : crossings;
    const proposal = compareSharedSequences({
      stops, startId: sequencingStartId, finishId, areaKey: rule.areaKey, direction: rule.direction,
      baselineIds: current.map(stop => stop.id), travelSeconds,
      allowPreferenceOrder: candidate => (ordinaryFlow(rule) ||
        candidate.every((stop, index) => stop.roadKey || stop.id === current[index].id)) &&
        protectedOrders.every(previous => preservesOrder(candidate, previous)) &&
        scoreOrder([...fixedPrefix, ...candidate.map(stop => deliveryById.get(stop.id)!), ...fixedSuffix],
          zoneCrossing) <= crossingLimit,
    }, [rule]);
    if (!proposal.appliedPreferences.length) return;
    const next = [...fixedPrefix, ...proposal.proposedIds.map(id => deliveryById.get(id)!), ...fixedSuffix];
    if (scoreOrder(next, travelSeconds) > roadSeconds + cap) return;
    sharedOrder = next;
    allowance = cap;
    // Only Placerville can add a crossing. A later rule may retain it, never add another.
    crossings = Math.max(baselineCrossings, scoreOrder(next, zoneCrossing));
    protectedOrders.push(ranks);
    appliedPreferences.push(...proposal.appliedPreferences);
  }

  if (!activeStopId && !confirmed.rule) {
    const regional = await matchApproaches();
    regional.sort((a, b) => Number(!a.orderedRoads) - Number(!b.orderedRoads) || a.id.localeCompare(b.id));
    for (const rule of regional) applyFlow(rule);
    const westbound = preferences.find(rule => rule.id === RIDGWAY_WESTBOUND);
    if (westbound) {
      const scoped = westboundPreference(westbound, fixedFirst ?? start, sharedOrder, movable);
      if (scoped) applyFlow(scoped);
    }
    // Check the actual entry to each area after any larger changes.
    const locals = preferences.filter(rule => localArea(rule.id));
    const entry = (rule: ScopedRoadPreference) => sharedOrder.findIndex(stop => learningRoadGroup(stop, rule));
    locals.sort((a, b) => entry(a) - entry(b) || a.id.localeCompare(b.id));
    for (const rule of locals) {
      if (matchesLocalVisit(rule, start, sharedOrder, movable)) applyFlow(rule);
    }
    const fruita = preferences.find(rule => rule.id === FRUITA_FLOW);
    if (fruita && result.distances) {
      const distances = result.distances;
      const limit = roadSeconds + Math.min(allowance, fruita.maxExtraSeconds);
      const scoped = fruitaPreference(fruita, sharedOrder, movable, candidate => {
        if (scoreOrder(candidate, zoneCrossing) > crossings ||
            scoreOrder(candidate, travelSeconds) > limit) return;
        const meters = scoreOrder(candidate, (a, b) => distances[indices.get(a)!]?.[indices.get(b)!] ?? Infinity);
        if (!Number.isFinite(meters)) return;
        const curbPenalty = scoreOrder(candidate, (a, b) => curbCost(a, b) - roadCost(a, b));
        return { meters, curbPenalty };
      });
      if (scoped) applyFlow(scoped);
    }
    // Verify driveway turns against the final neighbors.
    const access = preferences.find(rule => rule.id === NORTH_AVENUE_ACCESS);
    if (access) {
      const limit = roadSeconds + Math.min(allowance, access.maxExtraSeconds);
      const scoped = await northAvenuePreference(access, sharedOrder, movable, startYard, token, signal, candidate => {
        const seconds = scoreOrder(candidate, travelSeconds);
        return seconds <= limit && scoreOrder(candidate, zoneCrossing) <= crossings ? seconds : Infinity;
      });
      if (scoped) applyFlow(scoped);
    }
  }
  const guidance = appliedPreferences.length > 0;
  const sharedIds = sharedOrder.map(stop => stop.id);
  const personalIds = guidance || confirmed.rule ? sharedIds : applyPersonalRoutePreferences(
    sharedIds, personalPreferences, fixedFirst?.id, lastStop?.id,
    ids => {
      const deliveries = ids.map(id => deliveryById.get(id)!);
      return scoreOrder(deliveries, zoneCrossing) <= baselineCrossings &&
        scoreOrder(deliveries, travelSeconds) <= scoreOrder(fastest, travelSeconds) + 120;
    },
  );
  const usedPersonalPreference = !sameDeliveryOrder(personalIds, sharedIds);
  let order = usedPersonalPreference ? personalIds.map(id => deliveryById.get(id)!) : sharedOrder;
  let reviewNote: string | undefined;
  if (review && stops.length >= 3 && !signal.aborted && !usedPersonalPreference && !confirmed.rule) {
    let flowLimit = guidance ? allowance : Infinity;
    const ruleGroups = matchingPreferences.flatMap(rule => {
      const groups = (rule.orderedRoads ?? [rule.firstRoad, rule.secondRoad])
        .map(key => (rule.orderedRoads ? movable : stops)
          .filter(stop => learningRoadGroup(stop, rule) === key)
          .map(stop => indices.get(stop.id)!))
        .filter(group => group.length);
      if (rule.orderedRoads && groups.length > 1) flowLimit = Math.min(flowLimit, rule.maxExtraSeconds);
      return groups.slice(1).map((after, i) => ({ before: groups[i], after }));
    });
    const reviewInput: SequenceReviewInput = {
      baseline: order.map(stop => indices.get(stop.id)!),
      start: indices.get(start.id)!,
      finish: finishId ? indices.get(finishId)! : null,
      pinnedFirst: fixedFirst ? indices.get(fixedFirst.id)! : null,
      pinnedLast: lastStop ? indices.get(lastStop.id)! : null,
      durations: matrixPoints.map((_, i) => matrixPoints.map((__, j) => result.durations?.[i]?.[j] ?? null)),
      distances: matrixPoints.map((_, i) => matrixPoints.map((__, j) => result.distances?.[i]?.[j] ?? null)),
      zones: matrixPoints.map((point, index) => zones.get(point.id) ?? index),
      guidance: [...(!activeStopId ? ridgwayWestboundGuidance(stops, start) : []), ...ruleGroups].slice(0, 25),
    };
    const response = await review(reviewInput, signal).catch(() => undefined);
    const checked = !signal.aborted ? selectReviewedSequence(reviewInput, response) : undefined;
    if (checked) {
      const reviewed = checked.order.map(index => deliveryById.get(matrixPoints[index].id)!);
      // A reviewer cannot stack another allowance on top of a regional flow.
      if (protectedOrders.every(ranks => preservesOrder(reviewed, ranks)) &&
          (!Number.isFinite(flowLimit) || (scoreOrder(reviewed, zoneCrossing) <= crossings &&
          scoreOrder(reviewed, travelSeconds) <= roadSeconds + flowLimit))) {
        order = reviewed;
        reviewNote = checked.note;
      }
    }
  }
  const labels = new Map(stops.map(stop => [stop.id, stop.name]));
  function routeLegs(deliveries: TodayRouteStop[]) {
    const ids = [start.id, ...deliveries.filter(stop => stop.id !== start.id).map(stop => stop.id)];
    if (yardFinish) ids.push(yardFinish.id);
    return ids.slice(1).map((to, index) => {
      const from = ids[index];
      return {
        from: index === 0 && startYard ? "Home Base" : labels.get(from),
        to: yardFinish?.id === to ? "Finish address" : labels.get(to),
        seconds: travelSeconds(from, to),
        meters: result.distances?.[indices.get(from)!]?.[indices.get(to)!] ?? undefined,
      };
    });
  }
  function distanceMeters(legs: ReturnType<typeof routeLegs>) {
    if (legs.some(leg => leg.meters === undefined)) return undefined;
    return legs.reduce((sum, leg) => sum + (leg.meters ?? 0), 0);
  }
  if (trace && !sameDeliveryOrder(baseline.map(stop => stop.id), order.map(stop => stop.id))) {
    if (guidance) trace.push("Shared guidance changed the order after the personal check");
    else if (usedPersonalPreference) trace.push("A previous correction changed the order");
    else if (reviewNote) trace.push("Route review changed the order");
  }
  const legs = routeLegs(order);
  return {
    order,
    originalOrder,
    estimatedSeconds: legs.reduce((sum, leg) => sum + leg.seconds, 0),
    estimatedMeters: distanceMeters(legs),
    originalSeconds: originalSeconds + (start.id === sequencingStartId ? 0 : travelSeconds(start.id, sequencingStartId)),
    originalMeters: distanceMeters(routeLegs(originalOrder)),
    legs,
    exact: roadOrder.exact,
    preferredCurbside: preferredCurbside && !guidance && !usedPersonalPreference && !reviewNote && !confirmed.rule,
    usedPersonalPreference,
    reviewNote,
    confirmedRuleNote: confirmed.rule?.text,
    appliedPreferences,
    startLabel: startYard?.label ?? fixedFirst?.name,
    startsAtDelivery: !startYard,
    firstDeliveryLabel: fixedFirst?.name,
    finishLabel: finishYard?.label ?? lastStop?.name,
  };
}
