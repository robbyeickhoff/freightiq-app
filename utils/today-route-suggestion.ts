import { applyPersonalRoutePreferences } from "./personal-route-preferences";
import { sameDeliveryOrder, type RouteCorrectionEvidence } from "./route-correction-evidence";
import { readOrToolsOrders } from "./ortools-route-sequence";
import { exactRouteOrder } from "./exact-route-order";
import { compareSharedSequences } from "./shared-route-sequence";
import { searchYardAddresses, type YardLocation } from "./home-base-yard";
import { inLearningBounds, learningRoadGroup, type ScopedRoadPreference } from "./route-learning-scope";
import type { TodayRouteStop } from "./todays-route";

export const MAX_SUGGESTION_STOPS = 25;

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
) {
  const token = process.env.EXPO_PUBLIC_MAPBOX_TOKEN?.trim();
  const selectedFirstId = activeStopId ?? firstStopId;
  const fixedFirst = selectedFirstId
    ? stops.find(stop => stop.id === selectedFirstId)
    : startAddress ? undefined : stops[0];
  if (!token || (!fixedFirst && (selectedFirstId || !startAddress)) ||
      stops.length < 3 || stops.length > MAX_SUGGESTION_STOPS) {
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
    const response = await fetch(
      `https://api.mapbox.com/directions-matrix/v1/mapbox/driving/${coordinates}?${query}`,
      { signal: requestSignal },
    );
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
  function curbCost(from: string, to: string) {
    const seconds = travelSeconds(from, to);
    const curbSeconds = curb?.durations?.[indices.get(from)!]?.[indices.get(to)!];
    return typeof curbSeconds === "number" && Number.isFinite(curbSeconds) && Number.isFinite(seconds)
      ? seconds + Math.min(20, Math.max(0, curbSeconds - seconds))
      : seconds;
  }
  const solverOrders = await readOrToolsOrders(sequencingStartId, movableIds, finishId,
    travelSeconds, curb?.durations ? curbCost : undefined, signal, solverAccessToken);
  const roadOrder = solverOrders?.road ?? findOrder(travelSeconds);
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
  const fastest = roadOrder.seconds < originalSeconds - 0.01 ? proposedOrder : originalOrder;
  function scoreOrder(order: TodayRouteStop[], cost: typeof travelSeconds) {
    const ids = [...order.filter(stop => stop.id !== fixedFirst?.id).map(stop => stop.id),
      ...(yardFinish ? [yardFinish.id] : [])];
    return ids.reduce((sum, id, index) => sum + cost(ids[index - 1] ?? sequencingStartId, id), 0);
  }
  // Curbside routing gives a road-based signal for easier turns. Cap each penalty
  // and the total drive-time tradeoff so it can only influence a close decision.
  const curbOrder = curb?.durations ? solverOrders?.curbside ?? findOrder(curbCost) : undefined;
  const curbCandidate = curbOrder
    ? [...fixedPrefix, ...curbOrder.ids.map(id => deliveryById.get(id)!), ...fixedSuffix]
    : fastest;
  const preferredCurbside = scoreOrder(curbCandidate, travelSeconds) <= scoreOrder(fastest, travelSeconds) + 60 &&
    scoreOrder(curbCandidate, curbCost) < scoreOrder(fastest, curbCost) - 0.01;
  const baseline = preferredCurbside ? curbCandidate : fastest;
  // Evaluate each matching preference against the proposed order, while keeping
  // its detour limit relative to the fastest road-time order.
  // Apply at most one, so independently reviewed rules cannot stack detours.
  const guidance = !activeStopId && fixedFirst ? preferences
    .filter(rule => inLearningBounds(fixedFirst, rule.entryBounds))
    .map(rule => ({ rule, result: compareSharedSequences({
      stops: movable.map((stop) => ({ id: stop.id, roadKey: learningRoadGroup(stop, rule) })),
      startId: sequencingStartId,
      finishId,
      areaKey: rule.areaKey,
      direction: rule.direction,
      baselineIds: baseline.filter(stop => stop.id !== fixedFirst.id && stop.id !== lastStop?.id).map(stop => stop.id),
      travelSeconds,
    }, [rule]) }))
    .filter(({ rule, result }) => result.appliedPreferences.length > 0 &&
      result.proposedSeconds <= scoreOrder(fastest, travelSeconds) + rule.maxExtraSeconds)
    .map(({ result }) => result)
    .sort((first, second) => first.proposedSeconds - second.proposedSeconds ||
      first.appliedPreferences[0].id.localeCompare(second.appliedPreferences[0].id))[0] : undefined;
  const appliedPreferences = guidance?.appliedPreferences ?? [];
  const sharedOrder = guidance
    ? [...fixedPrefix, ...guidance.proposedIds.map(id => deliveryById.get(id)!), ...fixedSuffix]
    : baseline;
  const sharedIds = sharedOrder.map(stop => stop.id);
  const personalIds = guidance ? sharedIds : applyPersonalRoutePreferences(
    sharedIds, personalPreferences, fixedFirst?.id, lastStop?.id,
    ids => scoreOrder(ids.map(id => deliveryById.get(id)!), travelSeconds) <= scoreOrder(fastest, travelSeconds) + 120,
  );
  const usedPersonalPreference = !sameDeliveryOrder(personalIds, sharedIds);
  const order = usedPersonalPreference ? personalIds.map(id => deliveryById.get(id)!) : sharedOrder;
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
    preferredCurbside: preferredCurbside && !guidance && !usedPersonalPreference,
    usedPersonalPreference,
    appliedPreferences,
    startLabel: startYard?.label ?? fixedFirst?.name,
    startsAtDelivery: !startYard,
    firstDeliveryLabel: fixedFirst?.name,
    finishLabel: finishYard?.label ?? lastStop?.name,
  };
}
