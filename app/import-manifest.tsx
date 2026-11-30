import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  Image,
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
  refreshManifestSavedMatches,
  manifestChoicesForStop,
  manifestCandidateTownNote,
  manifestAddress,
  manifestNeedsReview,
  manifestReviewMessage,
  mergeManifestStops,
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

export default function ImportManifest() {
  const { colors, colorScheme } = useAppTheme();
  const { userId, isReady, isStale, carryForward, startFresh, addManifest } = useTodayRoute();
  const router = useRouter();
  const [draft, setDraft] = useState<ManifestDraft | null>(null);
  const current = useRef<ManifestDraft | null>(null);
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<ManifestStop | null>(null);
  const [expandedStop, setExpandedStop] = useState<string | null>(null);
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
    const controller = new AbortController();
    operation.current = controller;
    current.current = null;
    setDraft(null);
    setAllowed(null);
    setEditing(null);
    setSource(null);
    setIntelStop(null);
    setMapStop(null);
    setError("");
    setBusy("");
    locked.current = false;
    if (!userId || !isReady) return;
    void (async () => {
      try {
        const access = await manifestAccess(controller.signal);
        if (g !== generation.current) return;
        setAllowed(access);
        if (!access) return;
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
          setAllowed(false);
          setError("Manifest intake is not available yet. Your existing route is unchanged.");
        }
      }
    })();
    return () => {
      generation.current = g + 1;
      controller.abort();
      operation.current?.abort();
    };
  }, [userId, isReady]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "background" && interruptible.current) operation.current?.abort();
    });
    return () => sub.remove();
  }, []);
  async function commit(next: ManifestDraft, g: number) {
    if (g !== generation.current || operation.current?.signal.aborted) return;
    // Save before publishing UI state. A failed write never looks like saved work.
    await saveManifestDraft(next);
    if (g === generation.current) {
      current.current = next;
      setDraft(next);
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
      if (g === generation.current) setBusy("");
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
      await commit(d, g);
      for (const stop of d.stops) {
        if (signal.aborted || g !== generation.current) return;
        if (stop.excluded || stop.resolution || manifestNeedsReview(stop)) continue;
        setBusy("Finding delivery locations…");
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
      }
    });
  }
  async function retryUnresolvedLookups() {
    await run("Retrying unresolved lookups…", async (g, signal) => {
      let d = current.current!;
      const pending = d.stops.filter(s => !s.excluded && !s.resolution && !manifestNeedsReview(s));
      for (const [index, stop] of pending.entries()) {
        if (signal.aborted || g !== generation.current) return;
        setBusy(`Retrying lookup ${index + 1} of ${pending.length}…`);
        const resolved = await resolveManifestStop(stop, signal);
        if (signal.aborted || g !== generation.current) return;
        d = { ...d, stops: d.stops.map(s => s.id === stop.id ? resolved : s) };
        await commit(d, g);
      }
    });
  }
  async function updateStop(nextStop: ManifestStop, find = false) {
    await run(find ? "Finding delivery…" : "Saving stop…", async (g, signal) => {
      let d = current.current!;
      await commit(
        {
          ...d,
          stops: d.stops.some((s) => s.id === nextStop.id)
            ? d.stops.map((s) => (s.id === nextStop.id ? nextStop : s))
            : [...d.stops, nextStop],
        },
        g,
      );
      if (find) {
        const resolved = await resolveManifestStop(nextStop, signal);
        d = current.current!;
        await commit({ ...d, stops: d.stops.map((s) => (s.id === nextStop.id ? resolved : s)) }, g);
      }
    });
  }
  const selected = draft?.stops.filter((s) => !s.excluded) ?? [];
  const unresolved = selected.filter((s) => manifestNeedsReview(s) || !s.resolution);
  const pagesNeedAttention = draft?.photos.some(
    (p) => !p.result || (p.result.status !== "complete" && !p.reviewedPartial),
  );
  async function add() {
    if (isStale) {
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
        ready.some((s) => !s.resolution || manifestNeedsReview(s)) ||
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
      );
      if (g !== generation.current) return;
      await clearManifestDraft(d.userId);
      current.current = null;
      setDraft(null);
      Alert.alert(
        "Manifest added",
        `${result.added} stops added. ${result.duplicates} already in your route.`,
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
                <Text
                  style={muted}
                >{`${draft.stops.length} stops · ${unresolved.length} need attention`}</Text>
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
                        disabled={!!busy || index === 0}
                        onPress={() =>
                          changePages(() => {
                            void run("Moving page…", async (g) => {
                              const d = current.current!;
                              const photos = [...d.photos];
                              [photos[index - 1], photos[index]] = [
                                photos[index],
                                photos[index - 1],
                              ];
                              await commit({ ...d, photos, stops: [] }, g);
                            });
                          })
                        }
                      >
                        Move up
                      </AppButton>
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
                      (draft.stops.length ? "Retry unread pages and locations" : "Read Manifest")}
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
                <Text style={[styles.title, text]}>Review stops</Text>
                {draft.stops.some(s => !s.excluded && !s.resolution && !manifestNeedsReview(s)) ? (
                  <AppButton variant="secondary" disabled={!!busy} onPress={() => void retryUnresolvedLookups()}>
                    {busy || "Retry unresolved lookups"}
                  </AppButton>
                ) : null}
              </>
            ) : null}
            {draft.photos.some((p) => p.result) ? (
              <AppButton
                variant="secondary"
                disabled={!!busy}
                onPress={() => {
                  const stop: ManifestStop = {
                    id: `manifest:manual:${Crypto.randomUUID()}`,
                    name: "",
                    street: "",
                    city: "",
                    state: "",
                    postalCode: "",
                    shipments: [],
                    reviewed: false,
                    excluded: false,
                    candidates: [],
                  };
                  setEditing(stop);
                }}
              >
                Add missing delivery
              </AppButton>
            ) : null}
            {draft.stops.map((s, index) => (
              <View
                key={s.id}
                style={[
                  styles.card,
                  { borderColor: colors.border, opacity: s.excluded ? 0.55 : 1 },
                ]}
              >
                <Text style={[styles.name, text]}>
                  {index + 1}. {s.name || s.street || "Unreadable delivery"}
                </Text>
                <Text style={muted}>{abbreviateAddress(manifestAddress(s))}</Text>
                <Text
                  style={[
                    styles.status,
                    { color: colors.textSecondary, backgroundColor: colors.surfaceElevated },
                  ]}
                >
                  {s.excluded
                    ? "Excluded"
                    : s.resolution && !manifestNeedsReview(s)
                      ? s.resolution.freightIqStop
                        ? "Saved FreightIQ stop"
                        : "Address located"
                      : "Needs attention"}
                </Text>
                {manifestReviewMessage(s) ? (
                  <Text style={muted}>{manifestReviewMessage(s)}</Text>
                ) : null}
                <AppButton
                  size="compact"
                  variant={
                    !s.excluded && (!s.resolution || manifestNeedsReview(s))
                      ? "primary"
                      : "secondary"
                  }
                  style={{ alignSelf: "flex-start" }}
                  onPress={() => setExpandedStop(expandedStop === s.id ? null : s.id)}
                  accessibilityState={{ expanded: expandedStop === s.id }}
                >
                  {expandedStop === s.id
                    ? "Close details"
                    : s.excluded || s.resolution
                      ? "Details ›"
                      : "Review location ›"}
                </AppButton>
                {expandedStop === s.id ? (
                  <>
                    {manifestNeedsReview(s) && !s.excluded ? (
                      <Text style={muted}>Check the extracted name and address.</Text>
                    ) : null}
                    {!s.resolution && !s.excluded && !manifestChoicesForStop(s).length ? (
                      <Text style={muted}>
                        No matching delivery address found. Check the street and ZIP code or retry.
                      </Text>
                    ) : null}
                    <View style={styles.actions}>
                      <AppButton
                        size="compact"
                        variant="tertiary"
                        disabled={!!busy}
                        onPress={() => setEditing({ ...s })}
                      >
                        Edit
                      </AppButton>
                      <AppButton
                        size="compact"
                        variant="tertiary"
                        disabled={!!busy}
                        onPress={() => {
                          void updateStop({ ...s, excluded: !s.excluded });
                        }}
                      >
                        {s.excluded ? "Include" : "Exclude"}
                      </AppButton>
                      <AppButton
                        size="compact"
                        variant="tertiary"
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
                      {!s.resolution && !s.excluded ? (
                        <AppButton
                          size="compact"
                          variant="tertiary"
                          disabled={!!busy || manifestNeedsReview(s)}
                          onPress={() => {
                            void updateStop(s, true);
                          }}
                        >
                          Retry lookup
                        </AppButton>
                      ) : null}
                    </View>
                    {!s.resolution && !s.excluded
                      ? manifestChoicesForStop(s).map((c) => (
                          <AppButton
                            key={c.id}
                            variant="secondary"
                            disabled={!!busy || manifestNeedsReview(s)}
                            onPress={() => {
                              void updateStop({ ...s, resolution: c, issue: undefined });
                            }}
                            style={{ paddingVertical: 12, justifyContent: "flex-start" }}
                          >
                            <View style={{ flex: 1, gap: 4 }}>
                              <Text style={[text, { fontWeight: "600" }]}>
                                {c.freightIqStop ? "Saved FreightIQ stop" : "Address match"}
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
                        variant="tertiary"
                        disabled={!!busy || !index}
                        onPress={() => {
                          void run("Moving stop…", async (g) => {
                            const d = current.current!;
                            const stops = [...d.stops];
                            [stops[index - 1], stops[index]] = [stops[index], stops[index - 1]];
                            await commit({ ...d, stops }, g);
                          });
                        }}
                      >
                        Move up
                      </AppButton>
                      {index < draft.stops.length - 1 ? (
                        <AppButton
                          size="compact"
                          variant="tertiary"
                          disabled={!!busy}
                          onPress={() =>
                            Alert.alert(
                              "Combine deliveries?",
                              "Combine this delivery with the next entry. You can edit the combined address before adding it.",
                              [
                                { text: "Cancel", style: "cancel" },
                                {
                                  text: "Combine",
                                  onPress: () => {
                                    void run("Combining…", async (g) => {
                                      const d = current.current!;
                                      const stops = [...d.stops];
                                      stops.splice(
                                        index,
                                        2,
                                        mergeManifestStops(stops[index], stops[index + 1]),
                                      );
                                      await commit({ ...d, stops }, g);
                                    });
                                  },
                                },
                              ],
                            )
                          }
                        >
                          Combine with next
                        </AppButton>
                      ) : null}
                      {s.shipments.length > 1 ? (
                        <AppButton
                          size="compact"
                          variant="tertiary"
                          disabled={!!busy}
                          onPress={() => {
                            void run("Separating…", async (g) => {
                              const d = current.current!;
                              const stops = [...d.stops];
                              stops.splice(index, 1, ...splitManifestStop(s));
                              await commit({ ...d, stops }, g);
                            });
                          }}
                        >
                          {`Separate ${s.shipments.length} shipments`}
                        </AppButton>
                      ) : null}
                    </View>
                  </>
                ) : null}
              </View>
            ))}
            {draft.stops.length ? (
              <>
                <Text style={muted}>
                  {unresolved.length
                    ? `${unresolved.length} selected entries still need attention.`
                    : "Selected stops are ready."}
                </Text>
                <AppButton
                  disabled={
                    !!busy || !selected.length || !!unresolved.length || !!pagesNeedAttention
                  }
                  onPress={() => {
                    void add();
                  }}
                >
                  {`Add ${selected.length} Stops to Route`}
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
      <Modal visible={!!editing} onRequestClose={() => setEditing(null)} animationType="slide">
        <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Text style={[styles.title, text]}>Check delivery</Text>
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
                  };
                  setEditing(null);
                  void updateStop(next, true);
                }
              }}
            >
              Save and find location
            </AppButton>
            <AppButton variant="tertiary" onPress={() => setEditing(null)}>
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
  name: { fontSize: 18, fontWeight: "600" },
  card: { padding: 14, borderWidth: 1, borderRadius: 14, gap: 10 },
  thumb: { width: 100, height: 130, borderRadius: 8 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  input: { borderWidth: 1, borderRadius: 10, padding: 12, fontSize: 18, marginTop: 6 },
});
