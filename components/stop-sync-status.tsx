import { RawColors } from "@/constants/theme";
import { AppButton } from "@/components/ui/app-button";
import { AppIcon } from "@/components/ui/app-icon";
import { useEffect, useRef, useState } from "react";
import { Alert, AppState, DeviceEventEmitter, Modal, Pressable, ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAppTheme } from "@/context/theme-context";
import { invalidateStopLocations } from "@/utils/stop-relocation";
import { recordFoundingDriverActivity } from "@/utils/founding-driver-activity";
import { composeLegacyContact, readStructuredContact } from "@/utils/contact-check-in";
import { useTodayRoute } from "@/context/todays-route-context";
import { startupRecovery, supabase } from "@/utils/supabase";
import {
  discardStopChangeChain,
  drainStopChanges,
  stopChangeChain,
  loadStopChanges,
  subscribeStopChanges,
  updateStopChange,
  type StopChange,
} from "@/utils/stop-sync-queue";

const syncReviewReturnEvent = "freightiq:sync-review-return";

export function reopenSyncReview() {
  DeviceEventEmitter.emit(syncReviewReturnEvent);
}

async function verifiedDriver(user: string) {
  if (startupRecovery.localDriver() !== user) return false;
  const { data, error } = await supabase.auth.getUser();
  return !error && data.user?.id === user && startupRecovery.localDriver() === user;
}

export function StopSyncStatus() {
  const { userId } = useTodayRoute();
  return userId ? <DriverSyncStatus key={userId} user={userId} /> : null;
}

