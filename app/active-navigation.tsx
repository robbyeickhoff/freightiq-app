import { guidanceCounter } from "@/utils/cost-observation";
import { foregroundLocation } from "@/utils/foreground-location";
import { acknowledgeNavigationDisclosure, needsNavigationDisclosure } from "@/utils/navigation-disclosure";
import { traceNavigation } from "@/utils/navigation-trace";
import { arrivalWaypoint } from "@/utils/navigation-arrival";
import { preserveFocusedNavigation } from "./+native-intent";
import { displayPreviewInstruction, displayRouteStreet, displayStopName } from "@/utils/address-display";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { requireNativeView } from "expo";
import * as Location from "expo-location";
import { Redirect, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useIsFocused, useNavigation, usePreventRemove } from "expo-router/react-navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppState, DeviceEventEmitter, ActionSheetIOS, Platform, ActivityIndicator, Alert, FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type ViewProps } from "react-native";
import MapView, { Marker, Polyline } from "react-native-maps";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { OperationsDrivingAlertControl } from "@/components/operations-driving-alert-control";
import { NavigationStopIntel } from "@/components/navigation-stop-intel";
import { RouteMetrics } from "@/components/route-metrics";
import { AppIcon, type AppIconName } from "@/components/ui/app-icon";
import { AppButton } from "@/components/ui/app-button";
import { DestinationBackButton } from "@/components/ui/destination-back-button";
import { useTodayRoute } from "@/context/todays-route-context";
import { useAppTheme } from "@/context/theme-context";
import { QUICK_OPERATIONS_REPORTS } from "@/utils/operations-board";
import { embeddedNavigationModule, hasEmbeddedNavigation } from "@/utils/embedded-navigation";
import { RoutePlanSheet } from "@/components/route-plan-sheet";
import type { RouteStopInput, TodayRouteStop } from "@/utils/todays-route";
import { navigationSpeedLimits } from "@/utils/verified-speed-limits";
import { readDirectNavigation } from "@/utils/direct-navigation";
import { startupRecovery } from "@/utils/supabase";
import { readNavigationRoadRestriction } from "@/utils/stop-road-restriction";
import { orderedNavigationStops, routePlanSignature, type PlannedLeg, type RouteCoordinate } from "@/utils/route-plan";

type Request = {
  id: string; stopId: string; name: string; latitude: number; longitude: number;
  homeBase: boolean; originLatitude: number; originLongitude: number; dark: boolean; preview: boolean;
  speedLimits: Awaited<ReturnType<typeof navigationSpeedLimits>>;
  restrictedRoad?: RouteCoordinate[]; exclusionPoints?: RouteCoordinate[];
  stops: { id: string; name: string; street: string; latitude: number; longitude: number }[];
};
type PreviewStep = { roadName?: string; roadReference?: string; instruction: string; meters: number; legIndex: number };
type RouteChoice = { index: number; seconds: number; meters: number; coordinates: RouteCoordinate[]; steps?: PreviewStep[] };
type StateEvent = { state: string; requestId: string; stopId: string; message: string; legs: PlannedLeg[]; choices?: RouteChoice[] };
const NavigationView = hasEmbeddedNavigation
  ? requireNativeView<ViewProps & {
      request: Request; routeChoice: string; feedbackRequest: number; dark: boolean; bottomInset: number; onState: (event: { nativeEvent: StateEvent }) => void;
    }>(embeddedNavigationModule)
  : null;

