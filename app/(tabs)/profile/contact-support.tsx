import { useState } from "react";
import { readNavigationTrace } from "@/utils/navigation-trace";
import { router } from "expo-router";
import { Alert, Linking, ScrollView, StyleSheet, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AppButton } from "@/components/ui/app-button";
import { DestinationBackButton } from "@/components/ui/destination-back-button";
import { AppCard } from "@/components/ui/app-card";
import { Spacing, Typography } from "@/constants/theme";
import { useAppTheme } from "@/context/theme-context";

const SUPPORT_URL = "https://freightiqapp.com/contact";
const SUPPORT_EMAIL_URL = "mailto:hello@freightiqapp.com";

export default function ContactSupportScreen() {
  const { colors } = useAppTheme();
  const [history, setHistory] = useState<string | null>(null);
  async function toggleHistory() {
    if (history !== null) {
      setHistory(null);
      return;
    }
    const rows = await readNavigationTrace();
    setHistory(rows.reverse().map(({ at, event }) =>
      `${new Date(at).toLocaleTimeString()}  ${event.replaceAll("-", " ")}`
    ).join("\n") || "No recent events available.");
  }

  async function openSupportDestination(url: string, destination: string) {
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert(`Unable to open ${destination}`, "Contact FreightIQ at hello@freightiqapp.com.");
    }
  }

  return (
    <SafeAreaView
      edges={["top", "bottom"]}
      style={[styles.container, { backgroundColor: colors.background }]}
    >
      <DestinationBackButton
        label="Back to Settings"
        onPress={() => router.canGoBack() ? router.back() : router.replace("/(tabs)/profile/settings")}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={[Typography.screenTitle, { color: colors.textPrimary }]}>
          Contact Support
        </Text>
        <Text style={[styles.intro, { color: colors.textSecondary }]}>
          Contact FreightIQ for account access, incorrect or unsafe content, privacy and deletion
          questions, or general app problems.
        </Text>

        <AppCard style={styles.panel} contentStyle={styles.card}>
          <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
            Support form
          </Text>
          <Text style={[styles.cardCopy, { color: colors.textSecondary }]}>
            Ask a question or describe the problem on the FreightIQ website.
          </Text>
          <AppButton
            size="compact"
            variant="secondary"
            style={[styles.action, { borderColor: colors.accentStrong }]}
            accessibilityHint="Opens the FreightIQ support form in your browser"
            onPress={() => void openSupportDestination(SUPPORT_URL, "Support Form")}
          >
            Open Support Form
          </AppButton>
        </AppCard>

        <AppCard style={styles.panel} contentStyle={styles.card}>
          <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>Email</Text>
          <Text style={[styles.cardCopy, { color: colors.textSecondary }]}>
            We review messages sent to hello@freightiqapp.com and reply from the same address.
          </Text>
          <AppButton
            size="compact"
            variant="secondary"
            style={[styles.action, { borderColor: colors.accentStrong }]}
            accessibilityHint="Opens your email app addressed to FreightIQ"
            onPress={() => void openSupportDestination(SUPPORT_EMAIL_URL, "Email")}
          >
            Email FreightIQ
          </AppButton>
        </AppCard>
        <AppCard style={styles.panel} contentStyle={styles.card}>
          <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>Navigation diagnostics</Text>
          <Text style={[styles.cardCopy, { color: colors.textSecondary }]}>
            Recent app events on this device, newest first. Nothing is sent to support.
          </Text>
          <AppButton size="compact" variant="secondary" style={[styles.action, { borderColor: colors.accentStrong }]}
            onPress={() => void toggleHistory()}>
            {history === null ? "View Recent Events" : "Hide Events"}
          </AppButton>
          {history !== null ? (
            <Text selectable style={[styles.cardCopy, { color: colors.textPrimary }]}>{history}</Text>
          ) : null}
        </AppCard>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: Spacing.md, paddingTop: Spacing.sm, paddingBottom: Spacing.xxl },
  intro: { ...Typography.body, marginTop: Spacing.xs },
  panel: { marginTop: Spacing.md },
  card: { gap: Spacing.sm, padding: Spacing.md },
  cardTitle: { ...Typography.sectionTitle },
  cardCopy: { ...Typography.body },
  action: { alignSelf: "center", borderRadius: 24, maxWidth: "100%", marginTop: Spacing.xs },
});
