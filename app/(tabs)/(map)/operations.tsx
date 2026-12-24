import { useTodayRoute } from "@/context/todays-route-context";
import { withinDeadline } from "@/utils/offline-session";
import { traceNavigation } from "@/utils/navigation-trace";
import { useDisclosureScroll } from "@/hooks/use-disclosure-scroll";
import { displayStopName } from "@/utils/address-display";
import { operationsScreenPaths } from "@/utils/operations-screen-paths";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  FlatList,
  Linking,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useFocusEffect, useLocalSearchParams, usePathname, useRouter } from "expo-router";
import { OperationsAreaPicker } from "@/components/operations-area-picker";
import * as Location from "expo-location";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppIcon } from "@/components/ui/app-icon";
import { AppButton } from "@/components/ui/app-button";
import { AppCard } from "@/components/ui/app-card";
import { OperationsDrivingAlertControl } from "@/components/operations-driving-alert-control";
import { useAppTheme } from "@/context/theme-context";
import {
  operationsReadEpoch,
  subscribeOperationsPrivacy,
  OPERATIONS_CATEGORIES,
  buildOperationsStatusSnapshot,
  categoryLabel,
  operationsDisplayAddress,
  filterOperationsByCategory,
  findOperationsStatusNotice,
  operationsLifecycleStatus,
  readOperationsCache,
  readOperationsPreference,
  readOperationsStatusSnapshot,
  type OperationsUpdate,
  writeOperationsCache,
  writeOperationsPreference,
  writeOperationsStatusSnapshot,
} from "@/utils/operations-board";
import {
  directorySelection,
  findNearbyOperationsArea,
  legacyAreaToScope,
  readRecentOperationsAreas,
  readOperationsAreaDirectory,
  rememberRecentOperationsArea,
  type OperationsAreaDirectory,
} from "@/utils/operations-area-directory";
import { supabase } from "@/utils/supabase";
import { readActiveOperationsScope } from "@/utils/operations-reads";
import {
  COTRIP_DISCLAIMER,
  MDT_DISCLAIMER,
  UDOT_DISCLAIMER,
  officialDetailText,
  officialSourceLabel,
  readOfficialConditionsForScope,
  type COtripFeedHealth,
  type OfficialCOtripCondition,
  type OfficialSourceFilter,
} from "@/utils/cotrip-conditions";
import { officialFeedHealthNotice } from "@/utils/official-feed-health";
import {
  markAllDrivingAlertsRead,
  readDrivingAlerts,
  refreshDrivingSnapshot,
  subscribeDrivingAlerts,
  type UnreadDrivingAlert,
} from "@/utils/operations-driving-alerts";

function confirmationLabel(value: string) {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60000));
  if (minutes < 1) return "Confirmed just now";
  if (minutes < 60) return `Confirmed ${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Confirmed ${hours}h ago`;
  return `Confirmed ${new Date(value).toLocaleDateString([], { month: "short", day: "numeric" })}`;
}

function lifecycleLabel(update: OperationsUpdate) {
  const status = operationsLifecycleStatus(update);
  if (status === "removed") return "Removed by FreightIQ";
  if (status === "resolved")
    return update.resolution_source === "community" ? "Cleared by drivers" : "Resolved";
  if (status === "expired") return "Expired";
  if (status === "possibly_cleared") return "Possibly cleared";
  return null;
}

function officialSourceShortLabel(source: "cotrip" | "udot" | "mdt") {
  if (source === "cotrip") return "COtrip";
  if (source === "udot") return "UDOT";
  return "MDT";
}

export default function OperationsBoardScreen() {
  // Use the same protected account as Today’s Route, even during offline recovery.
  // Remount on account change so another driver never inherits the visible list.
  const { userId } = useTodayRoute();
  return <DriverBoard key={userId ?? "none"} userId={userId ?? ""} />;
}

