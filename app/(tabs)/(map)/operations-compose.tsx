import { TextInput } from "@/components/ui/text-input";
import { displayStopName } from "@/utils/address-display";
import { operationsScreenPaths } from "@/utils/operations-screen-paths";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useLocalSearchParams, usePathname, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Location from "expo-location";
import { OperationsAreaPicker } from "@/components/operations-area-picker";
import { AppButton } from "@/components/ui/app-button";
import { AppIcon } from "@/components/ui/app-icon";
import { AppCard } from "@/components/ui/app-card";
import { useAppTheme } from "@/context/theme-context";
import {
  OPERATIONS_CATEGORIES,
  categoryLabel,
  operationsDisplayAddress,
  endOfLocalDay,
  expirationAfterHours,
  QUICK_OPERATIONS_REPORTS,
  readOperationsDraft,
  validateOperationsDraft,
  writeOperationsDraft,
  type OperationsDraft,
} from "@/utils/operations-board";
import {
  readOperationsAreaDirectory,
  readRecentOperationsAreas,
  rememberRecentOperationsArea,
  findNearbyOperationsArea,
  directorySelection,
  type OperationsAreaDirectory,
  type OperationsDirectoryArea,
} from "@/utils/operations-area-directory";
import { supabase } from "@/utils/supabase";
import { streetTypeSearch } from "@/utils/saved-stop-address";
import { searchSavedStops } from "@/utils/saved-stop-search";
import { refreshCurrentDrivingSnapshot } from "@/utils/operations-driving-alerts";

const expirationOptions = [
  { value: "2h", label: "2 hours", expires: () => expirationAfterHours(2) },
  { value: "4h", label: "4 hours", expires: () => expirationAfterHours(4) },
  { value: "today", label: "End of today", expires: endOfLocalDay },
] as const;
type StopResult = {
  id: string;
  name: string;
  address: string | null;
  lat: number;
  lng: number;
};

