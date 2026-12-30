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
import { clearStoredTodayRoute, readStoredTodayRoute, writeStoredTodayRoute } from "@/utils/todays-route-storage";
import { AppState } from "react-native";
import { saveManifestWithAllowance } from "@/utils/mobile-allowance";
import { flushCosts, observeCosts } from "@/utils/mobile-cost-usage";
import { flushFeatureUsage } from "@/utils/mobile-feature-usage";
import { startupRecovery, supabase } from "@/utils/supabase";
import { stopRouteDrivingAlerts } from "@/utils/operations-driving-alerts";
import {
  addRouteStop,
  appendManifestStops,
  replaceManifestStops,
  arriveAtRouteStop,
  startRouteExecution,
  startHomeBasePickup,
  navigateToRouteStop,
  skipActiveRouteStop,
  carryRouteForward,
  emptyTodayRoute,
  endRouteExecution,
  isRouteStale,
  moveUpcomingStop,
  refreshRouteStopSnapshots,
  removeRouteStop,
  reorderUpcomingStops,
  setRouteStopCompleted,
  type AddRouteStopResult,
  type RouteStopInput,
  type RouteArrivalSource,
  type TodayRoute,
  type TodayRouteStop,
} from "@/utils/todays-route";

type TodayRouteContextValue = {
  addHomeBasePickup: (stop: RouteStopInput) => Promise<{ id: string } | "full" | "duplicate">;
  startExecution: () => Promise<void>;
  endExecution: () => Promise<void>;
  navigateToStop: (stop: RouteStopInput) => Promise<void>;
  arrive: (stopId: string, source?: RouteArrivalSource) => Promise<void>;
  skipActiveStop: () => Promise<void>;
  addManifest: (stops: RouteStopInput[], expectedUserId: string, draftId: string, replacement?: { expectedUpdatedAt: string }) => Promise<{ added: number; duplicates: number; updatedAt: string; upcoming: number }>;
  addStop: (stop: RouteStopInput) => Promise<AddRouteStopResult["status"] | "signed_out" | "stale">;
  carryForward: () => Promise<void>;
  clearRoute: (expected?: TodayRoute) => Promise<void>;
  completeStop: (stopId: string, completed: boolean) => Promise<void>;
  isReady: boolean;
  routeLoadFailed: boolean;
  retryRouteLoad: () => void;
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

type RouteAccount = {
  userId: string | null;
  route: TodayRoute;
  loadId: number;
  status: "loading" | "ready" | "failed";
};

export function TodayRouteProvider({ children }: PropsWithChildren) {
  const [{ route, userId, loadId, status }, setAccount] = useState<RouteAccount>(() => ({
    userId: null, route: emptyTodayRoute(), loadId: 0, status: "loading",
  }));
  const isReady = status === "ready";
  const routeRef = useRef(route);
  const userIdRef = useRef<string | null>(null);
  const loadIdRef = useRef(0);
  const pendingWrite = useRef<Promise<unknown>>(Promise.resolve());

  const enqueue = useCallback(<T,>(action: () => Promise<T>): Promise<T> => {
    // Bind even delayed button callbacks to the account that rendered them.
    if (!isReady || !userId || loadId !== loadIdRef.current)
      return Promise.reject(new Error("Route unavailable. Please try again."));
    const next = pendingWrite.current
      .catch(() => undefined)
      .then(() => {
        if (loadId !== loadIdRef.current)
          throw new Error("Route account changed. Please try again.");
        return action();
      });
    pendingWrite.current = next;
    return next;
  }, [isReady, loadId, userId]);

  const applyLoadedUser = useCallback(async (nextUserId: string | null) => {
    const oldUserId = userIdRef.current;
    const generation = ++loadIdRef.current;
    const empty = emptyTodayRoute();
    // Never publish the next identity with the previous driver's stops.
    routeRef.current = empty;
    userIdRef.current = nextUserId;
    const account = { userId: nextUserId, route: empty, loadId: generation };
    setAccount({ ...account, status: nextUserId ? "loading" : "ready" });

    if (oldUserId && oldUserId !== nextUserId) {
      // Cleanup is serialized by manifest storage. Never delay a route load or
      // retry an old cleanup after another switch back to the original driver.
      void clearManifestDraft(oldUserId).catch(async () => {
        if (generation === loadIdRef.current)
          await clearManifestDraft(oldUserId).catch(() => undefined);
      });
    }
    if (!nextUserId) return;

    try {
      const nextRoute = await readStoredTodayRoute(nextUserId);
      if (generation !== loadIdRef.current) return;
      routeRef.current = nextRoute;
      setAccount({ ...account, route: nextRoute, status: "ready" });
    } catch {
      // A failed read isn't an empty route. Don't let edits overwrite saved stops.
      if (generation === loadIdRef.current) setAccount({ ...account, status: "failed" });
    }
  }, []);

  useEffect(() => {
    if (!userId || !isReady) return;
    const removeObserver = observeCosts(userId);
    void flushCosts(userId);
    void flushFeatureUsage(userId);
    const subscription = AppState.addEventListener("change", state => {
      if (state === "active") {
        void flushFeatureUsage(userId);
        void flushCosts(userId);
      }
    });
    return () => { removeObserver(); subscription.remove(); };
  }, [userId, isReady]);

  const retryRouteLoad = useCallback(() => {
    if (status === "failed" && loadId === loadIdRef.current) void applyLoadedUser(userId);
  }, [applyLoadedUser, loadId, status, userId]);

  useEffect(() => {
    // INITIAL_SESSION supplies startup state without a competing getSession read.
    const generation = loadIdRef;
    let initialized = false;
    function load(nextUserId: string | null) {
      if (!initialized || nextUserId !== userIdRef.current) void applyLoadedUser(nextUserId);
      initialized = true;
    }
    const unsubscribe = startupRecovery.subscribe(load);
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (initialized && event === "INITIAL_SESSION") return;
      const id = session?.user.id ?? null;
      startupRecovery.observe(event, id);
      load(id);
    });
    return () => {
      unsubscribe();
      generation.current++;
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
    setAccount(current => ({ ...current, route: nextRoute }));
    if (
      hadStops &&
      (nextRoute.stops.length === 0 ||
        (hadUpcomingStops && nextRoute.stops.every((stop) => stop.status === "completed")))
    )
      await stopRouteDrivingAlerts(activeUserId);
  }, []);

  const addHomeBasePickup = useCallback(
    (stop: RouteStopInput) => enqueue(async () => {
      const result = startHomeBasePickup(routeRef.current, stop);
      if (result.status !== "added") return result.status;
      const id = result.visitId;
      if (!id) throw new Error("Pickup unavailable.");
      await persist(result.route);
      if (loadIdRef.current !== loadId) throw new Error("Route account changed.");
      return { id };
    }),
    [enqueue, persist, loadId],
  );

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

  const addManifest = useCallback(async (stops: RouteStopInput[], expectedUserId: string, draftId: string, replacement?: { expectedUpdatedAt: string }) => {
    if (userIdRef.current !== expectedUserId) throw new Error("Route account changed. Please try again.");
    return enqueue(async () => {
      if (userIdRef.current !== expectedUserId) throw new Error("Route account changed. Please try again.");
      const result = replacement
        ? replaceManifestStops(routeRef.current, stops, replacement.expectedUpdatedAt)
        : appendManifestStops(routeRef.current, stops);
      if (result.added > 0) {
        const generation = loadIdRef.current;
        await saveManifestWithAllowance(expectedUserId, draftId, async () => {
          if (userIdRef.current !== expectedUserId || generation !== loadIdRef.current)
            throw new Error("Route account changed. Please try again.");
          await persist(result.route);
        });
      }
      if (userIdRef.current !== expectedUserId) throw new Error("Route account changed. Please try again.");
      return { added: result.added, duplicates: result.duplicates, updatedAt: result.route.updatedAt,
        upcoming: result.route.stops.filter(stop => stop.status === "upcoming").length };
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
    async (expected?: TodayRoute) =>
      enqueue(async () => {
        if (expected && expected !== routeRef.current) throw new Error("Route changed before clearing.");
        const activeUserId = userIdRef.current;
        if (!activeUserId) return;
        const generation = loadIdRef.current;
        await clearStoredTodayRoute(activeUserId);
        if (generation !== loadIdRef.current) return;
        const nextRoute = emptyTodayRoute();
        routeRef.current = nextRoute;
        setAccount(current => ({ ...current, route: nextRoute }));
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
        if (loadId !== loadIdRef.current) throw new Error("Route account changed. Please try again.");
        await persist({ ...current, correctionEvidence });
      }),
    [enqueue, loadId, persist],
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
      addHomeBasePickup,
      addManifest,
      carryForward,
      clearRoute,
      completeStop,
      isReady,
      routeLoadFailed: status === "failed",
      retryRouteLoad,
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
      addHomeBasePickup,
      addManifest,
      carryForward,
      clearRoute,
      completeStop,
      isReady,
      status,
      retryRouteLoad,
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
