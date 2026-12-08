import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, Keyboard, Modal, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import { HomeBaseForm } from "@/components/home-base-form";
import { NavigationAppPicker } from "@/components/navigation-app-picker";
import { SequenceChoiceRow } from "@/components/sequence-choice-row";
import { AppButton } from "@/components/ui/app-button";
import { AppCard } from "@/components/ui/app-card";
import { AppIcon } from "@/components/ui/app-icon";
import { Spacing, Typography } from "@/constants/theme";
import { useNavigationPreference } from "@/context/navigation-preference-context";
import { useAppTheme } from "@/context/theme-context";
import { displayRouteEndpointAddress } from "@/utils/address-display";
import { readHomeBaseDestination, searchYardAddresses } from "@/utils/home-base-yard";
import { availableNavigationProviders, openNavigationProvider, type NavigationProvider } from "@/utils/navigation-apps";

export function HomeBaseNavigationShortcut({ userId, searchResult = false }: {
  userId: string;
  searchResult?: boolean;
}) {
  const { colors } = useAppTheme();
  const { navigationPreference } = useNavigationPreference();
  const [address, setAddress] = useState<string | null>();
  const [showSetup, setShowSetup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [providers, setProviders] = useState<NavigationProvider[]>([]);

  useFocusEffect(useCallback(() => {
    let active = true;
    void readHomeBaseDestination(userId).then(yard => {
      if (active) setAddress(yard?.label ?? null);
    }).catch(() => {});
    return () => { active = false; };
  }, [userId]));

  async function navigate(provider?: NavigationProvider) {
    if (busy) return;
    Keyboard.dismiss();
    setBusy(true);
    setProviders([]);
    const choice = provider ?? navigationPreference;
    try {
      const yard = await readHomeBaseDestination(userId);
      if (!yard) {
        setAddress(null);
        setShowSetup(true);
        return;
      }
      if (choice === "ask") {
        setProviders(await availableNavigationProviders());
        return;
      }
      let destination = { label: "Home Base", address: yard.label, lat: yard.lat, lng: yard.lng };
      if (choice === "waze" && (yard.lat === undefined || yard.lng === undefined)) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);
        try {
          const [resolved] = await searchYardAddresses(yard.label, controller.signal);
          if (resolved?.label === yard.label) destination = { ...destination, lat: resolved.lat, lng: resolved.lng };
        } finally {
          clearTimeout(timeout);
        }
      }
      await openNavigationProvider(choice, destination);
    } catch {
      if (choice === "default") {
        Alert.alert("Couldn’t open Home Base", "Please try again.");
      } else {
        Alert.alert("Couldn’t open Home Base", "Try again or use your default navigation app.", [
          { text: "Cancel", style: "cancel" },
          { text: "Use Default", onPress: () => void navigate("default") },
        ]);
      }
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
      ) : (
        <AppButton size="compact" variant="primary" loading={busy}
          style={{ alignSelf: "flex-start", borderRadius: 22 }}
          accessibilityLabel={label}
          onPress={() => void navigate()}>
          <AppIcon name="navigation" size={17} color={colors.textOnAccent} />
          <Text style={{ ...Typography.supporting, color: colors.textOnAccent, fontWeight: "700", flexShrink: 1 }}>
            {label}
          </Text>
        </AppButton>
      )}
      <Modal visible={showSetup} onRequestClose={closeSetup} animationType="slide">
        <SafeAreaProvider>
          <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
            <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: Spacing.md, gap: Spacing.sm }}>
              <AppButton size="icon" variant="tertiary" accessibilityLabel="Back" onPress={closeSetup}>
                <AppIcon name="backIn" size={24} color={colors.textPrimary} />
              </AppButton>
              <Text accessibilityRole="header" style={{ ...Typography.supporting, fontWeight: "700", color: colors.textPrimary }}>
                Home Base
              </Text>
            </View>
            <HomeBaseForm userId={userId} onChange={value => setAddress(value || null)} />
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
      <NavigationAppPicker destinationLabel="Home Base" providers={providers} visible={providers.length > 0}
        onClose={() => setProviders([])} onSelect={provider => void navigate(provider)} />
    </>
  );
}
