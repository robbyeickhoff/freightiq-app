import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { supportsYardView3D } from "@/utils/yard-view-availability";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useIsFocused } from "expo-router/react-navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import FreightIQ3DYardView from "../modules/freightiq-3d-yard-view/src/FreightIQ3DYardView";
import FreightIQ3DYardViewModule from "../modules/freightiq-3d-yard-view/src/FreightIQ3DYardViewModule";

export type EmbeddedYardView = {
  stopLatitude: number;
  stopLongitude: number;
  deliveryZoneLatitude: number;
  deliveryZoneLongitude: number;
  onBack: () => void;
  backLabel?: string;
  onOpen2D: () => void;
};

export default function YardView3DScreen() {
  return <YardView3D />;
}

export function YardView3D({ embedded }: { embedded?: EmbeddedYardView }) {
  const router = useRouter();
  const isFocused = useIsFocused();
  const params = useLocalSearchParams();
  const [viewportReady, setViewportReady] = useState(false);
  const [initialized, setInitialized] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const androidLaunchStarted = useRef(false);

  const stopId = String(params.stopId ?? "");
  const stopName = String(params.stopName ?? "Stop");
  const stopAddress = String(params.stopAddress ?? "");
  const stopLatitude = embedded?.stopLatitude ?? Number(params.stopLatitude);
  const stopLongitude = embedded?.stopLongitude ?? Number(params.stopLongitude);
  const deliveryZoneLatitude = embedded?.deliveryZoneLatitude ?? Number(params.deliveryZoneLatitude);
  const deliveryZoneLongitude = embedded?.deliveryZoneLongitude ?? Number(params.deliveryZoneLongitude);
  const isEmbedded = Boolean(embedded);
  const coordinates = useMemo(
    () => ({ embedded: isEmbedded, stopLatitude, stopLongitude, deliveryZoneLatitude, deliveryZoneLongitude }),
    [isEmbedded, stopLatitude, stopLongitude, deliveryZoneLatitude, deliveryZoneLongitude],
  );
  const deliveryZoneSource =
    params.deliveryZoneSource === "preview" || params.deliveryZoneSource === "route"
      ? String(params.deliveryZoneSource)
      : "stop-intel";
  const returnToPreview = String(params.returnToPreview ?? "") === "1";
  const fromGuidance = params.fromGuidance === "1";
  const fromCoreIntel = params.fromCoreIntel === "1";
  const returnLabel =
    embedded?.backLabel ?? (fromCoreIntel ? "Back to Core Intel" : fromGuidance ? "Back to Intel"
      : embedded ? "Back to Intel" : deliveryZoneSource === "preview"
      ? "Back to Stop"
      : deliveryZoneSource === "route"
        ? "Back to Route Map"
        : "Back to Intel");
  const isEnabled = supportsYardView3D();
  const hasValidCoordinates = [
    stopLatitude,
    stopLongitude,
    deliveryZoneLatitude,
    deliveryZoneLongitude,
  ].every(Number.isFinite);

  useEffect(() => {
    if (
      Platform.OS !== "android" ||
      !isFocused ||
      !isEnabled ||
      !hasValidCoordinates ||
      androidLaunchStarted.current
    ) {
      return;
    }

    androidLaunchStarted.current = true;
    void FreightIQ3DYardViewModule.openAndroid3DYardView(
      {
        stopLatitude,
        stopLongitude,
        deliveryZoneLatitude,
        deliveryZoneLongitude,
      },
      returnLabel,
    )
      .then((action) => {
        if (action === "open2D") {
          open2DMap();
        } else {
          returnToSource();
        }
      })
      .catch((launchError: unknown) => {
        androidLaunchStarted.current = false;
        setError(
          launchError instanceof Error
            ? launchError.message
            : "Google Maps 3D could not open this stop.",
        );
      });
  }, [
    deliveryZoneLatitude,
    deliveryZoneLongitude,
    hasValidCoordinates,
    isEnabled,
    isFocused,
    returnLabel,
    stopLatitude,
    stopLongitude,
  ]);

  function open2DMap() {
    if (embedded) { embedded.onOpen2D(); return; }
    if (fromCoreIntel) { router.back(); return; }
    router.replace({
      pathname: "/(tabs)/(map)",
      params: {
        focusStopId: stopId,
        focusStopName: stopName,
        focusStopAddress: stopAddress,
        focusStopLat: String(stopLatitude),
        focusStopLng: String(stopLongitude),
        showEntrance: "1",
        hidePreview: "1",
        entranceLat: String(deliveryZoneLatitude),
        entranceLng: String(deliveryZoneLongitude),
        deliveryZoneSource,
        ...(returnToPreview ? { returnToPreview: "1" } : {}),
        revealAt: String(Date.now()),
      },
    });
  }

  function returnToSource() {
    if (embedded) { embedded.onBack(); return; }
    if (fromGuidance) { router.back(); return; }
    if (deliveryZoneSource === "preview") {
      router.replace({
        pathname: "/(tabs)/(map)",
        params: {
          returnToPreview: "1",
          focusStopId: stopId,
          focusStopName: stopName,
          focusStopAddress: stopAddress,
          focusStopLat: String(stopLatitude),
          focusStopLng: String(stopLongitude),
          previewReturnAt: String(Date.now()),
        },
      });
      return;
    }

    if (deliveryZoneSource === "route") {
      router.replace({ pathname: "/(tabs)/route", params: { routeView: "map" } });
      return;
    }

    router.replace({
      pathname: "/(tabs)/stop",
      params: {
        id: stopId,
        lat: String(stopLatitude),
        lng: String(stopLongitude),
        name: stopName,
        address: stopAddress,
        openedAt: String(Date.now()),
        ...(returnToPreview ? { returnToPreview: "1" } : {}),
      },
    });
  }

  const unavailableMessage = !isEnabled
    ? "3D Yard View is not configured in this build."
    : !hasValidCoordinates
      ? "This stop does not have valid stop and delivery-zone coordinates."
      : null;

  return (
    <View
      style={styles.screen}
      onLayout={embedded && !viewportReady ? ({ nativeEvent: { layout } }) => {
        if (layout.width > 0 && layout.height > 0) setViewportReady(true);
      } : undefined}
    >
      {Platform.OS !== "android" && isFocused && (!embedded || viewportReady) && !unavailableMessage && !error ? (
        <FreightIQ3DYardView
          coordinates={coordinates}
          onError={(event) => setError(event.nativeEvent.message)}
          onInitialized={() => setInitialized(true)}
          resetToken={0}
          style={StyleSheet.absoluteFill}
        />
      ) : null}

      <SafeAreaView pointerEvents="box-none" style={styles.overlay}>
        <View style={styles.spacer} />

        {unavailableMessage || error ? (
          <View style={styles.errorCard}>
            <MaterialIcons color="#F4A259" name="warning-amber" size={26} />
            <Text style={styles.errorText}>{error ?? unavailableMessage}</Text>
          </View>
        ) : null}

        {!initialized && !unavailableMessage && !error ? (
          <View style={styles.loadingCard}>
            <ActivityIndicator color="#F4A259" />
            <Text style={styles.loadingText}>Opening 3D DZ View…</Text>
          </View>
        ) : null}

        <View style={styles.actions}>
          <Pressable
            accessibilityLabel={returnLabel}
            onPress={returnToSource}
            style={styles.secondaryButton}
          >
            <MaterialIcons color="#FFFFFF" name="arrow-back" size={21} />
            <Text style={styles.secondaryButtonText}>
              {returnLabel}
            </Text>
          </Pressable>
          {!fromGuidance ? <Pressable onPress={open2DMap} style={styles.primaryButton}>
            <MaterialIcons color="#11161C" name="map" size={21} />
            <Text style={styles.primaryButtonText}>Open 2D map</Text>
          </Pressable> : null}
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#05080B" },
  overlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  spacer: { flex: 1 },
  loadingCard: {
    alignSelf: "center",
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: "rgba(11, 15, 20, 0.92)",
    marginBottom: 12,
  },
  loadingText: { color: "#FFFFFF", fontWeight: "700" },
  errorCard: {
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
    padding: 14,
    borderRadius: 14,
    backgroundColor: "rgba(54, 30, 15, 0.95)",
    marginBottom: 12,
  },
  errorText: { flex: 1, color: "#FFFFFF", fontSize: 14, fontWeight: "700", lineHeight: 19 },
  warningCard: {
    flexDirection: "row",
    gap: 9,
    alignItems: "flex-start",
    padding: 12,
    borderRadius: 14,
    backgroundColor: "rgba(11, 15, 20, 0.90)",
    marginBottom: 12,
  },
  warningText: { flex: 1, color: "#D8DEE5", fontSize: 12, fontWeight: "600", lineHeight: 17 },
  actions: { flexDirection: "row", gap: 10 },
  secondaryButton: {
    flex: 1,
    minHeight: 50,
    borderRadius: 15,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(11, 15, 20, 0.94)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
  },
  secondaryButtonText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  primaryButton: {
    flex: 1,
    minHeight: 50,
    borderRadius: 15,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F4A259",
  },
  primaryButtonText: { color: "#11161C", fontSize: 14, fontWeight: "900" },
});
