import { TextInput } from "@/components/ui/text-input";
import { useEffect, useRef, useState } from "react";
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppButton } from "@/components/ui/app-button";
import { AppIcon } from "@/components/ui/app-icon";
import { Spacing, Typography } from "@/constants/theme";
import { useAppTheme } from "@/context/theme-context";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { displayRouteEndpointAddress, displayStopName } from "@/utils/address-display";
import { freightIqReadMessage } from "@/utils/freightiq-read-protocol";
import { readFreightIqOfflineSnapshots } from "@/utils/freightiq-stop-reads";
import {
  clearOfflineStopSnapshots, listOfflineStopSummaries, MAX_OFFLINE_STOPS,
  removeOfflineStopSnapshot, saveOfflineStopSnapshots, type OfflineStopSummary,
} from "@/utils/offline-stop-snapshots";
import { startupRecovery, supabase } from "@/utils/supabase";

const savedTime = new Intl.DateTimeFormat(undefined, {
  month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit",
});

export function offlineStopCountLabel(count: number) {
  return count + (count === 1 ? " stop saved offline" : " stops saved offline");
}

export function showOfflineStopLimit(onManage: () => void, oversizedView = false) {
  const message = "You can save up to " + MAX_OFFLINE_STOPS + " stops offline. " +
    (oversizedView ? "Zoom in to include fewer stops." : "Remove some saved stops to make room.");
  Alert.alert("Offline stop limit", message, [
    { text: "Cancel", style: "cancel" },
    { text: "Manage Offline Stops", onPress: onManage },
  ]);
}

type Props = {
  userId: string | null;
  stops: OfflineStopSummary[];
  onChange: (stops: OfflineStopSummary[]) => void;
  onClose: () => void;
  onSaveView?: () => void;
};

