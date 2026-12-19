import { createContext, type RefObject } from "react";
import { Modal, ScrollView, StyleSheet, Text, View } from "react-native";
import { AppButton } from "@/components/ui/app-button";
import { useAppTheme } from "@/context/theme-context";

export type ExitGuard = (leave: () => void) => void;
export const IntelExitContext = createContext<RefObject<ExitGuard | null> | null>(null);

// Only the main Map tab owns this preview. Embedded maps close in place.
export type MapPreview = {
  id: string; lat: number; lng: number; name: string; address?: string;
  origin: "list" | "map" | null;
};
export const MapPreviewContext = createContext<RefObject<MapPreview | null> | null>(null);

export function IntelExitPrompt({ keep, discard, save }: {
  keep: () => void;
  discard: () => void;
  save: () => void;
}) {
  const { colors } = useAppTheme();
  return (
    <Modal transparent animationType="fade" onRequestClose={keep}>
      <View style={styles.backdrop}>
        <ScrollView style={[styles.card, { backgroundColor: colors.surfaceElevated }]}
          contentContainerStyle={styles.content} bounces={false}>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>Unsaved Changes</Text>
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            Would you like to save your changes before leaving this stop?
          </Text>
          <AppButton size="compact" style={styles.action} onPress={save}>Save Changes</AppButton>
          <AppButton
            size="compact"
            variant="secondary"
            style={[styles.action, { borderColor: colors.accentStrong }]}
            onPress={keep}
          >
            Keep Editing
          </AppButton>
          <AppButton
            size="compact"
            variant="secondary"
            style={[styles.action, { backgroundColor: "transparent", borderColor: colors.danger }]}
            textStyle={{ color: colors.danger }}
            onPress={discard}
          >
            Discard Changes
          </AppButton>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.58)", justifyContent: "center", alignItems: "center", padding: 24 },
  card: { flexGrow: 0, borderRadius: 28, width: "100%", maxWidth: 360, maxHeight: "90%" },
  content: { padding: 22, gap: 12 },
  action: { alignSelf: "center", borderRadius: 24, maxWidth: "100%" },
  title: { fontSize: 21, fontWeight: "700" },
  body: { fontSize: 17, marginBottom: 6 },
});
