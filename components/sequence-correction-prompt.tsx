import { useRef, useState } from "react";
import { randomUUID } from "expo-crypto";
import { ActivityIndicator, Alert, Keyboard, KeyboardAvoidingView, Modal, Platform, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import { SequenceChoiceRow, SequenceRowDivider } from "@/components/sequence-choice-row";
import { AppButton } from "@/components/ui/app-button";
import { DestinationBackButton } from "@/components/ui/destination-back-button";
import { AppCard } from "@/components/ui/app-card";
import { Spacing, Typography } from "@/constants/theme";
import { useAppTheme } from "@/context/theme-context";
import { displayStopName } from "@/utils/address-display";
import { routeCorrectionReasons, scopeCorrectionOrder, scopeRelativeCorrection, type RouteCorrectionReason } from "@/utils/route-correction-evidence";
import type { CorrectionReviewRecord } from "@/utils/route-correction-review";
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
  const [savedRuleTextByStop, setSavedRuleTextByStop] = useState<Record<string, string>>({});
  const [reasonsByStop, setReasonsByStop] = useState<Record<string, RouteCorrectionReason[]>>({});
  const [recordedAt, setRecordedAt] = useState(() => new Date().toISOString());
  const [pendingAction, setPendingAction] = useState<"draft" | "save" | null>(null);
  const saving = Boolean(pendingAction);
  const [draft, setDraft] = useState<ConfirmedSequenceRule>();
  const [editingDraft, setEditingDraft] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const draftInputRef = useRef<TextInput>(null);
  const draftPreviewRef = useRef<View>(null);
  const positionDraftPreview = useRef(false);
  const scrollOffset = useRef(0);
  const showEditingBar = Boolean(draft && editingDraft);
  const [reviewReasonsOnly, setReviewReasonsOnly] = useState(false);
  const [message, setMessage] = useState("");
  const after = stops.map(stop => stop.id);
  const movedStops = stops.filter(stop => movedIds.includes(stop.id));
  const hasPendingStops = movedStops.some(stop => !statusByStop[stop.id]);
  const canCopy = movedStops.some(stop => stop.id !== selected && !statusByStop[stop.id]);
  const relativeAnchor = selected ? relativeMoves[selected] : undefined;
  const scopedOrder = selected ? relativeAnchor
    ? scopeRelativeCorrection(before, after, selected, relativeAnchor)
    : scopeCorrectionOrder(before, after, [selected]) : undefined;
  const showReasonActions = Boolean(selected && !statusByStop[selected] && !draft && !reviewReasonsOnly && !copyTargets);
  const reasonActionsDisabled = saving || !scopedOrder || !selected || !reasonsByStop[selected]?.length;
  const text = { ...Typography.supporting, color: colors.textPrimary };

  function revealDraftInput() {
    const scroll = scrollRef.current;
    const input = draftInputRef.current;
    if (!scroll || !input?.isFocused()) return;
    scroll.getNativeScrollRef()?.measureInWindow((_x, viewportTop, _width, viewportHeight) => {
      input.measureInWindow((_inputX, inputTop, _inputWidth, inputHeight) => {
        if (!input.isFocused() || viewportHeight <= 0 || inputHeight <= 0) return;
        if (inputTop < viewportTop || inputTop + inputHeight > viewportTop + viewportHeight) {
          scroll.scrollTo({ y: Math.max(0, scrollOffset.current + inputTop - viewportTop - Spacing.sm), animated: false });
        }
      });
    });
  }

  function revealDraftPreview() {
    const scroll = scrollRef.current;
    const preview = draftPreviewRef.current;
    if (!positionDraftPreview.current || !scroll || !preview) return;
    scroll.getNativeScrollRef()?.measureInWindow((_x, viewportTop, _width, viewportHeight) => {
      preview.measureInWindow((_previewX, previewTop, _previewWidth, previewHeight) => {
        if (!positionDraftPreview.current || draftPreviewRef.current !== preview ||
            viewportHeight <= 0 || previewHeight <= 0) return;
        positionDraftPreview.current = false;
        const hiddenHeight = previewTop + previewHeight + Spacing.sm - viewportTop - viewportHeight;
        if (hiddenHeight > 0) {
          scroll.scrollTo({ y: scrollOffset.current + hiddenHeight, animated: true });
        }
      });
    });
  }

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
    setReviewReasonsOnly(false);
    setRecordedAt(new Date().toISOString());
  }

  async function draftRule() {
    if (!selected || !scopedOrder || saving) return;
    setPendingAction("draft");
    setMessage("");
    setReviewReasonsOnly(false);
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
      const rule = draftRouteFlowRule(result?.proposal, evidence, randomUUID(), stops);
      if (rule) {
        positionDraftPreview.current = true;
        // Internal stop identifiers in generated prose can look like route positions.
        const mentionsStopNumber = /\bstops?\s*(?:(?:no\.?|numbers?)\s*|#\s*)?(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\b|\b\d+(?:st|nd|rd|th)\s+stop\b/i.test(rule.text);
        const explanation = mentionsStopNumber
          ? evidence.reasons.map(reason => routeCorrectionReasons[reason]).join(" · ")
          : rule.text;
        setDraft({ ...rule, text: explanation });
      } else {
        if (canShare) setReviewReasonsOnly(true);
        else setMessage("A rule draft is unavailable. Try again or skip to keep today’s order.");
      }
    } finally {
      setPendingAction(null);
    }
  }

  async function confirmRule(updateId?: string) {
    if (!selected || !draft || saving || !draft.text.trim()) return;
    setPendingAction("save");
    setMessage("");
    try {
      const { duplicate, saved } = await saveConfirmedSequenceRule(userId, draft, updateId);
      if (duplicate) {
        Alert.alert("You already saved this rule", "It applies to the same stop order and routing conditions.", [
          { text: "Keep Existing", style: "cancel", onPress: () => {
            setSavedRuleTextByStop(current => ({ ...current, [selected]: duplicate.text }));
            finishStop(selected, "Routing rule already saved");
          } },
          { text: "Update Rule", onPress: () => void confirmRule(duplicate.id) },
        ]);
        return;
      }
      if (saved) {
        setSavedRuleTextByStop(current => ({ ...current, [selected]: saved.text }));
        finishStop(selected, "Routing rule saved");
      }
    } catch {
      setMessage("Couldn’t save the rule. Try again or keep the change for today.");
    } finally {
      setPendingAction(null);
    }
  }

  async function sendForReview(candidate?: ConfirmedSequenceRule) {
    if (!selected || !scopedOrder || saving || !canShare) return;
    const [reason, ...additionalReasons] = reasonsByStop[selected] ?? [];
    if (!reason) return;
    setPendingAction("save");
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
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      try {
        if (!await submitPilotCorrection(record, controller.signal, candidate)) {
          setMessage("Couldn’t verify the stop order for review. Go back to Sequence and check the move.");
          return;
        }
      } finally {
        clearTimeout(timeout);
      }
      finishStop(selected, "Sent for Review");
    } catch {
      setMessage("Couldn’t send this move for review. Your route order is saved. Try again or skip.");
    } finally {
      setPendingAction(null);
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
          <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
            <View style={{ padding: Spacing.md, gap: Spacing.xs }}>
              <DestinationBackButton label="Back to Sequence" onPress={backToSequence} />
              <Text accessibilityRole="header" style={{ ...Typography.screenTitle, color: colors.textPrimary }}>
                Why did you change the order?
              </Text>
              <Text style={{ ...Typography.body, color: colors.textSecondary }}>
                {copyTargets ? "Select the moves to copy these reasons to." : "Tap a stop, then choose all reasons that apply."}
              </Text>
            </View>
            <ScrollView ref={scrollRef} style={{ flex: 1 }} keyboardShouldPersistTaps="handled"
              onLayout={revealDraftInput}
              onScroll={event => { scrollOffset.current = event.nativeEvent.contentOffset.y; }}
              scrollEventThrottle={16}
              keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
              contentContainerStyle={{ paddingHorizontal: Spacing.md, paddingBottom: Spacing.md, gap: Spacing.sm }}>
              {movedStops.map(stop => {
                const reasons = reasonsByStop[stop.id] ?? [];
                const status = statusByStop[stop.id];
                const canReopen = status === "Sent for Review" || status === "Routing rule saved"
                  || status === "Routing rule already saved";
                const savedRuleText = savedRuleTextByStop[stop.id];
                const expanded = !copyTargets && (!status || canReopen) && selected === stop.id;
                const canReceiveCopy = Boolean(copyTargets && !status && selected !== stop.id);
                const rowDetail = status ?? (copyTargets && selected === stop.id
                  ? "Copying from this stop" : reasons.length ? `${reasons.length} selected` : undefined);
                const position = after.indexOf(stop.id);
                const anchor = stops.find(item => item.id === relativeMoves[stop.id]);
                const movement = anchor
                  ? `Stop ${position + 1} · Moved ${position < after.indexOf(anchor.id) ? "before" : "after"} ${displayStopName(anchor.name)}`
                  : `Stop ${before.indexOf(stop.id) + 1} → Stop ${position + 1}`;
                return (
                  <AppCard key={stop.id} clipContent>
                    <SequenceChoiceRow large label={displayStopName(stop.name)}
                      detail={`${movement}${rowDetail ? ` · ${rowDetail}` : ""}`}
                      expanded={(status && !canReopen) || copyTargets ? undefined : expanded}
                      checked={canReceiveCopy ? copyTargets?.includes(stop.id) : undefined}
                      disabled={saving}
                      onPress={canReceiveCopy ? () => setCopyTargets(current => current?.includes(stop.id)
                        ? current.filter(id => id !== stop.id) : [...(current ?? []), stop.id])
                        : (status && !canReopen) || copyTargets ? undefined : () => {
                          setSelected(expanded ? undefined : stop.id);
                          setDraft(undefined);
                          setReviewReasonsOnly(false);
                          setMessage("");
                        }} />
                    {expanded && canReopen ? (
                      <View style={{ padding: Spacing.md, gap: Spacing.xs }}>
                        {savedRuleText ? <Text style={text}>{savedRuleText}</Text> : null}
                        {reasons.map(reason => <Text key={reason} style={text}>{routeCorrectionReasons[reason]}</Text>)}
                      </View>
                    ) : expanded ? (
                      <>
                        {!draft && !reviewReasonsOnly ? (Object.keys(routeCorrectionReasons) as RouteCorrectionReason[]).filter(item => item !== "other").map(item => (
                          <View key={item}>
                            <SequenceRowDivider />
                            <SequenceChoiceRow label={routeCorrectionReasons[item]} selected={reasons.includes(item)}
                              disabled={saving} onPress={() => {
                                setReviewReasonsOnly(false);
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
                              <View ref={draftPreviewRef} collapsable={false}
                                onLayout={() => requestAnimationFrame(revealDraftPreview)}
                                style={{ padding: Spacing.md, gap: Spacing.sm }}>
                                <Text style={text}>Review your rule</Text>
                                {draft.exampleOrder ? (
                                  <Text style={{ ...text, fontWeight: "600" }}>
                                    {draft.exampleOrder.map(displayStopName).join(draft.exampleOrder.length === 2 ? " before " : " → ")}
                                  </Text>
                                ) : null}
                                <TextInput ref={draftInputRef} accessibilityLabel="Why you changed the order" value={draft.text}
                                  editable={!saving} multiline maxLength={300}
                                  onFocus={() => { setEditingDraft(true); requestAnimationFrame(revealDraftInput); }}
                                  onBlur={() => setEditingDraft(false)}
                                  style={{ ...text, borderColor: colors.border, borderWidth: 1, borderRadius: 10,
                                    padding: Spacing.sm, maxHeight: editingDraft ? 180 : undefined }}
                                  onChangeText={value => setDraft({ ...draft, text: value })} />
                                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm }}>
                                  <AppButton size="compact" variant="secondary"
                                    style={{ borderColor: saving || !draft.text.trim() ? colors.border : colors.accentStrong }}
                                    disabled={saving || !draft.text.trim()} onPress={() => void confirmRule()}>
                                    Save for Me
                                  </AppButton>
                                  {canShare ? (
                                    <AppButton size="compact" variant="secondary"
                                      style={{ borderColor: saving || !draft.text.trim() ? colors.border : colors.accentStrong }}
                                      disabled={saving || !draft.text.trim()} onPress={() => void sendForReview(draft)}>Send for Review</AppButton>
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
                            ) : reviewReasonsOnly ? (
                              <View style={{ padding: Spacing.md, gap: Spacing.sm }}>
                                <Text style={text}>Review your reasons</Text>
                                <Text style={{ ...text, color: colors.textSecondary }}>
                                  A rule draft is unavailable for this move. Sending your move and reasons can still help improve future routes for you and other drivers.
                                </Text>
                                {reasons.map(reason => <Text key={reason} style={text}>{routeCorrectionReasons[reason]}</Text>)}
                                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm }}>
                                  <AppButton size="compact" variant="secondary" disabled={saving}
                                    onPress={() => void sendForReview()}>Send Reasons for Review</AppButton>
                                  <AppButton size="compact" variant="secondary" disabled={saving}
                                    onPress={() => { setReviewReasonsOnly(false); setMessage(""); }}>Edit Reasons</AppButton>
                                </View>
                              </View>
                            ) : canCopy ? (
                              <View style={{ padding: Spacing.md }}>
                                <AppButton size="compact" variant="secondary"
                                  style={{ alignSelf: "flex-start", borderColor: saving ? colors.border : colors.accentStrong }}
                                  disabled={saving} onPress={() => { setCopyTargets([]); setMessage(""); }}>
                                  Copy Reasons to Other Moves
                                </AppButton>
                              </View>
                            ) : null}
                          </>
                        ) : null}
                      </>
                    ) : null}
                  </AppCard>
                );
              })}
            </ScrollView>
            <View style={{
              paddingHorizontal: Spacing.md, paddingTop: showEditingBar ? 0 : Spacing.sm,
              gap: Spacing.xs, alignItems: "center",
              backgroundColor: showEditingBar ? colors.surfaceElevated : colors.background,
              borderTopWidth: 1, borderTopColor: colors.border,
            }}>
              {message && !showEditingBar ? <Text style={text} accessibilityLiveRegion="polite">{message}</Text> : null}
              {showEditingBar ? (
                <AppButton size="compact" variant="tertiary" textStyle={Typography.supporting}
                  style={{ alignSelf: "flex-end" }} onPress={Keyboard.dismiss}>Done Editing</AppButton>
              ) : copyTargets ? (
                <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: Spacing.sm }}>
                  <AppButton size="compact" disabled={!copyTargets.length} onPress={copySelectedReasons}>Copy Reasons</AppButton>
                  <AppButton size="compact" variant="secondary" onPress={() => setCopyTargets(null)}>Cancel</AppButton>
                </View>
              ) : (
                <>
                  {pendingAction === "draft" ? (
                    <View style={{ flexDirection: "row", alignItems: "center", gap: Spacing.sm, minHeight: 44 }}>
                      <ActivityIndicator color={colors.accentStrong} />
                      <Text accessibilityLiveRegion="polite" style={text}>Drafting your rule…</Text>
                    </View>
                  ) : showReasonActions && (canShare || sequenceAIEnabled) ? (
                    <AppButton size="compact" variant="secondary"
                      style={{ borderColor: reasonActionsDisabled ? colors.border : colors.accentStrong }}
                      disabled={reasonActionsDisabled} onPress={() => {
                        if (sequenceAIEnabled) void draftRule();
                        else setReviewReasonsOnly(true);
                      }}>
                      {sequenceAIEnabled ? "Draft a Rule" : "Review Reasons"}
                    </AppButton>
                  ) : null}
                  {showReasonActions && sequenceAIEnabled && pendingAction !== "draft" ? (
                    <Text style={{ ...text, color: colors.textSecondary, textAlign: "center" }}>
                      {canShare
                        ? "Review the draft before saving it for yourself or sending it for review."
                        : "Review the draft before saving it for yourself."}
                    </Text>
                  ) : null}
                  <AppButton size="compact" variant="tertiary" textStyle={Typography.supporting}
                    disabled={saving} onPress={onClose}>
                    {hasPendingStops ? Object.keys(statusByStop).length ? "Skip Remaining" : "Skip" : "Done"}
                  </AppButton>
                </>
              )}
            </View>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}
