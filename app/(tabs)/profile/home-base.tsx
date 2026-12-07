import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AppButton } from "@/components/ui/app-button";
import { YardAddressSearch } from "@/components/yard-address-search";
import { Spacing, Typography } from "@/constants/theme";
import { useAppTheme } from "@/context/theme-context";
import { useRouteLearningPilotAccess } from "@/utils/use-route-learning-pilot-access";
import { useTodayRoute } from "@/context/todays-route-context";
import { clearHomeBaseYard, readHomeBaseYard, saveHomeBaseYard, type YardLocation } from "@/utils/home-base-yard";

export default function HomeBaseScreen() {
  const { colors } = useAppTheme();
  const { userId } = useTodayRoute();
  const canUseLearningPilot = useRouteLearningPilotAccess(userId);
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
      setSelected(null);
      setMessage(yard ? "Home Base saved on this phone." : "Home Base removed.");
    } catch {
      setMessage(yard ? "Couldn’t save your Home Base. Try again." : "Couldn’t remove your Home Base. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!__DEV__ && !canUseLearningPilot) return null;
  const text = { ...Typography.supporting, color: colors.textPrimary };
  return (
    <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: colors.background }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: Spacing.md, gap: Spacing.md }}>
          <Text style={text}>Use your Home Base as the finish for suggested routes.</Text>
          {saved ? (
            <View style={{ gap: Spacing.xs }}>
              <Text style={{ ...text, fontWeight: "700" }}>Saved address</Text>
              <Text style={text}>{saved}</Text>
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
    </SafeAreaView>
  );
}
