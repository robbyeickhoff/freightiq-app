import { Pressable, StyleSheet, Text, View } from "react-native";

import { AppIcon } from "@/components/ui/app-icon";
import { Spacing, Typography } from "@/constants/theme";
import { useAppTheme } from "@/context/theme-context";

export function SequenceChoiceRow({ label, detail, selected, checked, expanded, disabled, onPress, large, roomy, destructive }: {
  label: string;
  detail?: string;
  large?: boolean;
  roomy?: boolean;
  destructive?: boolean;
  selected?: boolean;
  checked?: boolean;
  expanded?: boolean;
  disabled?: boolean;
  onPress?: () => void;
}) {
  const { colors } = useAppTheme();
  const content = (
    <>
      <View style={styles.copy}>
        <Text style={[styles.label, large && styles.largeLabel, { color: destructive ? colors.danger : colors.textPrimary }]}>{label}</Text>
        {detail ? <Text style={[large ? Typography.body : Typography.supporting, { color: colors.textSecondary }]}>{detail}</Text> : null}
      </View>
      {checked !== undefined ? (
        <View style={[styles.checkbox, { borderColor: checked ? colors.accentStrong : colors.textSecondary }]}>
          {checked ? <AppIcon name="check" size={15} color={colors.accentStrong} /> : null}
        </View>
      ) : expanded !== undefined ? (
        <View style={{ transform: [{ rotate: expanded ? "90deg" : "0deg" }] }}>
          <AppIcon name="chevronRight" size={18} color={colors.textSecondary} />
        </View>
      ) : selected !== undefined ? (
        <View style={styles.check}>
          {selected ? <AppIcon name="check" size={19} color={colors.accentStrong} /> : null}
        </View>
      ) : null}
    </>
  );
  const rowStyle = [styles.row, roomy && styles.roomyRow];
  if (!onPress) return <View style={rowStyle}>{content}</View>;
  return (
    <Pressable accessibilityRole={checked === undefined ? "button" : "checkbox"} accessibilityState={{ selected, checked, expanded, disabled }}
      disabled={disabled} onPress={onPress}
      style={({ pressed }) => [rowStyle, { backgroundColor: pressed ? colors.accentMuted : "transparent" }]}>
      {content}
    </Pressable>
  );
}

export function SequenceRowDivider() {
  const { colors } = useAppTheme();
  return <View style={{ backgroundColor: colors.border, height: StyleSheet.hairlineWidth, marginHorizontal: Spacing.md }} />;
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm, minHeight: 48 },
  roomyRow: { paddingVertical: Spacing.md },
  copy: { flex: 1, gap: 2 },
  label: { ...Typography.supporting, fontWeight: "600" },
  largeLabel: { ...Typography.sectionTitle },
  checkbox: { width: 22, height: 22, borderWidth: 1, borderRadius: 5, alignItems: "center", justifyContent: "center" },
  check: { width: 19, alignItems: "center" },
});
