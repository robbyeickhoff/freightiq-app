import Constants from "expo-constants";
import { requireOptionalNativeModule } from "expo";
import * as Location from "expo-location";
import { useEffect, useRef, useState } from "react";
import { Alert, AppState, Modal, Platform, ScrollView, Text, View } from "react-native";

import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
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
import { offlineDownloadMessage } from "@/utils/offline-download-message";
import { calculateRoutePlan } from "@/utils/route-plan";
import type { TodayRouteStop } from "@/utils/todays-route";

type OfflineNavigation = {
  addListener(event: "onOfflineDownloadProgress", listener: (event: { fraction: number }) => void): { remove(): void };
  offlineRouteCoverage(): Promise<OfflineCoverage | null>;
  downloadOfflineRoute(bounds: OfflineRouteBounds, geometryJSON: string): Promise<void>;
  cancelOfflineRouteDownload(): Promise<void>;
  removeOfflineRoute(): Promise<void>;
};

const navigation = (Platform.OS === "ios" || Platform.OS === "android")
  ? requireOptionalNativeModule<OfflineNavigation>(Platform.OS === "android" ? "FreightIQAndroidRouteModule" : "FreightIQNavigation")
  : null;

export function OfflineRouteDownload({ stops, enabled }: { stops: TodayRouteStop[]; enabled: boolean }) {
  const { userId } = useTodayRoute();
  if (!navigation?.offlineRouteCoverage) return null;
  return <OfflineRouteControl key={userId ?? "signed-out"} native={navigation} stops={stops} enabled={enabled} />;
}

