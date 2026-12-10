import { useEffect, useState } from "react";
import { Alert, AppState, Modal, Pressable, ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAppTheme } from "@/context/theme-context";
import { invalidateStopLocations } from "@/utils/stop-relocation";
import { recordFoundingDriverActivity } from "@/utils/founding-driver-activity";
import { supabase } from "@/utils/supabase";
import {
  drainStopChanges,
  loadStopChanges,
  subscribeStopChanges,
  updateStopChange,
  type StopChange,
} from "@/utils/stop-sync-queue";

export function StopSyncStatus() {
  const { colors } = useAppTheme();
  const router = useRouter();
  const [user, setUser] = useState<string | null>(null);
  const [items, setItems] = useState<StopChange[]>([]);
  const [retry, setRetry] = useState(0);
  const [notice, setNotice] = useState("");
  const [open, setOpen] = useState(false);
  const [hiddenQueue, setHiddenQueue] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    let authChanged = false;
    void supabase.auth.getSession().then(({ data }) => {
      if (active && !authChanged) setUser(data.session?.user.id ?? null);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      authChanged = true;
      setUser((previous) => {
        const next = session?.user.id ?? null;
        if (previous !== next) {
          setItems([]);
          setNotice("");
          setOpen(false);
          setHiddenQueue(null);
        }
        return next;
      });
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);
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
      await drainStopChanges(user, {
        currentUser: async () =>
          AppState.currentState === "active"
            ? ((await supabase.auth.getSession()).data.session?.user.id ?? null)
            : null,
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
          onPress={() => setOpen(true)}
          style={{
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderWidth: 1,
            borderRadius: 16,
            padding: 12,
          }}
        >
          <Text
            accessibilityLiveRegion="polite"
            style={{ color: colors.textPrimary, fontWeight: "600" }}
          >
            {items.length
              ? `${items.length} ${items.length === 1 ? "change" : "changes"} · ${review ? "Needs review" : "Waiting to sync"}`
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
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.background, padding: 20 }}>
          <Pressable onPress={() => setOpen(false)} style={{ paddingVertical: 12 }}>
            <Text style={{ color: colors.accent, fontWeight: "600" }}>Done</Text>
          </Pressable>
          <Text style={{ color: colors.textPrimary, fontSize: 24, fontWeight: "700" }}>
            Saved on this phone
          </Text>
          <Text style={{ color: colors.textSecondary, marginVertical: 12 }}>
            Changes sync automatically while FreightIQ is open. If you close the app, syncing
            resumes when you reopen it.
          </Text>
          {items.length && !review ? (
            <Pressable accessibilityRole="button" style={{ paddingVertical: 12 }} onPress={() => {
              setHiddenQueue(queueKey);
              setOpen(false);
            }}>
              <Text style={{ color: colors.accent, fontWeight: "600" }}>Hide banner</Text>
            </Pressable>
          ) : null}
          <ScrollView>
            {items.map((item) => (
              <View
                key={item.id}
                style={{ paddingVertical: 16, borderBottomWidth: 1, borderColor: colors.border }}
              >
                <Text style={{ color: colors.textPrimary, fontWeight: "600" }}>{item.name}</Text>
                <Text style={{ color: colors.textSecondary }}>
                  {item.state === "review" ? item.message : "Waiting to sync"}
                </Text>
                {item.state === "review" ? (
                  <Text style={{ color: colors.textSecondary }}>
                    The stop may have changed or your permission may have changed. Your change has
                    not been discarded.
                  </Text>
                ) : null}
                {item.conflict ? (
                  <View style={{ marginVertical: 12 }}>
                    <Text style={{ color: colors.textPrimary }}>Current saved values</Text>
                    <Text style={{ color: colors.textSecondary }}>{describe(item.conflict)}</Text>
                    <Text style={{ color: colors.textPrimary, marginTop: 8 }}>
                      Your saved change
                    </Text>
                    <Text style={{ color: colors.textSecondary }}>{describe(item.payload)}</Text>
                    <Pressable
                      style={{ paddingVertical: 12 }}
                      onPress={() =>
                        Alert.alert(
                          "Apply your change?",
                          "Use your saved change in place of the current values shown here?",
                          [
                            { text: "Cancel", style: "cancel" },
                            {
                              text: "Apply My Change",
                              onPress: () => {
                                void updateStopChange(user, item.id, {
                                  expected: item.conflict!,
                                  afterId: null,
                                  conflict: undefined,
                                  state: "waiting",
                                  message: undefined,
                                })
                                  .then(() => setRetry((n) => n + 1))
                                  .catch(() =>
                                    setNotice("Could not update saved change. Please try again."),
                                  );
                              },
                            },
                          ],
                        )
                      }
                    >
                      <Text style={{ color: colors.accent }}>Apply My Change</Text>
                    </Pressable>
                  </View>
                ) : (
                  <Pressable
                    style={{ paddingVertical: 12 }}
                    onPress={() => {
                      void updateStopChange(user, item.id, { state: "waiting", message: undefined })
                        .then(() => setRetry((n) => n + 1))
                        .catch(() => setNotice("Could not retry. Your change is still saved."));
                    }}
                  >
                    <Text style={{ color: colors.accent }}>Retry</Text>
                  </Pressable>
                )}
                <Pressable
                  onPress={() => {
                    setOpen(false);
                    router.push({
                      pathname: "/(tabs)/stop",
                      params: {
                        id: item.stopId,
                        name: item.name,
                        lat: String(item.payload.lat ?? 0),
                        lng: String(item.payload.lng ?? 0),
                      },
                    });
                  }}
                  style={{ paddingVertical: 12 }}
                >
                  <Text style={{ color: colors.accent }}>View Stop</Text>
                </Pressable>
              </View>
            ))}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </>
  );
}

function describe(values: Record<string, any>): string {
  const labels: Record<string, string> = {
    name: "Business",
    address: "Address",
    lat: "Latitude",
    lng: "Longitude",
    entrance_lat: "Delivery Zone latitude",
    entrance_lng: "Delivery Zone longitude",
    report: "Driver Intel",
    deliver_from_type: "Delivery method",
    deliver_from_details: "Delivery details",
    delivery_type: "Delivery type",
    approach_hint: "Approach",
    back_in_required: "Back in",
    truck_fit: "Truck fit",
    contact: "Contact",
    notes: "Notes",
    check_in_notes: "Check-in notes",
  };
  return (
    Object.entries(values)
      .filter(([key]) => key in labels)
      .map(([key, value]) => {
        const text =
          value === null ? "None" : typeof value === "object" ? describe(value) : String(value);
        return `${labels[key]}: ${text}`;
      })
      .join("\n") || "No previous values"
  );
}

export function PendingStopStatus({ stopId }: { stopId: string }) {
  const { colors } = useAppTheme();
  const [status, setStatus] = useState("");
  useEffect(() => {
    let active = true;
    let version = 0;
    const refresh = async () => {
      const request = ++version;
      try {
        const user = (await supabase.auth.getSession()).data.session?.user.id;
        const items = user ? (await loadStopChanges(user)).filter((x) => x.stopId === stopId) : [];
        const current = (await supabase.auth.getSession()).data.session?.user.id;
        if (active && request === version && current === user)
          setStatus(
            items.length
              ? items.some((x) => x.state === "review")
                ? "Needs review · Saved on this phone"
                : "Waiting to sync · Saved on this phone"
              : "",
          );
      } catch {
        if (active && request === version) setStatus("Could not read sync status");
      }
    };
    void refresh();
    const unsubscribe = subscribeStopChanges(() => void refresh());
    const { data } = supabase.auth.onAuthStateChange(() => {
      setStatus("");
      void refresh();
    });
    return () => {
      active = false;
      unsubscribe();
      data.subscription.unsubscribe();
    };
  }, [stopId]);
  return status ? (
    <Text
      accessibilityLiveRegion="polite"
      style={{ color: colors.accent, fontSize: 13, marginVertical: 6 }}
    >
      {status}
    </Text>
  ) : null;
}