function DriverSyncStatus({ user }: { user: string }) {
  const { colors, colorScheme } = useAppTheme();
  const linkColor = colorScheme === "light" ? RawColors.sunriseDeep : colors.accentStrong;
  const router = useRouter();

  const [items, setItems] = useState<StopChange[]>([]);
  const [retry, setRetry] = useState(0);
  const [notice, setNotice] = useState("");
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const reviewScroll = useRef<ScrollView>(null);
  const reviewScrollY = useRef(0);
  useEffect(() => {
    const subscription = DeviceEventEmitter.addListener(syncReviewReturnEvent, () => {
      if (items.length) setOpen(true);
    });
    return () => subscription.remove();
  }, [items.length]);
  const [hiddenQueue, setHiddenQueue] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    const refresh = async () => {
      if (!user) {
        setItems([]);
        return;
      }
      try {
        const next = await loadStopChanges(user);
        if (active) setItems(next);
      } catch {
        if (active) setNotice("Could not read saved changes. Please keep app data intact.");
      }
    };
    const run = async () => {
      if (!user || AppState.currentState !== "active") return;
      // Verify once per nonempty batch. Recheck local ownership before each
      // upload and before acknowledging its receipt, even after a slow request.
      let verified = false;
      await drainStopChanges(user, {
        currentUser: async () => {
          if (!verified) verified = await verifiedDriver(user);
          return active && verified && AppState.currentState === "active" &&
            startupRecovery.localDriver() === user ? user : null;
        },
        apply: async (item) => {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 12000);
          try {
            const { data, error } = await supabase
              .rpc("apply_offline_stop_change_v1", {
                p_change_id: item.id,
                p_user_id: item.userId,
                p_stop_id: item.stopId,
                p_kind: item.kind,
                p_payload: item.payload,
                p_expected: item.expected,
                p_after_id: item.afterId,
              })
              .abortSignal(controller.signal);
            if (error) throw error;
            if (!data || data.saved !== true) throw new Error("Save was not confirmed.");
          } finally {
            clearTimeout(timer);
          }
        },
        synced: (item) => {
          if (item.kind === "move") invalidateStopLocations();
          if (item.kind === "report" || (item.kind === "zone" && item.payload.lat !== null))
            void recordFoundingDriverActivity("intel_contributed", item.stopId);
          if (active)
            setNotice(`${item.kind === "create" ? "Stop" : "Changes"} synced to FreightIQ`);
        },
      }).catch(() => undefined);
      await refresh();
    };
    void refresh();
    void run();
    const unsub = subscribeStopChanges(() => {
      void refresh();
      void run();
    });
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void run();
    });
    const timer = setInterval(() => void run(), 15000);
    return () => {
      active = false;
      unsub();
      subscription.remove();
      clearInterval(timer);
    };
  }, [user, retry]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 6000);
    return () => clearTimeout(timer);
  }, [notice]);
  if (!user || (!items.length && !notice)) return null;
  const review = items.some((x) => x.state === "review");
  const linkedToReview = new Set(
    items.filter((item) => item.state === "review")
      .flatMap((item) => stopChangeChain(items, item).slice(1)),
  );
  const groups = new Map<string, StopChange[]>();
  for (const item of items) {
    const group = groups.get(item.stopId);
    if (group) group.push(item);
    else groups.set(item.stopId, [item]);
  }
  const queueKey = JSON.stringify(items.map(({ id, state }) => [id, state]));
  if (!open && items.length && !review && hiddenQueue === queueKey) return null;
  return (
    <>
      <SafeAreaView
        edges={["bottom"]}
        style={{ backgroundColor: colors.surface, paddingHorizontal: 12, paddingTop: 6 }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="View saved changes and sync status"
          onPress={() => {
            reviewScrollY.current = 0;
            setExpanded(new Set());
            setOpen(true);
          }}
          style={{
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderWidth: 1,
            borderRadius: 16,
            padding: 12,
          }}
        >
          <Text accessibilityLiveRegion="polite" style={{ color: colors.textPrimary, fontWeight: "600" }}>
            {items.length
              ? `${items.length} ${items.length === 1 ? "change" : "changes"} · ${review ? "Sync paused" : "Waiting to sync"}`
              : notice}
          </Text>
          {items.length ? (
            <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
              {notice || "Saved on this phone · Tap for details"}
            </Text>
          ) : null}
        </Pressable>
      </SafeAreaView>
      <Modal
        visible={open}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setOpen(false)}
        onShow={() => reviewScroll.current?.scrollTo({ y: reviewScrollY.current, animated: false })}
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.background, paddingHorizontal: 16 }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
            <AppButton variant="tertiary" size="compact" textStyle={{ color: linkColor }}
              style={{ paddingHorizontal: 0, minHeight: 48 }} onPress={() => setOpen(false)}>
              Done
            </AppButton>
            {!review && items.length > 0 && (
              <AppButton variant="tertiary" size="compact" textStyle={{ color: linkColor }}
                style={{ paddingHorizontal: 0, minHeight: 48 }} onPress={() => {
                  setHiddenQueue(queueKey);
                  setOpen(false);
                }}>
                Hide banner
              </AppButton>
            )}
          </View>
          <ScrollView
            ref={reviewScroll}
            contentContainerStyle={{ paddingBottom: 32 }}
            onScroll={(event) => {
              reviewScrollY.current = event.nativeEvent.contentOffset.y;
            }}
            scrollEventThrottle={16}
          >
            <Text accessibilityRole="header" style={{ color: colors.textPrimary, fontSize: 26, fontWeight: "700" }}>
              {items.length ? "Saved edits" : "No pending edits"}
            </Text>
            <Text style={{ color: colors.textSecondary, fontSize: 16, marginTop: 6, marginBottom: 6 }}>
              {review
                ? "Some edits couldn’t sync. They’re saved on this phone. Tap a stop to review them."
                : items.length ? "Keep FreightIQ open to sync your edits." : "You can close this screen."}
            </Text>
            {Array.from(groups, ([stopId, group]) => {
              const first = group[0];
              const isOpen = expanded.has(stopId);
              const paused = group.some((edit) => edit.state === "review");
              return (
                <View
                  key={stopId}
                  style={{
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    borderRadius: 16,
                    borderWidth: 1,
                    padding: 16,
                    marginTop: 12,
                  }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ expanded: isOpen }}
                      style={{
                        flexGrow: 1,
                        flexBasis: 160,
                        flexDirection: "row",
                        alignItems: "center",
                        minHeight: 44,
                      }}
                      onPress={() =>
                        setExpanded((current) => {
                          const next = new Set(current);
                          if (next.has(stopId)) next.delete(stopId);
                          else next.add(stopId);
                          return next;
                        })
                      }
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: colors.textPrimary, fontSize: 18, fontWeight: "600" }}>
                          {first.name}
                        </Text>
                        <Text style={{ color: paused ? linkColor : colors.textSecondary, marginTop: 4, fontWeight: "600" }}>
                          {group.length} saved {group.length === 1 ? "edit" : "edits"} · {paused ? "Sync paused" : "Waiting to sync"}
                        </Text>
                      </View>
                      <View style={{ transform: [{ rotate: isOpen ? "90deg" : "0deg" }] }}>
                        <AppIcon name="chevronRight" size={22} color={colors.textSecondary} />
                      </View>
                    </Pressable>
                    <AppButton
                      size="compact"
                      variant="tertiary"
                      accessibilityLabel={`View Stop Intel for ${first.name}`}
                      style={{ paddingHorizontal: 2, minHeight: 44 }}
                      textStyle={{ color: linkColor }}
                      onPress={() => {
                        setOpen(false);
                        router.push({
                          pathname: "/(tabs)/stop",
                          params: {
                            id: first.stopId,
                            fromSyncReview: "1",
                            name: first.name,
                            lat: String(first.payload.lat ?? 0),
                            lng: String(first.payload.lng ?? 0),
                          },
                        });
                      }}
                    >
                      Stop Intel
                    </AppButton>
                  </View>
                  {isOpen &&
                    group
                      .filter((item) => !linkedToReview.has(item.id))
                      .map((item) => {
                        const reviewing = item.state === "review";
                        const discardIds = reviewing ? stopChangeChain(group, item) : [];
                        const differences = changedFields(item, item.conflict ?? item.expected);
                        const isLinked = group.some((earlier) => earlier.id === item.afterId);
                        const canKeep = !!item.conflict && differences.some((field) => field.hasServerValue);
                        const applyLabel =
                          item.conflict && differences.length
                            ? discardIds.length > 1
                              ? "Apply My Changes"
                              : "Apply My Change"
                            : "Retry Sync";
                        const confirmDiscard = () =>
                          Alert.alert(
                            discardIds.length === 1
                              ? "Discard this edit?"
                              : `Discard these ${discardIds.length} edits?`,
                            `This removes the selected edits for ${first.name} from this phone. FreightIQ’s saved information stays the same. You can’t undo this.`,
                            [
                              { text: "Cancel", style: "cancel" },
                              {
                                text: "Discard",
                                style: "destructive",
                                onPress: () => {
                                  void (async () => {
                                    if (!await verifiedDriver(user)) {
                                      Alert.alert("Connect to review changes", "Your edits are still saved.");
                                      return;
                                    }
                                    await discardStopChangeChain(user, discardIds);
                                    if (discardIds.length === items.length) setOpen(false);
                                  })().catch(() =>
                                    Alert.alert(
                                      "Could not discard edits",
                                      "Reopen the review and try again.",
                                    ),
                                  );
                                },
                              },
                            ],
                          );
                        const linked = group.filter(
                          (edit) => edit.id !== item.id && discardIds.includes(edit.id),
                        );
                        return (
                          <View
                            key={item.id}
                            style={{ marginTop: 12, borderTopWidth: 1, borderColor: colors.border }}
                          >
                            {[item, ...linked].map((edit, index) => {
                              const fields = index ? changedFields(edit, edit.expected) : differences;
                              if (!fields.length) return null;
                              return (
                                <View key={edit.id} style={{ marginTop: 14, gap: 10 }}>
                                  {index > 0 && (
                                    <Text style={{ color: colors.textSecondary, fontWeight: "600" }}>
                                      Next saved edit
                                    </Text>
                                  )}
                                  {fields.map(({ label, before, after, hasServerValue }) => (
                                    <View key={label} style={{ gap: 3 }}>
                                      <Text style={{ color: colors.textSecondary, fontSize: 14 }}>{label}</Text>
                                      <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: "600" }}>
                                        {after}
                                      </Text>
                                      {(hasServerValue || (!index && item.conflict)) && (
                                        <Text style={{ color: colors.textSecondary }}>
                                          {!index && item.conflict ? "In FreightIQ" : "Previously"}: {before}
                                        </Text>
                                      )}
                                    </View>
                                  ))}
                                </View>
                              );
                            })}
                            {reviewing && (
                              <View style={{ backgroundColor: colors.accentMuted, borderRadius: 12, padding: 12, marginTop: 16 }}>
                                <Text style={{ color: colors.textPrimary, fontSize: 15 }}>
                                  {item.conflict && differences.length
                                    ? "This stop changed. Compare your edits with FreightIQ before applying them."
                                    : item.kind === "zone"
                                      ? "Check the pin in Stop Intel, then tap Retry Sync."
                                      : "Check your edit in Stop Intel, then tap Retry Sync."}
                                </Text>
                              </View>
                            )}
                            {(!isLinked || reviewing) && (
                              <View style={{ alignItems: "center", marginTop: 16 }}>
                                {item.conflict ? (
                                  <AppButton
                                    size="compact"
                                    style={{ minHeight: 44, maxWidth: "100%" }}
                                    onPress={() =>
                                      Alert.alert(
                                        discardIds.length > 1
                                          ? "Apply your changes?"
                                          : differences.length
                                            ? "Apply your change?"
                                            : "Retry sync?",
                                        discardIds.length > 1
                                          ? "This sends your edit, then retries the queued edits for this stop."
                                          : "This sends your saved edit to FreightIQ.",
                                        [
                                          { text: "Cancel", style: "cancel" },
                                          {
                                            text: applyLabel,
                                            onPress: () => {
                                              void verifiedDriver(user).then(verified => {
                                                if (!verified) {
                                                  setNotice("Connect to apply changes. Your edit is still saved.");
                                                  return;
                                                }
                                                return updateStopChange(user, item.id, {
                                                  expected: item.conflict!,
                                                  afterId: null,
                                                  conflict: undefined,
                                                  state: "waiting",
                                                  message: undefined,
                                                });
                                              })
                                                .then(() => setRetry((n) => n + 1))
                                                .catch(() =>
                                                  setNotice(
                                                    "Could not update saved change. Please try again.",
                                                  ),
                                                );
                                            },
                                          },
                                        ],
                                      )
                                    }
                                  >
                                    {applyLabel}
                                  </AppButton>
                                ) : (
                                  <AppButton
                                    size="compact"
                                    style={{ minHeight: 44, maxWidth: "100%" }}
                                    onPress={() => {
                                      void updateStopChange(user, item.id, {
                                        state: "waiting",
                                        message: undefined,
                                      })
                                        .then(() => setRetry((n) => n + 1))
                                        .catch(() =>
                                          setNotice("Could not retry. Your change is still saved."),
                                        );
                                    }}
                                  >
                                    Retry Sync
                                  </AppButton>
                                )}
                              </View>
                            )}
                            {reviewing && (canKeep || !item.conflict) && (
                              <AppButton
                                size="compact"
                                variant="secondary"
                                style={{ alignSelf: "center", borderColor: colors.dangerText, marginTop: 20, minHeight: 44, maxWidth: "100%" }}
                                onPress={confirmDiscard}
                                textStyle={{ color: colors.dangerText }}
                              >
                                {canKeep ? "Keep FreightIQ Version" : discardIds.length === 1 ? "Discard This Edit" : `Discard ${discardIds.length} Edits`}
                              </AppButton>
                            )}
                          </View>
                        );
                      })}
                </View>
              );
            })}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </>
  );
}