// Map Tools and Today's Route share one account-scoped list. Keep both pages in one native modal.
export function OfflineStopsSheet({ userId, stops, onChange, onClose, onSaveView }: Props) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const [manage, setManage] = useState(!onSaveView);
  const [query, setQuery] = useState("");
  const [pending, setPending] = useState<"refresh" | "remove" | null>(null);
  const busy = pending !== null;
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  async function update(action: "refresh" | "remove", stop?: OfflineStopSummary) {
    if (!userId || busy || !mounted.current) return;
    setPending(action);
    const sameAccount = () => startupRecovery.localDriver() === userId && mounted.current;
    try {
      if (!sameAccount()) return;
      if (action === "refresh") {
        const { data } = await supabase.auth.getUser();
        if (data.user?.id !== userId || !sameAccount()) throw new Error("Connect to refresh saved stops.");
        const copies = await readFreightIqOfflineSnapshots(stops.map(item => item.stopId));
        if (!sameAccount()) return;
        await saveOfflineStopSnapshots(userId, copies);
      } else if (stop) {
        await removeOfflineStopSnapshot(userId, stop.stopId);
      } else {
        await clearOfflineStopSnapshots(userId);
      }
      const saved = await listOfflineStopSummaries(userId);
      if (!sameAccount()) return;
      onChange(saved);
      if (action === "refresh") Alert.alert("Offline stops refreshed", "Your saved stop Intel is up to date.");
    } catch (error) {
      if (mounted.current) Alert.alert("Couldn’t update offline stops", freightIqReadMessage(error, "Please try again later."));
    } finally {
      if (mounted.current) setPending(null);
    }
  }

  function confirmRemove(stop?: OfflineStopSummary) {
    Alert.alert(stop ? "Remove offline copy?" : "Remove all offline stops?",
      (stop ? displayStopName(stop.name) : "Your saved stops") +
      " will no longer be available offline. Your route and shared FreightIQ stops won’t change.", [
        { text: "Cancel", style: "cancel" },
        { text: stop ? "Remove" : "Remove All", style: "destructive", onPress: () => void update("remove", stop) },
      ]);
  }

  const filter = query.trim().toLowerCase();
  const results = stops.filter(item => !filter || [item.name, displayStopName(item.name), item.address]
    .some(value => value?.toLowerCase().includes(filter)));
  const savedLabel = offlineStopCountLabel(stops.length);
  const heading = manage ? "Offline Stops" : "Map Tools";
  const back = () => {
    if (manage && onSaveView) { setQuery(""); setManage(false); }
    else onClose();
  };
  const group = [styles.group, { backgroundColor: colors.surface, borderColor: colors.border }];
  const secondary = [Typography.supporting, { color: colors.textSecondary }];
  function tool(icon: "download" | "map", title: string, detail: string, onPress: () => void) {
    return (
      <Pressable accessibilityRole="button" onPress={onPress}
        style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.accentMuted : "transparent" }]}>
        <View style={[styles.icon, { backgroundColor: colors.accentMuted }]}>
          <AppIcon name={icon} size={22} color={colors.accentStrong} />
        </View>
        <View style={styles.copy}>
          <Text style={[styles.name, { color: colors.textPrimary }]}>{title}</Text>
          <Text style={secondary}>{detail}</Text>
        </View>
        <AppIcon name="chevronRight" size={22} color={colors.textSecondary} />
      </Pressable>
    );
  }

  return (
    <Modal visible transparent animationType={reducedMotion ? "none" : "fade"} onRequestClose={back}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
        <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={onClose} />
        <View accessibilityViewIsModal style={[styles.sheet, {
          backgroundColor: colors.surfaceElevated, paddingBottom: Math.max(insets.bottom, Spacing.md),
        }]}>
          <View style={[styles.handle, { backgroundColor: colors.border }]} />
          <View style={styles.header}>
            {manage && onSaveView ? (
              <AppButton size="icon" variant="tertiary" accessibilityLabel="Back to Map Tools" onPress={back}>
                <AppIcon name="chevronLeft" size={24} color={colors.accentStrong} />
              </AppButton>
            ) : null}
            <View style={styles.copy}>
              <Text accessibilityRole="header" style={[Typography.sectionTitle, { color: colors.textPrimary }]}>{heading}</Text>
              {manage ? <Text style={secondary}>{savedLabel}</Text> : null}
              {manage && stops.length >= MAX_OFFLINE_STOPS ? (
                <Text accessibilityLiveRegion="polite" style={[Typography.supporting, { color: colors.warning }]}>
                  Storage limit reached
                </Text>
              ) : null}
            </View>
            <AppButton accessibilityLabel={"Close " + heading} size="icon" variant="secondary" style={styles.pill} onPress={onClose}>
              <AppIcon name="close" size={22} color={colors.textPrimary} />
            </AppButton>
          </View>
          {!manage && onSaveView ? (
            <View style={group}>
              {tool("map", "Save Stops for Offline", "Save stops in this map area", () => { onClose(); onSaveView(); })}
              <View style={[styles.separator, { backgroundColor: colors.border }]} />
              {tool("download", "Manage Offline Stops", savedLabel, () => setManage(true))}
            </View>
          ) : !stops.length ? (
            <Text style={secondary}>No stops saved. Open a stop on the map and tap Save Offline.</Text>
          ) : (
            <>
              <TextInput accessibilityLabel="Search offline stops" value={query} onChangeText={setQuery}
                placeholder="Search by name or address" placeholderTextColor={colors.textSecondary}
                clearButtonMode="while-editing" autoCorrect={false}
                style={[styles.search, { color: colors.textPrimary, backgroundColor: colors.background }]} />
              <ScrollView style={group} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
                {results.length ? results.map((item, index) => (
                  <View key={item.stopId} style={[styles.row, { borderTopColor: colors.border, borderTopWidth: index ? StyleSheet.hairlineWidth : 0 }]}>
                    <View style={styles.copy}>
                      <Text style={[styles.name, { color: colors.textPrimary }]}>{displayStopName(item.name)}</Text>
                      {item.address ? <Text style={secondary}>{displayRouteEndpointAddress(item.address)}</Text> : null}
                      <Text style={secondary}>Saved {savedTime.format(new Date(item.savedAt))}</Text>
                    </View>
                    <AppButton accessibilityLabel={"Remove offline copy of " + item.name} disabled={busy}
                      style={[styles.pill, { borderColor: colors.danger }]}
                      onPress={() => confirmRemove(item)} size="icon" variant="tertiary">
                      <AppIcon name="delete" color={colors.danger} size={21} />
                    </AppButton>
                  </View>
                )) : <Text style={[secondary, { padding: Spacing.md }]}>No matching offline stops.</Text>}
              </ScrollView>
              {!filter ? (
                <View style={styles.actions}>
                  <AppButton size="compact" variant="secondary" loading={pending === "refresh"} disabled={busy} onPress={() => void update("refresh")}
                    style={[styles.pill, { borderColor: colors.accentStrong }]}>Refresh All</AppButton>
                  <AppButton size="compact" variant="secondary" disabled={busy} onPress={() => confirmRemove()}
                    style={[styles.pill, { borderColor: colors.danger }]} textStyle={{ color: colors.danger }}>Remove All</AppButton>
                </View>
              ) : null}
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "flex-end" },
  sheet: { maxHeight: "90%", borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: Spacing.md, paddingTop: 10, gap: Spacing.md },
  handle: { alignSelf: "center", width: 40, height: 4, borderRadius: 2 },
  header: { flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  group: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden", flexShrink: 1 },
  row: { flexDirection: "row", alignItems: "center", padding: Spacing.md, gap: Spacing.sm },
  icon: { width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  copy: { flex: 1, gap: 3 },
  name: { ...Typography.body, fontWeight: "700" },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: 68 },
  search: { ...Typography.body, borderRadius: 14, paddingHorizontal: Spacing.md, minHeight: 44 },
  actions: { flexDirection: "row", justifyContent: "center", gap: Spacing.sm, flexWrap: "wrap" },
  pill: { borderRadius: 24 },
});
