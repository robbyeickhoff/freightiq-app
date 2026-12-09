import { useState } from "react";
import { Modal, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import { SequenceChoiceRow, SequenceRowDivider } from "@/components/sequence-choice-row";
import { AppButton } from "@/components/ui/app-button";
import { AppCard } from "@/components/ui/app-card";
import { Spacing, Typography } from "@/constants/theme";
import { useAppTheme } from "@/context/theme-context";
import { displayStopName } from "@/utils/address-display";
import { routeCorrectionReasons, scopeCorrectionOrder, type RouteCorrectionReason } from "@/utils/route-correction-evidence";
import { archiveCorrectionReview, type CorrectionReviewRecord } from "@/utils/route-correction-review";
import { submitPilotCorrection } from "@/utils/route-learning-pilot";
import { draftSequenceRule, type ConfirmedSequenceRule } from "@/utils/confirmed-sequence-rules";
import { saveConfirmedSequenceRule } from "@/utils/confirmed-sequence-rule-storage";
import { learningCell } from "@/utils/route-learning-scope";
import { requestSequenceRule, sequenceAIEnabled } from "@/utils/sequence-ai-client";
import type { TodayRouteStop } from "@/utils/todays-route";

export function SequenceCorrectionPrompt({ before, stops, movedIds, userId, routeKey, canShare, onClose }: {
  before: string[];
  stops: TodayRouteStop[];
  movedIds: string[];
  userId: string;
  routeKey: string;
  canShare: boolean;
  onClose: () => void;
}) {
  const { colors } = useAppTheme();
  const [selected, setSelected] = useState<string>();
  const [copyTargets, setCopyTargets] = useState<string[] | null>(null);
  const [statusByStop, setStatusByStop] = useState<Record<string, string>>({});
  const [reasonsByStop, setReasonsByStop] = useState<Record<string, RouteCorrectionReason[]>>({});
  const [recordedAt, setRecordedAt] = useState(() => new Date().toISOString());
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<ConfirmedSequenceRule>();
  const [message, setMessage] = useState("");
  const after = stops.map(stop => stop.id);
  const movedStops = stops.filter(stop => movedIds.includes(stop.id));
  const hasPendingStops = movedStops.some(stop => !statusByStop[stop.id]);
  const canCopy = movedStops.some(stop => stop.id !== selected && !statusByStop[stop.id]);
  const scopedOrder = selected ? scopeCorrectionOrder(before, after, [selected]) : undefined;
  const text = { ...Typography.supporting, color: colors.textPrimary };

  function copySelectedReasons() {
    if (!selected || !copyTargets?.length) return;
    setReasonsByStop(current => {
      const next = { ...current };
      for (const id of copyTargets) {
        next[id] = [...new Set([...(current[id] ?? []), ...(current[selected] ?? [])])];
      }
      return next;
    });
    setCopyTargets(null);
    setSelected(undefined);
    setMessage(copyTargets.length === 1 ? "Reasons copied to 1 move." : `Reasons copied to ${copyTargets.length} moves.`);
  }

  function finishStop(stopId: string, status: string) {
    setStatusByStop(current => ({ ...current, [stopId]: status }));
    setSelected(undefined);
    setDraft(undefined);
    setRecordedAt(new Date().toISOString());
  }

  async function draftRule() {
    if (!selected || !scopedOrder || saving) return;
    setSaving(true);
    setMessage("");
    const mapIndex = (id: string) => after.indexOf(id);
    const evidence = {
      before: before.map(mapIndex),
      after: scopedOrder.map(mapIndex),
      cells: stops.map(learningCell),
      moved: mapIndex(selected),
      reasons: reasonsByStop[selected] ?? [],
    };
    try {
      const result = await requestSequenceRule(evidence, new AbortController().signal);
      const rule = draftSequenceRule(result?.proposal, evidence, `${routeKey}:${recordedAt}`);
      if (rule) {
        setDraft(rule);
      } else {
        setMessage("No rule draft is available. You can still save or share this correction.");
      }
    } finally {
      setSaving(false);
    }
  }

  async function confirmRule() {
    if (!selected || !draft || saving || !draft.text.trim()) return;
    setSaving(true);
    setMessage("");
    try {
      await saveConfirmedSequenceRule(userId, draft);
      finishStop(selected, "Routing rule saved");
    } catch {
      setMessage("Couldn’t save the rule. Try again or keep the change for today.");
    } finally {
      setSaving(false);
    }
  }

  async function save(scope: "personal" | "shared", candidate?: ConfirmedSequenceRule) {
    if (!selected || !scopedOrder || saving || (scope === "shared" && !canShare)) return;
    const [reason, ...additionalReasons] = reasonsByStop[selected] ?? [];
    if (!reason) return;
    setSaving(true);
    setMessage("");
    const record: CorrectionReviewRecord = {
      suggestedIds: before,
      chosenIds: scopedOrder,
      reason,
      ...(additionalReasons.length ? { additionalReasons } : {}),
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
          if (!await submitPilotCorrection(record, controller.signal, candidate)) {
            setMessage("This move doesn’t change the area order. You can remember it for yourself.");
            return;
          }
        } finally {
          clearTimeout(timeout);
        }
      }
      finishStop(selected, scope === "personal" ? "Remembered for Me" : "Sent for Review");
    } catch {
      setMessage("Couldn’t save this preference. Your route order is saved. Try again or skip.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible animationType="slide" onRequestClose={() => { if (copyTargets) setCopyTargets(null); else if (!saving) onClose(); }}>
      <SafeAreaProvider>
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
          <View style={{ padding: Spacing.md, gap: Spacing.xs }}>
            <Text accessibilityRole="header" style={{ ...Typography.screenTitle, color: colors.textPrimary }}>
              Why did you change the order?
            </Text>
            <Text style={{ ...Typography.body, color: colors.textSecondary }}>
              {copyTargets ? "Select the moves to copy these reasons to." : "Tap a stop, then choose all reasons that apply."}
            </Text>
          </View>
          <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingHorizontal: Spacing.md, paddingBottom: Spacing.md, gap: Spacing.sm }}>
            {movedStops.map(stop => {
              const reasons = reasonsByStop[stop.id] ?? [];
              const status = statusByStop[stop.id];
              const expanded = !copyTargets && !status && selected === stop.id;
              const canReceiveCopy = Boolean(copyTargets && !status && selected !== stop.id);
              const rowDetail = status ?? (copyTargets && selected === stop.id
                ? "Copying from this stop" : reasons.length ? `${reasons.length} selected` : undefined);
              const disabled = saving || !scopedOrder;
              return (
                <AppCard key={stop.id} clipContent>
                  <SequenceChoiceRow large label={displayStopName(stop.name)}
                    detail={`Stop ${before.indexOf(stop.id) + 1} → Stop ${after.indexOf(stop.id) + 1}${rowDetail ? ` · ${rowDetail}` : ""}`}
                    expanded={status || copyTargets ? undefined : expanded}
                    checked={canReceiveCopy ? copyTargets?.includes(stop.id) : undefined}
                    disabled={saving}
                    onPress={canReceiveCopy ? () => setCopyTargets(current => current?.includes(stop.id)
                      ? current.filter(id => id !== stop.id) : [...(current ?? []), stop.id])
                      : status || copyTargets ? undefined : () => {
                        setSelected(expanded ? undefined : stop.id);
                        setDraft(undefined);
                        setMessage("");
                      }} />
                  {expanded ? (
                    <>
                      {!draft ? (Object.keys(routeCorrectionReasons) as RouteCorrectionReason[]).map(item => (
                        <View key={item}>
                          <SequenceRowDivider />
                          <SequenceChoiceRow label={routeCorrectionReasons[item]} selected={reasons.includes(item)}
                            disabled={saving} onPress={() => setReasonsByStop(current => {
                              const choices = current[stop.id] ?? [];
                              return { ...current, [stop.id]: choices.includes(item)
                                ? choices.filter(choice => choice !== item)
                                : [...choices, item] };
                            })} />
                        </View>
                      )) : null}
                      {reasons.length ? (
                        <>
                          <SequenceRowDivider />
                          {draft ? (
                            <View style={{ padding: Spacing.md, gap: Spacing.sm }}>
                              <Text style={text}>Review your rule</Text>
                              <TextInput accessibilityLabel="Routing rule" value={draft.text}
                                editable={!saving} multiline maxLength={300}
                                style={{ ...text, borderColor: colors.border, borderWidth: 1, borderRadius: 10, padding: Spacing.sm }}
                                onChangeText={value => setDraft({ ...draft, text: value })} />
                              <Text style={{ ...text, color: colors.textSecondary }}>
                                Applies on the same approach when both delivery areas are on your route.
                              </Text>
                              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm }}>
                                <AppButton size="compact" disabled={saving || !draft.text.trim()} onPress={() => void confirmRule()}>
                                  Always Do It This Way
                                </AppButton>
                                {canShare ? (
                                  <AppButton size="compact" variant="secondary" disabled={saving}
                                    onPress={() => void save("shared", draft)}>Send for Review</AppButton>
                                ) : null}
                                <AppButton size="compact" variant="secondary" disabled={saving}
                                  onPress={() => finishStop(stop.id, "Today Only")}>Today Only</AppButton>
                              </View>
                            </View>
                          ) : (
                            <View style={{ padding: Spacing.md, gap: Spacing.sm }}>
                              {canCopy ? (
                                <AppButton size="compact" variant="secondary" style={{ alignSelf: "flex-start" }}
                                  disabled={saving} onPress={() => { setCopyTargets([]); setMessage(""); }}>
                                  Copy Reasons to Other Moves
                                </AppButton>
                              ) : null}
                              {canShare ? (
                                <Text style={{ ...text, color: colors.textSecondary }}>
                                  Save on this phone or send this stop’s reasons to FreightIQ for review.
                                </Text>
                              ) : null}
                              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: Spacing.sm }}>
                                <AppButton size="compact" variant="secondary" style={{ alignSelf: "flex-start", borderColor: disabled ? colors.border : colors.accentStrong }} disabled={disabled} onPress={() => void save("personal")}>
                                  Remember for Me
                                </AppButton>
                                {sequenceAIEnabled ? (
                                  <AppButton size="compact" variant="secondary" disabled={disabled} onPress={() => void draftRule()}>
                                    Draft a Rule
                                  </AppButton>
                                ) : null}
                                {canShare ? (
                                  <AppButton size="compact" variant="secondary" style={{ alignSelf: "flex-start", borderColor: disabled ? colors.border : colors.accentStrong }} disabled={disabled} onPress={() => void save("shared")}>
                                    Send for Review
                                  </AppButton>
                                ) : null}
                              </View>
                            </View>
                          )}
                        </>
                      ) : null}
                    </>
                  ) : null}
                </AppCard>
              );
            })}
          </ScrollView>
          <View style={{ padding: Spacing.md, gap: Spacing.sm, alignItems: "center" }}>
            {message ? <Text style={text} accessibilityLiveRegion="polite">{message}</Text> : null}
            {copyTargets ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: Spacing.sm }}>
                <AppButton size="compact" disabled={!copyTargets.length} onPress={copySelectedReasons}>Copy Reasons</AppButton>
                <AppButton size="compact" variant="secondary" onPress={() => setCopyTargets(null)}>Cancel</AppButton>
              </View>
            ) : (
              <AppButton size="compact" variant={hasPendingStops ? "tertiary" : "secondary"}
                style={hasPendingStops ? undefined : { borderColor: colors.accentStrong }}
                disabled={saving} onPress={onClose}>
                {hasPendingStops ? Object.keys(statusByStop).length ? "Skip Remaining" : "Skip" : "Done"}
              </AppButton>
            )}
          </View>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}
