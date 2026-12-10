import Constants from "expo-constants";
import { requireOptionalNativeModule } from "expo";
import * as Location from "expo-location";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Alert, AppState, Modal, Platform, ScrollView, Text, View } from "react-native";

import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { SequenceChoiceRow, SequenceRowDivider } from "@/components/sequence-choice-row";
import { AppButton } from "@/components/ui/app-button";
import { AppIcon } from "@/components/ui/app-icon";
import { useTodayRoute } from "@/context/todays-route-context";
import { readFreightIqOfflineSnapshots } from "@/utils/freightiq-stop-reads";
import { listOfflineStopSnapshots, saveOfflineStopSnapshots, type OfflineStopSnapshot } from "@/utils/offline-stop-snapshots";
import { routeIntelStops, saveRouteIntel } from "@/utils/offline-route-intel";
import { supabase } from "@/utils/supabase";
import { Typography } from "@/constants/theme";
import { useAppTheme } from "@/context/theme-context";
import type { OfflineRouteBounds } from "@/utils/offline-route-coverage";
import { containsOfflinePoint, offlineRouteCorridor, type OfflineCoverage } from "@/utils/offline-route-corridor";
import { removeOfflineSpeedLimits, saveOfflineSpeedLimits } from "@/utils/verified-speed-limits";
import { offlineDownloadMessage } from "@/utils/offline-download-message";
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

const navigation = (Platform.OS === "ios" || Platform.OS === "android")
  ? requireOptionalNativeModule<OfflineNavigation>(Platform.OS === "android" ? "FreightIQAndroidRouteModule" : "FreightIQNavigation")
  : null;

export async function isOfflineRouteReady(userId: string, stops: TodayRouteStop[]) {
  if (!navigation || !stops.length) return false;
  const [coverage, snapshots] = await Promise.all([
    navigation.offlineRouteCoverage(),
    listOfflineStopSnapshots(userId),
  ]);
  return Boolean(coverage && stops.every((stop) => containsOfflinePoint(coverage, { latitude: stop.lat, longitude: stop.lng })) &&
    routeIntelStops(stops).every((stop) => snapshots.some((snapshot) => snapshot.stopId === stop.id)));
}

type OfflineRouteDownloadProps = {
  stops: TodayRouteStop[];
  enabled: boolean;
  showRemoveAction?: boolean;
  completed?: boolean;
  children: (action: ReactNode) => ReactNode;
};

export function OfflineRouteDownload(props: OfflineRouteDownloadProps) {
  const { userId } = useTodayRoute();
  if (!navigation?.offlineRouteCoverage) return <>{props.children(null)}</>;
  return <OfflineRouteControl key={userId ?? "signed-out"} native={navigation} {...props} />;
}

