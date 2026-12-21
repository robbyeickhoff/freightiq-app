import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";

import { AppButton } from "@/components/ui/app-button";
import { AppCard } from "@/components/ui/app-card";
import { AppIcon } from "@/components/ui/app-icon";
import { SettingsAction } from "@/components/ui/settings-detail";
import { YardAddressSearch } from "@/components/yard-address-search";
import { Spacing, Typography } from "@/constants/theme";
import { useAppTheme } from "@/context/theme-context";
import { displayRouteEndpointAddress } from "@/utils/address-display";
import { clearHomeBaseYard, readHomeBaseYard, saveHomeBaseYard, type YardLocation } from "@/utils/home-base-yard";

function AddressSummary({ address }: { address: string }) {
  const { colors } = useAppTheme();
  const [street, ...locality] = displayRouteEndpointAddress(address).split(/[,\n]\s*/);
  return (
    <View style={styles.summary}>
      <View style={[styles.icon, { backgroundColor: colors.accentMuted }]}>
        <AppIcon name="home" size={25} color={colors.accent} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[Typography.sectionTitle, { color: colors.textPrimary }]}>{street}</Text>
        {locality.length > 0 && (
          <Text style={[Typography.body, { color: colors.textSecondary }]}>{locality.join(", ")}</Text>
        )}
      </View>
    </View>
  );
}

export function HomeBaseForm({ userId, onChange, showSummaryFirst = false }: {
  showSummaryFirst?: boolean;
  userId: string | null;
  onChange?: (address: string) => void;
}) {
  const { colors } = useAppTheme();
  const [saved, setSaved] = useState<string | null>(null);
  const [editing, setEditing] = useState(!showSummaryFirst);
  const [selected, setSelected] = useState<YardLocation | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!userId) return;
    let active = true;
    void readHomeBaseYard(userId).then(value => {
      if (active) setSaved(value ?? "");
    }).catch(() => {
      if (active) {
        setSaved("");
        setMessage("Couldn’t load your Home Base.");
      }
    });
    return () => { active = false; };
  }, [userId]);

  function changeMode(edit: boolean) {
    Keyboard.dismiss();
    setSelected(null);
    setMessage("");
    setEditing(edit);
  }

  function confirmRemoval() {
    Keyboard.dismiss();
    Alert.alert("Remove Home Base?", `Remove ${displayRouteEndpointAddress(saved ?? "")} as your Home Base on this phone?`, [
      { text: "Cancel", style: "cancel" },
      { text: "Remove Home Base", style: "destructive", onPress: () => void update(null) },
    ]);
  }

  async function update(yard: YardLocation | null) {
    if (!userId || busy) return;
    setBusy(true);
    setMessage("");
    try {
      if (yard) await saveHomeBaseYard(userId, yard);
      else await clearHomeBaseYard(userId);
      setSaved(yard?.label ?? "");
      onChange?.(yard?.label ?? "");
      changeMode(false);
      setMessage(yard ? "Home Base saved on this phone." : "Home Base removed.");
    } catch {
      setMessage(yard ? "Couldn’t save your Home Base. Try again." : "Couldn’t remove your Home Base. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const action = saved ? "Change Address" : "Set Home Base";
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        {saved === null ? (
          userId && !message ? <ActivityIndicator color={colors.accent} /> : null
        ) : !editing ? (
          <View>
            <AppCard bordered={false}>
              {saved ? (
                <View style={[styles.divider, { borderColor: colors.border }]}>
                  <AddressSummary address={saved} />
                </View>
              ) : null}
              <AppButton variant="tertiary" accessibilityLabel={action} disabled={busy}
                onPress={() => changeMode(true)} style={styles.row}>
                <Text style={[Typography.buttonLabel, { flex: 1, color: colors.accentStrong }]}>{action}</Text>
                <AppIcon name="chevronRight" size={22} color={colors.accentStrong} />
              </AppButton>
            </AppCard>
            <Text style={[styles.description, { color: colors.textSecondary }]}>
              FreightIQ uses your Home Base to plan routes and guide you back at the end of the day.
            </Text>
          </View>
        ) : (
          <>
            {selected ? (
              <>
                <AppCard bordered={false} contentStyle={{ paddingHorizontal: Spacing.md }}><AddressSummary address={selected.label} /></AppCard>
                <AppButton fullWidth loading={busy} style={{ borderRadius: 26 }}
                  onPress={() => void update(selected)}>Save Home Base</AppButton>
              </>
            ) : (
              <YardAddressSearch disabled={busy} onSelect={setSelected} />
            )}
            <AppButton variant="tertiary" disabled={busy} onPress={() => changeMode(false)}>Cancel</AppButton>
            {saved && !selected ? (
              <SettingsAction tone="danger" loading={busy} onPress={confirmRemoval}>Remove Home Base</SettingsAction>
            ) : null}
          </>
        )}
        {message ? <Text style={[Typography.body, { color: colors.textPrimary }]} accessibilityLiveRegion="polite">{message}</Text> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing.md, gap: Spacing.md },
  divider: { marginHorizontal: Spacing.md, borderBottomWidth: StyleSheet.hairlineWidth },
  summary: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, paddingVertical: Spacing.lg },
  icon: { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center" },
  row: { minHeight: 56, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm },
  description: { ...Typography.supporting, marginTop: Spacing.sm, marginHorizontal: Spacing.sm },
});
