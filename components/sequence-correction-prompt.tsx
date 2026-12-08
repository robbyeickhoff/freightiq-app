import { useState } from "react";
import { Modal, ScrollView, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import { SequenceChoiceRow, SequenceRowDivider } from "@/components/sequence-choice-row";
import { AppButton } from "@/components/ui/app-button";
import { AppCard } from "@/components/ui/app-card";
import { Spacing, Typography } from "@/constants/theme";
import { useAppTheme } from "@/context/theme-context";
import { displayStopName } from "@/utils/address-display";
import { correctionPairs, routeCorrectionReasons, scopeCorrectionOrder, type RouteCorrectionReason } from "@/utils/route-correction-evidence";
import { archiveCorrectionReview, type CorrectionReviewRecord } from "@/utils/route-correction-review";
import { submitPilotCorrection } from "@/utils/route-learning-pilot";
import type { TodayRouteStop } from "@/utils/todays-route";

export function SequenceCorrectionPrompt({ before, stops, userId, routeKey, canShare, onClose }: {
  before: string[];
  stops: TodayRouteStop[];
  userId: string;
  routeKey: string;
  canShare: boolean;
  onClose: () => void;
}) {
  const { colors } = useAppTheme();
  const [scope, setScope] = useState<"personal" | "shared">();
  const [selected, setSelected] = useState<string[]>([]);
  const [reason, setReason] = useState<RouteCorrectionReason>();
  const [recordedAt, setRecordedAt] = useState(() => new Date().toISOString());
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [saved, setSaved] = useState(false);
  const after = stops.map(stop => stop.id);
  const affected = new Set(correctionPairs(before, after).flat());
  const scopedOrder = scopeCorrectionOrder(before, after, selected);
  const text = { ...Typography.supporting, color: colors.textPrimary };

  async function save(another: boolean) {
    if (!scope || !reason || !scopedOrder || saving) return;
    setSaving(true);
    setMessage("");
    const record: CorrectionReviewRecord = {
      suggestedIds: before,
      chosenIds: scopedOrder,
      reason,
      routeKey,
      recordedAt,
      stops: stops.map(({ id, address, lat, lng }) => ({ id, address, lat, lng })),
    };
    try {
      if (scope === "personal") {
        await archiveCorrectionReview(userId, { ...record, scope });
      } else {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 8000);
        try {
          if (!await submitPilotCorrection(record, controller.signal)) {
            setMessage("This move doesn’t change the area order. You can remember it for yourself.");
            return;
          }
        } finally {
          clearTimeout(timeout);
        }
      }
      if (!another) {
        onClose();
        return;
      }
      setSaved(true);
      setScope(undefined);
      setSelected([]);
      setReason(undefined);
      setRecordedAt(new Date().toISOString());
      setMessage(scope === "personal" ? "Preference saved on this phone." : "Correction sent for review.");
    } catch {
      setMessage("Couldn’t save this preference. Your route order is saved. Try again or skip.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible animationType="slide" onRequestClose={() => { if (!saving) onClose(); }}>
      <SafeAreaProvider>
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
          <ScrollView contentContainerStyle={{ padding: Spacing.md, gap: Spacing.sm }}>
            <Text accessibilityRole="header" style={{ ...text, fontWeight: "700" }}>
              {scope ? "Choose Stops and Reason" : "Remember this change?"}
            </Text>
            {scope ? (
              <>
                <AppCard clipContent>
                  {stops.map(stop => affected.has(stop.id) ? (
                    <View key={stop.id}>
                      <SequenceChoiceRow label={displayStopName(stop.name)} selected={selected.includes(stop.id)}
                        disabled={saving} onPress={() => setSelected(current => current.includes(stop.id)
                          ? current.filter(id => id !== stop.id) : [...current, stop.id])} />
                      <SequenceRowDivider />
                    </View>
                  ) : null)}
                </AppCard>
                <AppCard clipContent>
                  {(Object.keys(routeCorrectionReasons) as RouteCorrectionReason[]).map((item, index) => (
                    <View key={item}>
                      {index ? <SequenceRowDivider /> : null}
                      <SequenceChoiceRow label={routeCorrectionReasons[item]} selected={reason === item}
                        disabled={saving} onPress={() => setReason(item)} />
                    </View>
                  ))}
                </AppCard>
                <AppButton size="compact" disabled={saving || !scopedOrder || !reason} onPress={() => void save(false)}>
                  {scope === "personal" ? "Save Preference" : "Send for Review"}
                </AppButton>
                <AppButton size="compact" variant="secondary" disabled={saving || !scopedOrder || !reason}
                  onPress={() => void save(true)}>
                  {scope === "personal" ? "Save and Add Another" : "Send and Add Another"}
                </AppButton>
                <AppButton size="compact" variant="secondary" disabled={saving}
                  onPress={() => { setScope(undefined); setMessage(""); }}>Back</AppButton>
              </>
            ) : (
              <AppCard clipContent>
                <SequenceChoiceRow label="Remember for Me" detail="Save a preference on this phone."
                  onPress={() => setScope("personal")} />
                {canShare ? (
                  <>
                    <SequenceRowDivider />
                    <SequenceChoiceRow label="Share with Other Drivers" detail="Send the correction for review."
                      onPress={() => setScope("shared")} />
                  </>
                ) : null}
              </AppCard>
            )}
            {message ? <Text style={text} accessibilityLiveRegion="polite">{message}</Text> : null}
            <AppButton size="compact" variant="secondary" disabled={saving} onPress={onClose}>
              {saved && !scope ? "Done" : "Skip"}
            </AppButton>
          </ScrollView>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}
