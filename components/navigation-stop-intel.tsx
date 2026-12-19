import { useRef } from "react";
import { IntelExitContext, type ExitGuard } from "@/components/intel-exit";
import { Modal, Platform, StyleSheet, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import StopScreen, { type PreviewIntelEntry } from "@/app/(tabs)/stop";
import { DestinationBackButton } from "@/components/ui/destination-back-button";
import { useAppTheme } from "@/context/theme-context";
import type { TodayRouteStop } from "@/utils/todays-route";

// Keep guidance mounted while Stop Intel is open.
export function NavigationStopIntel({ stop, onClose, duringGuidance = false, returnLabel = "Back to Navigation", entry }: { stop: Pick<TodayRouteStop, "id" | "name" | "address" | "lat" | "lng"> | null; onClose: () => void; duringGuidance?: boolean; returnLabel?: string; entry?: PreviewIntelEntry }) {
  const exitGuard = useRef<ExitGuard | null>(null);
  function requestClose() {
    if (exitGuard.current) exitGuard.current(onClose);
    else onClose();
  }
  const { colors } = useAppTheme();
  const inlineDuringGuidance = duringGuidance && Platform.OS === "ios";
  const content = (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]}>
      {entry !== "core" ? (
        <View style={styles.header}>
          <DestinationBackButton label={returnLabel} onPress={requestClose} />
        </View>
      ) : null}
      <IntelExitContext.Provider value={exitGuard}>
      {stop ? <StopScreen key={stop.id} embeddedStop={stop} embeddedEntry={entry}
        onEmbeddedClose={onClose} standaloneZone3D={inlineDuringGuidance && !entry} /> : null}
      </IntelExitContext.Provider>
    </SafeAreaView>
  );
  if (inlineDuringGuidance) {
    return stop ? <View accessibilityViewIsModal style={styles.overlay}>{content}</View> : null;
  }
  return <Modal visible={Boolean(stop)} animationType="slide" presentationStyle="overFullScreen" onRequestClose={requestClose}>
    <GestureHandlerRootView style={styles.screen}><SafeAreaProvider>{content}</SafeAreaProvider></GestureHandlerRootView>
  </Modal>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  overlay: { ...StyleSheet.absoluteFill, zIndex: 20 },
  header: { alignItems: "flex-start", paddingHorizontal: 12 },
});
