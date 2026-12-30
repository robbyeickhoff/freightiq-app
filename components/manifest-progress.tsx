import { Text, View } from "react-native";
import { useAppTheme } from "@/context/theme-context";
import { RawColors } from "@/constants/theme";

const steps = ["Import", "Review", "Sequence", "Ready"] as const;

export function ManifestProgress({ step }: { step: typeof steps[number] }) {
  const { colors, colorScheme } = useAppTheme();
  return (
    <View accessible accessibilityLabel={`Step ${steps.indexOf(step) + 1} of 4, ${step}`}
      style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
      {steps.map((label, i) => (
        <View key={label} style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
          {i > 0 && <Text style={{ color: colors.textSecondary }}>›</Text>}
          <Text style={{
            fontWeight: step === label ? "700" : "400",
            color: step !== label ? colors.textSecondary : colorScheme === "light" ? RawColors.sunriseDeep : colors.accentStrong,
          }}>{label}</Text>
        </View>
      ))}
    </View>
  );
}