function OfflineRouteControl({ native, stops, enabled, showRemoveAction, completed, children }: OfflineRouteDownloadProps & {
  native: OfflineNavigation;
}) {
  const { colors } = useAppTheme();
  const { userId } = useTodayRoute();
  const currentUser = useRef(userId);
  useEffect(() => { currentUser.current = userId; }, [userId]);
  const [intel, setIntel] = useState<{ userId: string; saved: OfflineStopSnapshot[] } | null>(null);
  const snapshots = intel?.userId === userId ? intel.saved : [];
  const [savingIntel, setSavingIntel] = useState(false);
  const [savingZones, setSavingZones] = useState(false);
  const [downloadIncomplete, setDownloadIncomplete] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [coverage, setCoverage] = useState<OfflineCoverage | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const operation = useRef<AbortController | null>(null);
  const mapsReady = enabled && stops.length > 0 && coverage && stops.every((stop) => containsOfflinePoint(coverage, { latitude: stop.lat, longitude: stop.lng }));
  const intelReady = Boolean(userId) && routeIntelStops(stops).every((stop) => snapshots.some((item) => item.stopId === stop.id));
  const ready = mapsReady && intelReady && !downloadIncomplete;
  const canDownload = !completed && enabled && stops.length > 0;
  const reviewStops = coverage ? stops.map((stop, index) => {
    const mapsSaved = containsOfflinePoint(coverage, { latitude: stop.lat, longitude: stop.lng });
    const addressOnly = stop.freightIqStop === false;
    const intelSaved = snapshots.some((snapshot) => snapshot.stopId === stop.id);
    return { stop, routeNumber: index + 1, mapsSaved, addressOnly, intelSaved,
      needsUpdate: !mapsSaved || (!addressOnly && !intelSaved) };
  }) : [];
  const stopsNeedingUpdate = reviewStops.filter((row) => row.needsUpdate);
  const updateCount = stopsNeedingUpdate.length;
  const orderedReviewStops = [...stopsNeedingUpdate, ...reviewStops.filter((row) => !row.needsUpdate)];


  useEffect(() => {
    let mounted = true;
    setDownloadIncomplete(false);
    setProgress(null);
    setSavingIntel(false);
    setCancelling(false);
    setDetailsOpen(false);
    setMessage("");
    const refresh = () => {
      if (userId) void listOfflineStopSnapshots(userId).then((saved) => {
        if (mounted && !operation.current) setIntel({ userId, saved });
      }).catch(() => { if (mounted) setIntel(null); });
      void native.offlineRouteCoverage().then((value) => {
        if (mounted && !operation.current) setCoverage(value);
      }).catch(() => {
        if (mounted && !operation.current) setCoverage(null);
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
        void native.cancelOfflineRouteDownload().catch(() => {});
      }
    };
  }, [native, userId]);

  async function download() {
    if (operation.current || busy || !canDownload || !userId) return;
    const controller = new AbortController();
    operation.current = controller;
    const owner = userId;
    const check = async () => {
      if (controller.signal.aborted || currentUser.current !== owner || operation.current !== controller) throw new Error("Download cancelled.");
      const { data, error } = await supabase.auth.getSession();
      if (error || data.session?.user.id !== owner) throw new Error("Sign in again before downloading your route.");
      if (controller.signal.aborted || currentUser.current !== owner) throw new Error("Download cancelled.");
    };
    setProgress(0);
    setMessage("");
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 30_000);
    try {
      await check();
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) throw new Error("Allow location access to prepare your route.");
      if (controller.signal.aborted) throw new Error("Route preparation cancelled.");
      const location = await Promise.race([
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
        new Promise<never>((_, reject) => {
          controller.signal.addEventListener("abort", () => reject(new Error("Route preparation cancelled.")), { once: true });
        }),
      ]);
      const plan = await calculateRoutePlan(location.coords, stops, Constants.expoConfig?.extra?.mapboxPublicToken ?? "", controller.signal);
      if (controller.signal.aborted) throw new Error("Route preparation cancelled.");
      const corridor = offlineRouteCorridor(plan.coordinates);
      if (!corridor) throw new Error("This route covers too much area for one offline download.");
      clearTimeout(timeout);
      await check();
      await native.downloadOfflineRoute(corridor.bounds, corridor.geometryJSON);
      const installed = await native.offlineRouteCoverage();
      await check();
      setCoverage(installed);
      if (!installed || !stops.every((stop) => containsOfflinePoint(installed, { latitude: stop.lat, longitude: stop.lng }))) throw new Error("Offline download could not be verified. Please try again.");
      setSavingIntel(true);
      setDownloadIncomplete(true);
      await saveOfflineSpeedLimits(owner, installed, check);
      const result = await saveRouteIntel(stops, {
        check,
        read: (ids) => readFreightIqOfflineSnapshots(ids, controller.signal),
        save: (payloads) => saveOfflineStopSnapshots(owner, payloads),
        load: () => listOfflineStopSnapshots(owner),
      });
      await check();
      setIntel({ userId: owner, saved: result.saved });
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
      setDownloadIncomplete(result.failed.length > 0 || zonesFailed || privateNotesFailed);
      setMessage([
        result.failed.length ? `Roads and maps saved. Could not refresh Intel for: ${result.failed.join(", ")}. Open the download to retry.` : "",
        zonesFailed ? "Delivery Zone close-ups could not be saved. Update the download to try again." : "",
        privateNotesFailed ? "Locked notes could not be saved offline. Update the download to try again." : "",
      ].filter(Boolean).join(" "));
    } catch (error) {
      if (currentUser.current !== owner || operation.current !== controller) return;
      if (timedOut) setMessage("Route preparation timed out. Please try again.");
      else if (!controller.signal.aborted) setMessage(offlineDownloadMessage(error));
    } finally {
      clearTimeout(timeout);
      operation.current = null;
      setProgress(null);
      setCancelling(false);
      setSavingIntel(false);
    }
  }

  async function remove() {
    setBusy(true);
    setMessage("");
    try {
      await clearOfflinePrivateNotes();
      if (userId) await removeOfflineSpeedLimits(userId);
      await native.removeOfflineRoute();
      setCoverage(null);
    } catch {
      setMessage("Could not remove the download. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function confirmRemoveDownload() {
    Alert.alert("Remove offline download?", "This removes downloaded road and map data from this phone.", [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => { setDetailsOpen(false); void remove(); } },
    ]);
  }

  if (!canDownload && !coverage && progress === null && !message) return <>{children(null)}</>;
  const status = progress !== null
    ? cancelling ? "Cancelling…" : savingZones ? "Saving Delivery Zone maps…" : savingIntel ? "Saving stop Intel…" : progress === 0 ? "Preparing…" : `Downloading · ${progress}%`
    : ready ? "Offline Ready" : !canDownload && coverage ? "Offline Route Saved"
    : coverage ? "Update Needed" : "Download Offline";
  const buttonLabel = coverage && progress === null
    ? ready || !canDownload ? `View offline download. ${status}` : "Offline Update Needed"
    : status;
  const removeAction = coverage && userId && progress === null ? completed ? (
    <>
      <SequenceChoiceRow label="Remove Download" destructive disabled={busy} onPress={confirmRemoveDownload} />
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
      {removeAction}
      {message ? <Text accessibilityRole="alert" style={{ color: colors.textSecondary }}>{message}</Text> : null}
    </>
  ) : (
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
          <AppButton size="compact" variant="tertiary" disabled={cancelling} onPress={() => {
            setCancelling(true);
            operation.current?.abort();
            void native.cancelOfflineRouteDownload().catch(() => {});
          }}>Cancel</AppButton>
        ) : null}
      </View>
      {message ? <Text accessibilityRole="alert" style={{ color: colors.textSecondary, textAlign: "center" }}>{message}</Text> : null}
    </View>
  );
  return <>
    {children(action)}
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
