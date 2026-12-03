import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  Image,
  Keyboard,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { Stack, useRouter } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import * as Crypto from "expo-crypto";
import MapView, { Marker } from "react-native-maps";
import { STOP_MARKER_ANCHOR, StopMapMarker } from "@/components/freightiq-map-markers";
import { NavigationStopIntel } from "@/components/navigation-stop-intel";
import type { TodayRouteStop } from "@/utils/todays-route";
import { AppCard } from "@/components/ui/app-card";
import { AppIcon } from "@/components/ui/app-icon";
import { AppButton } from "@/components/ui/app-button";
import { useAppTheme } from "@/context/theme-context";
import { useTodayRoute } from "@/context/todays-route-context";
import { abbreviateAddress } from "@/utils/address-display";
import { manifestDeliveryKey } from "@/utils/manifest-identity";
import {
  groupManifestPages,
  coalesceManifestStops,
  refreshManifestSavedMatches,
  manifestChoicesForStop,
  manifestCandidateTownNote,
  manifestAddress,
  manifestUnit,
  selectManifestMatch,
  manifestPossibleSavedMatch,
  manifestNeedsReview,
  manifestReviewMessage,
  mergeSelectedManifestStops,
  splitManifestStop,
  MANIFEST_MAX_PHOTOS,
  type ManifestStop,
} from "@/utils/manifest-intake";
import {
  clearManifestDraft,
  keepManifestPhoto,
  loadManifestDraft,
  removeManifestPhoto,
  saveManifestDraft,
  type ManifestDraft,
} from "@/utils/manifest-storage";
import {
  extractManifestPhoto,
  manifestAccess,
  resolveManifestStop,
} from "@/utils/manifest-service";

