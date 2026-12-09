import { Text } from "react-native";

import { AppButton, type AppButtonProps } from "@/components/ui/app-button";
import { AppIcon } from "@/components/ui/app-icon";
import { Typography } from "@/constants/theme";
import { useAppTheme } from "@/context/theme-context";

export function DestinationBackButton({ label, onPress, style }: {
  label: string;
  onPress: NonNullable<AppButtonProps["onPress"]>;
  style?: AppButtonProps["style"];
}) {
  const { colors } = useAppTheme();

  return (
    <AppButton size="compact" variant="tertiary" accessibilityLabel={label}
      onPress={onPress} style={[{ alignSelf: "flex-start" }, style]}>
      <AppIcon name="chevronLeft" size={20} color={colors.accentStrong} />
      <Text style={{ ...Typography.buttonLabel, color: colors.accentStrong, flexShrink: 1 }}>{label}</Text>
    </AppButton>
  );
}
