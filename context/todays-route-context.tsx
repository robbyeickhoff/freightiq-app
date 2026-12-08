import {
  createContext,
  type PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  hasRouteCorrection, sameDeliveryOrder, updateRouteCorrection, type RouteCorrectionReason,
} from "@/utils/route-correction-evidence";
import { routeLearningPilotEnabled } from "@/utils/route-learning-pilot";
import { archiveCorrectionReview } from "@/utils/route-correction-review";
import { clearManifestDraft } from "@/utils/manifest-storage";
import { supabase } from "@/utils/supabase";
import { stopRouteDrivingAlerts } from "@/utils/operations-driving-alerts";
import {
  addRouteStop,
  appendManifestStops,
  replaceManifestStops,
  arriveAtRouteStop,
  startRouteExecution,
  navigateToRouteStop,
  skipActiveRouteStop,
  carryRouteForward,
  clearStoredTodayRoute,
  emptyTodayRoute,
  endRouteExecution,
  isRouteStale,
  moveUpcomingStop,
  readStoredTodayRoute,
  refreshRouteStopSnapshots,
  removeRouteStop,
  reorderUpcomingStops,
  setRouteStopCompleted,
  writeStoredTodayRoute,
  type AddRouteStopResult,
  type RouteStopInput,
  type RouteArrivalSource,
  type TodayRoute,
  type TodayRouteStop,
} from "@/utils/todays-route";

type TodayRouteContextValue = {
  startExecution: () => Promise<void>;
  endExecution: () => Promise<void>;
  navigateToStop: (stop: RouteStopInput) => Promise<void>;
  arrive: (stopId: string, source?: RouteArrivalSource) => Promise<void>;
  skipActiveStop: () => Promise<void>;
  addManifest: (stops: RouteStopInput[], expectedUserId: string, replacement?: { expectedUpdatedAt: string }) => Promise<{ added: number; duplicates: number }>;
  addStop: (stop: RouteStopInput) => Promise<AddRouteStopResult["status"] | "signed_out" | "stale">;
  carryForward: () => Promise<void>;
  clearRoute: () => Promise<void>;
  completeStop: (stopId: string, completed: boolean) => Promise<void>;
  isReady: boolean;
  isStale: boolean;
  moveStop: (stopId: string, offset: -1 | 1) => Promise<void>;
  removeStop: (stopId: string) => Promise<void>;
  refreshStops: (stops: RouteStopInput[]) => Promise<void>;
  reorderStops: (stops: TodayRouteStop[], suggestedFrom?: string[]) => Promise<void>;
  saveCorrectionReason: (chosenIds: string[], reasons: RouteCorrectionReason[], scope?: "personal") => Promise<void>;
  route: TodayRoute;
  startFresh: () => Promise<void>;
  userId: string | null;
};

const TodayRouteContext = createContext<TodayRouteContextValue | null>(null);

