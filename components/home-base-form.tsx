import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";

import { AppButton } from "@/components/ui/app-button";
import { YardAddressSearch } from "@/components/yard-address-search";
import { Spacing, Typography } from "@/constants/theme";
import { useAppTheme } from "@/context/theme-context";
import { displayRouteEndpointAddress } from "@/utils/address-display";
import { clearHomeBaseYard, readHomeBaseYard, saveHomeBaseYard, type YardLocation } from "@/utils/home-base-yard";

export function HomeBaseForm({ userId, onChange }: {
  userId: string | null;
  onChange?: (address: string) => void;
}) {
  const { colors } = useAppTheme();
  const [saved, setSaved] = useState("");
  const [selected, setSelected] = useState<YardLocation | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!userId) return;
    let active = true;
    void readHomeBaseYard(userId).then(value => {
      if (active) setSaved(value ?? "");
    }).catch(() => {
      if (active) setMessage("Couldn’t load your Home Base.");
    });
    return () => { active = false; };
  }, [userId]);

  async function update(yard: YardLocation | null) {
    if (!userId || busy) return;
    setBusy(true);
    setMessage("");
    try {
      if (yard) await saveHomeBaseYard(userId, yard);
      else await clearHomeBaseYard(userId);
      setSaved(yard?.label ?? "");
      onChange?.(yard?.label ?? "");
      setSelected(null);
      setMessage(yard ? "Home Base saved on this phone." : "Home Base removed.");
    } catch {
      setMessage(yard ? "Couldn’t save your Home Base. Try again." : "Couldn’t remove your Home Base. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const text = { ...Typography.supporting, color: colors.textPrimary };
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: Spacing.md, gap: Spacing.md }}>
        <Text style={text}>Use your Home Base for route planning and navigation.</Text>
        {saved ? (
          <View style={{ gap: Spacing.xs }}>
            <Text style={{ ...text, fontWeight: "700" }}>Saved address</Text>
            <Text style={text}>{displayRouteEndpointAddress(saved)}</Text>
          </View>
        ) : null}
        <YardAddressSearch key={saved} disabled={busy || !userId} onSelect={setSelected} />
        <View style={{ alignItems: "flex-start", gap: Spacing.xs }}>
          <AppButton size="compact" disabled={!selected || !userId} loading={busy}
            onPress={() => { if (selected) void update(selected); }}>Save Home Base</AppButton>
          {saved ? <AppButton size="compact" variant="secondary" disabled={busy}
            onPress={() => void update(null)}>Remove Home Base</AppButton> : null}
        </View>
        {message ? <Text style={text} accessibilityLiveRegion="polite">{message}</Text> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
