import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, Keyboard, Modal, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import { HomeBaseForm } from "@/components/home-base-form";
import { SequenceChoiceRow } from "@/components/sequence-choice-row";
import { AppButton } from "@/components/ui/app-button";
import { AppCard } from "@/components/ui/app-card";
import { DestinationBackButton } from "@/components/ui/destination-back-button";
import { AppIcon } from "@/components/ui/app-icon";
import { Spacing, Typography } from "@/constants/theme";
import { useAppTheme } from "@/context/theme-context";
import { resolveHomeBaseDirectNavigation } from "@/utils/direct-navigation";
import { hasEmbeddedNavigation } from "@/utils/embedded-navigation";
import { displayRouteEndpointAddress } from "@/utils/address-display";
import { readHomeBaseDestination, searchYardAddresses } from "@/utils/home-base-yard";

export function HomeBaseNavigationShortcut({ userId, searchResult = false, compact = false, fullWidth = false }: {
  userId: string;
  searchResult?: boolean;
  compact?: boolean;
  fullWidth?: boolean;
}) {
  const { colors } = useAppTheme();
  const router = useRouter();
  const [address, setAddress] = useState<string | null>();
  const [showSetup, setShowSetup] = useState(false);
  const [busy, setBusy] = useState(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    void readHomeBaseDestination(userId).then(yard => {
      if (active) setAddress(yard?.label ?? null);
    }).catch(() => {});
    return () => { active = false; };
  }, [userId]));

  async function navigate() {
    if (busy) return;
    Keyboard.dismiss();
    setBusy(true);
    try {
      const yard = await readHomeBaseDestination(userId);
      if (!yard) {
        setAddress(null);
        setShowSetup(true);
        return;
      }
      if (!hasEmbeddedNavigation) {
        Alert.alert("Mapbox navigation unavailable", "This build doesn’t support navigation inside FreightIQ.");
        return;
      }
      const destination = await resolveHomeBaseDirectNavigation(yard, async () => {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);
        try {
          return await searchYardAddresses(yard.label, controller.signal);
        } finally {
          clearTimeout(timeout);
        }
      });
      if (!destination) {
        Alert.alert("Couldn’t find Home Base", "Check your saved Home Base address and try again.");
        return;
      }
      router.push({ pathname: "/active-navigation", params: {
        direct: JSON.stringify(destination),
        ...(searchResult ? {} : { returnTo: "route" }),
      } });
    } catch {
      Alert.alert("Couldn’t open Home Base", "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const label = address === null ? "Set Up Home Base" : "Navigate to Home Base";
  const closeSetup = () => setShowSetup(false);
  return (
    <>
      {searchResult ? (
        <AppCard clipContent elevation="floating">
          <SequenceChoiceRow label={address ? "Home Base" : label}
            detail={address ? displayRouteEndpointAddress(address) : undefined}
            disabled={busy} onPress={() => void navigate()} />
        </AppCard>
      ) : fullWidth ? (
        <AppButton fullWidth variant={address === null ? "secondary" : "primary"} loading={busy}
          style={{ borderRadius: 24, ...(address === null ? { borderColor: colors.accentStrong } : {}) }}
          accessibilityLabel={label} onPress={() => void navigate()}>
          <AppIcon name="navigation" size={20} color={address === null ? colors.accentStrong : colors.textOnAccent} />
          <Text style={{ ...Typography.buttonLabel, color: address === null ? colors.accentStrong : colors.textOnAccent, flexShrink: 1, textAlign: "center" }}>
            {label}
          </Text>
        </AppButton>
      ) : (
        <AppButton size="compact" variant="secondary" loading={busy}
          style={[{ alignSelf: "center", maxWidth: "100%", borderRadius: 22 }, compact && { paddingHorizontal: Spacing.sm }]}
          accessibilityLabel={label}
          onPress={() => void navigate()}>
          <AppIcon name={compact ? "home" : "navigation"} size={compact ? 18 : 17} color={colors.accentStrong} />
          <Text style={{ ...Typography.supporting, color: colors.textPrimary, fontWeight: "700", flexShrink: 1 }}>
            {compact ? "Home Base" : label}
          </Text>
        </AppButton>
      )}
      <Modal visible={showSetup} onRequestClose={closeSetup} animationType="slide">
        <SafeAreaProvider>
          <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
            <View style={{ paddingHorizontal: Spacing.md, gap: Spacing.xs }}>
              <DestinationBackButton label={searchResult ? "Back to Map" : "Back to Route"} onPress={closeSetup} />
              <Text accessibilityRole="header" style={{ ...Typography.supporting, fontWeight: "700", color: colors.textPrimary }}>
                Home Base
              </Text>
            </View>
            <HomeBaseForm userId={userId} onChange={value => setAddress(value || null)} />
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
    </>
  );
}