function manifestStreetSummary(street: string): string {
  const withoutLeadingUnit = street.replace(/^(?:unit|suite|ste|apt|apartment|#)\.?\s*[a-z0-9-]+\s*,?\s*(?=\d)/i, "");
  const summary = withoutLeadingUnit.split(/\s+(?:(?:unit|suite|ste|apt|apartment)\b|#)/i)[0];
  return abbreviateAddress(manifestUnit(street) && summary === withoutLeadingUnit
    ? summary.replace(/\s+[a-z]$/i, "") : summary);
}

export default function ImportManifest() {
  const { colors, colorScheme } = useAppTheme();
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
  const [expandedStop, setExpandedStop] = useState<string | null>(null);
  const [mergeSourceId, setMergeSourceId] = useState<string | null>(null);
  const [mergeNotice, setMergeNotice] = useState("");
  useEffect(() => {
    if (!mergeNotice) return;
    const timer = setTimeout(() => setMergeNotice(""), 8000);
    return () => clearTimeout(timer);
  }, [mergeNotice]);
  const [showPages, setShowPages] = useState(false);
  const [intelStop, setIntelStop] = useState<TodayRouteStop | null>(null);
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
    setAllowed(null);
    setEditing(null);
    setMergeSourceId(null);
    setSource(null);
    setIntelStop(null);
    setMapStop(null);
    setError("");
    setBusy("");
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
  async function commit(next: ManifestDraft, g: number) {
    if (g !== generation.current || operation.current?.signal.aborted) return;
    const previousStops = current.current?.stops ?? [];
    const beforeCount = Math.max(previousStops.length, next.stops.length);
    const previousShipments = previousStops.reduce((count, stop) => count + stop.shipments.length, 0);
    next = { ...next, stops: coalesceManifestStops(next.stops) };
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
  async function choosePhotos(camera: boolean) {
    await run(camera ? "Opening camera…" : "Opening photos…", async (g, signal) => {
      const d = current.current!;
      if (d.photos.length >= MANIFEST_MAX_PHOTOS)
        throw new Error("Choose up to eight pages per manifest.");
      if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted)
        throw new Error("Allow camera access in Settings, or choose existing photos.");
      const result = camera
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 1 })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ["images"],
            allowsMultipleSelection: true,
            orderedSelection: true,
            selectionLimit: MANIFEST_MAX_PHOTOS - d.photos.length,
            quality: 1,
          });
      if (result.canceled || signal.aborted || g !== generation.current) return;
      let next = { ...d, photos: [...d.photos], stops: [] };
      for (const asset of result.assets.slice(0, MANIFEST_MAX_PHOTOS - d.photos.length)) {
        const prepared = await manipulateAsync(
          asset.uri,
          [
            {
              resize:
                asset.width > asset.height
                  ? { width: Math.min(asset.width, 2600) }
                  : { height: Math.min(asset.height, 2600) },
            },
          ],
          { compress: 0.88, format: SaveFormat.JPEG },
        );
        if (signal.aborted || g !== generation.current) return;
        const id = Crypto.randomUUID();
        const uri = await keepManifestPhoto(d.userId, id, prepared.uri);
        if (signal.aborted || g !== generation.current) {
          await removeManifestPhoto(d.userId, uri);
          return;
        }
        next.photos.push({ id, uri });
        await commit(next, g);
        next = { ...next, photos: [...next.photos] };
      }
    });
  }
  function changePages(action: () => void) {
    if (current.current?.stops.length)
      Alert.alert(
        "Rebuild the stop list?",
        "Changing pages will rebuild the list and clear your stop edits.",
        [
          { text: "Cancel", style: "cancel" },
          { text: "Continue", onPress: action },
        ],
      );
    else action();
  }
  async function readManifest() {
    await run("Reading manifest…", async (g, signal) => {
      let d = current.current!;
      for (let i = 0; i < d.photos.length; i++) {
        if (signal.aborted || g !== generation.current) return;
        if (d.photos[i].result) continue;
        setBusy(`Reading page ${i + 1} of ${d.photos.length}…`);
        const photo = d.photos[i];
        try {
          const result = await extractManifestPhoto(photo, signal);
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
      // Only add records not already reviewed, preserving manual merge/split decisions.
      const existingRecords = new Set(
        d.stops.flatMap((s) => s.shipments.map((r) => `${r.sourcePhotoId}:${r.sourceRecordIndex}`)),
      );
      const freshPages = d.photos.flatMap((p) =>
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
      const stops = [...d.stops, ...groupManifestPages(freshPages)];
      d = { ...d, stops };
      setPendingMatchIds(new Set(stops.filter(stop => !stop.excluded && !stop.resolution && !manifestNeedsReview(stop)).map(stop => stop.id)));
      await commit(d, g);
      for (const stop of d.stops) {
        if (signal.aborted || g !== generation.current) return;
        if (stop.excluded || stop.resolution || manifestNeedsReview(stop)) continue;
        setBusy("Finding saved stops and addresses…");
        try {
          const resolved = await resolveManifestStop(stop, signal);
          if (signal.aborted || g !== generation.current) return;
          d = { ...d, stops: d.stops.map((s) => (s.id === stop.id ? resolved : s)) };
        } catch {
          d = {
            ...d,
            stops: d.stops.map((s) =>
              s.id === stop.id ? { ...s, issue: "Location lookup failed. Retry this stop." } : s,
            ),
          };
        }
        await commit(d, g);
        setPendingMatchIds(previous => new Set([...previous].filter(id => id !== stop.id)));
      }
    });
  }
  async function refreshSavedStops() {
    await run("Rechecking stop list…", async (g, signal) => {
      let d = current.current!;
      const pending = d.stops.filter(s => !s.excluded && !manifestNeedsReview(s));
      setPendingMatchIds(new Set(pending.map(stop => stop.id)));
      let failures = 0;
      for (const [index, stop] of pending.entries()) {
        if (signal.aborted || g !== generation.current) return;
        setBusy(`Finding saved stops and addresses… ${index + 1} of ${pending.length}`);
        let resolved: ManifestStop;
        try { resolved = await resolveManifestStop(stop, signal, true); }
        catch {
          if (signal.aborted || g !== generation.current) return;
          failures++;
          setPendingMatchIds(previous => new Set([...previous].filter(id => id !== stop.id)));
          continue;
        }
        if (signal.aborted || g !== generation.current) return;
        d = { ...d, stops: d.stops.map(s => s.id === stop.id ? resolved : s) };
        await commit(d, g);
        setPendingMatchIds(previous => new Set([...previous].filter(id => id !== stop.id)));
      }
      await commit({ ...d, stops: coalesceManifestStops(d.stops) }, g);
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
      const justSelectedMatch = !find && !previousStop.resolution && Boolean(nextStop.resolution);
      if (g === generation.current && (inclusionChanged || justSelectedMatch)) {
        setExpandedStop(openId => openId === nextStop.id ? null : openId);
      }
      if (find) {
        setPendingMatchIds(new Set([nextStop.id]));
        const resolved = await resolveManifestStop(nextStop, signal, true);
        d = current.current!;
        await commit({ ...d, stops: d.stops.map((s) => (s.id === nextStop.id ? resolved : s)) }, g);
      }
    });
  }
  const selected = draft?.stops.filter((s) => !s.excluded) ?? [];
  const reviewStops = [...selected, ...(draft?.stops.filter((s) => s.excluded) ?? [])];
  const findingMatches = pendingMatchIds.size > 0;
  const unresolved = selected.filter((s) => manifestNeedsReview(s) || !s.resolution);
  const pagesNeedAttention = draft?.photos.some(
    (p) => !p.result || (p.result.status !== "complete" && !p.reviewedPartial),
  );
  function chooseImportAction() {
    if (!route.stops.length || isStale) { void add(); return; }
    Alert.alert("Import into Today’s Route", "Add new stops to your current route, or replace it with this manifest.", [
      { text: "Cancel", style: "cancel" },
      { text: "Add to Current Route", onPress: () => void add() },
      { text: "Replace Current Route", style: "destructive", onPress: () => {
        const expectedUpdatedAt = route.updatedAt;
        if (route.execution.status === "active") {
          Alert.alert("Navigation is active", "End navigation before replacing your route.");
          return;
        }
        Alert.alert("Replace current route?", "This removes all current route stops, their sequence and completion progress. Saved FreightIQ stops are kept.", [
          { text: "Cancel", style: "cancel" },
          { text: "Replace Route", style: "destructive", onPress: () => void add({ expectedUpdatedAt }) },
        ]);
      } },
    ]);
  }
  async function add(replacement?: { expectedUpdatedAt: string }) {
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
        ready.some((s) => !s.resolution || manifestNeedsReview(s) ||
          (s.resolution.freightIqStop && selectManifestMatch(s, [...s.candidates, s.resolution])?.id !== s.resolution.id)) ||
        d.photos.some((p) => !p.result || (p.result.status !== "complete" && !p.reviewedPartial))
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
        replacement,
      );
      if (g !== generation.current) return;
      await clearManifestDraft(d.userId);
      current.current = null;
      setDraft(null);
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
  const input = [
    styles.input,
    text,
    { backgroundColor: colors.surface, borderColor: colors.border },
  ];
  return (
    <SafeAreaView
      edges={["left", "right", "bottom"]}
      style={[styles.screen, { backgroundColor: colors.background }]}
    >
      <Stack.Screen options={{ title: "Import Manifest", headerBackTitle: "Route" }} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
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
          <Text style={muted}>Manifest intake is available to the owner test account only.</Text>
        ) : !draft ? (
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
                  <Text style={muted}>{findingMatches ? `${draft.stops.length} stops read` : `${draft.stops.length} stops · ${unresolved.length} need attention`}</Text>
                  {findingMatches ? <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <ActivityIndicator size="small" color={colors.accentStrong} />
                    <Text style={[muted, { flex: 1 }]}>Finding saved stops and addresses…</Text>
                  </View> : null}
                </View>
                <AppButton
                  size="compact"
                  variant="tertiary"
                  onPress={() => setShowPages(!showPages)}
                >
                  {showPages ? "Hide photos" : "Photos"}
                </AppButton>
              </View>
            ) : null}
            {!draft.stops.length || showPages ? (
              <>
                <Text style={muted}>
                  Photograph each page clearly. Photos are privately processed to read delivery
                  names and addresses.
                </Text>
                <View style={styles.actions}>
                  <AppButton
                    variant="secondary"
                    disabled={!!busy}
                    onPress={() =>
                      changePages(() => {
                        void choosePhotos(true);
                      })
                    }
                  >
                    Take Photo
                  </AppButton>
                  <AppButton
                    variant="secondary"
                    disabled={!!busy}
                    onPress={() =>
                      changePages(() => {
                        void choosePhotos(false);
                      })
                    }
                  >
                    Choose Photos
                  </AppButton>
                </View>
                {draft.photos.map((p, index) => (
                  <View key={p.id} style={[styles.card, { borderColor: colors.border }]}>
                    <Pressable
                      accessibilityLabel={`View page ${index + 1}`}
                      onPress={() => setSource(p.uri)}
                    >
                      <Image source={{ uri: p.uri }} style={styles.thumb} />
                    </Pressable>
                    <Text style={text}>
                      Page {index + 1}
                      {p.result ? ` · ${p.result.shipments.length} shipment records` : ""}
                    </Text>
                    {p.error ? <Text style={{ color: colors.danger }}>{p.error}</Text> : null}
                    {p.result?.status !== "complete" && p.result ? (
                      <Text style={{ color: colors.danger }}>
                        This page is {p.result.status}. Replace it with a clearer photo, or remove
                        it explicitly before importing.
                      </Text>
                    ) : null}
                    <View style={styles.actions}>
                      <AppButton
                        size="compact"
                        variant="tertiary"
                        disabled={!!busy}
                        onPress={() =>
                          changePages(() => {
                            void run("Removing page…", async (g) => {
                              const d = current.current!;
                              await commit(
                                {
                                  ...d,
                                  photos: d.photos.filter((photo) => photo.id !== p.id),
                                  stops: [],
                                },
                                g,
                              );
                              await removeManifestPhoto(d.userId, p.uri);
                            });
                          })
                        }
                      >
                        Remove page
                      </AppButton>
                      {p.result?.status === "partial" && !p.reviewedPartial ? (
                        <AppButton
                          variant="tertiary"
                          size="compact"
                          disabled={!!busy}
                          onPress={() =>
                            Alert.alert(
                              "Review incomplete page",
                              "Check this source photo and account for every delivery. Add or correct any missing entries before importing.",
                              [
                                { text: "Cancel", style: "cancel" },
                                {
                                  text: "I checked this page",
                                  onPress: () => {
                                    void run("Saving review…", async (g) => {
                                      const d = current.current!;
                                      await commit(
                                        {
                                          ...d,
                                          photos: d.photos.map((photo) =>
                                            photo.id === p.id
                                              ? { ...photo, reviewedPartial: true }
                                              : photo,
                                          ),
                                        },
                                        g,
                                      );
                                    });
                                  },
                                },
                              ],
                            )
                          }
                        >
                          Review partial page
                        </AppButton>
                      ) : null}
                    </View>
                  </View>
                ))}
                {draft.photos.length ? (
                  <AppButton
                    disabled={!!busy}
                    loading={!!busy}
                    onPress={() => {
                      void readManifest();
                    }}
                  >
                    {busy ||
                      (draft.stops.length ? "Read remaining pages" : "Read Manifest")}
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
                <Text style={[styles.title, text]}>Review stops</Text>
                <Text style={muted}>Check names, addresses and matches here. After import, add extra stops and sequence your route in Today’s Route.</Text>
              </>
            ) : null}
            {reviewStops.map((s, index) => (
              <View
                key={s.id}
                style={[
                  styles.card,
                  { borderColor: colors.border, opacity: s.excluded ? 0.55 : 1 },
                ]}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${index + 1}. ${s.name || "Delivery"}, ${abbreviateAddress(s.street)}${s.excluded ? ", excluded" : pendingMatchIds.has(s.id) ? ", looking for a match" : !s.resolution || manifestNeedsReview(s) ? ", needs attention" : ""}`}
                  accessibilityState={{ expanded: expandedStop === s.id }}
                  onPress={() => setExpandedStop(expandedStop === s.id ? null : s.id)}
                  style={({ pressed }) => [styles.cardSummary, { opacity: pressed ? 0.65 : 1 }]}
                >
                  <View style={styles.cardSummaryCopy}>
                    <Text style={[styles.name, text]}>{index + 1}. {s.name || "Unreadable delivery"}</Text>
                    <Text style={muted}>{manifestStreetSummary(s.street) || "Street address missing"}</Text>
                    {s.shipments.length > 1 ? <Text style={[styles.summaryStatus, { color: colors.accentStrong }]}>{s.shipments.length} shipments combined · 1 stop</Text> : null}
                    <Text style={[styles.summaryStatus, { color: pendingMatchIds.has(s.id) ? colors.textSecondary : !s.excluded && (!s.resolution || manifestNeedsReview(s)) ? colors.accentStrong : s.resolution?.freightIqStop ? colors.success : colors.textSecondary }]}>
                      {s.excluded ? "Excluded" : pendingMatchIds.has(s.id) ? "Looking for a match…" : manifestNeedsReview(s) ? "Check photo details" : s.resolution?.freightIqStop ? "Saved FreightIQ stop" : !s.resolution && manifestChoicesForStop(s).some(c => c.freightIqStop) ? "Needs attention · Possible saved stop match" : !s.resolution ? "Needs attention · Choose location" : "Address located"}
                    </Text>
                  </View>
                  <AppIcon name="chevronRight" color={colors.textSecondary} size={22}
                    style={expandedStop === s.id ? { transform: [{ rotate: "90deg" }] } : undefined} />
                </Pressable>
                {expandedStop === s.id ? (
                  <View style={[styles.cardDetails, { borderTopColor: colors.border }]}>
                    <Text style={muted}>{abbreviateAddress(manifestAddress(s))}</Text>
                    <Text style={[styles.status, { color: colors.textSecondary, backgroundColor: colors.surfaceElevated }]}>
                      {s.excluded ? "Excluded" : pendingMatchIds.has(s.id) ? "Looking for a match…" : s.resolution && !manifestNeedsReview(s)
                        ? s.resolution.freightIqStop ? "Saved FreightIQ stop" : "Address located"
                        : "Needs attention"}
                    </Text>
                    {s.resolution?.freightIqStop ? (
                      <Text style={[muted, { fontWeight: "600" }]}>Saved stop: {s.resolution.name}</Text>
                    ) : null}
                    {pendingMatchIds.has(s.id) ? null : !s.resolution && !s.excluded && !manifestNeedsReview(s) && manifestChoicesForStop(s).some(c => c.freightIqStop)
                      ? <Text style={[text, { fontWeight: "600" }]}>Possible Match</Text>
                      : manifestReviewMessage(s) ? <Text style={muted}>{manifestReviewMessage(s)}</Text> : null}
                    {!s.resolution && !s.excluded
                      ? manifestChoicesForStop(s).map((c) => (
                          <AppButton
                            key={c.id}
                            variant="secondary"
                            disabled={!!busy || manifestNeedsReview(s)}
                            onPress={() => {
                              const select = () => {
                                if (current.current?.id !== draft.id || current.current.userId !== draft.userId) return;
                                void updateStop({ ...s, resolution: c, issue: undefined,
                                  confirmedSavedStop: c.freightIqStop ? { id: c.id, name: c.name, address: c.address } : undefined });
                              };
                              if (c.freightIqStop) Alert.alert(manifestPossibleSavedMatch(s, c) ? "Confirm this location?" : "Use this saved stop?",
                                `Manifest: ${s.name || s.street}\n${manifestAddress(s)}\n\nSaved stop: ${c.name}\n${c.address}\n\nThis saved business name will appear in Today's Route.`,
                                [{ text: "Cancel", style: "cancel" }, { text: "Use Saved Stop", onPress: select }]);
                              else select();
                            }}
                            style={{ paddingVertical: 12, justifyContent: "flex-start" }}
                          >
                            <View style={{ flex: 1, gap: 4 }}>
                              <Text style={[text, { fontWeight: "600" }]}>
                                {manifestPossibleSavedMatch(s, c) ? "Possible saved stop match" : c.freightIqStop ? "Saved FreightIQ stop" : "Address match"}
                              </Text>
                              {c.freightIqStop ? <Text style={text}>{c.name}</Text> : null}
                              <Text style={muted}>{abbreviateAddress(c.address)}</Text>
                              {manifestCandidateTownNote(s, c) ? (
                                <Text style={muted}>{manifestCandidateTownNote(s, c)}</Text>
                              ) : null}
                            </View>
                          </AppButton>
                        ))
                      : null}
                    <View style={styles.actions}>
                      <AppButton
                        size="compact"
                        variant="secondary"
                        disabled={!!busy}
                        onPress={() => setEditing({ ...s })}
                      >
                        {manifestNeedsReview(s) && !s.excluded ? "Review Details" : "Edit"}
                      </AppButton>
                      <AppButton
                        size="compact"
                        variant="secondary"
                        disabled={!!busy}
                        onPress={() => {
                          void updateStop({ ...s, excluded: !s.excluded });
                        }}
                      >
                        {s.excluded ? "Include" : "Exclude"}
                      </AppButton>
                      <AppButton
                        size="compact"
                        variant="secondary"
                        onPress={() =>
                          setSource(
                            draft.photos.find((p) => p.id === s.shipments[0]?.sourcePhotoId)?.uri ??
                              null,
                          )
                        }
                      >
                        Source photo
                      </AppButton>
                      {s.resolution && !s.excluded ? (
                        <AppButton
                          size="compact"
                          variant="secondary"
                          disabled={!!busy}
                          onPress={() => {
                            setMapStop(s);
                          }}
                        >
                          View on Map
                        </AppButton>
                      ) : null}
                      {s.resolution?.freightIqStop && !s.excluded ? (
                        <AppButton size="compact" variant="secondary" disabled={!!busy}
                          onPress={() => {
                            const location = s.resolution!;
                            setIntelStop({ id: location.id, name: location.name, address: location.address,
                              lat: location.lat, lng: location.lng, freightIqStop: true,
                              status: "upcoming", completedAt: null });
                          }}>
                          View Stop Intel
                        </AppButton>
                      ) : null}
                      {!s.resolution && !s.excluded && !manifestNeedsReview(s) ? (
                        <AppButton
                          size="compact"
                          variant="secondary"
                          disabled={!!busy}
                          onPress={() => {
                            void updateStop(s, true);
                          }}
                        >
                          Retry lookup
                        </AppButton>
                      ) : null}
                    </View>
                    <View style={styles.actions}>
                      <AppButton
                        size="compact"
                        variant="secondary"
                        disabled={!!busy || s.excluded || !draft.stops.some(other => other.id !== s.id && !other.excluded)}
                        onPress={() => setMergeSourceId(s.id)}
                      >
                        Merge
                      </AppButton>
                      {s.shipments.length > 1 ? (
                        <AppButton
                          size="compact"
                          variant="secondary"
                          disabled={!!busy}
                          onPress={() => {
                            void run("Separating…", async (g) => {
                              const d = current.current!;
                              const stops = d.stops.flatMap(stop =>
                                stop.id === s.id ? splitManifestStop(stop) : [stop],
                              );
                              await commit({ ...d, stops }, g);
                            });
                          }}
                        >
                          {`Separate ${s.shipments.length} shipments`}
                        </AppButton>
                      ) : null}
                    </View>
                  </View>
                ) : null}
              </View>
            ))}
            <View style={styles.utilityActions}>
              {draft.stops.length ? (
                <AppButton variant="secondary" size="compact" style={styles.utilityAction}
                  disabled={!!busy} onPress={() => void refreshSavedStops()}>
                  Recheck Stop List
                </AppButton>
              ) : null}
            </View>
            {busy && draft.stops.length ? <Text accessibilityLiveRegion="polite" style={muted}>{busy}</Text> : null}
            {draft.stops.length ? (
              <>
                <Text style={muted}>
                  {findingMatches ? "Finding saved stops and addresses…" : unresolved.length
                    ? `${unresolved.length} selected entries still need attention.`
                    : "Selected stops are ready."}
                </Text>
                <AppButton
                  disabled={
                    !!busy || !selected.length || !!unresolved.length || !!pagesNeedAttention
                  }
                  onPress={() => {
                    chooseImportAction();
                  }}
                >
                  {route.stops.length ? "Import to Today’s Route" : `Add ${selected.length} Stops to Route`}
                </AppButton>
              </>
            ) : null}
            <AppButton
              variant="tertiary"
              disabled={!!busy}
              onPress={() =>
                Alert.alert(
                  "Discard this import?",
                  "Your existing route and original photos will remain.",
                  [
                    { text: "Cancel", style: "cancel" },
                    {
                      text: "Discard",
                      style: "destructive",
                      onPress: () => {
                        void run("Discarding…", async () => {
                          await clearManifestDraft(draft.userId);
                          current.current = null;
                          router.back();
                        });
                      },
                    },
                  ],
                )
              }
            >
              Discard import
            </AppButton>
          </>
        )}
      </ScrollView>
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
                  onPress={() => {
                    const sourceId = mergeSourceId;
                    const selectionDraft = current.current;
                    const source = selectionDraft?.stops.find(stop => stop.id === sourceId);
                    if (!source || !sourceId || !selectionDraft) { setMergeSourceId(null); return; }
                    Alert.alert("Merge these deliveries?",
                      `${source.name || "Delivery"}\n${manifestAddress(source)}\n\n${target.name || "Delivery"}\n${manifestAddress(target)}\n\nKeep the first delivery’s name, address and position. Review the combined delivery before adding it to your route.`,
                      [{ text: "Cancel", style: "cancel" }, { text: "Merge", onPress: () => {
                        setMergeSourceId(null);
                        void run("Merging deliveries…", async g => {
                          const d = current.current!;
                          if (d.id !== selectionDraft.id || d.userId !== selectionDraft.userId)
                            throw new Error("The import changed. Choose the deliveries again.");
                          await commit({ ...d, stops: mergeSelectedManifestStops(d.stops, sourceId, target.id) }, g);
                          setExpandedStop(sourceId);
                        });
                      } }]);
                  }}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={[styles.name, text]}>{target.name || "Delivery"}</Text>
                    <Text style={muted}>{abbreviateAddress(manifestAddress(target))}</Text>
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
              <AppButton variant="secondary" onPress={() => setMapStop(null)}>
                Back to Manifest
              </AppButton>
              <Text style={[styles.name, text]}>Delivery location</Text>
            </View>
            {mapStop?.resolution ? (
              <>
                <View style={{ padding: 16, gap: 6 }}>
                  <Text style={[styles.name, text]}>{mapStop.name || "Residential delivery"}</Text>
                  <Text style={muted}>{abbreviateAddress(manifestAddress(mapStop))}</Text>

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
                    title={mapStop.name || "Delivery location"}
                    description={abbreviateAddress(manifestAddress(mapStop))}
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
        visible={!!source}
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
              <Text style={[styles.name, text]}>Manifest photo</Text>
              <AppButton
                variant="secondary"
                accessibilityLabel="Close photo preview"
                onPress={() => setSource(null)}
              >
                ✕ Close
              </AppButton>
            </View>
            <View style={styles.photoCanvas}>
              {source ? (
                <Image
                  source={{ uri: source }}
                  style={styles.photoImage}
                  resizeMode="contain"
                  accessibilityLabel="Selected manifest photo"
                />
              ) : null}
            </View>
            <View style={styles.photoFooter}>
              <AppButton fullWidth onPress={() => setSource(null)}>
                Done
              </AppButton>
            </View>
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
      <Modal visible={!!editing} onRequestClose={() => { Keyboard.dismiss(); setEditing(null); }} animationType="slide">
        <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]}>
          <View style={[styles.photoHeader, { borderBottomColor: colors.border, flexWrap: "wrap" }]}>
            <Text style={[styles.title, text, { flex: 1, minWidth: 130 }]}>Edit delivery</Text>
            <AppButton size="compact" variant="tertiary" onPress={() => Keyboard.dismiss()}>Hide Keyboard</AppButton>
          </View>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
            {editing
              ? (["name", "street", "city", "state", "postalCode"] as const).map((field) => (
                  <View key={field}>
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
            <AppButton
              disabled={!editing?.street.trim() || !editing?.city.trim() || !editing?.state.trim()}
              onPress={() => {
                if (editing) {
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
                }
              }}
            >
              Save and find location
            </AppButton>
            <AppButton variant="tertiary" onPress={() => { Keyboard.dismiss(); setEditing(null); }}>
              Cancel
            </AppButton>
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1 },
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
  photoFooter: { flexShrink: 0, padding: 16 },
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
  cardDetails: { borderTopWidth: StyleSheet.hairlineWidth, padding: 14, gap: 10 },
  summaryStatus: { fontSize: 12, lineHeight: 16, fontWeight: "600" },
  utilityActions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 4, marginTop: 4 },
  utilityAction: { borderRadius: 22, flexShrink: 1 },
  thumb: { width: 100, height: 130, borderRadius: 8 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  input: { borderWidth: 1, borderRadius: 10, padding: 12, fontSize: 18, marginTop: 6 },
});
