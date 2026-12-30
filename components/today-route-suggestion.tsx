import AsyncStorage from "@react-native-async-storage/async-storage";
import { ManifestProgress } from "@/components/manifest-progress";
import { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, ScrollView, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import { useDisclosureScroll } from "@/hooks/use-disclosure-scroll";
import { HomeBaseForm } from "@/components/home-base-form";
import { AppCard } from "@/components/ui/app-card";
import { AppIcon } from "@/components/ui/app-icon";
import { SequenceChoiceRow, SequenceRowDivider } from "@/components/sequence-choice-row";
import { supabase } from "@/utils/supabase";
import { readCorrectionReviews } from "@/utils/route-correction-review";
import { MonthlyUsage } from "@/components/monthly-usage";
import { allowance, allowanceKey, AllowanceError } from "@/utils/mobile-allowance";
import { recordFeatureUsage } from "@/utils/mobile-feature-usage";
import { readPilotPreferences } from "@/utils/route-learning-pilot";
import { readHomeBaseYard } from "@/utils/home-base-yard";
import { DestinationBackButton } from "@/components/ui/destination-back-button";
import { AppButton } from "@/components/ui/app-button";
import { Spacing, Typography } from "@/constants/theme";
import { useAppTheme } from "@/context/theme-context";
import { displayRouteEndpointAddress, displayStopName } from "@/utils/address-display";
import { MAX_SUGGESTION_STOPS, suggestTodayRoute, type RouteSuggestionFinish } from "@/utils/today-route-suggestion";
import { RoutingRulesDisclosure } from "@/components/routing-rules-disclosure";
import { readConfirmedSequenceRules } from "@/utils/confirmed-sequence-rule-storage";
import { requestSequenceReview, sequenceAIEnabled } from "@/utils/sequence-ai-client";
import { refreshSequenceStopPins } from "@/utils/sequence-stop-pins";
import { drivingDistance, drivingTime } from "@/utils/route-plan";
import type { TodayRouteStop } from "@/utils/todays-route";

type PreviewSection = "diagnostics" | "setup" | "compare" | "legs";

function RouteOrderCard({ label, stops, seconds, meters, note, featured = false, expanded, onToggle }: {
  expanded: boolean;
  onToggle: () => void;
  label: string;
  stops: TodayRouteStop[];
  seconds: number;
  meters?: number;
  note?: string;
  featured?: boolean;
}) {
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
        onPress={onToggle} />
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

export function TodayRouteSuggestion({ stops, activeStopId, userId, routeCreatedAt, onApply, importSummary, onDismissImport }: {
  importSummary?: string;
  onDismissImport?: () => void;
  routeCreatedAt: string;
  stops: TodayRouteStop[];
  activeStopId: string | null;
  userId: string | null;
  onApply: (stops: TodayRouteStop[]) => Promise<boolean>;
}) {
  const { colors } = useAppTheme();
  const request = useRef<AbortController | null>(null);
  const [open, setOpen] = useState(Boolean(importSummary));
  const [readingStart, setReadingStart] = useState(true);
  const startPreference = userId ? `freightiq:sequence-start:v1:${userId}` : null;
  const [homeBaseSetup, setHomeBaseSetup] = useState(false);
  const [firstStopId, setFirstStopId] = useState("");
  const [expanded, setExpanded] = useState<"start" | "first" | "finish" | null>(null);
  const [lastStopId, setLastStopId] = useState("");
  const [homeBase, setHomeBase] = useState("");
  const [startAtHomeBase, setStartAtHomeBase] = useState(true);
  const [preview, setPreview] = useState<{ choicesKey: string; diagnostics?: string[]; result: Awaited<ReturnType<typeof suggestTodayRoute>> }>();
  const scroll = useRef<ScrollView>(null);
  const reveal = useDisclosureScroll((y, animated) => scroll.current?.scrollTo({ y, animated }));
  const [orderOpen, setOrderOpen] = useState(false);
  const [currentOrderOpen, setCurrentOrderOpen] = useState(false);
  const [section, setSection] = useState<PreviewSection | null>(null);
  const [expandedLeg, setExpandedLeg] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [message, setMessage] = useState("");
  const startAddress = !activeStopId && startAtHomeBase ? homeBase || undefined : undefined;
  const startingStopId = activeStopId ?? (firstStopId || (startAddress ? undefined : stops[0]?.id));
  const routePointCount = stops.length + Number(Boolean(startAddress));
  const lastDelivery = stops.find(stop => stop.id === lastStopId && stop.id !== startingStopId);
  const finish: RouteSuggestionFinish = lastDelivery ? { kind: "stop", stopId: lastDelivery.id } : { kind: "open" };
  const choicesKey = JSON.stringify([startAddress, firstStopId, finish, activeStopId]);
  const suggestion = preview?.choicesKey === choicesKey ? preview.result : undefined;
  useEffect(() => {
    if (open && suggestion && userId) void recordFeatureUsage(userId, "sequence", routeCreatedAt);
  }, [open, suggestion, userId, routeCreatedAt]);

  const unchanged = suggestion?.order.every((stop, index) => stop.id === stops[index]?.id);
  const invalidChoices = readingStart || routePointCount > MAX_SUGGESTION_STOPS;
  const choicesDisabled = readingStart || loading || applying;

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
    setReadingStart(true);
    void Promise.all([
      readHomeBaseYard(userId).catch(() => null),
      startPreference ? AsyncStorage.getItem(startPreference).catch(() => null) : null,
    ]).then(([address, preference]) => {
      if (!active) return;
      setHomeBase(address ?? "");
      setStartAtHomeBase(preference !== "first");
      setReadingStart(false);
    });
    return () => { active = false; };
  }, [open, userId, startPreference]);

  function resetSections(next: PreviewSection | null = null) {
    setSection(next);
    setCurrentOrderOpen(false);
    setExpandedLeg(null);
    setExpanded(null);
  }
  function toggleSection(next: PreviewSection) {
    reveal.toggle(next, section === next);
    resetSections(section === next ? null : next);
  }

  function close() {
    if (applying) return;
    reveal.cancel();
    const controller = request.current;
    request.current = null;
    controller?.abort();
    setLoading(false);
    setMessage("");
    setPreview(undefined);
    resetSections();
    setOpen(false);
    onDismissImport?.();
  }

  function closeHomeBaseSetup() {
    setHomeBaseSetup(false);
  }

  function updateHomeBase(address: string) {
    setHomeBase(address);
    if (!address) return;
    setStartAtHomeBase(true);
    setExpanded(null);
  }

  async function loadSuggestion(startedAt: number) {
    if (request.current || invalidChoices) return;
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setMessage("");
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      if (!userId) throw new AllowanceError("Sign in to use Smart Sequence.");
      const key = await allowanceKey(userId, "sequence", routeCreatedAt);
      const access = await allowance(userId, "sequence", key, "check", controller.signal);
      if (controller.signal.aborted) return;
      const diagnostics: string[] | undefined = __DEV__ ? [] : undefined;
      if (!sequenceAIEnabled || !userId) diagnostics?.push("Personal rules unavailable for this session");
      const [preferences, accessToken, personal, verifiedStops, confirmedRules] = await Promise.all([
        readPilotPreferences(controller.signal).catch(() => []),
        process.env.EXPO_PUBLIC_ROUTE_SOLVER_URL?.startsWith("https://")
          ? supabase.auth.getSession().then(({ data }) => data.session?.access_token).catch(() => undefined)
          : undefined,
        userId ? readCorrectionReviews(userId).catch(() => []) : [],
        refreshSequenceStopPins(stops, controller.signal),
        sequenceAIEnabled && userId ? readConfirmedSequenceRules(userId).catch(() => {
          diagnostics?.push("Couldn’t read saved rules on this phone");
          return [];
        }) : [],
      ]);
      if (controller.signal.aborted) return;
      const result = await suggestTodayRoute(
        verifiedStops, activeStopId, controller.signal, finish, startAddress, firstStopId || undefined,
        preferences, accessToken, personal.filter(record => record.scope === "personal"),
        sequenceAIEnabled && userId ? (input, signal) => Date.now() - startedAt < 10000
          ? requestSequenceReview(input, signal, key) : Promise.resolve(undefined) : undefined,
        confirmedRules, diagnostics, key,
      );
      if (request.current === controller && !controller.signal.aborted) {
        if (access === "available") await allowance(userId, "sequence", key, "claim", controller.signal);
        if (request.current !== controller || controller.signal.aborted) return;
        setPreview({ choicesKey, result, diagnostics });
        resetSections();
      }
    } catch (error) {
      if (request.current === controller) {
        setMessage(controller.signal.aborted ? "The lookup timed out. Try again."
          : error instanceof AllowanceError || (error instanceof Error && /address|support up to/i.test(error.message)) ? error.message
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
  const toggle = (choice: NonNullable<typeof expanded>) => {
    setMessage("");
    setExpanded(current => current === choice ? null : choice);
  };
  return (
    <>
      {!importSummary && <AppButton size="compact" variant="secondary" style={{ borderColor: colors.accentStrong, borderRadius: 22 }}
        onPress={() => {
          reveal.cancel();
          reveal.onOffset(0);
          setOrderOpen(false);
          setExpanded(null);
          setReadingStart(true);
          setOpen(true);
        }}>
        <AppIcon name="route" size={17} color={colors.accentStrong} />
        <Text style={{ ...text, color: colors.accentStrong, fontWeight: "700" }}>Smart Sequence</Text>
      </AppButton>}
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
              <ScrollView ref={scroll} keyboardShouldPersistTaps="handled"
                onLayout={reveal.onLayout} onScroll={reveal.onScroll}
                onScrollBeginDrag={reveal.cancel} scrollEventThrottle={16}
                contentContainerStyle={{ padding: Spacing.md, gap: Spacing.sm }}>
                <Text accessibilityRole="header" style={{ ...Typography.screenTitle, color: colors.textPrimary }}>
                  {preview ? "Suggested Order" : "Smart Sequence"}
                </Text>
                {importSummary && <ManifestProgress step="Sequence" />}
                {!preview && importSummary && <Text style={text}>{importSummary}</Text>}
                {!preview && <Text style={{ ...text, color: colors.textSecondary }}>
                  Check your starting point and any required first or last delivery. Tap Optimize My Route to preview the order.
                </Text>}
                {open && userId ? (
                  <MonthlyUsage userId={userId} feature="sequence" identity={routeCreatedAt}
                    refreshKey={preview ? "preview" : message} />
                ) : null}
                {!preview ? (
                  <Text accessibilityRole="header" style={{ ...Typography.supporting, color: colors.textSecondary, fontWeight: "600" }}>
                    Route Setup
                  </Text>
                ) : null}
                {suggestion ? (
                  <RouteOrderCard featured expanded={orderOpen} onToggle={() => setOrderOpen(value => !value)}
                    label="View Stop Order" stops={suggestion.order}
                    seconds={suggestion.estimatedSeconds} meters={suggestion.estimatedMeters}
                    note={suggestion.confirmedRuleNote ? `Used your saved routing rule. ${suggestion.confirmedRuleNote}`
                      : suggestion.usedPersonalPreference ? "Uses a preference you saved on this phone."
                      : suggestion.preferredCurbside ? "Favors easier curbside approaches."
                      : [...suggestion.appliedPreferences.map(rule => rule.explanation), suggestion.reviewNote]
                        .filter(Boolean).join("\n")} />
                ) : null}
                {__DEV__ && suggestion && preview?.diagnostics?.length ? (
                  <AppCard clipContent onLayout={event => reveal.layout("diagnostics", event)}>
                    <SequenceChoiceRow label="Dev · Personal rule checks" expanded={section === "diagnostics"}
                      disabled={applying} onPress={() => toggleSection("diagnostics")} />
                    {section === "diagnostics" ? (
                      <>
                        <SequenceRowDivider />
                        <View style={{ padding: Spacing.sm, gap: Spacing.xs }}>
                          <Text style={{ ...Typography.supporting, color: colors.textSecondary }}>
                            Numbered as listed in My Routing Rules, newest first.
                          </Text>
                          <Text selectable style={text}>{preview.diagnostics.join("\n\n")}</Text>
                        </View>
                      </>
                    ) : null}
                  </AppCard>
                ) : null}
                <AppCard clipContent onLayout={event => reveal.layout("setup", event)}>
                  {preview ? (
                    <SequenceChoiceRow label="Route Setup" expanded={section === "setup"} disabled={choicesDisabled}
                      onPress={() => toggleSection("setup")} />
                  ) : null}
                  {!preview || section === "setup" ? (
                    <>
                      {preview ? <SequenceRowDivider /> : null}
                      <SequenceChoiceRow large={!preview} roomy={!preview} label="Starting point"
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
                            <SequenceChoiceRow label="Set Up Home Base" disabled={choicesDisabled} onPress={() => setHomeBaseSetup(true)} />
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
                      <SequenceChoiceRow large={!preview} roomy={!preview} label="Last delivery"
                        detail={lastDelivery ? displayStopName(lastDelivery.name) : "Let FreightIQ choose"}
                        expanded={expanded === "finish"} disabled={choicesDisabled} onPress={() => toggle("finish")} />
                      {expanded === "finish" ? (
                        <>
                          <SequenceRowDivider />
                          <SequenceChoiceRow label="Let FreightIQ choose" selected={!lastDelivery} disabled={choicesDisabled}
                            onPress={() => { setLastStopId(""); setExpanded(null); }} />
                          {stops.filter(stop => stop.id !== startingStopId).map(stop => (
                            <View key={stop.id}>
                              <SequenceRowDivider />
                              <SequenceChoiceRow label={displayStopName(stop.name)} selected={lastDelivery?.id === stop.id}
                                disabled={choicesDisabled} onPress={() => { setLastStopId(stop.id); setExpanded(null); }} />
                            </View>
                          ))}
                        </>
                      ) : null}
                    </>
                  ) : null}
                </AppCard>
                {suggestion ? (
                  <>
                    {unchanged ? <Text style={text}>This matches your current stop order.</Text> : null}
                    <AppCard clipContent>
                      <View onLayout={event => reveal.layout("compare", event)}>
                        <SequenceChoiceRow label="Compare with Current Order" expanded={section === "compare"}
                          disabled={applying} onPress={() => toggleSection("compare")} />
                        {section === "compare" ? (
                          <>
                            <SequenceRowDivider />
                            <RouteOrderCard label="Current Order" stops={suggestion.originalOrder}
                              expanded={currentOrderOpen} onToggle={() => {
                                reveal.toggle("compare", currentOrderOpen);
                                setCurrentOrderOpen(value => !value);
                              }}
                              seconds={suggestion.originalSeconds} meters={suggestion.originalMeters}
                              note="Both estimates use the same route choices." />
                          </>
                        ) : null}
                      </View>
                      <SequenceRowDivider />
                      <View onLayout={event => reveal.layout("legs", event)}>
                        <SequenceChoiceRow label="Drive Segments" expanded={section === "legs"} disabled={applying}
                          onPress={() => toggleSection("legs")} />
                        {section === "legs" ? (
                          <>
                            <SequenceRowDivider />
                            {suggestion.legs.map((leg, index) => {
                              const stopNumber = index + (suggestion.startsAtDelivery ? 2 : 1);
                              const destination = `${stopNumber} · ${displayStopName(leg.to ?? "")}`;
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
                      </View>
                    </AppCard>
                  </>
                ) : (
                  <>
                    {routePointCount > MAX_SUGGESTION_STOPS
                      ? <Text style={text}>{`This starting point supports up to ${MAX_SUGGESTION_STOPS - (routePointCount - stops.length)} deliveries.`}</Text> : null}
                    {preview ? <Text style={{ ...text, color: colors.textSecondary }}>Route choices changed. Run Smart Sequence again to update the preview.</Text> : null}
                    {!preview && sequenceAIEnabled && userId ? (
                      <RoutingRulesDisclosure reveal={reveal} key={userId} userId={userId} loading={loading} />
                    ) : null}
                  </>
                )}
              </ScrollView>
              <View style={{
                flexDirection: "row", flexWrap: "wrap", justifyContent: "center",
                gap: Spacing.sm, padding: Spacing.md, borderTopWidth: 1, borderTopColor: colors.border,
              }}>
                {message ? (
                  <Text style={[text, { width: "100%" }]} accessibilityLiveRegion="polite">{message}</Text>
                ) : null}
                {suggestion ? (
                  <AppButton size="compact" disabled={applying} onPress={async () => {
                    if (applying) return;
                    setApplying(true);
                    try {
                      if (await onApply(suggestion.order)) {
                        // Remember only the starting mode. Delivery selections belong to this route.
                        if (startPreference && !activeStopId && homeBase) {
                          void AsyncStorage.setItem(startPreference, startAtHomeBase ? "home" : "first").catch(() => {});
                        }
                        onDismissImport?.();
                        setOpen(false);
                        setPreview(undefined);
                        resetSections();
                      }
                    } finally {
                      setApplying(false);
                    }
                  }}>{unchanged ? "Use This Order" : "Apply Order"}</AppButton>
                ) : (
                  <AppButton size="compact" loading={loading} disabled={invalidChoices} onPress={() => void loadSuggestion(Date.now())}>
                    {preview ? "Rerun Smart Sequence" : "Optimize My Route"}
                  </AppButton>
                )}
                <AppButton size="compact" variant="tertiary" disabled={applying} onPress={close}>Cancel</AppButton>
              </View>
            </KeyboardAvoidingView>
            )}
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
    </>
  );
}
