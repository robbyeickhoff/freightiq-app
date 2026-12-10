import { Modal, Platform, StyleSheet, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import StopScreen from "@/app/(tabs)/stop";
import { DestinationBackButton } from "@/components/ui/destination-back-button";
import { useAppTheme } from "@/context/theme-context";
import type { TodayRouteStop } from "@/utils/todays-route";

// Keep guidance mounted while Stop Intel is open.
export function NavigationStopIntel({ stop, onClose, duringGuidance = false, returnLabel = "Back to Navigation" }: { stop: TodayRouteStop | null; onClose: () => void; duringGuidance?: boolean; returnLabel?: string }) {
  const { colors } = useAppTheme();
  const inlineDuringGuidance = duringGuidance && Platform.OS === "ios";
  const content = (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <DestinationBackButton label={returnLabel} onPress={onClose} />
      </View>
      {stop ? <StopScreen key={stop.id} embeddedStop={stop} onEmbeddedClose={onClose} standaloneZone3D={inlineDuringGuidance} /> : null}
    </SafeAreaView>
  );
  if (inlineDuringGuidance) {
    return stop ? <View accessibilityViewIsModal style={styles.overlay}>{content}</View> : null;
  }
  return <Modal visible={Boolean(stop)} animationType="slide" presentationStyle="overFullScreen" onRequestClose={onClose}>
    <GestureHandlerRootView style={styles.screen}><SafeAreaProvider>{content}</SafeAreaProvider></GestureHandlerRootView>
  </Modal>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  overlay: { ...StyleSheet.absoluteFill, zIndex: 20 },
  header: { alignItems: "flex-start", paddingHorizontal: 12 },
});
