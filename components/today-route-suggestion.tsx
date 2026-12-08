import { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, ScrollView, Text, View } from "react-native";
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
import { AppButton } from "@/components/ui/app-button";
import { Spacing, Typography } from "@/constants/theme";
import { useAppTheme } from "@/context/theme-context";
import { displayRouteEndpointAddress, displayStopName } from "@/utils/address-display";
import { MAX_SUGGESTION_STOPS, suggestTodayRoute, type RouteSuggestionFinish } from "@/utils/today-route-suggestion";
import { drivingDistance, drivingTime } from "@/utils/route-plan";
import type { TodayRouteStop } from "@/utils/todays-route";

function RouteOrderCard({ label, stops, seconds, meters, note }: {
  label: string;
  stops: TodayRouteStop[];
  seconds: number;
  meters?: number;
  note?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const { colors } = useAppTheme();
  const detail = meters === undefined
    ? drivingTime(seconds)
    : `${drivingTime(seconds)} · ${Math.round(meters / 1609.344)} mi`;

  return (
    <AppCard clipContent>
      <SequenceChoiceRow large label={label} detail={detail} expanded={expanded}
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
    </AppCard>
  );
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
  const [suggestion, setSuggestion] = useState<Awaited<ReturnType<typeof suggestTodayRoute>>>();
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
  const unchanged = suggestion?.order.every((stop, index) => stop.id === stops[index]?.id);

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
    if (applying) return;
    const controller = request.current;
    request.current = null;
    controller?.abort();
    setLoading(false);
    setMessage("");
    setSuggestion(undefined);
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

  async function loadSuggestion() {
    if (request.current || (finishKind === "yard" && !yardAddress)) return;
    const finish: RouteSuggestionFinish = finishKind === "yard"
      ? { kind: "yard", address: yardAddress ?? "", location: useHomeBase ? undefined : yard ?? undefined }
      : finishKind === "stop" ? { kind: "stop", stopId: lastStopId } : { kind: "open" };
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setMessage("");
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const [preferences, accessToken, personal] = await Promise.all([
        readPilotPreferences(controller.signal).catch(() => []),
        process.env.EXPO_PUBLIC_ROUTE_SOLVER_URL?.startsWith("https://")
          ? supabase.auth.getSession().then(({ data }) => data.session?.access_token).catch(() => undefined)
          : undefined,
        userId ? readCorrectionReviews(userId).catch(() => []) : [],
      ]);
      const result = await suggestTodayRoute(stops, activeStopId, controller.signal, finish, startAddress, firstStopId || undefined, preferences, accessToken, personal.filter(record => record.scope === "personal"));
      if (request.current === controller && !controller.signal.aborted) setSuggestion(result);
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

  function backToFinish() {
    setSuggestion(undefined);
    setShowLegs(false);
    setExpandedLeg(null);
    setMessage("");
  }

  const text = { ...Typography.supporting, color: colors.textPrimary };
  const firstDelivery = stops.find(stop => stop.id === startingStopId);
  const lastDelivery = stops.find(stop => stop.id === lastStopId);
  const finishDetail = finishKind === "open" ? "No fixed finish" : finishKind === "stop"
    ? lastDelivery ? displayStopName(lastDelivery.name) : "Choose a delivery"
    : useHomeBase && homeBase ? `Home Base\n${displayRouteEndpointAddress(homeBase)}` : yard ? displayRouteEndpointAddress(yard.label) : "Search for an address";
  const toggle = (section: NonNullable<typeof expanded>) => setExpanded(current => current === section ? null : section);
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
                <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: Spacing.md, gap: Spacing.sm }}>
                  <AppButton size="icon" variant="tertiary" accessibilityLabel="Back to Smart Sequence" onPress={closeHomeBaseSetup}>
                    <AppIcon name="backIn" size={24} color={colors.textPrimary} />
                  </AppButton>
                  <Text accessibilityRole="header" style={{ ...text, fontWeight: "700" }}>Home Base</Text>
                </View>
                <HomeBaseForm userId={userId} onChange={updateHomeBase} />
              </>
            ) : (
            <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
              <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: Spacing.md, gap: Spacing.sm }}>
                <Text accessibilityRole="header" style={{ ...Typography.screenTitle, color: colors.textPrimary }}>
                  {suggestion ? "Suggested Order" : "Smart Sequence"}
                </Text>
                {suggestion ? (
                  <>
                    <AppCard clipContent>
                      <SequenceChoiceRow large label="Start from" detail={startAddress ? "Home Base" : suggestion.startLabel && displayStopName(suggestion.startLabel)} />
                      {!suggestion.startsAtDelivery && suggestion.firstDeliveryLabel ? (
                        <><SequenceRowDivider /><SequenceChoiceRow large label="First delivery" detail={displayStopName(suggestion.firstDeliveryLabel)} /></>
                      ) : null}
                      <SequenceRowDivider />
                      <SequenceChoiceRow large label="Finish at" detail={
                        finishKind === "yard" && useHomeBase ? "Home Base" : suggestion.finishLabel
                          ? (finishKind === "yard" ? displayRouteEndpointAddress(suggestion.finishLabel) : displayStopName(suggestion.finishLabel))
                          : "No fixed finish"
                      } />
                    </AppCard>
                    <Text style={{ ...text, color: colors.textSecondary }}>
                      Estimated driving with the same start, finish, and any first or last delivery you chose.
                    </Text>
                    <RouteOrderCard label="Current Order" stops={suggestion.originalOrder}
                      seconds={suggestion.originalSeconds} meters={suggestion.originalMeters} />
                    <RouteOrderCard label="Suggested Order" stops={suggestion.order}
                      seconds={suggestion.estimatedSeconds} meters={suggestion.estimatedMeters}
                      note={suggestion.usedPersonalPreference ? "Uses a preference you saved on this phone." : suggestion.preferredCurbside ? "Favors easier curbside approaches." : suggestion.appliedPreferences.map(rule => rule.explanation).join(" ")} />
                    {unchanged ? <Text style={text}>This matches your current stop order.</Text> : null}
                    <AppButton size="compact" style={{ alignSelf: "center" }} disabled={applying} onPress={async () => {
                      if (applying) return;
                      setApplying(true);
                      try {
                        if (await onApply(suggestion.order)) {
                          setOpen(false);
                          backToFinish();
                        }
                      } finally {
                        setApplying(false);
                      }
                    }}>{unchanged ? "Use This Order" : "Apply Order"}</AppButton>
                    <AppButton size="compact" variant="secondary" style={{ alignSelf: "center" }}
                      accessibilityState={{ expanded: showLegs }} onPress={() => {
                        setExpandedLeg(null);
                        setShowLegs(value => !value);
                      }}>
                      {showLegs ? "Hide Drive Segments" : "Show Drive Segments"}
                    </AppButton>
                    {showLegs ? (
                      <AppCard clipContent>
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
                      </AppCard>
                    ) : null}
                    <AppButton size="compact" style={{ alignSelf: "center" }} disabled={applying} variant="secondary" onPress={backToFinish}>Edit Route Choices</AppButton>
                  </>
                ) : (
                  <>
                    <AppCard clipContent>
                      <SequenceChoiceRow label="Start from"
                        detail={activeStopId ? "Active stop" : startAddress ? `Home Base\n${displayRouteEndpointAddress(startAddress)}` : "First delivery"}
                        expanded={activeStopId ? undefined : expanded === "start"}
                        disabled={loading} onPress={activeStopId ? undefined : () => toggle("start")} />
                      {expanded === "start" && !activeStopId ? (
                        <>
                          <SequenceRowDivider />
                          {homeBase ? (
                            <SequenceChoiceRow label="Home Base" detail={displayRouteEndpointAddress(homeBase)} selected={Boolean(startAddress)} disabled={loading}
                              onPress={() => { setStartAtHomeBase(true); setExpanded(null); }} />
                          ) : (
                            <SequenceChoiceRow label="Set Up Home Base" disabled={loading} onPress={() => setHomeBaseSetup("start")} />
                          )}
                          <SequenceRowDivider />
                          <SequenceChoiceRow label="First delivery" selected={!startAddress} disabled={loading}
                            onPress={() => {
                              setStartAtHomeBase(false);
                              if (lastStopId === (firstStopId || stops[0]?.id)) setLastStopId("");
                              setExpanded(null);
                            }} />
                        </>
                      ) : null}
                      <SequenceRowDivider />
                      <SequenceChoiceRow label="First delivery" detail={firstDelivery ? displayStopName(firstDelivery.name) : "Let FreightIQ choose"}
                        expanded={activeStopId ? undefined : expanded === "first"} disabled={loading}
                        onPress={activeStopId ? undefined : () => toggle("first")} />
                      {expanded === "first" && !activeStopId ? (
                        <>
                          {startAddress ? (
                            <><SequenceRowDivider /><SequenceChoiceRow label="Let FreightIQ choose" selected={!firstStopId} disabled={loading}
                              onPress={() => { setFirstStopId(""); setExpanded(null); }} /></>
                          ) : null}
                          {stops.map(stop => (
                            <View key={stop.id}>
                              <SequenceRowDivider />
                              <SequenceChoiceRow label={displayStopName(stop.name)} selected={startingStopId === stop.id} disabled={loading}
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
                      <SequenceChoiceRow label="Finish at" detail={finishDetail} expanded={expanded === "finish"}
                        disabled={loading} onPress={() => toggle("finish")} />
                      {expanded === "finish" ? (
                        <>
                          <SequenceRowDivider />
                          <SequenceChoiceRow label="No fixed finish" selected={finishKind === "open"} disabled={loading}
                            onPress={() => setFinish("open")} />
                          {homeBase ? (
                            <><SequenceRowDivider /><SequenceChoiceRow label="Home Base" detail={displayRouteEndpointAddress(homeBase)}
                              selected={finishKind === "yard" && useHomeBase} disabled={loading} onPress={() => setFinish("yard", true)} /></>
                          ) : (
                            <><SequenceRowDivider /><SequenceChoiceRow label="Set Up Home Base" disabled={loading} onPress={() => setHomeBaseSetup("finish")} /></>
                          )}
                          <SequenceRowDivider />
                          <SequenceChoiceRow label="Last delivery" selected={finishKind === "stop"} disabled={loading}
                            onPress={() => setFinish("stop")} />
                          {finishKind === "stop" ? stops.filter(stop => stop.id !== startingStopId).map(stop => (
                            <View key={stop.id} style={{ paddingLeft: Spacing.sm }}>
                              <SequenceRowDivider />
                              <SequenceChoiceRow label={displayStopName(stop.name)} selected={lastStopId === stop.id}
                                disabled={loading} onPress={() => { setLastStopId(stop.id); setExpanded(null); }} />
                            </View>
                          )) : null}
                          <SequenceRowDivider />
                          <SequenceChoiceRow label="Another address" selected={finishKind === "yard" && !useHomeBase}
                            disabled={loading} onPress={() => setFinish("yard")} />
                          {finishKind === "yard" && !useHomeBase ? (
                            <View style={{ padding: Spacing.sm }}>
                              <YardAddressSearch label="Search finish address" initialSelection={yard} disabled={loading} onSelect={location => {
                                setYard(location);
                                if (location) setExpanded(null);
                              }} />
                            </View>
                          ) : null}
                        </>
                      ) : null}
                    </AppCard>
                    {routePointCount > MAX_SUGGESTION_STOPS
                      ? <Text style={text}>{`This start and finish support up to ${MAX_SUGGESTION_STOPS - (routePointCount - stops.length)} deliveries.`}</Text> : null}
                    <AppButton size="compact" style={{ alignSelf: "center" }} loading={loading}
                      disabled={(finishKind === "stop" && (!lastStopId || lastStopId === startingStopId))
                        || (finishKind === "yard" && !yardAddress) || routePointCount > MAX_SUGGESTION_STOPS}
                      onPress={() => void loadSuggestion()}>Preview Order</AppButton>
                  </>
                )}
                {message ? <Text style={text} accessibilityLiveRegion="polite">{message}</Text> : null}
                <AppButton size="compact" style={{ alignSelf: "center" }} variant="secondary" disabled={applying} onPress={close}>Cancel</AppButton>
              </ScrollView>
            </KeyboardAvoidingView>
            )}
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
    </>
  );
}