export default function ActiveNavigationScreen() {
  const observeGuidance = useMemo(() => guidanceCounter(), []);
  const router = useRouter();
  useFocusEffect(preserveFocusedNavigation);
  const { fromLiveActivity, previewStart, direct, returnTo } =
    useLocalSearchParams<{ fromLiveActivity?: string; previewStart?: string; direct?: string; returnTo?: string }>();
  const destination = useMemo(() => readDirectNavigation(direct), [direct]);
  const { route, isReady, isStale, userId, clearRoute, arrive, completeStop, skipActiveStop, startExecution, endExecution } = useTodayRoute();
  const [visit, setVisit] = useState<{ id: string; stop: RouteStopInput; userId: string | null } | null>(null);
  const homeBase = destination?.id === "direct:home-base";
  // Only the visit added in this Home Base session can interrupt guidance.
  // Completing it leaves any retained route's active delivery untouched.
  const pickupStop = homeBase && visit && visit.userId === userId
    ? route.stops.find(stop => stop.id === visit.id && stop.status === "upcoming") : undefined;
  const pickup = pickupStop ? visit : null;
  const keptPickup = !!pickupStop && route.execution.activeStopId !== pickupStop.id;
  const directDestination = pickup ? null : destination;
  const canAddPickup = homeBase && !pickup;
  const directStop = useMemo<TodayRouteStop | null>(() => pickupStop ?? (directDestination ? {
    ...directDestination, status: "upcoming", completedAt: null,
  } : null), [directDestination, pickupStop]);
  const [directArrived, setDirectArrived] = useState(false);
  const backLabel = directDestination && returnTo !== "route" ? "Back to Map" : "Back to Route";
  const missingDestinationMessage = returnTo === "route"
    ? "Return to Today’s Route and try again." : "Return to the map and select the destination again.";
  // The Live Activity should focus an existing screen. If it creates one,
  // there is no live screen to resume.
  const [openedByStaleActivity] = useState(() => fromLiveActivity === "1");
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [panelHeight, setPanelHeight] = useState(180);
  const [panelHeaderHeight, setPanelHeaderHeight] = useState(44);
  const expandedControlsMaxHeight = Math.max(
    0,
    height - insets.top - Math.max(insets.bottom, 12) - panelHeaderHeight - 40,
  );
  const [intelStop, setIntelStop] = useState<TodayRouteStop | null>(null);
  const [planMode, setPlanMode] = useState<"route" | "search">("route");
  const { colors, colorScheme } = useAppTheme();
  const [guidanceStarted, setGuidanceStarted] = useState(false);
  const active = direct !== undefined && !destination ? undefined : directStop ?? route.stops.find((stop) => stop.id === route.execution.activeStopId && stop.status === "upcoming")
    ?? (previewStart === "1" && !guidanceStarted ? route.stops.find((stop) => stop.status === "upcoming") : undefined);
  const intelTarget = pickup ? pickup.stop : active;
  const [request, setRequest] = useState<Request | null>(null);
  const previewStops = useMemo(() => request?.stops.slice(0, request.exclusionPoints?.length ? 1 : request.stops.length)
    .map(stop => stop.id === request.stopId ? { ...stop, latitude: request.latitude, longitude: request.longitude } : stop) ?? [], [request]);
  const [message, setMessage] = useState("Finding your location…");
  const [restrictionWarning, setRestrictionWarning] = useState("");
  const [restrictionNotice, setRestrictionNotice] = useState("");
  const warnedRestrictionStops = useRef(new Set<string>());
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const [routePlanOpen, setRoutePlanOpen] = useState(false);
  const [reportPickerOpen, setReportPickerOpen] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [feedbackRequest, setFeedbackRequest] = useState(0);
  const [liveLegs, setLiveLegs] = useState<{ legs: PlannedLeg[]; updatedAt: number; requestId: string } | null>(null);
  const savingRef = useRef(false);
  // Block taps and native callbacks immediately. Render the redirect from state.
  const endingNavigation = useRef(false);
  const [isEnding, setIsEnding] = useState(false);
  const [choices, setChoices] = useState<RouteChoice[]>([]);
  const [routeChoice, setRouteChoice] = useState("");
  const [homeDecision, setHomeDecision] = useState<typeof route | null>(null);
  const clearOnStart = useRef<(() => Promise<void>) | null>(null);
  const remaining = homeBase ? route.stops.filter(stop => stop.status === "upcoming").length : 0;
  const askAboutRoute = returnTo === "route" && homeBase && route.stops.length > 0 && homeDecision !== route &&
    !guidanceStarted && !routeChoice && choices.length > 0 && !failed;
  const stops = useMemo(() => directStop ? [directStop] : orderedNavigationStops(route), [route, directStop]);
  const activeStreetAddress = displayRouteStreet(active?.address ?? "");
  const activeKey = `${routePlanSignature(stops.slice(0, 24))}:${active?.address}:${active?.name}:${retry}`;

  useEffect(() => {
    let current = true;
    if (openedByStaleActivity || !active || !NavigationView || !isReady) return;
    const lookup = new AbortController();
    clearOnStart.current = null;
    setHomeDecision(null);
    setChoices([]);
    setDirectArrived(false);
    setRouteChoice("");
    setMessage("Finding your location…");
    setFailed(false);
    setRestrictionWarning("");
    setRestrictionNotice("");
    setLiveLegs(null);
    setPanelOpen(false);
    void (async () => {
      try {
        const location = await foregroundLocation({
          signal: lookup.signal, accuracy: Location.Accuracy.High, prompt: true,
        });
        if (!current) return;
        if (!userId) throw new Error("Sign in before starting navigation so saved road restrictions can be checked.");
        const { restriction, warning } = !intelTarget || intelTarget.freightIqStop === false
          ? { restriction: null, warning: "" }
          : await readNavigationRoadRestriction(userId, intelTarget.id, startupRecovery.offline());
        const speedLimits = await navigationSpeedLimits(userId);
        if (!current) return;
        setMessage("Calculating directions…");
        const timeout = setTimeout(() => lookup.abort(), 4500);
        const waypoint = restriction || (homeBase && directDestination) ? null
          : await arrivalWaypoint(active, location.coords, lookup.signal);
        clearTimeout(timeout);
        if (!current) return;
        setRestrictionNotice(restriction ? warning : "");
        const next = {
          homeBase: homeBase && !!directDestination,
          speedLimits,
          restrictedRoad: restriction?.coordinates ?? [],
          exclusionPoints: restriction?.exclusionPoints ?? [],
          id: `${active.id}:${Date.now()}`, stopId: active.id, name: active.name,
          latitude: active.lat, longitude: active.lng,
          originLatitude: location.coords.latitude, originLongitude: location.coords.longitude,
          dark: colorScheme === "dark",
          preview: !guidanceStarted,
          stops: stops.slice(0, 24).map((stop) => ({
            id: stop.id,
            name: stop.name,
            street: displayRouteStreet(stop.address),
            latitude: stop.lat,
            longitude: stop.lng,
            ...(stop.id === active.id && waypoint ? waypoint : {}),
          })),
        };
        setRequest(next);
      } catch (error) {
        if (current) {
          setRequest(null);
          setFailed(true);
          setMessage(error instanceof Error ? error.message : "Could not find your location. Try again.");
        }
      }
    })();
    return () => { current = false; lookup.abort(); };
    // Saved stop changes rebuild the ordered window. Theme updates are native props.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeKey, isReady, userId, openedByStaleActivity]);

  // Native guidance stops immediately, even with the screen locked. Wait for
  // this screen to be visible before popping it so another screen is never lost.
  const focused = useIsFocused();
  const navigation = useNavigation();
  const askingToLeave = useRef(false);
  const openingBoard = useRef(false);
  useEffect(() => {
    traceNavigation("screen-open");
    const remove = navigation.addListener("beforeRemove", ({ data }) => {
      const type = data.action.type;
      traceNavigation(type === "GO_BACK" || type === "POP" ? "stack-back"
        : type === "REPLACE" ? "stack-replace" : "stack-other");
    });
    return () => { remove(); traceNavigation("screen-removed"); };
  }, [navigation]);
  useEffect(() => {
    traceNavigation(focused ? "focused" : "covered");
    if (focused) openingBoard.current = false;
  }, [focused]);
  useEffect(() => {
    if (guidanceStarted) traceNavigation("guidance-started");
  }, [guidanceStarted]);
  useEffect(() => {
    if (isEnding || !isReady) return;
    if (openedByStaleActivity) traceNavigation("stale-link");
    else if (direct === undefined && !active) traceNavigation("no-active-stop");
  }, [isEnding, isReady, openedByStaleActivity, direct, active]);

  // Protect active guidance only. Never hold an auth replacement or a route reset.
  usePreventRemove(guidanceStarted && !!active && !isEnding, ({ data }) => {
    const action = data.action;
    if (endingNavigation.current || (action.type !== "GO_BACK" && action.type !== "POP")) {
      navigation.dispatch(action);
      return;
    }
    traceNavigation("back-blocked");
    if (askingToLeave.current || !navigation.isFocused() || savingRef.current) return;
    askingToLeave.current = true;
    const cancel = () => { askingToLeave.current = false; };
    Alert.alert("Leave navigation?", directDestination
      ? "This will close guidance to this destination."
      : "Your route will stay active. Tap Resume in Today’s Route to return.", [
      { text: "Keep Navigating", style: "cancel", onPress: cancel },
      { text: "Leave", onPress: () => {
        cancel();
        if (!navigation.isFocused() || endingNavigation.current) return;
        traceNavigation("back-confirmed");
        navigation.dispatch(action);
      } },
    ], { cancelable: true, onDismiss: cancel });
  });
  const [arrivedHomeTrip, setArrivedHomeTrip] = useState<string | null>(null);
  useEffect(() => {
    if (!arrivedHomeTrip || arrivedHomeTrip !== request?.id || !focused || routePlanOpen ||
        !homeBase || !directDestination || busy) return;
    const finish = () => {
      if (AppState.currentState !== "active" || endingNavigation.current) return;
      endingNavigation.current = true;
      setIsEnding(true);
      traceNavigation("home-arrival");
      router.back();
      DeviceEventEmitter.emit("freightiq:arrived-home");
    };
    const listener = AppState.addEventListener("change", finish);
    finish();
    return () => listener.remove();
  }, [arrivedHomeTrip, request?.id, focused, routePlanOpen, homeBase, directDestination, busy, router]);

  const save = async (action: () => Promise<void>) => {
    if (savingRef.current || endingNavigation.current) return;
    savingRef.current = true;
    setBusy(true);
    try { await action(); }
    catch { Alert.alert("Change not saved", "Your current stop is unchanged. Please try again."); }
    finally { savingRef.current = false; setBusy(false); }
  };
  const endNavigation = () => save(async () => {
    // The saved route can lose its active stop before router.back() takes effect.
    endingNavigation.current = true;
    setIsEnding(true);
    try {
      traceNavigation("user-end");
      if (!directDestination && !keptPickup) await endExecution();
      router.back();
    } catch (error) {
      endingNavigation.current = false;
      setIsEnding(false);
      throw error;
    }
  });

  const onState = ({ nativeEvent: event }: { nativeEvent: StateEvent }) => {
    if (endingNavigation.current || event.requestId !== request?.id || event.stopId !== active?.id) return;
    observeGuidance(event.state, event.requestId, event.stopId);
    if (event.state === "costReroute" || event.state === "costRecovery") return;
    if (event.state === "progress" && guidanceStarted &&
        (AppState.currentState !== "active" || directArrived || route.execution.arrival?.stopId === active.id)) return;
    if (event.state === "reportCondition") {
      const openReport = (index: number) => {
        const report = QUICK_OPERATIONS_REPORTS[index];
        if (report) router.push({
          pathname: "/navigation-operations/compose",
          params: { quickDraft: "1", quickReport: report.id },
        } as never);
      };
      if (Platform.OS === "ios") {
        ActionSheetIOS.showActionSheetWithOptions({
          title: "Report a Condition",
          options: [...QUICK_OPERATIONS_REPORTS.map((report) => report.label), "Cancel"],
          cancelButtonIndex: QUICK_OPERATIONS_REPORTS.length,
        }, openReport);
      } else {
        setReportPickerOpen(true);
      }
      return;
    }
    if (event.state === "closed") {
      traceNavigation("native-close");
      clearOnStart.current = null;
      // A native cancellation has already stopped the controller. Do not pop
      // a board presented above it or leave a stopped controller underneath.
      if (!navigation.isFocused()) {
        setRetry(value => value + 1);
        return;
      }
      endingNavigation.current = true;
      router.back();
      return;
    }
    if (event.state === "loading" && guidanceStarted) {
      setFailed(false);
      setMessage("Restoring navigation…");
    }
    if (event.state === "preview" && !guidanceStarted && !routeChoice && event.choices?.length) {
      setChoices(event.choices);
      setMessage("");
    }
    if (event.state === "started" || (event.state === "progress" && !guidanceStarted)) {
      // Only consume the driver's choice once the selected preview has started.
      // Cancel, failed previews and unrelated navigation never clear a route.
      if (homeBase && routeChoice && clearOnStart.current) {
        const clear = clearOnStart.current;
        clearOnStart.current = null;
        void clear().catch(() => Alert.alert("Check Today’s Route", "Home Base navigation started. We couldn’t confirm that your route was cleared."));
      }
      if (restrictionNotice && !warnedRestrictionStops.current.has(event.stopId)) {
        warnedRestrictionStops.current.add(event.stopId);
        Alert.alert("Previously flagged road", restrictionNotice, [{ text: "OK" }]);
      }
      setGuidanceStarted(true);
      setChoices([]);
      setMessage("");
    }
    if (event.state === "restriction") setRestrictionWarning(event.message);
    if ((event.state === "started" || event.state === "progress") && event.legs?.length &&
        event.legs.every((leg, index) => leg.stopId === stops[index]?.id && Number.isFinite(leg.seconds) && leg.seconds >= 0 && Number.isFinite(leg.meters) && leg.meters >= 0)) {
      const updatedAt = Date.now();
      const { legs, requestId } = event;
      setLiveLegs((previous) => {
        if (previous?.requestId === requestId) {
          if (event.state === "started" || updatedAt - previous.updatedAt < 5_000) return previous;
          // Retain at most one current estimate. Refresh even unchanged ETAs once a minute.
          if (updatedAt - previous.updatedAt < 60_000 && previous.legs.length === legs.length &&
              legs.every((leg, i) => leg.stopId === previous.legs[i].stopId &&
                leg.seconds === previous.legs[i].seconds && leg.meters === previous.legs[i].meters)) return previous;
        }
        return { legs, updatedAt, requestId };
      });
    }
    if (event.state === "error") traceNavigation("native-error");
    // If the SDK cannot preview the adjusted route, retry once with the original pin.
    if (event.state === "error" && request && !guidanceStarted && !routeChoice &&
        (request.stops[0]?.latitude !== request.latitude || request.stops[0]?.longitude !== request.longitude)) {
      setChoices([]);
      setRequest({ ...request, id: request.id + ":pin", stops: previewStops });
      return;
    }
    if (event.state === "error") { clearOnStart.current = null; setChoices([]); setFailed(true); setMessage(event.message); }
    // Native arrival may follow immediately after a completion write. Queue it in
    // the provider rather than dropping it behind the driver's tap guard.
    if (event.state === "arrived" || event.state === "arrivedNearby") {
      if (homeBase && directDestination && request.homeBase) {
        setArrivedHomeTrip(request.id);
        return;
      }
      if (directDestination || keptPickup) { setDirectArrived(true); return; }
      void arrive(event.stopId, event.state === "arrivedNearby" ? "proximity" : "mapbox").catch(() => {
        Alert.alert("Arrival not saved", "You can still tap Complete Stop. Your route remains saved.");
      });
    }
  };
  if (!isEnding && (openedByStaleActivity || (direct === undefined && !active)) && isReady) {
    return <Redirect href="/(tabs)/route" />;
  }

  return (
    <SafeAreaView edges={["top"]} style={[styles.screen, { backgroundColor: colors.background }]}>
      {askAboutRoute && (
        <Modal transparent onRequestClose={() => router.back()}>
          <View style={styles.reportBackdrop}>
            <ScrollView bounces={false} style={[styles.reportCard, { backgroundColor: colors.surface }]} contentContainerStyle={styles.reportOptions}>
              <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>Head back to Home Base?</Text>
              <Text style={[styles.homeCopy, { color: colors.textSecondary }]}>
                {remaining > 0
                  ? `You have ${remaining} unfinished ${remaining === 1 ? "stop" : "stops"}. Keep your route to resume later, or clear all stops, including completed ones, when navigation starts.`
                  : `You’ve completed ${route.stops.length === 1 ? "your only stop" : `all ${route.stops.length} stops`}. Keep today’s route or clear it when navigation starts?`}
              </Text>
              <AppButton onPress={() => {
                clearOnStart.current = null;
                setHomeDecision(route);
              }}>Keep Route</AppButton>
              <AppButton variant="secondary" style={{ borderColor: colors.danger }} textStyle={{ color: colors.danger }} onPress={() => {
                clearOnStart.current = () => clearRoute(route);
                setHomeDecision(route);
              }}>Clear Route</AppButton>
              <AppButton variant="tertiary" onPress={() => router.back()}>Cancel</AppButton>
            </ScrollView>
          </View>
        </Modal>
      )}
      {Platform.OS === "android" ? (
        <Modal transparent visible={reportPickerOpen} onRequestClose={() => setReportPickerOpen(false)}>
          <View style={styles.reportBackdrop}>
            <ScrollView bounces={false} style={[styles.reportCard, { backgroundColor: colors.surface }]} contentContainerStyle={styles.reportOptions}>
              <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>Report a Condition</Text>
              {QUICK_OPERATIONS_REPORTS.map((report) => (
                <AppButton key={report.id} onPress={() => {
                  setReportPickerOpen(false);
                  router.push({ pathname: "/navigation-operations/compose", params: { quickDraft: "1", quickReport: report.id } } as never);
                }}>{report.label}</AppButton>
              ))}
              <AppButton variant="secondary" onPress={() => setReportPickerOpen(false)}>Cancel</AppButton>
            </ScrollView>
          </View>
        </Modal>
      ) : null}
      <RoutePlanSheet initialMode={planMode} visible={routePlanOpen} onClose={() => setRoutePlanOpen(false)}
        liveLegs={liveLegs} duringGuidance
        onPickupAdded={homeBase ? (id, stop) => {
          setVisit({ id, stop, userId });
          setPanelOpen(false);
          setRoutePlanOpen(false);
        } : undefined} />
      {intelStop ? <NavigationStopIntel stop={intelStop} duringGuidance onClose={() => setIntelStop(null)} /> : null}
      <View style={styles.map}>
        {active && request && NavigationView ? <NavigationView style={styles.map} request={request} routeChoice={routeChoice} feedbackRequest={feedbackRequest} bottomInset={panelHeight + Math.max(insets.bottom, 12) + 16} dark={colorScheme === "dark"} onState={onState} /> : null}
        {active && !guidanceStarted && choices.length === 0 ? (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]} />
        ) : null}
        {message && active ? <View style={[styles.notice, { backgroundColor: colors.surface }]}>
          <Text style={{ color: colors.textPrimary }}>{message}</Text>
          {failed
            ? <AppButton variant="secondary" onPress={() => setRetry((value) => value + 1)}>Try Again</AppButton>
            : <ActivityIndicator color={colors.textPrimary} />}
          {!guidanceStarted && <AppButton variant="secondary" onPress={() => router.back()}>{backLabel}</AppButton>}
        </View> : null}
        {!isReady ? <ActivityIndicator style={styles.emptyState} color={colors.textPrimary} /> : null}
        {isReady && direct !== undefined && !destination ? <View style={styles.emptyState}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>Destination unavailable</Text>
          <Text style={{ color: colors.textSecondary }}>{missingDestinationMessage}</Text>
        </View> : null}
        {!NavigationView && active ? <Text style={{ color: colors.textPrimary }}>Embedded navigation needs the new iPhone development build.</Text> : null}
        {!guidanceStarted && !routeChoice && choices.length > 0 && request && active ? (
          <RoutePreview
            key={JSON.stringify([request.id, userId])}
            userId={userId}
            choices={choices}
            backLabel={backLabel}
            previewStops={previewStops}
            starting={busy}
            onCancel={() => router.back()}
            onStart={(index) => void save(async () => {
              if (!directDestination && previewStart === "1" && route.execution.status !== "active") await startExecution();
              setChoices([]);
              setMessage("Starting navigation…");
              setRouteChoice(request.id + "|" + index);
            })}
          />
        ) : null}
      </View>
      {(!active || guidanceStarted) && <View onLayout={(event) => setPanelHeight(event.nativeEvent.layout.height)} style={[styles.controls, { backgroundColor: colors.surface, borderColor: colors.border, bottom: Math.max(insets.bottom, 12) }]}>
      {active ? <>
        {restrictionWarning ? <Text accessibilityLiveRegion="polite" style={{ color: colors.accentStrong, fontSize: 15, fontWeight: "600", textAlign: "center", paddingVertical: 6 }}>
          ⚠ {restrictionWarning}
        </Text> : null}
        <Pressable onLayout={(event) => setPanelHeaderHeight(event.nativeEvent.layout.height)} accessibilityRole="button" accessibilityLabel={panelOpen ? "Collapse navigation controls" : "Expand navigation controls"} accessibilityState={{ expanded: panelOpen }} onPress={() => setPanelOpen((open) => !open)} style={styles.grabberTarget}>
          <View style={[styles.grabber, { backgroundColor: colors.textSecondary }]} />
          {directArrived || (!directDestination && route.execution.arrival?.stopId === active.id) ? (
            <Text style={[styles.actionLabel, { color: colors.textPrimary, textAlign: "center" }]}>Arrived</Text>
          ) : liveLegs?.legs[0]?.stopId === active.id ? <View style={styles.metricsTarget}>
            {Platform.OS === "android"
              ? <AndroidTripSummary arrival={liveLegs.updatedAt + liveLegs.legs[0].seconds * 1000} {...liveLegs.legs[0]} />
              : <RouteMetrics arrival={liveLegs.updatedAt + liveLegs.legs[0].seconds * 1000} {...liveLegs.legs[0]} />}
          </View> : null}
        </Pressable>
        {panelOpen ? <ScrollView
          style={[styles.expandedControls, { maxHeight: expandedControlsMaxHeight }]}
          contentContainerStyle={styles.expandedContent}
          showsVerticalScrollIndicator
          persistentScrollbar={Platform.OS === "android"}
        >
          <Pressable disabled={intelTarget?.freightIqStop === false} onPress={() => setIntelStop(pickup ? { ...active, ...pickup.stop, freightIqStop: pickup.stop.freightIqStop ?? true } : active)} accessibilityRole="button" accessibilityLabel={`View ${active.name} stop Intel`} style={styles.business}>
            <Text numberOfLines={2} style={[styles.title, { color: colors.textPrimary, flex: 1 }]}>{displayStopName(active.name)}</Text>
            {intelTarget?.freightIqStop !== false && <View style={styles.intelAction}>
              <Text style={[styles.intelLabel, { color: colors.accentStrong }]}>Stop Intel</Text>
              <AppIcon name="chevronRight" color={colors.accentStrong} size={20} />
            </View>}
          </Pressable>
          {activeStreetAddress ? <Text style={[styles.streetAddress, { color: colors.textSecondary }]}>
            {activeStreetAddress}
          </Text> : null}
          {canAddPickup && (
            <View style={[styles.group, { backgroundColor: colors.background }]}>
              <NavigationAction icon="add" label="Add Stop" disabled={busy || !isReady} onPress={() => {
                if (isStale) {
                  Alert.alert("Route from an earlier day", "Keep or replace the earlier route in Today’s Route before adding a stop.");
                  return;
                }
                setPlanMode("search");
                setRoutePlanOpen(true);
              }} />
            </View>
          )}
          {!destination && <View style={styles.toolbar}>
            <AppButton size="compact" variant="tertiary" onPress={() => { setPlanMode("route"); setRoutePlanOpen(true); }}>View Route</AppButton>
          </View>}
          <View style={[styles.group, { backgroundColor: colors.background }]}>
            <NavigationAction icon="operations" label="Operations Board" onPress={() => {
              if (openingBoard.current || !navigation.isFocused()) return;
              openingBoard.current = true;
              traceNavigation("board-open");
              router.push("/navigation-operations" as never);
            }} />
            <OperationsDrivingAlertControl origin="route" navigationRow />
          </View>
          {!directDestination && (
          <View style={[styles.group, { backgroundColor: colors.background }]}>
            <NavigationAction icon="complete" label="Complete Stop" disabled={busy || !isReady} onPress={() => void save(() => completeStop(active.id, true))} />
            {!pickup && <NavigationAction icon="route" label="Skip for Now" disabled={busy || !isReady || stops.length < 2} onPress={() => void save(skipActiveStop)} />}
          </View>
          )}
          <View style={[styles.group, { backgroundColor: colors.background }]}>
            {!destination && (
            <Pressable accessibilityRole="button" onPress={() => { setPlanMode("search"); setRoutePlanOpen(true); }} style={styles.action}>
              <AppIcon name="add" color={colors.accentStrong} /><Text style={[styles.actionLabel, { color: colors.textPrimary }]}>Add Stop</Text>
            </Pressable>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: busy || !isReady }}
              disabled={busy || !isReady}
              onPress={() => void endNavigation()}
              style={styles.action}
            >
              <AppIcon name="close" color={colors.danger} /><Text style={[styles.actionLabel, { color: colors.danger }]}>End Navigation</Text>
            </Pressable>
          </View>
          <View style={[styles.group, { backgroundColor: colors.background }]}>
            <NavigationAction icon="map" label="Report a Map Issue" onPress={() => setFeedbackRequest((value) => value + 1)} />
          </View>
        </ScrollView> : null}
      </> : <AppButton size="compact" variant="secondary" style={{ alignSelf: "center" }}
        onPress={() => router.back()}>{returnTo === "route" ? "Back to Route" : "Back to Map"}</AppButton>}
      </View>}
    </SafeAreaView>
  );
}

