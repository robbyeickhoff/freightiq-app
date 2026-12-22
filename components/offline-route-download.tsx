import { beginDownload, clearDownloadStatus, downloadWarning, interrupted, missingDownloadParts } from "@/utils/offline-download-status";
import Constants from "expo-constants";
import { useIsFocused } from "expo-router/react-navigation";
import { requireOptionalNativeModule } from "expo";
import * as Location from "expo-location";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Alert, AppState, Modal, Platform, ScrollView, Text, View } from "react-native";

import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { offlineStopCountLabel, OfflineStopsSheet, showOfflineStopLimit } from "@/components/offline-stops-sheet";
import { SequenceChoiceRow, SequenceRowDivider } from "@/components/sequence-choice-row";
import { AppButton } from "@/components/ui/app-button";
import { AppIcon } from "@/components/ui/app-icon";
import { useTodayRoute } from "@/context/todays-route-context";
import { readFreightIqOfflineSnapshots } from "@/utils/freightiq-stop-reads";
import { listOfflineStopSnapshots, listOfflineStopSummaries, saveOfflineStopSnapshots, OfflineStopLimitError, type OfflineStopSummary } from "@/utils/offline-stop-snapshots";
import { routeIntelStops, saveRouteIntel } from "@/utils/offline-route-intel";
import { supabase } from "@/utils/supabase";
import { Typography } from "@/constants/theme";
import { useAppTheme } from "@/context/theme-context";
import type { OfflineRouteBounds } from "@/utils/offline-route-coverage";
import { containsOfflinePoint, offlineRouteCorridor, type OfflineCoverage } from "@/utils/offline-route-corridor";
import { removeOfflineSpeedLimits, saveOfflineSpeedLimits } from "@/utils/verified-speed-limits";
import { offlineDownloadMessage, offlineRouteConnectionMessage, watchRouteConnection } from "@/utils/offline-download-message";
import { loadStopChanges } from "@/utils/stop-sync-queue";
import { clearOfflinePrivateNotes, replaceOfflinePrivateNotes } from "@/utils/offline-private-notes";
import { getAppLockEnabled } from "@/utils/app-lock";
import { abbreviateAddress } from "@/utils/address-display";
import { normalizeManifestRegion } from "@/utils/manifest-identity";
import { calculateRoutePlan } from "@/utils/route-plan";
import type { TodayRouteStop } from "@/utils/todays-route";

type OfflineNavigation = {
  addListener(event: "onOfflineDownloadProgress", listener: (event: { fraction: number }) => void): { remove(): void };
  offlineRouteCoverage(): Promise<OfflineCoverage | null>;
  downloadOfflineRoute(bounds: OfflineRouteBounds, geometryJSON: string): Promise<void>;
  downloadOfflineDeliveryZones?(zones: { latitude: number; longitude: number }[]): Promise<void>;
  cancelOfflineRouteDownload(): Promise<void>;
  removeOfflineRoute(): Promise<void>;
};

const downloadCancelledMessage = "Download cancelled.";

function checkMapConnection(signal: AbortSignal) {
  return fetch("https://api.mapbox.com/", { method: "HEAD", signal });
}

const navigation = (Platform.OS === "ios" || Platform.OS === "android")
  ? requireOptionalNativeModule<OfflineNavigation>(Platform.OS === "android" ? "FreightIQAndroidRouteModule" : "FreightIQNavigation")
  : null;

export async function isOfflineRouteReady(userId: string, stops: TodayRouteStop[], routeId: string) {
  if (!navigation || !stops.length) return false;
  const [coverage, snapshots, warning] = await Promise.all([
    navigation.offlineRouteCoverage(), listOfflineStopSummaries(userId), downloadWarning(userId, routeId),
  ]);
  return Boolean(!warning && coverage && stops.every((stop) => containsOfflinePoint(coverage, { latitude: stop.lat, longitude: stop.lng })) &&
    routeIntelStops(stops).every((stop) => snapshots.some((snapshot) => snapshot.stopId === stop.id)));
}

type OfflineRouteDownloadProps = {
  stops: TodayRouteStop[];
  enabled: boolean;
  showRemoveAction?: boolean;
  completed?: boolean;
  children: (action: ReactNode, savedStops: ReactNode) => ReactNode;
};

