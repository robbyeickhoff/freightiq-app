import type { ReactNode } from "react";
import { abbreviateAddress, displayStopName } from "@/utils/address-display";
import { Modal, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import { DestinationBackButton } from "@/components/ui/destination-back-button";
import { AppButton } from "@/components/ui/app-button";
import { AppCard } from "@/components/ui/app-card";
import { AppChoiceChip } from "@/components/ui/app-choice-chip";
import { AppIcon, type AppIconName } from "@/components/ui/app-icon";
import { Spacing, Typography } from "@/constants/theme";
import { useAppTheme } from "@/context/theme-context";
import { useReducedMotion } from "@/hooks/use-reduced-motion";

export type QuickIntelSectionKey = "truckFit" | "deliveryZone" | "deliveryType" | "backIn";

type QuickIntelSheetProps = {
  address: string;
  backInRequired: boolean | null;
  deliveryType: string;
  deliveryZoneSet: boolean;
  fromPreview: boolean;
  initialOrder: QuickIntelSectionKey[];
  inline?: boolean;
  onBackInChange: (value: boolean) => void;
  onCancel: () => void;
  onDeliveryTypeChange: (value: "Dock" | "Forklift" | "Liftgate") => void;
  deliveryZoneCard: ReactNode;
  deliveryZoneView: ReactNode;
  deliveryZone3D: boolean;
  onCloseDeliveryZone: () => void;
  onDismiss: () => void;
  onSave: () => void;
  onTruckFitChange: (value: "53'" | "48'" | "40'" | "28'") => void;
  saving: boolean;
  readOnly: boolean;
  stopName: string;
  truckFit: string;
  visible: boolean;
};

const SECTION_META: Record<
  QuickIntelSectionKey,
  {
    icon: AppIconName;
    label: string;
  }
> = {
  truckFit: { icon: "truckFit", label: "Truck Fit" },
  deliveryZone: { icon: "deliveryZone", label: "Delivery Zone" },
  deliveryType: { icon: "deliveryType", label: "Delivery Type" },
  backIn: { icon: "backIn", label: "Back In" },
};

export function QuickIntelSheet({
  address,
  backInRequired,
  deliveryType,
  deliveryZoneSet,
  fromPreview,
  initialOrder,
  inline = false,
  onBackInChange,
  onCancel,
  onDeliveryTypeChange,
  deliveryZoneCard,
  deliveryZoneView,
  deliveryZone3D,
  onCloseDeliveryZone,
  onDismiss,
  onSave,
  onTruckFitChange,
  saving,
  readOnly,
  stopName,
  truckFit,
  visible,
}: QuickIntelSheetProps) {
  const { colors } = useAppTheme();
  const { fontScale } = useWindowDimensions();
  const reduceMotionEnabled = useReducedMotion();
  const usesAccessibilityLayout = fontScale >= 1.5;
  const completionBySection: Record<QuickIntelSectionKey, boolean> = {
    truckFit: Boolean(truckFit),
    deliveryZone: deliveryZoneSet,
    deliveryType: Boolean(deliveryType),
    backIn: backInRequired !== null,
  };
  const completedCount = Object.values(completionBySection).filter(Boolean).length;

  function renderChoiceGrid(
    options: readonly string[],
    selectedValue: string,
    onChange: (value: string) => void,
  ) {
    return (
      <View style={[styles.choiceGrid, usesAccessibilityLayout && styles.accessibilityChoiceGrid]}>
        {options.map((option) => (
          <AppChoiceChip
            key={option}
            accessibilityRole="radio"
            disabled={readOnly || saving}
            label={option}
            onPress={() => onChange(option)}
            selected={selectedValue === option}
            style={[styles.choice, usesAccessibilityLayout && styles.accessibilityChoice]}
          />
        ))}
      </View>
    );
  }

  function renderSection(sectionKey: QuickIntelSectionKey) {
    const meta = SECTION_META[sectionKey];
    const isComplete = completionBySection[sectionKey];

    return (
      <AppCard key={sectionKey} contentStyle={styles.sectionCard}>
        <View style={styles.sectionHeader}>
          <View style={[styles.sectionIcon, { backgroundColor: colors.accentMuted }]}>
            <AppIcon
              color={isComplete ? colors.accentStrong : colors.textSecondary}
              name={meta.icon}
              size={20}
            />
          </View>
          <View style={styles.sectionHeading}>
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>{meta.label}</Text>
            <Text
              style={[
                styles.sectionStatus,
                { color: isComplete ? colors.success : colors.textSecondary },
              ]}
            >
              {isComplete ? "Complete" : "Missing"}
            </Text>
          </View>
        </View>

        {sectionKey === "truckFit"
          ? renderChoiceGrid(["53'", "48'", "40'", "28'"], truckFit, (value) =>
              onTruckFitChange(value as "53'" | "48'" | "40'" | "28'"),
            )
          : null}

        {sectionKey === "deliveryType"
          ? renderChoiceGrid(["Dock", "Forklift", "Liftgate"], deliveryType, (value) =>
              onDeliveryTypeChange(value as "Dock" | "Forklift" | "Liftgate"),
            )
          : null}

        {sectionKey === "backIn" ? (
          <>
            {renderChoiceGrid(
              ["Yes", "No"],
              backInRequired === true ? "Yes" : backInRequired === false ? "No" : "",
              (value) => onBackInChange(value === "Yes"),
            )}
            <Text style={[styles.helperText, { color: colors.textSecondary }]}>
              Leave this unanswered if you are not sure.
            </Text>
          </>
        ) : null}

      </AppCard>
    );
  }

  const content = (
    <SafeAreaView edges={inline ? [] : undefined} style={[styles.screen, { backgroundColor: colors.background }]}>
      {deliveryZoneView ? <>
        {!deliveryZone3D ? <DestinationBackButton label="Back to Core Intel" onPress={onCloseDeliveryZone} style={styles.backButton} /> : null}
        {deliveryZoneView}
      </> : null}
      <View style={deliveryZoneView ? styles.hidden : styles.screen}>
        <DestinationBackButton
          label={fromPreview ? "Back to Map" : "Back to Intel"}
          onPress={onCancel}
          style={styles.backButton}
        />
        <View
          style={[
            styles.header,
            usesAccessibilityLayout && styles.accessibilityHeader,
            { borderBottomColor: colors.border },
          ]}
        >
          <View style={styles.headerCopy}>
            <Text style={[styles.title, { color: colors.textPrimary }]}>Core Intel</Text>
            {!usesAccessibilityLayout ? (
              <>
                <Text numberOfLines={1} style={[styles.stopName, { color: colors.textPrimary }]}>
                  {displayStopName(stopName)}
                </Text>
                {address ? (
                  <Text numberOfLines={2} style={[styles.address, { color: colors.textSecondary }]}>
                    {abbreviateAddress(address)}
                  </Text>
                ) : null}
              </>
            ) : null}
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {usesAccessibilityLayout ? (
            <View style={styles.accessibilityStopContext}>
              <Text style={[styles.stopName, { color: colors.textPrimary }]}>{displayStopName(stopName)}</Text>
              {address ? (
                <Text style={[styles.address, { color: colors.textSecondary }]}>{abbreviateAddress(address)}</Text>
              ) : null}
            </View>
          ) : null}

          <View style={[styles.progressRow, usesAccessibilityLayout && styles.accessibilityStack]}>
            <View style={styles.progressCopy}>
              <AppIcon
                color={completedCount === 4 ? colors.success : colors.accentStrong}
                name={completedCount === 4 ? "check" : "incomplete"}
                size={20}
              />
              <Text style={[styles.progressText, { color: colors.textPrimary }]}>
                {completedCount} of 4 core intel
              </Text>
            </View>
            <Text style={[styles.progressHint, { color: colors.textSecondary }]}>
              Partial saves are okay
            </Text>
          </View>

          {initialOrder.map((section) => section === "deliveryZone" ? (
            <View key={section}>{deliveryZoneCard}</View>
          ) : renderSection(section))}
        </ScrollView>

        <View
          style={[
            styles.footer,
            usesAccessibilityLayout && styles.accessibilityFooter,
            { backgroundColor: colors.surface, borderTopColor: colors.border },
          ]}
        >
          <AppButton disabled={saving} fullWidth={usesAccessibilityLayout} onPress={onCancel} size="compact" variant="secondary">
            Cancel
          </AppButton>
          <AppButton
            fullWidth={usesAccessibilityLayout}
            disabled={readOnly}
            loading={saving}
            onPress={onSave}
            size="compact"
          >
            Save Intel
          </AppButton>
        </View>
      </View>
    </SafeAreaView>
  );

  if (inline) return visible ? content : null;

  return (
    <Modal
      animationType={reduceMotionEnabled ? "none" : "slide"}
      onDismiss={onDismiss}
      onRequestClose={deliveryZoneView ? onCloseDeliveryZone : onCancel}
      presentationStyle="fullScreen"
      visible={visible}
    >
      <SafeAreaProvider>{content}</SafeAreaProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  hidden: { display: "none" },
  backButton: {
    marginHorizontal: Spacing.md,
  },
  header: {
    minHeight: 112,
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    gap: Spacing.md,
  },
  headerCopy: {
    flex: 1,
    gap: 2,
  },
  accessibilityHeader: {
    minHeight: 0,
  },
  accessibilityStopContext: {
    gap: Spacing.xxs,
  },
  title: {
    ...Typography.screenTitle,
  },
  stopName: {
    ...Typography.sectionTitle,
  },
  address: {
    ...Typography.supporting,
  },
  content: {
    padding: Spacing.md,
    paddingBottom: Spacing.xl,
    gap: Spacing.sm,
  },
  progressRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.md,
    paddingVertical: Spacing.xs,
  },
  progressCopy: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  progressText: {
    ...Typography.sectionTitle,
  },
  progressHint: {
    ...Typography.supporting,
    textAlign: "right",
    flexShrink: 1,
  },
  sectionCard: {
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  sectionIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  sectionHeading: {
    flex: 1,
  },
  sectionTitle: {
    ...Typography.sectionTitle,
  },
  sectionStatus: {
    ...Typography.supporting,
    fontWeight: "700",
  },
  choiceGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.xs,
  },
  choice: {
    minWidth: "47%",
    flexGrow: 1,
  },
  accessibilityChoiceGrid: {
    flexDirection: "column",
  },
  accessibilityChoice: {
    minWidth: 0,
    width: "100%",
  },
  helperText: {
    ...Typography.supporting,
  },
  footer: {
    flexDirection: "row",
    justifyContent: "center",
    borderTopWidth: 1,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    gap: Spacing.sm,
  },
  accessibilityStack: {
    alignItems: "stretch",
    flexDirection: "column",
  },
  accessibilityFooter: {
    flexDirection: "column",
  },
});