function RoutePreview({ userId, choices, previewStops, starting, backLabel, onCancel, onStart }: {
  userId: string | null;
  choices: RouteChoice[];
  backLabel: string;
  previewStops: Request["stops"];
  starting: boolean;
  onCancel: () => void;
  onStart: (index: number) => void;
}) {
  const { colors, colorScheme } = useAppTheme();
  const destination = previewStops[previewStops.length - 1];
  const insets = useSafeAreaInsets();
  const map = useRef<MapView>(null);
  const [selected, setSelected] = useState(choices[0].index);
  const [notice, setNotice] = useState<"checking" | "needed" | "visible" | "skip">("checking");
  useEffect(() => {
    // Check during preview. A slow or unavailable service must not hold up guidance.
    if (!userId || startupRecovery.offline()) {
      setNotice("skip");
      return;
    }
    let current = true;
    const timer = setTimeout(() => { if (current) setNotice("skip"); }, 1500);
    void needsNavigationDisclosure(userId).then(needed => {
      clearTimeout(timer);
      if (current) setNotice(state => state === "checking" && needed ? "needed" : "skip");
    });
    return () => { current = false; clearTimeout(timer); };
  }, [userId]);
  const [stepsOpen, setStepsOpen] = useState(false);
  const [stepsRouteIndex, setStepsRouteIndex] = useState(choices[0].index);
  const stepsRoute = choices.find((choice) => choice.index === stepsRouteIndex) ?? choices[0];
  const steps = useMemo(() => stepsRoute.steps?.filter((step) =>
    typeof step.instruction === "string" && step.instruction.trim() &&
    Number.isFinite(step.meters) && step.meters >= 0 &&
    Number.isInteger(step.legIndex) && step.legIndex >= 0) ?? [], [stepsRoute]);
  const multipleStops = steps.some((step) => step.legIndex > 0);
  const [mapReady, setMapReady] = useState(false);
  const [mapLaidOut, setMapLaidOut] = useState(false);
  useEffect(() => {
    if (!mapReady || !mapLaidOut) return;
    map.current?.fitToCoordinates(
      [...choices.flatMap((choice) => choice.coordinates), ...previewStops.map((stop) => ({ latitude: stop.latitude, longitude: stop.longitude }))],
      { edgePadding: { top: 36, left: 36, right: 36, bottom: 36 }, animated: false },
    );
  }, [choices, previewStops, mapLaidOut, mapReady]);
  const fastest = Math.min(...choices.map((choice) => choice.seconds));
  return (
    <SafeAreaView edges={["bottom"]} style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]}>
      <View style={styles.previewHeader}>
        <AppIcon name="deliveryZone" color={colors.accentStrong} size={22} />
        <Text numberOfLines={2} accessibilityRole="header" style={[styles.destinationTitle, { color: colors.textPrimary }]}>{previewStops.length} {previewStops.length === 1 ? "stop" : "stops"}</Text>
      </View>
      <MapView
        ref={map}
        style={styles.map}
        userInterfaceStyle={colorScheme === "dark" ? "dark" : "light"}
        onLayout={() => setMapLaidOut(true)}
        onMapReady={() => setMapReady(true)}
      >
        {[...choices].sort((a, b) => Number(a.index === selected) - Number(b.index === selected)).map((choice) => (
          <Polyline
            key={choice.index}
            coordinates={choice.coordinates}
            strokeColor={choice.index === selected ? "#1679E5" : "#617B9A"}
            strokeWidth={choice.index === selected ? 6 : 4}
            tappable
            onPress={() => { if (!starting) setSelected(choice.index); }}
          />
        ))}
        {previewStops.map((stop, index) => (
          <Marker key={stop.id} coordinate={{ latitude: stop.latitude, longitude: stop.longitude }}
            title={`${index + 1}. ${displayStopName(stop.name)}`} anchor={{ x: 0.5, y: 0.5 }}>
            <View style={styles.previewStopMarker} collapsable={false}>
              <Text style={styles.previewStopNumber}>{index + 1}</Text>
            </View>
          </Marker>
        ))}
      </MapView>
      <View style={[styles.previewSheet, { backgroundColor: colors.background }]}>
        <View style={[styles.grabber, { backgroundColor: colors.border, alignSelf: "center", marginBottom: 4 }]} />
        {choices.map((choice) => {
          const minutes = Math.max(1, Math.round(choice.seconds / 60));
          const duration = minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} hr ${minutes % 60} min`;
          return (
            <View key={choice.index} style={[styles.previewChoice, {
              backgroundColor: colors.surface,
              borderColor: selected === choice.index ? colors.accentStrong : colors.border,
            }]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Select route: ${duration}, ${(choice.meters / 1609.344).toFixed(1)} miles`}
                accessibilityState={{ selected: selected === choice.index, disabled: starting }}
                disabled={starting}
                onPress={() => setSelected(choice.index)}
                style={styles.routeSelection}
              >
                <Text style={[styles.previewDuration, { color: colors.textPrimary }]}>
                  {duration}
                  {choices.length > 1 && choice.seconds === fastest ? " · Fastest" : ""}
                </Text>
                <Text style={{ color: colors.textSecondary }}>{(choice.meters / 1609.344).toFixed(1)} mi</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`View steps: ${duration}, ${(choice.meters / 1609.344).toFixed(1)} miles`}
                accessibilityState={{ disabled: starting }}
                disabled={starting}
                onPress={() => { setStepsRouteIndex(choice.index); setStepsOpen(true); }}
                style={styles.stepsAction}
              >
                <Text style={{ color: colors.accentStrong, fontSize: 15, fontWeight: "600" }}>Steps</Text>
                <AppIcon name="chevronRight" size={18} color={colors.accentStrong} />
              </Pressable>
            </View>
          );
        })}
        <View style={styles.previewActions}>
          <DestinationBackButton label={backLabel} onPress={onCancel}
            style={{ borderColor: colors.accentStrong, backgroundColor: colors.surface }} />
          <AppButton size="compact" disabled={starting || notice === "checking"} onPress={() => {
            if (notice === "needed") setNotice("visible");
            else onStart(selected);
          }}>
            {starting ? "Starting Navigation…" : "Start Navigation"}
          </AppButton>
        </View>
      </View>
      {notice === "visible" && userId && (
        <Modal transparent onRequestClose={() => setNotice("needed")}>
          <View style={styles.reportBackdrop}>
            <ScrollView bounces={false} style={[styles.reportCard, { backgroundColor: colors.surface }]} contentContainerStyle={styles.reportOptions}>
              <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>Built-in navigation</Text>
              <Text style={[styles.homeCopy, { color: colors.textSecondary }]}>
                Built-in navigation is currently included at no charge. A paid subscription may be required in the future.
              </Text>
              <AppButton onPress={() => {
                setNotice("skip");
                acknowledgeNavigationDisclosure(userId);
                onStart(selected);
              }}>Got It</AppButton>
            </ScrollView>
          </View>
        </Modal>
      )}
      <Modal transparent visible={stepsOpen} animationType="slide" onRequestClose={() => setStepsOpen(false)}>
        <View style={[styles.stepsBackdrop, { paddingTop: insets.top + 12 }]}>
          <View style={[styles.stepsSheet, { backgroundColor: colors.background, paddingBottom: insets.bottom }]}>
            <View style={styles.stepsHeader}>
              <Pressable accessibilityRole="button" accessibilityLabel="Close steps" onPress={() => setStepsOpen(false)} style={[styles.closeSteps, { backgroundColor: colors.surface }]}>
                <AppIcon name="close" color={colors.textPrimary} />
              </Pressable>
              <View style={{ flex: 1, gap: 4 }}>
                <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>Details</Text>
                <Text numberOfLines={2} style={{ color: colors.textSecondary, fontSize: 14 }}>To {destination?.name}</Text>
              </View>
            </View>
            <FlatList
              data={steps}
              keyExtractor={(_, index) => String(index)}
              contentContainerStyle={styles.stepsList}
              ListEmptyComponent={<Text style={{ color: colors.textSecondary }}>Steps are unavailable for this route.</Text>}
              renderItem={({ item, index }) => {
                const firstInLeg = index === 0 || steps[index - 1].legIndex !== item.legIndex;
                const distance = firstInLeg ? 0 : steps[index - 1].meters;
                const instruction = item.instruction.toLowerCase();
                const icon = /^(make a |make an )?u-turn/.test(instruction) ? "u-turn-left" : instruction.includes("roundabout") ? "roundabout-right" : /^(turn|keep|bear|take a sharp|make a sharp).*?\bleft\b/.test(instruction) ? "turn-left" : /^(turn|keep|bear|take a sharp|make a sharp).*?\bright\b/.test(instruction) ? "turn-right" : "straight";
                return (
                  <View style={[styles.stepRow, { backgroundColor: colors.surface, borderTopLeftRadius: index === 0 ? 18 : 0, borderTopRightRadius: index === 0 ? 18 : 0, borderBottomLeftRadius: index === steps.length - 1 ? 18 : 0, borderBottomRightRadius: index === steps.length - 1 ? 18 : 0 }]}>
                    <View style={styles.stepIcon}>
                      {firstInLeg ? <AppIcon name="navigation" color={colors.accentStrong} size={28} /> : <MaterialIcons name={icon} color={colors.textPrimary} size={32} />}
                    </View>
                    <View style={[styles.stepContent, { borderColor: colors.border }]}>
                      <Text style={[styles.stepDistance, { color: colors.textPrimary }]}>
                        {firstInLeg ? (multipleStops ? `To stop ${item.legIndex + 1}` : "From My Location") : distance < 160.934 ? `${Math.max(10, Math.round(distance * 3.28084 / 10) * 10)} ft` : `${(distance / 1609.344).toFixed(1)} mi`}
                      </Text>
                      <Text style={[styles.stepInstruction, { color: colors.textSecondary }]}>{displayPreviewInstruction(item.instruction, item.roadName, item.roadReference)}</Text>
                    </View>
                  </View>
                );
              }}
            />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function AndroidTripSummary({ arrival, seconds, meters }: { arrival: number; seconds: number; meters: number }) {
  const { colors } = useAppTheme();
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  const duration = seconds < 60 ? "<1 min" : minutes < 60
    ? `${minutes} min`
    : `${Math.floor(minutes / 60)} hr ${minutes % 60} min`;
  const eta = new Date(arrival).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return <View style={styles.tripSummary}>
    <Text style={[styles.tripDuration, { color: colors.textPrimary }]}>{duration}</Text>
    <Text style={[styles.actionLabel, { color: colors.textSecondary }]}>
      {(meters / 1609.344).toFixed(1)} mi · {eta} ETA
    </Text>
  </View>;
}