export function OfflineRouteDownload(props: OfflineRouteDownloadProps) {
  const { userId, route: { createdAt: routeId } } = useTodayRoute();
  if (!navigation?.offlineRouteCoverage) return <>{props.children(null, null)}</>;
  return <OfflineRouteControl key={JSON.stringify([userId, routeId])} native={navigation} {...props} />;
}

function OfflineRouteControl({ native, stops, enabled, showRemoveAction, completed, children }: OfflineRouteDownloadProps & {
  native: OfflineNavigation;
}) {
  const { colors } = useAppTheme();
  const { userId, route: { createdAt: routeId } } = useTodayRoute();
  const focused = useIsFocused();
  const currentUser = useRef(userId);
  useEffect(() => { currentUser.current = userId; }, [userId]);
  const [savedStops, setSavedStops] = useState<OfflineStopSummary[]>([]);
  const [manageOpen, setManageOpen] = useState(false);
  const snapshots = new Set(savedStops.map(item => item.stopId));
  const [savingIntel, setSavingIntel] = useState(false);
  const [savingZones, setSavingZones] = useState(false);
  const [warning, setWarning] = useState<string | null>(null);
  const downloadIncomplete = warning !== "";
  const revision = useRef(0);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [coverage, setCoverage] = useState<OfflineCoverage | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const operation = useRef<AbortController | null>(null);
  const downloadStarted = useRef(false);
  const mapsReady = enabled && stops.length > 0 && coverage && stops.every((stop) => containsOfflinePoint(coverage, { latitude: stop.lat, longitude: stop.lng }));
  const intelReady = Boolean(userId) && routeIntelStops(stops).every((stop) => snapshots.has(stop.id));
  const ready = mapsReady && intelReady && !downloadIncomplete;
  const canDownload = !completed && enabled && stops.length > 0;
  const reviewStops = coverage ? stops.map((stop, index) => {
    const mapsSaved = containsOfflinePoint(coverage, { latitude: stop.lat, longitude: stop.lng });
    const addressOnly = stop.freightIqStop === false;
    const intelSaved = snapshots.has(stop.id);
    return { stop, routeNumber: index + 1, mapsSaved, addressOnly, intelSaved,
      needsUpdate: !mapsSaved || (!addressOnly && !intelSaved) };
  }) : [];
  const stopsNeedingUpdate = reviewStops.filter((row) => row.needsUpdate);
  const updateCount = stopsNeedingUpdate.length;
  const orderedReviewStops = [...stopsNeedingUpdate, ...reviewStops.filter((row) => !row.needsUpdate)];


  const downloading = progress !== null;
  // Refresh the same saved copies after changes on the map, without restarting a download.
  useEffect(() => {
    if (!userId || !focused || manageOpen || downloading) return;
    let current = true;
    const refresh = () => {
      void listOfflineStopSummaries(userId).then(saved => {
        if (current && !operation.current) setSavedStops(saved);
      }).catch(() => { if (current && !operation.current) setSavedStops([]); });
    };
    refresh();
    const listener = AppState.addEventListener("change", state => { if (state === "active") refresh(); });
    return () => { current = false; listener.remove(); };
  }, [userId, focused, manageOpen, downloading]);

  useEffect(() => {
    let mounted = true;
    setWarning(null);
    setProgress(null);
    setSavingIntel(false);
    setCancelling(false);
    setDetailsOpen(false);
    setMessage("");
    const refresh = () => {
      if (operation.current) return;
      const version = ++revision.current;
      void Promise.all([native.offlineRouteCoverage(), userId ? downloadWarning(userId, routeId) : null])
        .then(([value, issue]) => {
          if (!mounted || version !== revision.current) return;
          setWarning(issue);
          setCoverage(value);
        }).catch(() => {
          if (mounted && version === revision.current) setCoverage(null);
        });
    };
    refresh();
    const appState = AppState.addEventListener("change", (state) => { if (state === "active") refresh(); });
    const listener = native.addListener("onOfflineDownloadProgress", ({ fraction }) => {
      if (operation.current && Number.isFinite(fraction)) setProgress(Math.min(99, Math.round(fraction * 100)));
    });
    return () => {
      mounted = false;
      appState.remove();
      listener.remove();
      if (operation.current) {
        operation.current.abort();
        if (downloadStarted.current) void native.cancelOfflineRouteDownload().catch(() => {});
      }
    };
  }, [native, userId, routeId]);

  useEffect(() => {
    if (message !== downloadCancelledMessage) return;
    const timeout = setTimeout(() => {
      setMessage(current => current === downloadCancelledMessage ? "" : current);
    }, 3_000);
    return () => clearTimeout(timeout);
  }, [message]);

  useEffect(() => {
    if (!focused || message !== offlineRouteConnectionMessage) return;
    function clearHint() {
      setMessage(current => current === offlineRouteConnectionMessage ? "" : current);
    }
    let stop = AppState.currentState === "active" ? watchRouteConnection(checkMapConnection, clearHint) : undefined;
    const listener = AppState.addEventListener("change", state => {
      stop?.();
      stop = state === "active" ? watchRouteConnection(checkMapConnection, clearHint, true) : undefined;
    });
    return () => {
      listener.remove();
      stop?.();
    };
  }, [focused, message]);

  async function download() {
    if (operation.current || busy || !canDownload || !userId) return;
    const controller = new AbortController();
    operation.current = controller;
    const owner = userId;
    const assertCurrent = () => {
      if (controller.signal.aborted || currentUser.current !== owner || operation.current !== controller) {
        throw new Error("Download cancelled.");
      }
    };
    const check = async () => {
      assertCurrent();
      const { data, error } = await supabase.auth.getSession();
      assertCurrent();
      if (error) throw error;
      if (data.session?.user.id !== owner) throw new Error("Sign in again before downloading your route.");
    };
    setProgress(0);
    setMessage("");
    let timedOut = false;
    let checkingConnection = true;
    const timeOut = () => {
      timedOut = true;
      controller.abort();
    };
    let timeout = setTimeout(timeOut, 5_000);
    let rejectPreparation: (error: Error) => void = () => {};
    const preparationCancelled = new Promise<never>((_, reject) => { rejectPreparation = reject; });
    const onAbort = () => rejectPreparation(new Error("Route preparation cancelled."));
    controller.signal.addEventListener("abort", onAbort, { once: true });
    try {
      const corridor = await Promise.race([preparationCancelled, (async () => {
        // Check the map service before sign-in can attempt a session refresh.
        await checkMapConnection(controller.signal);
        assertCurrent();
        checkingConnection = false;
        clearTimeout(timeout);
        timeout = setTimeout(timeOut, 30_000);
        await check();
        const permission = await Location.requestForegroundPermissionsAsync();
        assertCurrent();
        if (!permission.granted) throw new Error("Allow location access to prepare your route.");
        const location = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
        assertCurrent();
        const plan = await calculateRoutePlan(location.coords, stops, Constants.expoConfig?.extra?.mapboxPublicToken ?? "", controller.signal);
        assertCurrent();
        const corridor = offlineRouteCorridor(plan.coordinates);
        if (!corridor) throw new Error("This route covers too much area for one offline download.");
        await check();
        return corridor;
      })()]);
      clearTimeout(timeout);
      controller.signal.removeEventListener("abort", onAbort);
      assertCurrent();
      revision.current++;
      const status = await beginDownload(owner, routeId);
      try {
        assertCurrent();
        downloadStarted.current = true;
        await native.downloadOfflineRoute(corridor.bounds, corridor.geometryJSON);
      } catch (error) {
        await status.rollback();
        throw error;
      }
      setWarning(interrupted);
      const installed = await native.offlineRouteCoverage();
      await check();
      setCoverage(installed);
      if (!installed || !stops.every((stop) => containsOfflinePoint(installed, { latitude: stop.lat, longitude: stop.lng }))) throw new Error("Offline download could not be verified. Please try again.");
      setSavingIntel(true);
      await saveOfflineSpeedLimits(owner, installed, check);
      const pendingChanges = await loadStopChanges(owner);
      const pendingCreateIds = new Set(pendingChanges.filter(change => change.kind === "create").map(change => change.stopId));
      const result = await saveRouteIntel(stops, {
        check,
        pendingCreateIds,
        read: (ids) => readFreightIqOfflineSnapshots(ids, controller.signal),
        save: (payloads) => saveOfflineStopSnapshots(owner, payloads),
        load: () => listOfflineStopSnapshots(owner),
      });
      await check();
      let zonesFailed = false;
      if (native.downloadOfflineDeliveryZones) {
        const targets = new Set(routeIntelStops(stops).map((stop) => stop.id));
        const zones = result.saved.flatMap(({ stopId, stop }) =>
          targets.has(stopId) && typeof stop.entrance_lat === "number" && typeof stop.entrance_lng === "number"
            && Number.isFinite(stop.entrance_lat) && Number.isFinite(stop.entrance_lng)
            ? [{ latitude: stop.entrance_lat, longitude: stop.entrance_lng }]
            : [],
        );
        if (zones.length) {
          setSavingZones(true);
          try {
            await native.downloadOfflineDeliveryZones(zones);
          } catch {
            await check();
            zonesFailed = true;
          } finally {
            setSavingZones(false);
          }
        }
      }
      await check();
      let privateNotesFailed = false;
      try {
        const ids = routeIntelStops(stops).map((stop) => stop.id);
        await replaceOfflinePrivateNotes(owner, async () => {
          if (!ids.length || !(await getAppLockEnabled(owner))) return [];
          const { data, error } = await supabase.from("mfi_private_stop_notes")
            .select("stop_id,note").eq("user_id", owner).in("stop_id", ids)
            .abortSignal(controller.signal);
          if (error) throw error;
          return data ?? [];
        }, check);
      } catch {
        await check();
        privateNotesFailed = true;
      }
      await check();
      const overLimit = result.error instanceof OfflineStopLimitError;
      if (overLimit) showOfflineStopLimit(() => setManageOpen(true));
      const issue = missingDownloadParts(result.failed.length > 0 || result.deferred.length > 0, zonesFailed, privateNotesFailed);
      await status.finish(issue);
      assertCurrent();
      setWarning(issue);
      setMessage([
        result.deferred.length ? `Stop Intel will be available to download after these stops sync: ${result.deferred.join(", ")}.` : "",
        overLimit ? "Make room in Offline Stops, then update your download." :
        result.failed.length ? `Could not refresh Stop Intel for: ${result.failed.join(", ")}.` : "",
        zonesFailed ? "Delivery Zone close-ups could not be saved. Update the download to try again." : "",
        privateNotesFailed ? "Locked notes could not be saved offline. Update the download to try again." : "",
      ].filter(Boolean).join(" "));
    } catch (error) {
      if (currentUser.current !== owner || operation.current !== controller) return;
      if (checkingConnection && (timedOut || !controller.signal.aborted)) setMessage(offlineRouteConnectionMessage);
      else if (timedOut) setMessage("Route preparation timed out. Please try again.");
      else if (controller.signal.aborted) setMessage(downloadCancelledMessage);
      else setMessage(offlineDownloadMessage(error));
    } finally {
      clearTimeout(timeout);
      controller.signal.removeEventListener("abort", onAbort);
      if (operation.current === controller) {
        operation.current = null;
        downloadStarted.current = false;
        setProgress(null);
        setCancelling(false);
        setSavingIntel(false);
      }
    }
  }

  function confirmCancelDownload() {
    const controller = operation.current;
    if (!controller || cancelling) return;
    Alert.alert("Cancel offline download?", "You can start the download again from Today’s Route.", [
      { text: "Keep Downloading", style: "cancel" },
      { text: "Stop Download", style: "destructive", onPress: () => cancelDownload(controller) },
    ]);
  }

  function cancelDownload(controller: AbortController) {
    if (operation.current !== controller || controller.signal.aborted) return;
    if (downloadStarted.current) {
      setCancelling(true);
      requestAnimationFrame(() => {
        if (operation.current !== controller) return;
        controller.abort();
        void native.cancelOfflineRouteDownload().catch(() => {});
      });
      return;
    }
    operation.current = null;
    setProgress(null);
    setMessage(downloadCancelledMessage);
    controller.abort();
  }

  async function remove() {
    setBusy(true);
    setMessage("");
    try {
      revision.current++;
      await clearDownloadStatus();
      setWarning(null);
      await clearOfflinePrivateNotes();
      if (userId) await removeOfflineSpeedLimits(userId);
      await native.removeOfflineRoute();
      revision.current++;
      setCoverage(null);
    } catch {
      setMessage("Could not remove the download. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function confirmRemoveDownload() {
    Alert.alert("Remove route download?", "This removes offline maps, directions, speed limits and downloaded private notes. Your route and saved offline stops stay on this phone.", [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => { setDetailsOpen(false); void remove(); } },
    ]);
  }

  const savedLabel = offlineStopCountLabel(savedStops.length);
  const canManage = savedStops.length > 0 && Boolean(userId);
  const manage = canManage && !completed ? (
    <AppButton size="compact" variant="tertiary" disabled={busy || progress !== null}
      accessibilityLabel={"Manage " + savedLabel}
      style={[{ alignSelf: "center", paddingHorizontal: 2, gap: 0, borderRadius: 22 },
        stops.length > 1 && { width: 120, flexGrow: 1 }]}
      onPress={() => setManageOpen(true)}>
      <Text textBreakStrategy="balanced" style={{ ...Typography.supporting, fontWeight: "600", color: colors.accentStrong,
        flexShrink: 1, textAlign: "center" }}>{savedLabel}</Text>
      <AppIcon name="chevronRight" size={16} color={colors.accentStrong} />
    </AppButton>
  ) : null;
  const status = progress !== null
    ? cancelling ? "Cancelling…" : savingZones ? "Saving Delivery Zone maps…" : savingIntel ? "Saving stop Intel…" : progress === 0 ? "Preparing…" : `Downloading · ${progress}%`
    : ready ? "Offline Ready" : !canDownload && coverage ? "Offline Route Saved"
    : coverage ? "Update Needed" : "Download Offline";
  const buttonLabel = coverage && progress === null
    ? ready || !canDownload ? `View offline download. ${status}` : "Offline Update Needed"
    : status;
  const removeAction = coverage && userId && progress === null ? completed ? (
    <>
      <SequenceChoiceRow label="Remove Route Download" detail="Offline maps are still on this phone. Saved stops are managed separately."
        destructive disabled={busy} onPress={confirmRemoveDownload} />
      <SequenceRowDivider />
    </>
  ) : (
    <AppButton size="compact" variant="secondary" disabled={busy} onPress={confirmRemoveDownload}
      style={{ alignSelf: "flex-start", maxWidth: "100%", borderRadius: 22, borderColor: colors.danger }}
      textStyle={{ ...Typography.supporting, fontWeight: "700", color: colors.danger }}>
      Remove Download
    </AppButton>
  ) : null;
  const action = completed && progress === null ? (
    <>
      {canManage ? (
        <>
          <SequenceChoiceRow label={savedLabel} detail="Manage saved stop Intel" disabled={busy} onPress={() => setManageOpen(true)} />
          <SequenceRowDivider />
        </>
      ) : null}
      {removeAction}
      {message ? <Text accessibilityRole="alert" style={{ color: colors.textSecondary }}>{message}</Text> : null}
    </>
  ) : !canDownload && !coverage && progress === null && !message ? null : (
    <View style={completed ? { alignSelf: "flex-start", gap: 4 } : {
      flex: 1, minWidth: 130, alignItems: "center", gap: 4,
    }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: 4 }}>
        <AppButton size="compact" variant="secondary" disabled={busy || progress !== null || !userId}
          style={{ paddingHorizontal: 8, borderRadius: 22, flexShrink: 1 }}
          accessibilityLabel={buttonLabel}
          onPress={() => {
            if (coverage) setDetailsOpen(true);
            else void download();
          }}>
          <AppIcon name={ready && progress === null ? "complete" : "download"} size={20}
            color={ready && progress === null ? colors.success : colors.accentStrong} />
          <Text style={{ ...Typography.supporting, color: ready && progress === null ? colors.success : colors.textPrimary, fontWeight: "600", flexShrink: 1 }}
            accessibilityLiveRegion="polite">{status}</Text>
        </AppButton>
        {showRemoveAction ? removeAction : null}
        {progress !== null ? (
          <AppButton size="compact" variant="tertiary" disabled={cancelling} onPress={confirmCancelDownload}>Cancel</AppButton>
        ) : null}
      </View>
      {cancelling ? (
        <Text accessibilityRole="alert" accessibilityLiveRegion="polite"
          style={{ ...Typography.supporting, color: colors.textPrimary, textAlign: "center" }}>
          Cancel requested. Stopping the download…
        </Text>
      ) : message ? <Text accessibilityRole="alert" style={{ color: colors.textSecondary, textAlign: "center" }}>
        {mapsReady && downloadIncomplete && message !== downloadCancelledMessage && message !== offlineRouteConnectionMessage ? "Maps saved. See download details." : message}
      </Text> : null}
    </View>
  );
  return <>
    {children(action, manage)}
    {manageOpen ? (
      <OfflineStopsSheet userId={userId} stops={savedStops} onChange={setSavedStops} onClose={() => setManageOpen(false)} />
    ) : null}
    <Modal visible={detailsOpen} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setDetailsOpen(false)}>
      <SafeAreaProvider><SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 16, gap: 12 }}>
          <Text accessibilityRole="header" style={{ color: colors.textPrimary, fontSize: 22, fontWeight: "700", flex: 1 }}>Offline Download</Text>
          <AppButton size="compact" variant="secondary" style={{ borderRadius: 22 }} onPress={() => setDetailsOpen(false)}>Done</AppButton>
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }}>
          <View style={{ padding: 14, gap: 4, borderRadius: 16, backgroundColor: colors.surface }}>
            <Text accessibilityRole="header" style={{ color: ready ? colors.success : colors.accentStrong, fontSize: 18, fontWeight: "700" }}>
              {ready ? "Offline Ready" : !coverage ? "Download unavailable" : canDownload ? "Update needed" : "Download saved"}
            </Text>
            <Text style={{ color: colors.textSecondary }}>
              {ready ? "Use maps, directions, and saved stop Intel without a signal."
                : canDownload && updateCount > 0 ? `${updateCount} ${updateCount === 1 ? "stop needs" : "stops need"} an update.`
                : "Maps, directions and available stop Intel."}
            </Text>
          </View>
          {warning && coverage && !message ? <Text accessibilityRole="alert" style={{ color: colors.textSecondary }}>
            {warning}
          </Text> : null}
          {!ready && canDownload ? (
            <AppButton
              size="compact"
              variant="secondary"
              style={{ alignSelf: "center", borderRadius: 22 }}
              disabled={busy || progress !== null || !userId}
              onPress={() => { setDetailsOpen(false); void download(); }}
            >
              {downloadIncomplete ? "Retry Download" : "Update Download"}
            </AppButton>
          ) : null}
          {message ? <Text style={{ color: colors.textSecondary }}>{message}</Text> : null}
          {!coverage ? <Text style={{ color: colors.textSecondary }}>No verified offline download is available.</Text> : !stops.length ? <Text style={{ color: colors.textSecondary }}>Your download is saved. There are no current route stops to check.</Text> : orderedReviewStops.map(({ stop, routeNumber, mapsSaved, addressOnly, intelSaved, needsUpdate }) => {
            const stopStatus = addressOnly
              ? mapsSaved ? "Address-only stop · Route details saved" : "Address-only stop · Route details not downloaded"
              : !mapsSaved ? intelSaved ? "Route details not downloaded" : "Route details and Stop Intel not downloaded"
              : intelSaved ? "Intel and reports saved" : "Stop Intel not downloaded";
            const address = abbreviateAddress(stop.address.trim())
              .replace(/,\s*United States(?: of America)?\.?$/i, "")
              .replace(/,\s*([a-z ]+)\s+(\d{5})(?:-\d{4})?$/i, (match, region: string, zip: string) => {
                const code = normalizeManifestRegion(region);
                return /^[a-z]{2}$/.test(code) ? ", " + code.toUpperCase() + " " + zip : match;
              });
            return <View key={stop.id} style={{ padding: 14, gap: 4, borderRadius: 16, backgroundColor: colors.surface }}>
              <Text style={{ color: colors.textPrimary, fontWeight: "600" }}>{routeNumber}. {stop.name}</Text>
              <Text style={{ color: colors.textSecondary }}>{address}</Text>
              <Text style={{ color: needsUpdate ? colors.danger : colors.accentStrong }}>{stopStatus}</Text>
            </View>;
          })}
          {coverage ? <AppButton size="compact" variant="secondary" disabled={busy || progress !== null}
            style={{ alignSelf: "center", borderRadius: 22, borderColor: colors.danger }} textStyle={{ color: colors.danger }}
            onPress={confirmRemoveDownload}>Remove Download</AppButton> : null}
        </ScrollView>
      </SafeAreaView></SafeAreaProvider>
    </Modal>
  </>;
}