function changedFields(item: StopChange, server: Record<string, any>) {
  const fields: [string, unknown, unknown][] = [];
  const saved = item.payload;
  const add = (label: string, before: unknown, after: unknown) => fields.push([label, before, after]);
  if (item.kind === "report") {
    const report = server.report ?? {};
    const labels = {
      deliver_from_type: "Delivery method",
      deliver_from_details: "Delivery details",
      delivery_type: "Delivery type",
      approach_hint: "Approach",
      back_in_required: "Back in",
      truck_fit: "Truck fit",
      notes: "Driver notes",
    };
    for (const [key, label] of Object.entries(labels)) add(label, report[key], saved[key]);
    const before = readStructuredContact(report);
    const after = readStructuredContact(saved);
    add(
      "Contacts",
      composeLegacyContact({ ...before, checkInNotes: "" }),
      composeLegacyContact({ ...after, checkInNotes: "" }),
    );
    add("Check-in notes", before.checkInNotes, after.checkInNotes);
  } else {
    const pin = (label: string, lat: string, lng: string, nextLat: string, nextLng: string) => {
      if (!(nextLat in saved || nextLng in saved)) return;
      if (server[lat] === saved[nextLat] && server[lng] === saved[nextLng]) return;
      const existing = server[lat] != null || server[lng] != null;
      add(label, existing ? "Pin set" : null,
        saved[nextLat] == null ? "Remove pin" : existing ? "Move pin" : "Add pin");
    };
    if (item.kind === "zone") {
      pin("Delivery Zone", "entrance_lat", "entrance_lng", "lat", "lng");
    } else {
      if (saved.name != null) add("Business", server.name, saved.name);
      if (saved.address != null) add("Address", server.address, saved.address);
      pin("Stop location", "lat", "lng", "lat", "lng");
      pin("Delivery Zone", "entrance_lat", "entrance_lng", "entrance_lat", "entrance_lng");
    }
  }
  const display = (value: unknown) =>
    value == null || value === ""
      ? "None"
      : typeof value === "boolean"
        ? value
          ? "Yes"
          : "No"
        : String(value);
  return fields
    .map(([label, before, after]) => ({
      label,
      before: display(before),
      after: display(after),
      hasServerValue: before != null && String(before).trim() !== "",
    }))
    .filter(({ before, after }) => before !== after);
}

export function PendingStopStatus({ stopId }: { stopId: string }) {
  const { colors } = useAppTheme();
  const { userId: user } = useTodayRoute();
  const [status, setStatus] = useState("");
  useEffect(() => {
    let active = true;
    let version = 0;
    const refresh = async () => {
      const request = ++version;
      try {

        const items = user ? (await loadStopChanges(user)).filter((x) => x.stopId === stopId) : [];
        const current = startupRecovery.localDriver();
        if (active && request === version && current === user)
          setStatus(
            items.length
              ? items.some((x) => x.state === "review")
                ? "Sync paused · Saved on this phone"
                : "Waiting to sync · Saved on this phone"
              : "",
          );
      } catch {
        if (active && request === version) setStatus("Could not read sync status");
      }
    };
    setStatus("");
    void refresh();
    const unsubscribe = subscribeStopChanges(() => void refresh());
    return () => {
      active = false;
      unsubscribe();
    };
  }, [stopId, user]);
  return status ? (
    <Text
      accessibilityLiveRegion="polite"
      style={{ color: colors.accent, fontSize: 13, marginVertical: 6 }}
    >
      {status}
    </Text>
  ) : null;
}