function NavigationAction({ icon, label, disabled, onPress }: {
  icon: AppIconName; label: string; disabled?: boolean; onPress: () => void;
}) {
  const { colors } = useAppTheme();
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={[styles.action, { opacity: disabled ? 0.4 : 1 }]}>
    <AppIcon name={icon} color={colors.accentStrong} />
    <Text style={[styles.actionLabel, { color: colors.textPrimary }]}>{label}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  previewStopMarker: { minWidth: 34, height: 34, paddingHorizontal: 6, borderRadius: 17, backgroundColor: "#FFD27A", borderWidth: 2, borderColor: "#171D20", alignItems: "center", justifyContent: "center" },
  previewStopNumber: { color: "#171D20", fontSize: 17, fontWeight: "700" },
  previewPanel: { padding: 12, gap: 6 },
  previewHeader: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingVertical: 12 },
  destinationTitle: { flex: 1, fontSize: 17, fontWeight: "600" },
  previewSheet: { paddingHorizontal: 16, paddingTop: 10, gap: 8, borderTopLeftRadius: 24, borderTopRightRadius: 24, marginTop: -18 },
  previewChoice: { flexDirection: "row", alignItems: "stretch", borderWidth: 1, borderRadius: 18, overflow: "hidden" },
  routeSelection: { flex: 1, padding: 14, gap: 4, justifyContent: "center" },
  previewDuration: { fontSize: 23, fontWeight: "700" },
  stepsAction: { flexDirection: "row", alignItems: "center", justifyContent: "center", minHeight: 44, paddingHorizontal: 14 },
  previewActions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8 },
  stepsBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.3)", justifyContent: "flex-end" },
  stepsSheet: { flex: 1, borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: "hidden" },
  stepsHeader: { flexDirection: "row", alignItems: "center", gap: 12, padding: 20 },
  closeSteps: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  stepsList: { paddingHorizontal: 16, paddingBottom: 16 },
  stepRow: { flexDirection: "row", paddingLeft: 12 },
  stepIcon: { width: 46, alignItems: "center", justifyContent: "center" },
  stepContent: { flex: 1, paddingVertical: 16, paddingRight: 16, gap: 4, borderBottomWidth: StyleSheet.hairlineWidth },
  stepDistance: { fontSize: 19, fontWeight: "700" },
  stepInstruction: { fontSize: 16, lineHeight: 23 },
  screen: { flex: 1 }, map: { flex: 1 }, controls: { position: "absolute", left: 12, right: 12, padding: 12, gap: 4, borderRadius: 28, borderWidth: StyleSheet.hairlineWidth },
  emptyState: { flex: 1, alignItems: "center", justifyContent: "center", gap: 8, padding: 24 },
  grabberTarget: { alignItems: "center", justifyContent: "center", minHeight: 44, paddingVertical: 6 },
  reportBackdrop: { flex: 1, justifyContent: "center", padding: 24, backgroundColor: "rgba(0,0,0,0.65)" },
  reportCard: { flexGrow: 0, borderRadius: 20 },
  reportOptions: { padding: 20, gap: 12 },
  homeCopy: { fontSize: 16, lineHeight: 23 },
  tripSummary: { alignItems: "center", gap: 2, paddingTop: 4 },
  tripDuration: { fontSize: 26, fontWeight: "700" },
  metricsTarget: { alignSelf: "stretch" },
  grabber: { width: 36, height: 4, borderRadius: 2 },
  business: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44, paddingVertical: 4, paddingHorizontal: 8 },
  streetAddress: { fontSize: 16, lineHeight: 22, paddingHorizontal: 8 },
  intelAction: { flexDirection: "row", alignItems: "center", flexShrink: 0, gap: 2 },
  intelLabel: { fontSize: 15, fontWeight: "600" },
  expandedControls: { flexGrow: 0 },
  expandedContent: { gap: 8 },
  group: { borderRadius: 18, overflow: "hidden" },
  action: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, minHeight: 48 },
  actionLabel: { fontSize: 17, fontWeight: "500" },
  title: { fontSize: 20, fontWeight: "700" }, row: { flexDirection: "row", gap: 12 },
  toolbar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 4 },
  notice: { position: "absolute", top: 16, left: 16, right: 16, padding: 16, borderRadius: 12, gap: 12 },
});