function OfflineRouteControl({ native, stops, enabled }: {
  native: OfflineNavigation;
  stops: TodayRouteStop[];
  enabled: boolean;
}) {
  const { colors } = useAppTheme();
  const { userId } = useTodayRoute();
  const currentUser = useRef(userId);
  useEffect(() => { currentUser.current = userId; }, [userId]);
  const [intel, setIntel] = useState<{ userId: string; saved: OfflineStopSnapshot[] } | null>(null);
  const snapshots = intel?.userId === userId ? intel.saved : [];
  const [savingIntel, setSavingIntel] = useState(false);
  const [intelFailed, setIntelFailed] = useState(false);
  const [showCoverage, setShowCoverage] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [coverage, setCoverage] = useState<OfflineCoverage | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const operation = useRef<AbortController | null>(null);
  const mapsReady = enabled && stops.length > 0 && coverage && stops.every((stop) => containsOfflinePoint(coverage, { latitude: stop.lat, longitude: stop.lng }));
  const intelReady = Boolean(userId) && routeIntelStops(stops).every((stop) => snapshots.some((item) => item.stopId === stop.id));
  const ready = mapsReady && intelReady && !intelFailed;
  const canDownload = enabled && stops.length > 0;

  useEffect(() => {
    let mounted = true;
    setIntelFailed(false);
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
      setIntelFailed(true);
      const result = await saveRouteIntel(stops, {
        check,
        read: (ids) => readFreightIqOfflineSnapshots(ids, controller.signal),
        save: (payloads) => saveOfflineStopSnapshots(owner, payloads),
        load: () => listOfflineStopSnapshots(owner),
      });
      await check();
      setIntel({ userId: owner, saved: result.saved });
      setIntelFailed(result.failed.length > 0);
      setMessage(result.failed.length
        ? `Roads and maps saved. Could not refresh Intel for: ${result.failed.join(", ")}. Open the download to retry.`
        : "");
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
      await native.removeOfflineRoute();
      setCoverage(null);
    } catch {
      setMessage("Could not remove the download. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!canDownload && !coverage && progress === null && !message) return null;
  const status = progress !== null
    ? cancelling ? "Cancelling…" : savingIntel ? "Saving stop Intel…" : progress === 0 ? "Preparing…" : `Downloading · ${progress}%`
    : ready ? "Offline Ready" : !canDownload && coverage ? "Offline Route Saved"
    : coverage ? "Offline Download" : "Download Offline";
  return <View style={{ flex: 1, minWidth: 130, alignItems: "center", gap: 4 }}>
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: 4 }}>
      <AppButton size="compact" variant="secondary" disabled={busy || progress !== null || !userId}
        style={{ paddingHorizontal: 8, borderRadius: 22, flexShrink: 1 }}
        accessibilityLabel={coverage && progress === null ? `View offline download. ${status}` : status}
        onPress={() => {
          if (coverage) { setShowCoverage(false); setDetailsOpen(true); }
          else void download();
        }}>
        <AppIcon name={ready && progress === null ? "complete" : "download"} size={20}
          color={ready && progress === null ? colors.success : colors.accentStrong} />
        <Text style={{ ...Typography.supporting, color: ready && progress === null ? colors.success : colors.textPrimary, fontWeight: "600", flexShrink: 1 }}
          accessibilityLiveRegion="polite">{status}</Text>
      </AppButton>
      {progress !== null ? (
        <AppButton size="compact" variant="tertiary" disabled={cancelling} onPress={() => {
          setCancelling(true);
          operation.current?.abort();
          void native.cancelOfflineRouteDownload().catch(() => {});
        }}>Cancel</AppButton>
      ) : null}
    </View>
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
            <Text style={{ color: colors.textSecondary }}>Maps, directions and available stop Intel.</Text>
          </View>
          <AppButton size="compact" variant="secondary" style={{ alignSelf: "center", borderRadius: 22 }} disabled={busy || progress !== null || !canDownload || !userId} onPress={() => { setDetailsOpen(false); void download(); }}>{intelFailed ? "Retry Download" : "Update Download"}</AppButton>
          {coverage && stops.length ? (
            <AppButton size="compact" variant="secondary" style={{ alignSelf: "center", borderRadius: 22 }}
              accessibilityState={{ expanded: showCoverage }}
              onPress={() => setShowCoverage((visible) => !visible)}>
              {showCoverage ? "Hide Stop Coverage" : "View Stop Coverage"}
            </AppButton>
          ) : null}
          {showCoverage && message ? <Text style={{ color: colors.textSecondary }}>{message}</Text> : null}
          {showCoverage && (!coverage ? <Text style={{ color: colors.textSecondary }}>No verified offline download is available.</Text> : !stops.length ? <Text style={{ color: colors.textSecondary }}>Your download is saved. There are no current route stops to check.</Text> : stops.map((stop, index) => {
            const snapshot = snapshots.find((item) => item.stopId === stop.id);
            const covered = containsOfflinePoint(coverage, { latitude: stop.lat, longitude: stop.lng });
            return <View key={stop.id} style={{ padding: 14, gap: 4, borderRadius: 16, backgroundColor: colors.surface }}>
              <Text style={{ color: colors.textPrimary, fontWeight: "600" }}>{index + 1}. {stop.name}</Text>
              <Text style={{ color: colors.textSecondary }}>{stop.address}</Text>
              <Text style={{ color: colors.textSecondary }}>{stop.freightIqStop === false ? "Address-only stop · Route details saved" : snapshot ? `Intel and reports saved · ${new Date(snapshot.savedAt).toLocaleString()}` : "Stop Intel not downloaded"}</Text>
              <Text style={{ color: covered ? colors.success : colors.accentStrong }}>{covered ? "Inside downloaded area" : "Outside downloaded area · Update needed"}</Text>
            </View>;
          }))}
          {coverage ? <AppButton size="compact" variant="secondary" disabled={busy || progress !== null}
            style={{ alignSelf: "center", borderRadius: 22, borderColor: colors.danger }} textStyle={{ color: colors.danger }}
            onPress={() => Alert.alert("Remove offline download?", "This removes downloaded road and map data from this phone.", [
              { text: "Cancel", style: "cancel" },
              { text: "Remove", style: "destructive", onPress: () => { setDetailsOpen(false); void remove(); } },
            ])}>Remove Download</AppButton> : null}
        </ScrollView>
      </SafeAreaView></SafeAreaProvider>
    </Modal>
    {message ? <Text accessibilityRole="alert" style={{ color: colors.textSecondary, textAlign: "center" }}>{message}</Text> : null}
  </View>;
}
