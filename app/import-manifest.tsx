import { ManifestProgress } from "@/components/manifest-progress";
import { MonthlyUsage } from "@/components/monthly-usage";
import { allowance, allowanceKey, AllowanceError } from "@/utils/mobile-allowance";
import { recordFeatureUsage } from "@/utils/mobile-feature-usage";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useDisclosureScroll } from "@/hooks/use-disclosure-scroll";
import { TextInput } from "@/components/ui/text-input";
import { useEffect, useRef, useState } from "react";
import {
  ActionSheetIOS,
  ActivityIndicator,
  Alert,
  AppState,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { importManifestPhotos } from "@/utils/manifest-photo-import";
import { ManifestPageImage } from "@/components/manifest-page-image";
import * as Crypto from "expo-crypto";
import MapView, { Marker } from "react-native-maps";
import { STOP_MARKER_ANCHOR, StopMapMarker } from "@/components/freightiq-map-markers";
import { NavigationStopIntel } from "@/components/navigation-stop-intel";
import type { TodayRouteStop } from "@/utils/todays-route";
import { AppCard } from "@/components/ui/app-card";
import { AppIcon } from "@/components/ui/app-icon";
import { DestinationBackButton } from "@/components/ui/destination-back-button";
import { AppButton } from "@/components/ui/app-button";
import { routeLearningPilotEnabled } from "@/utils/route-learning-pilot";
import { MAX_SUGGESTION_STOPS } from "@/utils/today-route-suggestion";
import { RawColors, Typography } from "@/constants/theme";
import { useAppTheme } from "@/context/theme-context";
import { useTodayRoute } from "@/context/todays-route-context";
import { abbreviateAddress, displayRouteEndpointAddress } from "@/utils/address-display";
import { manifestDeliveryKey } from "@/utils/manifest-identity";
import {
  groupManifestPages,
  coalesceManifestStops,
  refreshManifestSavedMatches,
  manifestChoicesForStop,
  manifestDeliveryFields,
  canSaveManifestDelivery,
  manifestChoiceReason,
  manifestDirectionChange,
  chooseManifestAddress,
  manifestStopStatus,
  manifestReviewChoices,
  manifestAddress,
  manifestSameAddressIntel,
  manifestDuplicateSuggestions,
  type ManifestCandidate,
  manifestStopNeedsAttention as stopNeedsAttention,
  manifestChoiceAddress,
  manifestSavedStopComparison,
  manifestDisplayName,
  manifestNeedsReview,
  manifestNameNeedsReview,
  manifestCanLookUpLocation,
  manifestReviewMessage,
  mergeSelectedManifestStops,
  splitManifestStop,
  MANIFEST_MAX_PHOTOS,
  type ManifestStop,
} from "@/utils/manifest-intake";
import {
  clearManifestDraft,
  loadManifestDraft,
  removeManifestPhoto,
  saveManifestDraft,
  type ManifestDraft,
} from "@/utils/manifest-storage";
import { confirmManifestUpload } from "@/utils/manifest-privacy";
import {
  extractManifestPhoto,
  manifestAccess,
  resolveManifestStop,
} from "@/utils/manifest-service";

function photoNeedsAttention(photo: ManifestDraft["photos"][number]) {
  return !photo.result || (photo.result.status !== "complete" && !photo.reviewedPartial);
}

function importSummary(selected: number, total: number, unresolved: number, photos: number, progress: string) {
  const count = `${selected} ${selected === 1 ? "stop" : "stops"}${selected < total ? " selected" : ""}`;
  if (progress) return `${count} · ${progress}`;
  const issues = [];
  if (photos) issues.push(photos === 1 ? "1 photo needs review" : `${photos} photos need review`);
  if (unresolved) issues.push(unresolved === 1 ? "1 stop needs attention" : `${unresolved} stops need attention`);
  if (!selected) issues.push("Select a stop");
  return `${count} · ${issues.join(" · ") || "Ready to add"}`;
}

function photoReviewMessage(photos: ManifestDraft["photos"]) {
  const index = photos.findIndex(photoNeedsAttention);
  if (index < 0) return "";
  const page = index + 1;
  switch (photos[index].result?.status) {
    case "unreadable":
      return `FreightIQ couldn’t read page ${page}. Replace it with a clearer photo or remove it.`;
    case "partial":
      return `Some deliveries may be missing. Compare page ${page} with the stop list, then tap Verify This Page if every delivery is listed.`;
    default:
      return `Page ${page} hasn’t been read yet. Open Review Photos and tap Read Remaining Pages.`;
  }
}

function unprocessedManifestPages(draft: ManifestDraft) {
  // Only add records not already reviewed, preserving manual merge/split decisions.
  const existingRecords = new Set(
    draft.stops.flatMap((s) => s.shipments.map((r) => `${r.sourcePhotoId}:${r.sourceRecordIndex}`)),
  );
  return draft.photos.flatMap((p) =>
    p.result
      ? [
          {
            ...p.result,
            shipments: p.result.shipments.filter(
              (r) => !existingRecords.has(`${r.sourcePhotoId}:${r.sourceRecordIndex}`),
            ),
          },
        ]
      : [],
  );
}

const manifestPrivacyDetails = [
  {
    title: "On your phone",
    body: "FreightIQ encrypts your draft and its photos so you can finish later. After you add the stops, remove the import or sign out, the app deletes its draft and photo copies. Your original photos and files stay exactly where you saved them.",
  },
  {
    title: "When you tap Read Manifest",
    body: "Our server sends a copy of each selected page to OpenAI to read delivery details. The entire page is visible during processing. Only choose pages you’re authorized to share.",
  },
  {
    title: "What OpenAI keeps",
    body: "We ask OpenAI not to save the response for later use. OpenAI may keep data for abuse monitoring for up to 30 days by default, or longer for legal or safety reasons.",
  },
  {
    title: "Finding your stops",
    body: "FreightIQ may send delivery addresses to Mapbox to locate stops. The stops you approve stay on your route after the draft is deleted. Importing a manifest doesn’t publish it to other drivers.",
  },
];

function ManifestPrivacy() {
  const { colors } = useAppTheme();
  const [expanded, setExpanded] = useState(false);
  const body = [Typography.body, { color: colors.textSecondary }];
  return (
    <View>
      <AppButton
        size="compact"
        variant="tertiary"
        accessibilityLabel="Your Manifest & Privacy"
        accessibilityState={{ expanded }}
        style={styles.privacyLink}
        onPress={() => setExpanded(value => !value)}
      >
        <MaterialIcons name="security" size={19} color={colors.accentStrong} />
        <Text style={[styles.name, { color: colors.accentStrong, flexShrink: 1 }]}>
          Your Manifest &amp; Privacy
        </Text>
        <MaterialIcons name={expanded ? "expand-less" : "expand-more"} size={20} color={colors.accentStrong} />
      </AppButton>
      {expanded ? (
        <View style={{ gap: 12 }}>
          <Text style={body}>
            FreightIQ reads your manifest to find delivery stops. We don’t archive manifest photos on our servers or show them to other drivers.
          </Text>
          <Text style={body}>You review and approve the stops before adding them to your route.</Text>
          {manifestPrivacyDetails.map(({ title, body: detail }) => (
            <View key={title} style={[styles.privacySection, { borderTopColor: colors.border }]}>
              <Text accessibilityRole="header" style={[Typography.sectionTitle, { color: colors.textPrimary }]}>{title}</Text>
              <Text style={body}>{detail}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

export default function ImportManifest() {
  const { colors, colorScheme } = useAppTheme();
  const { fontScale } = useWindowDimensions();
  const { userId, isReady, isStale, carryForward, startFresh, addManifest, route } = useTodayRoute();
  const router = useRouter();
  const [draft, setDraft] = useState<ManifestDraft | null>(null);
  const current = useRef<ManifestDraft | null>(null);
  const [allowed, setAllowed] = useState<boolean | "error" | null>(null);
  const [busy, setBusy] = useState("");
  const [pendingMatchIds, setPendingMatchIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState("");
  const [openRetry, setOpenRetry] = useState(0);
  const [editing, setEditing] = useState<ManifestStop | null>(null);
  const savedDelivery = editing ? draft?.stops.find(stop => stop.id === editing.id) : undefined;
  const canSaveDelivery = Boolean(!busy && editing && savedDelivery && canSaveManifestDelivery(savedDelivery, editing));
  const [keyboardTop, setKeyboardTop] = useState<number | null>(null);
  const isEditing = editing !== null;
  useEffect(() => {
    if (!isEditing) {
      setKeyboardTop(null);
      return;
    }
    const show = Keyboard.addListener("keyboardDidShow", event => setKeyboardTop(event.endCoordinates.screenY));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboardTop(null));
    setKeyboardTop(Keyboard.metrics()?.screenY ?? null);
    return () => {
      show.remove();
      hide.remove();
    };
  }, [isEditing]);
  const [savedMatch, setSavedMatch] = useState<{
    draftId: string; userId: string; stopId: string; candidateId: string;
  } | null>(null);
  const [expandedStop, setExpandedStop] = useState<string | null>(null);
  const matchStop = savedMatch && draft && savedMatch.draftId === draft.id &&
    savedMatch.userId === draft.userId && savedMatch.userId === userId
    ? draft.stops.find(stop => stop.id === savedMatch.stopId && !stop.excluded && !stop.resolution)
    : undefined;
  const matchCandidate = matchStop && savedMatch
    ? manifestChoicesForStop(matchStop).find(c => c.freightIqStop && c.id === savedMatch.candidateId)
    : undefined;
  const comparison = matchStop && matchCandidate ? manifestSavedStopComparison(matchStop, matchCandidate) : null;
  const [mergeSourceId, setMergeSourceId] = useState<string | null>(null);
  const [mergeNotice, setMergeNotice] = useState("");
  useEffect(() => {
    if (!mergeNotice) return;
    const timer = setTimeout(() => setMergeNotice(""), 8000);
    return () => clearTimeout(timer);
  }, [mergeNotice]);
  const expandedY = useRef(0);
  const [guidedId, setGuidedId] = useState<string | null>(null);
  const [showPages, setShowPages] = useState(false);
  const [photoSourceOpen, setPhotoSourceOpen] = useState(false);
  const reviewScroll = useRef<ScrollView>(null);
  const reveal = useDisclosureScroll((y, animated) => reviewScroll.current?.scrollTo({ y, animated }));
  const [intelStop, setIntelStop] = useState<TodayRouteStop | null>(null);
  function previewIntel(location: ManifestCandidate) {
    setIntelStop({ id: location.id, name: location.name, address: location.address,
      lat: location.lat, lng: location.lng, freightIqStop: true,
      status: "upcoming", completedAt: null });
  }
  const [mapStop, setMapStop] = useState<ManifestStop | null>(null);
  const [previewMapType, setPreviewMapType] = useState<"standard" | "hybrid">("standard");
  const [source, setSource] = useState<string | null>(null);
  const generation = useRef(0);
  const operation = useRef<AbortController | null>(null);
  const locked = useRef(false);
  const interruptible = useRef(false);
  useEffect(() => {
    const g = ++generation.current;
    setPendingMatchIds(new Set());
    const controller = new AbortController();
    operation.current = controller;
    current.current = null;
    setDraft(null);
    setGuidedId(null);
    setExpandedStop(null);
    setAllowed(null);
    setEditing(null);
    setMergeSourceId(null);
    setSource(null);
    setPhotoSourceOpen(false);
    setIntelStop(null);
    setMapStop(null);
    setError("");
    setBusy("");
    setSavedMatch(null);
    locked.current = false;
    if (!userId || !isReady) return;
    void (async () => {
      let stage: "access" | "draft" = "access";
      try {
        const access = await manifestAccess(controller.signal);
        if (g !== generation.current) return;
        setAllowed(access);
        if (!access) return;
        stage = "draft";
        const saved = await loadManifestDraft(userId);
        if (g !== generation.current) return;
        const next: ManifestDraft = saved ?? {
          version: 1,
          userId,
          id: Crypto.randomUUID(),
          photos: [],
          stops: [],
        };
        const refreshedStops = refreshManifestSavedMatches(next.stops);
        const refreshed = { ...next, stops: refreshedStops };
        if (refreshedStops.some((stop, index) => stop !== next.stops[index])) {
          await saveManifestDraft(refreshed);
          if (g !== generation.current) return;
        }
        current.current = refreshed;
        setDraft(refreshed);
      } catch {
        if (g === generation.current) {
          setAllowed("error");
          setError(stage === "access"
            ? "Could not check manifest access. Check your connection and try again. Your route and saved draft have not been changed."
            : "Could not reopen your saved manifest. Try again. Your route and saved draft have not been changed.");
        }
      }
    })();
    return () => {
      generation.current = g + 1;
      controller.abort();
      operation.current?.abort();
    };
  }, [userId, isReady, openRetry]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "background" && interruptible.current) operation.current?.abort();
    });
    return () => sub.remove();
  }, []);
  async function commit(next: ManifestDraft, g: number, { combine = true } = {}) {
    if (g !== generation.current || operation.current?.signal.aborted) return false;
    const previousStops = current.current?.stops ?? [];
    const beforeCount = Math.max(previousStops.length, next.stops.length);
    const previousShipments = previousStops.reduce((count, stop) => count + stop.shipments.length, 0);
    if (combine) next = { ...next, stops: coalesceManifestStops(next.stops) };
    // Save before publishing UI state. A failed write never looks like saved work.
    await saveManifestDraft(next);
    if (g === generation.current) {
      current.current = next;
      setDraft(next);
      const shipments = next.stops.reduce((count, stop) => count + stop.shipments.length, 0);
      if (next.stops.length < beforeCount && shipments >= previousShipments && shipments > 0) {
        setMergeNotice("Shipments combined. All shipment details kept.");
      }
    }
    return true;
  }
  async function run(label: string, action: (g: number, signal: AbortSignal) => Promise<void>) {
    if (locked.current || !current.current || !userId) return;
    locked.current = true;
    interruptible.current = label.startsWith("Reading") || label.startsWith("Finding");
    setBusy(label);
    setError("");
    const controller = new AbortController();
    operation.current = controller;
    const g = generation.current;
    try {
      await action(g, controller.signal);
    } catch (e) {
      if (e instanceof AllowanceError && g === generation.current) reviewScroll.current?.scrollTo({ y: 0 });
      if (g === generation.current)
        setError(
          controller.signal.aborted
            ? "Reading stopped. Completed work is saved; retry when ready."
            : e instanceof Error
              ? e.message
              : "Could not finish. Your draft is saved.",
        );
    } finally {
      if (operation.current === controller) locked.current = false;
      if (g === generation.current) {
        setBusy("");
        setPendingMatchIds(new Set());
      }
    }
  }
  async function choosePhotos(source: "camera" | "library" | "files") {
    const openingLabel = { camera: "Opening camera…", library: "Opening photos…", files: "Opening files…" };
    await run(openingLabel[source], async (g, signal) => {
      const d = current.current!;
      const remaining = MANIFEST_MAX_PHOTOS - d.photos.length;
      if (remaining <= 0)
        throw new Error("Choose up to eight pages per manifest.");
      if (source === "camera" && !(await ImagePicker.requestCameraPermissionsAsync()).granted)
        throw new Error("Allow camera access in Settings, or choose existing photos.");
      const result = source === "files"
        ? await (await import("expo-document-picker")).getDocumentAsync({
            type: "image/*",
            multiple: remaining > 1,
            copyToCacheDirectory: true,
          })
        : source === "camera"
          ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 1 })
          : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ["images"],
            allowsMultipleSelection: true,
            orderedSelection: true,
            selectionLimit: remaining,
            quality: 1,
          });
      if (result.canceled) return;
      await importManifestPhotos(
        source,
        result.assets,
        d,
        () => !signal.aborted && g === generation.current,
        (next) => commit(next, g),
      );
    });
  }
  const photoSources = [
    { label: "Take Photo", value: "camera" },
    { label: "Photo Library", value: "library" },
    { label: "Browse Files", value: "files" },
  ] as const;
  function openPhotoSources() {
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        { options: [...photoSources.map(source => source.label), "Cancel"], cancelButtonIndex: photoSources.length },
        (index) => {
          const source = photoSources[index];
          if (source) void choosePhotos(source.value);
        },
      );
    } else {
      setPhotoSourceOpen(true);
    }
  }
  async function readManifest() {
    await run("Reading manifest…", async (g, signal) => {
      let d = current.current!;
      const key = await allowanceKey(d.userId, "manifest", d.id);
      await allowance(d.userId, "manifest", key, "check", signal);
      if (g !== generation.current || current.current !== d) return;
      if (!(await confirmManifestUpload(d.photos, signal)) || current.current !== d) return;
      for (let i = 0; i < d.photos.length; i++) {
        if (signal.aborted || g !== generation.current) return;
        if (d.photos[i].result) continue;
        setBusy(`Reading page ${i + 1} of ${d.photos.length}…`);
        const photo = d.photos[i];
        try {
          const result = await extractManifestPhoto(d.userId, photo, signal, key);
          if (signal.aborted || g !== generation.current) return;
          d = {
            ...d,
            photos: d.photos.map((p) =>
              p.id === photo.id ? { ...p, result, error: undefined } : p,
            ),
          };
        } catch (e) {
          if (signal.aborted || g !== generation.current) return;
          d = {
            ...d,
            photos: d.photos.map((p) =>
              p.id === photo.id
                ? { ...p, error: e instanceof Error ? e.message : "Could not read this page." }
                : p,
            ),
          };
        }
        await commit(d, g);
      }
      const stops = [...d.stops, ...groupManifestPages(unprocessedManifestPages(d))];
      d = { ...d, stops };
      setPendingMatchIds(new Set(stops.filter(stop => !stop.excluded && !stop.resolution && manifestCanLookUpLocation(stop)).map(stop => stop.id)));
      await commit(d, g);
      for (const stop of d.stops) {
        if (signal.aborted || g !== generation.current) return;
        if (stop.excluded || stop.resolution || !manifestCanLookUpLocation(stop)) continue;
        setBusy("Finding saved stops and addresses…");
        try {
          const resolved = await resolveManifestStop(stop, signal);
          if (signal.aborted || g !== generation.current) return;
          d = { ...d, stops: d.stops.map((s) => (s.id === stop.id ? resolved : s)) };
        } catch {
          d = {
            ...d,
            stops: d.stops.map((s) =>
              s.id === stop.id ? { ...s, issue: "Location lookup failed. Tap Recheck Stop List to try again." } : s,
            ),
          };
        }
        await commit(d, g);
        setPendingMatchIds(previous => new Set([...previous].filter(id => id !== stop.id)));
      }
      if (g === generation.current && !signal.aborted && d.stops.length) {
        setGuidedId(null);
        setShowPages(false);
        reviewScroll.current?.scrollTo({ y: 0, animated: false });
      }
    });
  }
  function canRecheckStop(stop: ManifestStop) {
    return !stop.excluded && !stop.resolution && manifestCanLookUpLocation(stop);
  }
  async function recheckUnresolvedStops() {
    await run("Rechecking stop list…", async (g, signal) => {
      let d = current.current!;
      const pending = d.stops.filter(canRecheckStop);
      setPendingMatchIds(new Set(pending.map(stop => stop.id)));
      let failures = 0;
      for (const [index, stop] of pending.entries()) {
        if (signal.aborted || g !== generation.current) return;
        setBusy(`Finding saved stops and addresses… ${index + 1} of ${pending.length}`);
        let resolved: ManifestStop;
        try { resolved = await resolveManifestStop(stop, signal, { fresh: true }); }
        catch {
          if (signal.aborted || g !== generation.current) return;
          failures++;
          setPendingMatchIds(previous => new Set([...previous].filter(id => id !== stop.id)));
          continue;
        }
        if (signal.aborted || g !== generation.current) return;
        d = { ...d, stops: d.stops.map(s => s.id === stop.id ? resolved : s) };
        // A new match must never merge into a previously confirmed delivery here.
        await commit(d, g, { combine: false });
        setPendingMatchIds(previous => new Set([...previous].filter(id => id !== stop.id)));
      }
      if (failures) setError(`Could not recheck ${failures} stops. Their previous selections are unchanged. Try Recheck Stop List again.`);
    });
  }
  async function updateStop(nextStop: ManifestStop, find = false) {
    await run(find ? "Finding delivery…" : "Saving stop…", async (g, signal) => {
      let d = current.current!;
      const previousStop = d.stops.find(s => s.id === nextStop.id);
      if (!previousStop)
        throw new Error("This delivery changed. Reopen it from the stop list.");
      await commit(
        {
          ...d,
          stops: d.stops.map((s) => (s.id === nextStop.id ? nextStop : s)),
        },
        g,
      );
      const inclusionChanged = Boolean(nextStop.excluded) !== Boolean(previousStop.excluded);
      const justSelectedMatch = !find && !previousStop.resolution && !stopNeedsAttention(nextStop);
      if (g === generation.current && (inclusionChanged || justSelectedMatch)) {
        setExpandedStop(openId => openId === nextStop.id ? null : openId);
      }
      if (find) {
        setPendingMatchIds(new Set([nextStop.id]));
        const resolved = await resolveManifestStop(nextStop, signal);
        if (signal.aborted || g !== generation.current) return;
        d = current.current!;
        await commit({ ...d, stops: d.stops.map((s) => (s.id === nextStop.id ? resolved : s)) }, g);
        if (g === generation.current && !signal.aborted && resolved.resolution?.freightIqStop && !stopNeedsAttention(resolved)) {
          setExpandedStop(openId => openId === nextStop.id ? null : openId);
        }
      }
    });
  }
  const selected = draft?.stops.filter((s) => !s.excluded) ?? [];
  const selectedPage = draft?.userId === userId ? draft?.photos.find(photo => photo.uri === source) : undefined;
  const hasImportToRemove = Boolean(draft && (draft.photos.length || draft.stops.length));
  const canRemoveImport = !busy && hasImportToRemove;
  const reviewStops = [...selected, ...(draft?.stops.filter((s) => s.excluded) ?? [])];
  const duplicateSuggestions = manifestDuplicateSuggestions(selected);
  function confirmMerge(sourceId: string | null, targetId: string) {
    const selectionDraft = current.current;
    const source = selectionDraft?.stops.find(stop => stop.id === sourceId);
    const target = selectionDraft?.stops.find(stop => stop.id === targetId);
    if (!sourceId || !source || !target || !selectionDraft) { setMergeSourceId(null); return; }
    Alert.alert("Merge these deliveries?",
      `${source.name || "Delivery"}\n${manifestAddress(source)}\n\n${target.name || "Delivery"}\n${manifestAddress(target)}\n\nKeep the first delivery’s name, address and position. Review the combined delivery before adding it to your route.`,
      [{ text: "Cancel", style: "cancel" }, { text: "Merge", onPress: () => {
        setMergeSourceId(null);
        void run("Merging deliveries…", async g => {
          const d = current.current!;
          if (d !== selectionDraft)
            throw new Error("The import changed. Choose the deliveries again.");
          await commit({ ...d, stops: mergeSelectedManifestStops(d.stops, sourceId, target.id) }, g);
          setExpandedStop(sourceId);
        });
      } }]);
  }
  const findingMatches = pendingMatchIds.size > 0;
  const unresolved = selected.filter(stopNeedsAttention);
  const photoMessage = draft ? photoReviewMessage(draft.photos) : "";
  const pagesNeedAttention = Boolean(photoMessage);
  const canRecheck = draft?.stops.some(canRecheckStop);
  function guideTo(stop?: ManifestStop) {
    setGuidedId(stop?.id ?? null);
    setExpandedStop(stop?.id ?? null);
    if (stop && expandedStop !== stop.id) reveal.toggle(stop.id, false);
    else reviewScroll.current?.scrollTo({ y: stop ? expandedY.current : 0, animated: false });
  }
  // Advance only during a driver-initiated review and after the save/lookup settles.
  useEffect(() => {
    if (!guidedId || busy || findingMatches || !draft || draft.userId !== userId || error) return;
    if (unresolved.some(stop => stop.id === guidedId)) return;
    guideTo(unresolved[0]);
  });
  const hasUnreadPhotos = draft?.photos.some(photo => !photo.result);
  const hasUnprocessedRecords = draft && unprocessedManifestPages(draft).some(page => page.shipments.length);
  const canAdd = !!selected.length && !busy && !findingMatches && !unresolved.length &&
    !pagesNeedAttention && !hasUnprocessedRecords;
  const upcomingCount = route.stops.filter(stop => stop.status === "upcoming").length;
  const canSequence = canAdd && !isStale && route.execution.status !== "active" &&
    (__DEV__ || routeLearningPilotEnabled) && selected.length + upcomingCount >= 2 &&
    selected.length + upcomingCount <= MAX_SUGGESTION_STOPS;
  function chooseImportAction(sequence = false) {
    if (!canAdd || (sequence && !canSequence)) return;
    if (!route.stops.length || isStale) { void add(sequence); return; }
    Alert.alert("Add to Today’s Route", "Add new stops to your current route, or replace it with this manifest.", [
      { text: "Cancel", style: "cancel" },
      { text: "Add to Current Route", onPress: () => void add(sequence) },
      { text: "Replace Current Route", style: "destructive", onPress: () => {
        const expectedUpdatedAt = route.updatedAt;
        if (route.execution.status === "active") {
          Alert.alert("Navigation is active", "End navigation before replacing your route.");
          return;
        }
        Alert.alert("Replace current route?", "This removes all current route stops, their sequence and completion progress. Saved FreightIQ stops are kept.", [
          { text: "Cancel", style: "cancel" },
          { text: "Replace Route", style: "destructive", onPress: () => void add(sequence, { expectedUpdatedAt }) },
        ]);
      } },
    ]);
  }
  async function add(sequence: boolean, replacement?: { expectedUpdatedAt: string }) {
    if (isStale && !replacement) {
      Alert.alert(
        "Route from an earlier day",
        "Keep that route or start a fresh route before importing.",
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Keep route",
            onPress: () => {
              void carryForward().catch(() => setError("Could not keep the earlier route."));
            },
          },
          {
            text: "Start fresh",
            style: "destructive",
            onPress: () => {
              void startFresh().catch(() => setError("Could not start a fresh route."));
            },
          },
        ],
      );
      return;
    }
    await run("Adding stops…", async (g) => {
      const d = current.current!;
      const ready = d.stops.filter((s) => !s.excluded);
      if (
        !ready.length ||
        ready.some(stopNeedsAttention) ||
        d.photos.some(photoNeedsAttention) || unprocessedManifestPages(d).some(page => page.shipments.length)
      )
        throw new Error("Resolve or exclude the remaining entries first.");
      const result = await addManifest(
        ready.map((s) => {
          const c = s.resolution!;
          const name = c.freightIqStop ? c.name : s.name || s.street;
          const address = c.freightIqStop ? c.address : manifestAddress(s);
          return {
            id: c.freightIqStop ? c.id : s.id,
            name,
            address,
            lat: c.lat,
            lng: c.lng,
            freightIqStop: c.freightIqStop,
            manifestDeliveryKey: manifestDeliveryKey(name, address),
          };
        }),
        d.userId,
        d.id,
        replacement,
      );
      if (result.added > 0) void recordFeatureUsage(d.userId, "manifest", d.id);
      if (g !== generation.current) return;
      await clearManifestDraft(d.userId);
      if (g !== generation.current) return;
      current.current = null;
      setDraft(null);
      if (sequence && result.added && result.upcoming >= 2 && result.upcoming <= MAX_SUGGESTION_STOPS) {
        router.replace({ pathname: "/(tabs)/route", params: {
          routeView: "list", sequenceImport: result.updatedAt, skipped: String(result.duplicates), added: String(result.added),
        } });
        return;
      }
      Alert.alert(
        replacement ? "Route replaced" : "Manifest added",
        replacement
          ? `${result.added} stops in your new route. ${result.duplicates} duplicate entries skipped.`
          : `${result.added} stops added. ${result.duplicates} already in your route.`,
      );
      router.back();
    });
  }
  const text = { color: colors.textPrimary };
  const muted = { color: colors.textSecondary };
  const readyColor = colors.successText;
  const attentionColor = colorScheme === "dark" ? colors.accentStrong : RawColors.sunriseDeep;
  const readyActions = canAdd ? (
    <>
      {canSequence && (
        <AppButton size="compact" style={[styles.reviewAction, { paddingVertical: 8 }]} onPress={() => chooseImportAction(true)}>
          <Text style={[Typography.buttonLabel, { color: colors.textOnAccent, textAlign: "center", flexShrink: 1 }]}>Add &amp; Start Smart Sequence</Text>
        </AppButton>
      )}
      <AppButton size="compact" variant={canSequence ? "secondary" : "primary"}
        style={[styles.reviewAction, canSequence && { borderColor: colors.accentStrong }]}
        onPress={() => chooseImportAction()}>
        Add to Today’s Route
      </AppButton>
      {canSequence && <Text style={[muted, styles.reviewMessage]}>
        Choose Add to Today’s Route to add more stops or set the order yourself.
      </Text>}
    </>
  ) : null;
  const reviewLabel = unresolved.length === 1 ? "Review 1 Stop" : `Review ${unresolved.length} Stops`;
  const nextAction = busy || findingMatches ? null : hasUnprocessedRecords || hasUnreadPhotos || (pagesNeedAttention && !unresolved.length) ? (
    <AppButton size="compact" variant="secondary"
      style={[styles.reviewAction, { borderColor: colors.accentStrong }]}
      onPress={() => { setGuidedId(null); setShowPages(true); reviewScroll.current?.scrollTo({ y: 0 }); }}>
      {showPages ? "Back to Photos" : "Review Photos"}
    </AppButton>
  ) : unresolved.length ? (
    <AppButton size="compact" variant="secondary" style={[styles.reviewAction, { borderColor: colors.accentStrong }]}
      onPress={() => guideTo(unresolved[0])}>{reviewLabel}</AppButton>
  ) : readyActions;
  const input = [
    styles.input,
    Platform.OS === "android" && styles.androidEditInput,
    text,
    { backgroundColor: colors.surface, borderColor: colors.border },
  ];
  return (
    <SafeAreaView
      style={[styles.screen, { backgroundColor: colors.background }]}
    >
      <DestinationBackButton
        label="Back to Route"
        onPress={() => router.canGoBack() ? router.back() : router.replace("/(tabs)/route")}
      />
      <ScrollView ref={reviewScroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled"
        onLayout={reveal.onLayout} onScroll={reveal.onScroll} onScrollBeginDrag={reveal.cancel} scrollEventThrottle={16}>
        <Text accessibilityRole="header" style={[Typography.screenTitle, text]}>Import Manifest</Text>
        {allowed === true && userId && draft?.userId === userId ? (
          <>
            <ManifestProgress step={draft.stops.length ? "Review" : "Import"} />
            <ManifestPrivacy key={draft.id} />
            <MonthlyUsage userId={userId} feature="manifest" identity={draft.id} refreshKey={error || ""} />
          </>
        ) : null}
        {error ? (
          <Text accessibilityRole="alert" style={{ color: colors.danger }}>
            {error}
          </Text>
        ) : null}
        {!userId ? (
          <Text style={text}>Sign in to import a manifest.</Text>
        ) : allowed === null ? (
          <ActivityIndicator />
        ) : allowed === "error" ? (
          <AppButton variant="secondary" onPress={() => setOpenRetry(value => value + 1)}>Try Again</AppButton>
        ) : !allowed ? (
          <Text style={muted}>Verify your account to import a manifest.</Text>
        ) : !draft || draft.userId !== userId ? (
          <ActivityIndicator />
        ) : (
          <>
            {__DEV__ && process.env.EXPO_PUBLIC_LOCAL_TEST_MODE === "true" ? (
              <Text style={muted}>
                Test database — your real saved FreightIQ stops are not available here.
              </Text>
            ) : null}
            {draft.stops.length ? (
              <View style={styles.summary}>
                <View style={{ flex: 1, gap: 4 }} accessibilityLiveRegion="polite">
                  {!showPages && !busy && !findingMatches && !pagesNeedAttention && !hasUnprocessedRecords ?
                    <Text accessibilityRole="header" style={[styles.title, text]}>Review stops</Text> :
                  <Text style={muted}>
                    {findingMatches ? `${draft.stops.length} ${draft.stops.length === 1 ? "stop" : "stops"} read` :
                      importSummary(selected.length, draft.stops.length, unresolved.length,
                        draft.photos.filter(photoNeedsAttention).length,
                        busy || (hasUnprocessedRecords ? "Resume import" : ""))}
                  </Text>}
                  {findingMatches ? <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <ActivityIndicator size="small" color={colors.accentStrong} />
                    <Text style={[muted, { flex: 1 }]}>Finding saved stops and addresses…</Text>
                  </View> : null}
                </View>
                <AppButton
                  size="compact"
                  variant="tertiary"
                  accessibilityState={{ expanded: showPages }}
                  onPress={() => { setGuidedId(null); setShowPages(!showPages); }}
                >
                  {showPages ? "Hide photos" : "Photos"}
                </AppButton>
              </View>
            ) : null}
            {!draft.stops.length || showPages ? (
              <>
                {!draft.photos.length && !draft.stops.length ? (
                  <Text style={muted}>Take or choose a clear photo of each manifest page.</Text>
                ) : null}
                {draft.photos.map((p, index) => (
                  <View key={p.id} style={[styles.card, styles.photoCard, { borderColor: colors.border }]}>
                    <View style={styles.photoRow}>
                      <Pressable
                        accessibilityLabel={`View page ${index + 1}`}
                        onPress={() => setSource(p.uri)}
                      >
                        <ManifestPageImage userId={draft.userId} photo={p} style={styles.thumb} thumbnail />
                      </Pressable>
                      <View style={styles.cardSummaryCopy}>
                        <Text style={[styles.name, text]}>Page {index + 1}</Text>
                        {p.result && p.result.status !== "unreadable" ? (
                          <Text style={muted}>{p.result.shipments.length} {p.result.shipments.length === 1 ? "shipment" : "shipments"}</Text>
                        ) : null}
                        {p.error || p.result?.status === "unreadable" ? (
                          <Text style={{ color: colors.danger }}>Unable to read photo</Text>
                        ) : !p.result ? (
                          <Text style={muted}>Awaiting scan</Text>
                        ) : p.result.status === "partial" && !p.reviewedPartial ? (
                          <Text style={{ color: colors.accentStrong }}>Review required</Text>
                        ) : (
                          <Text style={{ color: colors.success }}>{p.reviewedPartial ? "Page verified" : "Page read"}</Text>
                        )}
                      </View>
                      <AppButton
                        size="icon"
                        accessibilityLabel={`Remove photo for page ${index + 1}`}
                        variant="secondary"
                        style={[styles.utilityAction, !busy && { borderColor: colors.danger }]}
                        disabled={!!busy}
                        onPress={() =>
                          Alert.alert(
                            "Remove photo?",
                            "Your stop cards and edits will be kept. Check that all deliveries from this photo are accounted for before removing it.",
                            [
                              { text: "Cancel", style: "cancel" },
                              { text: "Remove Photo", style: "destructive", onPress: () => {
                                void run("Removing photo…", async (g) => {
                                  const d = current.current!;
                                  await commit({
                                    ...d,
                                    photos: d.photos.filter((photo) => photo.id !== p.id),
                                  }, g);
                                  if (g === generation.current && !current.current?.photos.some(photo => photo.id === p.id)) {
                                    await removeManifestPhoto(d.userId, p.uri);
                                  }
                                });
                              } },
                            ],
                          )
                        }
                      >
                        <AppIcon name="delete" size={22} color={busy ? colors.disabled : colors.danger} />
                      </AppButton>
                    </View>
                    {p.error ? <Text style={[styles.reviewMessage, { color: colors.danger }]}>{p.error}</Text> : null}
                    {p.result?.status === "unreadable" ? (
                      <Text style={[muted, styles.reviewMessage]}>Replace this photo with a clearer one or remove it.</Text>
                    ) : null}
                    {p.result?.status === "partial" && !p.reviewedPartial ? (
                      <>
                        <Text style={[muted, styles.reviewMessage]}>Check that every delivery on this page is listed below.</Text>
                        <AppButton
                          size="compact"
                          style={styles.reviewAction}
                          disabled={!!busy}
                          onPress={() =>
                            Alert.alert(
                              "Confirm page review",
                              "Confirm every delivery on this photo is accounted for in the stop list.",
                              [
                                { text: "Cancel", style: "cancel" },
                                {
                                  text: "Confirm Page",
                                  onPress: () => {
                                    void run("Saving review…", async (g) => {
                                      const d = current.current!;
                                      const photos = d.photos.map((photo) =>
                                        photo.id === p.id ? { ...photo, reviewedPartial: true } : photo,
                                      );
                                      await commit({ ...d, photos }, g);
                                      if (g === generation.current && photos.every(
                                        (photo) => photo.result && (photo.result.status === "complete" || photo.reviewedPartial),
                                      )) {
                                        setShowPages(false);
                                        reviewScroll.current?.scrollTo({ y: 0, animated: false });
                                      }
                                    });
                                  },
                                },
                              ],
                            )
                          }
                        >
                          Verify This Page
                        </AppButton>
                      </>
                    ) : null}
                  </View>
                ))}
                <View style={[styles.actions, { justifyContent: "center" }]}>
                  <AppButton
                    size="compact"
                    variant="secondary"
                    accessibilityLabel="Add Manifest Photos"
                    disabled={!!busy}
                    style={[styles.utilityAction, !busy && { borderColor: colors.accentStrong }]}
                    onPress={openPhotoSources}
                  >
                    <AppIcon name="add" size={20} color={busy ? colors.disabled : colors.accentStrong} />
                    <Text style={{ color: busy ? colors.disabled : colors.textPrimary, fontWeight: "600" }}>
                      Add Manifest Photos
                    </Text>
                  </AppButton>
                </View>
                {hasUnreadPhotos || hasUnprocessedRecords ? (
                  <AppButton
                    size="compact"
                    style={[styles.utilityAction, { alignSelf: "center" }]}
                    disabled={!!busy}
                    loading={!!busy}
                    onPress={() => {
                      void readManifest();
                    }}
                  >
                    {busy ||
                      (!hasUnreadPhotos ? "Resume Import" : draft.stops.length ? "Read Remaining Pages" : "Read Manifest")}
                  </AppButton>
                ) : null}
                {busy ? (
                  <AppButton variant="tertiary" onPress={() => operation.current?.abort()}>
                    Stop reading
                  </AppButton>
                ) : null}
              </>
            ) : null}
            {draft.stops.length ? (
              <>
                {mergeNotice ? <Text accessibilityLiveRegion="polite" accessibilityRole="alert" style={[styles.status, { color: colors.success, backgroundColor: colors.surfaceElevated }]}>{mergeNotice}</Text> : null}
                {showPages || pagesNeedAttention || hasUnprocessedRecords ?
                  <Text accessibilityRole="header" style={[styles.title, text]}>Review stops</Text> : null}
                {!busy && !findingMatches && (
                  <View style={{ gap: 10, padding: 14, backgroundColor: colors.surface, borderRadius: 16 }}>
                    <Text style={[styles.name, { color: canAdd ? readyColor : colors.textPrimary }]} accessibilityLiveRegion="polite">
                      {canAdd ? (selected.length === 1 ? "✓ 1 stop is ready to add" : `✓ All ${selected.length} stops are ready to add`)
                        : `${selected.length - unresolved.length} of ${selected.length} stops ready`}
                    </Text>
                    {unresolved.length > 0 && !hasUnreadPhotos && !hasUnprocessedRecords ? (
                      <Text style={text}>{unresolved.length === 1 ? "Check the highlighted stop to continue." : "We’ll guide you through the highlighted stops one at a time."}</Text>
                    ) : null}
                    {hasUnreadPhotos ? <Text style={text}>Check the unread pages before continuing.</Text>
                      : hasUnprocessedRecords ? <Text style={text}>Tap Resume Import in Photos to finish reading this manifest.</Text>
                      : pagesNeedAttention && !unresolved.length ? <Text style={text}>{photoMessage}</Text> : null}
                    {!selected.length && <Text style={text}>Restore at least one stop to continue.</Text>}
                    {nextAction}
                  </View>
                )}
              </>
            ) : null}
            {reviewStops.map((s, index) => {
              const choices = s.resolution || s.excluded ? [] : manifestReviewChoices(s);
              const duplicate = duplicateSuggestions.get(s.id);
              const status = manifestStopStatus(s, choices, pendingMatchIds.has(s.id));
              const statusColor = {
                ready: readyColor, muted: colors.textSecondary, review: attentionColor, error: colors.dangerText,
              }[status.tone];
              return (
              <View
                key={s.id}
                onLayout={event => {
                  if (expandedStop === s.id) expandedY.current = event.nativeEvent.layout.y;
                  reveal.layout(s.id, event);
                }}
                style={[
                  styles.card,
                  { borderColor: status.tone === "review" || status.tone === "error" ? statusColor : colors.border, opacity: s.excluded ? 0.55 : 1 },
                ]}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${index + 1}. ${manifestDisplayName(s) || "Delivery"}, ${abbreviateAddress(s.street)}, ${status.label}`}
                  accessibilityState={{ expanded: expandedStop === s.id }}
                  onPress={() => {
                    setGuidedId(null);
                    reveal.toggle(s.id, expandedStop === s.id);
                    setExpandedStop(expandedStop === s.id ? null : s.id);
                  }}
                  style={({ pressed }) => [styles.cardSummary, { opacity: pressed ? 0.65 : 1 }]}
                >
                  <View style={styles.cardSummaryCopy}>
                    <Text style={[styles.name, text]}>{index + 1}. {manifestDisplayName(s) || "Unreadable delivery"}</Text>
                    <Text style={muted}>{abbreviateAddress(s.street) || "Street address missing"}</Text>
                    {s.shipments.length > 1 ? <Text style={[styles.summaryStatus, { color: colors.info }]}>{s.shipments.length} shipments combined · 1 stop</Text> : null}
                    <Text style={[styles.summaryStatus, { color: statusColor }]}>
                      {status.label}
                    </Text>
                    {status.tone === "ready" && manifestNameNeedsReview(s) ?
                      <Text style={[styles.summaryStatus, { color: attentionColor }]}>Check business name</Text> : null}
                  </View>
                  <AppIcon name="chevronRight" color={colors.textSecondary} size={22}
                    style={expandedStop === s.id ? { transform: [{ rotate: "90deg" }] } : undefined} />
                </Pressable>
                {duplicate && !pendingMatchIds.has(s.id) && !pendingMatchIds.has(duplicate.id) ? (
                  <Pressable accessibilityRole="button" disabled={!!busy}
                    accessibilityLabel={`Possible duplicate. Merge deliveries for ${s.name} and ${duplicate.name}`}
                    onPress={() => confirmMerge(s.id, duplicate.id)}
                    style={({ pressed }) => [styles.cardSummary, styles.suggestionRow,
                      { borderTopColor: colors.border, opacity: busy || pressed ? 0.55 : 1 }]}>
                    <View style={styles.cardSummaryCopy}>
                      <Text style={[styles.summaryStatus, { color: colors.info }]}>Possible duplicate · Merge deliveries</Text>
                      <Text style={text}>{duplicate.name}</Text>
                    </View>
                    <AppIcon name="chevronRight" color={colors.info} size={20} />
                  </Pressable>
                ) : null}
                {!pendingMatchIds.has(s.id) && manifestSameAddressIntel(s).map(({ candidate, unit }) => (
                  <Pressable key={candidate.id} accessibilityRole="button" disabled={!!busy}
                    accessibilityLabel={`Another saved stop at this address, ${candidate.name}, Unit ${unit}. View Delivery Intel`}
                    onPress={() => previewIntel(candidate)}
                    style={({ pressed }) => [styles.cardSummary, styles.suggestionRow,
                      { borderTopColor: colors.border, opacity: busy || pressed ? 0.55 : 1 }]}>
                    <View style={styles.cardSummaryCopy}>
                      <Text style={[styles.summaryStatus, { color: colors.info }]}>Another saved stop at this address</Text>
                      <Text style={text}>{candidate.name} · Unit {unit}</Text>
                      <Text style={[styles.summaryStatus, { color: colors.info }]}>View Delivery Intel</Text>
                    </View>
                    <AppIcon name="chevronRight" color={colors.info} size={20} />
                  </Pressable>
                ))}
                {expandedStop === s.id ? (
                  <View style={[styles.cardDetails, { borderTopColor: colors.border }]}>
                    {s.resolution?.freightIqStop && stopNeedsAttention(s) ? (
                      <Text style={text}>Check the business and address in Review Details, then tap Save and find location.</Text>
                    ) : s.resolution?.freightIqStop ? (
                      <Text style={[muted, { fontWeight: "600" }]}>Saved stop: {s.resolution.name}</Text>
                    ) : null}
                    {!s.excluded && !pendingMatchIds.has(s.id) &&
                      (s.resolution || !choices.length) &&
                      manifestReviewMessage(s) ? <Text style={muted}>{manifestReviewMessage(s)}</Text> : null}
                    {!s.resolution && !s.excluded
                      ? choices.map((c) => {
                          const warning = manifestChoiceReason(s, c);
                          return (
                            <AppButton
                              key={c.id}
                              variant="secondary"
                              disabled={!!busy}
                              onPress={() => {
                                if (c.freightIqStop) {
                                  setSavedMatch({ draftId: draft.id, userId: draft.userId, stopId: s.id, candidateId: c.id });
                                } else if (current.current?.id === draft.id && current.current.userId === draft.userId) {
                                  const choose = () => {
                                    if (current.current?.id === draft.id && current.current.userId === draft.userId &&
                                        current.current.stops.includes(s)) void updateStop(chooseManifestAddress(s, c));
                                  };
                                  if (manifestDirectionChange(s, c) === "different") {
                                    Alert.alert("Use a different direction?", `Manifest: ${s.street}\nSelected: ${c.street}`, [
                                      { text: "Cancel", style: "cancel" },
                                      { text: "Use Selected Address", onPress: choose },
                                    ]);
                                  } else choose();
                                }
                              }}
                              style={[styles.matchAction, !busy && { borderColor: colors.accentStrong }]}
                            >
                              <View style={{ flex: 1, gap: 4 }}>
                                {c.freightIqStop ? (
                                  <Text style={[styles.summaryStatus, { color: attentionColor }]}>Review Saved Stop</Text>
                                ) : null}
                                {!c.freightIqStop || c.name?.trim() ? (
                                  <Text style={[text, { fontWeight: "600" }]}>
                                    {c.freightIqStop ? c.name : c.locationOnly ? "Use Location Only" : "Use Address Only"}
                                  </Text>
                                ) : null}
                                <Text style={muted}>{manifestChoiceAddress(c)}</Text>
                                {c.locationOnly ? <Text style={muted}>Use the saved pin without its Stop Intel.</Text> : null}
                                {warning ? (
                                  <Text style={[styles.summaryStatus, { color: attentionColor }]}>{warning}</Text>
                                ) : null}
                              </View>
                              <AppIcon name="chevronRight" size={18} color={busy ? colors.disabled : colors.accentStrong} />
                            </AppButton>
                          );
                        })
                      : null}
                    <View style={styles.actions}>
                      <AppButton size="compact" variant="secondary" disabled={!!busy}
                        style={[styles.stopAction, !busy && { borderColor: colors.accentStrong, backgroundColor: colors.accentMuted }]}
                        textStyle={[styles.stopActionLabel, !busy && { color: colors.accentStrong }]}
                        onPress={() => setEditing({ ...s })}>
                        {!s.excluded && (manifestNeedsReview(s) || (s.resolution && stopNeedsAttention(s))) ? "Review Details" : "Edit"}
                      </AppButton>
                      {!s.excluded && draft.stops.some(other => other.id !== s.id && !other.excluded) ? (
                        <AppButton size="compact" variant="secondary" disabled={!!busy}
                          style={[styles.stopAction, !busy && { borderColor: colors.textSecondary }]} textStyle={styles.stopActionLabel}
                          onPress={() => setMergeSourceId(s.id)}>
                          Merge
                        </AppButton>
                      ) : null}
                      {s.excluded ? (
                        <AppButton size="compact" variant="secondary" disabled={!!busy}
                          style={[styles.stopAction, !busy && { borderColor: colors.textSecondary }]} textStyle={styles.stopActionLabel}
                          onPress={() => void updateStop({ ...s, excluded: false })}>
                          Restore
                        </AppButton>
                      ) : (
                        <AppButton size="icon" variant="secondary" disabled={!!busy}
                          style={[styles.stopActionOutline, !busy && { borderColor: colors.danger }]}
                          accessibilityLabel={`Remove ${manifestDisplayName(s) || "delivery"} from manifest`}
                          onPress={() => void updateStop({ ...s, excluded: true })}>
                          <AppIcon name="delete" size={21} color={busy ? colors.disabled : colors.danger} />
                        </AppButton>
                      )}
                    </View>
                    {!s.excluded && (s.resolution || s.shipments.length > 1) ? (
                      <View style={styles.actions}>
                        {s.resolution ? (
                          <AppButton size="compact" variant="secondary" disabled={!!busy}
                            style={[styles.stopAction, !busy && { borderColor: colors.textSecondary }]} textStyle={styles.stopActionLabel}
                            onPress={() => setMapStop(s)}>
                            View on Map
                          </AppButton>
                        ) : null}
                        {s.resolution?.freightIqStop && !stopNeedsAttention(s) ? (
                          <AppButton size="compact" variant="secondary" disabled={!!busy}
                            style={[styles.stopAction, !busy && { borderColor: colors.textSecondary }]} textStyle={styles.stopActionLabel}
                            onPress={() => previewIntel(s.resolution!)}>
                            View Stop Intel
                          </AppButton>
                        ) : null}
                        {s.shipments.length > 1 ? (
                          <AppButton size="compact" variant="secondary" disabled={!!busy}
                            style={[styles.stopAction, !busy && { borderColor: colors.textSecondary }]} textStyle={styles.stopActionLabel}
                            onPress={() => {
                              void run("Separating…", async g => {
                                const d = current.current!;
                                const stops = d.stops.flatMap(stop =>
                                  stop.id === s.id ? splitManifestStop(stop) : [stop],
                                );
                                await commit({ ...d, stops }, g);
                              });
                            }}>
                            {`Separate ${s.shipments.length} shipments`}
                          </AppButton>
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                ) : null}
              </View>
              );
            })}
            {draft.stops.length ? (
              <>
                {pagesNeedAttention && !unresolved.length && !hasUnreadPhotos && !hasUnprocessedRecords ?
                  <Text style={[muted, styles.reviewMessage]}>{photoMessage}</Text> : null}
                {nextAction}
                {canRecheck ? (
                  <AppButton
                    variant="secondary"
                    size="compact"
                    style={styles.reviewAction}
                    disabled={!!busy}
                    onPress={() => void recheckUnresolvedStops()}
                  >
                    Recheck Stop List
                  </AppButton>
                ) : null}
              </>
            ) : null}
            {hasImportToRemove ? (
              <AppButton
                size="compact"
                variant="secondary"
                disabled={!canRemoveImport}
                style={[styles.reviewAction, styles.removeImport, canRemoveImport && { borderColor: colors.danger }]}
                textStyle={canRemoveImport ? { color: colors.danger } : undefined}
                onPress={() => {
                  if (!canRemoveImport) return;
                  Alert.alert(
                    "Remove this import?",
                    "This clears the draft stops and edits from this import. Your current route and original photos stay.",
                    [
                      { text: "Cancel", style: "cancel" },
                      {
                        text: "Remove Import",
                        style: "destructive",
                        onPress: () => {
                          void run("Removing import…", async () => {
                            const activeDraft = current.current;
                            if (activeDraft?.id !== draft.id || activeDraft.userId !== draft.userId ||
                              (!activeDraft.photos.length && !activeDraft.stops.length)) return;
                            await clearManifestDraft(draft.userId);
                            current.current = null;
                            router.back();
                          });
                        },
                      },
                    ],
                  );
                }}
              >
                Remove Import
              </AppButton>
            ) : null}
          </>
        )}
      </ScrollView>
      <Modal visible={!!comparison} transparent animationType="fade" onRequestClose={() => setSavedMatch(null)}>
        <SafeAreaProvider>
          <SafeAreaView edges={["top", "bottom", "left", "right"]}
            style={styles.matchBackdrop}>
            <AppCard style={styles.matchDialog} contentStyle={styles.matchSurface} elevation="sheet" clipContent accessibilityViewIsModal
              onAccessibilityEscape={() => setSavedMatch(null)}>
              <ScrollView key={fontScale} bounces={false} contentContainerStyle={styles.matchContent}>
                <Text accessibilityRole="header" style={[styles.matchTitle, text]}>Use this saved stop?</Text>
                {comparison && [
                  { label: "On the Manifest", row: comparison.manifest },
                  { label: "Saved FreightIQ Stop", row: comparison.savedStop },
                ].map(({ label, row }) => {
                  const highlight = { color: colors.accentStrong, fontWeight: "700" as const };
                  const locality = [row.city, row.region, row.postal].filter(Boolean).join(" ");
                  return (
                    <View key={label} style={{ gap: 3, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingTop: 10 }}>
                      <Text style={[muted, { fontWeight: "600" }]}>{label}</Text>
                      {row.name ? <Text style={[styles.name, text, comparison.differences.name && highlight]}>{row.name}</Text> : null}
                      <Text style={text}>
                        <Text style={comparison.differences.street ? highlight : undefined}>{row.street}</Text>
                        {row.unit ? <Text style={comparison.differences.unit ? highlight : undefined}>{` · Unit ${row.unit}`}</Text> : null}
                      </Text>
                      {locality ? (
                        <Text style={text}>
                          <Text style={comparison.differences.city ? highlight : undefined}>{row.city}</Text>
                          {row.city && (row.region || row.postal) ? ", " : ""}
                          <Text style={comparison.differences.region ? highlight : undefined}>{row.region}</Text>
                          {row.region && row.postal ? " " : ""}
                          <Text style={comparison.differences.postal ? highlight : undefined}>{row.postal}</Text>
                        </Text>
                      ) : null}
                    </View>
                  );
                })}
                <View style={fontScale >= 1.5 ? styles.matchButtonsStacked : styles.matchButtons}>
                  <AppButton size="compact" style={styles.matchButton} variant="secondary" onPress={() => setSavedMatch(null)}>Cancel</AppButton>
                  <AppButton size="compact" style={styles.matchButton} disabled={!!busy} onPress={() => {
                    setSavedMatch(null);
                    if (busy || !savedMatch || !matchStop || !matchCandidate ||
                      current.current?.id !== savedMatch.draftId || current.current.userId !== savedMatch.userId) return;
                    const { id, name, address } = matchCandidate;
                    void updateStop({ ...matchStop, reviewed: true, resolution: matchCandidate, issue: undefined,
                      confirmedSavedStop: { id, name, address } });
                  }}>Use Saved Stop</AppButton>
                </View>
              </ScrollView>
            </AppCard>
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
      <Modal
        visible={photoSourceOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setPhotoSourceOpen(false)}
      >
        <View style={{ flex: 1, justifyContent: "flex-end", padding: 16, backgroundColor: "#0008" }}>
          <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Close photo sources" onPress={() => setPhotoSourceOpen(false)} />
          <AppCard contentStyle={{ padding: 16, gap: 10 }}>
            <Text accessibilityRole="header" style={[styles.title, text]}>Add Manifest Photos</Text>
            {photoSources.map(source => (
              <AppButton key={source.value} variant="secondary" onPress={() => {
                setPhotoSourceOpen(false);
                void choosePhotos(source.value);
              }}>
                {source.label}
              </AppButton>
            ))}
            <AppButton variant="tertiary" onPress={() => setPhotoSourceOpen(false)}>Cancel</AppButton>
          </AppCard>
        </View>
      </Modal>
      <Modal visible={Boolean(mergeSourceId)} animationType="slide" presentationStyle="pageSheet"
        onRequestClose={() => setMergeSourceId(null)}>
        <SafeAreaProvider>
          <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]} accessibilityViewIsModal
            onAccessibilityEscape={() => setMergeSourceId(null)}>
            <View style={[styles.photoHeader, { borderBottomColor: colors.border }]}>
              <Text style={[styles.title, text, { flex: 1 }]}>Merge delivery</Text>
              <AppButton size="compact" variant="tertiary" onPress={() => setMergeSourceId(null)}>Cancel</AppButton>
            </View>
            <ScrollView contentContainerStyle={styles.content}>
              <Text style={muted}>Choose another delivery to merge into {draft?.stops.find(stop => stop.id === mergeSourceId)?.name || "this delivery"}. Its name, address and position will be kept. All shipment records are preserved.</Text>
              {draft?.stops.filter(stop => stop.id !== mergeSourceId && !stop.excluded).map(target => (
                <AppButton key={target.id} variant="secondary" disabled={!!busy}
                  accessibilityLabel={`Merge with ${target.name || "delivery"}, ${manifestAddress(target)}`}
                  style={{ padding: 14, justifyContent: "flex-start" }}
                  onPress={() => confirmMerge(mergeSourceId, target.id)}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={[styles.name, text]}>{target.name || "Delivery"}</Text>
                    <Text style={muted}>{displayRouteEndpointAddress(manifestAddress(target))}</Text>
                  </View>
                  <AppIcon name="chevronRight" color={colors.textSecondary} size={20} />
                </AppButton>
              ))}
            </ScrollView>
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
      <NavigationStopIntel
        stop={intelStop}
        onClose={() => setIntelStop(null)}
        returnLabel="Back to Manifest"
      />
      <Modal
        visible={!!mapStop}
        onRequestClose={() => setMapStop(null)}
        animationType="slide"
        presentationStyle="fullScreen"
      >
        <SafeAreaProvider>
          <SafeAreaView
            style={[styles.screen, { backgroundColor: colors.background }]}
            accessibilityViewIsModal
            onAccessibilityEscape={() => setMapStop(null)}
          >
            <View style={[styles.photoHeader, { borderBottomColor: colors.border, flexDirection: "column", alignItems: "flex-start" }]}>
              <DestinationBackButton label="Back to Manifest" onPress={() => setMapStop(null)} />
              <Text style={[styles.name, text]}>Delivery location</Text>
            </View>
            {mapStop?.resolution ? (
              <>
                <View style={{ padding: 16, gap: 6 }}>
                  <Text style={[styles.name, text]}>{manifestDisplayName(mapStop) || "Residential delivery"}</Text>
                  <Text style={muted}>{displayRouteEndpointAddress(manifestAddress(mapStop))}</Text>

                </View>
                <View style={{ flex: 1 }}>
                <MapView
                  key={mapStop.id}
                  mapType={previewMapType}
                  style={{ flex: 1 }}
                  initialRegion={{
                    latitude: mapStop.resolution.lat,
                    longitude: mapStop.resolution.lng,
                    latitudeDelta: 0.006,
                    longitudeDelta: 0.006,
                  }}
                  userInterfaceStyle={colorScheme}
                  showsUserLocation={false}
                  showsMyLocationButton={false}
                  toolbarEnabled={false}
                >
                  <Marker
                    coordinate={{ latitude: mapStop.resolution.lat, longitude: mapStop.resolution.lng }}
                    title={manifestDisplayName(mapStop) || "Delivery location"}
                    description={displayRouteEndpointAddress(manifestAddress(mapStop))}
                    anchor={STOP_MARKER_ANCHOR}
                  ><StopMapMarker /></Marker>
                </MapView>
                <View style={{ position: "absolute", right: 16, bottom: 24 }}>
                  <AppCard clipContent elevation="floating">
                    <AppButton size="icon" variant="tertiary" style={{ width: 56, height: 56 }}
                      accessibilityLabel={previewMapType === "standard" ? "Switch to satellite map" : "Switch to standard map"}
                      onPress={() => setPreviewMapType(previewMapType === "standard" ? "hybrid" : "standard")}>
                      <AppIcon name={previewMapType === "standard" ? "map" : "satellite"} size={26}
                        color={previewMapType === "hybrid" ? colors.accent : colors.textPrimary} />
                    </AppButton>
                  </AppCard>
                </View>
                </View>
              </>
            ) : null}
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
      <Modal
        visible={!!selectedPage}
        onRequestClose={() => setSource(null)}
        animationType="fade"
        presentationStyle="fullScreen"
      >
        <SafeAreaProvider>
          <SafeAreaView
            style={[styles.screen, { backgroundColor: colors.background }]}
            accessibilityViewIsModal
            onAccessibilityEscape={() => setSource(null)}
          >
            <View style={[styles.photoHeader, { borderBottomColor: colors.border }]}>
              <Text accessibilityRole="header" style={[styles.name, text, { flex: 1 }]}>Manifest photo</Text>
              <AppButton
                variant="secondary"
                size="icon"
                style={{ borderRadius: 24 }}
                accessibilityLabel="Close photo preview"
                onPress={() => setSource(null)}
              >
                <AppIcon name="close" color={colors.textPrimary} size={22} />
              </AppButton>
            </View>
            <View style={styles.photoCanvas}>
              {selectedPage && userId ? (
                <ManifestPageImage
                  key={selectedPage.uri}
                  userId={userId}
                  photo={selectedPage}
                  style={styles.photoImage}
                />
              ) : null}
            </View>
            <View style={styles.photoFooter}>
              <AppButton size="compact" variant="tertiary" onPress={() => setSource(null)}>
                Done
              </AppButton>
            </View>
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
      <Modal visible={!!editing} onRequestClose={() => { Keyboard.dismiss(); setEditing(null); }} animationType="slide">
        <SafeAreaProvider style={{ backgroundColor: colors.background }}>
          <SafeAreaView
            accessibilityViewIsModal
            edges={Platform.OS === "android" && keyboardTop !== null && keyboardTop > 0
              ? ["top", "left", "right"] : undefined}
            style={[
              styles.screen,
              { backgroundColor: colors.background },
              // Cap the form at the keyboard edge without resizing an already smaller Android window.
              Platform.OS === "android" && keyboardTop !== null && keyboardTop > 0 && { maxHeight: keyboardTop },
            ]}
          >
            <View style={[styles.photoHeader, Platform.OS === "android" ? styles.androidEditHeader : styles.editHeader, { borderBottomColor: colors.border, flexWrap: "wrap" }]}>
              <Text accessibilityRole="header" style={[styles.title, text, { flex: 1, minWidth: 130 }]}>Edit delivery</Text>
              {keyboardTop !== null ? (
                <AppButton size="compact" variant="tertiary" onPress={() => Keyboard.dismiss()}>
                  Hide Keyboard
                </AppButton>
              ) : null}
            </View>
            <ScrollView
              automaticallyAdjustKeyboardInsets={Platform.OS === "ios"}
              contentContainerStyle={[styles.editContent, Platform.OS === "android" && styles.androidEditContent]}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="none"
            >
              {editing
                ? manifestDeliveryFields.map((field) => (
                    <View
                      key={field}
                      style={field === "state" || field === "postalCode" ? styles.editShortField : styles.editFullRow}
                    >
                      <Text style={muted}>
                        {
                          {
                            name: "Business or consignee (optional)",
                            street: "Street address",
                            city: "City",
                            state: "State / region",
                            postalCode: "Postal code",
                          }[field]
                        }
                      </Text>
                      <TextInput
                        accessibilityLabel={field}
                        value={editing[field]}
                        onChangeText={(value) => setEditing({ ...editing, [field]: value })}
                        style={input}
                        keyboardAppearance={colorScheme}
                        autoCorrect={false}
                        returnKeyType="done"
                        onSubmitEditing={() => Keyboard.dismiss()}
                      />
                    </View>
                  ))
                : null}
              <View style={[styles.actions, styles.editFullRow]}>
                <AppButton size="compact" disabled={!canSaveDelivery}
                  style={styles.stopAction} textStyle={styles.stopActionLabel}
                  onPress={() => {
                    if (!editing || !canSaveDelivery) return;
                    const next = {
                      ...editing,
                      reviewed: true,
                      resolution: undefined,
                      candidates: [],
                      issue: undefined,
                      confirmedSavedStop: undefined,
                    };
                    Keyboard.dismiss();
                    setEditing(null);
                    void updateStop(next, true);
                  }}>
                  Save and find location
                </AppButton>
                <AppButton size="compact" variant="secondary"
                  style={[styles.stopAction, { borderColor: colors.textSecondary }]}
                  textStyle={styles.stopActionLabel}
                  onPress={() => { Keyboard.dismiss(); setEditing(null); }}>
                  Cancel
                </AppButton>
              </View>
            </ScrollView>
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1 },
  privacyLink: { alignSelf: "flex-start", paddingHorizontal: 0 },
  privacySection: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12, gap: 4 },
  editHeader: { minHeight: 69 },
  // Keep field positions stable as the keyboard opens. Preserve the 44-point tap targets.
  androidEditHeader: { minHeight: 51, paddingVertical: 3 },
  androidEditContent: { paddingVertical: 6, rowGap: 5 },
  androidEditInput: { paddingVertical: 5, marginTop: 2 },
  editContent: {
    flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end",
    paddingHorizontal: 18, paddingVertical: 12, gap: 10,
  },
  editFullRow: { width: "100%" },
  editShortField: { flexBasis: 156, flexGrow: 1, flexShrink: 1 },
  photoHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexShrink: 0,
    padding: 12,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  photoCanvas: { flex: 1, minHeight: 0 },
  photoImage: { width: "100%", height: "100%" },
  photoFooter: { flexShrink: 0, alignItems: "center", padding: 16 },
  status: {
    alignSelf: "flex-start",
    fontSize: 13,
    fontWeight: "600",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  summary: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 12, gap: 12 },
  content: { padding: 18, gap: 14, paddingBottom: 36 },
  title: { fontSize: 22, fontWeight: "600" },
  name: { fontSize: 16, lineHeight: 22, fontWeight: "600" },
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, overflow: "hidden" },
  cardSummary: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14, minHeight: 72 },
  cardSummaryCopy: { flex: 1, gap: 4 },
  suggestionRow: { borderTopWidth: StyleSheet.hairlineWidth },
  cardDetails: { borderTopWidth: StyleSheet.hairlineWidth, padding: 14, gap: 10 },
  summaryStatus: { fontSize: 12, lineHeight: 16, fontWeight: "600" },
  reviewMessage: { textAlign: "center" },
  reviewAction: { alignSelf: "center", maxWidth: "100%", borderRadius: 22 },
  removeImport: { marginTop: 14 },
  utilityAction: { borderRadius: 22, flexShrink: 1 },
  photoCard: { padding: 12, gap: 8 },
  photoRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  thumb: { width: 100, height: 130, borderRadius: 8 },
  actions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  stopActionOutline: { borderWidth: 1 },
  stopAction: { paddingHorizontal: 10, borderWidth: 1 },
  matchBackdrop: {
    flex: 1, alignItems: "center", justifyContent: "center",
    paddingHorizontal: 22, paddingVertical: 16, backgroundColor: "#0009",
  },
  matchDialog: { width: "100%", maxWidth: 384, flexShrink: 1, borderRadius: 30 },
  matchSurface: { flexShrink: 1, borderRadius: 30 },
  matchContent: { padding: 20, gap: 16 },
  matchTitle: { fontSize: 20, fontWeight: "600" },
  matchButtons: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 10 },
  matchButtonsStacked: { gap: 10 },
  matchButton: { borderRadius: 24, maxWidth: "100%" },
  matchAction: { paddingVertical: 12, justifyContent: "flex-start", borderWidth: 1 },
  stopActionLabel: { ...Typography.supporting, fontWeight: "700" },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, fontSize: 18, marginTop: 4, minHeight: 44 },
});