function DriverBoard({ userId }: { userId: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const paths = operationsScreenPaths(pathname);
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();
  const { fontScale, height: windowHeight } = useWindowDimensions();
  const largeText = fontScale >= 1.5;
  const params = useLocalSearchParams<{ area?: string }>();
  const returning = useRef(false);
  const loadGeneration = useRef(0);
  const boardRequest = useRef<AbortController | null>(null);
  const nearbyGeneration = useRef(0);
  const [locatingArea, setLocatingArea] = useState(false);
  useFocusEffect(useCallback(() => {
    returning.current = false;
    setLocatingArea(false);
    return () => { ++nearbyGeneration.current; };
  }, []));
  function returnToNavigation() {
    if (returning.current) return;
    returning.current = true;
    traceNavigation("board-back");
    router.back();
  }
  const areaChosenManually = useRef(false);
  const [area, setArea] = useState(() => legacyAreaToScope(params.area ?? ""));
  const [directory, setDirectory] = useState<OperationsAreaDirectory | null>(null);
  const [areaPickerOpen, setAreaPickerOpen] = useState(false);
  const [areaPickerView, setAreaPickerView] = useState<"root" | "states" | `state:${string}`>(
    "root",
  );
  const [recentAreaIds, setRecentAreaIds] = useState<string[]>([]);
  const [updates, setUpdates] = useState<OperationsUpdate[]>([]);
  const [official, setOfficial] = useState<OfficialCOtripCondition[]>([]);
  const [officialHealth, setOfficialHealth] = useState<COtripFeedHealth>({});
  const [officialLoadError, setOfficialLoadError] = useState(false);
  const [expandedOfficialIds, setExpandedOfficialIds] = useState<Set<string>>(() => new Set());
  const [source, setSource] = useState<OfficialSourceFilter>("drivers");
  const [sourceInfoOpen, setSourceInfoOpen] = useState(false);
  const [fullDisclaimerOpen, setFullDisclaimerOpen] = useState(false);
  const [disclaimerSource, setDisclaimerSource] = useState<"cotrip" | "udot" | "mdt">("cotrip");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [canPost, setCanPost] = useState(false);
  const [offlineAt, setOfflineAt] = useState<string | null>(null);
  const [history, setHistory] = useState(false);
  const [category, setCategory] = useState("");
  const [categoryPickerOpen, setCategoryPickerOpen] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [loadErrorMessage, setLoadErrorMessage] = useState("Couldn’t load current conditions.");
  const [unreadAlerts, setUnreadAlerts] = useState<UnreadDrivingAlert[]>([]);
  const isOperationsTab = pathname === "/operations";
  const visibleUpdates = useMemo(() => {
    const driverRows = ["official", "cotrip", "udot", "mdt"].includes(source)
      ? []
      : filterOperationsByCategory(updates, category);
    const officialRows =
      source === "drivers" || history
        ? []
        : official.filter((item) => !category || item.category === category);
    return [...driverRows, ...officialRows].sort((a, b) => {
      const aTime =
        "source" in a ? a.source_updated_at || a.starts_at || a.last_seen_at : a.created_at;
      const bTime =
        "source" in b ? b.source_updated_at || b.starts_at || b.last_seen_at : b.created_at;
      return Date.parse(bTime) - Date.parse(aTime);
    });
  }, [category, history, official, source, updates]);
  const board = useRef<FlatList<(typeof visibleUpdates)[number]>>(null);
  const reveal = useDisclosureScroll(
    (offset, animated) => board.current?.scrollToOffset({ offset, animated }),
    insets.top,
  );
  const selectedCategoryLabel = category ? categoryLabel(category) : "All Conditions";
  const selectedDirectoryItem = useMemo(
    () => directorySelection(directory, area),
    [area, directory],
  );
  const selectedAreaLabel = selectedDirectoryItem?.label ?? "Choose an area";
  const recentAreas = useMemo(
    () =>
      recentAreaIds.flatMap((scopeId) => {
        const item = directorySelection(directory, scopeId);
        return item?.area ? [{ scopeId, label: item.label }] : [];
      }),
    [directory, recentAreaIds],
  );
  const availableSources = useMemo(
    () => selectedDirectoryItem?.sources ?? [],
    [selectedDirectoryItem],
  );
  const sourceChoices: { value: OfficialSourceFilter; label: string }[] = [
    { value: "drivers", label: "Driver Updates" },
    ...availableSources.map((value) => ({
      value,
      label: officialSourceShortLabel(value),
    })),
    ...(availableSources.length ? [{ value: "all" as const, label: "All" }] : []),
  ];
  const officialHealthMessage = officialFeedHealthNotice(officialHealth, source);

  useEffect(() => {
    if (!userId) return;
    let current = true;
    void Promise.all([
      params.area ? Promise.resolve(null) : readOperationsPreference(userId),
      readRecentOperationsAreas(userId),
    ]).then(([preference, recent]) => {
      if (!current) return;
      if (!params.area && !areaChosenManually.current) {
        const saved = legacyAreaToScope(preference ?? "");
        setArea(previous => paths.overNavigation ? previous || saved : saved);
      }
      setRecentAreaIds(recent);
    }).catch(() => undefined);
    return () => { current = false; };
  }, [userId, params.area, paths.overNavigation]);
  useEffect(() => {
    let active = true;
    void readOperationsAreaDirectory().then((result) => {
      if (active && result.data) setDirectory(result.data);
    });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (!paths.overNavigation || params.area || !directory) return;
    let active = true;
    void (async () => {
      const permission = await Location.getForegroundPermissionsAsync();
      if (!active || !permission.granted || areaChosenManually.current) return;
      const position = await Location.getLastKnownPositionAsync({ maxAge: 30_000, requiredAccuracy: 150 })
        ?? await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      if (!active || areaChosenManually.current) return;
      const nearby = findNearbyOperationsArea(directory, position.coords.latitude, position.coords.longitude);
      if (nearby) setArea(nearby.scope_id);
    })().catch(() => undefined);
    return () => { active = false; };
  }, [directory, params.area, paths.overNavigation]);
  useEffect(() => {
    if (source === "drivers" || source === "official") return;
    if (source === "all" ? !availableSources.length : !availableSources.includes(source)) {
      setSource("drivers");
    }
  }, [area, availableSources, source]);
  useEffect(
    () =>
      subscribeOperationsPrivacy(() => {
        ++loadGeneration.current;
        boardRequest.current?.abort();
        if (!history) setUpdates([]);
        setUnreadAlerts([]);
        setOfflineAt(null);
        setLoading(false);
        setRefreshing(false);
        setLoadError(true);
        setLoadErrorMessage("Conditions changed. Refresh to load current updates.");
      }),
    [history],
  );
  const load = useCallback(
    async (silent = false, mayPublish: () => boolean = () => true) => {
      const epoch = operationsReadEpoch();
      const generation = ++loadGeneration.current;
      boardRequest.current?.abort();
      const isCurrent = () => generation === loadGeneration.current && mayPublish() && epoch === operationsReadEpoch();
      if (!userId || !area) {
        if (!userId) traceNavigation("board-no-driver");
        setLoadError(true);
        setLoadErrorMessage(userId ? "Choose an area to see conditions." : "Waiting for your driver account. Conditions unavailable.");
        setOfflineAt(null);
        setCanPost(false);
        setUpdates([]);
        setOfficial([]);
        setLoading(false);
        setRefreshing(false);
        return;
      }
      if (!silent) setLoading(true);
      // Bound each read separately. A stalled posting check must not discard live conditions.
      const controller = new AbortController();
      boardRequest.current = controller;
      const { signal } = controller;
      const deadline = Date.now() + 8000;
      const bounded = <T,>(read: PromiseLike<T>) =>
        withinDeadline(Promise.resolve(read), deadline).catch(() => null);
      const owned = bounded(supabase.rpc("get_owned_operations_history_v1", { p_area_slug: null }).abortSignal(signal));
      const [currentBoard, officialBoard, access, ownHistory] = await Promise.all([
        history ? owned : bounded(readActiveOperationsScope(area, isCurrent, signal)),
        history ? null : bounded(readOfficialConditionsForScope(area, source, signal)),
        bounded(supabase.rpc("can_post_operations_update").abortSignal(signal)),
        owned,
      ]).finally(() => {
        // All reads have settled or reached the shared deadline. Stop any remaining traffic.
        controller.abort();
        if (boardRequest.current === controller) boardRequest.current = null;
      });
      if (!isCurrent()) return;
      const board = currentBoard ?? {
        data: null, error: { message: "Couldn’t refresh conditions. Try again." },
      };
      if (!currentBoard) traceNavigation("board-timeout");
      if (board.error) {
        const message = history
          ? "Could not refresh My Updates. Please try again."
          : board.error.message;
        setLoadErrorMessage(message);
        const cached = await readOperationsCache(userId, area, history).catch(() => null);
        if (!isCurrent()) return;
        traceNavigation(cached ? "board-saved" : "board-unavailable");
        if (cached) {
          setUpdates(cached.updates);
          setOfflineAt(cached.savedAt);
          setLoadError(true);
        } else {
          setLoadError(true);
          setUpdates([]);
          setOfflineAt(null);
          if (!silent && !paths.overNavigation) Alert.alert("Operations unavailable", message);
        }
      } else {
        if (!silent) traceNavigation("board-current");
        const rows = (Array.isArray(board.data) ? board.data : []) as OperationsUpdate[];
        setUpdates(rows);
        setOfflineAt(null);
        setLoadError(false);
        await writeOperationsCache(userId, area, history, rows).catch(() => undefined);
        if (!isCurrent()) return;
        void refreshDrivingSnapshot(userId).catch(() => undefined);
      }
      if (!history) {
        if (officialBoard && !officialBoard.error && officialBoard.data) {
          setOfficial(officialBoard.data);
          setOfficialHealth(officialBoard.health);
          setOfficialLoadError(false);
        } else {
          setOfficial([]);
          setOfficialHealth({});
          setOfficialLoadError(true);
        }
      }
      if (!isCurrent()) return;
      setCanPost(access?.data === true);
      if (ownHistory && !ownHistory.error) {
        const ownUpdates = (
          Array.isArray(ownHistory.data) ? ownHistory.data : []
        ) as OperationsUpdate[];
        const snapshot = buildOperationsStatusSnapshot(ownUpdates);
        const previous = await readOperationsStatusSnapshot(userId).catch(() => null);
        if (!isCurrent()) return;
        const notice = findOperationsStatusNotice(previous, ownUpdates);
        if (notice) Alert.alert("Operations update changed", notice.message);
        await writeOperationsStatusSnapshot(userId, snapshot).catch(() => undefined);
        if (!isCurrent()) return;
      }
      setLoading(false);
      setRefreshing(false);
    },
    [area, history, source, userId, paths.overNavigation],
  );
  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      let active = true;
      const refreshUnread = () => {
        const epoch = operationsReadEpoch();
        void readDrivingAlerts(userId).then((state) => {
          if (active && epoch === operationsReadEpoch()) setUnreadAlerts(state.unread);
        });
      };
      refreshUnread();
      const unsubscribe = subscribeDrivingAlerts(refreshUnread);
      return () => {
        active = false;
        unsubscribe();
      };
    }, [userId]),
  );
  useFocusEffect(
    useCallback(() => {
      let focused = true;
      let generation = 0;
      let appState = AppState.currentState;
      let timer: ReturnType<typeof setInterval> | undefined;
      const refresh = (silent: boolean) => {
        const requestGeneration = ++generation;
        void load(
          silent,
          () => focused && appState === "active" && generation === requestGeneration,
        );
      };
      const stop = () => {
        ++generation;
        ++loadGeneration.current;
        boardRequest.current?.abort();
        clearInterval(timer);
      };
      const start = (silent: boolean) => {
        refresh(silent);
        timer = setInterval(() => refresh(true), 60000);
      };
      if (appState === "active") start(false);
      const subscription = AppState.addEventListener("change", (nextState) => {
        const previousState = appState;
        appState = nextState;
        if (nextState !== "active") {
          stop();
        } else if (previousState !== "active") {
          start(true);
        }
      });
      return () => {
        focused = false;
        stop();
        subscription.remove();
      };
    }, [load]),
  );
  const chooseArea = async (scopeId: string) => {
    ++nearbyGeneration.current;
    setLocatingArea(false);
    areaChosenManually.current = true;
    setArea(scopeId);
    if (userId) {
      await writeOperationsPreference(userId, scopeId);
      if (scopeId.startsWith("area:")) {
        setRecentAreaIds(await rememberRecentOperationsArea(userId, scopeId));
      }
    }
  };
  const closeAreaPicker = () => {
    ++nearbyGeneration.current;
    setLocatingArea(false);
    setAreaPickerOpen(false);
    setAreaPickerView("root");
  };
  const chooseNearbyArea = async () => {
    if (!directory || locatingArea) return;
    const generation = ++nearbyGeneration.current;
    const isCurrent = () => generation === nearbyGeneration.current;
    setLocatingArea(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!isCurrent()) return;
      if (permission.status !== "granted") {
        Alert.alert(
          "Location unavailable",
          "Allow location access to find a nearby Operations area, or browse by state.",
        );
        return;
      }
      const current = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      if (!isCurrent()) return;
      const nearby = findNearbyOperationsArea(
        directory,
        current.coords.latitude,
        current.coords.longitude,
      );
      if (!nearby) {
        Alert.alert(
          "No supported area nearby",
          "FreightIQ does not have an Operations area near your current location yet. You can still browse by state.",
        );
        return;
      }
      closeAreaPicker();
      await chooseArea(nearby.scope_id);
    } catch {
      if (!isCurrent()) return;
      Alert.alert(
        "Location unavailable",
        "FreightIQ could not determine your current location. Browse by state instead.",
      );
    } finally {
      if (isCurrent()) setLocatingArea(false);
    }
  };
  const resolve = (id: string) =>
    Alert.alert("Resolve update?", "This removes it from the active board.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Resolve",
        onPress: async () => {
          const { error } = await supabase.rpc("resolve_operations_update", { p_update_id: id });
          if (error) Alert.alert("Could not resolve", error.message);
          else {
            void refreshDrivingSnapshot(userId, true);
            void load();
          }
        },
      },
    ]);
  const confirm = async (id: string, response: "yes" | "no") => {
    const { error } = await supabase.rpc("confirm_operations_update", {
      p_update_id: id,
      p_response: response,
    });
    if (error) Alert.alert("Could not confirm", error.message);
    else {
      void refreshDrivingSnapshot(userId, true);
      void load(true);
    }
  };

  const controls = (
    <View key={`controls-${fontScale}`} style={styles.controls}>
      {paths.overNavigation ? (
        <Pressable onPress={returnToNavigation} accessibilityRole="button" style={styles.navigationBack}>
          <Text style={[styles.back, { color: colors.accentStrong }]}>‹ Navigation</Text>
        </Pressable>
      ) : null}
      <View key={`header-${fontScale}`} style={styles.header}>
        {!isOperationsTab && !paths.overNavigation ? (
          <Pressable onPress={() => router.back()} accessibilityRole="button">
            <Text style={[styles.back, { color: colors.accentStrong }]}>‹ Map</Text>
          </Pressable>
        ) : null}
        <View style={styles.titleBlock}>
          <Text
            style={[
              styles.title,
              largeText && styles.largeTextTitle,
              { color: colors.textPrimary },
            ]}
          >
            Operations
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            Current conditions from local drivers
          </Text>
        </View>
        {!isOperationsTab && !paths.overNavigation ? <View style={{ width: 52 }} /> : null}
      </View>
      <View style={[styles.areaHeader, largeText && styles.stackedHeader]}>
        <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>AREA</Text>
        <Pressable
          accessibilityLabel="View active conditions on the Operations map"
          accessibilityHint="Opens a map showing conditions with saved locations"
          accessibilityRole="button"
          style={styles.mapLinkTarget}
          onPress={() =>
            router.push({ pathname: paths.map, params: { area } } as never)
          }
        >
          <Text style={[styles.mapLink, { color: colors.accentStrong }]}>View Map ›</Text>
        </Pressable>
      </View>
      <View style={styles.areaControl}>
        <Pressable
          accessibilityHint="Opens the complete list of operational areas"
          accessibilityLabel={`Area filter, ${selectedAreaLabel}`}
          accessibilityRole="button"
          accessibilityState={{ expanded: areaPickerOpen }}
          onPress={() => {
            setAreaPickerView("root");
            setAreaPickerOpen(true);
          }}
          style={[
            styles.conditionButton,
            { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.conditionButtonLabel, { color: colors.textPrimary }]}>
            {selectedAreaLabel}
          </Text>
          <AppIcon
            name="chevronRight"
            size={24}
            color={colors.accentStrong}
            style={styles.conditionChevron}
          />
        </Pressable>
      </View>
      <OperationsAreaPicker
        {...{ areaPickerOpen, areaPickerView, setAreaPickerView, closeAreaPicker, directory,
          area, recentAreas, locatingArea, chooseNearbyArea, chooseArea }}
      />
      <View style={styles.conditionControl}>
        <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>CONDITION</Text>
        <Pressable
          accessibilityHint="Opens the complete list of condition filters"
          accessibilityLabel={`Condition filter, ${selectedCategoryLabel}`}
          accessibilityRole="button"
          accessibilityState={{ expanded: categoryPickerOpen }}
          onPress={() => setCategoryPickerOpen(true)}
          style={[
            styles.conditionButton,
            { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.conditionButtonLabel, { color: colors.textPrimary }]}>
            {selectedCategoryLabel}
          </Text>
          <AppIcon
            name="chevronRight"
            size={24}
            color={colors.accentStrong}
            style={styles.conditionChevron}
          />
        </Pressable>
      </View>
      <Modal
        animationType="fade"
        onRequestClose={() => setCategoryPickerOpen(false)}
        transparent
        visible={categoryPickerOpen}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close condition filter"
          onPress={() => setCategoryPickerOpen(false)}
          style={styles.pickerBackdrop}
        >
          <Pressable
            accessibilityRole="menu"
            onPress={(event) => event.stopPropagation()}
            style={[
              styles.pickerSheet,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={styles.pickerHeader}>
              <Text style={[styles.pickerTitle, { color: colors.textPrimary }]}>Condition</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close condition filter"
                hitSlop={10}
                onPress={() => setCategoryPickerOpen(false)}
              >
                <Text style={[styles.pickerDone, { color: colors.accentStrong }]}>Done</Text>
              </Pressable>
            </View>
            <ScrollView>
              {[{ value: "", label: "All Conditions" }, ...OPERATIONS_CATEGORIES].map((item) => {
                const selected = category === item.value;
                return (
                  <Pressable
                    accessibilityRole="menuitem"
                    accessibilityState={{ selected }}
                    key={item.value}
                    onPress={() => {
                      setCategory(item.value);
                      setCategoryPickerOpen(false);
                    }}
                    style={[styles.pickerOption, { borderTopColor: colors.border }]}
                  >
                    <Text style={[styles.pickerOptionLabel, { color: colors.textPrimary }]}>
                      {item.label}
                    </Text>
                    {selected ? (
                      <Text style={[styles.pickerCheck, { color: colors.accentStrong }]}>✓</Text>
                    ) : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
      {!history ? (
        <View style={styles.conditionControl}>
          <View style={styles.areaHeader}>
            <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>SOURCE</Text>
            {availableSources.length ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="About official road data"
                onPress={() => {
                  setFullDisclaimerOpen(false);
                  setSourceInfoOpen(true);
                }}
              >
                <Text style={[styles.mapLink, { color: colors.accentStrong }]}>
                  {availableSources.length === 1
                    ? `About ${officialSourceShortLabel(availableSources[0])} ›`
                    : "About Official Sources ›"}
                </Text>
              </Pressable>
            ) : null}
          </View>
          <View style={[styles.feedControl, { backgroundColor: colors.surface }]}>
            {sourceChoices.map(({ value, label }) => (
              <Pressable
                key={value}
                accessibilityLabel={label}
                accessibilityRole="radio"
                accessibilityState={{ selected: source === value }}
                onPress={() => setSource(value)}
                style={[
                  styles.feedOption,
                  styles.sourceFeedOption,
                  source === value ? styles.feedOptionSelected : null,
                  {
                    backgroundColor: source === value ? colors.surfaceElevated : "transparent",
                    flex: value === "drivers" ? 1.35 : 0.88,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.sourceFeedOptionLabel,
                    { color: source === value ? colors.textPrimary : colors.textSecondary },
                  ]}
                >
                  {value === "drivers" ? "Driver\nUpdates" : label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
      <Modal
        animationType="fade"
        onRequestClose={() => {
          if (fullDisclaimerOpen) setFullDisclaimerOpen(false);
          else setSourceInfoOpen(false);
        }}
        transparent
        visible={sourceInfoOpen}
      >
        <View style={styles.pickerBackdrop}>
          <Pressable
            accessibilityLabel="Close official source information"
            accessibilityRole="button"
            onPress={() => {
              setFullDisclaimerOpen(false);
              setSourceInfoOpen(false);
            }}
            style={StyleSheet.absoluteFill}
          />
          <View
            accessibilityRole="summary"
            style={[
              styles.pickerSheet,
              fullDisclaimerOpen && {
                height: Math.max(360, windowHeight - insets.top - insets.bottom - 48),
              },
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            {fullDisclaimerOpen ? (
              <>
                <View style={styles.sourceInfoHeader}>
                  <AppButton
                    size="compact"
                    variant="tertiary"
                    onPress={() => setFullDisclaimerOpen(false)}
                  >
                    ‹ Back
                  </AppButton>
                  <Text
                    style={[
                      styles.pickerTitle,
                      styles.sourceInfoHeaderTitle,
                      { color: colors.textPrimary },
                    ]}
                  >
                    {disclaimerSource === "udot"
                      ? "UDOT Source Notice"
                      : disclaimerSource === "mdt"
                        ? "MDT Source Notice"
                        : "Required CDOT Disclaimer"}
                  </Text>
                </View>
                <ScrollView
                  accessibilityLabel={
                    disclaimerSource === "udot"
                      ? "UDOT source notice"
                      : disclaimerSource === "mdt"
                        ? "MDT source notice"
                        : "CDOT disclaimer"
                  }
                  nestedScrollEnabled
                  showsVerticalScrollIndicator
                  style={styles.legalDisclaimerScroll}
                  contentContainerStyle={styles.legalDisclaimerContent}
                >
                  <Text style={[styles.legalDisclaimerText, { color: colors.textSecondary }]}>
                    {disclaimerSource === "udot"
                      ? UDOT_DISCLAIMER
                      : disclaimerSource === "mdt"
                        ? MDT_DISCLAIMER
                        : COTRIP_DISCLAIMER}
                  </Text>
                </ScrollView>
                <View style={styles.sourceInfoFooter}>
                  {disclaimerSource === "mdt" ? (
                    <>
                      <AppButton
                        size="compact"
                        variant="tertiary"
                        onPress={() => Linking.openURL("https://www.mdt.mt.gov/travinfo/")}
                      >
                        Open Montana 511 ›
                      </AppButton>
                      <AppButton
                        size="compact"
                        variant="tertiary"
                        onPress={() =>
                          Linking.openURL("https://www.mdt.mt.gov/mdt/terms-of-use.aspx")
                        }
                      >
                        MDT Terms of Use ›
                      </AppButton>
                    </>
                  ) : null}
                  <AppButton
                    size="compact"
                    variant="secondary"
                    onPress={() => {
                      setFullDisclaimerOpen(false);
                      setSourceInfoOpen(false);
                    }}
                  >
                    Close
                  </AppButton>
                </View>
              </>
            ) : (
              <View style={styles.sourceInfoContent}>
                <Text style={[styles.pickerTitle, { color: colors.textPrimary }]}>
                  About Official Sources
                </Text>
                <Text style={[styles.sourceInfoLead, { color: colors.textPrimary }]}>
                  {availableSources.map(officialSourceShortLabel).join(" and ")} information applies
                  only to cards labeled with that official source. Driver Updates are reported
                  separately by FreightIQ drivers.
                </Text>
                <Text style={[styles.sourceInfoBody, { color: colors.textSecondary }]}>
                  Official conditions may be delayed or incomplete. Follow posted signs, current
                  closures, and law-enforcement directions.
                </Text>
                {availableSources.includes("cotrip") ? (
                  <AppButton
                    size="compact"
                    variant="secondary"
                    onPress={() => {
                      setDisclaimerSource("cotrip");
                      setFullDisclaimerOpen(true);
                    }}
                  >
                    Read the full required CDOT disclaimer ›
                  </AppButton>
                ) : null}
                {availableSources.includes("udot") ? (
                  <AppButton
                    size="compact"
                    variant="secondary"
                    onPress={() => {
                      setDisclaimerSource("udot");
                      setFullDisclaimerOpen(true);
                    }}
                  >
                    Read the UDOT source notice ›
                  </AppButton>
                ) : null}
                {availableSources.includes("mdt") ? (
                  <AppButton
                    size="compact"
                    variant="secondary"
                    onPress={() => {
                      setDisclaimerSource("mdt");
                      setFullDisclaimerOpen(true);
                    }}
                  >
                    Read the MDT source notice ›
                  </AppButton>
                ) : null}
                <AppButton
                  size="compact"
                  variant="tertiary"
                  onPress={() => setSourceInfoOpen(false)}
                >
                  Close
                </AppButton>
              </View>
            )}
          </View>
        </View>
      </Modal>
      <View style={styles.actions}>
        {canPost ? (
          <AppButton
            size="compact"
            variant="secondary"
            style={[styles.reportButton, { borderColor: colors.accentStrong }]}
            onPress={() => {
              if (!selectedDirectoryItem?.area) {
                Alert.alert("Choose one area", "Select a specific Operations area before posting.");
                setAreaPickerOpen(true);
                return;
              }
              router.push({
                pathname: paths.compose,
                params: { area: selectedDirectoryItem.area.slug },
              } as never);
            }}
          >
            Report a Condition
          </AppButton>
        ) : (
          <View />
        )}
      </View>
      <View
        accessibilityLabel="Operations feed"
        accessibilityRole="radiogroup"
        style={[
          styles.feedControl,
          largeText && styles.stackedControl,
          { backgroundColor: colors.surface },
        ]}
      >
        <Pressable
          accessibilityRole="radio"
          accessibilityState={{ selected: !history }}
          onPress={() => setHistory(false)}
          style={[
            styles.feedOption,
            largeText && styles.stackedOption,
            !history ? styles.feedOptionSelected : null,
            { backgroundColor: !history ? colors.surfaceElevated : "transparent" },
          ]}
        >
          {!history ? (
            <View style={[styles.selectedDot, { backgroundColor: colors.accent }]} />
          ) : null}
          <Text
            style={[
              styles.feedOptionLabel,
              { color: !history ? colors.textPrimary : colors.textSecondary },
            ]}
          >
            Active Conditions
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="radio"
          accessibilityState={{ selected: history }}
          onPress={() => setHistory(true)}
          style={[
            styles.feedOption,
            largeText && styles.stackedOption,
            history ? styles.feedOptionSelected : null,
            { backgroundColor: history ? colors.surfaceElevated : "transparent" },
          ]}
        >
          {history ? (
            <View style={[styles.selectedDot, { backgroundColor: colors.accent }]} />
          ) : null}
          <Text
            style={[
              styles.feedOptionLabel,
              { color: history ? colors.textPrimary : colors.textSecondary },
            ]}
          >
            My Updates
          </Text>
        </Pressable>
      </View>
      {offlineAt ? (
        <Text style={[styles.offline, { color: colors.warning }]}>
          Saved copy · updated {new Date(offlineAt).toLocaleTimeString()}
        </Text>
      ) : null}
      {!history && officialHealthMessage ? (
        <View
          accessibilityRole="alert"
          style={[
            styles.errorBanner,
            { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.errorText, { color: colors.textPrimary }]}>
            {officialHealthMessage}
          </Text>
        </View>
      ) : null}
      {loadError ? (
        <View
          accessibilityRole="alert"
          style={[
            styles.errorBanner,
            largeText && styles.stackedControl,
            { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
          ]}
        >
          <Text
            style={[
              styles.errorText,
              largeText && styles.stackedOption,
              { color: colors.textPrimary },
            ]}
          >
            {loadErrorMessage}
          </Text>
          <AppButton size="compact" variant="secondary" onPress={() => void load()}>
            Try Again
          </AppButton>
        </View>
      ) : null}
    </View>
  );

  return (
    <View
      onLayout={reveal.onLayout}
      style={[styles.screen, { paddingTop: insets.top, backgroundColor: colors.background }]}
    >
      <FlatList
        ref={board}
        onScroll={reveal.onScroll}
        scrollEventThrottle={16}
        onScrollBeginDrag={reveal.cancel}
        style={styles.scroll}
        data={loading ? [] : visibleUpdates}
        extraData={expandedOfficialIds}
        keyExtractor={(item) => item.id}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void load(true);
            }}
          />
        }
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={{ gap: 12 }}>
            {controls}
            <OperationsDrivingAlertControl origin="operations" compact />
            {unreadAlerts.length ? (
              <AppCard contentStyle={{ gap: 10 }}>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                  }}
                >
                  <Text style={[styles.category, { color: colors.textPrimary }]}>
                    Unread Nearby Alerts
                  </Text>
                  {unreadAlerts.length > 1 ? (
                    <AppButton
                      size="compact"
                      variant="tertiary"
                      onPress={() => userId && void markAllDrivingAlertsRead(userId)}
                    >
                      Mark All Read
                    </AppButton>
                  ) : null}
                </View>
                {unreadAlerts.map((alert) => (
                  <Pressable
                    key={`${alert.id}:${alert.alertedAt}`}
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${categoryLabel(alert.category)} nearby alert`}
                    onPress={() =>
                      router.push({
                        pathname: paths.map,
                        params: { alertId: alert.id, area: alert.areaSlug },
                      } as never)
                    }
                    style={{
                      paddingVertical: 8,
                      borderTopWidth: 1,
                      borderTopColor: colors.border,
                    }}
                  >
                    <Text style={{ color: colors.accentStrong, fontWeight: "700" }}>
                      {categoryLabel(alert.category)} · {displayStopName(alert.stopName || alert.areaName)}
                    </Text>
                    <Text style={{ color: colors.textPrimary }}>{alert.message}</Text>
                    <Text style={{ color: colors.textSecondary }}>
                      {new Date(alert.alertedAt).toLocaleTimeString([], {
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </Text>
                  </Pressable>
                ))}
              </AppCard>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator style={styles.loading} color={colors.accent} />
          ) : loadError ? null : (
            <AppCard contentStyle={styles.emptyCard}>
              <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>
                {history ? "No updates yet" : officialLoadError && source !== "drivers" ? "Official conditions unavailable" : "No matching reports"}
              </Text>
              <Text style={[styles.emptyBody, { color: colors.textSecondary }]}>
                {history
                  ? "You haven’t posted an update in the last seven days."
                  : source !== "drivers" && officialLoadError
                    ? "Official road data could not be loaded. Pull down to try again."
                    : "No reports match the selected area and filters."}
              </Text>
            </AppCard>
          )
        }
        renderItem={({ item }) =>
          "source" in item ? (
            <AppCard contentStyle={styles.card} onLayout={(event) => reveal.layout(item.id, event)}>
              <View style={styles.meta}>
                <Text style={[styles.category, { color: colors.accentStrong }]}>
                  {officialSourceLabel(item.source)}
                </Text>
                <Text style={{ color: colors.textSecondary }}>{categoryLabel(item.category)}</Text>
              </View>
              {item.route_name ? (
                <Text style={[styles.category, { color: colors.textPrimary }]}>
                  {item.route_name}
                </Text>
              ) : null}
              <Text
                numberOfLines={expandedOfficialIds.has(item.id) ? undefined : 2}
                style={[styles.message, { color: colors.textPrimary }]}
              >
                {item.message}
              </Text>
              {item.clears_at ? (
                <Text style={{ color: colors.textSecondary }}>
                  Expected clear {new Date(item.clears_at).toLocaleString()}
                </Text>
              ) : null}
              {expandedOfficialIds.has(item.id) ? (
                <>
                  {item.direction ? (
                    <Text style={{ color: colors.textSecondary }}>Direction: {item.direction}</Text>
                  ) : null}
                  {item.starts_at ? (
                    <Text style={{ color: colors.textSecondary }}>
                      Starts {new Date(item.starts_at).toLocaleString()}
                    </Text>
                  ) : null}
                  {item.severity ? (
                    <Text style={{ color: colors.textSecondary }}>Severity: {item.severity}</Text>
                  ) : null}
                  {officialDetailText(item.lane_impacts) ? (
                    <Text style={{ color: colors.textSecondary }}>
                      Lane impacts: {officialDetailText(item.lane_impacts)}
                    </Text>
                  ) : null}
                  {officialDetailText(item.restrictions) ? (
                    <Text style={{ color: colors.textSecondary }}>
                      Restrictions: {officialDetailText(item.restrictions)}
                    </Text>
                  ) : null}
                  {item.feed_type === "planned_events" && officialDetailText(item.schedule) ? (
                    <Text style={{ color: colors.textSecondary }}>
                      Schedule: {officialDetailText(item.schedule)}
                    </Text>
                  ) : null}
                  <Text style={[styles.byline, { color: colors.textSecondary }]}>
                    Source updated{" "}
                    {new Date(item.source_updated_at || item.last_seen_at).toLocaleString()}
                  </Text>
                </>
              ) : null}
              <View style={styles.cardActions}>
                <AppButton
                  accessibilityHint={`${expandedOfficialIds.has(item.id) ? "Collapses" : "Expands"} the complete ${officialSourceLabel(item.source)} condition`}
                  accessibilityState={{ expanded: expandedOfficialIds.has(item.id) }}
                  size="compact"
                  variant="tertiary"
                  onPress={() => {
                    reveal.toggle(item.id, expandedOfficialIds.has(item.id));
                    setExpandedOfficialIds((current) => {
                      const next = new Set(current);
                      if (next.has(item.id)) next.delete(item.id);
                      else next.add(item.id);
                      return next;
                    });
                  }}
                >
                  {expandedOfficialIds.has(item.id) ? "Hide Details" : "Show Details"}
                </AppButton>
                <AppButton
                  size="compact"
                  variant="secondary"
                  onPress={() =>
                    router.push({
                      pathname: paths.map,
                      params: { area, officialId: item.id },
                    } as never)
                  }
                >
                  View Map
                </AppButton>
              </View>
            </AppCard>
          ) : (
            <AppCard contentStyle={styles.card}>
              <View style={styles.meta}>
                <Text style={[styles.category, { color: colors.accentStrong }]}>
                  {categoryLabel(item.category)}
                </Text>
                <Text style={{ color: colors.textSecondary }}>{item.area_name}</Text>
              </View>
              <Text style={[styles.message, { color: colors.textPrimary }]}>{item.message}</Text>
              {item.stop_id ? (
                <Text style={{ color: colors.textSecondary }}>
                  {displayStopName(item.stop_name || "Attached stop")}
                  {item.stop_address ? ` · ${operationsDisplayAddress(item.stop_address)}` : ""}
                </Text>
              ) : null}
              <Text style={[styles.byline, { color: colors.textSecondary }]}>
                {item.username} · Founding Driver ·{" "}
                {new Date(item.created_at).toLocaleTimeString([], {
                  hour: "numeric",
                  minute: "2-digit",
                })}
                {item.edited ? " · Edited" : ""}
                {lifecycleLabel(item) ? ` · ${lifecycleLabel(item)}` : ""}
              </Text>
              {item.status === "removed" && item.moderation_reason ? (
                <Text style={{ color: colors.warning }}>{item.moderation_reason}</Text>
              ) : null}
              {item.last_confirmed_at ? (
                <Text style={[styles.confirmed, { color: colors.success }]}>
                  ✓ {confirmationLabel(item.last_confirmed_at)}
                </Text>
              ) : null}
              <View style={styles.cardActions}>
                {item.is_author ? (
                  <>
                    <AppButton
                      size="compact"
                      variant="secondary"
                      onPress={() =>
                        router.push({
                          pathname: paths.compose,
                          params: { editId: item.id },
                        } as never)
                      }
                    >
                      Edit
                    </AppButton>
                    <AppButton size="compact" variant="tertiary" onPress={() => resolve(item.id)}>
                      Resolve
                    </AppButton>
                  </>
                ) : (
                  <>
                    <Text style={{ color: colors.textSecondary }}>Still there?</Text>
                    <AppButton
                      size="compact"
                      variant="secondary"
                      onPress={() => void confirm(item.id, "yes")}
                    >
                      Yes
                    </AppButton>
                    <AppButton
                      size="compact"
                      variant="secondary"
                      onPress={() => void confirm(item.id, "no")}
                    >
                      No
                    </AppButton>
                    <AppButton
                      size="compact"
                      variant="tertiary"
                      onPress={() =>
                        router.push({
                          pathname: paths.reportContent,
                          params: {
                            subjectType: "operations_update",
                            subjectId: item.id,
                            ownerId: item.author_user_id,
                            ownerName: item.username,
                          },
                        } as never)
                      }
                    >
                      Report
                    </AppButton>
                  </>
                )}
              </View>
            </AppCard>
          )
        }
      />
    </View>
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { flex: 1 },
  controls: { marginHorizontal: -20 },
  loading: { marginVertical: 24 },
  header: {
    alignItems: "flex-start",
    flexDirection: "row",
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 8,
  },
  navigationBack: { alignSelf: "flex-start", marginHorizontal: 20, minHeight: 44, justifyContent: "center" },
  back: { fontSize: 17, fontWeight: "700" },
  titleBlock: { flex: 1, minWidth: 0, gap: 4 },
  title: { fontSize: 34, fontWeight: "800", letterSpacing: -0.8, width: "100%" },
  largeTextTitle: { fontSize: 22 },
  stackedHeader: { flexDirection: "column", alignItems: "flex-start" },
  stackedControl: { flexDirection: "column", alignItems: "stretch" },
  stackedOption: { flex: 0 },
  subtitle: { fontSize: 15, width: "100%", flexShrink: 1 },
  sectionLabel: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.8,
  },
  areaHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
  },
  mapLinkTarget: { minHeight: 44, justifyContent: "center" },
  mapLink: { fontSize: 15, fontWeight: "700" },
  areaControl: {
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
  conditionControl: {
    gap: 7,
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
  conditionButton: {
    minHeight: 44,
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "center",
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  conditionButtonLabel: { flex: 1, fontSize: 15, fontWeight: "700" },
  conditionChevron: { transform: [{ rotate: "90deg" }], alignSelf: "center" },
  pickerBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.55)",
    justifyContent: "flex-end",
    padding: 12,
  },
  pickerSheet: {
    maxHeight: "85%",
    borderRadius: 20,
    borderWidth: 1,
    overflow: "hidden",
    paddingBottom: 8,
  },
  pickerHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: 54,
    paddingHorizontal: 18,
    paddingVertical: 10,
    flexWrap: "wrap",
    gap: 8,
  },
  pickerTitle: { fontSize: 20, fontWeight: "800" },
  pickerBack: { fontSize: 16, fontWeight: "700" },
  pickerDone: { fontSize: 16, fontWeight: "700" },
  sourceInfoContent: { gap: 16, padding: 20 },
  sourceInfoLead: { fontSize: 17, fontWeight: "700", lineHeight: 25 },
  sourceInfoBody: { fontSize: 16, lineHeight: 24 },
  sourceInfoHeader: {
    alignItems: "center",
    flexDirection: "row",
    minHeight: 58,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  sourceInfoHeaderTitle: { flex: 1, paddingRight: 70, textAlign: "center" },
  legalDisclaimerScroll: { flex: 1 },
  legalDisclaimerContent: { paddingHorizontal: 20, paddingBottom: 24 },
  legalDisclaimerText: { fontSize: 16, lineHeight: 25 },
  sourceInfoFooter: { paddingHorizontal: 20, paddingBottom: 12 },
  pickerOption: {
    alignItems: "center",
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    minHeight: 52,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  pickerOptionLabel: { flex: 1, fontSize: 16, fontWeight: "600" },
  pickerOptionCopy: { flex: 1, gap: 2 },
  pickerOptionHint: { fontSize: 13 },
  pickerSectionLabel: {
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 0.8,
    paddingHorizontal: 20,
    paddingBottom: 8,
    paddingTop: 18,
  },
  pickerCheck: { fontSize: 18, fontWeight: "800" },
  actions: {
    paddingHorizontal: 20,
  },
  reportButton: { alignSelf: "center", borderRadius: 24, maxWidth: "100%" },
  feedControl: {
    flexDirection: "row",
    marginHorizontal: 20,
    marginTop: 8,
    marginBottom: 4,
    padding: 3,
    borderRadius: 12,
  },
  feedOption: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: 10,
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 7,
    borderRadius: 9,
  },
  sourceFeedOption: { paddingHorizontal: 4 },
  sourceFeedOptionLabel: { flexShrink: 1, fontWeight: "700", textAlign: "center" },
  selectedDot: { width: 7, height: 7, borderRadius: 4 },
  feedOptionSelected: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.16,
    shadowRadius: 3,
    elevation: 2,
  },
  feedOptionLabel: { fontSize: 15, fontWeight: "700", flexShrink: 1, textAlign: "center" },
  offline: { paddingHorizontal: 16, paddingBottom: 4 },
  errorBanner: {
    marginHorizontal: 20,
    marginTop: 8,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  errorText: { flex: 1, fontSize: 15, fontWeight: "600" },
  list: { paddingHorizontal: 20, gap: 12, paddingBottom: 40 },
  card: { gap: 10 },
  meta: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  category: { fontWeight: "800" },
  message: { fontSize: 17, lineHeight: 24 },
  byline: { fontSize: 13 },
  confirmed: { fontSize: 14, fontWeight: "700" },
  cardActions: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  emptyCard: { alignItems: "center", paddingVertical: 30, paddingHorizontal: 22, gap: 8 },
  emptyTitle: { fontSize: 20, fontWeight: "800" },
  emptyBody: { textAlign: "center", fontSize: 15, lineHeight: 21 },
});
