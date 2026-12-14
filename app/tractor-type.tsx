import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AppButton } from "@/components/ui/app-button";
import { AppCard } from "@/components/ui/app-card";
import { AppIcon } from "@/components/ui/app-icon";
import { DestinationBackButton } from "@/components/ui/destination-back-button";
import { Spacing, Typography } from "@/constants/theme";
import { useAppTheme } from "@/context/theme-context";

const TRACTOR_TYPES = [
  "Single Axle Day Cab",
  "Tandem Axle Day Cab",
  "Tandem Axle Sleeper",
] as const;

export default function TractorTypeScreen() {
  const { colors } = useAppTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ tractorType?: string; returnTo?: string; name?: string }>();
  const returnTo: "/setup-profile" | "/(tabs)/profile" =
    params.returnTo === "/(tabs)/profile" ? "/(tabs)/profile" : "/setup-profile";
  const [selectedType, setSelectedType] = useState<string>(
    typeof params.tractorType === "string" && params.tractorType
      ? params.tractorType
      : TRACTOR_TYPES[0],
  );

  function handleSelect(option: string) {
    setSelectedType(option);
    router.navigate({ pathname: returnTo, params: { name: params.name, tractorType: option } });
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <DestinationBackButton
        label={returnTo === "/setup-profile" ? "Back to Profile Setup" : "Back to Profile"}
        onPress={() => router.back()}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={[Typography.screenTitle, { color: colors.textPrimary }]}>
          Tractor Type
        </Text>
        <Text style={[Typography.body, { color: colors.textSecondary }]}>
          Choose the tractor you drive most often.
        </Text>
        <AppCard clipContent accessibilityRole="radiogroup" accessibilityLabel="Tractor type">
          {TRACTOR_TYPES.map((option, index) => {
            const checked = selectedType === option;
            return (
              <AppButton
                key={option}
                accessibilityRole="radio"
                accessibilityLabel={option}
                accessibilityState={{ checked }}
                accessibilityHint="Returns to your profile with this tractor selected"
                variant="tertiary"
                size="compact"
                onPress={() => handleSelect(option)}
                style={[
                  styles.row,
                  index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
                  checked && { backgroundColor: colors.accentMuted },
                ]}
              >
                <Text style={[Typography.buttonLabel, styles.label, { color: colors.textPrimary }]}>
                  {option}
                </Text>
                {checked && <AppIcon name="check" size={24} color={colors.accentStrong} />}
              </AppButton>
            );
          })}
        </AppCard>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing.md, paddingTop: Spacing.sm, gap: Spacing.md },
  row: {
    minHeight: 60,
    justifyContent: "space-between",
    borderRadius: 0,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
  },
  label: { flex: 1 },
});
