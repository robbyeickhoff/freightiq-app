import { useEffect, useRef, useState } from "react";
import { Alert, KeyboardAvoidingView, Modal, Platform, ScrollView, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import { HomeBaseForm } from "@/components/home-base-form";
import { AppCard } from "@/components/ui/app-card";
import { AppIcon } from "@/components/ui/app-icon";
import { SequenceChoiceRow, SequenceRowDivider } from "@/components/sequence-choice-row";
import { YardAddressSearch } from "@/components/yard-address-search";
import { supabase } from "@/utils/supabase";
import { readCorrectionReviews } from "@/utils/route-correction-review";
import { readPilotPreferences } from "@/utils/route-learning-pilot";
import { readHomeBaseYard, type YardLocation } from "@/utils/home-base-yard";
import { DestinationBackButton } from "@/components/ui/destination-back-button";
import { AppButton } from "@/components/ui/app-button";
import { Spacing, Typography } from "@/constants/theme";
import { useAppTheme } from "@/context/theme-context";
import { displayRouteEndpointAddress, displayStopName } from "@/utils/address-display";
import { MAX_SUGGESTION_STOPS, suggestTodayRoute, type RouteSuggestionFinish } from "@/utils/today-route-suggestion";
import type { ConfirmedSequenceRule } from "@/utils/confirmed-sequence-rules";
import { deleteConfirmedSequenceRule, readConfirmedSequenceRules, setConfirmedSequenceRuleEnabled } from "@/utils/confirmed-sequence-rule-storage";
import { requestSequenceReview, sequenceAIEnabled } from "@/utils/sequence-ai-client";
import { refreshSequenceStopPins } from "@/utils/sequence-stop-pins";
import { drivingDistance, drivingTime } from "@/utils/route-plan";
import type { TodayRouteStop } from "@/utils/todays-route";

function RouteOrderCard({ label, stops, seconds, meters, note, featured = false }: {
  label: string;
  stops: TodayRouteStop[];
  seconds: number;
  meters?: number;
  note?: string;
  featured?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const { colors } = useAppTheme();
  const detail = meters === undefined
    ? drivingTime(seconds)
    : `${drivingTime(seconds)} · ${Math.round(meters / 1609.344)} mi`;

  const content = (
    <>
      {featured ? (
        <View style={{ padding: Spacing.md, gap: Spacing.xs }}>
          <Text style={{ ...Typography.screenTitle, color: colors.textPrimary }}>{detail}</Text>
          {stops[0] ? (
            <Text style={{ ...Typography.supporting, color: colors.textSecondary }}>
              First delivery · {displayStopName(stops[0].name)}
            </Text>
          ) : null}
        </View>
      ) : null}
      {featured ? <SequenceRowDivider /> : null}
      <SequenceChoiceRow large={!featured} label={label} detail={featured ? undefined : detail} expanded={expanded}
        onPress={() => setExpanded(value => !value)} />
      {expanded ? (
        <>
          {note ? (
            <Text style={{ ...Typography.supporting, color: colors.textSecondary, paddingHorizontal: Spacing.md, paddingBottom: Spacing.sm }}>
              {note}
            </Text>
          ) : null}
          {stops.map((stop, index) => (
            <View key={stop.id}>
              <SequenceRowDivider />
              <SequenceChoiceRow large label={`${index + 1} · ${displayStopName(stop.name)}`} />
            </View>
          ))}
        </>
      ) : null}
    </>
  );
  return featured ? <AppCard clipContent>{content}</AppCard> : content;
}

export function TodayRouteSuggestion({ stops, activeStopId, userId, onApply }: {
  stops: TodayRouteStop[];
  activeStopId: string | null;
  userId: string | null;
  onApply: (stops: TodayRouteStop[]) => Promise<boolean>;
}) {
  const { colors } = useAppTheme();
  const request = useRef<AbortController | null>(null);
  const [open, setOpen] = useState(false);
  const [homeBaseSetup, setHomeBaseSetup] = useState<"start" | "finish" | null>(null);
  const [finishKind, setFinishKind] = useState<RouteSuggestionFinish["kind"]>("open");
  const [firstStopId, setFirstStopId] = useState("");
  const [expanded, setExpanded] = useState<"start" | "first" | "finish" | null>(null);
  const [lastStopId, setLastStopId] = useState("");
  const [homeBase, setHomeBase] = useState("");
  const [yard, setYard] = useState<YardLocation | null>(null);
  const [startAtHomeBase, setStartAtHomeBase] = useState(true);
  const [useHomeBase, setUseHomeBase] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [rules, setRules] = useState<ConfirmedSequenceRule[]>([]);
  const [ruleBusy, setRuleBusy] = useState(false);
  const [ruleError, setRuleError] = useState("");
  const [preview, setPreview] = useState<{ choicesKey: string; result: Awaited<ReturnType<typeof suggestTodayRoute>> }>();
  const [setupOpen, setSetupOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [showLegs, setShowLegs] = useState(false);
  const [expandedLeg, setExpandedLeg] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [message, setMessage] = useState("");
  const yardAddress = useHomeBase ? homeBase : yard?.label;
  const startAddress = !activeStopId && startAtHomeBase ? homeBase || undefined : undefined;
  const startingStopId = activeStopId ?? (firstStopId || (startAddress ? undefined : stops[0]?.id));
  const usesSameYard = Boolean(startAddress && yardAddress === startAddress);
  const routePointCount = stops.length + Number(Boolean(startAddress))
    + Number(finishKind === "yard" && !usesSameYard);
  const finish: RouteSuggestionFinish = finishKind === "yard"
    ? { kind: "yard", address: yardAddress ?? "", location: useHomeBase ? undefined : yard ?? undefined }
    : finishKind === "stop" ? { kind: "stop", stopId: lastStopId } : { kind: "open" };
  const choicesKey = JSON.stringify([startAddress, firstStopId, finish, activeStopId]);
  const suggestion = preview?.choicesKey === choicesKey ? preview.result : undefined;
  const unchanged = suggestion?.order.every((stop, index) => stop.id === stops[index]?.id);
  const invalidChoices = (finishKind === "stop" && (!lastStopId || lastStopId === startingStopId))
    || (finishKind === "yard" && !yardAddress) || routePointCount > MAX_SUGGESTION_STOPS;
  const choicesDisabled = loading || applying;

  useEffect(() => {
    return () => {
      const controller = request.current;
      request.current = null;
      controller?.abort();
    };
  }, []);

  useEffect(() => {
    if (!open || !userId) return;
    let active = true;
    void readHomeBaseYard(userId).then(address => {
      if (active) {
        setHomeBase(address ?? "");
      }
    }).catch(() => {});
    return () => { active = false; };
  }, [open, userId]);

  function close() {
    setRulesOpen(false);
    if (applying) return;
    const controller = request.current;
    request.current = null;
    controller?.abort();
    setLoading(false);
    setMessage("");
    setPreview(undefined);
    setCompareOpen(false);
    setShowLegs(false);
    setExpandedLeg(null);
    setOpen(false);
  }

  function closeHomeBaseSetup() {
    setHomeBaseSetup(null);
  }

  function updateHomeBase(address: string) {
    setHomeBase(address);
    if (!address) return;
    if (homeBaseSetup === "start") {
      setStartAtHomeBase(true);
      setExpanded(null);
    } else if (homeBaseSetup === "finish") {
      setFinish("yard", true);
    }
  }

  async function editRules(change?: () => Promise<void>) {
    if (!userId || ruleBusy) return;
    setRulesOpen(true);
    setRuleBusy(true);
    setRuleError("");
    try {
      if (change) await change();
      setRules(await readConfirmedSequenceRules(userId));
    } catch {
      setRuleError(change ? "Couldn’t update your routing rules. Try again." : "Couldn’t load your routing rules.");
    } finally {
      setRuleBusy(false);
    }
  }

  async function loadSuggestion() {
    if (request.current || invalidChoices) return;
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setMessage("");
    const startedAt = Date.now();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const [preferences, accessToken, personal, verifiedStops, confirmedRules] = await Promise.all([
        readPilotPreferences(controller.signal).catch(() => []),
        process.env.EXPO_PUBLIC_ROUTE_SOLVER_URL?.startsWith("https://")
          ? supabase.auth.getSession().then(({ data }) => data.session?.access_token).catch(() => undefined)
          : undefined,
        userId ? readCorrectionReviews(userId).catch(() => []) : [],
        refreshSequenceStopPins(stops, controller.signal),
        sequenceAIEnabled && userId ? readConfirmedSequenceRules(userId).catch(() => []) : [],
      ]);
      if (controller.signal.aborted) return;
      const result = await suggestTodayRoute(
        verifiedStops, activeStopId, controller.signal, finish, startAddress, firstStopId || undefined,
        preferences, accessToken, personal.filter(record => record.scope === "personal"),
        sequenceAIEnabled && userId ? (input, signal) => Date.now() - startedAt < 10000
          ? requestSequenceReview(input, signal) : Promise.resolve(undefined) : undefined,
        confirmedRules,
      );
      if (request.current === controller && !controller.signal.aborted) {
        setPreview({ choicesKey, result });
        setSetupOpen(false);
        setExpanded(null);
        setCompareOpen(false);
        setShowLegs(false);
        setExpandedLeg(null);
      }
    } catch (error) {
      if (request.current === controller) {
        setMessage(controller.signal.aborted ? "The lookup timed out. Try again."
          : error instanceof Error && /address|support up to/i.test(error.message) ? error.message
            : "Couldn’t suggest an order. You can still sequence stops manually.");
      }
    } finally {
      clearTimeout(timeout);
      if (request.current === controller) {
        request.current = null;
        setLoading(false);
      }
    }
  }

  const text = { ...Typography.supporting, color: colors.textPrimary };
  const firstDelivery = stops.find(stop => stop.id === startingStopId);
  const lastDelivery = stops.find(stop => stop.id === lastStopId);
  const finishDetail = finishKind === "open" ? "No fixed finish" : finishKind === "stop"
    ? lastDelivery ? displayStopName(lastDelivery.name) : "Choose a delivery"
    : useHomeBase && homeBase ? "Home Base" : yard ? displayRouteEndpointAddress(yard.label) : "Search for an address";
  const toggle = (section: NonNullable<typeof expanded>) => {
    setShowLegs(false);
    setExpandedLeg(null);
    setCompareOpen(false);
    setMessage("");
    setExpanded(current => current === section ? null : section);
  };
  function setFinish(kind: RouteSuggestionFinish["kind"], useSavedBase = false) {
    setFinishKind(kind);
    setUseHomeBase(useSavedBase);
    setMessage("");
    if (kind === "open" || useSavedBase) setExpanded(null);
  }
  return (
    <>
      <AppButton size="compact" variant="secondary" style={{ borderColor: colors.accentStrong, borderRadius: 22 }}
        onPress={() => { setExpanded(null); setOpen(true); }}>
        <AppIcon name="route" size={17} color={colors.accentStrong} />
        <Text style={{ ...text, color: colors.accentStrong, fontWeight: "700" }}>Smart Sequence</Text>
      </AppButton>
      <Modal visible={open} animationType="slide" onRequestClose={homeBaseSetup ? closeHomeBaseSetup : close}>
        <SafeAreaProvider>
          <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
            {homeBaseSetup ? (
              <>
                <View style={{ paddingHorizontal: Spacing.md, gap: Spacing.xs }}>
                  <DestinationBackButton label="Back to Smart Sequence" onPress={closeHomeBaseSetup} />
                  <Text accessibilityRole="header" style={{ ...text, fontWeight: "700" }}>Home Base</Text>
                </View>
                <HomeBaseForm userId={userId} onChange={updateHomeBase} />
              </>
            ) : (
            <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
              <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: Spacing.md, gap: Spacing.sm }}>
                <Text accessibilityRole="header" style={{ ...Typography.screenTitle, color: colors.textPrimary }}>
                  {preview ? "Suggested Order" : "Smart Sequence"}
                </Text>
                {!preview ? (
                  <Text accessibilityRole="header" style={{ ...Typography.supporting, color: colors.textSecondary, fontWeight: "600" }}>
                    Route Setup
                  </Text>
                ) : null}
                {suggestion ? (
                  <RouteOrderCard featured label="View Stop Order" stops={suggestion.order}
                    seconds={suggestion.estimatedSeconds} meters={suggestion.estimatedMeters}
                    note={suggestion.confirmedRuleNote ?? suggestion.reviewNote ?? (suggestion.usedPersonalPreference ? "Uses a preference you saved on this phone." : suggestion.preferredCurbside ? "Favors easier curbside approaches." : suggestion.appliedPreferences.map(rule => rule.explanation).join(" "))} />
                ) : null}
                <AppCard clipContent>
                  {preview ? (
                    <SequenceChoiceRow label="Route Setup" expanded={setupOpen} disabled={choicesDisabled}
                      onPress={() => {
                        setSetupOpen(value => !value);
                        setExpanded(null);
                      }} />
                  ) : null}
                  {!preview || setupOpen ? (
                    <>
                      {preview ? <SequenceRowDivider /> : null}
                      <SequenceChoiceRow large={!preview} roomy={!preview} label="Start from"
                        detail={activeStopId ? "Active stop" : startAddress ? "Home Base" : "First delivery"}
                        expanded={activeStopId ? undefined : expanded === "start"}
                        disabled={choicesDisabled} onPress={activeStopId ? undefined : () => toggle("start")} />
                      {expanded === "start" && !activeStopId ? (
                        <>
                          <SequenceRowDivider />
                          {homeBase ? (
                            <SequenceChoiceRow label="Home Base" detail={displayRouteEndpointAddress(homeBase)} selected={Boolean(startAddress)} disabled={choicesDisabled}
                              onPress={() => { setStartAtHomeBase(true); setExpanded(null); }} />
                          ) : (
                            <SequenceChoiceRow label="Set Up Home Base" disabled={choicesDisabled} onPress={() => setHomeBaseSetup("start")} />
                          )}
                          <SequenceRowDivider />
                          <SequenceChoiceRow label="First delivery" selected={!startAddress} disabled={choicesDisabled}
                            onPress={() => {
                              setStartAtHomeBase(false);
                              if (lastStopId === (firstStopId || stops[0]?.id)) setLastStopId("");
                              setExpanded(null);
                            }} />
                        </>
                      ) : null}
                      <SequenceRowDivider />
                      <SequenceChoiceRow large={!preview} roomy={!preview} label="First delivery" detail={firstDelivery ? displayStopName(firstDelivery.name) : "Let FreightIQ choose"}
                        expanded={activeStopId ? undefined : expanded === "first"} disabled={choicesDisabled}
                        onPress={activeStopId ? undefined : () => toggle("first")} />
                      {expanded === "first" && !activeStopId ? (
                        <>
                          {startAddress ? (
                            <><SequenceRowDivider /><SequenceChoiceRow label="Let FreightIQ choose" selected={!firstStopId} disabled={choicesDisabled}
                              onPress={() => { setFirstStopId(""); setExpanded(null); }} /></>
                          ) : null}
                          {stops.map(stop => (
                            <View key={stop.id}>
                              <SequenceRowDivider />
                              <SequenceChoiceRow label={displayStopName(stop.name)} selected={startingStopId === stop.id} disabled={choicesDisabled}
                                onPress={() => {
                                  setFirstStopId(stop.id);
                                  if (lastStopId === stop.id) setLastStopId("");
                                  setExpanded(null);
                                }} />
                            </View>
                          ))}
                        </>
                      ) : null}
                      <SequenceRowDivider />
                      <SequenceChoiceRow large={!preview} roomy={!preview} label="Finish at" detail={finishDetail} expanded={expanded === "finish"}
                        disabled={choicesDisabled} onPress={() => toggle("finish")} />
                      {expanded === "finish" ? (
                        <>
                          <SequenceRowDivider />
                          <SequenceChoiceRow label="No fixed finish" selected={finishKind === "open"} disabled={choicesDisabled}
                            onPress={() => setFinish("open")} />
                          {homeBase ? (
                            <><SequenceRowDivider /><SequenceChoiceRow label="Home Base" detail={displayRouteEndpointAddress(homeBase)}
                              selected={finishKind === "yard" && useHomeBase} disabled={choicesDisabled} onPress={() => setFinish("yard", true)} /></>
                          ) : (
                            <><SequenceRowDivider /><SequenceChoiceRow label="Set Up Home Base" disabled={choicesDisabled} onPress={() => setHomeBaseSetup("finish")} /></>
                          )}
                          <SequenceRowDivider />
                          <SequenceChoiceRow label="Last delivery" selected={finishKind === "stop"} disabled={choicesDisabled}
                            onPress={() => setFinish("stop")} />
                          {finishKind === "stop" ? stops.filter(stop => stop.id !== startingStopId).map(stop => (
                            <View key={stop.id} style={{ paddingLeft: Spacing.sm }}>
                              <SequenceRowDivider />
                              <SequenceChoiceRow label={displayStopName(stop.name)} selected={lastStopId === stop.id}
                                disabled={choicesDisabled} onPress={() => { setLastStopId(stop.id); setExpanded(null); }} />
                            </View>
                          )) : null}
                          <SequenceRowDivider />
                          <SequenceChoiceRow label="Another address" selected={finishKind === "yard" && !useHomeBase}
                            disabled={choicesDisabled} onPress={() => setFinish("yard")} />
                          {finishKind === "yard" && !useHomeBase ? (
                            <View style={{ padding: Spacing.sm }}>
                              <YardAddressSearch label="Search finish address" initialSelection={yard} disabled={choicesDisabled} onSelect={location => {
                                setYard(location);
                                if (location) setExpanded(null);
                              }} />
                            </View>
                          ) : null}
                        </>
                      ) : null}
                    </>
                  ) : null}
                </AppCard>
                {suggestion ? (
                  <>
                    {unchanged ? <Text style={text}>This matches your current stop order.</Text> : null}
                    <AppCard clipContent>
                      <SequenceChoiceRow label="Compare with Current Order" expanded={compareOpen}
                        disabled={applying} onPress={() => setCompareOpen(value => !value)} />
                      {compareOpen ? (
                        <>
                          <SequenceRowDivider />
                          <RouteOrderCard label="Current Order" stops={suggestion.originalOrder}
                            seconds={suggestion.originalSeconds} meters={suggestion.originalMeters}
                            note="Both estimates use the same route choices." />
                        </>
                      ) : null}
                      <SequenceRowDivider />
                      <SequenceChoiceRow label="Drive Segments" expanded={showLegs} disabled={applying}
                        onPress={() => {
                          setExpandedLeg(null);
                          setShowLegs(value => !value);
                        }} />
                      {showLegs ? (
                        <>
                          <SequenceRowDivider />
                            {suggestion.legs.map((leg, index) => {
                              const stopNumber = index + (suggestion.startsAtDelivery ? 2 : 1);
                              const isFinish = stopNumber > suggestion.order.length;
                              const destination = isFinish ? "Finish address" : `${stopNumber} · ${displayStopName(leg.to ?? "")}`;
                              const distance = leg.meters === undefined ? "" : ` · ${drivingDistance(leg.meters)}`;
                              const expanded = expandedLeg === index;
                              const metrics = `${drivingTime(leg.seconds)}${distance}`;
                              return (
                                <View key={index}>
                                  {index > 0 ? <SequenceRowDivider /> : null}
                                  <SequenceChoiceRow label={destination} expanded={expanded}
                                    detail={expanded ? `${metrics}\nFrom ${displayStopName(leg.from ?? "")}` : metrics}
                                    onPress={() => setExpandedLeg(expanded ? null : index)} />
                                </View>
                              );
                            })}
                        </>
                      ) : null}
                    </AppCard>
                  </>
                ) : (
                  <>
                    {routePointCount > MAX_SUGGESTION_STOPS
                      ? <Text style={text}>{`This start and finish support up to ${MAX_SUGGESTION_STOPS - (routePointCount - stops.length)} deliveries.`}</Text> : null}
                    {preview ? <Text style={{ ...text, color: colors.textSecondary }}>Route choices changed. Run Smart Sequence again to update the preview.</Text> : null}
                    {!preview && sequenceAIEnabled && userId ? (
                      <>
                        <AppButton size="compact" variant="secondary" style={{ alignSelf: "center" }}
                          disabled={loading || ruleBusy}
                          accessibilityState={{ expanded: rulesOpen }}
                          onPress={() => rulesOpen ? setRulesOpen(false) : void editRules()}>
                          {rulesOpen ? "Hide My Routing Rules" : "My Routing Rules"}
                        </AppButton>
                        {rulesOpen && ruleError ? (
                          <View style={{ alignItems: "center", gap: Spacing.xs }}>
                            <Text style={text} accessibilityLiveRegion="polite">{ruleError}</Text>
                            <AppButton size="compact" variant="secondary" disabled={loading || ruleBusy}
                              onPress={() => void editRules()}>Try Again</AppButton>
                          </View>
                        ) : null}
                        {rulesOpen && !ruleError ? rules.length ? rules.map(rule => (
                          <AppCard key={rule.id}>
                            <View style={{ padding: Spacing.sm, gap: Spacing.sm }}>
                              <Text style={text}>{rule.text}</Text>
                              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm }}>
                                <AppButton size="compact" variant="secondary" disabled={ruleBusy || loading}
                                  onPress={() => void editRules(() => setConfirmedSequenceRuleEnabled(userId, rule.id, !rule.enabled))}>
                                  {rule.enabled ? "Disable" : "Enable"}
                                </AppButton>
                                <AppButton size="compact" variant="tertiary" disabled={ruleBusy || loading}
                                  onPress={() => Alert.alert("Delete this rule?", "It will no longer affect your routes.", [
                                    { text: "Cancel", style: "cancel" },
                                    { text: "Delete", style: "destructive",
                                      onPress: () => void editRules(() => deleteConfirmedSequenceRule(userId, rule.id)) },
                                  ])}>Delete</AppButton>
                              </View>
                            </View>
                          </AppCard>
                        )) : (
                          <View style={{ alignItems: "center", gap: Spacing.xs, paddingHorizontal: Spacing.sm }}>
                            <Text style={{ ...text, textAlign: "center" }} accessibilityLiveRegion="polite">
                              {ruleBusy ? "Loading your routing rules…" : "You haven’t saved any routing rules yet."}
                            </Text>
                            {!ruleBusy ? (
                              <Text style={{ ...text, color: colors.textSecondary, textAlign: "center" }}>
                                You can save a rule after editing the order suggested by Smart Sequence.
                              </Text>
                            ) : null}
                          </View>
                        ) : null}
                      </>
                    ) : null}
                  </>
                )}
                {message ? <Text style={text} accessibilityLiveRegion="polite">{message}</Text> : null}
              </ScrollView>
              <View style={{
                flexDirection: "row", flexWrap: "wrap", justifyContent: "center",
                gap: Spacing.sm, padding: Spacing.md, borderTopWidth: 1, borderTopColor: colors.border,
              }}>
                {suggestion ? (
                  <AppButton size="compact" disabled={applying} onPress={async () => {
                    if (applying) return;
                    setApplying(true);
                    try {
                      if (await onApply(suggestion.order)) {
                        setOpen(false);
                        setPreview(undefined);
                        setCompareOpen(false);
                        setShowLegs(false);
                        setExpandedLeg(null);
                      }
                    } finally {
                      setApplying(false);
                    }
                  }}>{unchanged ? "Use This Order" : "Apply Order"}</AppButton>
                ) : (
                  <AppButton size="compact" loading={loading} disabled={invalidChoices} onPress={() => void loadSuggestion()}>
                    {preview ? "Rerun Smart Sequence" : "Optimize My Route"}
                  </AppButton>
                )}
                <AppButton size="compact" variant="secondary" disabled={applying} onPress={close}>Cancel</AppButton>
              </View>
            </KeyboardAvoidingView>
            )}
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
    </>
  );
}
