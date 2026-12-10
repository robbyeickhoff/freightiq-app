import { useState } from "react";
import { Modal, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import { SequenceChoiceRow, SequenceRowDivider } from "@/components/sequence-choice-row";
import { AppButton } from "@/components/ui/app-button";
import { DestinationBackButton } from "@/components/ui/destination-back-button";
import { AppCard } from "@/components/ui/app-card";
import { Spacing, Typography } from "@/constants/theme";
import { useAppTheme } from "@/context/theme-context";
import { displayStopName } from "@/utils/address-display";
import { routeCorrectionReasons, scopeCorrectionOrder, scopeRelativeCorrection, type RouteCorrectionReason } from "@/utils/route-correction-evidence";
import { archiveCorrectionReview, type CorrectionReviewRecord } from "@/utils/route-correction-review";
import { submitPilotCorrection } from "@/utils/route-learning-pilot";
import { draftRouteFlowRule, type ConfirmedSequenceRule } from "@/utils/confirmed-sequence-rules";
import { saveConfirmedSequenceRule } from "@/utils/confirmed-sequence-rule-storage";
import { learningCell } from "@/utils/route-learning-scope";
import { requestSequenceRule, sequenceAIEnabled } from "@/utils/sequence-ai-client";
import type { TodayRouteStop } from "@/utils/todays-route";

export function SequenceCorrectionPrompt({ before, stops, movedIds, relativeMoves, userId, routeKey, canShare, onBackToSequence, onClose }: {
  before: string[];
  stops: TodayRouteStop[];
  movedIds: string[];
  relativeMoves: Record<string, string>;
  userId: string;
  routeKey: string;
  canShare: boolean;
  onBackToSequence: (savedIds: string[]) => void;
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
  const [draftUnavailable, setDraftUnavailable] = useState(false);
  const [message, setMessage] = useState("");
  const after = stops.map(stop => stop.id);
  const movedStops = stops.filter(stop => movedIds.includes(stop.id));
  const hasPendingStops = movedStops.some(stop => !statusByStop[stop.id]);
  const canCopy = movedStops.some(stop => stop.id !== selected && !statusByStop[stop.id]);
  const relativeAnchor = selected ? relativeMoves[selected] : undefined;
  const scopedOrder = selected ? relativeAnchor
    ? scopeRelativeCorrection(before, after, selected, relativeAnchor)
    : scopeCorrectionOrder(before, after, [selected]) : undefined;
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
    setDraftUnavailable(false);
    setRecordedAt(new Date().toISOString());
  }

  async function draftRule() {
    if (!selected || !scopedOrder || saving) return;
    setSaving(true);
    setMessage("");
    setDraftUnavailable(false);
    const mapIndex = (id: string) => after.indexOf(id);
    const evidence = {
      before: before.map(mapIndex),
      after: scopedOrder.map(mapIndex),
      routeAfter: after.map(mapIndex),
      ruleFormat: "route_flow",
      cells: stops.map(learningCell),
      moved: mapIndex(selected),
      reasons: reasonsByStop[selected] ?? [],
    };
    try {
      const result = await requestSequenceRule(evidence, new AbortController().signal);
      const rule = draftRouteFlowRule(result?.proposal, evidence, `${routeKey}:${recordedAt}`);
      if (rule) {
        setDraft(rule);
      } else {
        setDraftUnavailable(true);
        setMessage(result?.proposal
          ? "This move needs clearer approach and exit areas to save it as a rule. You can still save or share your reasons."
          : "No rule draft is available. You can still save or share your reasons.");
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

  function backToSequence() {
    if (saving) return;
    onBackToSequence(Object.keys(statusByStop));
  }

  return (
    <Modal visible animationType="slide" onRequestClose={() => {
      if (copyTargets) setCopyTargets(null);
      else backToSequence();
    }}>
      <SafeAreaProvider>
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
          <View style={{ padding: Spacing.md, gap: Spacing.xs }}>
            <DestinationBackButton label="Back to Sequence" onPress={backToSequence} />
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
              const position = after.indexOf(stop.id);
              const anchor = stops.find(item => item.id === relativeMoves[stop.id]);
              const movement = anchor
                ? `Stop ${position + 1} · Moved ${position < after.indexOf(anchor.id) ? "before" : "after"} ${displayStopName(anchor.name)}`
                : `Stop ${before.indexOf(stop.id) + 1} → Stop ${position + 1}`;
              return (
                <AppCard key={stop.id} clipContent>
                  <SequenceChoiceRow large label={displayStopName(stop.name)}
                    detail={`${movement}${rowDetail ? ` · ${rowDetail}` : ""}`}
                    expanded={status || copyTargets ? undefined : expanded}
                    checked={canReceiveCopy ? copyTargets?.includes(stop.id) : undefined}
                    disabled={saving}
                    onPress={canReceiveCopy ? () => setCopyTargets(current => current?.includes(stop.id)
                      ? current.filter(id => id !== stop.id) : [...(current ?? []), stop.id])
                      : status || copyTargets ? undefined : () => {
                        setSelected(expanded ? undefined : stop.id);
                        setDraft(undefined);
                        setDraftUnavailable(false);
                        setMessage("");
                      }} />
                  {expanded ? (
                    <>
                      {!draft ? (Object.keys(routeCorrectionReasons) as RouteCorrectionReason[]).filter(item => item !== "other").map(item => (
                        <View key={item}>
                          <SequenceRowDivider />
                          <SequenceChoiceRow label={routeCorrectionReasons[item]} selected={reasons.includes(item)}
                            disabled={saving} onPress={() => {
                              setDraftUnavailable(false);
                              setMessage("");
                              setReasonsByStop(current => {
                                const choices = current[stop.id] ?? [];
                                return { ...current, [stop.id]: choices.includes(item)
                                  ? choices.filter(choice => choice !== item)
                                  : [...choices, item] };
                              });
                            }} />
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
                                {canShare
                                  ? "Save the written rule on this phone, or send the proposed order and reasons for review."
                                  : "Save this rule on your phone for future routes."}
                              </Text>
                              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm }}>
                                <AppButton size="compact" variant="secondary"
                                  style={{ borderColor: saving || !draft.text.trim() ? colors.border : colors.accentStrong }}
                                  disabled={saving || !draft.text.trim()} onPress={() => void confirmRule()}>
                                  Save for Me
                                </AppButton>
                                {canShare ? (
                                  <AppButton size="compact" variant="secondary"
                                    style={{ borderColor: saving || !draft.text.trim() ? colors.border : colors.accentStrong }}
                                    disabled={saving || !draft.text.trim()} onPress={() => void save("shared", draft)}>Send for Review</AppButton>
                                ) : null}
                                <AppButton size="compact" variant="secondary" disabled={saving}
                                  onPress={() => { setDraft(undefined); setMessage(""); }}>Edit Reasons</AppButton>
                                <AppButton size="compact" variant="secondary"
                                  style={{ borderColor: saving ? colors.border : colors.accentStrong }}
                                  disabled={saving} onPress={() => finishStop(stop.id, "Today Only")}>
                                  Today Only
                                </AppButton>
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
                              {sequenceAIEnabled ? (
                                <Text style={{ ...text, color: colors.textSecondary }}>
                                  Draft a rule for future routes, or remember your reasons on this phone.
                                </Text>
                              ) : null}
                              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: Spacing.sm }}>
                                <AppButton size="compact" variant="secondary" style={{ alignSelf: "flex-start", borderColor: disabled ? colors.border : colors.accentStrong }} disabled={disabled} onPress={() => void save("personal")}>
                                  Remember for Me
                                </AppButton>
                                {sequenceAIEnabled ? (
                                  <AppButton size="compact" variant="secondary" style={{ alignSelf: "flex-start", borderColor: disabled ? colors.border : colors.accentStrong }} disabled={disabled} onPress={() => void draftRule()}>
                                    Draft a Rule
                                  </AppButton>
                                ) : null}
                                {canShare && (!sequenceAIEnabled || draftUnavailable) ? (
                                  <AppButton size="compact" variant="secondary" style={{ alignSelf: "flex-start", borderColor: disabled ? colors.border : colors.accentStrong }} disabled={disabled} onPress={() => void save("shared")}>
                                    Send Reasons for Review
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
              <AppButton size="compact" variant="secondary"
                style={{ borderColor: saving ? colors.border : colors.accentStrong }}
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
