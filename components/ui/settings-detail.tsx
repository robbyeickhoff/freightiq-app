import { router } from "expo-router";
import type { ReactNode } from "react";
import { StyleSheet, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AppButton, type AppButtonProps } from "@/components/ui/app-button";
import { DestinationBackButton } from "@/components/ui/destination-back-button";
import { Spacing, Typography } from "@/constants/theme";
import { useAppTheme } from "@/context/theme-context";

export function SettingsDetail({ children, backLabel = "Back to Settings" }: {
  children: ReactNode;
  backLabel?: string;
}) {
  const { colors } = useAppTheme();
  return (
    <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: colors.background }}>
      <DestinationBackButton
        label={backLabel}
        onPress={() => router.canGoBack() ? router.back() : router.replace("/(tabs)/profile/settings")}
      />
      {children}
    </SafeAreaView>
  );
}

export function SettingsHeading({ children }: { children: string }) {
  const { colors } = useAppTheme();
  return (
    <Text accessibilityRole="header" style={[Typography.screenTitle, { color: colors.textPrimary }]}>
      {children}
    </Text>
  );
}

export function SettingsAction({ tone = "outline", children, ...props }: Pick<
  AppButtonProps, "onPress" | "accessibilityHint" | "disabled" | "loading"
> & { children: string; tone?: "outline" | "danger" | "primary" }) {
  const { colors } = useAppTheme();
  const primary = tone === "primary";
  const danger = tone === "danger";
  const inactive = props.disabled || props.loading;
  const label = primary ? colors.textOnAccent : colors.textPrimary;
  return (
    <AppButton
      {...props}
      accessibilityLabel={children}
      size="compact"
      variant={primary ? "primary" : "secondary"}
      style={[
        styles.action,
        !inactive && !primary && { borderColor: danger ? colors.danger : colors.accentStrong },
      ]}
    >
      <Text textBreakStrategy="simple" style={[Typography.buttonLabel, styles.label, { color: inactive ? colors.disabled : label }]}>
        {children}
      </Text>
    </AppButton>
  );
}

export const settingsContent = {
  gap: Spacing.md,
  paddingHorizontal: Spacing.md,
  paddingTop: Spacing.sm,
  paddingBottom: Spacing.xxl,
};

const styles = StyleSheet.create({
  action: { alignSelf: "center", maxWidth: "100%", borderRadius: 24, paddingVertical: Spacing.sm },
  label: { textAlign: "center", flexShrink: 1, paddingHorizontal: Spacing.xxs },
});
