import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  Linking,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useFocusEffect } from "expo-router";

import { AppButton } from "@/components/ui/app-button";
import { AppCard } from "@/components/ui/app-card";
import { AppIcon } from "@/components/ui/app-icon";
import { Spacing, Typography } from "@/constants/theme";
import { useAppTheme } from "@/context/theme-context";
import { OPERATIONS_CATEGORIES, type OperationsCategory } from "@/utils/operations-board";
import {
  drivingAlertStatus,
  readDrivingAlerts,
  setDrivingCategory,
  setDrivingAlertDuration,
  startDrivingAlerts,
  stopDrivingAlerts,
  subscribeDrivingAlerts,
  recordDrivingFailure,
} from "@/utils/operations-driving-alerts";
import { DEFAULT_DRIVING_ALERT_DURATION, DRIVING_ALERT_DURATIONS } from "@/utils/operations-driving-alert-evaluation";
import { supabase } from "@/utils/supabase";

export function OperationsDrivingAlertControl({
  origin,
  showCategories = false,
  compact = false,
  menuOnly = false,
  navigationRow = false,
}: {
  origin: "route" | "operations" | "settings";
  showCategories?: boolean;
  compact?: boolean;
  menuOnly?: boolean;
  navigationRow?: boolean;
}) {
  const { colors } = useAppTheme();
  const { width, fontScale } = useWindowDimensions();
  const stackCompact = (compact || origin === "settings") && (fontScale >= 1.5 || width < 350);
  const wrapDurations = width < 380 || fontScale > 1.15;
  const [userId, setUserId] = useState("");
  const [status, setStatus] = useState("Off");
  const [active, setActive] = useState(false);
  const [expired, setExpired] = useState(false);
  const [duration, setDuration] = useState(DEFAULT_DRIVING_ALERT_DURATION);
  const [busy, setBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [categories, setCategories] = useState<OperationsCategory[]>([]);
  const update = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    const id = data.session?.user.id ?? "";
    setUserId(id);
    if (!id) {
      setActive(false);
      setExpired(false);
      setStatus("Off");
      return;
    }
    try {
      const [current, state] = await Promise.all([drivingAlertStatus(id), readDrivingAlerts(id)]);
      setStatus(current.label);
      setActive(current.active);
      setExpired(Boolean(current.expired));
      setDuration(state.defaultDurationHours);
      setCategories(state.categories);
    } catch {
      setActive(false);
      setExpired(false);
      setStatus("Native alerts unavailable on this build");
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      void update();
      const unsubscribe = subscribeDrivingAlerts(() => void update());
      const timer = setInterval(() => void update(), 60_000);
      const app = AppState.addEventListener("change", (value) => {
        if (value === "active") void update();
      });
      return () => {
        unsubscribe();
        app.remove();
        clearInterval(timer);
      };
    }, [update]),
  );
  const begin = () =>
    Alert.alert(
      "Start Driving Alerts?",
      `Get nearby-condition alerts for up to ${duration} hours. Your location stays on this phone. You can stop alerts anytime.`,
      [
        { text: "Not Now", style: "cancel" },
        {
          text: `Turn On for ${duration} Hours`,
          onPress: () =>
            void (async () => {
              if (!userId) return;
              setBusy(true);
              try {
                await startDrivingAlerts(userId, origin, duration);
              } catch (error) {
                const reason = error instanceof Error ? error.message : "Try again in Settings.";
                await recordDrivingFailure(userId, reason);
                Alert.alert("Driving Alerts unavailable", reason, [
                  { text: "OK" },
                  { text: "Open Settings", onPress: () => void Linking.openSettings() },
                ]);
              } finally {
                setBusy(false);
                await update();
              }
            })(),
        },
      ],
    );
  const toggleAlerts = () => {
    if (!active || !userId) {
      begin();
      return;
    }
    void (async () => {
      setBusy(true);
      try {
        await stopDrivingAlerts(userId);
      } catch {
        Alert.alert(
          "Couldn’t stop alerts",
          "Try again or turn off location access in device Settings.",
        );
      } finally {
        setBusy(false);
        await update();
      }
    })();
  };
  const settingsNeeded = !active && /permission|allow|enable|location services/i.test(status);
  const actionLabel = active ? "Turn Off" : "Turn On";
  const shortStatus = status.replace(/^Alerts on until /, "On until ");

  if (navigationRow) {
    return <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={active ? "Turn Off Driving Alerts" : "Turn On Driving Alerts"}
        accessibilityHint={status}
        accessibilityState={{ disabled: busy, busy }}
        disabled={busy}
        onPress={toggleAlerts}
        style={({ pressed }) => [
          styles.navigationRow,
          { borderTopColor: colors.border, backgroundColor: pressed ? colors.surface : colors.background },
        ]}
      >
        <AppIcon name="drivingAlerts" active={active} color={colors.accentStrong} />
        <View style={styles.copy}>
          <Text style={[styles.navigationLabel, { color: colors.textPrimary }]}>Driving Alerts</Text>
          {status !== "Active" && status !== "Off" ? (
            <Text style={[styles.status, { color: colors.textSecondary }]}>{shortStatus}</Text>
          ) : null}
        </View>
        {busy ? <ActivityIndicator color={colors.accentStrong} /> : (
          <Text style={[styles.navigationCommand, { color: colors.accentStrong }]}>
            {actionLabel}
          </Text>
        )}
      </Pressable>
      {settingsNeeded ? (
        <AppButton size="compact" variant="tertiary" onPress={() => void Linking.openSettings()}>
          Open Device Settings
        </AppButton>
      ) : null}
    </>;
  }

  const outlinedAction = origin === "operations" || origin === "settings";
  const content = (
    <AppCard contentStyle={[styles.card, compact && styles.compactCard]}>
      <View style={[styles.row, stackCompact && styles.stackedRow]}>
        <View style={[styles.copy, stackCompact && styles.stackedCopy]}>
          <Text
            style={[styles.title, compact && styles.compactTitle, { color: colors.textPrimary }]}
          >
            {origin === "settings" ? "Status" : "Driving Alerts"}
          </Text>
          <Text style={[styles.status, { color: colors.textSecondary }]}>
            {origin === "settings" ? status : shortStatus}
          </Text>
        </View>
        <AppButton
          size="compact"
          variant={outlinedAction || active ? "secondary" : "primary"}
          style={outlinedAction && [
            styles.alertAction,
            { borderColor: active ? colors.danger : colors.accentStrong },
          ]}
          textStyle={outlinedAction && active && { color: colors.danger }}
          loading={busy}
          onPress={toggleAlerts}
        >
          {origin === "settings" ? (active ? "Stop Alerts" : expired ? "Turn Back On" : "Start Alerts") : actionLabel}
        </AppButton>
      </View>
      {settingsNeeded ? (
        <AppButton size="compact" variant="tertiary" onPress={() => void Linking.openSettings()}>
          Open Device Settings
        </AppButton>
      ) : null}
      {showCategories && (
        <View style={[styles.options, { borderTopColor: colors.border }]}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>Default duration</Text>
          <View style={styles.durationOptions}>
            {DRIVING_ALERT_DURATIONS.map((hours) => (
              <AppButton
                key={hours}
                size="compact"
                variant="secondary"
                style={[
                  styles.duration,
                  wrapDurations && styles.wideDuration,
                  hours === duration && {
                    backgroundColor: colors.accentMuted,
                    borderColor: colors.accentStrong,
                  },
                ]}
                textStyle={hours === duration && { color: colors.accentStrong }}
                accessibilityLabel={`${hours} hours`}
                accessibilityState={{ selected: hours === duration }}
                disabled={!userId}
                onPress={() => {
                  void setDrivingAlertDuration(userId, hours).catch(() =>
                    Alert.alert("Couldn’t save duration", "Please try again."),
                  );
                }}
              >
                {`${hours} hr`}
              </AppButton>
            ))}
          </View>
        </View>
      )}
    </AppCard>
  );
  if (showCategories) return (
    <>
      {content}
      <Text style={[styles.heading, { color: colors.textSecondary }]}>NOTIFY ME ABOUT</Text>
      <AppCard clipContent>
        {OPERATIONS_CATEGORIES.map((item, index) => {
          const enabled = categories.includes(item.value);
          return (
            <Pressable
              key={item.value}
              accessibilityRole="switch"
              accessibilityLabel={item.label}
              accessibilityState={{ checked: enabled, disabled: !userId }}
              disabled={!userId}
              onPress={() => {
                void setDrivingCategory(userId, item.value, !enabled).catch(() =>
                  Alert.alert("Couldn’t save alert preference", "Please try again."),
                );
              }}
              style={({ pressed }) => [
                styles.option,
                index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
                pressed && { backgroundColor: colors.accentMuted },
              ]}
            >
              <Text style={[styles.optionText, { color: colors.textPrimary }]}>{item.label}</Text>
              <Switch
                pointerEvents="none"
                accessible={false}
                importantForAccessibility="no"
                value={enabled}
                thumbColor={Platform.OS === "android" && enabled ? colors.accent : undefined}
                trackColor={{ true: Platform.OS === "android" ? colors.accentMuted : colors.accent }}
              />
            </Pressable>
          );
        })}
      </AppCard>
      <Text style={[styles.caption, { color: colors.textSecondary }]}>
        Alerts work during a session, including while another app is open. Your location remains
        on this device. Notification and location permissions are required. You can stop at any time.
      </Text>
    </>
  );
  if (!menuOnly) return content;
  return <>
    <AppButton size="compact" variant="secondary"
      style={{ borderRadius: 22, maxWidth: "100%", borderColor: active ? colors.accentStrong : colors.textSecondary }}
      onPress={() => setMenuOpen(true)} accessibilityLabel={`Driving alerts ${status}`}>
      <AppIcon name="drivingAlerts" active={active} color={active ? colors.accentStrong : colors.textSecondary} size={18} />
      <Text style={[styles.menuLabel, { color: active ? colors.accentStrong : colors.textPrimary }]}>
        {active ? "Alerts On" : "Alerts Off"}
      </Text>
    </AppButton>
    <Modal visible={menuOpen} transparent animationType="slide" onRequestClose={() => setMenuOpen(false)}>
      <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "#0008" }}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Close alert settings" onPress={() => setMenuOpen(false)} />
        <View style={{ backgroundColor: colors.background, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, paddingBottom: 36, gap: 12 }}>
          {content}
          <AppButton variant="tertiary" onPress={() => setMenuOpen(false)}>Done</AppButton>
        </View>
      </View>
    </Modal>
  </>;
}
const styles = StyleSheet.create({
  navigationRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
    minHeight: 48,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  menuLabel: { ...Typography.buttonLabel, flexShrink: 1 },
  navigationLabel: { fontSize: 17, fontWeight: "500" },
  navigationCommand: { maxWidth: "42%", textAlign: "right", fontSize: 15, fontWeight: "600" },
  card: { padding: 14, gap: 12 },
  compactCard: { paddingVertical: 8, paddingHorizontal: 12, gap: 8 },
  alertAction: { alignSelf: "center", borderRadius: 24, maxWidth: "100%" },
  compactTitle: { fontSize: 15 },
  stackedRow: { flexDirection: "column", alignItems: "stretch" },
  stackedCopy: { flex: 0 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  copy: { flex: 1, gap: 3 },
  title: { fontSize: 16, fontWeight: "700" },
  status: { fontSize: 13 },
  options: { gap: Spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.sm },
  heading: { ...Typography.operationalLabel, marginTop: Spacing.lg, marginBottom: Spacing.sm },
  duration: { flexGrow: 1, flexBasis: 0, paddingHorizontal: Spacing.xs, borderRadius: 24 },
  wideDuration: { flexBasis: "45%" },
  durationOptions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  option: {
    minHeight: 52,
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  optionText: { flex: 1, ...Typography.body },
  caption: { marginTop: Spacing.md, fontSize: 13, lineHeight: 19 },
});