function formatExpiration(value: string) {
  const expiration = new Date(value);
  const today = new Date();
  const sameDay =
    expiration.getFullYear() === today.getFullYear() &&
    expiration.getMonth() === today.getMonth() &&
    expiration.getDate() === today.getDate();
  const time = expiration.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return sameDay
    ? `Expires today at ${time}`
    : `Expires ${expiration.toLocaleDateString([], { month: "short", day: "numeric" })} at ${time}`;
}
export default function OperationsComposeScreen() {
  const router = useRouter();
  const paths = operationsScreenPaths(usePathname());
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();
  const { fontScale } = useWindowDimensions();
  const usesAccessibilityLayout = fontScale >= 1.5;
  const params = useLocalSearchParams<{
    area?: string;
    editId?: string;
    quickDraft?: string;
    quickReport?: string;
    reportScrollY?: string;
    latitude?: string;
    longitude?: string;
  }>();
  const quickDraft = paths.overNavigation && params.quickDraft === "1" && !params.editId;
  const quickReport = quickDraft ? QUICK_OPERATIONS_REPORTS.find((report) => report.id === params.quickReport) : undefined;
  const [userId, setUserId] = useState("");
  const [areaSlug, setAreaSlug] = useState(params.area || "");
  const [postingAreas, setPostingAreas] = useState<OperationsDirectoryArea[]>([]);
  const [areaPickerOpen, setAreaPickerOpen] = useState(false);
  const [directory, setDirectory] = useState<OperationsAreaDirectory | null>(null);
  const [areaPickerView, setAreaPickerView] = useState<"root" | "states" | `state:${string}`>("root");
  const [recentAreaIds, setRecentAreaIds] = useState<string[]>([]);
  const [locatingArea, setLocatingArea] = useState(false);
  const closeAreaPicker = () => { setAreaPickerOpen(false); setAreaPickerView("root"); };
  const recentAreas = recentAreaIds.flatMap((scopeId) => {
    const item = directorySelection(directory, scopeId);
    return item?.area ? [{ scopeId, label: item.label }] : [];
  });
  const chooseArea = async (scopeId: string) => {
    const selected = postingAreas.find((item) => item.scope_id === scopeId);
    if (!selected) return;
    if (selected.slug !== areaSlug) updateStopSearch("");
    setAreaSlug(selected.slug);
    if (userId) {
      try { setRecentAreaIds(await rememberRecentOperationsArea(userId, scopeId)); }
      catch { /* Recent history must not prevent choosing a posting area. */ }
    }
  };
  const chooseNearbyArea = async () => {
    if (!directory || locatingArea) return;
    setLocatingArea(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        Alert.alert("Location unavailable", "Allow location access to find a nearby Operations area, or browse by state.");
        return;
      }
      const current = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const nearby = findNearbyOperationsArea(directory, current.coords.latitude, current.coords.longitude);
      if (!nearby) {
        Alert.alert("No supported area nearby", "FreightIQ does not have an Operations area near your current location yet. You can still browse by state.");
        return;
      }
      await chooseArea(nearby.scope_id);
      closeAreaPicker();
    } catch {
      Alert.alert("Location unavailable", "FreightIQ could not determine your current location. Browse by state instead.");
    } finally { setLocatingArea(false); }
  };
  useEffect(() => {
    let current = true;
    setRecentAreaIds([]);
    if (userId) void readRecentOperationsAreas(userId).then((ids) => {
      if (current) setRecentAreaIds(ids);
    }).catch(() => {});
    return () => { current = false; };
  }, [userId, areaPickerOpen]);
  const [category, setCategory] = useState<OperationsDraft["category"]>(quickReport?.category ?? "");
  const [message, setMessage] = useState<string>(quickReport?.message ?? "");
  const [expiresAt, setExpiresAt] = useState(endOfLocalDay());
  const [expirationChoice, setExpirationChoice] = useState<NonNullable<OperationsDraft["expirationChoice"]>>("today");
  const [latitude, setLatitude] = useState<number | undefined>(
    params.latitude ? Number(params.latitude) : undefined,
  );
  const [longitude, setLongitude] = useState<number | undefined>(
    params.longitude ? Number(params.longitude) : undefined,
  );
  const [stopId, setStopId] = useState<string | undefined>();
  const [stopName, setStopName] = useState<string | undefined>();
  const [stopAddress, setStopAddress] = useState<string | undefined>();
  const [stopSearch, setStopSearch] = useState("");
  const stopQuery = streetTypeSearch(stopSearch);
  const [stopResults, setStopResults] = useState<StopResult[] | null>(null);
  const [searchingStops, setSearchingStops] = useState(false);
  const activeSearch = useRef<AbortController | null>(null);
  useEffect(() => () => activeSearch.current?.abort(), []);
  const updateStopSearch = (value: string) => {
    activeSearch.current?.abort();
    activeSearch.current = null;
    setStopSearch(value);
    setStopResults(null);
    setSearchingStops(false);
  };
  const removeAttachment = () => {
    setStopId(undefined);
    setStopName(undefined);
    setStopAddress(undefined);
    setLatitude(undefined);
    setLongitude(undefined);
  };
  const [reviewing, setReviewing] = useState(false);
  const [hasSimilarUpdate, setHasSimilarUpdate] = useState(false);
  const [checkingDuplicates, setCheckingDuplicates] = useState(false);
  const duplicateCheckBusy = useRef(false);
  const duplicateCheckMounted = useRef(true);
  useEffect(() => {
    let active = true;
    void readOperationsAreaDirectory().then((result) => {
      if (!active || !result.data) return;
      const areaDirectory = result.data;
      const areas = areaDirectory.groups.flatMap((group) => group.areas);
      setDirectory(areaDirectory);
      setPostingAreas(areas);
      if (!params.editId && !quickDraft) setAreaSlug((current) => current || areas[0]?.slug || "");
      if (quickReport && !params.area) {
        void (async () => {
          const recent = await Location.getLastKnownPositionAsync({ maxAge: 30_000, requiredAccuracy: 150 });
          if (recent) return recent;
          const permission = await Location.getForegroundPermissionsAsync();
          return permission.granted ? Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }) : null;
        })().then((position) => {
          if (!active || !position) return;
          const nearby = findNearbyOperationsArea(areaDirectory, position.coords.latitude, position.coords.longitude);
          if (nearby) setAreaSlug((current) => current || nearby.slug);
        }).catch(() => undefined);
      }
    });
    return () => {
      active = false;
    };
  }, [params.area, params.editId, quickDraft, quickReport]);
  useEffect(() => {
    duplicateCheckMounted.current = true;
    return () => {
      duplicateCheckMounted.current = false;
    };
  }, []);
  const [saving, setSaving] = useState(false);
  const [draftReady, setDraftReady] = useState(false);
  const [editLoadError, setEditLoadError] = useState<string | null>(null);
  const [editLoadAttempt, setEditLoadAttempt] = useState(0);
  const [loadedEditId, setLoadedEditId] = useState<string | null>(null);
  const loadedEditRef = useRef<{ id: string; userId: string } | null>(null);
  const [messageFocused, setMessageFocused] = useState(false);
  const scrollViewRef = useRef<ScrollView>(null);
  const [initialOffset] = useState(() => {
    const y = Number(params.reportScrollY);
    return { x: 0, y: Number.isFinite(y) && y > 0 ? y : 0 };
  });
  const reportScrollY = useRef(initialOffset.y);
  const restoringScroll = useRef(initialOffset.y > 0);
  const messageFieldYRef = useRef(0);
  const stopSearchYRef = useRef(0);
  const focusedFieldRef = useRef<"message" | "search" | null>(null);
  const [searchFocused, setSearchFocused] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const revealFocusedField = () => {
    const field = focusedFieldRef.current;
    if (!field) return;
    scrollViewRef.current?.scrollTo({
      y: Math.max(
        0,
        (field === "message" ? messageFieldYRef.current : stopSearchYRef.current) - 16,
      ),
      animated: true,
    });
  };
  useEffect(() => {
    const shown = Keyboard.addListener("keyboardDidShow", (event) => {
      setKeyboardHeight(event.endCoordinates.height);
      requestAnimationFrame(revealFocusedField);
    });
    const hidden = Keyboard.addListener("keyboardDidHide", () => setKeyboardHeight(0));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  useEffect(() => {
    const editId = params.editId;
    if (!editId) return;
    let active = true;
    let ownerId: string | undefined;
    let observedAuthId: string | undefined;
    loadedEditRef.current = null;
    setLoadedEditId(null);
    setDraftReady(false);
    setEditLoadError(null);
    setReviewing(false);
    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      observedAuthId = session?.user.id ?? "";
      if (ownerId !== undefined && observedAuthId !== ownerId) {
        active = false;
        loadedEditRef.current = null;
        setLoadedEditId(null);
        setDraftReady(false);
        setUserId("");
        setEditLoadError("Your signed-in account changed. Try again to load this update.");
      }
    });
    void (async () => {
      try {
        const auth = await supabase.auth.getUser();
        if (!active) return;
        ownerId = auth.data.user?.id ?? "";
        if (auth.error || !ownerId || (observedAuthId !== undefined && observedAuthId !== ownerId))
          throw new Error("Authentication unavailable");
        const { data: current, error } = await supabase.rpc("get_owned_operations_editor_v1", {
          p_update_id: editId,
        });
        if (!active) return;
        if (error) throw error;
        if (current === null) {
          setEditLoadError("This update is no longer available to edit with this account.");
          return;
        }
        if (
          !current ||
          current.id !== editId ||
          typeof current.area_slug !== "string" ||
          !OPERATIONS_CATEGORIES.some((item) => item.value === current.category) ||
          typeof current.message !== "string" ||
          typeof current.expires_at !== "string" ||
          !Number.isFinite(Date.parse(current.expires_at)) ||
          !(current.stop_id === null || typeof current.stop_id === "string") ||
          !(
            (current.latitude === null && current.longitude === null) ||
            (typeof current.latitude === "number" &&
              Number.isFinite(current.latitude) &&
              Math.abs(current.latitude) <= 90 &&
              typeof current.longitude === "number" &&
              Number.isFinite(current.longitude) &&
              Math.abs(current.longitude) <= 180)
          )
        )
          throw new Error("Invalid editor response");
        setUserId(ownerId);
        setAreaSlug(current.area_slug);
        setCategory(current.category);
        setMessage(current.message);
        setExpiresAt(current.expires_at);
        setExpirationChoice("custom");
        setLatitude(current.latitude ?? undefined);
        setLongitude(current.longitude ?? undefined);
        setStopId(current.stop_id ?? undefined);
        setStopName(undefined);
        setStopAddress(undefined);
        loadedEditRef.current = { id: editId, userId: ownerId };
        setLoadedEditId(editId);
        setDraftReady(true);
      } catch {
        if (active)
          setEditLoadError("Could not load your update. Check your connection and try again.");
      }
    })();
    return () => {
      active = false;
      loadedEditRef.current = null;
      subscription.subscription.unsubscribe();
    };
  }, [params.editId, editLoadAttempt]);
  useEffect(() => {
    if (params.editId) return;
    let active = true;
    void supabase.auth.getUser().then(async ({ data }) => {
      if (!active) return;
      const id = data.user?.id ?? "";
      setUserId(id);
      if (id) {
        const draft = quickReport ? null : await readOperationsDraft(id, quickDraft);
        if (!active) return;
        if (draft) {
          setAreaSlug(params.area || draft.areaSlug);
          setCategory(draft.category);
          setMessage(draft.message);
          setExpiresAt(draft.expiresAt);
          setExpirationChoice(draft.expirationChoice ?? "custom");
          setLatitude(params.latitude ? Number(params.latitude) : draft.latitude);
          setLongitude(params.longitude ? Number(params.longitude) : draft.longitude);
          setStopId(params.latitude ? undefined : draft.stopId);
          setStopName(params.latitude ? undefined : draft.stopName);
          setStopAddress(params.latitude ? undefined : draft.stopAddress);
        }
      }
      setDraftReady(true);
    });
    return () => {
      active = false;
    };
  }, [params.area, params.editId, params.latitude, params.longitude, quickDraft, quickReport]);
  const draft = useMemo<OperationsDraft>(
    () => ({
      areaSlug,
      category,
      message,
      expiresAt,
      expirationChoice,
      latitude,
      longitude,
      stopId,
      stopName,
      stopAddress,
    }),
    [areaSlug, category, message, expiresAt, expirationChoice, latitude, longitude, stopId, stopName, stopAddress],
  );
  const latestDraft = useRef(draft);
  useEffect(() => {
    latestDraft.current = draft;
  }, [draft]);
  useEffect(() => {
    if (draftReady && userId && !params.editId) void writeOperationsDraft(userId, draft, quickDraft);
  }, [draft, draftReady, params.editId, quickDraft, userId]);
  const selectedCategory = OPERATIONS_CATEGORIES.find((item) => item.value === category);
  const locationRequired =
    selectedCategory?.pinRequired || ["delivery_access", "customer_notice"].includes(category);
  const openLocationPicker = async () => {
    const scrollY = Math.max(0, reportScrollY.current);
    Keyboard.dismiss();
    if (userId) await writeOperationsDraft(userId, draft, quickDraft);
    router.replace({
      pathname: paths.map,
      params: {
        area: areaSlug,
        pickLocation: "true",
        reportScrollY: String(scrollY),
        ...(quickDraft ? { quickDraft: "1" } : {}),
      },
    } as never);
  };
  const searchStops = async () => {
    const query = stopSearch.trim();
    if (query.length < 3) {
      Alert.alert("Search FreightIQ stops", "Enter at least three characters.");
      return;
    }
    Keyboard.dismiss();
    const center = postingAreas.find((item) => item.slug === areaSlug) ?? postingAreas[0];
    if (!center) {
      Alert.alert("Areas unavailable", "Wait for the Operations areas to load, then try again.");
      return;
    }
    activeSearch.current?.abort();
    const controller = new AbortController();
    activeSearch.current = controller;
    setSearchingStops(true);
    setStopResults(null);
    try {
      const data = await searchSavedStops<StopResult>({
        p_search_text: query,
        p_center_lat: center.latitude,
        p_center_lng: center.longitude,
        p_radius_meters: 80467.2,
        p_result_limit: 8,
      }, controller.signal);
      if (!controller.signal.aborted) setStopResults(data);
    } catch (error) {
      if (controller.signal.aborted) return;
      Alert.alert(
        "Could not search stops",
        error instanceof Error ? error.message : "Please try again.",
      );
    } finally {
      if (!controller.signal.aborted) {
        activeSearch.current = null;
        setSearchingStops(false);
      }
    }
  };
  const prepareReview = async () => {
    if (duplicateCheckBusy.current || !userId) return;
    const validation = validateOperationsDraft(draft);
    if (validation) {
      Alert.alert("Check your update", validation);
      return;
    }
    duplicateCheckBusy.current = true;
    setCheckingDuplicates(true);
    try {
      const { data, error } = await supabase.rpc("has_similar_operations_update_v1", {
        p_area_slug: areaSlug,
        p_category: category,
        p_stop_id: stopId ?? null,
        p_latitude: latitude ?? null,
        p_longitude: longitude ?? null,
      });
      const { data: auth } = await supabase.auth.getSession();
      if (
        !duplicateCheckMounted.current ||
        auth.session?.user.id !== userId ||
        latestDraft.current !== draft
      )
        return;
      if (error || typeof data !== "boolean") throw new Error("Duplicate check unavailable");
      setHasSimilarUpdate(data);
      Keyboard.dismiss();
      setReviewing(true);
    } catch {
      if (duplicateCheckMounted.current)
        Alert.alert(
          "Could not check active updates",
          "Your draft is still here. Reconnect and try again before posting.",
        );
    } finally {
      duplicateCheckBusy.current = false;
      if (duplicateCheckMounted.current) setCheckingDuplicates(false);
    }
  };
  const submit = async () => {
    if (
      params.editId &&
      (!draftReady ||
        loadedEditRef.current?.id !== params.editId ||
        loadedEditRef.current.userId !== userId)
    )
      return;
    const validation = validateOperationsDraft(draft);
    if (validation) {
      Alert.alert("Check your update", validation);
      return;
    }
    setSaving(true);
    const result = params.editId
      ? await supabase.rpc("edit_operations_update", {
          p_update_id: params.editId,
          p_category: category,
          p_message: message.trim(),
          p_expires_at: expiresAt,
        })
      : await supabase.rpc("create_operations_update", {
          p_area_slug: areaSlug,
          p_category: category,
          p_message: message.trim(),
          p_expires_at: expiresAt,
          p_stop_id: stopId ?? null,
          p_latitude: latitude ?? null,
          p_longitude: longitude ?? null,
        });
    setSaving(false);
    if (result.error) {
      Alert.alert("Could not save update", result.error.message);
      return;
    }
    if (userId) await writeOperationsDraft(userId, null, quickDraft);
    void refreshCurrentDrivingSnapshot();
    if (paths.overNavigation) router.back();
    else router.replace({ pathname: paths.board, params: { area: areaSlug } } as never);
  };
  const outline = [styles.action, { borderColor: colors.accentStrong }];
  const chosen = { backgroundColor: colors.accentMuted, borderColor: colors.accentStrong };
  const selectedArea = postingAreas.find((item) => item.slug === areaSlug);
  if (params.editId && (!draftReady || loadedEditId !== params.editId)) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top, backgroundColor: colors.background }]}>
        <View style={styles.content}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>Edit Update</Text>
          <Text accessibilityLiveRegion="polite" style={{ color: colors.textSecondary }}>
            {editLoadError ?? "Loading your update…"}
          </Text>
          {editLoadError ? (
            <AppButton size="compact" style={styles.action} onPress={() => setEditLoadAttempt((attempt) => attempt + 1)}>
              Try Again
            </AppButton>
          ) : null}
          <AppButton
            variant="tertiary"
            size="compact"
            style={styles.action}
            onPress={() => router.replace(paths.board as never)}
          >
            Back to Operations
          </AppButton>
        </View>
      </View>
    );
  }
  if (reviewing && !params.editId) {
    const areaName = postingAreas.find((item) => item.slug === areaSlug)?.display_name ?? areaSlug;
    return (
      <View style={[styles.screen, { paddingTop: insets.top, backgroundColor: colors.background }]}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>Review Update</Text>
          {hasSimilarUpdate ? (
            <AppCard contentStyle={styles.reviewCard}>
              <Text style={[styles.reviewHeading, { color: colors.warning }]}>
                Possibly already reported
              </Text>
              <Text style={{ color: colors.textSecondary }}>
                A similar {categoryLabel(category).toLowerCase()} update is active. Review the board
                before posting another.
              </Text>
              <AppButton
                variant="tertiary"
                size="compact"
                style={styles.action}
                onPress={() =>
                  router.replace({
                    pathname: paths.board,
                    params: { area: areaSlug },
                  } as never)
                }
              >
                View Active Updates
              </AppButton>
            </AppCard>
          ) : null}
          <AppCard contentStyle={styles.reviewCard}>
            <Text style={[styles.reviewHeading, { color: colors.accentStrong }]}>
              {categoryLabel(category)}
            </Text>
            <Text style={[styles.reviewMessage, { color: colors.textPrimary }]}>
              {message.trim()}
            </Text>
            <Text style={{ color: colors.textSecondary }}>{areaName}</Text>
            <Text style={{ color: colors.textSecondary }}>
              {stopName
                ? `${displayStopName(stopName)}${stopAddress ? ` · ${operationsDisplayAddress(stopAddress)}` : ""}`
                : latitude != null
                  ? "Map location selected"
                  : "Area-wide update"}
            </Text>
            <Text style={{ color: colors.textSecondary }}>{formatExpiration(expiresAt)}</Text>
          </AppCard>
          <View style={[styles.footer, usesAccessibilityLayout && styles.stackedFooter]}>
            <AppButton variant="secondary" size="compact" style={outline} onPress={() => setReviewing(false)}>
              Edit
            </AppButton>
            <AppButton size="compact" style={styles.action} loading={saving} onPress={() => void submit()}>
              {hasSimilarUpdate ? "Post Anyway" : "Post Update"}
            </AppButton>
          </View>
        </ScrollView>
      </View>
    );
  }
  return (
    <View style={[styles.screen, { paddingTop: insets.top, backgroundColor: colors.background }]}>
      <View style={[styles.formHeader, { borderBottomColor: colors.border }]}>
        <Text accessibilityRole="header" style={[styles.title, styles.formTitle, { color: colors.textPrimary }]}>
          {params.editId ? "Edit Update" : "Post Update"}
        </Text>
        <AppButton variant="tertiary" size="compact" style={styles.action} onPress={() => router.back()}>
          Cancel
        </AppButton>
      </View>
      <ScrollView
        ref={scrollViewRef}
        contentOffset={initialOffset}
        scrollEventThrottle={16}
        onScroll={({ nativeEvent }) => {
          reportScrollY.current = nativeEvent.contentOffset.y;
          if (Math.abs(reportScrollY.current - initialOffset.y) < 1) restoringScroll.current = false;
        }}
        onTouchStart={() => { restoringScroll.current = false; }}
        onContentSizeChange={() => {
          // The restored draft can change the form height after the first layout.
          if (restoringScroll.current && !focusedFieldRef.current) {
            scrollViewRef.current?.scrollTo({ ...initialOffset, animated: false });
          } else {
            revealFocusedField();
          }
        }}
        automaticallyAdjustKeyboardInsets={Platform.OS === "ios"}
        contentContainerStyle={[styles.content, { paddingBottom: 48 + keyboardHeight }]}
        keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
        keyboardShouldPersistTaps="handled"
      >
        {!params.editId ? (
          <>
            <Text style={[styles.label, { color: colors.textPrimary }]}>Reporting Area</Text>
            <AppButton
              accessibilityLabel={`Reporting area, ${selectedArea?.display_name ?? "Choose area"}`}
              accessibilityState={{ expanded: areaPickerOpen }}
              disabled={!postingAreas.length}
              size="compact"
              style={outline}
              variant="secondary"
              onPress={() => {
                Keyboard.dismiss();
                setAreaPickerView("root");
                setAreaPickerOpen(true);
              }}
            >
              <Text style={[styles.actionLabel, { color: postingAreas.length ? colors.textPrimary : colors.disabled }]}>
                {selectedArea ? `${selectedArea.state_code} · ${selectedArea.display_name} ›` : "Choose area ›"}
              </Text>
            </AppButton>
            <Text style={[styles.areaHint, { color: colors.textSecondary }]}>
              Tap to change reporting area.
            </Text>
            <OperationsAreaPicker
              {...{ areaPickerOpen, areaPickerView, setAreaPickerView, closeAreaPicker,
                directory, recentAreas, locatingArea, chooseNearbyArea, chooseArea }}
              area={selectedArea?.scope_id ?? ""}
            />
          </>
        ) : null}
        <Text style={[styles.label, { color: colors.textPrimary }]}>Category</Text>
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel="Category"
          style={[styles.categories, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}
        >
          {OPERATIONS_CATEGORIES.map((item, index) => {
            const checked = category === item.value;
            const disabled = Boolean(params.editId) && latitude == null &&
              (item.pinRequired || ["delivery_access", "customer_notice"].includes(item.value));
            return (
              <Pressable
                key={item.value}
                accessibilityRole="radio"
                accessibilityLabel={item.label}
                accessibilityState={{ checked, disabled }}
                disabled={disabled}
                onPress={() => setCategory(item.value)}
                style={({ pressed }) => [
                  styles.categoryRow,
                  index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
                  (checked || pressed) && { backgroundColor: colors.accentMuted },
                ]}
              >
                <Text style={[styles.categoryLabel, { color: disabled ? colors.disabled : colors.textPrimary }]}>
                  {item.label}
                </Text>
                <View style={[styles.radio, { borderColor: checked ? colors.accentStrong : colors.disabled }]}>
                  {checked ? <View style={[styles.radioDot, { backgroundColor: colors.accentStrong }]} /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
        <View
          onLayout={(event) => {
            messageFieldYRef.current = event.nativeEvent.layout.y;
          }}
          style={styles.messageField}
        >
          <Text style={[styles.label, { color: colors.textPrimary }]}>
            What should drivers know?
          </Text>
          <TextInput
            accessibilityLabel="Condition details"
            multiline
            maxLength={280}
            value={message}
            onBlur={() => {
              setMessageFocused(false);
              focusedFieldRef.current = null;
            }}
            onChangeText={setMessage}
            onFocus={() => {
              setMessageFocused(true);
              focusedFieldRef.current = "message";
              requestAnimationFrame(revealFocusedField);
            }}
            placeholder="Short, current operational update"
            placeholderTextColor={colors.disabled}
            style={[
              styles.input,
              {
                color: colors.textPrimary,
                backgroundColor: colors.surfaceElevated,
                borderColor: colors.border,
              },
            ]}
          />
          <View style={styles.messageFooter}>
            <Text style={{ color: colors.textSecondary }}>{message.length}/280</Text>
            {messageFocused ? (
              <AppButton onPress={Keyboard.dismiss} size="compact" variant="tertiary">
                Done Typing
              </AppButton>
            ) : null}
          </View>
        </View>
        {!params.editId ? (
          <>
            <Text style={[styles.label, { color: colors.textPrimary }]}>Location</Text>
            <View
              style={[
                styles.locationCard,
                { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
              ]}
            >
              <View style={styles.locationCopy}>
                {stopId ? (
                  <>
                    <Text style={[styles.locationTitle, { color: colors.textPrimary }]}>
                      {stopName ? displayStopName(stopName) : "Attached FreightIQ stop"}
                    </Text>
                    {stopAddress ? (
                      <Text style={[styles.locationDetail, { color: colors.textSecondary }]}>
                        {operationsDisplayAddress(stopAddress)}
                      </Text>
                    ) : null}
                  </>
                ) : (
                  <>
                    <Text style={[styles.locationTitle, { color: colors.textPrimary }]}>
                      {latitude != null
                        ? "Location selected"
                        : !selectedCategory
                          ? "Map location"
                          : locationRequired ? "Location required" : "Location optional"}
                    </Text>
                    <Text style={[styles.locationDetail, { color: colors.textSecondary }]}>
                      {latitude != null
                        ? "This condition will appear at the selected point on the map."
                        : !selectedCategory
                          ? "Choose a category to see if a location is required."
                          : locationRequired
                            ? `${selectedCategory.label} needs an exact map location.`
                            : "Add a map location if it would help other drivers."}
                    </Text>
                  </>
                )}
              </View>
              <View style={styles.locationActions}>
                <AppButton
                  size="compact"
                  variant="secondary"
                  style={outline}
                  onPress={() => void openLocationPicker()}
                >
                  {latitude != null ? "Change Location" : "Set Location on Map"}
                </AppButton>
                {stopId || latitude != null ? (
                  <AppButton
                    variant="secondary"
                    size="compact"
                    style={[styles.action, { borderColor: colors.danger }]}
                    textStyle={{ color: colors.danger }}
                    onPress={removeAttachment}
                  >
                    {stopId ? "Remove Stop" : "Remove Location"}
                  </AppButton>
                ) : null}
              </View>
            </View>
            {!stopId ? (
              <View
                style={styles.stopSearch}
                onLayout={(event) => {
                  stopSearchYRef.current = event.nativeEvent.layout.y;
                }}
              >
                <Text style={[styles.locationTitle, { color: colors.textPrimary }]}>
                  Or attach a FreightIQ stop
                </Text>
                <View
                  style={[styles.stopSearchRow, usesAccessibilityLayout && styles.stackedSearchRow]}
                >
                  <View style={[
                    styles.searchField,
                    !usesAccessibilityLayout && styles.flexField,
                    { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
                  ]}>
                    <TextInput
                      accessibilityLabel="Search FreightIQ stops"
                      returnKeyType="search"
                      onFocus={() => {
                        setSearchFocused(true);
                        focusedFieldRef.current = "search";
                        requestAnimationFrame(revealFocusedField);
                      }}
                      onBlur={() => {
                        setSearchFocused(false);
                        focusedFieldRef.current = null;
                      }}
                      value={stopSearch}
                      onChangeText={updateStopSearch}
                      onSubmitEditing={() => void searchStops()}
                      placeholder="Name or address"
                      placeholderTextColor={colors.disabled}
                      style={[styles.stopSearchInput, { color: colors.textPrimary }]}
                    />
                    {stopSearch.length > 0 ? (
                      <AppButton
                        accessibilityLabel="Clear stop search"
                        size="icon"
                        variant="tertiary"
                        onPress={() => {
                          updateStopSearch("");
                          Keyboard.dismiss();
                        }}
                      >
                        <View style={[styles.clearIcon, { backgroundColor: colors.textSecondary }]}>
                          <AppIcon name="close" size={16} color={colors.surfaceElevated} />
                        </View>
                      </AppButton>
                    ) : null}
                  </View>
                  <AppButton
                    loading={searchingStops}
                    size="compact"
                    variant="secondary"
                    style={outline}
                    onPress={() => void searchStops()}
                  >
                    Search
                  </AppButton>
                </View>
                {searchFocused ? (
                  <AppButton onPress={Keyboard.dismiss} size="compact" variant="tertiary">
                    Done Typing
                  </AppButton>
                ) : null}
                {stopResults?.map((stop) => {
                  const difference = stopQuery?.review(stop.address);
                  const warning = difference ? `Possible match. Check ${difference}.` : "";
                  return (
                    <AppButton
                      accessibilityLabel={`Attach ${stop.name}${stop.address ? ` at ${operationsDisplayAddress(stop.address)}` : ""}${warning ? `. ${warning}` : ""}`}
                      key={stop.id}
                      variant="secondary"
                      size="compact"
                      style={styles.stopResult}
                      onPress={() => {
                        updateStopSearch("");
                        setStopId(stop.id);
                        setStopName(stop.name);
                        setStopAddress(stop.address ?? undefined);
                        setLatitude(stop.lat);
                        setLongitude(stop.lng);
                      }}
                    >
                      <Text style={[styles.categoryLabel, { color: colors.textPrimary }]}>
                        {displayStopName(stop.name)}
                        {stop.address ? <Text style={{ color: colors.textSecondary, fontWeight: "400" }}>{`\n${operationsDisplayAddress(stop.address)}`}</Text> : null}
                        {warning ? <Text style={{ color: colors.accentStrong }}>{`\n${warning}`}</Text> : null}
                      </Text>
                    </AppButton>
                  );
                })}
                {stopResults?.length === 0 ? (
                  <Text accessibilityRole="alert" style={{ color: colors.textSecondary }}>
                    No FreightIQ stops found. Try a different name or address, or set the location on
                    the map.
                  </Text>
                ) : null}
              </View>
            ) : null}
          </>
        ) : null}
        <Text style={[styles.label, { color: colors.textPrimary }]}>Expires</Text>
        <View style={styles.wrap}>
          {expirationOptions.map((option) => (
            <AppButton
              key={option.value}
              accessibilityState={{ selected: expirationChoice === option.value }}
              size="compact"
              variant="secondary"
              style={[styles.expirationOption, expirationChoice === option.value && chosen]}
              onPress={() => {
                setExpirationChoice(option.value);
                setExpiresAt(option.expires());
              }}
            >
              {option.label}
            </AppButton>
          ))}
        </View>
        <Text style={[styles.expirationSummary, { color: colors.textSecondary }]}>
          {formatExpiration(expiresAt)}
        </Text>
        <AppButton
          size="compact"
          variant={params.editId ? "primary" : "secondary"}
          style={[params.editId ? styles.action : outline, styles.formAction]}
          loading={saving || checkingDuplicates}
          onPress={() => void (params.editId ? submit() : prepareReview())}
        >
          {params.editId ? "Save Changes" : "Review Update"}
        </AppButton>
      </ScrollView>
    </View>
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 20, gap: 12, paddingBottom: 48 },
  title: { fontSize: 28, fontWeight: "800", marginBottom: 8 },
  formHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 20,
    paddingRight: 8,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  formTitle: { flex: 1, marginBottom: 0 },
  formAction: { marginTop: 20 },
  label: { fontSize: 16, fontWeight: "800", marginTop: 8 },
  areaHint: { fontSize: 14, textAlign: "center", marginTop: -6 },
  action: { alignSelf: "center", borderRadius: 24, maxWidth: "100%" },
  actionLabel: { fontSize: 16, fontWeight: "700", textAlign: "center", flexShrink: 1, paddingVertical: 8 },
  categories: { borderWidth: 1, borderRadius: 14, overflow: "hidden" },
  categoryRow: {
    flexDirection: "row", alignItems: "center", minHeight: 44,
    paddingHorizontal: 14, paddingVertical: 10, gap: 12,
  },
  categoryLabel: { flex: 1, fontSize: 16, fontWeight: "600" },
  radio: { width: 20, height: 20, borderWidth: 2, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  stopResult: { paddingVertical: 10, borderRadius: 14 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  expirationOption: { borderRadius: 24, paddingHorizontal: 8, maxWidth: "100%" },
  messageField: { gap: 12 },
  messageFooter: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  input: {
    minHeight: 130,
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    fontSize: 17,
    textAlignVertical: "top",
  },
  locationCard: {
    borderRadius: 14,
    borderWidth: 1,
    gap: 12,
    padding: 14,
  },
  locationActions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8 },
  locationCopy: { gap: 4 },
  locationTitle: { fontSize: 16, fontWeight: "800" },
  locationDetail: { fontSize: 15, lineHeight: 20 },
  stopSearch: { gap: 10 },
  stopSearchRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  stackedSearchRow: { alignItems: "stretch", flexDirection: "column" },
  searchField: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderRadius: 10 },
  flexField: { flex: 1 },
  clearIcon: { width: 20, height: 20, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  stopSearchInput: {
    flex: 1,
    minHeight: 44,
    paddingLeft: 12,
    paddingRight: 4,
    fontSize: 16,
  },
  reviewCard: { gap: 10 },
  reviewHeading: { fontSize: 18, fontWeight: "800" },
  reviewMessage: { fontSize: 17, lineHeight: 24 },
  footer: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 12, marginTop: 20 },
  stackedFooter: { alignItems: "center", flexDirection: "column" },
  expirationSummary: { fontSize: 15, fontWeight: "600" },
});
