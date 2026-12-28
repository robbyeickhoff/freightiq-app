import { TextInput } from "@/components/ui/text-input";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useRef, useState } from "react";
import { randomUUID } from "expo-crypto";
import { ActivityIndicator, Alert, Keyboard, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, useWindowDimensions, type TextInput as NativeTextInput, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import { SequenceChoiceRow, SequenceRowDivider } from "@/components/sequence-choice-row";
import { AppButton } from "@/components/ui/app-button";
import { DestinationBackButton } from "@/components/ui/destination-back-button";
import { AppIcon } from "@/components/ui/app-icon";
import { AppCard } from "@/components/ui/app-card";
import { Spacing, Typography } from "@/constants/theme";
import { useAppTheme } from "@/context/theme-context";
import { displayStopName } from "@/utils/address-display";
import { routeCorrectionReasons as reasonCodes, sectionLesson, type SequenceSection, type RouteCorrectionReason } from "@/utils/route-correction-evidence";
import type { CorrectionReviewRecord } from "@/utils/route-correction-review";
import { submitPilotCorrection } from "@/utils/route-learning-pilot";
import { correctionExplanation, draftCorrectionRule, matchesSection, type ConfirmedSequenceRule } from "@/utils/confirmed-sequence-rules";
import { routingRuleLabel } from "@/utils/routing-rule-label";
import { saveConfirmedSequenceRule } from "@/utils/confirmed-sequence-rule-storage";
import { learningCell } from "@/utils/route-learning-scope";
import { requestSequenceRule, sequenceAIEnabled } from "@/utils/sequence-ai-client";
import type { TodayRouteStop } from "@/utils/todays-route";

// Keep the historical reason labels used by correction exports unchanged.
const routeCorrectionReasons = {
  ...reasonCodes,
  "vehicle-positioning": "Vehicle positioning – Better backing or maneuvering",
};

const reasonRows: [RouteCorrectionReason, string][][] = [
  [["road-flow", "Road flow"], ["right-turn", "Right turns"]],
  [["vehicle-positioning", "Vehicle positioning"], ["trailer-access", "Freight access"]],
  [["time-constraint", "Time constraint"], ["customer-specific", "Customer needs"]],
  [["pickup", "Pickup"], ["pickup-space", "Pickup space"]],
  [["next-stop-setup", "Better setup for previous or next stop"]],
];

function ReasonGrid({ reasons, disabled, onToggle }: {
  reasons: RouteCorrectionReason[];
  disabled: boolean;
  onToggle: (reason: RouteCorrectionReason) => void;
}) {
  const { colors } = useAppTheme();
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 340 || fontScale >= 1.4;
  return (
    <View style={styles.reasons}>
      <View style={styles.reasonHeading}>
        <Text style={[Typography.buttonLabel, { color: colors.textPrimary }]}>Reasons</Text>
        <Text style={[Typography.supporting, { color: colors.textSecondary }]}>
          {reasons.length ? `${reasons.length} selected` : "Select all that apply"}
        </Text>
      </View>
      {reasonRows.map(row => (
        <View key={row[0][0]} style={[styles.reasonRow, !stacked && styles.columns]}>
          {row.map(([id, label]) => {
            const checked = reasons.includes(id);
            return (
              <AppButton key={id} size="compact" variant="secondary" disabled={disabled}
                accessibilityLabel={routeCorrectionReasons[id]} accessibilityRole="checkbox"
                accessibilityState={{ checked }} onPress={() => onToggle(id)}
                style={[styles.choice, !stacked && styles.column, {
                  backgroundColor: checked ? colors.accentMuted : colors.surface,
                  borderColor: checked ? colors.accentStrong : colors.border,
                }]}>
                {checked ? <AppIcon name="check" size={16} color={colors.accentStrong} /> : null}
                <Text style={[styles.choiceLabel, { color: checked ? colors.accentStrong : colors.textPrimary }]}>
                  {label}
                </Text>
              </AppButton>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const explanations = {
  "Save for Me": "Remember this preference on this phone for future routes with similar stops. It stays private.",
  "Send for Review": "Send your order, reasons and exact wording to FreightIQ for private review. Leave out personal details and access codes. Other drivers can benefit if the rule is approved.",
  "Today Only": "Keep this order for today. This won’t save a preference or send anything for review.",
  "Send Reasons for Review": "Send your order and reasons to FreightIQ for review. There’s no rule to save on this phone.",
};
type Choice = keyof typeof explanations;
type Panel = Choice | "What do these choices mean?" | "Sent for Review";
const hintKey = (user: string, choice: Choice) => `freightiq:sequence-hint:v1:${user}:${choice}`;

export function SequenceCorrectionPrompt({ stops, moves, userId, routeKey, routeCreatedAt, canShare, allowStopEditing = false, onBackToSequence, onClose }: {
  stops: TodayRouteStop[];
  moves: Map<string, SequenceSection>;
  userId: string;
  routeKey: string;
  routeCreatedAt: string;
  canShare: boolean;
  allowStopEditing?: boolean;
  onBackToSequence: (handledKeys: string[]) => void;
  onClose: () => void;
}) {
  const { colors } = useAppTheme();
  const [selected, setSelected] = useState<string>();
  const [excluded, setExcluded] = useState<Record<string, string[]>>({});
  const [picker, setPicker] = useState<string[]>();
  const generatedText = useRef("");
  const [copyTargets, setCopyTargets] = useState<string[] | null>(null);
  const [statusByMove, setStatusByMove] = useState<Record<string, string>>({});
  const [savedRuleTextByMove, setSavedRuleTextByMove] = useState<Record<string, string>>({});
  const [reasonsByMove, setReasonsByMove] = useState<Record<string, RouteCorrectionReason[]>>({});
  const [recordedAt, setRecordedAt] = useState(() => new Date().toISOString());
  const [pendingAction, setPendingAction] = useState<"draft" | "save" | null>(null);
  const saving = Boolean(pendingAction);
  const [draft, setDraft] = useState<ConfirmedSequenceRule>();
  const [editingDraft, setEditingDraft] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const draftInputRef = useRef<NativeTextInput>(null);
  const draftPreviewRef = useRef<View>(null);
  const positionDraftPreview = useRef(false);
  const scrollOffset = useRef(0);
  const showEditingBar = Boolean(draft && editingDraft);
  const [reviewReasonsOnly, setReviewReasonsOnly] = useState(false);
  const [message, setMessage] = useState("");
  const [panel, setPanel] = useState<Panel>();
  const [alsoSave, setAlsoSave] = useState(true);
  const seen = useRef(new Set<string>());
  const submitting = useRef(false);
  useEffect(() => {
    for (const choice of Object.keys(explanations) as Choice[]) {
      const key = hintKey(userId, choice);
      void AsyncStorage.getItem(key).then(value => {
        if (value === "1") seen.current.add(key);
      }).catch(() => {}); // Show the explanation again if storage is unavailable.
    }
  }, [userId]);
  const reviews = [...moves.entries()];
  const name = (id: string) => displayStopName(stops.find(stop => stop.id === id)?.name || "Unnamed stop");
  const hasPendingStops = reviews.some(([key]) => !statusByMove[key]);
  const canCopy = reviews.some(([key]) => key !== selected && !statusByMove[key]);
  const section = selected ? moves.get(selected) : undefined;
  const move = selected && section ? sectionLesson(section, picker ?? excluded[selected] ?? []) : undefined;
  const lessonStops = stops.filter(stop => move?.after.includes(stop.id));
  const after = lessonStops.map(stop => stop.id);
  const shareable = canShare && lessonStops.length >= 2;
  const mismatch = "This section no longer matches your route. Go back to Sequence and check the order.";
  const showReasonActions = Boolean(selected && !statusByMove[selected] && !draft && !reviewReasonsOnly && !copyTargets);
  const reasonActionsDisabled = saving || !move || !selected || !reasonsByMove[selected]?.length;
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
    setReasonsByMove(current => {
      const next = { ...current };
      for (const id of copyTargets) {
        next[id] = [...new Set([...(current[id] ?? []), ...(current[selected] ?? [])])];
      }
      return next;
    });
    setCopyTargets(null);
    setSelected(undefined);
    setMessage(copyTargets.length === 1 ? "Reasons copied to 1 section." : `Reasons copied to ${copyTargets.length} sections.`);
  }

  function finishMove(key: string, status: string) {
    setStatusByMove(current => ({ ...current, [key]: status }));
    setSelected(undefined);
    setDraft(undefined);
    setReviewReasonsOnly(false);
    setRecordedAt(new Date().toISOString());
  }

  async function draftRule() {
    if (!selected || !move || saving) return;
    if (!matchesSection(move, lessonStops)) return setMessage(mismatch);
    setPendingAction("draft");
    setMessage("");
    setReviewReasonsOnly(false);
    const mapIndex = (id: string) => after.indexOf(id);
    const evidence = {
      before: move.before.map(mapIndex),
      after: move.after.map(mapIndex),
      routeAfter: after.map(mapIndex),
      ruleFormat: "route_flow",
      cells: lessonStops.map(learningCell),
      // The existing drafting API requires a changed index. Use the
      // first difference consistently, independent of gestures.
      moved: after.findIndex((id, i) => move.before[i] !== id),
      reasons: reasonsByMove[selected] ?? [],
    };
    try {
      // Two-stop drafts use local wording. The AI endpoint needs route context.
      const result = after.length >= 3
        ? await requestSequenceRule(evidence, new AbortController().signal, userId, routeCreatedAt) : undefined;
      const rule = draftCorrectionRule(result?.proposal, evidence, randomUUID(), lessonStops);
      if (rule) {
        if (!matchesSection(move, lessonStops, rule)) return setMessage(mismatch);
        positionDraftPreview.current = true;
        const edited = picker && draft && draft.text !== generatedText.current;
        if (!picker) setAlsoSave(true);
        generatedText.current = rule.text;
        const changed = lessonStops.filter((_, index) => evidence.before[index] !== evidence.after[index]);
        setDraft({
          ...rule,
          ...routingRuleLabel(changed.map(stop => stop.address), evidence.reasons),
          text: edited ? draft.text : rule.text,
        });
      } else {
        if (picker && draft) {
          setMessage("Couldn’t update this rule. Choose different stops or cancel.");
          return;
        }
        // Explain the move even when it cannot become a recurring preference.
        positionDraftPreview.current = true;
        setReviewReasonsOnly(true);
      }
      if (picker) {
        setExcluded(current => ({ ...current, [selected]: picker }));
        setPicker(undefined);
      }
    } finally {
      setPendingAction(null);
    }
  }

  async function confirmRule(updateId?: string) {
    if (!selected || !draft || saving || !draft.text.trim()) return;
    if (!move || !matchesSection(move, lessonStops, draft)) return setMessage(mismatch);
    setPendingAction("save");
    setMessage("");
    try {
      const { duplicate, saved } = await saveConfirmedSequenceRule(userId, draft, updateId);
      if (duplicate) {
        Alert.alert("You already saved this rule", "It applies to the same stop order and routing conditions.", [
          { text: "Keep Existing", style: "cancel", onPress: () => {
            setSavedRuleTextByMove(current => ({ ...current, [selected]: duplicate.text }));
            finishMove(selected, "Routing rule already saved");
          } },
          { text: "Update Rule", onPress: () => void confirmRule(duplicate.id) },
        ]);
        return;
      }
      if (saved) {
        setSavedRuleTextByMove(current => ({ ...current, [selected]: saved.text }));
        finishMove(selected, "Routing rule saved");
      }
    } catch {
      setMessage("Couldn’t save the rule. Try again or keep the change for today.");
    } finally {
      setPendingAction(null);
    }
  }

  function choose(choice: Choice) {
    if (!selected || saving || submitting.current) return;
    Keyboard.dismiss();
    setMessage("");
    // A draft always needs a chance to opt out of the personal copy.
    if (choice === "Send for Review" || !seen.current.has(hintKey(userId, choice))) {
      setPanel(choice);
    } else {
      applyChoice(choice);
    }
  }

  function applyChoice(choice: Choice) {
    if (!selected || saving || submitting.current) return;
    const key = hintKey(userId, choice);
    if (!seen.current.has(key)) {
      seen.current.add(key);
      void AsyncStorage.setItem(key, "1").catch(() => {});
    }
    setPanel(undefined);
    if (choice === "Today Only") finishMove(selected, choice);
    else if (choice === "Save for Me") void confirmRule();
    else void sendForReview(choice === "Send for Review" ? draft : undefined);
  }

  async function saveAfterReview(key: string, rule: ConfirmedSequenceRule) {
    try {
      const { duplicate, saved } = await saveConfirmedSequenceRule(userId, rule);
      const personal = duplicate ?? saved;
      if (!personal) throw new Error("Missing personal rule");
      setSavedRuleTextByMove(current => ({ ...current, [key]: personal.text }));
      finishMove(key, !personal.enabled ? "Sent for Review · Existing rule is off"
        : duplicate ? "Sent for Review · Already saved" : "Sent for Review · Saved for me");
      setPanel(undefined);
    } catch {
      setPanel("Sent for Review");
    }
  }

  async function retryPersonalSave() {
    if (!selected || !draft || submitting.current) return;
    submitting.current = true;
    setPendingAction("save");
    try {
      await saveAfterReview(selected, draft);
    } finally {
      submitting.current = false;
      setPendingAction(null);
    }
  }

  async function sendForReview(candidate?: ConfirmedSequenceRule) {
    if (!selected || !move || saving || submitting.current || !shareable) return;
    if (!matchesSection(move, lessonStops, candidate)) return setMessage(mismatch);
    const [reason, ...additionalReasons] = reasonsByMove[selected] ?? [];
    if (!reason) return;
    submitting.current = true;
    setPendingAction("save");
    setMessage("");
    const record: CorrectionReviewRecord = {
      suggestedIds: move.before,
      chosenIds: move.after,
      reason,
      ...(additionalReasons.length ? { additionalReasons } : {}),
      routeKey,
      recordedAt,
      stops: lessonStops.map(({ id, address, lat, lng }) => ({ id, address, lat, lng })),
    };
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      try {
        if (!await submitPilotCorrection(record, controller.signal, candidate)) {
          setMessage("Couldn’t verify the stop order for review. Go back to Sequence and check the section.");
          return;
        }
      } finally {
        clearTimeout(timeout);
      }
      if (candidate && alsoSave) await saveAfterReview(selected, candidate);
      else finishMove(selected, "Sent for Review");
    } catch {
      setMessage(candidate && alsoSave
        ? "Couldn’t confirm the submission. Your order is kept for today. Retry or use Save for Me to save it on this phone."
        : "Couldn’t confirm the submission. Your order is kept for today. Try again or skip.");
    } finally {
      submitting.current = false;
      setPendingAction(null);
    }
  }

  function cancelStopEdit() {
    if (saving) return;
    setPicker(undefined);
    setMessage("");
  }

  function backToSequence() {
    if (picker) return cancelStopEdit();
    if (saving) return;
    onBackToSequence(Object.keys(statusByMove));
  }

  function closePanel() {
    if (saving) return;
    if (panel === "Sent for Review" && selected) finishMove(selected, "Sent for Review");
    setPanel(undefined);
  }

  const help = "What do these choices mean?";
  const choices: Choice[] = ["Today Only"];
  if (draft || (sequenceAIEnabled && !reviewReasonsOnly)) choices.unshift("Save for Me");
  if (shareable) choices.push(reviewReasonsOnly || !sequenceAIEnabled ? "Send Reasons for Review" : "Send for Review");

  return (
    <Modal visible animationType="slide" onRequestClose={() => {
      if (panel) closePanel();
      else if (copyTargets) setCopyTargets(null);
      else backToSequence();
    }}>
      <SafeAreaProvider>
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
          {panel ? (
            <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: Spacing.md }}>
              <AppCard contentStyle={{ padding: Spacing.md, gap: Spacing.md }}>
                <Text accessibilityRole="header" style={[Typography.sectionTitle, { color: colors.textPrimary }]}>{panel}</Text>
                {panel === help ? choices.map(choice => (
                  <View key={choice} style={{ gap: Spacing.xs }}>
                    <Text style={[Typography.buttonLabel, { color: colors.accentStrong }]}>{choice}</Text>
                    <Text style={text}>{explanations[choice]}{choice === "Send for Review"
                      ? " Uncheck the box if you don’t want to save a personal copy." : ""}</Text>
                  </View>
                )) : panel === "Sent for Review" ? (
                  <>
                    <Text style={text}>Your suggestion was sent, but this phone couldn’t save your preference. Retrying only saves your copy.</Text>
                    <AppButton loading={saving} disabled={saving} onPress={() => void retryPersonalSave()}>Retry Personal Save</AppButton>
                  </>
                ) : (
                  <>
                    <Text style={text}>{explanations[panel]}</Text>
                    {panel === "Send for Review" ? (
                      <SequenceChoiceRow label="Also save this preference for me" checked={alsoSave}
                        detail="Remember it on this phone even if it’s still under review."
                        onPress={() => setAlsoSave(value => !value)} />
                    ) : null}
                    <AppButton onPress={() => applyChoice(panel)}>
                      {panel === "Today Only" ? "Keep for Today" : panel === "Save for Me" ? "Save Preference" : "Send Now"}
                    </AppButton>
                  </>
                )}
                <AppButton variant="tertiary" disabled={saving} onPress={closePanel}>
                  {panel === help || panel === "Sent for Review" ? "Done" : "Cancel"}
                </AppButton>
              </AppCard>
            </ScrollView>
          ) : null}
          <KeyboardAvoidingView style={{ flex: 1, display: panel ? "none" : "flex" }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
            <View style={styles.header}>
              <DestinationBackButton label={picker ? "Back to Review" : "Back to Sequence"} onPress={backToSequence} />
              <Text accessibilityRole="header" style={{ ...Typography.screenTitle, color: colors.textPrimary }}>
                Order Changes
              </Text>
              {copyTargets || (!selected && hasPendingStops) ? (
                <Text style={{ ...Typography.body, color: colors.textSecondary }}>
                  {copyTargets ? "Choose which sections get these reasons." : "Tap a section to review the change."}
                </Text>
              ) : null}
            </View>
            <ScrollView ref={scrollRef} style={{ flex: 1 }} keyboardShouldPersistTaps="handled"
              onLayout={revealDraftInput}
              onScroll={event => { scrollOffset.current = event.nativeEvent.contentOffset.y; }}
              scrollEventThrottle={16}
              keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
              contentContainerStyle={{ paddingHorizontal: Spacing.md, paddingBottom: Spacing.md, gap: Spacing.sm }}>
              {reviews.map(([key, change]) => {
                const omitted = excluded[key] ?? [];
                const orderText = (ids: string[]) => ids.filter(id => !omitted.includes(id)).map(name).join(" → ") || "None";
                const reasons = reasonsByMove[key] ?? [];
                const status = statusByMove[key];
                const canReopen = status?.startsWith("Sent for Review") || status === "Routing rule saved"
                  || status === "Routing rule already saved";
                const savedRuleText = savedRuleTextByMove[key];
                const expanded = !copyTargets && (!status || canReopen) && selected === key;
                const canReceiveCopy = Boolean(copyTargets && !status && selected !== key);
                const rowDetail = status ?? (expanded ? undefined : copyTargets && selected === key
                  ? "Copying from this section" : reasons.length ? `${reasons.length} selected` : undefined);
                const range = `Stops ${change.start + 1}–${change.start + change.after.length}`;
                const editStops = allowStopEditing && expanded && change.after.length > 2 ? (
                  <AppButton size="compact" variant="secondary" disabled={saving}
                    style={[styles.pill, { borderColor: colors.accentStrong }]}
                    onPress={() => {
                      Keyboard.dismiss();
                      setEditingDraft(false);
                      setMessage("");
                      setPicker(omitted);
                    }}>Edit Stops</AppButton>
                ) : null;
                return (
                  <AppCard key={key} clipContent>
                    <SequenceChoiceRow large label={range}
                      detail={rowDetail ?? (expanded ? undefined : orderText(change.after))}
                      expanded={(status && !canReopen) || copyTargets ? undefined : expanded}
                      checked={canReceiveCopy ? copyTargets?.includes(key) : undefined}
                      disabled={saving || Boolean(picker)}
                      onPress={canReceiveCopy ? () => setCopyTargets(current => current?.includes(key)
                        ? current.filter(id => id !== key) : [...(current ?? []), key])
                        : (status && !canReopen) || copyTargets ? undefined : () => {
                          setSelected(expanded ? undefined : key);
                          setPicker(undefined);
                          setDraft(undefined);
                          setReviewReasonsOnly(false);
                          setMessage("");
                        }} />
                    {expanded && !picker ? (
                      <View style={styles.comparison}>
                        {!status ? (
                          <AppButton size="compact" variant="tertiary" onPress={() => { Keyboard.dismiss(); setPanel(help); }}
                            disabled={saving}>{help}</AppButton>
                        ) : null}
                        <Text style={{ ...Typography.operationalLabel, color: colors.textSecondary }}>SUGGESTED ORDER</Text>
                        <Text style={{ ...text, color: colors.textSecondary }}>{orderText(change.before)}</Text>
                        <Text style={{ ...Typography.operationalLabel, color: colors.accentStrong, marginTop: Spacing.xxs }}>YOUR ORDER</Text>
                        <Text style={{ ...text, fontWeight: "600" }}>{orderText(change.after)}</Text>
                        {omitted.length ? <Text style={{ ...text, color: colors.textSecondary }}>
                          Today only · {omitted.map(name).join(", ")}
                        </Text> : null}
                      </View>
                    ) : null}
                    {expanded && canReopen ? (
                      <View style={{ padding: Spacing.md, gap: Spacing.xs }}>
                        {savedRuleText ? <Text style={text}>{savedRuleText}</Text> : null}
                        {reasons.map(reason => <Text key={reason} style={text}>{routeCorrectionReasons[reason]}</Text>)}
                      </View>
                    ) : expanded ? (
                      <>
                        {picker ? (
                          <View style={{ paddingVertical: Spacing.sm }}>
                            <Text style={{ ...text, paddingHorizontal: Spacing.md, color: colors.textSecondary }}>
                              Check the stops to include in this rule. Today’s route stays the same.
                            </Text>
                            {change.after.map(id => (
                              <SequenceChoiceRow key={id} label={name(id)} checked={!picker.includes(id)}
                                disabled={saving} onPress={() => {
                                  setPicker(picker.includes(id) ? picker.filter(item => item !== id) : [...picker, id]);
                                  setMessage("");
                                }} />
                            ))}
                            {!move ? <Text style={{ ...text, padding: Spacing.md }}>
                              Include at least two stops whose order changed.
                            </Text> : null}
                          </View>
                        ) : !draft && !reviewReasonsOnly ? (
                          <>
                            <SequenceRowDivider />
                            <ReasonGrid reasons={reasons} disabled={saving} onToggle={item => {
                              setMessage("");
                              setReasonsByMove(current => {
                                const choices = current[key] ?? [];
                                return { ...current, [key]: choices.includes(item)
                                  ? choices.filter(choice => choice !== item)
                                  : [...choices, item] };
                              });
                            }} />
                          </>
                        ) : null}
                        {reasons.length > 0 && !picker && (draft || reviewReasonsOnly || canCopy) ? (
                          <>
                            <SequenceRowDivider />
                            {draft ? (
                              <View ref={draftPreviewRef} collapsable={false}
                                onLayout={() => requestAnimationFrame(revealDraftPreview)}
                                style={{ padding: Spacing.md, gap: Spacing.sm }}>
                                <View style={styles.reasonHeading}>
                                  <Text style={text}>Review your rule</Text>
                                  {editStops}
                                </View>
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
                                    disabled={saving || !draft.text.trim()} onPress={() => choose("Save for Me")}>
                                    Save for Me
                                  </AppButton>
                                  {shareable ? (
                                    <AppButton size="compact" variant="secondary"
                                      style={{ borderColor: saving || !draft.text.trim() ? colors.border : colors.accentStrong }}
                                      disabled={saving || !draft.text.trim()} onPress={() => choose("Send for Review")}>Send for Review</AppButton>
                                  ) : null}
                                  <AppButton size="compact" variant="secondary" disabled={saving}
                                    onPress={() => { setDraft(undefined); setMessage(""); }}>Edit Reasons</AppButton>
                                  <AppButton size="compact" variant="secondary"
                                    style={{ borderColor: saving ? colors.border : colors.accentStrong }}
                                    disabled={saving} onPress={() => choose("Today Only")}>
                                    Today Only
                                  </AppButton>
                                </View>
                              </View>
                            ) : reviewReasonsOnly ? (
                              <View ref={draftPreviewRef} collapsable={false}
                                onLayout={() => requestAnimationFrame(revealDraftPreview)}
                                style={{ padding: Spacing.md, gap: Spacing.sm }}>
                                <View style={styles.reasonHeading}>
                                  <Text style={text}>{sequenceAIEnabled ? "Review this section" : "Review your reasons"}</Text>
                                  {editStops}
                                </View>
                                <Text style={text}>{correctionExplanation(reasons)}</Text>
                                <Text style={{ ...text, color: colors.textSecondary }}>
                                  This change applies to today’s route. It won’t repeat automatically.
                                </Text>
                                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm }}>
                                  {sequenceAIEnabled ? (
                                    <AppButton size="compact" variant="secondary" disabled={saving}
                                      onPress={() => void draftRule()}>Try Again</AppButton>
                                  ) : null}
                                  {shareable ? (
                                    <AppButton size="compact" variant="secondary" disabled={saving}
                                      onPress={() => choose("Send Reasons for Review")}>Send Reasons for Review</AppButton>
                                  ) : null}
                                  <AppButton size="compact" variant="secondary" disabled={saving}
                                    onPress={() => choose("Today Only")}>Today Only</AppButton>
                                  <AppButton size="compact" variant="secondary" disabled={saving}
                                    onPress={() => { setReviewReasonsOnly(false); setMessage(""); }}>Edit Reasons</AppButton>
                                </View>
                              </View>
                            ) : canCopy ? (
                              <View style={{ padding: Spacing.md }}>
                                <AppButton size="compact" variant="secondary"
                                  style={{ alignSelf: "flex-start", borderColor: saving ? colors.border : colors.accentStrong }}
                                  disabled={saving} onPress={() => { setCopyTargets([]); setMessage(""); }}>
                                  Copy Reasons to Other Sections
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
              paddingHorizontal: Spacing.md, paddingTop: showEditingBar ? 0 : Spacing.xs,
              gap: Spacing.xxs, alignItems: "center",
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
                  ) : selected && picker ? (
                    <AppButton size="compact" style={styles.pill} disabled={!move} onPress={() => {
                      const previous = excluded[selected] ?? [];
                      if (previous.length === picker.length && previous.every(id => picker.includes(id))) {
                        cancelStopEdit();
                      } else if (sequenceAIEnabled) {
                        void draftRule();
                      } else {
                        setExcluded(current => ({ ...current, [selected]: picker }));
                        cancelStopEdit();
                      }
                    }}>Update Review</AppButton>
                  ) : showReasonActions && selected ? (
                    <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: Spacing.sm }}>
                      {shareable || sequenceAIEnabled ? (
                        <AppButton size="compact" style={styles.pill}
                          disabled={reasonActionsDisabled} onPress={() => {
                            if (sequenceAIEnabled) void draftRule();
                            else setReviewReasonsOnly(true);
                          }}>
                          {sequenceAIEnabled ? "Draft a Rule" : "Review Reasons"}
                        </AppButton>
                      ) : null}
                      <AppButton size="compact" variant="secondary" disabled={saving}
                        style={[styles.pill, { borderColor: saving ? colors.border : colors.accentStrong }]}
                        onPress={() => choose("Today Only")}>Today Only</AppButton>
                    </View>
                  ) : null}
                  <AppButton size="compact" variant="tertiary"
                    disabled={saving} onPress={picker ? cancelStopEdit : onClose}>
                    {picker ? "Cancel" : hasPendingStops ? Object.keys(statusByMove).length ? "Skip Remaining" : "Skip" : "Done"}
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

const styles = StyleSheet.create({
  header: { paddingHorizontal: Spacing.md, paddingBottom: Spacing.xs, gap: Spacing.xxs },
  comparison: { paddingHorizontal: Spacing.md, paddingBottom: Spacing.xs, gap: 2 },
  reasons: { paddingHorizontal: Spacing.sm, paddingVertical: Spacing.xs, gap: 6 },
  reasonHeading: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", paddingHorizontal: Spacing.xxs },
  reasonRow: { gap: Spacing.xs },
  columns: { flexDirection: "row" },
  column: { flex: 1 },
  choice: { paddingHorizontal: Spacing.xs, paddingVertical: 2, gap: Spacing.xxs },
  choiceLabel: { ...Typography.supporting, lineHeight: 17, fontWeight: "600", textAlign: "center", flexShrink: 1 },
  pill: { borderRadius: 999, maxWidth: "100%" },
});
