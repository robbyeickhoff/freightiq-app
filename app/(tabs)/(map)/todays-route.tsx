import { ManifestProgress } from "@/components/manifest-progress";
import { traceNavigation } from "@/utils/navigation-trace";
import { useDisclosureScroll } from "@/hooks/use-disclosure-scroll";
import { useMapSuspension } from "@/hooks/use-map-suspension";
import { useManifestAccess } from "@/utils/use-manifest-access";
import { useManifestDraftSummary } from "@/utils/use-manifest-draft-summary";
import { displayRouteAddress, displayRouteStreet, displayStopName } from "@/utils/address-display";
import { useLocalSearchParams, useRouter } from "expo-router";
import type { BottomTabNavigationProp } from "expo-router/js-tabs";
import { useIsFocused, useNavigation, type ParamListBase } from "expo-router/react-navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type Ref } from "react";
import {
  AppState,
  Alert,
  Modal,
  ScrollView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import type { FlatList } from "react-native-gesture-handler";
import DraggableFlatList, {
  ScaleDecorator,
  type RenderItemParams,
} from "react-native-draggable-flatlist";
import MapView, { Marker, type MapViewProps, type Region } from "react-native-maps";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import { routeLearningPilotEnabled } from "@/utils/route-learning-pilot";
import { sequenceSections, sameDeliveryOrder, type SequenceSection } from "@/utils/route-correction-evidence";
import { SequenceCorrectionPrompt } from "@/components/sequence-correction-prompt";
import { TodayRouteSuggestion } from "@/components/today-route-suggestion";
import { MAX_SUGGESTION_STOPS } from "@/utils/today-route-suggestion";
import { HomeBaseNavigationShortcut } from "@/components/home-base-navigation-shortcut";
import { NavigationAppPicker } from "@/components/navigation-app-picker";
import { OperationsDrivingAlertControl } from "@/components/operations-driving-alert-control";
import {
  drivingAlertStatus,
  readDrivingAlerts,
  startDrivingAlerts,
  stopDrivingAlerts,
  recordDrivingFailure,
} from "@/utils/operations-driving-alerts";
import { drivingAlertDisclosure } from "@/utils/driving-alert-disclosure";
import { DRIVING_ALERT_DURATIONS, type DrivingAlertDuration } from "@/utils/operations-driving-alert-evaluation";
import { DestinationBackButton } from "@/components/ui/destination-back-button";
import { AppButton } from "@/components/ui/app-button";
import { AppCard } from "@/components/ui/app-card";
import { AppIcon, type AppIconName } from "@/components/ui/app-icon";
import { Borders, Elevation, Radius, Spacing, Typography } from "@/constants/theme";
import { useNavigationPreference } from "@/context/navigation-preference-context";
import { useAppTheme } from "@/context/theme-context";
import { useTodayRoute } from "@/context/todays-route-context";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { recordFoundingDriverActivity } from "@/utils/founding-driver-activity";
import { readFreightIqRouteStops, readFreightIqStopReports } from "@/utils/freightiq-stop-reads";
import { FreightIqReadError, freightIqReadMessage } from "@/utils/freightiq-read-protocol";
import { loadStopChanges, subscribeStopChanges, type StopChange } from "@/utils/stop-sync-queue";
import {
  availableNavigationProviders,
  navigationProviderLabel,
  openNavigationProvider,
  type NavigationDestination,
  type NavigationProvider,
} from "@/utils/navigation-apps";
import type { TodayRouteStop } from "@/utils/todays-route";
import { hasEmbeddedNavigation } from "@/utils/embedded-navigation";
import { SequenceChoiceRow } from "@/components/sequence-choice-row";
import { OfflineRouteDownload } from "@/components/offline-route-download";
import { orderedNavigationStops } from "@/utils/route-plan";
import { RoutePlanSheet } from "@/components/route-plan-sheet";
import {
  buildRouteOverviewMarkers,
  routeOverviewMarkerSignature,
  type RouteOverviewMarker,
} from "@/utils/route-overview";

function RouteOverviewMap({
  mapRef,
  mapPadding,
  onMapReady,
  ...props
}: MapViewProps & { mapRef: Ref<MapView> }) {
  // Readiness belongs to this map instance, not the longer-lived route screen.
  // Android's native padding setter dereferences GoogleMap before checking readiness.
  const [isReady, setIsReady] = useState(false);
  return (
    <MapView
      {...props}
      {...(Platform.OS !== "android" || isReady ? { mapPadding } : {})}
      onMapReady={(event) => {
        setIsReady(true);
        onMapReady?.(event);
      }}
      ref={mapRef}
    />
  );
}

function compactAddress(address: string) {
  return (
    displayRouteAddress(address)
      .replace(/,\s*United States$/i, "")
      .replace(/\s+United States$/i, "")
      .trim() || "No address saved"
  );
}

function routeStreet(address: string) {
  return displayRouteStreet(address) || "No address saved";
}

type CoreIntelReportRow = {
  back_in_required: boolean | null;
  delivery_type: string | null;
  truck_fit: string | null;
};

type RouteCoreIntel = {
  backInRequired: boolean | null;
  deliveryType: string | null;
  deliveryZone: { lat: number; lng: number } | null;
  stopId: string;
  truckFit: string | null;
};

function resolveStringConsensus<T extends string>(values: T[]): T | "Mixed" | null {
  if (!values.length) return null;
  const counts = new Map<T, number>();
  values.forEach((value) => counts.set(value, (counts.get(value) ?? 0) + 1));
  const highestCount = Math.max(...counts.values());
  const winners = [...counts.entries()].filter(([, count]) => count === highestCount);
  return winners.length === 1 ? winners[0][0] : "Mixed";
}

function resolveBooleanConsensus(values: boolean[]): boolean | null {
  const yesCount = values.filter(Boolean).length;
  const noCount = values.length - yesCount;
  if (yesCount === noCount) return null;
  return yesCount > noCount;
}

function summarizeCoreIntel(
  stopId: string,
  reports: CoreIntelReportRow[],
  deliveryZone: { lat: number; lng: number } | null,
): RouteCoreIntel {
  return {
    stopId,
    deliveryZone,
    deliveryType: resolveStringConsensus(
      reports
        .map((report) => report.delivery_type)
        .filter(
          (value): value is "Dock" | "Forklift" | "Liftgate" =>
            value === "Dock" || value === "Forklift" || value === "Liftgate",
        ),
    ),
    truckFit: resolveStringConsensus(
      reports
        .map((report) => report.truck_fit)
        .filter(
          (value): value is "53'" | "48'" | "40'" | "28'" =>
            value === "53'" || value === "48'" || value === "40'" || value === "28'",
        ),
    ),
    backInRequired: resolveBooleanConsensus(
      reports
        .map((report) => report.back_in_required)
        .filter((value): value is boolean => typeof value === "boolean"),
    ),
  };
}

function UpcomingRouteMarker({ marker }: { marker: RouteOverviewMarker }) {
  const { colors } = useAppTheme();

  return (
    <View
      accessible
      accessibilityLabel={`Upcoming stop ${marker.position}, ${marker.stop.name}, ${compactAddress(marker.stop.address)}`}
      style={styles.upcomingMarkerOuter}
    >
      <View
        style={[
          styles.upcomingMarkerInner,
          { backgroundColor: colors.surfaceElevated, borderColor: colors.accentStrong },
        ]}
      >
        <Text style={[styles.upcomingMarkerText, { color: colors.textPrimary }]}>
          {marker.position}
        </Text>
      </View>
      <View style={[styles.upcomingMarkerStem, { backgroundColor: colors.accentStrong }]} />
    </View>
  );
}

function CompletedRouteMarker({ marker }: { marker: RouteOverviewMarker }) {
  const { colors } = useAppTheme();

  return (
    <View
      accessible
      accessibilityLabel={`Completed stop, ${marker.stop.name}, ${compactAddress(marker.stop.address)}`}
      style={[
        styles.completedMarker,
        { backgroundColor: colors.textSecondary, borderColor: colors.surfaceElevated },
      ]}
    >
      <AppIcon name="check" color={colors.surfaceElevated} size={18} />
    </View>
  );
}

export function TodaysRouteScreen({ isTab = false }: { isTab?: boolean }) {
  const { isReady, routeLoadFailed, retryRouteLoad, userId } = useTodayRoute();
  const { colors } = useAppTheme();
  const router = useRouter();
  if (!isReady || !userId) {
    return (
      <SafeAreaView edges={isTab ? ["top", "left", "right"] : undefined} style={[styles.screen, { backgroundColor: colors.background }]}>
        {!isTab ? <DestinationBackButton label="Back to Map" onPress={() => router.back()} /> : null}
        <View style={styles.staleBanner}>
          <Text accessibilityRole={routeLoadFailed ? "alert" : undefined} style={[styles.subtitle, { color: colors.textPrimary }]}>
            {routeLoadFailed ? "Couldn’t load your saved route on this phone." : "Loading today’s route…"}
          </Text>
          {routeLoadFailed ? (
            <AppButton size="compact" variant="secondary" onPress={retryRouteLoad}>Try Again</AppButton>
          ) : null}
        </View>
      </SafeAreaView>
    );
  }
  // Reset open sheets, selected stops and pending screen effects on account change.
  return <AccountRouteScreen key={userId} isTab={isTab} />;
}

function AccountRouteScreen({ isTab }: { isTab: boolean }) {
  const router = useRouter();
  const navigation = useNavigation<BottomTabNavigationProp<ParamListBase>>();
  const params = useLocalSearchParams();
  const { colorScheme, colors } = useAppTheme();
  const { navigationPreference } = useNavigationPreference();
  const reduceMotionEnabled = useReducedMotion();
  const {
    carryForward,
    clearRoute,
    completeStop,
    startExecution,
    navigateToStop,
    isReady,
    isStale,
    moveStop,
    refreshStops,
    removeStop,
    reorderStops,
    route,
    startFresh,
    userId,
  } = useTodayRoute();
  const canSuggestOrder = !!userId && (__DEV__ || routeLearningPilotEnabled);
  const manifestAccess = useManifestAccess(userId);
  const canImportManifest = manifestAccess === true;
  const manifestDraft = useManifestDraftSummary(userId, canImportManifest && isReady);
  const hasPendingManifest = Boolean(manifestDraft?.hasDraft);
  const { fontScale } = useWindowDimensions();
  const usesAccessibilityLayout = fontScale >= 1.5;
  const mapRef = useRef<MapView | null>(null);
  const lastFittedMarkerSignatureRef = useRef("");
  const [isOverviewMapReady, setIsOverviewMapReady] = useState(false);
  const [trackRouteMarkerChanges, setTrackRouteMarkerChanges] = useState(Platform.OS === "android");
  const [showRouteList, setShowRouteList] = useState(true);
  const [sequencing, setSequencing] = useState(false);
  const sequenceStart = useRef<{ userId: string | null; routeKey: string; ids: string[]; handled: Set<string> } | null>(null);
  const [correctionPrompt, setCorrectionPrompt] = useState<{
    userId: string; routeKey: string; stops: TodayRouteStop[]; moves: Map<string, SequenceSection>;
  } | null>(null);
  const [positionStopId, setPositionStopId] = useState<string | null>(null);
  const [sequenceSaving, setSequenceSaving] = useState(false);
  const [appliedSequence, setAppliedSequence] = useState<{ userId: string | null; routeKey: string; ids: string[] }>();
  const [navigationLaunching, setNavigationLaunching] = useState(false);
  const [routeAlertChoice, setRouteAlertChoice] = useState<{
    choose: (hours: DrivingAlertDuration) => void;
    keepCurrent: () => void;
    active: boolean;
  } | null>(null);
  const [routePlanOpen, setRoutePlanOpen] = useState(false);
  const [routePlanMode, setRoutePlanMode] = useState<"route" | "search">("route");
  const [navigationPickerDestination, setNavigationPickerDestination] =
    useState<NavigationDestination | null>(null);
  const [navigationPickerProviders, setNavigationPickerProviders] = useState<NavigationProvider[]>(
    [],
  );
  const [missingCloudStopIds, setMissingCloudStopIds] = useState<Set<string>>(new Set());
  const [pendingCreates, setPendingCreates] = useState<Map<string, StopChange["state"]>>(new Map());
  const unavailableStopIds = useMemo(
    () => new Set([...missingCloudStopIds].filter(id => !pendingCreates.has(id))),
    [missingCloudStopIds, pendingCreates],
  );
  const [routeReadError, setRouteReadError] = useState<string | null>(null);
  const [routeReadRetry, setRouteReadRetry] = useState(0);
  const nextPanel = useRef<ScrollView>(null);
  const revealIntel = useDisclosureScroll((y, animated) => nextPanel.current?.scrollTo({ y, animated }));
  const [nextStopExpanded, setNextStopExpanded] = useState(false);
  const [nextStopIntel, setNextStopIntel] = useState<RouteCoreIntel | null>(null);
  const [nextStopIntelStatus, setNextStopIntelStatus] = useState<
    "idle" | "loading" | "resolved" | "error"
  >("idle");
  const [nextStopSheetHeight, setNextStopSheetHeight] = useState(
    usesAccessibilityLayout ? 208 : 146,
  );

  useEffect(() => {
    if (!isTab) return;

    const routeView = String(params.routeView ?? "");
    if (routeView === "list") {
      setShowRouteList(true);
      return;
    }

    if (routeView === "map") {
      lastFittedMarkerSignatureRef.current = "";
      setIsOverviewMapReady(false);
      setShowRouteList(false);
    }
  }, [isTab, params.routeView]);

  useEffect(() => {
    if (!isTab) return;
    return navigation.addListener("tabPress", () => setShowRouteList(true));
  }, [isTab, navigation]);

  const routeDetailsFocused = useIsFocused();
  const overviewSuspended = useMapSuspension(routeDetailsFocused);
  useEffect(() => {
    if (overviewSuspended) {
      lastFittedMarkerSignatureRef.current = "";
      setIsOverviewMapReady(false);
    }
  }, [overviewSuspended]);
  // Refresh when the stops change, not when refreshed details or drag order
  // produce a new array for the same stops.
  const routeStopIdsKey = JSON.stringify(
    [...new Set(route.stops.filter((stop) => stop.freightIqStop !== false).map((stop) => stop.id))].sort(),
  );

  useEffect(() => {
    if (!routeDetailsFocused) return;
    const ids: string[] = JSON.parse(routeStopIdsKey);
    setRouteReadError(null);
    if (!ids.length) {
      setMissingCloudStopIds(new Set());
      setPendingCreates(new Map());
      return;
    }

    const controller = new AbortController();
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    const firstRetry = 1500;
    let retryDelay = firstRetry;
    let retryPending = false;
    let pendingKey: string | undefined;
    async function readPendingCreates() {
      const changes = userId ? await loadStopChanges(userId) : [];
      return new Map(changes.filter(change => change.kind === "create" && ids.includes(change.stopId))
        .map(change => [change.stopId, change.state] as const));
    }
    const unsubscribe = subscribeStopChanges(() => {
      void readPendingCreates().then(pending => {
        if (!controller.signal.aborted && JSON.stringify([...pending]) !== pendingKey) {
          setRouteReadRetry(value => value + 1);
        }
      }).catch(() => undefined);
    });
    async function refreshRouteDetails() {
      if (controller.signal.aborted) return;
      retryPending = false;
      try {
        const pending = await readPendingCreates();
        if (controller.signal.aborted) return;
        pendingKey = JSON.stringify([...pending]);
        setPendingCreates(pending);
        const data = await readFreightIqRouteStops(ids, controller.signal);
        if (controller.signal.aborted) return;
        const rows = data.map((row) => ({
          address: row.address ?? "",
          id: row.id,
          lat: Number(row.lat),
          lng: Number(row.lng),
          name: row.name,
        }));
        setRouteReadError(null);
        const found = new Set(rows.map(row => row.id));
        setMissingCloudStopIds(new Set(ids.filter(id => !found.has(id) && !pending.has(id))));
        void refreshStops(rows).catch(() => undefined);
      } catch (error) {
        if (controller.signal.aborted) return;
        const code = error instanceof FreightIqReadError ? error.code : "";
        const unavailable = code === "FREIGHTIQ_READ_UNAVAILABLE" || code === "FREIGHTIQ_READ_ABORTED";
        const serverBusy = code === "57014" || code === "PGRST003";
        if (unavailable || (serverBusy && retryDelay === firstRetry)) {
          if (retryDelay > firstRetry) {
            setRouteReadError("Showing saved route details. We’ll retry the update automatically.");
          }
          retryPending = true;
          if (AppState.currentState === "active") {
            retryTimer = setTimeout(refreshRouteDetails, retryDelay);
          }
          retryDelay = Math.min(retryDelay * 3, 30000);
          return;
        }
        setRouteReadError(freightIqReadMessage(error, "Could not refresh stop information."));
      }
    }

    // Retry only a failed refresh while this route is visible. Never treat a
    // failed read as evidence that a saved stop has been removed.
    const appState = AppState.addEventListener("change", state => {
      clearTimeout(retryTimer);
      if (state === "active" && retryPending) void refreshRouteDetails();
    });
    void refreshRouteDetails();
    return () => {
      appState.remove();
      controller.abort();
      unsubscribe();
      clearTimeout(retryTimer);
    };
  }, [refreshStops, route.createdAt, routeDetailsFocused, routeStopIdsKey, routeReadRetry, userId]);

  const upcoming = useMemo(
    () => route.stops.filter((stop) => stop.status === "upcoming"),
    [route.stops],
  );
  const completed = useMemo(
    () => route.stops.filter((stop) => stop.status === "completed"),
    [route.stops],
  );
  const routeComplete = completed.length > 0 && upcoming.length === 0;
  const routeKey = `${route.date}:${route.createdAt}`;
  const [importSetup, setImportSetup] = useState<{ key: string; summary: string } | null>(null);
  useEffect(() => {
    if (!isTab || !routeDetailsFocused || !params.sequenceImport) return;
    // Consume once. Never launch setup for a changed route or start a paid request here.
    const version = params.sequenceImport;
    const added = Number(params.added);
    const skipped = Number(params.skipped);
    router.setParams({ sequenceImport: "", added: "", skipped: "" });
    if (version !== route.updatedAt || !Number.isInteger(added) || added < 1 || !canSuggestOrder || isStale ||
        route.execution.status === "active" || upcoming.length < 2 || upcoming.length > MAX_SUGGESTION_STOPS) return;
    setShowRouteList(true);
    setSequencing(false);
    sequenceStart.current = null;
    setImportSetup({ key: routeKey, summary: `${added} ${added === 1 ? "stop" : "stops"} added.` +
      (skipped ? ` ${skipped} already on your route.` : "") });
  }, [isTab, routeDetailsFocused, params.sequenceImport, params.added, params.skipped, router,
    route.updatedAt, canSuggestOrder, isStale, route.execution.status, upcoming.length, routeKey]);
  const routeList = useRef<FlatList<TodayRouteStop>>(null);
  const reveal = useDisclosureScroll((offset, animated) => routeList.current?.scrollToOffset({ offset, animated }));
  const [completedDisclosure, setCompletedDisclosure] = useState<{ key: string; expanded: boolean }>();
  const completedDisclosureKey = JSON.stringify([userId, routeKey, routeComplete]);
  const completedExpanded = completedDisclosure?.key === completedDisclosureKey
    ? completedDisclosure.expanded : !routeComplete;
  const resetOrder = appliedSequence?.userId === userId && appliedSequence.routeKey === routeKey &&
    appliedSequence.ids.length === upcoming.length &&
    (!route.execution.activeStopId || appliedSequence.ids[0] === route.execution.activeStopId) &&
    !sameDeliveryOrder(appliedSequence.ids, upcoming.map(stop => stop.id))
    ? appliedSequence.ids.map(id => upcoming.find(stop => stop.id === id))
    : undefined;
  const nextStop = upcoming.find((stop) => stop.id === route.execution.activeStopId) ?? upcoming[0];
  const nextStopId = nextStop?.id ?? null;
  const [stopDisclosure, setStopDisclosure] = useState<{ nextId: string | null; openId: string | null }>();
  const openStopId = stopDisclosure?.nextId === nextStopId ? stopDisclosure.openId : null;
  const repeatedStreets = useMemo(() => {
    const counts = new Map<string, number>();
    for (const stop of upcoming) {
      const street = routeStreet(stop.address).toLowerCase();
      counts.set(street, (counts.get(street) ?? 0) + 1);
    }
    return counts;
  }, [upcoming]);

  useEffect(() => {
    setNextStopExpanded(false);
    setNextStopIntel(null);
    setNextStopIntelStatus("idle");
  }, [nextStopId]);

  useEffect(() => {
    if (!nextStopExpanded || !nextStopId || nextStop?.freightIqStop === false) return;

    let active = true;
    setNextStopIntelStatus("loading");

    void Promise.all([readFreightIqStopReports(nextStopId), readFreightIqRouteStops([nextStopId])])
      .then(([reports, stops]) => {
        if (!active) return;
        const stop = stops[0];
        const entranceLat = stop?.entrance_lat;
        const entranceLng = stop?.entrance_lng;
        const deliveryZone =
          typeof entranceLat === "number" && typeof entranceLng === "number"
            ? { lat: entranceLat, lng: entranceLng }
            : null;
        setNextStopIntel(
          summarizeCoreIntel(nextStopId, reports as CoreIntelReportRow[], deliveryZone),
        );
        setNextStopIntelStatus("resolved");
      })
      .catch(() => {
        if (active) setNextStopIntelStatus("error");
      });

    return () => {
      active = false;
    };
  }, [nextStopExpanded, nextStop?.freightIqStop, nextStopId]);
  const overviewMarkers = useMemo(
    () => buildRouteOverviewMarkers(route.stops, unavailableStopIds),
    [route.stops, unavailableStopIds],
  );
  const overviewMarkerSignature = useMemo(
    () => routeOverviewMarkerSignature(overviewMarkers),
    [overviewMarkers],
  );
  const overviewInitialRegion = useMemo<Region | undefined>(() => {
    const first = overviewMarkers[0]?.coordinate;
    if (!first) return undefined;
    return {
      latitude: first.latitude,
      longitude: first.longitude,
      latitudeDelta: 0.08,
      longitudeDelta: 0.08,
    };
  }, [overviewMarkers]);

  const fitRoute = useCallback(() => {
    if (!isOverviewMapReady || !mapRef.current || overviewMarkers.length === 0) return;

    if (overviewMarkers.length === 1) {
      const coordinate = overviewMarkers[0].coordinate;
      mapRef.current.animateToRegion(
        {
          ...coordinate,
          latitudeDelta: 0.025,
          longitudeDelta: 0.025,
        },
        reduceMotionEnabled ? 0 : 350,
      );
      return;
    }

    mapRef.current.fitToCoordinates(
      overviewMarkers.map((marker) => marker.coordinate),
      {
        animated: !reduceMotionEnabled,
        edgePadding: { top: 56, right: 40, bottom: nextStopSheetHeight + 56, left: 40 },
      },
    );
  }, [isOverviewMapReady, nextStopSheetHeight, overviewMarkers, reduceMotionEnabled]);

  useEffect(() => {
    if (
      !isTab ||
      showRouteList ||
      !isOverviewMapReady ||
      !overviewMarkerSignature ||
      lastFittedMarkerSignatureRef.current === overviewMarkerSignature
    ) {
      return;
    }

    lastFittedMarkerSignatureRef.current = overviewMarkerSignature;
    fitRoute();
  }, [fitRoute, isOverviewMapReady, isTab, overviewMarkerSignature, showRouteList]);

  useEffect(() => {
    if (Platform.OS !== "android") return;

    setTrackRouteMarkerChanges(true);

    if (!isOverviewMapReady || showRouteList) return;

    const timeout = setTimeout(() => setTrackRouteMarkerChanges(false), 1500);
    return () => clearTimeout(timeout);
  }, [colorScheme, isOverviewMapReady, overviewMarkerSignature, showRouteList]);

  function destinationFor(stop: TodayRouteStop): NavigationDestination {
    return {
      address: stop.address,
      label: stop.name,
      lat: stop.lat,
      lng: stop.lng,
      stopId: stop.id,
    };
  }

  function showNavigationFallback(
    provider: NavigationProvider,
    destination: NavigationDestination,
  ) {
    Alert.alert(
      `${navigationProviderLabel(provider)} isn’t available`,
      "You can use FreightIQ Default for this trip or cancel and choose another navigation app in Settings.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Use FreightIQ Default",
          onPress: () => void launchProvider("default", destination),
        },
      ],
    );
  }

  async function launchProvider(provider: NavigationProvider, destination: NavigationDestination) {
    setNavigationPickerDestination(null);
    setNavigationPickerProviders([]);
    setNavigationLaunching(true);
    try {
      await openNavigationProvider(provider, destination);
      if (destination.stopId) {
        void recordFoundingDriverActivity("navigation_started", destination.stopId);
      }
    } catch {
      if (provider !== "default") showNavigationFallback(provider, destination);
      else Alert.alert("Couldn’t open navigation", "FreightIQ could not open navigation.");
    } finally {
      setNavigationLaunching(false);
    }
  }

  async function offerDrivingAlerts(continueRoute: () => void) {
    if (!userId) {
      continueRoute();
      return;
    }
    try {
      const status = await drivingAlertStatus(userId);
      const { defaultDurationHours } = await readDrivingAlerts(userId);
      const start = async (hours: DrivingAlertDuration) => {
        try {
          await startDrivingAlerts(userId, "route", hours);
          continueRoute();
        } catch (error) {
          const reason = error instanceof Error ? error.message : "Check permissions in Settings.";
          await recordDrivingFailure(userId, reason);
          Alert.alert("Driving Alerts unavailable", reason, [
            { text: "Stay Here" },
            { text: "Continue", onPress: continueRoute },
          ]);
        }
      };
      const changeDuration = {
        text: "Change Duration",
        onPress: () => setRouteAlertChoice({
          choose: (hours) => void start(hours),
          keepCurrent: continueRoute,
          active: status.active,
        }),
      };
      if (status.active && status.endsAt !== undefined) {
        const endsAt = new Date(status.endsAt).toLocaleString([], {
          weekday: "short", hour: "numeric", minute: "2-digit",
        });
        Alert.alert("Driving Alerts are on", `Alerts are active until ${endsAt}.`, [
          {
            text: "Turn Off",
            style: "destructive",
            onPress: async () => {
              try {
                await stopDrivingAlerts(userId);
                continueRoute();
              } catch {
                Alert.alert("Couldn’t turn off Driving Alerts", "Try again from the Alerts control.", [
                  { text: "Stay Here" },
                  { text: "Continue", onPress: continueRoute },
                ]);
              }
            },
          },
          changeDuration,
          { text: "Keep On", onPress: continueRoute },
        ], { cancelable: false });
      } else {
        Alert.alert(
          "Driving Alerts are off",
          drivingAlertDisclosure(defaultDurationHours),
          [
            { text: "Keep Off", style: "cancel", onPress: continueRoute },
            changeDuration,
            { text: `Turn On for ${defaultDurationHours} Hours`, onPress: () => void start(defaultDurationHours) },
          ],
          { cancelable: false },
        );
      }
    } catch {
      // An unknown status is not evidence alerts are off. Do not interrupt navigation.
      continueRoute();
    }
  }

  async function launchStop(stop: TodayRouteStop, staleResolved = false, alertChoiceMade = false) {
    if (navigationLaunching) return;
    if (unavailableStopIds.has(stop.id)) {
      Alert.alert(
        "Stop unavailable",
        "This stop is no longer available in FreightIQ. Remove it from Today's Route before continuing.",
      );
      return;
    }
    if (isStale && !staleResolved) {
      showStaleRouteAlert(() => void launchStop(stop, true));
      return;
    }

    if (!alertChoiceMade && route.execution.status !== "active") {
      await offerDrivingAlerts(() => void launchStop(stop, true, true));
      return;
    }

    if (hasEmbeddedNavigation) {
      setNavigationLaunching(true);
      try {
        await navigateToStop(stop);
        router.push("/active-navigation");
      } catch { showSaveError(); }
      finally { setNavigationLaunching(false); }
      return;
    }

    const destination = destinationFor(stop);
    if (navigationPreference === "ask") {
      setNavigationLaunching(true);
      try {
        const providers = await availableNavigationProviders();
        setNavigationPickerProviders(providers);
        setNavigationPickerDestination(destination);
      } finally {
        setNavigationLaunching(false);
      }
      return;
    }

    setNavigationLaunching(true);
    try {
      await openNavigationProvider(navigationPreference, destination);
      void recordFoundingDriverActivity("navigation_started", stop.id);
    } catch {
      if (navigationPreference !== "default") {
        showNavigationFallback(navigationPreference, destination);
      } else {
        Alert.alert("Couldn’t open navigation", "FreightIQ could not open navigation.");
      }
    } finally {
      setNavigationLaunching(false);
    }
  }

  function showStaleRouteAlert(afterKeep?: () => void) {
    Alert.alert(
      "Route from an earlier day",
      "Start a new route for today or deliberately keep this route.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Start Fresh",
          style: "destructive",
          onPress: () => void startFresh().catch(showSaveError),
        },
        {
          text: "Keep This Route",
          onPress: () =>
            void carryForward()
              .then(() => afterKeep?.())
              .catch(showSaveError),
        },
      ],
    );
  }

  function confirmClearRoute() {
    Alert.alert("Clear Today’s Route?", "Remove all stops from Today’s Route on this phone?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Clear Route",
        style: "destructive",
        onPress: () => void clearRoute().catch(showSaveError),
      },
    ]);
  }

  function showSaveError() {
    Alert.alert("Route not saved", "FreightIQ could not save that route change. Please try again.");
  }

  function openStop(stop: TodayRouteStop) {
    router.push({
      pathname: "/(tabs)/(map)",
      params: {
        collectionOpenAt: String(Date.now()),
        collectionStopAddress: stop.address,
        collectionStopId: stop.freightIqStop === false ? "temp-search-result" : stop.id,
        collectionStopLat: String(stop.lat),
        collectionStopLng: String(stop.lng),
        collectionStopName: stop.name,
        returnToRoute: "1",
        returnToRouteView: showRouteList ? "list" : "map",
      },
    });
  }

  function confirmRemove(stop: TodayRouteStop) {
    Alert.alert("Remove stop?", `Remove ${stop.name} from Today's Route?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () => void removeStop(stop.id).catch(showSaveError),
      },
    ]);
  }

  function toggleSequencing() {
    const ids = upcoming.map(stop => stop.id);
    if (!sequencing) {
      sequenceStart.current = { userId, routeKey, ids, handled: new Set() };
      setSequencing(true);
      return;
    }
    setSequencing(false);
    const start = sequenceStart.current;
    if (canSuggestOrder && userId && start?.userId === userId && start.routeKey === routeKey &&
        ids.length >= 2 && ids.length <= MAX_SUGGESTION_STOPS && ids.length === start.ids.length &&
        ids.every(id => start.ids.includes(id)) && !sameDeliveryOrder(start.ids, ids)) {
      const moves = sequenceSections(start.ids, ids, start.handled);
      if (moves.size) {
        setCorrectionPrompt({ userId, routeKey, stops: upcoming, moves });
        return;
      }
    }
    sequenceStart.current = null;
  }

  async function saveSequence(stops: TodayRouteStop[], suggestedFrom?: string[]) {
    setSequenceSaving(true);
    try {
      const current = stops.find((stop) => stop.id === route.execution.activeStopId);
      const ordered = current ? [current, ...stops.filter((stop) => stop.id !== current.id)] : stops;
      await reorderStops(ordered, suggestedFrom);
      if (suggestedFrom) {
        const ids = ordered.map(stop => stop.id);
        setAppliedSequence({ userId, routeKey, ids });
        if (sequenceStart.current) {
          sequenceStart.current.ids = ids;
          sequenceStart.current.handled.clear();
        }
      }
      return true;
    } catch {
      showSaveError();
      return false;
    } finally {
      setSequenceSaving(false);
    }
  }

  function renderSequenceRow({ item, drag, getIndex, isActive }: RenderItemParams<TodayRouteStop>) {
    const index = getIndex() ?? 0;
    const locked = item.id === route.execution.activeStopId;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Stop ${index + 1}, ${item.name}, ${routeStreet(item.address)}${locked ? ", active stop, fixed position" : ", move to position"}`}
        accessibilityHint="Tap to choose a position, or hold to drag"
        disabled={locked || sequenceSaving}
        onPress={() => setPositionStopId(item.id)}
        onLongPress={drag}
        delayLongPress={150}
        style={[styles.sequenceRow, { backgroundColor: isActive ? colors.accentMuted : colors.surface, borderColor: colors.border }]}
      >
        <Text style={[styles.sequenceNumber, { color: colors.accentStrong }]}>{index + 1}</Text>
        <View style={{ flex: 1, gap: 2 }}>
          <Text numberOfLines={1} style={[styles.sequenceName, { color: colors.textPrimary }]}>{displayStopName(item.name)}</Text>
          <Text numberOfLines={2} style={[styles.sequenceStreet, { color: colors.textSecondary }]}>{locked ? "Active stop · fixed position" : routeStreet(item.address)}</Text>
        </View>
        <Text style={{ color: colors.textSecondary, fontSize: 24 }}>{locked ? "•" : "≡"}</Text>
      </Pressable>
    );
  }

  function renderUpcoming({ item, drag, getIndex, isActive }: RenderItemParams<TodayRouteStop>) {
    const expanded = openStopId === item.id;
    const street = routeStreet(item.address);
    const address = expanded || (repeatedStreets.get(street.toLowerCase()) ?? 0) > 1
      ? compactAddress(item.address) : street;
    const unavailable = unavailableStopIds.has(item.id);
    const pendingCreate = pendingCreates.get(item.id);
    const index = getIndex() ?? 0;
    const firstMovableIndex = route.execution.activeStopId ? 1 : 0;
    const canMoveEarlier = index > firstMovableIndex;
    const canMoveLater = index >= firstMovableIndex && index < upcoming.length - 1;
    const canReorder = canMoveEarlier || canMoveLater;
    const moveEarlier = () => void moveStop(item.id, -1).catch(showSaveError);
    const moveLater = () => void moveStop(item.id, 1).catch(showSaveError);
    return (
      <ScaleDecorator activeScale={1.02}>
        <AppCard
          contentStyle={expanded ? styles.stopCard : styles.collapsedStopCard}
          elevation={isActive ? "floating" : "none"}
          style={styles.stopCardOuter}
        >
          <View>
            <View style={styles.stopHeader}>
              <Pressable
                accessibilityActions={[
                  ...(canMoveEarlier ? [{ name: "moveUp", label: "Move up one spot" }] : []),
                  ...(canMoveLater ? [{ name: "moveDown", label: "Move down one spot" }] : []),
                ]}
                accessibilityHint={canReorder ? "Hold and drag to reorder, or tap to move one spot" : undefined}
                accessibilityLabel={`Stop ${index + 1}, ${item.name}`}
                accessibilityRole={canReorder ? "button" : undefined}
                disabled={!canReorder}
                delayLongPress={150}
                onLongPress={canReorder ? drag : undefined}
                onPress={canReorder ? () => Alert.alert("Move stop", item.name, [
                  ...(canMoveEarlier ? [{ text: "Move Up One Spot", onPress: moveEarlier }] : []),
                  ...(canMoveLater ? [{ text: "Move Down One Spot", onPress: moveLater }] : []),
                  { text: "Cancel", style: "cancel" },
                ]) : undefined}
                onAccessibilityAction={(event) => {
                  if (canMoveEarlier && event.nativeEvent.actionName === "moveUp") moveEarlier();
                  if (canMoveLater && event.nativeEvent.actionName === "moveDown") moveLater();
                }}
                style={styles.dragHandle}
              >
                <View style={[styles.positionBadge, { backgroundColor: colors.accentMuted }]}>
                  <Text style={[styles.positionText, { color: colors.accentStrong }]}>
                    {index + 1}
                  </Text>
                </View>
              </Pressable>
              <Pressable
                accessibilityState={{ expanded }}
                accessibilityRole="button"
                onPress={() => setStopDisclosure({ nextId: nextStopId, openId: expanded ? null : item.id })}
                style={styles.stopDisclosure}
              >
                <View style={styles.stopCopy}>
                  <Text style={[styles.stopName, { color: colors.textPrimary }]}>{displayStopName(item.name)}</Text>
                  {route.execution.activeStopId === item.id ? (
                    <Text style={[styles.stopAddress, { color: colors.accentStrong }]}>
                      {route.execution.arrival ? "Arrived" : "Active stop"}
                    </Text>
                  ) : null}
                  <View style={styles.stopAddressRow}>
                    <Text style={[styles.stopAddress, { color: colors.textSecondary, flexShrink: 1 }]}>
                      {address}
                    </Text>
                    {!expanded && !unavailable && item.freightIqStop !== false ? (
                      <Text
                        accessibilityLabel="Saved FreightIQ stop"
                        style={[styles.savedStopBadge, { color: colors.accentStrong, backgroundColor: colors.accentMuted }]}
                      >
                        FreightIQ stop
                      </Text>
                    ) : null}
                  </View>
                  {pendingCreate ? (
                    <Text style={[styles.stopAddress, { color: colors.accentStrong }]}>
                      {pendingCreate === "review" ? "Needs review · Saved on this phone" : "Waiting to sync · Saved on this phone"}
                    </Text>
                  ) : null}
                  {expanded && !unavailable && !pendingCreate ? (
                    <Text style={[styles.stopAddress, { color: item.freightIqStop === false ? colors.textSecondary : colors.accentStrong }]}>
                      {item.freightIqStop === false ? "Address-only stop" : "Saved FreightIQ stop"}
                    </Text>
                  ) : null}
                  {unavailable ? (
                    <Text style={[styles.unavailableText, { color: colors.danger }]}>
                      Stop unavailable — remove from route
                    </Text>
                  ) : null}
                </View>
                <View style={{ transform: [{ rotate: expanded ? "-90deg" : "90deg" }] }}>
                  <AppIcon name="chevronRight" size={28} color={colors.textPrimary} />
                </View>
              </Pressable>

            </View>

            {expanded ? <View style={[styles.actionRow, usesAccessibilityLayout && styles.actionStack]}>
              {!unavailable ? <AppButton size="compact" variant="tertiary" onPress={() => openStop(item)}>View Stop</AppButton> : null}
              <AppButton
                onPress={() => void completeStop(item.id, true).catch(showSaveError)}
                size="compact"
                style={styles.actionButton}
                variant="secondary"
              >
                <View style={styles.routeActionContent}>
                  <AppIcon name="complete" color={colors.success} size={20} />
                  <Text style={[styles.routeActionLabel, { color: colors.textPrimary }]}>
                    Complete
                  </Text>
                </View>
              </AppButton>
              <AppButton
                accessibilityLabel={`Remove ${item.name}`}
                onPress={() => confirmRemove(item)}
                size="icon"
                variant="tertiary"
              >
                <AppIcon name="delete" color={colors.danger} size={20} />
              </AppButton>
            </View> : null}
          </View>
        </AppCard>
      </ScaleDecorator>
    );
  }

  const currentNextStopIntel = nextStopIntel?.stopId === nextStopId ? nextStopIntel : null;
  const unresolvedIntelValue = nextStopIntelStatus === "error" ? "Unavailable" : "Checking…";
  const nextStopCoreIntel: {
    complete: boolean;
    icon: AppIconName;
    label: string;
    onPress?: () => void;
    value: string;
  }[] = [
    {
      complete: Boolean(currentNextStopIntel?.truckFit),
      icon: "truckFit",
      label: "Truck Fit",
      value:
        nextStopIntelStatus === "resolved"
          ? (currentNextStopIntel?.truckFit ?? "Not reported")
          : unresolvedIntelValue,
    },
    {
      complete: Boolean(currentNextStopIntel?.deliveryZone),
      icon: "deliveryZone",
      label: "Delivery Zone",
      onPress:
        currentNextStopIntel?.deliveryZone && nextStop
          ? () => {
              router.push({
                pathname: "/(tabs)/(map)",
                params: {
                  entranceLat: String(currentNextStopIntel.deliveryZone?.lat),
                  entranceLng: String(currentNextStopIntel.deliveryZone?.lng),
                  focusStopId: nextStop.id,
                  hidePreview: "1",
                  returnToRoute: "1",
                  returnToRouteView: "map",
                  revealAt: String(Date.now()),
                  showEntrance: "1",
                },
              });
            }
          : undefined,
      value:
        nextStopIntelStatus === "resolved"
          ? currentNextStopIntel?.deliveryZone
            ? "Saved · View"
            : "Not reported"
          : unresolvedIntelValue,
    },
    {
      complete: Boolean(currentNextStopIntel?.deliveryType),
      icon: "deliveryType",
      label: "Delivery Type",
      value:
        nextStopIntelStatus === "resolved"
          ? (currentNextStopIntel?.deliveryType ?? "Not reported")
          : unresolvedIntelValue,
    },
    {
      complete: currentNextStopIntel?.backInRequired !== null && currentNextStopIntel != null,
      icon: "backIn",
      label: "Back In",
      value:
        nextStopIntelStatus !== "resolved"
          ? unresolvedIntelValue
          : currentNextStopIntel?.backInRequired === null || currentNextStopIntel == null
            ? "Not reported"
            : currentNextStopIntel.backInRequired
              ? "Yes"
              : "No",
    },
  ];

  const routeSummary = route.stops.length === 0 || (routeComplete && (!isTab || showRouteList));
  const manifestLabel = hasPendingManifest ? "Manifest draft · Review" : "Import Manifest";
  const homeBaseInList = !!nextStop && (!isTab || showRouteList);
  const homeBaseShortcut = userId && isReady ? (
    <View style={homeBaseInList ? undefined : styles.homeBaseAction}>
      <HomeBaseNavigationShortcut key={userId} userId={userId} compact={homeBaseInList} />
    </View>
  ) : null;

  const renderRouteScreen = (offlineAction: ReactNode, savedStopsAction: ReactNode) => (
    <SafeAreaView edges={isTab ? ["top", "left", "right"] : undefined} style={[styles.screen, { backgroundColor: colors.background }]}>
      <RoutePlanSheet visible={routePlanOpen} initialMode={routePlanMode} onClose={() => setRoutePlanOpen(false)} />
      {!isTab ? <DestinationBackButton label="Back to Map" onPress={() => router.back()} /> : null}
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <View style={[styles.headerCopy, isTab && styles.headerCopyTab]}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>Today’s Route</Text>
          {!routeComplete && route.stops.length > 0 ? (
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
              {completed.length} of {route.stops.length} done
            </Text>
          ) : null}
        </View>
        <AppButton size="icon" variant="tertiary" accessibilityLabel="Add stop" onPress={() => { setRoutePlanMode("search"); setRoutePlanOpen(true); }}>
          <AppIcon name="add" color={colors.accentStrong} />
        </AppButton>
        {isTab ? (
          <AppButton
            accessibilityLabel="View full route map and estimates"
            onPress={() => { setRoutePlanMode("route"); setRoutePlanOpen(true); }}
            size="compact"
            style={styles.headerMapAction}
            variant="tertiary"
          >
            <View style={styles.headerMapActionContent}>
              <AppIcon
                name="map"
                color={colors.accentStrong}
                size={20}
              />
              <Text style={[styles.headerMapActionLabel, { color: colors.accentStrong }]}>
                Map
              </Text>
            </View>
          </AppButton>
        ) : null}
      </View>

      {routeReadError ? (
        <View style={styles.staleBanner}>
          <Text accessibilityRole="alert" style={{ color: colors.textSecondary }}>
            {routeReadError.startsWith("Request cancelled")
              ? "Stop details took too long to load."
              : routeReadError}
          </Text>
          <View style={styles.sequenceActions}>
            <AppButton size="compact" variant="secondary" onPress={() => {
              setRouteReadError(null);
              setRouteReadRetry((value) => value + 1);
            }}>
              Try Again
            </AppButton>
          </View>
        </View>
      ) : null}
      {isStale ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => showStaleRouteAlert()}
          style={[styles.staleBanner, { backgroundColor: colors.accentMuted }]}
        >
          <Text style={[styles.staleTitle, { color: colors.textPrimary }]}>
            Route from an earlier day
          </Text>
          <Text style={[styles.staleCopy, { color: colors.textSecondary }]}>
            Choose whether to start fresh or keep this route.
          </Text>
        </Pressable>
      ) : null}

      {route.stops.length === 0 ? (
        <ScrollView contentContainerStyle={styles.emptyState}>
          <View style={[styles.emptyIcon, { backgroundColor: colors.accentMuted }]}>
            <AppIcon name={canImportManifest ? "manifest" : "navigation"} color={colors.accentStrong} size={32} />
          </View>
          <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>
            {hasPendingManifest ? "Your manifest is waiting" : canImportManifest ? "Build today’s route" : "No stops saved yet"}
          </Text>
          <Text style={[styles.emptyCopy, { color: colors.textSecondary }]}>
            {hasPendingManifest
              ? "Review your manifest, then add its stops to today’s route when you’re ready."
              : canImportManifest
              ? "Start with your manifest, or find a stop on the map and add it to your route."
              : "Open a saved FreightIQ stop and tap Add to Route."}
          </Text>
          <View style={styles.emptyActions}>
            {savedStopsAction}
            <AppButton
              onPress={() => router.replace("/(tabs)/(map)")}
              variant={canImportManifest ? "tertiary" : "primary"}
              fullWidth
            >
              {canImportManifest ? "Find Stops on Map" : "Return to Map"}
            </AppButton>
          </View>
        </ScrollView>
      ) : isTab && !showRouteList ? (
        <View style={styles.overviewContainer}>
          {overviewSuspended ? null : overviewInitialRegion ? (
            <RouteOverviewMap
              initialRegion={overviewInitialRegion}
              legalLabelInsets={{
                top: 0,
                right: 0,
                bottom: nextStopSheetHeight + Spacing.lg,
                left: 0,
              }}
              mapPadding={{
                top: 16,
                right: 12,
                bottom: nextStopSheetHeight + Spacing.lg,
                left: 12,
              }}
              mapType="standard"
              onMapReady={() => setIsOverviewMapReady(true)}
              mapRef={mapRef}
              rotateEnabled={false}
              showsCompass={false}
              style={styles.overviewMap}
              userInterfaceStyle={colorScheme}
            >
              {overviewMarkers.map((marker) => (
                <Marker
                  accessibilityLabel={
                    marker.status === "upcoming"
                      ? `Upcoming stop ${marker.position}, ${marker.stop.name}`
                      : `Completed stop, ${marker.stop.name}`
                  }
                  coordinate={marker.coordinate}
                  key={`${marker.stop.id}-${marker.status}-${marker.position ?? "done"}`}
                  onPress={() => openStop(marker.stop)}
                  tracksViewChanges={Platform.OS !== "android" || trackRouteMarkerChanges}
                >
                  {marker.status === "upcoming" ? (
                    <UpcomingRouteMarker marker={marker} />
                  ) : (
                    <CompletedRouteMarker marker={marker} />
                  )}
                </Marker>
              ))}
            </RouteOverviewMap>
          ) : (
            <View style={[styles.mapUnavailable, { backgroundColor: colors.surface }]}>
              <AppIcon name="map" color={colors.textSecondary} size={36} />
              <Text style={[styles.mapUnavailableTitle, { color: colors.textPrimary }]}>
                Route map unavailable
              </Text>
              <Text style={[styles.mapUnavailableCopy, { color: colors.textSecondary }]}>
                Open the route list to manage these stops.
              </Text>
            </View>
          )}

          {overviewMarkers.length > 0 ? (
            <AppButton
              accessibilityLabel="Fit the complete route on the map"
              onPress={fitRoute}
              size="compact"
              style={[
                styles.fitRouteButton,
                { bottom: nextStopSheetHeight + Spacing.md },
                Elevation.floating,
              ]}
              variant="secondary"
            >
              <View style={styles.fitRouteContent}>
                <AppIcon name="location" color={colors.textPrimary} size={20} />
                <Text style={[styles.fitRouteLabel, { color: colors.textPrimary }]}>Fit Route</Text>
              </View>
            </AppButton>
          ) : null}

          <View
            onLayout={({ nativeEvent }) => {
              const measuredHeight = Math.ceil(nativeEvent.layout.height);
              setNextStopSheetHeight((current) =>
                current === measuredHeight ? current : measuredHeight,
              );
            }}
            style={[
              styles.nextStopSheet,
              usesAccessibilityLayout && styles.nextStopSheetLargeText,
              { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
              Elevation.sheet,
            ]}
          >
            <ScrollView
              key={nextStopId}
              ref={nextPanel}
              onLayout={revealIntel.onLayout}
              onScroll={revealIntel.onScroll}
              onScrollBeginDrag={revealIntel.cancel}
              scrollEventThrottle={16}
              contentContainerStyle={styles.nextStopScrollContent}
              alwaysBounceVertical={false}
              nestedScrollEnabled
            >
              <View style={styles.nextStopSheetContent}>
                {nextStop ? (
                  <View style={styles.nextStopCopyRow}>
                    <Pressable
                      accessibilityHint="Returns to the ordered route list"
                      accessibilityLabel={`Open route list at ${nextStop.name}`}
                      accessibilityRole="button"
                      onPress={() => setShowRouteList(true)}
                      style={({ pressed }) => [
                        styles.nextStopSummary,
                        pressed && styles.nextStopInfoPressed,
                      ]}
                    >
                      <View
                        style={[styles.nextStopPosition, { backgroundColor: colors.accentMuted }]}
                      >
                        <Text style={[styles.nextStopPositionText, { color: colors.accentStrong }]}>
                          1
                        </Text>
                      </View>
                      <View style={styles.nextStopCopy}>
                        <Text style={[styles.nextStopEyebrow, { color: colors.accentStrong }]}>
                          Next Stop
                        </Text>
                        <Text
                          numberOfLines={usesAccessibilityLayout ? 2 : 1}
                          style={[styles.nextStopName, { color: colors.textPrimary }]}
                        >
                          {displayStopName(nextStop.name)}
                        </Text>
                        <Text
                          numberOfLines={usesAccessibilityLayout ? 3 : 2}
                          style={[styles.nextStopAddress, { color: colors.textSecondary }]}
                        >
                          {compactAddress(nextStop.address)}
                        </Text>
                      </View>
                    </Pressable>
                    <Pressable
                      accessibilityHint="Shows or hides the four core intel details for this stop"
                      accessibilityLabel={`${nextStopExpanded ? "Collapse" : "Expand"} core intel for ${nextStop.name}`}
                      accessibilityRole="button"
                      accessibilityState={{ expanded: nextStopExpanded }}
                      hitSlop={6}
                      disabled={nextStop?.freightIqStop === false}
                      onPress={() => {
                        revealIntel.toggle("intel", nextStopExpanded);
                        setNextStopExpanded(!nextStopExpanded);
                      }}
                      style={({ pressed }) => [
                        styles.nextStopDisclosure,
                        pressed && styles.nextStopInfoPressed,
                      ]}
                    >
                      <AppIcon
                        name="chevronRight"
                        color={colors.textSecondary}
                        size={26}
                        style={{ transform: [{ rotate: nextStopExpanded ? "-90deg" : "90deg" }] }}
                      />
                    </Pressable>
                  </View>
                ) : (
                  <Pressable
                    accessibilityHint="Returns to the ordered route list"
                    accessibilityLabel="Open route list. All stops completed"
                    accessibilityRole="button"
                    onPress={() => setShowRouteList(true)}
                    style={({ pressed }) => [
                      styles.allCompleteSheetCopy,
                      pressed && styles.nextStopInfoPressed,
                    ]}
                  >
                    <AppIcon name="complete" active color={colors.success} size={28} />
                    <View style={styles.nextStopCopy}>
                      <Text style={[styles.nextStopName, { color: colors.textPrimary }]}>
                        All stops completed
                      </Text>
                      <Text style={[styles.nextStopAddress, { color: colors.textSecondary }]}>
                        Open the route list to review or undo.
                      </Text>
                    </View>
                    <AppIcon name="chevronRight" color={colors.textSecondary} size={26} />
                  </Pressable>
                )}
              </View>

              {nextStop && nextStopExpanded ? (
                <View
                  onLayout={(event) => revealIntel.layout("intel", event)}
                  style={[styles.nextStopCoreIntel, { borderTopColor: colors.border }]}
                >
                  <Text style={[styles.nextStopCoreIntelHeading, { color: colors.textSecondary }]}>
                    CORE INTEL
                  </Text>
                  <View style={styles.nextStopCoreIntelGrid}>
                    {nextStopCoreIntel.map((item) => (
                      <Pressable
                        accessibilityLabel={
                          item.onPress ? "Saved Delivery Zone, view on map" : undefined
                        }
                        accessibilityRole={item.onPress ? "button" : undefined}
                        disabled={!item.onPress}
                        key={item.label}
                        onPress={item.onPress}
                        style={({ pressed }) => [
                          styles.nextStopCoreIntelItem,
                          usesAccessibilityLayout && styles.nextStopCoreIntelItemLargeText,
                          pressed && styles.nextStopInfoPressed,
                        ]}
                      >
                        <View
                          style={[
                            styles.nextStopCoreIntelIcon,
                            { backgroundColor: colors.accentMuted },
                          ]}
                        >
                          <AppIcon
                            color={item.complete ? colors.accentStrong : colors.textSecondary}
                            name={item.icon}
                            size={18}
                          />
                        </View>
                        <View style={styles.nextStopCoreIntelCopy}>
                          <Text
                            style={[styles.nextStopCoreIntelLabel, { color: colors.textSecondary }]}
                          >
                            {item.label}
                          </Text>
                          <Text
                            numberOfLines={usesAccessibilityLayout ? undefined : 1}
                            style={[
                              styles.nextStopCoreIntelValue,
                              {
                                color: item.onPress
                                  ? colors.accentStrong
                                  : item.complete
                                    ? colors.textPrimary
                                    : colors.textSecondary,
                              },
                            ]}
                          >
                            {item.value}
                          </Text>
                        </View>
                      </Pressable>
                    ))}
                  </View>
                </View>
              ) : null}
            </ScrollView>
          </View>
        </View>
      ) : (
        <DraggableFlatList
          ref={routeList}
          onLayout={reveal.onLayout}
          onScrollOffsetChange={reveal.onOffset}
          onScrollBeginDrag={reveal.cancel}
          onDragBegin={reveal.cancel}
          containerStyle={{ flex: 1, minHeight: 0 }}
          style={{ flex: 1 }}
          contentContainerStyle={[styles.listContent, routeComplete && styles.completedList]}
          data={upcoming}
          extraData={openStopId}
          keyExtractor={(item) => item.id}
          ListHeaderComponent={routeComplete ? null : (
            <View style={styles.listHeader}>
              {nextStop ? (
                <>
                  {!sequencing && appliedSequence?.routeKey === routeKey && appliedSequence.userId === userId &&
                    sameDeliveryOrder(appliedSequence.ids, upcoming.map(stop => stop.id)) && route.execution.status !== "active" ?
                    <ManifestProgress step="Ready" /> : null}
                  <View style={styles.sequenceHeading}>
                    {sequencing ? (
                      <Text accessibilityRole="header" style={[styles.sectionTitle, styles.routeSectionTitle, { color: colors.textPrimary }]}>
                        Sequence Stops
                      </Text>
                    ) : null}
                    {upcoming.length > 1 ? (
                      <AppButton size="compact" variant="secondary" disabled={sequenceSaving}
                        style={[styles.sequenceButton, { backgroundColor: sequenceSaving ? colors.surface : colors.accentMuted }]}
                        accessibilityLabel={sequencing ? "Done" : "Sequence Stops"}
                        onPress={toggleSequencing}>
                        <AppIcon name={sequencing ? "complete" : "route"} size={18} color={sequenceSaving ? colors.disabled : colors.accentStrong} />
                        <Text style={[styles.sequenceButtonLabel, { color: sequenceSaving ? colors.disabled : colors.accentStrong }]}>
                          {sequencing ? "Done" : "Sequence Stops"}
                        </Text>
                      </AppButton>
                    ) : null}
                    {!sequencing ? homeBaseShortcut : null}
                    {!sequencing ? savedStopsAction : null}
                  </View>
                  {canSuggestOrder && sequencing ? (
                    <View style={styles.sequenceActions}>
                      {upcoming.length >= 2 && upcoming.length <= MAX_SUGGESTION_STOPS ? (
                        <TodayRouteSuggestion
                          routeCreatedAt={route.createdAt}
                          key={JSON.stringify([userId, route.updatedAt, route.execution.activeStopId, upcoming.map(({ id, lat, lng }) => [id, lat, lng])])}
                          stops={upcoming}
                          activeStopId={route.execution.activeStopId}
                          userId={userId}
                          onApply={(stops) => saveSequence(stops, upcoming.map(stop => stop.id))}
                        />
                      ) : null}
                      {resetOrder?.every((stop): stop is TodayRouteStop => Boolean(stop)) ? (
                        <AppButton size="compact" variant="tertiary" disabled={sequenceSaving}
                          onPress={() => Alert.alert(
                            "Restore suggested order?",
                            "This will discard your manual order changes and restore the last Smart Sequence order you applied.",
                            [
                              { text: "Cancel", style: "cancel" },
                              { text: "Restore", style: "destructive",
                                onPress: () => void saveSequence(resetOrder, upcoming.map(stop => stop.id)) },
                            ],
                          )}>
                          Restore Suggested Order
                        </AppButton>
                      ) : null}
                    </View>
                  ) : null}
                  {upcoming.length > (route.execution.activeStopId ? 2 : 1) ? (
                    <Text style={[styles.stopAddress, { color: colors.textSecondary }]}>
                      {sequencing ? "Hold and drag a stop, or tap it to choose a position." : "Hold and drag a stop number, or tap it to move one spot at a time."}
                    </Text>
                  ) : null}
                </>
              ) : null}
            </View>
          )}
          ListFooterComponent={sequencing && !routeComplete ? null :
            <View style={[styles.footer, routeComplete && styles.completedFooter]}>
              {completed.length > 0 ? (
                <View onLayout={(event) => reveal.layout(completedDisclosureKey, event)} style={{ gap: Spacing.sm }}>
                  {routeComplete ? (
                    <View style={styles.completionStatus}>
                      <View style={[styles.emptyIcon, { backgroundColor: colors.success + "22" }]}>
                        <AppIcon name="complete" size={36} color={colors.success} />
                      </View>
                      <Text accessibilityRole="header" style={[styles.emptyTitle, { color: colors.textPrimary }]}>
                        Route Complete
                      </Text>
                      <Text style={[styles.emptyCopy, { color: colors.textSecondary }]}>
                        {completed.length} of {route.stops.length} {route.stops.length === 1 ? "stop" : "stops"} completed
                      </Text>
                    </View>
                  ) : null}
                  <AppCard clipContent>
                    <SequenceChoiceRow large label="Completed Stops" expanded={completedExpanded}
                      onPress={() => {
                        reveal.toggle(completedDisclosureKey, completedExpanded);
                        setCompletedDisclosure({ key: completedDisclosureKey, expanded: !completedExpanded });
                      }} />
                  </AppCard>
                  {completedExpanded ? completed.map((stop) => (
                    <AppCard
                      contentStyle={[
                        styles.completedCard,
                        usesAccessibilityLayout && styles.completedCardStack,
                      ]}
                      key={stop.id}
                    >
                      <Pressable
                        accessibilityRole="button"
                        accessibilityHint="Opens stop details to view or add Intel"
                        onPress={() => openStop(stop)}
                        style={styles.completedCopy}
                      >
                        <Text style={[styles.completedName, { color: colors.textSecondary }]}>
                          {displayStopName(stop.name)}
                        </Text>
                      </Pressable>
                      <View style={styles.completedActions}>
                        <AppButton
                          accessibilityLabel={`Undo completion of ${stop.name}`}
                          onPress={() => void completeStop(stop.id, false).catch(showSaveError)}
                          size="compact"
                          variant="secondary"
                          textStyle={Typography.supporting}
                        >
                          Undo
                        </AppButton>
                        <AppButton
                          accessibilityLabel={`Remove ${stop.name}`}
                          onPress={() => confirmRemove(stop)}
                          size="icon"
                          variant="tertiary"
                        >
                          <AppIcon name="delete" color={colors.danger} />
                        </AppButton>
                      </View>
                    </AppCard>
                  )) : null}
                </View>
              ) : null}
              {routeComplete ? (
                <>
                  {isReady ? offlineAction : null}
                  <AppButton size="compact" variant="secondary" disabled={!isReady}
                    accessibilityLabel="Clear Today’s Route" onPress={confirmClearRoute}
                    style={[styles.clearCompleted, { borderColor: colors.danger }]}>
                    <AppIcon name="delete" size={18} color={colors.danger} />
                    <Text style={[styles.summaryButtonLabel, { color: colors.danger }]}>Clear Today’s Route</Text>
                  </AppButton>
                </>
              ) : (
                <AppButton size="compact" onPress={confirmClearRoute}
                  textStyle={{ color: colors.danger }}
                  style={{ alignSelf: "center", borderRadius: 22, borderColor: colors.danger }}
                  variant="secondary">
                  Clear Route
                </AppButton>
              )}
            </View>
          }
          key={sequencing ? "sequence" : "route"}
          onDragEnd={({ data, from, to }) => { if (from !== to) void saveSequence(data); }}
          renderItem={sequencing ? renderSequenceRow : renderUpcoming}
        />
      )}

      {routeSummary ? (
        <View style={styles.summaryActions}>
          {!routeComplete && offlineAction ? <View style={styles.offlineRow}>{offlineAction}</View> : null}
          {canImportManifest ? (
            <AppButton fullWidth variant="secondary" accessibilityLabel={manifestLabel}
              style={{ borderColor: colors.accentStrong, borderRadius: 24 }} onPress={() => router.push("/import-manifest")}>
              <AppIcon name="manifest" color={colors.accentStrong} size={20} />
              <Text style={[styles.summaryButtonLabel, { color: colors.accentStrong }]}>{manifestLabel}</Text>
            </AppButton>
          ) : null}
          {userId && isReady ? <HomeBaseNavigationShortcut key={userId} userId={userId} fullWidth /> : null}
        </View>
      ) : null}
      {!sequencing && upcoming.length > 0 ? <View style={styles.routeUtilities}>
        {canImportManifest ? (
          <View style={styles.manifestToolbar}>
            <AppButton
              accessibilityLabel={manifestLabel}
              onPress={() => router.push("/import-manifest")}
              size="compact"
              style={styles.manifestAction}
              variant="secondary"
            >
              <AppIcon name="manifest" color={colors.accentStrong} size={20} />
              <Text style={[styles.manifestActionLabel, { color: colors.textPrimary }]}>
                {manifestLabel}
              </Text>
            </AppButton>
          </View>
        ) : null}
        {offlineAction}
      </View> : null}

      {!sequencing && upcoming.length > 0 && !homeBaseInList ? homeBaseShortcut : null}
      {!sequencing && upcoming.length > 0 ? <View style={[styles.executionBar, { backgroundColor: colors.background, borderTopColor: colors.border }]}>
        <OperationsDrivingAlertControl origin="route" menuOnly />
        <AppButton size="compact" disabled={navigationLaunching || !isReady} style={styles.executionAction} onPress={() => {
          if (route.execution.status === "active" && nextStop) {
            if (hasEmbeddedNavigation) {
              traceNavigation("route-resume");
              router.push("/active-navigation");
            }
            else void launchStop(nextStop);
            return;
          }
          const begin = () => {
            if (hasEmbeddedNavigation) {
              router.push({ pathname: "/active-navigation", params: { previewStart: "1" } });
            } else {
              void startExecution().catch(showSaveError);
            }
          };
          const offer = () => void offerDrivingAlerts(begin);
          if (isStale) showStaleRouteAlert(offer); else offer();
        }}>{route.execution.status === "active" ? "Resume" : "Start Route"}</AppButton>
      </View> : null}

      <Modal
        visible={Boolean(routeAlertChoice)}
        transparent
        animationType="fade"
        onRequestClose={() => setRouteAlertChoice(null)}
      >
        <View style={{ flex: 1, justifyContent: "center", padding: 20, backgroundColor: "#0008" }}>
          <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ paddingVertical: 8 }}>
            <AppCard contentStyle={{ gap: 10, padding: 16 }}>
              <Text accessibilityRole="header" style={{ ...Typography.sectionTitle, color: colors.textPrimary }}>
                Driving Alerts duration
              </Text>
              <Text style={{ color: colors.textSecondary }}>{drivingAlertDisclosure()}</Text>
              {DRIVING_ALERT_DURATIONS.map((hours) => (
                <AppButton key={hours} variant="secondary" onPress={() => {
                  setRouteAlertChoice(null);
                  routeAlertChoice?.choose(hours);
                }}>
                  {routeAlertChoice?.active ? `${hours} hours` : `Turn On for ${hours} Hours`}
                </AppButton>
              ))}
              <AppButton variant="tertiary" onPress={() => {
                setRouteAlertChoice(null);
                routeAlertChoice?.keepCurrent();
              }}>
                {routeAlertChoice?.active ? "Keep Current Duration" : "Keep Off"}
              </AppButton>
            </AppCard>
          </ScrollView>
        </View>
      </Modal>
      {importSetup?.key === routeKey && canSuggestOrder && !isStale && route.execution.status !== "active" &&
        upcoming.length >= 2 && upcoming.length <= MAX_SUGGESTION_STOPS ? (
        <TodayRouteSuggestion routeCreatedAt={route.createdAt} stops={upcoming} userId={userId}
          activeStopId={route.execution.activeStopId} importSummary={importSetup.summary}
          onDismissImport={() => setImportSetup(null)}
          onApply={stops => saveSequence(stops, upcoming.map(stop => stop.id))} />
      ) : null}
      {correctionPrompt && correctionPrompt.userId === userId &&
        correctionPrompt.routeKey === `${route.date}:${route.createdAt}` &&
        sameDeliveryOrder(correctionPrompt.stops.map(stop => stop.id), upcoming.map(stop => stop.id)) ? (
          <SequenceCorrectionPrompt {...correctionPrompt} routeCreatedAt={route.createdAt} canShare={routeLearningPilotEnabled}
            onBackToSequence={handledKeys => {
              const start = sequenceStart.current;
              if (start) handledKeys.forEach(key => start.handled.add(key));
              setCorrectionPrompt(null);
              setSequencing(true);
            }}
            onClose={() => {
              sequenceStart.current = null;
              setCorrectionPrompt(null);
            }} />
        ) : null}
      <Modal visible={Boolean(positionStopId)} animationType="slide" onRequestClose={() => setPositionStopId(null)}>
        <SafeAreaProvider>
          <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
            <View style={[styles.sequenceHeading, { padding: Spacing.md }]}>
              <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Move to position</Text>
              <AppButton size="compact" variant="tertiary" onPress={() => setPositionStopId(null)}>Cancel</AppButton>
            </View>
            <Text style={[styles.sequenceName, { color: colors.textSecondary, paddingHorizontal: Spacing.md }]}>{upcoming.find((stop) => stop.id === positionStopId)?.name}</Text>
            <ScrollView contentContainerStyle={{ padding: Spacing.md, gap: Spacing.xs }}>
              {upcoming.map((stop, index) => (
                <AppButton key={stop.id} variant="secondary" disabled={sequenceSaving || Boolean(route.execution.activeStopId && index === 0)} onPress={() => {
                  const moving = upcoming.find((entry) => entry.id === positionStopId);
                  if (!moving || moving.id === route.execution.activeStopId) { setPositionStopId(null); return; }
                  const reordered = upcoming.filter((entry) => entry.id !== moving.id);
                  reordered.splice(index, 0, moving);
                  setPositionStopId(null);
                  void saveSequence(reordered);
                }}>{`${index + 1} · ${displayStopName(stop.name)}`}</AppButton>
              ))}
            </ScrollView>
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>

      <NavigationAppPicker
        destinationLabel={navigationPickerDestination?.label ?? ""}
        onClose={() => {
          setNavigationPickerDestination(null);
          setNavigationPickerProviders([]);
        }}
        onSelect={(provider) => {
          if (navigationPickerDestination)
            void launchProvider(provider, navigationPickerDestination);
        }}
        providers={navigationPickerProviders}
        visible={Boolean(navigationPickerDestination)}
      />
    </SafeAreaView>
  );

  // Keep the download running as its control moves from the toolbar to the completed route.
  return (
    <OfflineRouteDownload stops={orderedNavigationStops(route)} enabled={isReady && !isStale}
      completed={routeComplete} showRemoveAction={isReady && route.stops.length === 0}>
      {renderRouteScreen}
    </OfflineRouteDownload>
  );
}