export function TodayRouteProvider({ children }: PropsWithChildren) {
  const [route, setRoute] = useState<TodayRoute>(() => emptyTodayRoute());
  const [userId, setUserId] = useState<string | null>(null);
  const [isReady, setIsReady] = useState(false);
  const routeRef = useRef(route);
  const userIdRef = useRef<string | null>(null);
  const loadIdRef = useRef(0);
  const pendingWrite = useRef<Promise<unknown>>(Promise.resolve());
  const loadedRef = useRef(false);

  const enqueue = useCallback(<T,>(action: () => Promise<T>): Promise<T> => {
    const user = userIdRef.current;
    const generation = loadIdRef.current;
    const next = pendingWrite.current
      .catch(() => undefined)
      .then(() => {
        if (
          !loadedRef.current ||
          !user ||
          user !== userIdRef.current ||
          generation !== loadIdRef.current
        )
          throw new Error("Route account changed. Please try again.");
        return action();
      });
    pendingWrite.current = next;
    return next;
  }, []);

  const applyLoadedUser = useCallback(async (nextUserId: string | null) => {
    const oldUserId = userIdRef.current;
    const loadId = ++loadIdRef.current;
    setIsReady(false);
    loadedRef.current = false;
    userIdRef.current = nextUserId;
    setUserId(nextUserId);

    try {
      if (oldUserId && oldUserId !== nextUserId) await clearManifestDraft(oldUserId);
      const nextRoute = nextUserId ? await readStoredTodayRoute(nextUserId) : emptyTodayRoute();
      if (loadId !== loadIdRef.current) return;
      routeRef.current = nextRoute;
      setRoute(nextRoute);
    } finally {
      if (loadId === loadIdRef.current) {
        loadedRef.current = true;
        setIsReady(true);
      }
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (mounted) void applyLoadedUser(data.session?.user.id ?? null);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUserId = session?.user.id ?? null;
      if (nextUserId !== userIdRef.current) void applyLoadedUser(nextUserId);
    });
    return () => {
      mounted = false;
      data.subscription.unsubscribe();
    };
  }, [applyLoadedUser]);

  const persist = useCallback(async (nextRoute: TodayRoute) => {
    const generation = loadIdRef.current;
    const activeUserId = userIdRef.current;
    if (!activeUserId) throw new Error("Sign in to manage Today's Route.");
    const hadUpcomingStops = routeRef.current.stops.some((stop) => stop.status === "upcoming");
    const hadStops = routeRef.current.stops.length > 0;
    await writeStoredTodayRoute(activeUserId, nextRoute);
    if (activeUserId !== userIdRef.current || generation !== loadIdRef.current) return;
    routeRef.current = nextRoute;
    setRoute(nextRoute);
    if (
      hadStops &&
      (nextRoute.stops.length === 0 ||
        (hadUpcomingStops && nextRoute.stops.every((stop) => stop.status === "completed")))
    )
      await stopRouteDrivingAlerts(activeUserId);
  }, []);

  const addStop = useCallback(
    async (stop: RouteStopInput) => {
      if (!userIdRef.current) return "signed_out" as const;
      if (isRouteStale(routeRef.current)) return "stale" as const;
      return enqueue(async () => {
        if (isRouteStale(routeRef.current)) return "stale" as const;
        const result = addRouteStop(routeRef.current, stop);
        if (result.status === "added") await persist(result.route);
        return result.status;
      });
    },
    [enqueue, persist],
  );

  const addManifest = useCallback(async (stops: RouteStopInput[], expectedUserId: string, replacement?: { expectedUpdatedAt: string }) => {
    if (userIdRef.current !== expectedUserId) throw new Error("Route account changed. Please try again.");
    return enqueue(async () => {
      if (userIdRef.current !== expectedUserId) throw new Error("Route account changed. Please try again.");
      const result = replacement
        ? replaceManifestStops(routeRef.current, stops, replacement.expectedUpdatedAt)
        : appendManifestStops(routeRef.current, stops);
      if (result.route !== routeRef.current) await persist(result.route);
      if (userIdRef.current !== expectedUserId) throw new Error("Route account changed. Please try again.");
      return { added: result.added, duplicates: result.duplicates };
    });
  }, [enqueue, persist]);

  const carryForward = useCallback(
    async () => enqueue(() => persist(carryRouteForward(routeRef.current))),
    [enqueue, persist],
  );
  const startFresh = useCallback(
    async () => enqueue(() => persist(emptyTodayRoute())),
    [enqueue, persist],
  );
  const clearRoute = useCallback(
    async () =>
      enqueue(async () => {
        const activeUserId = userIdRef.current;
        if (!activeUserId) return;
        await clearStoredTodayRoute(activeUserId);
        if (activeUserId !== userIdRef.current) return;
        const nextRoute = emptyTodayRoute();
        routeRef.current = nextRoute;
        setRoute(nextRoute);
        await stopRouteDrivingAlerts(activeUserId);
      }),
    [enqueue],
  );
  const completeStop = useCallback(
    async (stopId: string, completed: boolean) =>
      enqueue(() => persist(setRouteStopCompleted(routeRef.current, stopId, completed))),
    [enqueue, persist],
  );
  const removeStop = useCallback(
    async (stopId: string) => enqueue(() => persist(removeRouteStop(routeRef.current, stopId))),
    [enqueue, persist],
  );
  const persistReorder = useCallback(async (before: TodayRoute, after: TodayRoute, suggestedFrom?: string[]) => {
    if (after === before) {
      if (suggestedFrom) throw new Error("The route changed. Preview a new suggestion.");
      return;
    }
    if (!__DEV__ && !routeLearningPilotEnabled) return persist(after);
    const beforeIds = before.stops.filter(stop => stop.status === "upcoming").map(stop => stop.id);
    const afterIds = after.stops.filter(stop => stop.status === "upcoming").map(stop => stop.id);
    if (suggestedFrom && !sameDeliveryOrder(suggestedFrom, beforeIds)) {
      throw new Error("The route changed. Preview a new suggestion.");
    }
    const evidence = suggestedFrom
      ? { suggestedIds: afterIds, chosenIds: afterIds, reason: null }
      : updateRouteCorrection(before.correctionEvidence, beforeIds, afterIds);
    await persist(evidence ? { ...after, correctionEvidence: evidence } : after);
  }, [persist]);

  const moveStop = useCallback(
    async (stopId: string, offset: -1 | 1) =>
      enqueue(() => persistReorder(routeRef.current, moveUpcomingStop(routeRef.current, stopId, offset))),
    [enqueue, persistReorder],
  );
  const reorderStops = useCallback(
    async (stops: TodayRouteStop[], suggestedFrom?: string[]) =>
      enqueue(() => persistReorder(routeRef.current, reorderUpcomingStops(routeRef.current, stops), suggestedFrom)),
    [enqueue, persistReorder],
  );
  const saveCorrectionReason = useCallback(
    async (chosenIds: string[], reasons: RouteCorrectionReason[], scope?: "personal") =>
      enqueue(async () => {
        const current = routeRef.current;
        const evidence = current.correctionEvidence;
        if ((!__DEV__ && !routeLearningPilotEnabled) || !evidence || !hasRouteCorrection(evidence) ||
            !sameDeliveryOrder(evidence.chosenIds, chosenIds) ||
            !sameDeliveryOrder(chosenIds, current.stops.filter(stop => stop.status === "upcoming").map(stop => stop.id))) {
          throw new Error("The route changed. Review the current order.");
        }
        const userId = userIdRef.current;
        if (!userId) throw new Error("Sign in to save your correction.");
        const [reason, ...additionalReasons] = [...new Set(reasons)];
        if (!reason) throw new Error("Select a correction reason.");
        const correctionEvidence = { ...evidence, reason, additionalReasons };
        await archiveCorrectionReview(userId, {
          ...correctionEvidence,
          scope,
          routeKey: `${current.date}:${current.createdAt}`,
          recordedAt: new Date().toISOString(),
          stops: current.stops.filter(stop => chosenIds.includes(stop.id)).map(({ id, address, lat, lng }) =>
            ({ id, address, lat, lng })),
        });
        if (userId !== userIdRef.current) throw new Error("Route account changed. Please try again.");
        await persist({ ...current, correctionEvidence });
      }),
    [enqueue, persist],
  );
  const refreshStops = useCallback(
    async (stops: RouteStopInput[]) =>
      enqueue(async () => {
        const nextRoute = refreshRouteStopSnapshots(routeRef.current, stops);
        if (nextRoute !== routeRef.current) await persist(nextRoute);
      }),
    [enqueue, persist],
  );

  const navigateToStop = useCallback(
    async (stop: RouteStopInput) => enqueue(async () => {
      if (isRouteStale(routeRef.current)) throw new Error("Keep or replace the earlier route first.");
      await persist(navigateToRouteStop(routeRef.current, stop));
    }),
    [enqueue, persist],
  );

  const startExecution = useCallback(
    async () =>
      enqueue(async () => {
        if (isRouteStale(routeRef.current))
          throw new Error("Keep or replace the earlier route first.");
        await persist(startRouteExecution(routeRef.current));
      }),
    [enqueue, persist],
  );
  const endExecution = useCallback(
    async () => enqueue(async () => {
      const next = endRouteExecution(routeRef.current);
      if (next !== routeRef.current) await persist(next);
    }),
    [enqueue, persist],
  );

  const arrive = useCallback(
    async (stopId: string, source: RouteArrivalSource = "driver") =>
      enqueue(() => persist(arriveAtRouteStop(routeRef.current, stopId, source))),
    [enqueue, persist],
  );
  const skipActiveStop = useCallback(
    async () => enqueue(() => persist(skipActiveRouteStop(routeRef.current))),
    [enqueue, persist],
  );

  const value = useMemo<TodayRouteContextValue>(
    () => ({
      startExecution,
      endExecution,
      navigateToStop,
      arrive,
      skipActiveStop,
      addStop,
      addManifest,
      carryForward,
      clearRoute,
      completeStop,
      isReady,
      isStale: isRouteStale(route),
      moveStop,
      removeStop,
      refreshStops,
      reorderStops,
      saveCorrectionReason,
      route,
      startFresh,
      userId,
    }),
    [
      startExecution,
      endExecution,
      navigateToStop,
      arrive,
      skipActiveStop,
      addStop,
      addManifest,
      carryForward,
      clearRoute,
      completeStop,
      isReady,
      moveStop,
      removeStop,
      refreshStops,
      reorderStops,
      saveCorrectionReason,
      route,
      startFresh,
      userId,
    ],
  );

  return <TodayRouteContext.Provider value={value}>{children}</TodayRouteContext.Provider>;
}

export function useTodayRoute() {
  const context = useContext(TodayRouteContext);
  if (!context) throw new Error("useTodayRoute must be used within TodayRouteProvider");
  return context;
}