export default function MapTodaysRouteScreen() {
  return <TodaysRouteScreen />;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  sequenceActions: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: Spacing.sm },
  sequenceHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: Spacing.sm },
  sequenceRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderRadius: 12, marginBottom: 6 },
  sequenceNumber: { ...Typography.supporting, fontWeight: "700", minWidth: 28, textAlign: "center" },
  sequenceName: { ...Typography.supporting, fontWeight: "600" },
  sequenceStreet: { ...Typography.supporting, fontSize: 13, lineHeight: 18 },
  executionBar: {
    flexDirection: "row", flexWrap: "wrap", justifyContent: "center", alignItems: "center",
    gap: Spacing.sm, paddingHorizontal: Spacing.md, paddingVertical: Spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  executionAction: { borderRadius: 22, maxWidth: "100%" },
  header: {
    alignItems: "center",
    borderBottomWidth: Borders.thin,
    flexDirection: "row",
    minHeight: 64,
    paddingHorizontal: Spacing.sm,
  },
  headerCopy: { flex: 1 },
  headerCopyTab: { paddingLeft: 0 },
  headerMapAction: {},
  headerMapActionContent: { alignItems: "center", flexDirection: "row", gap: Spacing.xxs },
  headerMapActionLabel: { ...Typography.buttonLabel },
  routeUtilities: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", marginHorizontal: Spacing.md, marginVertical: Spacing.xs, gap: Spacing.sm },
  manifestToolbar: { flex: 1, minWidth: 130, alignItems: "center", gap: Spacing.xxs },
  pendingManifestCopy: { alignItems: "center", gap: 2 },
  manifestSummary: { ...Typography.supporting, textAlign: "center" },
  manifestAction: { borderRadius: 22, gap: Spacing.xxs, flexShrink: 1, paddingHorizontal: Spacing.xs, paddingVertical: Spacing.xs },
  manifestActionLabel: { ...Typography.supporting, fontWeight: "600", flexShrink: 1 },
  title: { ...Typography.sectionTitle, textAlign: "center" },
  subtitle: { ...Typography.supporting, textAlign: "center" },
  staleBanner: {
    gap: Spacing.xxs,
    margin: Spacing.md,
    padding: Spacing.md,
    borderRadius: Radius.medium,
  },
  staleTitle: { ...Typography.buttonLabel },
  staleCopy: { ...Typography.supporting },
  overviewContainer: { flex: 1 },
  overviewMap: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
  mapUnavailable: {
    alignItems: "center",
    flex: 1,
    gap: Spacing.xs,
    justifyContent: "center",
    padding: Spacing.xl,
  },
  mapUnavailableTitle: { ...Typography.sectionTitle, textAlign: "center" },
  mapUnavailableCopy: { ...Typography.body, textAlign: "center" },
  upcomingMarkerOuter: {
    alignItems: "center",
    height: 58,
    justifyContent: "flex-start",
    width: 50,
  },
  upcomingMarkerInner: {
    alignItems: "center",
    borderRadius: 23,
    borderWidth: 4,
    height: 46,
    justifyContent: "center",
    width: 46,
  },
  upcomingMarkerText: { fontSize: 21, fontWeight: "900" },
  upcomingMarkerStem: { borderRadius: 2, height: 10, marginTop: -1, width: 4 },
  completedMarker: {
    alignItems: "center",
    borderRadius: 22,
    borderWidth: 4,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  fitRouteButton: {
    bottom: 166,
    position: "absolute",
    right: Spacing.md,
  },
  fitRouteContent: {
    alignItems: "center",
    flexDirection: "row",
    gap: Spacing.xs,
  },
  fitRouteLabel: { ...Typography.buttonLabel },
  nextStopSheet: {
    borderRadius: Radius.large,
    borderWidth: Borders.thin,
    bottom: Spacing.sm,
    maxHeight: "90%",
    left: Spacing.sm,
    minHeight: 146,
    padding: Spacing.sm,
    position: "absolute",
    right: Spacing.sm,
  },
  nextStopSheetLargeText: {
    minHeight: 208,
  },
  nextStopScrollContent: { flexGrow: 1, gap: Spacing.xs },
  nextStopSheetContent: { flexGrow: 1, justifyContent: "center" },
  nextStopCopyRow: { alignItems: "center", flexDirection: "row", gap: Spacing.sm },
  nextStopSummary: {
    alignItems: "center",
    flex: 1,
    flexDirection: "row",
    gap: Spacing.sm,
    minWidth: 0,
  },
  nextStopDisclosure: {
    alignItems: "center",
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  nextStopPosition: {
    alignItems: "center",
    borderRadius: 21,
    height: 42,
    justifyContent: "center",
    width: 42,
  },
  nextStopPositionText: { fontSize: 20, fontWeight: "900" },
  nextStopCopy: { flex: 1, gap: 2 },
  nextStopEyebrow: { ...Typography.operationalLabel, fontWeight: "800" },
  nextStopName: { ...Typography.buttonLabel },
  nextStopAddress: { ...Typography.supporting },
  nextStopCoreIntel: {
    borderTopWidth: Borders.thin,
    gap: Spacing.xs,
    paddingTop: Spacing.sm,
  },
  nextStopCoreIntelHeading: {
    ...Typography.operationalLabel,
    letterSpacing: 0.8,
  },
  nextStopCoreIntelGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    rowGap: Spacing.sm,
  },
  nextStopCoreIntelItem: {
    alignItems: "center",
    flexDirection: "row",
    gap: Spacing.xs,
    minWidth: 0,
    paddingRight: Spacing.xs,
    width: "50%",
  },
  nextStopCoreIntelItemLargeText: {
    alignItems: "flex-start",
    width: "100%",
  },
  nextStopCoreIntelIcon: {
    alignItems: "center",
    borderRadius: 10,
    height: 34,
    justifyContent: "center",
    width: 34,
  },
  nextStopCoreIntelCopy: { flex: 1, minWidth: 0 },
  nextStopCoreIntelLabel: { ...Typography.operationalLabel },
  nextStopCoreIntelValue: { ...Typography.body, fontWeight: "800" },
  allCompleteSheetCopy: { alignItems: "center", flexDirection: "row", gap: Spacing.sm },
  nextStopInfoPressed: { opacity: 0.65 },
  listContent: { padding: Spacing.md, paddingBottom: Spacing.xxl },
  listHeader: { marginBottom: Spacing.sm, gap: Spacing.sm },
  routeSectionTitle: { marginTop: 0, flexShrink: 1 },
  sequenceButton: { borderRadius: 22, paddingHorizontal: Spacing.sm },
  sequenceButtonLabel: { ...Typography.supporting, fontWeight: "700", flexShrink: 1 },
  collapsedStopCard: { paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm },
  stopDisclosure: { flex: 1, flexDirection: "row", alignItems: "center", gap: Spacing.sm, minHeight: 44 },
  sectionTitle: { ...Typography.sectionTitle, marginTop: Spacing.sm },
  stopCardOuter: { marginBottom: Spacing.sm },
  stopCard: { gap: Spacing.md, padding: Spacing.md },
  stopHeader: { alignItems: "center", flexDirection: "row", gap: Spacing.sm },
  positionBadge: {
    alignItems: "center",
    borderRadius: 999,
    height: 34,
    justifyContent: "center",
    width: 34,
  },
  positionText: { fontSize: 16, fontWeight: "800" },
  stopCopy: { flex: 1, gap: 2 },
  stopName: { ...Typography.buttonLabel },
  stopAddress: { ...Typography.supporting },
  stopAddressRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 8, rowGap: 3 },
  savedStopBadge: { ...Typography.supporting, fontSize: 12, fontWeight: "600", paddingHorizontal: 7, paddingVertical: 2, borderRadius: 10 },
  unavailableText: { ...Typography.supporting, fontWeight: "700" },
  dragHandle: {
    alignItems: "center",
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  actionRow: { alignItems: "center", flexDirection: "row", gap: Spacing.xs },
  actionStack: { alignItems: "stretch", flexDirection: "column" },
  actionButton: { flex: 1 },
  routeActionContent: {
    alignItems: "center",
    flexDirection: "row",
    gap: Spacing.xs,
    justifyContent: "center",
  },
  routeActionLabel: { ...Typography.buttonLabel },
  footer: { gap: Spacing.sm, paddingTop: Spacing.md },
  completedFooter: { paddingTop: 0 },
  completedList: { flexGrow: 1, justifyContent: "center", paddingBottom: Spacing.md },
  completionStatus: { alignItems: "center", gap: Spacing.sm, marginBottom: Spacing.md },
  clearCompleted: { alignSelf: "center", borderRadius: 22, marginTop: Spacing.xs },
  summaryActions: { alignSelf: "center", width: "75%", paddingVertical: Spacing.sm, gap: Spacing.sm },
  summaryButtonLabel: { ...Typography.buttonLabel, flexShrink: 1, textAlign: "center" },
  offlineRow: { flexDirection: "row" },
  homeBaseAction: { alignItems: "center", paddingVertical: Spacing.xs, paddingHorizontal: Spacing.md },
  completedCard: {
    alignItems: "center",
    flexDirection: "row",
    gap: Spacing.xs,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.sm,
  },
  completedCardStack: { alignItems: "stretch", flexDirection: "column" },
  completedCopy: { flex: 1 },
  completedActions: { alignItems: "center", flexDirection: "row", gap: Spacing.xs },
  completedName: { ...Typography.supporting, fontWeight: "600" },
  emptyState: {
    alignItems: "center",
    flexGrow: 1,
    gap: Spacing.md,
    justifyContent: "center",
    padding: Spacing.xl,
  },
  emptyTitle: { ...Typography.sectionTitle, textAlign: "center" },
  emptyIcon: { alignItems: "center", justifyContent: "center", width: 64, height: 64, borderRadius: 20 },
  emptyCopy: { ...Typography.body, textAlign: "center", maxWidth: 340 },
  emptyActions: { alignSelf: "center", width: "100%", maxWidth: 320, gap: Spacing.xs, marginTop: Spacing.xs },
});
