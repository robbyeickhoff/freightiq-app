import { IntelExitContext, IntelExitPrompt, MapPreviewContext } from "@/components/intel-exit";
import { TextInput } from "@/components/ui/text-input";
import { intelInputBounds, intelInputScrollTarget } from "@/utils/intel-input-scroll";
import { useDisclosureScroll } from "@/hooks/use-disclosure-scroll";
import { stopReportTargets } from "@/utils/stop-report-targets";
import { StatusBar } from "expo-status-bar";
import { MapIcon } from "../../components/MapIcon";
import { rememberRecentStop } from "@/utils/recent-stops";
import { hasTemporaryReportId, loadStopChanges, pendingReportSnapshot } from "@/utils/stop-sync-queue";
import { PendingStopStatus, reopenSyncReview } from "@/components/stop-sync-status";
import { saveStopChange } from "@/utils/stop-sync";
import { STOP_MARKER_ANCHOR, StopMapMarker, DeliveryZoneMapMarker } from "@/components/freightiq-map-markers";
import { abbreviateAddress, displayStopName } from "@/utils/address-display";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { workingIntel } from "@/utils/stop-intel-storage";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { TabActions, useIsFocused, useNavigation, usePreventRemove } from "expo-router/react-navigation";
import { type PropsWithChildren, useContext, useLayoutEffect, useEffect, useMemo, useRef, useState } from "react";
import { disclosureScrollTarget } from "../../utils/disclosure-scroll";
import type { LayoutChangeEvent, StyleProp, TextInput as NativeTextInput, ViewStyle } from "react-native";
import {
  ActivityIndicator,
  BackHandler,
  Alert,
  AppState,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import MapView, { Marker, Region } from "react-native-maps";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { StopIntelSummary } from "../../components/stop-intel-summary";
import { StopRoadRestrictionEditor } from "../../components/stop-road-restriction-editor";
import { MoveStopEditor } from "../../components/move-stop-editor";
import { useTodayRoute } from "../../context/todays-route-context";
import { replaceMovedPin, replaceMovedDz, type StopDestination } from "../../utils/stop-relocation";
import { QuickIntelSheet, type QuickIntelSectionKey } from "../../components/quick-intel-sheet";
import { DestinationBackButton } from "@/components/ui/destination-back-button";
import { AppButton } from "../../components/ui/app-button";
import { AppCard } from "../../components/ui/app-card";
import { AppIcon } from "../../components/ui/app-icon";
import { Borders, Spacing, Typography } from "../../constants/theme";
import { useAppTheme } from "../../context/theme-context";
import { useReducedMotion } from "../../hooks/use-reduced-motion";
import { recordFoundingDriverActivity } from "../../utils/founding-driver-activity";
import {
  readFreightIqStop,
  readFreightIqStopReports,
  readOwnedFreightIqReport,
  readOwnedFreightIqStopEditor,
  type FreightIqOwnedReport,
} from "../../utils/freightiq-stop-reads";
import {
  deleteOwnedFreightIqReport,
  deleteOwnedFreightIqStop,
  restoreOwnedFreightIqStop,
  setFreightIqReportVote,
} from "../../utils/freightiq-stop-writes";
import {
  authenticateForAppLock,
  getAppLockCapability,
  getAppLockEnabled,
} from "../../utils/app-lock";
import {
  canMessagePhoneType,
  composeLegacyContact,
  CONTACT_PHONE_LABELS,
  CONTACT_PHONE_TYPES,
  type ContactPerson,
  type ContactPhone,
  dialablePhone,
  formatPhoneDisplay,
  formatPhoneInput,
  isValidPhone,
  phoneTypeLabel,
  readStructuredContact,
} from "../../utils/contact-check-in";
import { startupRecovery, supabase } from "../../utils/supabase";
import { hasOfflinePrivateNote, invalidateOfflinePrivateNote, unlockOfflinePrivateNote } from "@/utils/offline-private-notes";
import { NavigationDeliveryZone, OfflineDeliveryZoneMap } from "@/components/navigation-delivery-zone";
import { freightIqReadMessage, isFreightIqReadThrottled } from "../../utils/freightiq-read-protocol";
import {
  getOfflineStopSnapshot,
  offlineSnapshotNeedsRefresh,
} from "../../utils/offline-stop-snapshots";
import {
  composeLockedIntelTransfer,
  findSensitiveSharedIntel,
  type SensitiveSharedIntelField,
  type SensitiveSharedIntelMatch,
} from "../../utils/sensitive-shared-intel";

type ChipProps = {
  label: string;
  active?: boolean;
  themed?: boolean;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
};

function Chip({ label, active, onPress, style, themed = false }: ChipProps) {
  const { colors } = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.chip,
        style,
        active ? styles.chipActive : styles.chipInactive,
        themed
          ? {
              backgroundColor: active ? colors.accent : colors.surface,
              borderColor: active ? colors.accent : colors.border,
            }
          : null,
      ]}
    >
      <Text
        style={[
          styles.chipText,
          active ? styles.chipTextActive : styles.chipTextInactive,
          themed ? { color: active ? colors.textOnAccent : colors.textPrimary } : null,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function ModalSafeAreaScreen({
  children,
  style,
}: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return (
    <SafeAreaProvider>
      <SafeAreaView style={[styles.additionalIntelScreen, style]}>{children}</SafeAreaView>
    </SafeAreaProvider>
  );
}

type Pin = {
  id: string;
  lat: number;
  lng: number;
  name: string;
  address?: string;
};

type ReportRow = {
  id: string;
  stop_id: string;
  user_id: string;
  deliver_from_type: string | null;
  deliver_from_details: string | null;
  delivery_type: string | null;
  approach_hint: string | null;
  back_in_required: boolean | null;
  truck_fit: string | null;
  contact: string | null;
  contact_people: unknown;
  contact_name: string | null;
  contact_phones: unknown;
  check_in_notes: string | null;
  notes: string | null;
  deliver_from_details_updated_at?: string | null;
  approach_hint_updated_at?: string | null;
  check_in_notes_updated_at?: string | null;
  notes_updated_at?: string | null;
  votes_up: number;
  votes_down: number;
  created_at: string;
  updated_at: string;
  username?: string;
  tractor_type?: string | null;
  vote_up_count?: number;
  vote_down_count?: number;
  caller_vote?: number;
};

const STOP_DISCLOSURE_MAX_FONT_MULTIPLIER = 1.8;

type ReportDraft = {
  deliverFromType: string;
  deliverFromDetails: string;
  deliveryType: string;
  approachHint: string;
  backInRequired: boolean | null;
  truckFit: string;
  contactPeople: ContactPerson[];
  checkInNotes: string;
  notes: string;
};

type InheritedCoreIntel = {
  deliveryType?: "Dock" | "Forklift" | "Liftgate";
  truckFit?: "53'" | "48'" | "40'" | "28'";
  backInRequired?: boolean;
};

function getSharedCoreIntel(reports: ReportRow[]) {
  function getConsensus<T extends string | boolean>(values: T[]): T | null {
    const counts = new Map<T, number>();
    values.forEach((value) => counts.set(value, (counts.get(value) ?? 0) + 1));

    const highestCount = Math.max(0, ...counts.values());
    const winners = [...counts.entries()].filter(([, count]) => count === highestCount);
    return highestCount > 0 && winners.length === 1 ? winners[0][0] : null;
  }

  return {
    deliveryType: getConsensus(
      reports
        .map((report) => report.delivery_type)
        .filter(
          (value): value is "Dock" | "Forklift" | "Liftgate" =>
            value === "Dock" || value === "Forklift" || value === "Liftgate",
        ),
    ),
    truckFit: getConsensus(
      reports
        .map((report) => report.truck_fit)
        .filter(
          (value): value is "53'" | "48'" | "40'" | "28'" =>
            value === "53'" || value === "48'" || value === "40'" || value === "28'",
        ),
    ),
    backInRequired: getConsensus(
      reports
        .map((report) => report.back_in_required)
        .filter((value): value is boolean => typeof value === "boolean"),
    ),
  };
}

function createReportSnapshot(draft: ReportDraft): string {
  // Named fields let partial saves advance only the section actually written.
  return JSON.stringify({
    deliverFromType: draft.deliverFromType, deliverFromDetails: draft.deliverFromDetails,
    deliveryType: draft.deliveryType, approachHint: draft.approachHint,
    backInRequired: draft.backInRequired, truckFit: draft.truckFit,
    contactPeople: draft.contactPeople, checkInNotes: draft.checkInNotes, notes: draft.notes,
  });
}

function changedIntelFields(saved: ReportDraft | null, draft: ReportDraft) {
  const fields = ["deliverFromType", "deliverFromDetails", "approachHint", "notes"] as const;
  return fields.filter(field => saved && saved[field] !== draft[field]);
}

type IntelField = ReturnType<typeof changedIntelFields>[number];

function hasContactChanges(saved: ReportDraft, draft: ReportDraft) {
  const meaningful = (people: ContactPerson[]) => people
    .map(person => ({ name: person.name.trim(), phones: person.phones.filter(phone => phone.number.trim()) }))
    .filter(person => person.name || person.phones.length);
  return saved.checkInNotes.trim() !== draft.checkInNotes.trim() ||
    JSON.stringify(meaningful(saved.contactPeople)) !== JSON.stringify(meaningful(draft.contactPeople));
}

function getQuickIntelOrder(
  truckFit: string,
  deliveryZoneSet: boolean,
  deliveryType: string,
  backInRequired: boolean | null,
): QuickIntelSectionKey[] {
  const completion: Record<QuickIntelSectionKey, boolean> = {
    truckFit: Boolean(truckFit),
    deliveryZone: deliveryZoneSet,
    deliveryType: Boolean(deliveryType),
    backIn: backInRequired !== null,
  };
  const approvedOrder: QuickIntelSectionKey[] = [
    "truckFit",
    "deliveryZone",
    "deliveryType",
    "backIn",
  ];

  return [...approvedOrder].sort(
    (first, second) => Number(completion[first]) - Number(completion[second]),
  );
}

type ReportVoteStats = {
  up: number;
  down: number;
  myVote: 1 | -1 | 0;
};

type StopIntel = {
  deliverFromType?: string;
  deliverFromDetails?: string;
  approachHint?: string;
  backInRequired?: boolean | null;
  truckFit?: string;
  contact?: string;
  contactPeople?: ContactPerson[];
  checkInNotes?: string;
  notes?: string;
  entranceLat?: number;
  entranceLng?: number;
  votesUp?: number;
  votesDown?: number;
  updatedAt?: string;
};

const PINS_KEY = "mfi:pins:v1";
const VIEW_CACHE_KEY = "mfi:view-cache:v1";

function getDeliveryZonePreviewRegion(
  stopLat: number,
  stopLng: number,
  deliveryZoneLat: number,
  deliveryZoneLng: number,
): Region {
  return {
    latitude: (stopLat + deliveryZoneLat) / 2,
    longitude: (stopLng + deliveryZoneLng) / 2,
    latitudeDelta: Math.max(Math.abs(stopLat - deliveryZoneLat) * 2.8, 0.0008),
    longitudeDelta: Math.max(Math.abs(stopLng - deliveryZoneLng) * 2.8, 0.0012),
  };
}

function fitDeliveryZonePreviewMap(
  map: MapView | null,
  stopLat: number,
  stopLng: number,
  deliveryZoneLat: number,
  deliveryZoneLng: number,
) {
  if (!map) return;

  const locationsAreNearlyIdentical =
    Math.abs(stopLat - deliveryZoneLat) < 0.00008 && Math.abs(stopLng - deliveryZoneLng) < 0.00008;

  if (locationsAreNearlyIdentical) {
    map.animateToRegion(
      getDeliveryZonePreviewRegion(stopLat, stopLng, deliveryZoneLat, deliveryZoneLng),
      0,
    );
    return;
  }

  map.fitToCoordinates(
    [
      { latitude: stopLat, longitude: stopLng },
      { latitude: deliveryZoneLat, longitude: deliveryZoneLng },
    ],
    {
      edgePadding: { top: 30, right: 30, bottom: 30, left: 30 },
      animated: false,
    },
  );
}

export type PreviewIntelEntry = "intel" | "core" | "reports";

type StopScreenProps = {
  embeddedStop?: { id: string; name: string; address: string; lat: number; lng: number };
  onEmbeddedClose?: () => void;
  embeddedEntry?: PreviewIntelEntry;
  standaloneZone3D?: boolean;
};

export default function StopScreen(props: StopScreenProps = {}) {
  const routeParams = useLocalSearchParams();
  // A reused tab can still have the previous stop's loaded report and zone.
  // Start each direct Core Intel request with its own editor and loading state.
  const accountKey = useTodayRoute().userId ?? "signed-out";
  const directCoreRequest = !props.embeddedStop && routeParams.quickIntel === "1";
  const key = directCoreRequest ? JSON.stringify([routeParams.id, routeParams.openedAt]) : JSON.stringify(["stop-intel", props.embeddedStop?.id ?? routeParams.id]);
  return <StopScreenContent key={accountKey + key} {...props} routeParams={routeParams} />;
}

function StopScreenContent({ embeddedStop, embeddedEntry, onEmbeddedClose, standaloneZone3D = false, routeParams }: StopScreenProps & {
  routeParams: ReturnType<typeof useLocalSearchParams>;
}) {
  const scrollViewRef = useRef<ScrollView | null>(null);
  const reveal = useDisclosureScroll((y, animated) => scrollViewRef.current?.scrollTo({ y, animated }));
  const [choosingReport, setChoosingReport] = useState(false);
  const stopScrollY = useRef(0);
  const restoreContactScrollY = useRef<number | null>(null);
  const additionalIntelScrollRef = useRef<ScrollView | null>(null);
  const contactPhoneInputRefs = useRef(new Map<string, NativeTextInput>());
  const pendingContactPhoneFocusRef = useRef<string | null>(null);
  const deliveryZonePreviewMapRef = useRef<MapView | null>(null);
  const router = useRouter();
  const isFocused = useIsFocused();
  const { colors, colorScheme } = useAppTheme();
  const pickerSecondaryColors = { backgroundColor: colors.background, borderColor: colors.border };
  const destructiveTextColor = colorScheme === "dark" ? "#f87171" : colors.danger;
  const contactActionTheme = { backgroundColor: colors.surface, borderColor: colors.border };
  const intelStyles = {
    cardHelp: { ...styles.cardHelp, color: colors.textSecondary },
    removeContactText: { ...styles.removeContactText, color: destructiveTextColor },
    contactValidationText: { ...styles.contactValidationText, color: destructiveTextColor },
    additionalIntelScreen: { ...styles.additionalIntelScreen, backgroundColor: colors.background },
    contactEditorCard: {
      ...styles.contactEditorCard,
      backgroundColor: colors.surface,
      borderColor: colors.border,
    },
    input: {
      ...styles.input,
      backgroundColor: colors.surface,
      borderColor: colors.border,
      color: colors.textPrimary,
    },
    contactActionButton: [styles.contactActionButton, contactActionTheme],
    addContactPhoneText: { ...styles.addContactPhoneText, color: colors.accentStrong },
    saveBtn: { ...styles.saveBtn, backgroundColor: colors.accent },
    saveBtnText: { ...styles.saveBtnText, color: colors.textOnAccent },
    additionalIntelTitle: { ...styles.additionalIntelTitle, color: colors.textPrimary },
    additionalIntelStopName: { ...styles.additionalIntelStopName, color: colors.textPrimary },
    sectionLabel: { ...styles.sectionLabel, color: colors.textPrimary },
    contactSummaryName: { ...styles.contactSummaryName, color: colors.textPrimary },
    contactPhoneRowTitle: { ...styles.contactPhoneRowTitle, color: colors.textPrimary },
    secondaryBtnText: { ...styles.secondaryBtnText, color: colors.textPrimary },
    additionalIntelAddress: { ...styles.additionalIntelAddress, color: colors.textSecondary },
    helperText: { ...styles.helperText, color: colors.textSecondary },
    contactFieldLabel: { ...styles.contactFieldLabel, color: colors.textSecondary },
    contactSummaryDetail: { ...styles.contactSummaryDetail, color: colors.textSecondary },
    contactLimitText: { ...styles.contactLimitText, color: colors.textSecondary },
    reportSavedStatusText: { ...styles.reportSavedStatusText, color: colors.textSecondary },
    card: { ...styles.card, backgroundColor: colors.surfaceElevated, borderColor: colors.border },
    contactPhoneCard: {
      ...styles.contactPhoneCard,
      backgroundColor: colors.surfaceElevated,
      borderColor: colors.border,
    },
    contactPersonCard: {
      ...styles.contactPersonCard,
      backgroundColor: colors.surfaceElevated,
      borderColor: colors.border,
    },
    secondaryBtn: {
      ...styles.secondaryBtn,
      backgroundColor: colors.surfaceElevated,
      borderColor: colors.border,
    },
    addContactPhoneButton: {
      ...styles.addContactPhoneButton,
      backgroundColor: colors.surfaceElevated,
      borderColor: colors.border,
    },
  };
  const { fontScale } = useWindowDimensions();
  const reduceMotionEnabled = useReducedMotion();
  const usesAccessibilityLayout = fontScale >= 1.5;
  const navigation = useNavigation();
  const params = embeddedStop ? {
    id: embeddedStop.id, name: embeddedStop.name, address: embeddedStop.address,
    lat: String(embeddedStop.lat), lng: String(embeddedStop.lng),
    ...(embeddedEntry === "core" ? { quickIntel: "1", openedAt: "embedded" } : {}),
    ...(embeddedEntry === "reports" ? { viewReports: "1", openedAt: "embedded" } : {}),
  } as typeof routeParams : routeParams;

  const stopId = String(params.id ?? "");
  const lat = Number(params.lat ?? 0);
  const lng = Number(params.lng ?? 0);
  const name = String(params.name ?? "Unknown location");
  const address = String(params.address ?? "");
  const viewReports = String(params.viewReports ?? "") === "1";
  const setDeliveryZone = String(params.setDeliveryZone ?? "") === "1";
  const quickIntelRequested = String(params.quickIntel ?? "") === "1";
  const openedAt = String(params.openedAt ?? "");
  const fromSyncReview = params.fromSyncReview === "1";
  const returnToPreviewRequested = String(params.returnToPreview ?? "") === "1";
  const { userId: sessionUserId } = useTodayRoute();

  const ownReportBaseline = useRef<{ report: FreightIqOwnedReport | null } | null>(null);
  const [myReportId, setMyReportId] = useState<string | null>(null);
  const [savedReportSnapshot, setSavedReportSnapshot] = useState<string | null>(null);
  const [stopOwnerId, setStopOwnerId] = useState<string | null>(null);
  const [deletingReport, setDeletingReport] = useState(false);
  const [canDeleteStop, setCanDeleteStop] = useState(false);
  const [mergeSourceStopId, setMergeSourceStopId] = useState<string | null>(null);
  const [mergeMode, setMergeMode] = useState(false);
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [blockedContributorIds, setBlockedContributorIds] = useState<string[]>([]);
  const [reportsLoaded, setReportsLoaded] = useState(false);
  const [ownReportLoaded, setOwnReportLoaded] = useState(false);
  const [reportsLoadError, setReportsLoadError] = useState(false);
  const [reportReadMessage, setReportReadMessage] = useState<string | null>(null);
  const [offlineSavedAt, setOfflineSavedAt] = useState<string | null>(null);
  const [coreZoneOpen, setCoreZoneOpen] = useState(false);
  const [coreZone3D, setCoreZone3D] = useState(false);
  const coreZoneRoute = useRef<"dismissing" | "opening" | "away" | null>(null);
  const useOfflineZoneMap = Platform.OS === "android" && Boolean(offlineSavedAt);
  const reportLoadRequestRef = useRef(0);
  const entranceLoadRequestRef = useRef(0);
  const reportEditorInitializedRef = useRef(false);
  const [voteStatsByReportId, setVoteStatsByReportId] = useState<Record<string, ReportVoteStats>>(
    {},
  );

  const [deliverFromType, setDeliverFromType] = useState<
    "Dock" | "Alley" | "Back door" | "Street/Curb" | "Parking lot" | "Other" | ""
  >("");

  const [tractorType, setTractorType] = useState<
    "Single Axle Day Cab" | "Tandem Axle Day Cab" | "Tandem Axle Sleeper" | ""
  >("");

  const [deliverFromDetails, setDeliverFromDetails] = useState("");
  const [deliveryType, setDeliveryType] = useState<"Dock" | "Forklift" | "Liftgate" | "">("");
  const [additionalIntelOpen, setAdditionalIntelOpen] = useState(false);
  const [additionalIntelPicker, setAdditionalIntelPicker] = useState<
    "deliverFrom" | "approach" | null
  >(null);
  const [showManageStop, setShowManageStop] = useState(false);
  const [approachHint, setApproachHint] = useState("");
  const [backInRequired, setBackInRequired] = useState<boolean | null>(null);
  const [truckFit, setTruckFit] = useState("");
  const [contactPeople, setContactPeople] = useState<ContactPerson[]>([]);
  const [contactEditorOpen, setContactEditorOpen] = useState(false);
  const originalContact = useRef<{ people: ContactPerson[]; notes: string; scrollY: number } | null>(null);
  const [expandedContactIndex, setExpandedContactIndex] = useState<number | null>(null);
  const [checkInNotes, setCheckInNotes] = useState("");
  const [notes, setNotes] = useState("");
  const [privateNoteExists, setPrivateNoteExists] = useState(false);
  const [privateNoteOpen, setPrivateNoteOpen] = useState(false);
  const [privateNoteDraft, setPrivateNoteDraft] = useState("");
  const [privateNoteBusy, setPrivateNoteBusy] = useState(false);
  const [privateNoteOffline, setPrivateNoteOffline] = useState(false);
  const [privateNoteDownloaded, setPrivateNoteDownloaded] = useState(false);
  const [privateNoteReadOnly, setPrivateNoteReadOnly] = useState(false);
  const privateNoteRequest = useRef(0);
  const [pendingPrivateTransferFields, setPendingPrivateTransferFields] = useState<
    SensitiveSharedIntelField[]
  >([]);

  const currentReportSnapshot = useMemo(
    () =>
      createReportSnapshot({
        deliverFromType,
        deliverFromDetails,
        deliveryType,
        approachHint,
        backInRequired,
        truckFit,
        contactPeople,
        checkInNotes,
        notes,
      }),
    [
      approachHint,
      backInRequired,
      checkInNotes,
      contactPeople,
      deliverFromDetails,
      deliverFromType,
      deliveryType,
      notes,
      truckFit,
    ],
  );
  const [entranceLat, setEntranceLat] = useState<number | null>(null);
  const reportEditorSnapshotRef = useRef({ currentReportSnapshot, savedReportSnapshot });
  reportEditorSnapshotRef.current = { currentReportSnapshot, savedReportSnapshot };
  const [entranceLng, setEntranceLng] = useState<number | null>(null);
  const [previewStopLat, setPreviewStopLat] = useState(lat);
  const [previewStopLng, setPreviewStopLng] = useState(lng);
  const [entranceLoaded, setEntranceLoaded] = useState(false);

  const [entrancePickerOpen, setEntrancePickerOpen] = useState(false);
  const [quickIntelOpen, setQuickIntelOpen] = useState(false);
  const [quickIntelFromPreview, setQuickIntelFromPreview] = useState(false);
  const quickIntelOriginal = useRef<{
    truckFit: typeof truckFit;
    deliveryType: typeof deliveryType;
    backInRequired: typeof backInRequired;
  } | null>(null);
  const [quickIntelOrder, setQuickIntelOrder] = useState<QuickIntelSectionKey[]>([
    "truckFit",
    "deliveryZone",
    "deliveryType",
    "backIn",
  ]);
  const handledQuickIntelRequestRef = useRef<string | null>(null);
  const recordedStopIntelViewRef = useRef<string | null>(null);
  const returnToQuickIntelAfterEntranceRef = useRef(false);
  const inheritedCoreIntelRef = useRef<InheritedCoreIntel>({});
  const [pickerMapType, setPickerMapType] = useState<"standard" | "satellite">("standard");
  const [entranceRegion, setEntranceRegion] = useState<Region>({
    latitude: lat || 39.7392,
    longitude: lng || -104.9903,
    latitudeDelta: 0.01,
    longitudeDelta: 0.01,
  });

  const [loading, setLoading] = useState(false);
  const [savingEntrance, setSavingEntrance] = useState(false);
  const [deletingStop, setDeletingStop] = useState(false);
  const { refreshStops, removeStop: removeStopFromTodayRoute } = useTodayRoute();
  const [moveBusy, setMoveBusy] = useState(false);
  const [manageStopView, setManageStopView] = useState<
    "menu" | "edit-name" | "edit-address" | "move"
  >("menu");
  const [editedStopName, setEditedStopName] = useState(name);
  const [currentStopName, setCurrentStopName] = useState(name);
  const [savingName, setSavingName] = useState(false);
  const [editedStopAddress, setEditedStopAddress] = useState(address);
  const [currentStopAddress, setCurrentStopAddress] = useState(address);
  const [savingAddress, setSavingAddress] = useState(false);
  const [reportsExpanded, setReportsExpanded] = useState(viewReports);
  const [reportsSectionY, setReportsSectionY] = useState(0);
  const stopViewportHeight = useRef(0);
  const pendingReportReveal = useRef(false);
  const beforeReportReveal = useRef<number | null>(null);
  const handledReportsScroll = useRef("");
  const reportIsSaved = Boolean(myReportId && savedReportSnapshot === currentReportSnapshot);
  const inheritedCoreIntel = inheritedCoreIntelRef.current;
  const hasOwnedCoreIntel =
    (Boolean(truckFit) && inheritedCoreIntel.truckFit !== truckFit) ||
    (Boolean(deliveryType) && inheritedCoreIntel.deliveryType !== deliveryType) ||
    (backInRequired !== null && inheritedCoreIntel.backInRequired !== backInRequired);
  const reportHasContent = Boolean(
    deliverFromType ||
    deliverFromDetails ||
    approachHint ||
    hasOwnedCoreIntel ||
    contactPeople.some(
      (person) => person.name.trim() || person.phones.some((phone) => phone.number.trim()),
    ) ||
    checkInNotes ||
    notes,
  );

  const savedDraft: ReportDraft | null = useMemo(
    () => savedReportSnapshot ? JSON.parse(savedReportSnapshot) : null, [savedReportSnapshot],
  );
  const draft: ReportDraft = useMemo(() => JSON.parse(currentReportSnapshot), [currentReportSnapshot]);
  const changedFields = changedIntelFields(savedDraft, draft);
  const unsaved = changedFields.length > 0 ||
    Boolean(contactEditorOpen && savedDraft && hasContactChanges(savedDraft, draft));
  const mapPreview = useContext(MapPreviewContext);
  const exitGuard = useContext(IntelExitContext);
  const [pendingExit, setPendingExit] = useState<(() => void) | null>(null);

  // Resume the original destination only after the prompt and dirty guard
  // have cleared. Saving and discarding must restore the same preview.
  const [readyExit, setReadyExit] = useState<(() => void) | null>(null);
  useEffect(() => {
    if (!readyExit || pendingExit || loading || unsaved) return;
    setReadyExit(null);
    if (isFocused) readyExit();
  }, [readyExit, pendingExit, loading, unsaved, isFocused]);

  function resolveExit(save: boolean) {
    if (!pendingExit) return;
    const leave = pendingExit;
    const resume = () => setReadyExit(() => leave);
    setPendingExit(null);
    if (save) return saveMyReport({ afterSave: resume });
    restoreSavedDraft();
    resume();
  }

  function requestExit(leave: () => void) {
    if (loading || pendingExit) return;
    if (!unsaved) return leave();
    Keyboard.dismiss();
    setPendingExit(() => leave);
  }

  function restoreSavedDraft() {
    if (!savedDraft) return;
    setDeliverFromType(savedDraft.deliverFromType as typeof deliverFromType);
    setDeliverFromDetails(savedDraft.deliverFromDetails);
    setApproachHint(savedDraft.approachHint);
    setNotes(savedDraft.notes);
    setContactPeople(savedDraft.contactPeople);
    setCheckInNotes(savedDraft.checkInNotes);
    originalContact.current = null;
    setContactEditorOpen(false);
  }

  // The Stop tab stays mounted when a driver taps another tab. The embedded
  // version has its own back button and Android modal close callback.
  useLayoutEffect(() => {
    if (!exitGuard || !isFocused || (!unsaved && !loading)) return;
    exitGuard.current = requestExit;
    return () => {
      if (exitGuard.current === requestExit) exitGuard.current = null;
    };
  });
  usePreventRemove(isFocused && !embeddedStop && unsaved, ({ data }) => {
    requestExit(() => navigation.dispatch(data.action));
  });
  useEffect(() => {
    if (!isFocused || embeddedStop || !unsaved || quickIntelOpen) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      requestExit(() => returnToMap());
      return true;
    });
    return () => sub.remove();
  });

  const fieldTops = useRef<Partial<Record<IntelField, number>>>({});
  const cardTop = useRef<number | null>(null);
  type WritingField = "approachHint" | "notes";
  const [intelViewport, setIntelViewport] = useState(0);
  const writing = useRef({
    field: null as WritingField | null, offset: 0, viewport: 0,
    heights: { approachHint: 0, notes: 0 }, manual: false, frame: 0,
  });
  function revealWritingField() {
    const state = writing.current;
    if (!state.field || state.manual || state.frame) return;
    state.frame = requestAnimationFrame(() => {
      state.frame = 0;
      const field = state.field;
      if (!field || state.manual || cardTop.current === null) return;
      const top = fieldTops.current[field];
      if (top === undefined) return;
      const y = intelInputScrollTarget(state.offset, state.viewport, cardTop.current + top, state.heights[field]);
      if (y !== null) additionalIntelScrollRef.current?.scrollTo({ y, animated: false });
    });
  }
  function writingEvents(field: WritingField, update: (text: string) => void) {
    return {
      onFocus: () => {
        writing.current.field = field;
        writing.current.manual = false;
        revealWritingField();
      },
      onBlur: () => {
        if (writing.current.field === field) writing.current.field = null;
      },
      onChangeText: (text: string) => {
        update(text);
        if (writing.current.field === field && writing.current.manual) {
          writing.current.manual = false;
          revealWritingField();
        }
      },
      onLayout: (event: LayoutChangeEvent) => {
        measureField(field)(event);
        writing.current.heights[field] = event.nativeEvent.layout.height;
        if (writing.current.field === field) revealWritingField();
      },
    };
  }
  const scrollTarget = useRef<IntelField | undefined>(undefined);
  const [reviewing, setReviewing] = useState(false);
  const [highlighted, setHighlighted] = useState<IntelField[]>([]);
  function reviewChanges() {
    if (!ensureOwnReportLoaded()) return;
    setHighlighted([]);
    setAdditionalIntelPicker(null);
    setReviewing(true);
    setAdditionalIntelOpen(true);
  }
  function measureField(field: IntelField) {
    return (event: LayoutChangeEvent) => {
      fieldTops.current[field] = event.nativeEvent.layout.y;
      scrollToChange();
    };
  }
  function revealChanges() {
    if (!reviewing) return;
    setReviewing(false);
    setHighlighted(changedFields);
    scrollTarget.current = changedFields[0];
    scrollToChange();
  }
  // Android may show the modal before its content has finished laying out.
  function scrollToChange() {
    const field = scrollTarget.current;
    if (!field || cardTop.current === null) return;
    const top = fieldTops.current[field];
    if (top === undefined || !additionalIntelScrollRef.current) return;
    scrollTarget.current = undefined;
    const y = Math.max(0, cardTop.current + top - 84);
    requestAnimationFrame(() => {
      additionalIntelScrollRef.current?.scrollTo({ y, animated: !reduceMotionEnabled });
    });
  }
  useEffect(() => {
    if (!additionalIntelOpen) {
      writing.current.field = null;
      writing.current.offset = 0;
      scrollTarget.current = undefined;
      setReviewing(false);
      setHighlighted(previous => previous.length ? [] : previous);
    }
  }, [additionalIntelOpen]);
  useEffect(() => {
    if (!highlighted.length) return;
    const timer = setTimeout(() => setHighlighted([]), 3000);
    return () => clearTimeout(timer);
  }, [highlighted]);
  function highlight(field: IntelField) {
    return highlighted.includes(field) && { borderColor: colors.accentStrong, borderWidth: 2 };
  }

  function returnToMap(options?: { includeMergeState?: boolean }) {
    if (onEmbeddedClose) { onEmbeddedClose(); return; }
    const mergeRequested = options?.includeMergeState && mergeMode && mergeSourceStopId;
    const origin = params.previewRouteOrigin === "list" || params.previewRouteOrigin === "map"
      ? params.previewRouteOrigin : null;
    const navigationState = navigation.getState();
    const card = mapPreview?.current;
    // Switch back to the mounted preview without replacing the map screen.
    // A moved, renamed, closed or different stop needs the full restore below.
    if (returnToPreviewRequested && !mergeRequested && card && card.id === stopId &&
        card.origin === origin && card.lat === previewStopLat && card.lng === previewStopLng &&
        card.name === currentStopName && (card.address ?? "") === currentStopAddress &&
        navigationState?.type === "tab" && navigationState.routeNames.includes("(map)")) {
      navigation.dispatch(TabActions.jumpTo("(map)"));
      return;
    }
    const returnAt = String(Date.now());
    const restorePreviewParams = returnToPreviewRequested
      ? {
          returnToPreview: "1",
          previewRouteOrigin: origin ?? undefined,
          focusStopId: stopId,
          focusStopName: currentStopName,
          focusStopAddress: currentStopAddress,
          focusStopLat: String(previewStopLat),
          focusStopLng: String(previewStopLng),
          previewReturnAt: returnAt,
        }
      : {};

    router.replace({
      pathname: "/(tabs)/(map)",
      params: {
        refreshAt: returnAt,
        ...restorePreviewParams,
        ...(options?.includeMergeState && mergeMode && mergeSourceStopId
          ? {
              mergeMode: "1",
              mergeSourceStopId,
              mergeStartedAt: returnAt,
            }
          : {}),
      },
    });
  }
  const reportSaveLabel = loading
    ? "Saving..."
    : myReportId
      ? "Save Report Changes"
      : "Post My Report";
  const editNameInputRef = useRef<NativeTextInput | null>(null);
  const editAddressInputRef = useRef<NativeTextInput | null>(null);
  const title = useMemo(() => currentStopName, [currentStopName]);
  const displayAddress = useMemo(
    () => abbreviateAddress(currentStopAddress).replace(", Colorado ", ", CO ").replace(", United States", ""),
    [currentStopAddress],
  );
  useEffect(() => {
    setEditedStopName(name);
    setCurrentStopName(name);
  }, [name]);

  useEffect(() => {
    setEditedStopAddress(address);
    setCurrentStopAddress(address);
  }, [address]);

  useEffect(() => {
    setPreviewStopLat(lat);
    setPreviewStopLng(lng);
  }, [lat, lng, stopId]);

  useEffect(() => {
    pendingReportReveal.current = false;
    beforeReportReveal.current = null;
    if (viewReports) setReportsExpanded(true);
    if (!openedAt) return;

    setShowManageStop(false);
    if (viewReports) return;

    setReportsExpanded(false);
    scrollViewRef.current?.scrollTo({ y: 0, animated: false });
  }, [openedAt, viewReports]);

  function toggleDriverReports() {
    pendingReportReveal.current = !reportsExpanded;
    if (!reportsExpanded) beforeReportReveal.current = null;
    setReportsExpanded(!reportsExpanded);
  }

  function revealFirstReport(event: LayoutChangeEvent) {
    if (!pendingReportReveal.current || !reportsExpanded) return;
    pendingReportReveal.current = false;
    const { y, height } = event.nativeEvent.layout;
    const target = disclosureScrollTarget(
      stopScrollY.current,
      stopViewportHeight.current,
      reportsSectionY,
      reportsSectionY + Borders.thin + y + height,
      Spacing.sm,
    );
    if (target === null) return;
    beforeReportReveal.current = Math.max(0, stopScrollY.current);
    scrollViewRef.current?.scrollTo({ y: target, animated: !reduceMotionEnabled });
  }

  function layoutReportsSection(event: LayoutChangeEvent) {
    setReportsSectionY(event.nativeEvent.layout.y);
    if (reportsExpanded || beforeReportReveal.current === null) return;
    const y = beforeReportReveal.current;
    beforeReportReveal.current = null;
    scrollViewRef.current?.scrollTo({ y, animated: !reduceMotionEnabled });
  }

  useEffect(() => {
    // Content above Driver Reports moves when Contact / Check-In expands.
    // Only scroll to reports once per explicit request.
    if (!openedAt || !viewReports || reportsSectionY <= 0 ||
        handledReportsScroll.current === openedAt) return;

    handledReportsScroll.current = openedAt;
    scrollViewRef.current?.scrollTo({ y: reportsSectionY, animated: false });
  }, [openedAt, viewReports, reportsSectionY]);

  useEffect(() => {
    if (!openedAt || !setDeliveryZone) return;

    void openEntrancePicker();
    // `openedAt` identifies each explicit navigation request. The picker
    // function is intentionally omitted so ordinary form state changes do not
    // reopen the modal.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openedAt, setDeliveryZone]);

  useEffect(() => {
    if (
      !openedAt ||
      !quickIntelRequested ||
      (!ownReportLoaded && !offlineSavedAt) ||
      !entranceLoaded ||
      handledQuickIntelRequestRef.current === openedAt
    ) {
      return;
    }

    handledQuickIntelRequestRef.current = openedAt;
    setQuickIntelFromPreview(true);

    setQuickIntelOrder(
      getQuickIntelOrder(
        truckFit,
        typeof entranceLat === "number" && typeof entranceLng === "number",
        deliveryType,
        backInRequired,
      ),
    );
    setQuickIntelOpen(true);
  }, [
    backInRequired,
    deliveryType,
    entranceLat,
    entranceLng,
    entranceLoaded,
    openedAt,
    quickIntelRequested,
    ownReportLoaded,
    offlineSavedAt,
    truckFit,
  ]);

  useEffect(() => {
    setStopOwnerId(null);
    setCanDeleteStop(false);

    setMergeMode(false);
    setMergeSourceStopId(null);

    if (!stopId || !sessionUserId) return;
    let active = true;

    (async () => {
      try {
        const owned = await readOwnedFreightIqStopEditor(stopId);
        if (!active) return;
        if (owned) {
          setStopOwnerId(sessionUserId);
          setCanDeleteStop(true);
          return;
        }
        // Other-owner identity is shared content used by Report Stop Content.
        // It stays guarded; it is never an ownership fallback.
        const data = await readFreightIqStop(stopId);
        if (!active) return;
        setStopOwnerId(data?.user_id ?? null);
      } catch {
        if (!active) return;
        setStopOwnerId(null);
        setCanDeleteStop(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [stopId, sessionUserId]);

  useEffect(() => {
    if (!showManageStop) return;

    if (manageStopView === "edit-name") {
      setTimeout(() => editNameInputRef.current?.focus(), 100);
    }

    if (manageStopView === "edit-address") {
      setTimeout(() => editAddressInputRef.current?.focus(), 100);
    }
  }, [manageStopView, showManageStop]);

  useEffect(() => {
    if (isFocused && params.lat != null && params.lng != null) {
      rememberRecentStop(sessionUserId, { id: stopId, name, address, lat, lng });
    }
  }, [address, isFocused, lat, lng, name, params.lat, params.lng, sessionUserId, stopId, openedAt]);

  useEffect(() => {
    if (!isFocused || !stopId || !sessionUserId) return;

    const viewKey = `${stopId}:${openedAt || "initial"}`;
    if (recordedStopIntelViewRef.current === viewKey) return;

    recordedStopIntelViewRef.current = viewKey;
    void recordFoundingDriverActivity("stop_intel_viewed", stopId);
  }, [isFocused, openedAt, sessionUserId, stopId]);

  useEffect(() => {
    setPendingExit(null);
    setReports([]);
    setReportsLoaded(false);
    setOwnReportLoaded(false);
    setReportsLoadError(false);
    setOfflineSavedAt(null);
    reportEditorInitializedRef.current = false;
    setMyReportId(null);
    setSavedReportSnapshot(null);
    setDeliverFromType("");
    setDeliverFromDetails("");
    setDeliveryType("");
    setApproachHint("");
    setBackInRequired(null);
    setTruckFit("");
    setContactPeople([]);
    setCheckInNotes("");
    setNotes("");
    setAdditionalIntelOpen(false);
    setContactEditorOpen(false);
    originalContact.current = null;
    restoreContactScrollY.current = null;
    setQuickIntelOpen(false);
    setCoreZoneOpen(false);
    setCoreZone3D(false);
    coreZoneRoute.current = null;
    setEntranceLoaded(false);
    setEntranceLat(null);
    setEntranceLng(null);
    setPreviewStopLat(lat);
    setPreviewStopLng(lng);
    if (stopId && sessionUserId) {
      void loadReports();
      void loadEntrance();
    }
    return () => {
      reportLoadRequestRef.current += 1;
      entranceLoadRequestRef.current += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stopId, sessionUserId]);

  useEffect(() => {
    if (!isFocused || !stopId || !sessionUserId || !reportsLoaded || offlineSavedAt) return;
    void loadReports();
    // Refresh blocks and reports after returning from the report/block flow.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFocused]);

  const reconnectIntel = useRef(loadReports);
  reconnectIntel.current = loadReports;
  useEffect(() => {
    if (!offlineSavedAt || !isFocused || !stopId || !sessionUserId || !reportsLoaded || !entranceLoaded) return;

    // Service can return without a focus event. Retry just the visible copy,
    // with at most one read in progress and no work while backgrounded.
    let timer: ReturnType<typeof setTimeout> | undefined;
    let request: AbortController | undefined;
    let retryAfter = 0;
    const pause = () => {
      clearTimeout(timer);
      request?.abort();
      request = undefined;
    };
    const schedule = (delay: number) => {
      if (AppState.currentState !== "active") return;
      timer = setTimeout(async () => {
        const controller = new AbortController();
        request = controller;
        try {
          await reconnectIntel.current(sessionUserId, false, controller.signal);
        } catch (error) {
          if (isFreightIqReadThrottled(error)) {
            retryAfter = Date.now() + (error.retryAfterSeconds ?? 60) * 1000;
          }
        } finally {
          if (!controller.signal.aborted) {
            request = undefined;
            schedule(15_000);
          }
        }
      }, Math.max(delay, retryAfter - Date.now()));
    };
    schedule(15_000);
    const subscription = AppState.addEventListener("change", (state) => {
      pause();
      if (state === "active") schedule(0);
    });
    return () => {
      pause();
      subscription.remove();
    };
  }, [offlineSavedAt, isFocused, stopId, sessionUserId, reportsLoaded, entranceLoaded]);

  useEffect(() => {
    if (!isFocused || !stopId || !sessionUserId) {
      setPrivateNoteExists(false);
      setPrivateNoteOffline(false);
      setPrivateNoteDownloaded(false);
      return;
    }

    let active = true;
    setPrivateNoteOffline(false);
    setPrivateNoteDownloaded(false);
    const downloaded = hasOfflinePrivateNote(sessionUserId, stopId).catch(() => false);
    void downloaded.then((exists) => { if (active) setPrivateNoteDownloaded(exists); });
    if (offlineSavedAt || startupRecovery.offline()) {
      void downloaded.then(exists => {
        if (active && sessionUserId === startupRecovery.localDriver()) {
          setPrivateNoteOffline(exists);
          setPrivateNoteExists(exists);
        }
      });
      return () => { active = false; };
    }
    void supabase
      .from("mfi_private_stop_notes")
      .select("id")
      .eq("stop_id", stopId)
      .maybeSingle()
      .then(async ({ data, status }) => {
        const offline = status === 0 && await downloaded;
        if (active) {
          setPrivateNoteOffline(offline);
          setPrivateNoteExists(offline || Boolean(data?.id));
        }
      });

    return () => {
      active = false;
    };
  }, [isFocused, sessionUserId, stopId, offlineSavedAt]);

  useEffect(() => {
    const invalidateRequest = () => { privateNoteRequest.current++; };
    invalidateRequest();
    setPrivateNoteOpen(false);
    setPrivateNoteDraft("");
    setPendingPrivateTransferFields([]);
    return invalidateRequest;
  }, [isFocused, sessionUserId, stopId]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active" || (!privateNoteOpen && nextState === "inactive")) return;
      privateNoteRequest.current++;
      setPrivateNoteOpen(false);
      setPrivateNoteDraft("");
      Keyboard.dismiss();
    });

    return () => subscription.remove();
  }, [privateNoteOpen]);

  async function requireSignedIn() {
    if (sessionUserId && sessionUserId === startupRecovery.localDriver()) return sessionUserId;

    Alert.alert("Sign in required", "You must be signed in to contribute to FreightIQ.", [
      { text: "Cancel", style: "cancel" },
      { text: "Sign In", onPress: () => router.push("/auth") },
    ]);

    return null;
  }

  function closePrivateNote() {
    privateNoteRequest.current++;
    Keyboard.dismiss();
    setPrivateNoteOpen(false);
    setPrivateNoteDraft("");
    setPendingPrivateTransferFields([]);
  }

  async function openPrivateNote(transferMatches: SensitiveSharedIntelMatch[] = []) {
    if (offlineSavedAt && (!privateNoteDownloaded || transferMatches.length)) return;
    const userId = await requireSignedIn();
    if (!userId || privateNoteBusy) return;

    setPrivateNoteBusy(true);
    const request = ++privateNoteRequest.current;
    const canReveal = () => userId === startupRecovery.localDriver() && request === privateNoteRequest.current && AppState.currentState === "active";
    async function waitForUnlockForeground() {
      // iOS can finish biometric authentication before the app is active again.
      if (request === privateNoteRequest.current && AppState.currentState === "inactive") {
        await new Promise<void>((resolve) => {
          const finish = () => {
            clearTimeout(timeout);
            subscription.remove();
            resolve();
          };
          const subscription = AppState.addEventListener("change", (state) => {
            if (state !== "inactive") finish();
          });
          const timeout = setTimeout(finish, 3000);
        });
      }
      return canReveal();
    }
    try {
      if (!(await getAppLockEnabled(userId))) {
        Alert.alert(
          "Turn on App Lock first",
          "Locked Personal Intel requires Face ID, Touch ID, or a strong device biometric.",
          [
            { text: "Not Now", style: "cancel" },
            {
              text: "Open App Lock",
              onPress: () => router.push({ pathname: "/(tabs)/profile/app-lock", params: { from: "stop" } }),
            },
          ],
        );
        return;
      }

      const capability = await getAppLockCapability();
      if (!capability.available) {
        Alert.alert(
          "Device unlock unavailable",
          "Check this device's biometric settings before opening Locked Personal Intel.",
        );
        return;
      }

      const openOffline = async () => {
        if (transferMatches.length || !canReveal()) return false;
        const note = await unlockOfflinePrivateNote(userId, stopId);
        if (!(await waitForUnlockForeground()) || !note || !canReveal()) return false;
        setPrivateNoteReadOnly(true);
        setPrivateNoteDraft(note);
        setPrivateNoteExists(true);
        setPrivateNoteOpen(true);
        return true;
      };
      if ((offlineSavedAt || privateNoteOffline || startupRecovery.offline()) && !transferMatches.length) {
        if (!(await openOffline()) && canReveal()) {
          Alert.alert("Offline note unavailable", "Update your route download when you have a connection.");
        }
        return;
      }

      const authentication = await authenticateForAppLock(capability.label, {
        promptMessage: `Open Locked Personal Intel with ${capability.label}`,
        promptSubtitle: title,
        promptDescription: "Confirm it’s you to view or edit this private note.",
      });
      if (!authentication.success || !(await waitForUnlockForeground()) || !canReveal()) return;

      const { data, error, status } = await supabase
        .from("mfi_private_stop_notes")
        .select("note")
        .eq("stop_id", stopId)
        .maybeSingle();
      if (!canReveal()) return;
      if (error) {
        if (status === 0 && await openOffline()) return;
        if (!canReveal()) return;
        Alert.alert("Unable to open note", error.message);
        return;
      }

      const existingNote = data?.note?.trim() ?? "";
      const transferText = composeLockedIntelTransfer(transferMatches);
      const nextDraft = [existingNote, transferText].filter(Boolean).join("\n\n");
      if (nextDraft.length > 2000) {
        Alert.alert(
          "Locked note is full",
          "Shorten your existing locked note or the sensitive text before moving it.",
        );
        return;
      }

      setPrivateNoteReadOnly(false);
      setPrivateNoteDraft(nextDraft);
      setPrivateNoteExists(Boolean(data));
      setPendingPrivateTransferFields(transferMatches.map(({ field }) => field));
      setPrivateNoteOpen(true);
    } catch {
      if (canReveal()) Alert.alert("Unable to open note", "Please try again.");
    } finally {
      setPrivateNoteBusy(false);
    }
  }

  async function savePrivateNote() {
    const trimmedNote = privateNoteDraft.trim();
    if (!sessionUserId || !trimmedNote || trimmedNote.length > 2000 || privateNoteBusy || privateNoteReadOnly) return;

    setPrivateNoteBusy(true);
    try {
      await invalidateOfflinePrivateNote(sessionUserId, stopId);
      const request = privateNoteExists
        ? supabase
            .from("mfi_private_stop_notes")
            .update({ note: trimmedNote, updated_at: new Date().toISOString() })
            .eq("stop_id", stopId)
        : supabase.from("mfi_private_stop_notes").insert({ stop_id: stopId, note: trimmedNote });
      const { error } = await request;
      if (error) {
        Alert.alert("Note not saved", error.message);
        return;
      }
      await invalidateOfflinePrivateNote(sessionUserId, stopId);

      setPrivateNoteExists(true);
      setPrivateNoteDownloaded(false);
      const movedSharedIntel = pendingPrivateTransferFields.length > 0;
      pendingPrivateTransferFields.forEach((field) => {
        if (field === "deliverFromDetails") setDeliverFromDetails("");
        if (field === "approachHint") setApproachHint("");
        if (field === "checkInNotes") setCheckInNotes("");
        if (field === "notes") setNotes("");
      });
      closePrivateNote();
      Alert.alert(
        "Locked note saved",
        movedSharedIntel
          ? "Sensitive text was removed from your shared report draft. Review and save the remaining report."
          : "Your private note is protected behind device unlock.",
      );
    } catch {
      Alert.alert("Note not saved", "Please try again.");
    } finally {
      setPrivateNoteBusy(false);
    }
  }

  function confirmDeletePrivateNote() {
    Alert.alert("Delete locked note?", "This permanently removes this private note.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => void deletePrivateNote(),
      },
    ]);
  }

  async function deletePrivateNote() {
    if (!sessionUserId || privateNoteBusy || privateNoteReadOnly) return;
    setPrivateNoteBusy(true);
    try {
      await invalidateOfflinePrivateNote(sessionUserId, stopId);
      const { error } = await supabase
        .from("mfi_private_stop_notes")
        .delete()
        .eq("stop_id", stopId);
      if (error) {
        Alert.alert("Note not deleted", error.message);
        return;
      }
      await invalidateOfflinePrivateNote(sessionUserId, stopId);

      setPrivateNoteExists(false);
      setPrivateNoteDownloaded(false);
      closePrivateNote();
      Alert.alert("Locked note deleted");
    } catch {
      Alert.alert("Note not deleted", "Please try again.");
    } finally {
      setPrivateNoteBusy(false);
    }
  }

  async function loadEntrance(reconnect?: AbortSignal) {
    const request = ++entranceLoadRequestRef.current;
    const current = () => request === entranceLoadRequestRef.current && !reconnect?.aborted;
    try {
      const localRaw = await workingIntel(sessionUserId).getItem(stopId);
      if (!current()) return;
      if (localRaw && !reconnect) {
        const parsed = JSON.parse(localRaw) as StopIntel;
        if (typeof parsed.entranceLat === "number" && typeof parsed.entranceLng === "number") {
          setEntranceLat(parsed.entranceLat);
          setEntranceLng(parsed.entranceLng);
          setEntranceRegion({
            latitude: parsed.entranceLat,
            longitude: parsed.entranceLng,
            latitudeDelta: 0.006,
            longitudeDelta: 0.006,
          });
        }
      }

      // Own editable coordinates do not require shared browsing allowance.
      // A confirmed non-owner still uses the guarded shared read.
      const options = reconnect ? { requireLive: true, signal: reconnect } : undefined;
      const owned = await readOwnedFreightIqStopEditor(stopId, options);
      if (!current()) return;
      const data = owned ?? (await readFreightIqStop(stopId, options));
      if (!current()) return;
      if (reconnect && (!data || data.id !== stopId || !Number.isFinite(data.lat) || !Number.isFinite(data.lng))) return;

      const authoritativeStopLat = Number(data?.lat);
      const authoritativeStopLng = Number(data?.lng);

      if (Number.isFinite(authoritativeStopLat) && Number.isFinite(authoritativeStopLng)) {
        setPreviewStopLat(authoritativeStopLat);
        setPreviewStopLng(authoritativeStopLng);
      }

      if (data && typeof data.entrance_lat === "number" && typeof data.entrance_lng === "number") {
        setEntranceLat(data.entrance_lat);
        setEntranceLng(data.entrance_lng);
        setEntranceRegion({
          latitude: data.entrance_lat,
          longitude: data.entrance_lng,
          latitudeDelta: 0.006,
          longitudeDelta: 0.006,
        });
      } else {
        if (localRaw) {
          const localParsed: StopIntel = JSON.parse(localRaw);
          delete localParsed.entranceLat;
          delete localParsed.entranceLng;
          localParsed.updatedAt = new Date().toISOString();
          await workingIntel(sessionUserId).setItem(stopId, JSON.stringify(localParsed));
          if (!current()) return;
        }

        setEntranceLat(null);
        setEntranceLng(null);
        setEntranceRegion({
          latitude: lat,
          longitude: lng,
          latitudeDelta: 0.01,
          longitudeDelta: 0.01,
        });
      }

      if (reconnect && data) {
        setCurrentStopName(data.name);
        setCurrentStopAddress(data.address ?? "");
        setCanDeleteStop(Boolean(owned));
        const sharedOwner = "user_id" in data && typeof data.user_id === "string" ? data.user_id : null;
        setStopOwnerId(owned ? sessionUserId : sharedOwner);
      }
      setEntranceLoaded(true);
      return true;
    } catch (error) {
      if (reconnect) throw error;
      if (request !== entranceLoadRequestRef.current) return;
      const snapshot = sessionUserId
        ? await getOfflineStopSnapshot(sessionUserId, stopId).catch(() => null)
        : null;
      if (request !== entranceLoadRequestRef.current) return;
      if (snapshot) {
        setPreviewStopLat(snapshot.stop.lat);
        setPreviewStopLng(snapshot.stop.lng);
        setCurrentStopName(snapshot.stop.name);
        setCurrentStopAddress(snapshot.stop.address ?? "");
        if (
          typeof snapshot.stop.entrance_lat === "number" &&
          typeof snapshot.stop.entrance_lng === "number"
        ) {
          setEntranceLat(snapshot.stop.entrance_lat);
          setEntranceLng(snapshot.stop.entrance_lng);
          setEntranceRegion({
            latitude: snapshot.stop.entrance_lat,
            longitude: snapshot.stop.entrance_lng,
            latitudeDelta: 0.006,
            longitudeDelta: 0.006,
          });
        }
        setOfflineSavedAt(snapshot.savedAt);
      }
      setEntranceLoaded(true);
    }
  }

  async function loadReports(ownerUserId = sessionUserId, discardEdits = false, reconnect?: AbortSignal, editorId = myReportId) {
    const request = ++reportLoadRequestRef.current;
    if (!reconnect) setOwnReportLoaded(false);
    try {
      // The shared read cannot fall back to disk. While offline this is our
      // only request. Keep the displayed snapshot intact on a partial recovery.
      const liveReports = reconnect ? await readFreightIqStopReports(stopId, reconnect) : null;
      if (request !== reportLoadRequestRef.current || reconnect?.aborted) return;
      if (liveReports?.some((row) => row.stop_id !== stopId)) return;
      const [owned, shared] = await Promise.allSettled([
        readOwnedFreightIqReport(stopId, reconnect ? { requireLive: true, signal: reconnect } : undefined),
        liveReports ?? (startupRecovery.offline() ? Promise.reject(new Error("Offline"))
          : readFreightIqStopReports(stopId)),
      ]);
      if (request !== reportLoadRequestRef.current || reconnect?.aborted) return;
      if (reconnect) {
        if (owned.status === "rejected" || (owned.value && owned.value.user_id !== ownerUserId)) return;
        if (!(await loadEntrance(reconnect)) || reconnect.aborted) return;
      }
      const offlineSnapshot =
        shared.status === "rejected" && ownerUserId
          ? await getOfflineStopSnapshot(ownerUserId, stopId).catch(() => null)
          : null;
      if (request !== reportLoadRequestRef.current || ownerUserId !== startupRecovery.localDriver()) return;
      const data = shared.status === "fulfilled" ? shared.value : (offlineSnapshot?.reports ?? []);
      const hydrated = data.map((report) => ({
        ...report,
        contact_people: report.contact_people,
        contact_phones: report.contact_phones,
        username: report.username ?? "Driver",
        tractor_type: report.profile_tractor_type ?? report.tractor_type ?? null,
      })) as ReportRow[];

      setReportsLoadError(shared.status === "rejected" && !offlineSnapshot);
      setReportReadMessage(
        shared.status === "rejected" && !offlineSnapshot
          ? freightIqReadMessage(shared.reason, "Could not refresh shared reports.")
          : null,
      );
      if (shared.status === "fulfilled" || offlineSnapshot) {
        setBlockedContributorIds([]);
        setReports(hydrated);
        if (offlineSnapshot) {
          setOfflineSavedAt(offlineSnapshot.savedAt);
          setVoteStatsByReportId(
            Object.fromEntries(
              hydrated.map((report) => [
                report.id,
                {
                  up: Number(report.vote_up_count ?? 0),
                  down: Number(report.vote_down_count ?? 0),
                  myVote: 0,
                },
              ]),
            ),
          );
        } else {
          setOfflineSavedAt(null);
          void loadVotesForReports(hydrated);
        }
      }
      if (owned.status === "rejected") {
        if (offlineSnapshot) {
          const sharedCoreIntel = getSharedCoreIntel(hydrated);
          inheritedCoreIntelRef.current = {
            ...(sharedCoreIntel.deliveryType ? { deliveryType: sharedCoreIntel.deliveryType } : {}),
            ...(sharedCoreIntel.truckFit ? { truckFit: sharedCoreIntel.truckFit } : {}),
            ...(sharedCoreIntel.backInRequired !== null
              ? { backInRequired: sharedCoreIntel.backInRequired }
              : {}),
          };
          setDeliveryType(sharedCoreIntel.deliveryType ?? "");
          setTruckFit(sharedCoreIntel.truckFit ?? "");
          setBackInRequired(sharedCoreIntel.backInRequired);
          return;
        }
        throw owned.reason;
      }
      const mine = owned.value;
      if (mine && mine.user_id !== ownerUserId) throw new Error("Report owner changed.");
      const editor = reportEditorSnapshotRef.current;
      if (
        !discardEdits &&
        reportEditorInitializedRef.current &&
        editor.currentReportSnapshot !== editor.savedReportSnapshot
      ) {
        // Refreshing shared reports must not replace an in-progress Intel edit.
        if ((mine?.id ?? null) !== editorId) {
          // A newly synced report can acquire its permanent ID while the driver
          // is typing. Keep the original snapshot and let the receipt verify it.
          if (!mine || !hasTemporaryReportId(ownReportBaseline.current?.report, editorId))
            throw new Error("Report changed during editing.");
        }
        setOwnReportLoaded(true);
        return;
      }
      // A background refresh must not change what an in-progress edit is based on.
      ownReportBaseline.current = {report: mine};
      // A failed shared read must not clear the driver's own report ID or fields.
      // Only freshly loaded shared data may supply inherited defaults.
      const sharedCoreIntel = getSharedCoreIntel(hydrated);
      const loadedDeliveryType =
        mine?.delivery_type === "Dock" ||
        mine?.delivery_type === "Forklift" ||
        mine?.delivery_type === "Liftgate"
          ? mine.delivery_type
          : (sharedCoreIntel.deliveryType ?? "");
      const loadedTruckFit =
        mine?.truck_fit === "53'" ||
        mine?.truck_fit === "48'" ||
        mine?.truck_fit === "40'" ||
        mine?.truck_fit === "28'"
          ? mine.truck_fit
          : (sharedCoreIntel.truckFit ?? "");
      const loadedBackInRequired =
        typeof mine?.back_in_required === "boolean"
          ? mine.back_in_required
          : sharedCoreIntel.backInRequired;

      inheritedCoreIntelRef.current = {
        ...(mine?.delivery_type == null && sharedCoreIntel.deliveryType
          ? { deliveryType: sharedCoreIntel.deliveryType }
          : {}),
        ...(mine?.truck_fit == null && sharedCoreIntel.truckFit
          ? { truckFit: sharedCoreIntel.truckFit }
          : {}),
        ...(mine?.back_in_required == null && sharedCoreIntel.backInRequired !== null
          ? { backInRequired: sharedCoreIntel.backInRequired }
          : {}),
      };

      if (mine) {
        const loadedContact = readStructuredContact(mine);

        setMyReportId(mine.id);
        setDeliverFromType((mine.deliver_from_type as any) ?? "");
        setDeliverFromDetails(mine.deliver_from_details ?? "");
        setDeliveryType(loadedDeliveryType);
        setApproachHint(mine.approach_hint ?? "");
        setBackInRequired(loadedBackInRequired ?? null);
        setTruckFit(loadedTruckFit);
        setContactPeople(loadedContact.people);
        setCheckInNotes(loadedContact.checkInNotes);
        setNotes(mine.notes ?? "");
        setSavedReportSnapshot(
          createReportSnapshot({
            deliverFromType: mine.deliver_from_type ?? "",
            deliverFromDetails: mine.deliver_from_details ?? "",
            deliveryType: loadedDeliveryType,
            approachHint: mine.approach_hint ?? "",
            backInRequired: loadedBackInRequired ?? null,
            truckFit: loadedTruckFit,
            contactPeople: loadedContact.people,
            checkInNotes: loadedContact.checkInNotes,
            notes: mine.notes ?? "",
          }),
        );
      } else {
        setMyReportId(null);
        // An untouched form inherited from a snapshot isn't an unsaved edit.
        setSavedReportSnapshot(createReportSnapshot({
          deliverFromType: "", deliverFromDetails: "", deliveryType: loadedDeliveryType,
          approachHint: "", backInRequired: loadedBackInRequired ?? null, truckFit: loadedTruckFit,
          contactPeople: [], checkInNotes: "", notes: "",
        }));
        setDeliverFromType("");
        setDeliverFromDetails("");
        setDeliveryType(loadedDeliveryType);
        setApproachHint("");
        setBackInRequired(loadedBackInRequired ?? null);
        setTruckFit(loadedTruckFit);
        setContactPeople([]);
        setCheckInNotes("");
        setNotes("");
      }

      reportEditorInitializedRef.current = true;
      setOwnReportLoaded(true);
    } catch (error) {
      if (reconnect) throw error;
      if (request !== reportLoadRequestRef.current) return;
      Alert.alert(
        "Couldn't load your Intel",
        "We couldn't confirm your existing report. Your entries have not been cleared. Try again before saving.",
        [
          { text: "Not now", style: "cancel" },
          { text: "Try again", onPress: () => void loadReports() },
        ],
      );
    } finally {
      if (!reconnect && request === reportLoadRequestRef.current) setReportsLoaded(true);
    }
  }

  function ensureOwnReportLoaded() {
    if (ownReportLoaded) return true;
    Alert.alert("Intel not ready", "Load your existing report before editing or saving.", [
      { text: "Not now", style: "cancel" },
      { text: "Try again", onPress: () => void loadReports() },
    ]);
    return false;
  }

  async function loadVotesForReports(reportRows: ReportRow[]) {
    try {
      if (!reportRows.length) {
        setVoteStatsByReportId({});
        return;
      }

      const next: Record<string, ReportVoteStats> = {};

      for (const report of reportRows) {
        next[report.id] = {
          up: Number(report.vote_up_count ?? 0),
          down: Number(report.vote_down_count ?? 0),
          myVote: report.caller_vote === 1 || report.caller_vote === -1 ? report.caller_vote : 0,
        };
      }

      setVoteStatsByReportId(next);
    } catch {
      Alert.alert("Vote load failed", "Something went wrong loading votes.");
    }
  }

  const sortedReports = useMemo(() => {
    const copy = reports.filter((report) => !blockedContributorIds.includes(report.user_id));

    copy.sort((a, b) => {
      const aStats = voteStatsByReportId[a.id] ?? { up: 0, down: 0, myVote: 0 };
      const bStats = voteStatsByReportId[b.id] ?? { up: 0, down: 0, myVote: 0 };

      const aScore = aStats.up - aStats.down;
      const bScore = bStats.up - bStats.down;
      if (bScore !== aScore) return bScore - aScore;

      if (bStats.up !== aStats.up) return bStats.up - aStats.up;

      const aTime = new Date(a.updated_at).getTime();
      const bTime = new Date(b.updated_at).getTime();
      return bTime - aTime;
    });

    return copy;
  }, [blockedContributorIds, reports, voteStatsByReportId]);

  const reportTargets = stopReportTargets(stopId, stopOwnerId, sessionUserId, sortedReports);

  function openReport(target: (typeof reportTargets)[number]) {
    setChoosingReport(false);
    router.push({
      pathname: "/report-stop-content",
      params: {
        subjectType: target.subjectType,
        subjectId: target.subjectId,
        ownerId: target.ownerId,
        ...(target.subjectType === "report" ? { ownerName: target.ownerName } : {}),
      },
    });
  }

  const deliverFromChips: {
    value: Exclude<typeof deliverFromType, "">;
    label: string;
  }[] = [
    { value: "Dock", label: "Dock" },
    { value: "Alley", label: "Alley" },
    { value: "Back door", label: "Back Door" },
    { value: "Street/Curb", label: "Street/Curb" },
    { value: "Parking lot", label: "Parking Lot" },
    { value: "Other", label: "Other" },
  ];

  const approachChips = [
    "Any Direction",
    "Approach from North",
    "Approach from South",
    "Approach from East",
    "Approach from West",
    "Wide turn needed",
    "No turnaround",
  ];

  const selectedApproachChips = approachChips.filter((approach) =>
    approachHint
      .split(";")
      .map((part) => part.trim().toLowerCase())
      .includes(approach.toLowerCase()),
  );
  const approachSummary = selectedApproachChips.length
    ? selectedApproachChips.join(" · ")
    : "Select approach options";

  function appendApproach(text: string) {
    setApproachHint((previous) => {
      const parts = previous
        .split(";")
        .map((part) => part.trim())
        .filter(Boolean);
      const alreadySelected = parts.some((part) => part.toLowerCase() === text.toLowerCase());

      return alreadySelected
        ? parts.filter((part) => part.toLowerCase() !== text.toLowerCase()).join("; ")
        : [...parts, text].join("; ");
    });
  }

  function contactPhoneCount(people = contactPeople) {
    return people.reduce((count, person) => count + person.phones.length, 0);
  }

  function addContactPerson() {
    if (contactEditorOpen) reveal.toggle(`contact-${contactPeople.length}`, false);
    setExpandedContactIndex(contactPeople.length);
    setContactPeople((previous) => [...previous, { name: "", phones: [] }]);
  }

  function updateContactPersonName(personIndex: number, name: string) {
    setContactPeople((previous) =>
      previous.map((person, index) => (index === personIndex ? { ...person, name } : person)),
    );
  }

  function removeContactPerson(personIndex: number) {
    setContactPeople((previous) => previous.filter((_, index) => index !== personIndex));
    setExpandedContactIndex((previous) => {
      if (previous === null || previous === personIndex) return null;
      return previous > personIndex ? previous - 1 : previous;
    });
  }

  function contactSummary(person: ContactPerson, personIndex: number) {
    const name = person.name.trim() || `Contact ${personIndex + 1}`;
    const phones = person.phones
      .filter((phone) => phone.number.trim())
      .map((phone) => `${phoneTypeLabel(phone.type)} ${phone.number}`);
    return { name, detail: phones.length ? phones.join(" • ") : "No phone number added" };
  }

  function addContactPhone(personIndex: number) {
    if (contactPhoneCount() >= 5) return;

    const phoneIndex = contactPeople[personIndex]?.phones.length;
    if (phoneIndex === undefined) return;

    pendingContactPhoneFocusRef.current = `${personIndex}-${phoneIndex}`;
    setContactPeople((previous) => {
      return previous.map((person, index) =>
        index === personIndex
          ? {
              ...person,
              phones: [...person.phones, { type: "mobile", number: "" }],
            }
          : person,
      );
    });
  }

  useEffect(() => {
    const pendingKey = pendingContactPhoneFocusRef.current;
    if (!pendingKey) return;

    const input = contactPhoneInputRefs.current.get(pendingKey);
    if (!input) return;

    pendingContactPhoneFocusRef.current = null;
    requestAnimationFrame(() => input.focus());
  }, [contactPeople]);

  function updateContactPhone(
    personIndex: number,
    phoneIndex: number,
    update: Partial<ContactPhone>,
  ) {
    setContactPeople((previous) =>
      previous.map((person, index) =>
        index === personIndex
          ? {
              ...person,
              phones: person.phones.map((phone, index) =>
                index === phoneIndex ? { ...phone, ...update } : phone,
              ),
            }
          : person,
      ),
    );
  }

  function removeContactPhone(personIndex: number, phoneIndex: number) {
    setContactPeople((previous) =>
      previous.map((person, index) =>
        index === personIndex
          ? { ...person, phones: person.phones.filter((_, index) => index !== phoneIndex) }
          : person,
      ),
    );
  }

  async function openContactAction(action: "call" | "message", phone: ContactPhone) {
    if (!isValidPhone(phone.number)) {
      Alert.alert("Check phone number", "Enter a valid phone number before using this action.");
      return;
    }

    try {
      const scheme = action === "call" ? "tel" : "sms";
      await Linking.openURL(`${scheme}:${dialablePhone(phone.number)}`);
    } catch {
      Alert.alert(
        action === "call" ? "Unable to call" : "Unable to message",
        "This device could not open the requested app.",
      );
    }
  }

  function keepAdditionalIntelInputVisible(nodeHandle: number, additionalOffset = 96) {
    setTimeout(() => {
      if (writing.current.field) return;
      additionalIntelScrollRef.current?.scrollResponderScrollNativeHandleToKeyboard(
        nodeHandle,
        additionalOffset,
        true,
      );
    }, 250);
  }

  const checkInInput = useRef<NativeTextInput>(null);
  const [checkInViewport, setCheckInViewport] = useState(0);
  const checkInScroll = useRef({ manual: false, revision: 0 });

  // Contact rows above this field can expand. Measure the actual input and
  // scroll view in the same window after the keyboard or text resizes.
  function revealCheckIn() {
    const input = checkInInput.current;
    const scroll = scrollViewRef.current;
    const viewport = scroll?.getNativeScrollRef();
    const state = checkInScroll.current;
    if (!input?.isFocused() || !scroll || !viewport || state.manual) return;
    const revision = ++state.revision;
    const current = () => state.revision === revision && !state.manual &&
      checkInInput.current === input && input.isFocused() && scrollViewRef.current === scroll;
    requestAnimationFrame(() => {
      if (!current()) return;
      viewport.measureInWindow((_, top, _width, height) => {
        if (!current()) return;
        input.measureInWindow((_, y, _width, size) => {
          if (!current()) return;
          const offset = stopScrollY.current;
          const target = intelInputScrollTarget(offset, height, offset + y - top, size);
          if (target !== null) scroll.scrollTo({ y: target, animated: false });
        });
      });
    });
  }

  function keepContactFieldVisible(nodeHandle: number) {
    const offset = Platform.OS === "android" ? (usesAccessibilityLayout ? 460 : 280) : 120;
    const draft = originalContact.current;
    setTimeout(() => {
      if (draft && originalContact.current === draft && !checkInInput.current?.isFocused()) {
        scrollViewRef.current?.scrollResponderScrollNativeHandleToKeyboard(nodeHandle, offset, true);
      }
    }, 250);
  }

  const deliveryZonePreviewRegion = useMemo(() => {
    if (typeof entranceLat !== "number" || typeof entranceLng !== "number") return null;

    return getDeliveryZonePreviewRegion(previewStopLat, previewStopLng, entranceLat, entranceLng);
  }, [entranceLat, entranceLng, previewStopLat, previewStopLng]);

  async function deleteMyReport() {
    if (sessionUserId && (await loadStopChanges(sessionUserId)).some(change => change.stopId === stopId)) {
      Alert.alert("Changes waiting to sync", "Your changes are saved on this phone. Let them sync before deleting this stop or report.");
      return;
    }
    if (!myReportId) return;
    if (!(await requireSignedIn())) return;

    Alert.alert("Delete My Report", "Are you sure you want to delete your report?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            setDeletingReport(true);

            const deleted = await deleteOwnedFreightIqReport(myReportId);
            if (!deleted) {
              Alert.alert("Delete failed", "Your report could not be found.");
              return;
            }

            setMyReportId(null);
            setSavedReportSnapshot(null);
            setDeliverFromType("");
            setDeliverFromDetails("");
            setApproachHint("");
            setBackInRequired(null);
            setTruckFit("");
            setContactPeople([]);
            setCheckInNotes("");
            setNotes("");

            setReports([]);
            await loadReports(sessionUserId, true);

            Alert.alert("Deleted", "Your report was deleted.");
          } catch (err: any) {
            Alert.alert("Delete failed", err?.message ?? "Unknown error");
          } finally {
            setDeletingReport(false);
          }
        },
      },
    ]);
  }

  async function saveMyReport(options: { sensitiveReviewAccepted?: boolean; stayOnIntel?: boolean; contactOnly?: boolean; coreOnly?: boolean; afterSave?: () => void } = {}) {
    if (loading || (contactEditorOpen && !options.contactOnly && !options.afterSave)) return;
    const userId = await requireSignedIn();

    if (!userId) return;
    if (userId !== sessionUserId || !ensureOwnReportLoaded()) return;

    if (!options.sensitiveReviewAccepted) {
      const sensitiveMatches = findSensitiveSharedIntel({
        deliverFromDetails: options.contactOnly ? "" : deliverFromDetails,
        approachHint: options.contactOnly ? "" : approachHint,
        checkInNotes,
        notes: options.contactOnly ? "" : notes,
      });
      if (sensitiveMatches.length > 0) {
        Alert.alert(
          "This may be private",
          "Shared Driver Intel can be seen by other FreightIQ drivers. Move gate codes, passwords, access PINs, and similar details to Locked Personal Intel.",
          [
            { text: "Review Report", style: "cancel" },
            {
              text: "Use Locked Note",
              onPress: () => {
                setAdditionalIntelOpen(false);
                void openPrivateNote(sensitiveMatches);
              },
            },
            {
              text: "Share Anyway",
              onPress: () => void saveMyReport({ ...options, sensitiveReviewAccepted: true }),
            },
          ],
        );
        return;
      }
    }

    const nonblankPhones = contactPeople.flatMap((person) =>
      person.phones.filter((phone) => phone.number.trim()),
    );
    const invalidPhoneIndex = nonblankPhones.findIndex((phone) => !isValidPhone(phone.number));
    if (invalidPhoneIndex >= 0) {
      Alert.alert(
        "Check phone number",
        `Phone ${invalidPhoneIndex + 1} must contain between 7 and 15 digits.`,
      );
      return;
    }

    const missingTypeIndex = nonblankPhones.findIndex((phone) => phone.type === null);
    if (missingTypeIndex >= 0) {
      Alert.alert(
        "Choose phone type",
        `Choose Mobile, Work Mobile, Receiving, or Office for phone ${missingTypeIndex + 1}.`,
      );
      return;
    }

    const structuredContact = {
      people: contactPeople
        .map((person) => ({
          name: person.name.trim(),
          phones: person.phones
            .filter((phone) => phone.number.trim())
            .map((phone) => ({
              type: phone.type,
              number: formatPhoneDisplay(phone.number),
            })),
        }))
        .filter((person) => person.name || person.phones.length),
      checkInNotes: checkInNotes.trim(),
    };
    const legacyContact = composeLegacyContact(structuredContact);

    try {
      setLoading(true);
      Keyboard.dismiss();

      const inheritedCoreIntel = inheritedCoreIntelRef.current;
      const ownedDeliveryType =
        inheritedCoreIntel.deliveryType === deliveryType ? null : deliveryType || null;
      const ownedTruckFit = inheritedCoreIntel.truckFit === truckFit ? null : truckFit || null;
      const ownedBackInRequired =
        inheritedCoreIntel.backInRequired === backInRequired ? null : backInRequired;
      const existing = ownReportBaseline.current?.report;
      const preserveAdditional = options.contactOnly || options.coreOnly;
      const reportFields = {
        deliver_from_type: preserveAdditional ? existing?.deliver_from_type ?? null : deliverFromType || null,
        deliver_from_details: preserveAdditional ? existing?.deliver_from_details ?? null : deliverFromDetails || null,
        delivery_type: options.contactOnly ? existing?.delivery_type ?? null : ownedDeliveryType,
        approach_hint: preserveAdditional ? existing?.approach_hint ?? null : approachHint || null,
        back_in_required: options.contactOnly ? existing?.back_in_required ?? null : ownedBackInRequired,
        truck_fit: options.contactOnly ? existing?.truck_fit ?? null : ownedTruckFit,
        contact: legacyContact,
        contact_people: structuredContact.people.length ? structuredContact.people : null,
        contact_name: structuredContact.people[0]?.name || null,
        contact_phones: nonblankPhones.length
          ? nonblankPhones.map((phone) => ({
              type: phone.type,
              number: formatPhoneDisplay(phone.number),
            }))
          : null,
        check_in_notes: structuredContact.checkInNotes || null,
        notes: preserveAdditional ? existing?.notes ?? null : notes || null,
        updated_at: new Date().toISOString(),
      };
      try {
        if (!ownReportBaseline.current) throw new Error("Load your report before editing.");
        const queued = await saveStopChange(sessionUserId, 'report', stopId, title, reportFields, ownReportBaseline.current);
        // Preserve the queue receipt so the next draft save follows this edit even
        // if the contact sync completes while the driver is still typing.
        const pending = pendingReportSnapshot(existing ?? null, queued) as FreightIqOwnedReport;
        ownReportBaseline.current = { report: pending };
        setMyReportId(pending.id);
      } catch {
        Alert.alert("Could not save on this phone", "Your entries are still here. Please try again.");
        return;
      }

      const localRaw = await workingIntel(sessionUserId).getItem(stopId);
      const localParsed: StopIntel = localRaw ? JSON.parse(localRaw) : {};

      if (!preserveAdditional) {
        localParsed.deliverFromType = deliverFromType || undefined;
        localParsed.deliverFromDetails = deliverFromDetails || undefined;
        localParsed.approachHint = approachHint || undefined;
        localParsed.notes = notes || undefined;
      }
      if (!options.contactOnly) {
        localParsed.backInRequired = backInRequired;
        localParsed.truckFit = truckFit || undefined;
      }
      localParsed.contact = legacyContact || undefined;
      localParsed.contactPeople = structuredContact.people.length
        ? structuredContact.people
        : undefined;
      localParsed.checkInNotes = structuredContact.checkInNotes || undefined;
      localParsed.updatedAt = reportFields.updated_at;
      localParsed.votesUp = localParsed.votesUp ?? 0;
      localParsed.votesDown = localParsed.votesDown ?? 0;

      await workingIntel(sessionUserId).setItem(stopId, JSON.stringify(localParsed));

      const saved = savedDraft ?? draft;
      const contact = { contactPeople: structuredContact.people, checkInNotes: structuredContact.checkInNotes };
      const snapshot = createReportSnapshot({
        ...(preserveAdditional ? saved : draft),
        ...(!options.contactOnly && { deliveryType, truckFit, backInRequired }),
        ...contact,
      });
      setSavedReportSnapshot(snapshot);
      if (options.contactOnly || (options.afterSave && contactEditorOpen)) {
        restoreContactScrollY.current = originalContact.current?.scrollY ?? null;
        originalContact.current = null;
        setContactPeople(structuredContact.people);
        setCheckInNotes(structuredContact.checkInNotes);
        setContactEditorOpen(false);
      }
      setAdditionalIntelOpen(false);
      setQuickIntelOpen(false);
      // A confirmed local save should not wait for a shared-library read.
      if (options.afterSave) {
        options.afterSave();
      } else if (options.stayOnIntel) {
        void loadReports(sessionUserId, false, undefined, ownReportBaseline.current?.report?.id);
      } else {
        returnToMap();
      }
    } finally {
      setLoading(false);
    }
  }

  async function saveQuickIntel() {
    if (loading || !ensureOwnReportLoaded()) return;
    const inheritedCoreIntel = inheritedCoreIntelRef.current;
    const hasReportCoreIntel =
      (Boolean(truckFit) && inheritedCoreIntel.truckFit !== truckFit) ||
      (Boolean(deliveryType) && inheritedCoreIntel.deliveryType !== deliveryType) ||
      (backInRequired !== null && inheritedCoreIntel.backInRequired !== backInRequired);

    if (!myReportId && !hasReportCoreIntel) {
      setQuickIntelOpen(false);
      if (quickIntelFromPreview) returnToMap();
      return;
    }

    await saveMyReport({ coreOnly: true, sensitiveReviewAccepted: true, stayOnIntel: !quickIntelFromPreview });
  }

  async function openQuickIntelFromSummary() {
    if (!(await requireSignedIn())) return;
    if (!offlineSavedAt && !ensureOwnReportLoaded()) return;

    quickIntelOriginal.current = { truckFit, deliveryType, backInRequired };
    setQuickIntelFromPreview(false);
    setQuickIntelOrder(
      getQuickIntelOrder(
        truckFit,
        typeof entranceLat === "number" && typeof entranceLng === "number",
        deliveryType,
        backInRequired,
      ),
    );
    setQuickIntelOpen(true);
  }

  function cancelQuickIntel() {
    if (loading) return;
    setQuickIntelOpen(false);
    if (quickIntelFromPreview) {
      returnToMap();
    } else if (quickIntelOriginal.current) {
      const original = quickIntelOriginal.current;
      setTruckFit(original.truckFit);
      setDeliveryType(original.deliveryType);
      setBackInRequired(original.backInRequired);
    }
  }

  async function handleVote(reportId: string, voteValue: 1 | -1) {
    const userId = await requireSignedIn();

    if (!userId) return;

    try {
      const current = voteStatsByReportId[reportId]?.myVote ?? 0;
      await setFreightIqReportVote(reportId, current === voteValue ? null : voteValue);

      await loadReports();
    } catch {
      Alert.alert("Vote failed", "Something went wrong saving your vote.");
    }
  }

  async function openEntrancePicker() {
    if (!(await requireSignedIn())) return false;

    setEntranceRegion({
      latitude: entranceLat ?? lat,
      longitude: entranceLng ?? lng,
      latitudeDelta: 0.006,
      longitudeDelta: 0.006,
    });
    setEntrancePickerOpen(true);
    return true;
  }

  async function openEntrancePickerFromQuickIntel() {
    setQuickIntelOpen(false);
    returnToQuickIntelAfterEntranceRef.current = true;

    const opened = await openEntrancePicker();
    if (!opened) {
      returnToQuickIntelAfterEntranceRef.current = false;
      setQuickIntelOpen(true);
    }
  }

  function closeEntrancePicker() {
    setEntrancePickerOpen(false);

    if (returnToQuickIntelAfterEntranceRef.current) {
      returnToQuickIntelAfterEntranceRef.current = false;
      setQuickIntelOpen(true);
    }
  }

  async function persistDeliveryZone(nextLat: number | null, nextLng: number | null) {
    try {
      await saveStopChange(sessionUserId, 'zone', stopId, title, {lat: nextLat, lng: nextLng},
        {entrance_lat: entranceLat, entrance_lng: entranceLng});
      return {saved: true, error: null};
    } catch {
      return {saved: false, error: "Could not save this change on your phone. Please try again."};
    }
  }

  async function saveEntranceAtCurrentCenter() {
    if (!(await requireSignedIn())) return;

    try {
      setSavingEntrance(true);

      const nextLat = entranceRegion.latitude;
      const nextLng = entranceRegion.longitude;

      const result = await persistDeliveryZone(nextLat, nextLng);

      if (!result.saved) {
        Alert.alert("Delivery zone save failed", result.error ?? "Please try again.");
        return;
      }


      const localRaw = await workingIntel(sessionUserId).getItem(stopId);
      const localParsed: StopIntel = localRaw ? JSON.parse(localRaw) : {};
      localParsed.entranceLat = nextLat;
      localParsed.entranceLng = nextLng;
      localParsed.updatedAt = new Date().toISOString();
      await workingIntel(sessionUserId).setItem(stopId, JSON.stringify(localParsed));

      setEntranceLat(nextLat);
      setEntranceLng(nextLng);
      closeEntrancePicker();

    } finally {
      setSavingEntrance(false);
    }
  }

  async function useStopLocationAsEntrance() {
    if (!(await requireSignedIn())) return;

    setEntranceRegion({
      latitude: lat,
      longitude: lng,
      latitudeDelta: 0.006,
      longitudeDelta: 0.006,
    });

    try {
      setSavingEntrance(true);

      const result = await persistDeliveryZone(lat, lng);

      if (!result.saved) {
        Alert.alert("Entrance save failed", result.error ?? "Please try again.");
        return;
      }


      const localRaw = await workingIntel(sessionUserId).getItem(stopId);
      const localParsed: StopIntel = localRaw ? JSON.parse(localRaw) : {};
      localParsed.entranceLat = lat;
      localParsed.entranceLng = lng;
      localParsed.updatedAt = new Date().toISOString();
      await workingIntel(sessionUserId).setItem(stopId, JSON.stringify(localParsed));

      setEntranceLat(lat);
      setEntranceLng(lng);
      closeEntrancePicker();

    } finally {
      setSavingEntrance(false);
    }
  }

  async function clearEntrance() {
    if (!(await requireSignedIn())) return;

    try {
      setSavingEntrance(true);

      const result = await persistDeliveryZone(null, null);

      if (!result.saved) {
        Alert.alert("Clear failed", result.error ?? "Please try again.");
        return;
      }

      const localRaw = await workingIntel(sessionUserId).getItem(stopId);
      const localParsed: StopIntel = localRaw ? JSON.parse(localRaw) : {};
      delete localParsed.entranceLat;
      delete localParsed.entranceLng;
      localParsed.updatedAt = new Date().toISOString();
      await workingIntel(sessionUserId).setItem(stopId, JSON.stringify(localParsed));

      setEntranceLat(null);
      setEntranceLng(null);
      closeEntrancePicker();

    } finally {
      setSavingEntrance(false);
    }
  }

  async function deleteStopNow() {
    if (sessionUserId && (await loadStopChanges(sessionUserId)).some(change => change.stopId === stopId)) {
      Alert.alert("Changes waiting to sync", "Your changes are saved on this phone. Let them sync before deleting this stop or report.");
      return;
    }
    const userId = await requireSignedIn();

    if (!userId) return;

    const isOwner = !!stopOwnerId && stopOwnerId === userId;

    if (!canDeleteStop || !isOwner) {
      Alert.alert("Delete blocked", "You can only delete stops you created.");
      return;
    }
    try {
      setDeletingStop(true);

      const deleted = await deleteOwnedFreightIqStop(stopId);
      if (!deleted) {
        Alert.alert("Delete failed", "No stop row was deleted.");
        return;
      }

      const rawPins = await AsyncStorage.getItem(PINS_KEY);
      const parsedPins: Pin[] = rawPins ? JSON.parse(rawPins) : [];
      const nextPins = parsedPins.filter((p) => p.id !== stopId);
      await AsyncStorage.setItem(PINS_KEY, JSON.stringify(nextPins));

      const rawViewPins = await AsyncStorage.getItem(VIEW_CACHE_KEY);
      const parsedViewPins: Pin[] = rawViewPins ? JSON.parse(rawViewPins) : [];
      const nextViewPins = parsedViewPins.filter((p) => p.id !== stopId);
      await AsyncStorage.setItem(VIEW_CACHE_KEY, JSON.stringify(nextViewPins));

      await workingIntel(sessionUserId).removeItem(stopId);
      await removeStopFromTodayRoute(stopId);

      Alert.alert(
        "Stop removed",
        "This stop is hidden and can be restored for 30 days.",
        [
          {
            text: "Undo",
            onPress: () => {
              void (async () => {
                try {
                  const restored = await restoreOwnedFreightIqStop(stopId);
                  if (!restored) {
                    Alert.alert("Restore failed", "This stop is no longer available to restore.");
                    return;
                  }
                  Alert.alert("Stop restored", "The stop and its Intel are available again.");
                } catch (error: any) {
                  Alert.alert("Restore failed", error?.message ?? "Please try again.");
                } finally {
                  setShowManageStop(false);
                  setManageStopView("menu");
                  router.replace({
                    pathname: "/(tabs)/(map)",
                    params: { refreshAt: String(Date.now()) },
                  });
                }
              })();
            },
          },
          {
            text: "Done",
            onPress: () => {
              setShowManageStop(false);
              setManageStopView("menu");
              router.replace({
                pathname: "/(tabs)/(map)",
                params: {
                  deletedStopId: stopId,
                  refreshAt: String(Date.now()),
                },
              });
            },
          },
        ],
        { cancelable: false },
      );
    } finally {
      setDeletingStop(false);
    }
  }

  async function confirmDeleteStop() {
    if (!(await requireSignedIn())) return;

    Alert.alert(
      "Delete this stop?",
      "This hides the stop for everyone. Its reports, Delivery Zone, and Locked Personal Intel are preserved for 30 days so you can restore it from Settings.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: deletingStop ? "Deleting..." : "Delete",
          style: "destructive",
          onPress: deleteStopNow,
        },
      ],
    );
  }

  async function updateCachedStop(fields: Partial<Pick<Pin, "name" | "address">>) {
    const rawPins = await AsyncStorage.getItem(PINS_KEY);
    const parsedPins: Pin[] = rawPins ? JSON.parse(rawPins) : [];
    const nextPins = parsedPins.map((pin) => (pin.id === stopId ? { ...pin, ...fields } : pin));
    await AsyncStorage.setItem(PINS_KEY, JSON.stringify(nextPins));

    const rawViewPins = await AsyncStorage.getItem(VIEW_CACHE_KEY);
    const parsedViewPins: Pin[] = rawViewPins ? JSON.parse(rawViewPins) : [];
    const nextViewPins = parsedViewPins.map((pin) =>
      pin.id === stopId ? { ...pin, ...fields } : pin,
    );
    await AsyncStorage.setItem(VIEW_CACHE_KEY, JSON.stringify(nextViewPins));
  }

  async function finishStopMove(location: StopDestination) {
    entranceLoadRequestRef.current += 1;
    for (const key of [PINS_KEY, VIEW_CACHE_KEY]) {
      const raw = await AsyncStorage.getItem(key);
      const pins: Pin[] = raw ? JSON.parse(raw) : [];
      await AsyncStorage.setItem(key, JSON.stringify(replaceMovedPin(pins, stopId, location)));
    }
    const rawIntel = await workingIntel(sessionUserId).getItem(stopId);
    await workingIntel(sessionUserId).setItem(
      stopId,
      JSON.stringify(replaceMovedDz(rawIntel ? JSON.parse(rawIntel) : {}, location)),
    );
    await refreshStops([
      {
        id: stopId,
        name: currentStopName,
        address: location.address,
        lat: location.lat,
        lng: location.lng,
      },
    ]);
    setEntranceLat(location.entrance_lat);
    setEntranceLng(location.entrance_lng);
    setEntranceLoaded(true);
    setPreviewStopLat(location.lat);
    setPreviewStopLng(location.lng);
    setCurrentStopAddress(location.address);
    setEditedStopAddress(location.address);
    router.setParams({
      lat: String(location.lat),
      lng: String(location.lng),
      address: location.address,
      returnToPreview: "1",
    });
    setShowManageStop(false);
    setManageStopView("menu");
    Alert.alert(
      "Stop moved",
      "The address, stop pin and Delivery Zone were saved. Your Intel and reports are unchanged.",
    );
  }

  async function saveStopName() {
    if (!(await requireSignedIn())) return;

    const trimmed = editedStopName.trim();

    if (!trimmed) {
      Alert.alert("Name required", "Please enter a business name.");
      return;
    }

    try {
      setSavingName(true);
      Keyboard.dismiss();

      const updated = await saveStopChange(sessionUserId, 'details', stopId, trimmed, {name: trimmed}, {name: currentStopName});
      if (!updated) {
        Alert.alert("Save failed", "You do not have permission to update this stop.");
        return;
      }

      await updateCachedStop({ name: trimmed });

      setCurrentStopName(trimmed);
      setEditedStopName(trimmed);
      setManageStopView("menu");


    } catch {
      Alert.alert("Save failed", "Something went wrong updating the business name.");
    } finally {
      setSavingName(false);
    }
  }

  async function saveStopAddress() {
    if (!(await requireSignedIn())) return;

    const trimmed = editedStopAddress.trim();

    if (!trimmed) {
      Alert.alert("Address required", "Please enter a stop address.");
      return;
    }

    try {
      setSavingAddress(true);
      Keyboard.dismiss();

      const updated = await saveStopChange(sessionUserId, 'details', stopId, title, {address: trimmed}, {address: currentStopAddress || null});
      if (!updated) {
        Alert.alert("Save failed", "You do not have permission to update this stop.");
        return;
      }

      await updateCachedStop({ address: trimmed });

      setCurrentStopAddress(trimmed);
      setEditedStopAddress(trimmed);
      setManageStopView("menu");


    } catch {
      Alert.alert("Save failed", "Something went wrong updating the stop address.");
    } finally {
      setSavingAddress(false);
    }
  }

  function returnToManageStopMenu() {
    Keyboard.dismiss();
    setEditedStopName(currentStopName);
    setEditedStopAddress(currentStopAddress);
    setManageStopView("menu");
  }

  function closeManageStop() {
    returnToManageStopMenu();
    setShowManageStop(false);
  }

  function formatWhen(iso: string) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";

    const now = new Date();
    const diffMs = now.getTime() - d.getTime();

    const minutes = Math.floor(diffMs / 60000);
    const hours = Math.floor(diffMs / 3600000);
    const days = Math.floor(diffMs / 86400000);

    if (minutes < 1) return "just now";
    if (minutes < 60) return `${minutes} min ago`;
    if (hours < 24) return `${hours} hr${hours === 1 ? "" : "s"} ago`;
    if (days === 1) return "yesterday";
    if (days < 7) return `${days} days ago`;

    // fallback to date for older stuff
    return d.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
  }

  function formatIntelDate(fieldUpdatedAt: string | null | undefined, reportUpdatedAt: string) {
    const d = new Date(fieldUpdatedAt ?? reportUpdatedAt);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }

  function closeCoreZone() {
    setCoreZone3D(false);
    setCoreZoneOpen(false);
  }

  useEffect(() => {
    if (!isFocused && coreZoneRoute.current === "opening") {
      coreZoneRoute.current = "away";
    } else if (isFocused && coreZoneRoute.current === "away") {
      coreZoneRoute.current = null;
      setQuickIntelOpen(true);
    }
  }, [isFocused]);

  function openStandaloneCoreZone() {
    if (coreZoneRoute.current !== "dismissing") return;
    if (typeof entranceLat !== "number" || typeof entranceLng !== "number") {
      coreZoneRoute.current = null;
      setQuickIntelOpen(true);
      return;
    }
    coreZoneRoute.current = "opening";
    router.push({
      pathname: "/yard-view-3d",
      params: {
        fromGuidance: "1",
        fromCoreIntel: "1",
        stopLatitude: String(previewStopLat),
        stopLongitude: String(previewStopLng),
        deliveryZoneLatitude: String(entranceLat),
        deliveryZoneLongitude: String(entranceLng),
      },
    });
  }

  function renderDeliveryZoneCard() {
    return (
      <AppCard contentStyle={styles.v2SectionCard}>
        <View style={styles.v2SectionHeading}>
          <View style={[styles.v2SectionIcon, { backgroundColor: colors.accentMuted }]}>
            <AppIcon color={colors.accentStrong} name="deliveryZone" size={20} />
          </View>
          <View style={styles.v2SectionHeadingCopy}>
            <Text style={[styles.v2SectionTitle, { color: colors.textPrimary }]}>
              Delivery Zone
            </Text>
            <Text style={[styles.v2SectionSubtitle, { color: colors.textSecondary }]}>
              {typeof entranceLat === "number" && typeof entranceLng === "number"
                ? "Saved truck-access point"
                : "No delivery point saved"}
            </Text>
          </View>
        </View>

        {deliveryZonePreviewRegion &&
        typeof entranceLat === "number" &&
        typeof entranceLng === "number" ? (
          <>
            <View
              pointerEvents="none"
              style={[
                styles.deliveryZonePreviewWrap,
                { borderColor: colors.border, backgroundColor: colors.surface },
              ]}
            >
              {(isFocused || embeddedStop) && !coreZoneOpen ? useOfflineZoneMap ? (
                <OfflineDeliveryZoneMap
                  stop={{ latitude: previewStopLat, longitude: previewStopLng }}
                  zone={{ latitude: entranceLat, longitude: entranceLng }}
                />
              ) : (
                <MapView
                  key={`delivery-zone-preview-${previewStopLat}-${previewStopLng}-${entranceLat}-${entranceLng}`}
                  ref={deliveryZonePreviewMapRef}
                  style={styles.deliveryZonePreviewMap}
                  mapType="satellite"
                  initialRegion={deliveryZonePreviewRegion}
                  onLayout={() =>
                    fitDeliveryZonePreviewMap(
                      deliveryZonePreviewMapRef.current,
                      previewStopLat,
                      previewStopLng,
                      entranceLat,
                      entranceLng,
                    )
                  }
                  onMapReady={() =>
                    fitDeliveryZonePreviewMap(
                      deliveryZonePreviewMapRef.current,
                      previewStopLat,
                      previewStopLng,
                      entranceLat,
                      entranceLng,
                    )
                  }
                  scrollEnabled={false}
                  zoomEnabled={false}
                  rotateEnabled={false}
                  pitchEnabled={false}
                  toolbarEnabled={false}
                  showsCompass={false}
                  showsPointsOfInterests={false}
                  showsScale={false}
                  loadingEnabled
                >
                  <Marker
                    anchor={STOP_MARKER_ANCHOR}
                    coordinate={{ latitude: previewStopLat, longitude: previewStopLng }}
                  >
                    <StopMapMarker />
                  </Marker>

                  <Marker anchor={STOP_MARKER_ANCHOR} coordinate={{ latitude: entranceLat, longitude: entranceLng }}>
                    <DeliveryZoneMapMarker />
                  </Marker>
                </MapView>
              ) : null}
            </View>

            <View style={styles.deliveryZoneActions}>
              <View
                style={[
                  styles.v2ActionRow,
                  usesAccessibilityLayout && styles.accessibilityStack,
                ]}
              >
                <AppButton
                  onPress={() => setCoreZoneOpen(true)}
                  size="compact"
                  style={[
                    styles.v2ActionButton,
                    usesAccessibilityLayout && styles.accessibilityActionButton,
                    { borderColor: colors.accentStrong },
                  ]}
                  variant="secondary"
                >
                  View DZ
                </AppButton>
                <AppButton
                  disabled={Boolean(offlineSavedAt)}
                  onPress={() => void openEntrancePickerFromQuickIntel()}
                  size="compact"
                  style={[
                    styles.v2ActionButton,
                    usesAccessibilityLayout && styles.accessibilityActionButton,
                    { borderColor: offlineSavedAt ? colors.border : colors.accentStrong },
                  ]}
                  variant="secondary"
                >
                  Edit DZ
                </AppButton>
              </View>
            </View>
          </>
        ) : (
          <AppButton
            disabled={Boolean(offlineSavedAt)}
            fullWidth
            onPress={() => void openEntrancePickerFromQuickIntel()}
          >
            Set Delivery Zone
          </AppButton>
        )}
      </AppCard>
    );
  }

  function renderContactPhoneActions(personName: string, phone: ContactPhone) {
    const validPhone = isValidPhone(phone.number);
    const label = `${personName.trim() || phoneTypeLabel(phone.type)}, ${formatPhoneDisplay(phone.number)}`;
    return (
      <View style={styles.contactActionRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Call ${label}`}
          disabled={!validPhone}
          style={[intelStyles.contactActionButton, !validPhone && styles.contactActionButtonDisabled]}
          onPress={() => void openContactAction("call", phone)}
        >
          <MaterialIcons name="phone" size={20} color={colors.accentStrong} />
        </Pressable>
        {canMessagePhoneType(phone.type) ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Message ${label}`}
            disabled={!validPhone}
            style={[intelStyles.contactActionButton, !validPhone && styles.contactActionButtonDisabled]}
            onPress={() => void openContactAction("message", phone)}
          >
            <MaterialIcons name="message" size={20} color={colors.accentStrong} />
          </Pressable>
        ) : null}
      </View>
    );
  }

  function renderContactCheckIn() {
    const hasContact = contactPeople.length > 0 || Boolean(checkInNotes.trim());
    return (
      <AppCard contentStyle={styles.v2SectionCard} onLayout={(event) => reveal.layout("contacts", event)}>
        <Text style={[styles.v2SectionTitle, { color: colors.textPrimary }]}>Contact / Check-In</Text>
        {contactEditorOpen ? (
          <>
            <View style={intelStyles.contactEditorCard}>
              <Text style={intelStyles.helperText}>
                Add business delivery contacts only. Do not include passwords, gate codes,
                or unrelated personal information.
              </Text>

              {contactPeople.map((person, personIndex) => {
                const expanded = expandedContactIndex === personIndex;
                const summary = contactSummary(person, personIndex);
                return (
                  <View
                    key={`contact-person-${personIndex}`}
                    onLayout={(event) => reveal.layout(`contact-${personIndex}`, event)}
                    style={[
                      intelStyles.contactPersonCard,
                      expanded ? styles.contactPersonCardExpanded : null,
                    ]}
                  >
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ expanded }}
                      accessibilityLabel={`${summary.name}, ${summary.detail}`}
                      accessibilityHint={
                        expanded ? "Collapses this contact" : "Expands this contact to edit"
                      }
                      onPress={() => {
                        reveal.toggle(`contact-${personIndex}`, expanded);
                        setExpandedContactIndex(expanded ? null : personIndex);
                      }}
                      style={styles.contactSummaryHeader}
                    >
                      <View style={styles.contactSummaryCopy}>
                        <Text numberOfLines={1} style={intelStyles.contactSummaryName}>
                          {summary.name}
                        </Text>
                        {expanded ? (
                          <Text numberOfLines={1} style={intelStyles.contactSummaryDetail}>
                            {summary.detail}
                          </Text>
                        ) : null}
                      </View>
                      <MaterialIcons
                        name={expanded ? "expand-less" : "expand-more"}
                        size={28}
                        color={colors.textSecondary}
                      />
                    </Pressable>

                    {!expanded ? (
                      person.phones.some((phone) => phone.number.trim()) ? (
                        <View style={styles.collapsedContactPhones}>
                          {person.phones
                            .filter((phone) => phone.number.trim())
                            .map((phone, phoneIndex) => {
                              const validPhone = isValidPhone(phone.number);
                              const phoneLabel = `${phoneTypeLabel(phone.type)} ${phone.number}`;
                              return (
                                <View
                                  key={`collapsed-contact-phone-${phoneIndex}`}
                                  style={styles.collapsedContactPhoneRow}
                                >
                                  <Pressable
                                    accessibilityRole="button"
                                    accessibilityLabel={`Call ${summary.name}, ${phoneLabel}`}
                                    disabled={!validPhone}
                                    onPress={() => openContactAction("call", phone)}
                                    style={({ pressed }) => [
                                      styles.collapsedContactPhoneCall,
                                      !validPhone && styles.contactActionButtonDisabled,
                                      pressed && validPhone
                                        ? styles.collapsedContactActionPressed
                                        : null,
                                    ]}
                                  >
                                    <Text
                                      numberOfLines={1}
                                      style={intelStyles.contactSummaryDetail}
                                    >
                                      {phoneLabel}
                                    </Text>
                                    <MaterialIcons
                                      name="phone"
                                      size={20}
                                      color={colors.accentStrong}
                                    />
                                  </Pressable>
                                  {canMessagePhoneType(phone.type) ? (
                                    <Pressable
                                      accessibilityRole="button"
                                      accessibilityLabel={`Message ${summary.name}, ${phoneLabel}`}
                                      disabled={!validPhone}
                                      hitSlop={6}
                                      onPress={() => openContactAction("message", phone)}
                                      style={({ pressed }) => [
                                        styles.collapsedContactMessageButton,
                                        !validPhone && styles.contactActionButtonDisabled,
                                        pressed && validPhone
                                          ? styles.collapsedContactActionPressed
                                          : null,
                                      ]}
                                    >
                                      <MaterialIcons
                                        name="message"
                                        size={20}
                                        color={colors.accentStrong}
                                      />
                                    </Pressable>
                                  ) : null}
                                </View>
                              );
                            })}
                        </View>
                      ) : (
                        <Text style={intelStyles.contactSummaryDetail}>
                          No phone number added
                        </Text>
                      )
                    ) : null}

                    {expanded ? (
                      <>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Remove contact ${personIndex + 1}`}
                          hitSlop={8}
                          onPress={() => removeContactPerson(personIndex)}
                          style={styles.removeContactButton}
                        >
                          <MaterialIcons
                            name="delete-outline"
                            size={20}
                            color={destructiveTextColor}
                          />
                          <Text style={intelStyles.removeContactText}>Remove Contact</Text>
                        </Pressable>
                        <Text style={intelStyles.contactFieldLabel}>Contact Name</Text>
                        <TextInput
                          placeholderTextColor={colors.textSecondary}
                          keyboardAppearance={colorScheme}
                          accessibilityLabel={`Contact ${personIndex + 1} name`}
                          value={person.name}
                          maxLength={100}
                          onChangeText={(text) => updateContactPersonName(personIndex, text)}
                          onFocus={(event) =>
                            keepContactFieldVisible(event.nativeEvent.target)
                          }
                          placeholder="e.g. Shipping desk or contact name"
                          style={intelStyles.input}
                          autoCapitalize="words"
                        />
                        {person.phones.map((phone, phoneIndex) => {
                          const validPhone = isValidPhone(phone.number);
                          return (
                            <View
                              key={`contact-phone-${phoneIndex}`}
                              style={intelStyles.contactPhoneCard}
                            >
                              <View style={styles.contactPhoneHeader}>
                                <Text style={intelStyles.contactPhoneRowTitle}>
                                  Phone {phoneIndex + 1}
                                </Text>
                                <Pressable
                                  accessibilityRole="button"
                                  accessibilityLabel={`Remove phone ${phoneIndex + 1} from contact ${personIndex + 1}`}
                                  hitSlop={8}
                                  onPress={() =>
                                    removeContactPhone(personIndex, phoneIndex)
                                  }
                                >
                                  <MaterialIcons
                                    name="close"
                                    size={22}
                                    color={colors.textSecondary}
                                  />
                                </Pressable>
                              </View>
                              <View style={styles.contactTypeRow}>
                                {CONTACT_PHONE_TYPES.map((type) => (
                                  <Chip
                                    themed
                                    key={type}
                                    label={CONTACT_PHONE_LABELS[type]}
                                    active={phone.type === type}
                                    onPress={() =>
                                      updateContactPhone(personIndex, phoneIndex, { type })
                                    }
                                    style={styles.contactTypeChip}
                                  />
                                ))}
                              </View>
                              <View style={styles.contactPhoneInputRow}>
                                <TextInput
                                  ref={(input) => {
                                    const key = `${personIndex}-${phoneIndex}`;
                                    if (input) {
                                      contactPhoneInputRefs.current.set(key, input);
                                    } else {
                                      contactPhoneInputRefs.current.delete(key);
                                    }
                                  }}
                                  placeholderTextColor={colors.textSecondary}
                                  keyboardAppearance={colorScheme}
                                  accessibilityLabel={`${person.name || `Contact ${personIndex + 1}`} ${phoneTypeLabel(phone.type)} phone number`}
                                  value={phone.number}
                                  onChangeText={(text) =>
                                    updateContactPhone(personIndex, phoneIndex, {
                                      number: formatPhoneInput(text),
                                    })
                                  }
                                  onFocus={(event) =>
                                    keepContactFieldVisible(event.nativeEvent.target)
                                  }
                                  placeholder="Phone number"
                                  keyboardType="phone-pad"
                                  style={[intelStyles.input, styles.contactPhoneInput]}
                                />
                                {renderContactPhoneActions(person.name, phone)}
                              </View>
                              {phone.number && !validPhone ? (
                                <Text style={intelStyles.contactValidationText}>
                                  Enter a phone number with 7–15 digits.
                                </Text>
                              ) : null}
                            </View>
                          );
                        })}
                        {contactPhoneCount() < 5 ? (
                          <Pressable
                            accessibilityRole="button"
                            style={intelStyles.addContactPhoneButton}
                            onPress={() => addContactPhone(personIndex)}
                          >
                            <MaterialIcons
                              name="add"
                              size={20}
                              color={colors.accentStrong}
                            />
                            <Text style={intelStyles.addContactPhoneText}>
                              Add phone number
                            </Text>
                          </Pressable>
                        ) : null}
                      </>
                    ) : null}
                  </View>
                );
              })}

              <Pressable
                accessibilityRole="button"
                style={intelStyles.addContactPhoneButton}
                onPress={addContactPerson}
              >
                <MaterialIcons name="person-add" size={20} color={colors.accentStrong} />
                <Text style={intelStyles.addContactPhoneText}>
                          {contactPeople.length ? "Add another contact" : "Add contact"}
                        </Text>
              </Pressable>
              <Text style={intelStyles.contactLimitText}>
                {contactPhoneCount()} of 5 phone numbers used
              </Text>

              <Text style={intelStyles.contactFieldLabel}>Check-In / Driver Entrance</Text>
              <TextInput
                placeholderTextColor={colors.textSecondary}
                keyboardAppearance={colorScheme}
                ref={checkInInput}
                value={checkInNotes}
                maxLength={500}
                scrollEnabled
                onChangeText={text => {
                  setCheckInNotes(text);
                  if (checkInScroll.current.manual) {
                    checkInScroll.current.manual = false;
                    revealCheckIn();
                  }
                }}
                onFocus={() => {
                  reveal.cancel();
                  checkInScroll.current.manual = false;
                  revealCheckIn();
                }}
                onBlur={() => { checkInScroll.current.revision++; }}
                onLayout={revealCheckIn}
                placeholder="e.g. Ring the buzzer at the blue man door on the east side, or call receiving before backing into the dock"
                style={[intelStyles.input, intelInputBounds(checkInViewport, 88)]}
                multiline
              />
            </View>
            <View style={[styles.v2ActionRow, usesAccessibilityLayout && styles.accessibilityStack]}>
              <AppButton size="compact" variant="secondary" disabled={loading} onPress={() => {
                Keyboard.dismiss();
                if (originalContact.current) {
                  setContactPeople(originalContact.current.people);
                  setCheckInNotes(originalContact.current.notes);
                  restoreContactScrollY.current = originalContact.current.scrollY;
                  originalContact.current = null;
                }
                setContactEditorOpen(false);
              }}>
                Cancel
              </AppButton>
              <AppButton size="compact" loading={loading} onPress={() => void saveMyReport({ contactOnly: true, stayOnIntel: true })}>
                Save
              </AppButton>
            </View>
          </>
        ) : (
          <View style={{ gap: Spacing.md }} onLayout={() => {
            const y = restoreContactScrollY.current;
            if (y === null) return;
            restoreContactScrollY.current = null;
            scrollViewRef.current?.scrollTo({ y, animated: false });
          }}>
            {contactPeople.map((person, index) => {
              const { name } = contactSummary(person, index);
              const phones = person.phones.filter(phone => phone.number.trim());
              return (
                <View key={index} style={styles.reportContactPerson}>
                  <Text style={[styles.v2SectionSubtitle, { color: colors.textPrimary }]}>{name}</Text>
                  {phones.length ? phones.map((phone, phoneIndex) => (
                    <View key={phoneIndex} style={styles.reportContactPhoneRow}>
                      <Text style={[styles.reportContactPhoneCopy, styles.v2SectionSubtitle, { color: colors.textSecondary }]}>
                        {phoneTypeLabel(phone.type)} {formatPhoneDisplay(phone.number)}
                      </Text>
                      {renderContactPhoneActions(name, phone)}
                    </View>
                  )) : (
                    <Text style={[styles.v2SectionSubtitle, { color: colors.textSecondary }]}>No phone number added</Text>
                  )}
                </View>
              );
            })}
            {checkInNotes.trim() ? (
              <Text style={[styles.v2SectionSubtitle, { color: colors.textSecondary }]}>{checkInNotes}</Text>
            ) : null}
            <AppButton
              disabled={Boolean(offlineSavedAt)}
              size="compact"
              variant="secondary"
              style={{ alignSelf: "flex-start", borderColor: offlineSavedAt ? colors.border : colors.accentStrong }}
              onPress={async () => {
                if (!(await requireSignedIn()) || !ensureOwnReportLoaded()) return;
                originalContact.current = { people: contactPeople, notes: checkInNotes, scrollY: stopScrollY.current };
                setExpandedContactIndex(null);
                if (!hasContact) addContactPerson();
                reveal.toggle("contacts", false);
                setContactEditorOpen(true);
              }}
            >
              {hasContact ? "Edit" : "Add Contact"}
            </AppButton>
          </View>
        )}
      </AppCard>
    );
  }

  useEffect(() => {
    if (!quickIntelRequested || (!isFocused && !embeddedStop)) return;
    const listener = BackHandler.addEventListener("hardwareBackPress", () => {
      if (loading) return true;
      if (coreZoneOpen) closeCoreZone();
      else returnToMap();
      return true;
    });
    return () => listener.remove();
  });

  return (
    <SafeAreaView edges={embeddedStop ? [] : undefined} style={{ flex: 1, backgroundColor: colors.background }}>
      <KeyboardAvoidingView
        style={{ flex: 1, backgroundColor: colors.background }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <View style={{ flex: 1 }}>
          {pendingExit && (
            <IntelExitPrompt
              keep={() => setPendingExit(null)}
              discard={() => void resolveExit(false)}
              save={() => void resolveExit(true)}
            />
          )}
          {quickIntelRequested ? (
            quickIntelOpen || entrancePickerOpen || handledQuickIntelRequestRef.current === openedAt ? null : (
              <>
                <DestinationBackButton label="Back to Map" style={{ marginHorizontal: Spacing.md }} onPress={() => returnToMap()} />
                <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: Spacing.sm }}>
                  <ActivityIndicator color={colors.accentStrong} />
                  <Text style={{ color: colors.textSecondary }}>Loading Core Intel…</Text>
                </View>
              </>
            )
          ) : <>
          {!embeddedStop ? (
            <DestinationBackButton label={fromSyncReview ? "Back to Sync Review" : "Back to Map"} style={{ marginHorizontal: Spacing.md }}
              onPress={() => requestExit(() => {
                setShowManageStop(false);
                setReportsExpanded(false);
                if (fromSyncReview && !mergeMode) {
                  if (router.canGoBack()) router.back();
                  else returnToMap();
                  reopenSyncReview();
                  return;
                }
                returnToMap({ includeMergeState: true });
              })} />
          ) : null}
          <ScrollView
            ref={scrollViewRef}
            onLayout={(event) => {
              reveal.onLayout(event);
              const height = event.nativeEvent.layout.height;
              if (height < stopViewportHeight.current) checkInScroll.current.manual = false;
              stopViewportHeight.current = height;
              setCheckInViewport(height);
              revealCheckIn();
            }}
            onScrollBeginDrag={() => {
              checkInScroll.current.manual = true;
              checkInScroll.current.revision++;
              reveal.cancel();
              pendingReportReveal.current = false;
              beforeReportReveal.current = null;
            }}
            onScroll={(event) => {
              reveal.onScroll(event);
              stopScrollY.current = event.nativeEvent.contentOffset.y;
            }}
            scrollEventThrottle={16}
            style={{ flex: 1, backgroundColor: colors.background }}
            contentContainerStyle={styles.container}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            canCancelContentTouches={true}
          >
            <View style={styles.header}>
              <Text style={[styles.title, { color: colors.textPrimary }]}>{displayStopName(title)}</Text>
              <PendingStopStatus stopId={stopId} />

              {mergeMode ? (
                <Text style={[styles.cardHelp, { color: colors.warning }]}>
                  Merge mode active: go back to the map and choose the stop to merge INTO.
                </Text>
              ) : null}

              {currentStopAddress ? (
                <Text style={[styles.coords, { color: colors.textSecondary }]}>
                  {displayAddress}
                </Text>
              ) : null}
            </View>

            {offlineSavedAt ? (
              <AppCard contentStyle={styles.v2SectionCard}>
                <Text style={[styles.v2SectionTitle, { color: colors.textPrimary }]}>
                  Offline copy · saved {new Date(offlineSavedAt).toLocaleString()}
                </Text>
                <Text style={[styles.v2SectionSubtitle, { color: colors.textSecondary }]}>
                  Read-only until FreightIQ reconnects.
                  {offlineSnapshotNeedsRefresh(offlineSavedAt) ? " Refresh recommended." : ""}
                </Text>
              </AppCard>
            ) : null}

            {stopId && (!reportsLoaded || !entranceLoaded) ? (
              <AppCard contentStyle={styles.reportsLoadingState}>
                <ActivityIndicator color={colors.accentStrong} />
                <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                  Loading Core Intel…
                </Text>
              </AppCard>
            ) : stopId && (reportsLoadError || (!reportEditorInitializedRef.current && !offlineSavedAt)) ? (
              <AppCard contentStyle={styles.reportsLoadingState}>
                <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                  Couldn’t load Core Intel.
                </Text>
                <AppButton variant="secondary" onPress={() => void loadReports()}>
                  Try again
                </AppButton>
              </AppCard>
            ) : (
              <StopIntelSummary
                backInRequired={backInRequired}
                deliveryType={deliveryType}
                deliveryZoneSet={typeof entranceLat === "number" && typeof entranceLng === "number"}
                editingDisabled={contactEditorOpen}
                onOpenQuickIntel={() => void openQuickIntelFromSummary()}
                truckFit={truckFit}
              />
            )}

            {renderContactCheckIn()}

            <AppCard contentStyle={styles.v2SectionCard}>
              <Text
                maxFontSizeMultiplier={
                  usesAccessibilityLayout ? STOP_DISCLOSURE_MAX_FONT_MULTIPLIER : undefined
                }
                style={[styles.v2Eyebrow, { color: colors.textSecondary }]}
              >
                {myReportId || reportHasContent ? "ADDITIONAL INFO" : "CONTRIBUTE"}
              </Text>
              <View style={styles.v2DisclosureCopy}>
                <Text
                  maxFontSizeMultiplier={
                    usesAccessibilityLayout ? STOP_DISCLOSURE_MAX_FONT_MULTIPLIER : undefined
                  }
                  style={[styles.v2SectionTitle, { color: colors.textPrimary }]}
                >
                  Additional Driver Intel
                </Text>
                <Text
                  maxFontSizeMultiplier={usesAccessibilityLayout ? 2 : undefined}
                  style={[styles.v2SectionSubtitle, { color: colors.textSecondary }]}
                >
                  Delivery details, approach, and notes
                </Text>
              </View>

              <AppButton
                disabled={Boolean(offlineSavedAt) || contactEditorOpen}
                fullWidth
                maxFontSizeMultiplier={
                  usesAccessibilityLayout ? STOP_DISCLOSURE_MAX_FONT_MULTIPLIER : undefined
                }
                onPress={() => {
                  if (!ensureOwnReportLoaded()) return;
                  setExpandedContactIndex(null);
                  setAdditionalIntelOpen(true);
                }}
                style={{ borderColor: offlineSavedAt || contactEditorOpen ? colors.border : colors.accentStrong }}
                variant="secondary"
              >
                {myReportId || reportHasContent
                  ? "View or Edit Additional Intel"
                  : "Add Additional Intel"}
              </AppButton>

              {reportIsSaved ? (
                <View accessible accessibilityLabel="Report saved" style={styles.v2SavedStatus}>
                  <AppIcon color={colors.success} name="check" size={18} />
                  <Text
                    maxFontSizeMultiplier={
                      usesAccessibilityLayout ? STOP_DISCLOSURE_MAX_FONT_MULTIPLIER : undefined
                    }
                    style={[styles.v2SavedStatusText, { color: colors.textSecondary }]}
                  >
                    Your report is saved
                  </Text>
                </View>
              ) : !contactEditorOpen && changedFields.length > 0 ? (
                <>
                  <Pressable
                    accessibilityRole="button"
                    hitSlop={10}
                    disabled={loading}
                    onPress={reviewChanges}
                    accessibilityLabel="Review unsaved report changes"
                    style={styles.v2SavedStatus}
                  >
                    <AppIcon color={colors.accentStrong} name="incomplete" size={18} />
                    <Text
                      maxFontSizeMultiplier={
                        usesAccessibilityLayout ? STOP_DISCLOSURE_MAX_FONT_MULTIPLIER : undefined
                      }
                      style={[styles.v2SavedStatusText, { color: colors.accentStrong }]}
                    >
                      Unsaved changes
                    </Text>
                    <AppIcon name="chevronRight" color={colors.accentStrong} size={18} />
                  </Pressable>
                  <AppButton
                    disabled={Boolean(offlineSavedAt) || contactEditorOpen}
                    size="compact"
                    style={styles.reportSaveAction}
                    loading={loading}
                    maxFontSizeMultiplier={
                      usesAccessibilityLayout ? STOP_DISCLOSURE_MAX_FONT_MULTIPLIER : undefined
                    }
                    onPress={() => void saveMyReport()}
                  >
                    {reportSaveLabel}
                  </AppButton>
                </>
              ) : null}
            </AppCard>

            <AppCard contentStyle={styles.v2SectionCard}>
              <View style={styles.v2DisclosureCopy}>
                <Text style={[styles.v2Eyebrow, { color: colors.textSecondary }]}>PRIVATE</Text>
                <Text style={[styles.v2SectionTitle, { color: colors.textPrimary }]}>
                  Locked Personal Intel
                </Text>
                <Text style={[styles.v2SectionSubtitle, { color: colors.textSecondary }]}>
                  {(offlineSavedAt ? privateNoteDownloaded : privateNoteExists)
                    ? "Locked note saved — content stays concealed"
                    : "Save a gate code or personal stop note"}
                </Text>
              </View>

              <AppButton
                disabled={Boolean(offlineSavedAt) && !privateNoteDownloaded}
                loading={privateNoteBusy}
                maxFontSizeMultiplier={
                  usesAccessibilityLayout ? STOP_DISCLOSURE_MAX_FONT_MULTIPLIER : undefined
                }
                onPress={() => void openPrivateNote()}
                size="compact"
                style={{
                  alignSelf: "center",
                  maxWidth: "100%",
                  borderColor: (offlineSavedAt && !privateNoteDownloaded) ? colors.border : colors.accentStrong,
                }}
                variant="secondary"
              >
                {(offlineSavedAt ? privateNoteDownloaded : privateNoteExists) ? "Unlock Personal Intel" : "Create Locked Note"}
              </AppButton>
              <Text style={[styles.privateIntelPrivacyCopy, { color: colors.textSecondary }]}>
                Private from other drivers. Requires your FreightIQ account and device unlock.
              </Text>
            </AppCard>

            <AppCard
              contentStyle={styles.v2SectionCard}
              onLayout={layoutReportsSection}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: reportsExpanded }}
                style={({ pressed }) => [
                  styles.disclosureHeader,
                  usesAccessibilityLayout ? styles.accessibilityDisclosureHeader : null,
                  pressed ? styles.disclosureRowPressed : null,
                ]}
                onPress={toggleDriverReports}
              >
                <Text
                  maxFontSizeMultiplier={
                    usesAccessibilityLayout ? STOP_DISCLOSURE_MAX_FONT_MULTIPLIER : undefined
                  }
                  style={[styles.disclosureLabel, { color: colors.textPrimary }]}
                >
                  Driver Reports
                </Text>
                <View style={styles.disclosureTrailing}>
                  <Text
                    maxFontSizeMultiplier={
                      usesAccessibilityLayout ? STOP_DISCLOSURE_MAX_FONT_MULTIPLIER : undefined
                    }
                    style={[styles.disclosureValue, { color: colors.textSecondary }]}
                  >
                    {sortedReports.length}
                  </Text>
                  {reportsExpanded ? (
                    <MaterialIcons name="expand-more" size={26} color={colors.textSecondary} />
                  ) : (
                    <AppIcon color={colors.textSecondary} name="chevronRight" />
                  )}
                </View>
              </Pressable>

              {reportsExpanded && reportsLoadError ? (
                <View
                  onLayout={sortedReports.length === 0 ? revealFirstReport : undefined}
                  style={styles.reportsLoadingState}
                >
                  <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                    {reportReadMessage} Any reports already loaded are still shown.
                  </Text>
                  <AppButton onPress={() => void loadReports()} variant="secondary">
                    Try again
                  </AppButton>
                </View>
              ) : null}
              {reportsExpanded ? (
                !reportsLoaded ? (
                  <View style={styles.reportsLoadingState}>
                    <ActivityIndicator color={colors.accentStrong} />
                    <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                      Loading driver reports…
                    </Text>
                  </View>
                ) : sortedReports.length === 0 && reportsLoadError ? null : sortedReports.length ===
                  0 ? (
                  <Text onLayout={revealFirstReport} style={[styles.emptyText, { color: colors.textSecondary }]}>
                    No reports yet. Be the first driver to add intel.
                  </Text>
                ) : (
                  sortedReports.map((r, index) => {
                    const stats = voteStatsByReportId[r.id] ?? {
                      up: 0,
                      down: 0,
                      myVote: 0,
                    };
                    const score = stats.up - stats.down;
                    const updated = new Date(r.updated_at);
                    const now = new Date();
                    const isFresh = now.getTime() - updated.getTime() < 24 * 60 * 60 * 1000;

                    return (
                      <View
                        key={r.id}
                        onLayout={index === 0 ? revealFirstReport : undefined}
                        style={[
                          styles.reportCard,
                          { borderTopColor: colors.border },
                          isFresh ? { opacity: 1 } : { opacity: 0.82 },
                        ]}
                      >
                        <View style={styles.reportHeader}>
                          <View style={{ flex: 1, gap: 2 }}>
                            <Text style={[styles.reportUser, { color: colors.textPrimary }]}>
                              {r.username ?? "Driver"}
                            </Text>

                            {r.tractor_type ? (
                              <Text style={{ color: colors.textSecondary, marginTop: 2 }}>
                                {r.tractor_type}
                              </Text>
                            ) : null}

                            <Text style={[styles.reportMeta, { color: colors.textSecondary }]}>
                              Updated {formatWhen(r.updated_at)}
                              {isFresh ? " • Recent" : ""}
                            </Text>
                          </View>

                          {index === 0 ? (
                            <View
                              style={[styles.topBadge, { backgroundColor: colors.accentMuted }]}
                            >
                              <Text style={[styles.topBadgeText, { color: colors.accentStrong }]}>
                                Top
                              </Text>
                            </View>
                          ) : null}
                        </View>

                        {r.truck_fit ? (
                          <Text style={[styles.reportLine, { color: colors.textPrimary }]}>
                            <Text style={styles.bold}>Truck Fit:</Text> {r.truck_fit}
                          </Text>
                        ) : null}

                        {r.delivery_type ? (
                          <Text style={[styles.reportLine, { color: colors.textPrimary }]}>
                            <Text style={styles.bold}>Delivery Type:</Text> {r.delivery_type}
                          </Text>
                        ) : null}

                        <Text style={[styles.reportLine, { color: colors.textPrimary }]}>
                          <Text style={styles.bold}>Back In:</Text>{" "}
                          {r.back_in_required === true
                            ? "Yes"
                            : r.back_in_required === false
                              ? "No"
                              : "Unknown"}
                        </Text>

                        {r.deliver_from_type ? (
                          <Text style={[styles.reportLine, { color: colors.textPrimary }]}>
                            <Text style={styles.bold}>Deliver From:</Text> {r.deliver_from_type}
                          </Text>
                        ) : null}

                        {r.deliver_from_details ? (
                          <View>
                            <Text style={[styles.reportLine, { color: colors.textPrimary }]}>
                              {r.deliver_from_details}
                            </Text>
                            <Text style={[styles.fieldUpdatedAt, { color: colors.textSecondary }]}>
                              Last updated{" "}
                              {formatIntelDate(r.deliver_from_details_updated_at, r.updated_at)}
                            </Text>
                          </View>
                        ) : null}

                        {r.approach_hint ? (
                          <View>
                            <Text style={[styles.reportLine, { color: colors.textPrimary }]}>
                              <Text style={styles.bold}>Best Approach:</Text> {r.approach_hint}
                            </Text>
                            <Text style={[styles.fieldUpdatedAt, { color: colors.textSecondary }]}>
                              Last updated{" "}
                              {formatIntelDate(r.approach_hint_updated_at, r.updated_at)}
                            </Text>
                          </View>
                        ) : null}

                        {(() => {
                          const reportContact = readStructuredContact(r);
                          if (!reportContact.people.length && !reportContact.checkInNotes) {
                            return null;
                          }

                          return (
                            <View style={styles.reportContactBlock}>
                              <Text
                                style={[styles.reportContactHeading, { color: colors.textPrimary }]}
                              >
                                Contact / Check-In
                              </Text>
                              {reportContact.people.map((person, personIndex) => (
                                <View
                                  key={`contact-person-${personIndex}`}
                    onLayout={(event) => reveal.layout(`contact-${personIndex}`, event)}
                                  style={styles.reportContactPerson}
                                >
                                  {person.name ? (
                                    <Text
                                      style={[
                                        styles.reportLine,
                                        styles.bold,
                                        { color: colors.textPrimary },
                                      ]}
                                    >
                                      {person.name}
                                    </Text>
                                  ) : null}
                                  {person.phones.map((phone, phoneIndex) => (
                                    <View
                                      key={`${phone.type ?? "phone"}-${phone.number}-${phoneIndex}`}
                                      style={styles.reportContactPhoneRow}
                                    >
                                      <View style={styles.reportContactPhoneCopy}>
                                        <Text
                                          style={[
                                            styles.reportPhoneType,
                                            { color: colors.textSecondary },
                                          ]}
                                        >
                                          {phoneTypeLabel(phone.type)}
                                        </Text>
                                        <Text
                                          style={[
                                            styles.reportPhoneNumber,
                                            { color: colors.textPrimary },
                                          ]}
                                        >
                                          {formatPhoneDisplay(phone.number)}
                                        </Text>
                                      </View>
                                      {renderContactPhoneActions(person.name, phone)}
                                    </View>
                                  ))}
                                </View>
                              ))}
                              {reportContact.checkInNotes ? (
                                <View>
                                  <Text style={[styles.reportLine, { color: colors.textPrimary }]}>
                                    {reportContact.checkInNotes}
                                  </Text>
                                  <Text
                                    style={[styles.fieldUpdatedAt, { color: colors.textSecondary }]}
                                  >
                                    Last updated{" "}
                                    {formatIntelDate(r.check_in_notes_updated_at, r.updated_at)}
                                  </Text>
                                </View>
                              ) : null}
                            </View>
                          );
                        })()}

                        {r.notes ? (
                          <View>
                            <Text style={[styles.reportLine, { color: colors.textPrimary }]}>
                              <Text style={styles.bold}>Driver Notes:</Text> {r.notes}
                            </Text>
                            <Text style={[styles.fieldUpdatedAt, { color: colors.textSecondary }]}>
                              Last updated {formatIntelDate(r.notes_updated_at, r.updated_at)}
                            </Text>
                          </View>
                        ) : null}

                        <Text style={[styles.reportVotes, { color: colors.textSecondary }]}>
                          Score {score} (↑{stats.up} ↓{stats.down})
                        </Text>

                        <View style={styles.voteRow}>
                          <Pressable
                            disabled={Boolean(offlineSavedAt)}
                            accessibilityRole="button"
                            style={[
                              styles.voteBtn,
                              stats.myVote === 1
                                ? {
                                    backgroundColor: colors.accentMuted,
                                    borderColor: colors.accentStrong,
                                  }
                                : {
                                    backgroundColor: colors.surface,
                                    borderColor: colors.border,
                                  },
                              offlineSavedAt ? { opacity: 0.5 } : null,
                            ]}
                            onPress={() => handleVote(r.id, 1)}
                          >
                            <Text
                              style={[
                                styles.voteBtnText,
                                {
                                  color:
                                    stats.myVote === 1 ? colors.accentStrong : colors.textPrimary,
                                },
                              ]}
                            >
                              👍 Helpful
                            </Text>
                          </Pressable>

                          <Pressable
                            disabled={Boolean(offlineSavedAt)}
                            accessibilityRole="button"
                            style={[
                              styles.voteBtn,
                              stats.myVote === -1
                                ? {
                                    backgroundColor: colors.accentMuted,
                                    borderColor: colors.accentStrong,
                                  }
                                : {
                                    backgroundColor: colors.surface,
                                    borderColor: colors.border,
                                  },
                              offlineSavedAt ? { opacity: 0.5 } : null,
                            ]}
                            onPress={() => handleVote(r.id, -1)}
                          >
                            <Text
                              style={[
                                styles.voteBtnText,
                                {
                                  color:
                                    stats.myVote === -1 ? colors.accentStrong : colors.textPrimary,
                                },
                              ]}
                            >
                              👎 Not Helpful
                            </Text>
                          </Pressable>
                        </View>
                      </View>
                    );
                  })
                )
              ) : null}

              {reportTargets.length > 0 ? (
                <View onLayout={(event) => reveal.layout("report-options", event)}>
                  <View style={[styles.groupedDivider, { backgroundColor: colors.border }]} />
                  <Pressable
                    disabled={Boolean(offlineSavedAt)}
                    accessibilityRole="button"
                    accessibilityState={reportTargets.length > 1 ? { expanded: choosingReport } : undefined}
                    onPress={() => {
                      if (reportTargets.length === 1) return openReport(reportTargets[0]);
                      reveal.toggle("report-options", choosingReport);
                      setChoosingReport(!choosingReport);
                    }}
                    style={({ pressed }) => [
                      styles.groupedDisclosureRow,
                      offlineSavedAt ? { opacity: 0.5 } : null,
                      pressed ? styles.disclosureRowPressed : null,
                    ]}
                  >
                    <Text style={[styles.disclosureLabel, { color: colors.accentStrong }]}>
                      Report an Issue
                    </Text>
                    <AppIcon
                      color={colors.accentStrong}
                      name="chevronRight"
                      style={choosingReport && reportTargets.length > 1 ? { transform: [{ rotate: "90deg" }] } : undefined}
                    />
                  </Pressable>
                  {choosingReport && reportTargets.length > 1 ? (
                    <>
                      <Text style={[Typography.body, { color: colors.textSecondary }]}>
                        What’s the issue with?
                      </Text>
                      {reportTargets.map((target) => (
                        <AppButton
                          key={target.subjectType + target.subjectId}
                          disabled={Boolean(offlineSavedAt)}
                          variant="tertiary"
                          size="compact"
                          onPress={() => openReport(target)}
                          style={styles.groupedDisclosureRow}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={[Typography.buttonLabel, { color: colors.textPrimary }]}>
                              {target.subjectType === "stop" ? "Stop details" : `Report by ${target.ownerName}`}
                            </Text>
                            <Text style={[Typography.supporting, { color: colors.textSecondary }]}>
                              {target.subjectType === "stop" ? displayStopName(title)
                                : `Updated ${formatWhen(target.updatedAt)} · Report or block driver`}
                            </Text>
                          </View>
                          <AppIcon name="chevronRight" color={colors.accentStrong} />
                        </AppButton>
                      ))}
                    </>
                  ) : null}
                </View>
              ) : null}

              {canDeleteStop ? (
                <>
                  <View style={[styles.groupedDivider, { backgroundColor: colors.border }]} />
                  <Pressable
                    disabled={Boolean(offlineSavedAt)}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      styles.groupedDisclosureRow,
                      offlineSavedAt ? { opacity: 0.5 } : null,
                      pressed ? styles.disclosureRowPressed : null,
                    ]}
                    onPress={() => {
                      setManageStopView("menu");
                      setShowManageStop(true);
                    }}
                  >
                    <Text
                      maxFontSizeMultiplier={
                        usesAccessibilityLayout ? STOP_DISCLOSURE_MAX_FONT_MULTIPLIER : undefined
                      }
                      style={[styles.disclosureLabel, { color: colors.textPrimary }]}
                    >
                      Manage Stop
                    </Text>
                    <AppIcon color={colors.textSecondary} name="chevronRight" />
                  </Pressable>
                </>
              ) : null}
            </AppCard>

            {myReportId ? (
              <AppButton
                disabled={deletingReport || Boolean(offlineSavedAt)}
                maxFontSizeMultiplier={
                  usesAccessibilityLayout ? STOP_DISCLOSURE_MAX_FONT_MULTIPLIER : undefined
                }
                onPress={deleteMyReport}
                size="compact"
                style={{
                  alignSelf: "center",
                  maxWidth: "100%",
                  borderColor: deletingReport || offlineSavedAt ? colors.border : colors.danger,
                }}
                textStyle={deletingReport || offlineSavedAt ? undefined : { color: colors.danger }}
                variant="secondary"
              >
                {deletingReport ? "Deleting..." : "Delete My Report"}
              </AppButton>
            ) : null}
          </ScrollView>
          </>}

          <Modal
            visible={additionalIntelOpen}
            onShow={revealChanges}
            animationType={reduceMotionEnabled ? "none" : "slide"}
            onRequestClose={() => setAdditionalIntelOpen(false)}
          >
            <ModalSafeAreaScreen style={intelStyles.additionalIntelScreen}>
              <KeyboardAvoidingView
                style={intelStyles.additionalIntelScreen}
                behavior={Platform.OS === "ios" ? "padding" : "height"}
              >
                <DestinationBackButton
                  label="Back to Intel"
                  style={{ marginHorizontal: Spacing.md }}
                  onPress={() => setAdditionalIntelOpen(false)}
                />
                <ScrollView
                  ref={additionalIntelScrollRef}
                  onLayout={({ nativeEvent: { layout } }) => {
                    // Android can reopen the keyboard without a new focus event.
                    if (layout.height < writing.current.viewport) writing.current.manual = false;
                    writing.current.viewport = layout.height;
                    setIntelViewport(layout.height);
                    revealWritingField();
                  }}
                  scrollEventThrottle={16}
                  onScroll={event => { writing.current.offset = event.nativeEvent.contentOffset.y; }}
                  onScrollBeginDrag={() => { writing.current.manual = true; }}
                  contentContainerStyle={styles.additionalIntelContainer}
                  keyboardShouldPersistTaps="handled"
                  keyboardDismissMode="on-drag"
                >
                  <View style={styles.additionalIntelHeader}>
                    <Text style={intelStyles.additionalIntelTitle}>Additional Driver Intel</Text>
                    <Text style={intelStyles.additionalIntelStopName}>{displayStopName(title)}</Text>
                    {currentStopAddress ? (
                      <Text style={intelStyles.additionalIntelAddress}>{displayAddress}</Text>
                    ) : null}
                  </View>

                  <View style={intelStyles.card} onLayout={e => { cardTop.current = e.nativeEvent.layout.y; scrollToChange(); }}>
                    <Text style={intelStyles.sectionLabel}>Deliver From</Text>
                    <Pressable
                      accessibilityRole="button"
                      onLayout={measureField("deliverFromType")}
                      accessibilityState={{ expanded: additionalIntelPicker === "deliverFrom" }}
                      accessibilityLabel={`Deliver From, ${deliverFromType || "not selected"}`}
                      accessibilityHint="Expands delivery location choices"
                      onPress={() => {
                        Keyboard.dismiss();
                        setAdditionalIntelPicker((current) =>
                          current === "deliverFrom" ? null : "deliverFrom",
                        );
                      }}
                      style={({ pressed }) => [
                        styles.intelSelectorRow,
                        { backgroundColor: colors.surface, borderColor: colors.border },
                        highlight("deliverFromType"),
                        pressed ? styles.disclosureRowPressed : null,
                      ]}
                    >
                      <Text style={[styles.intelSelectorValue, { color: colors.textPrimary }]}>
                        {deliverFromType || "Select delivery location"}
                      </Text>
                      <MaterialIcons
                        name={
                          additionalIntelPicker === "deliverFrom" ? "expand-less" : "expand-more"
                        }
                        size={28}
                        color={colors.textSecondary}
                      />
                    </Pressable>
                    {additionalIntelPicker === "deliverFrom" ? (
                      <View style={styles.intelPickerOptionList}>
                        {deliverFromChips.map(({ label, value }) => {
                          const selected = deliverFromType === value;
                          return (
                            <Pressable
                              accessibilityRole="radio"
                              accessibilityState={{ checked: selected }}
                              key={value}
                              onPress={() => {
                                setDeliverFromType(value);
                                setAdditionalIntelPicker(null);
                              }}
                              style={({ pressed }) => [
                                styles.intelPickerOption,
                                { borderColor: colors.border },
                                selected ? { backgroundColor: colors.accentMuted } : null,
                                pressed ? styles.disclosureRowPressed : null,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.intelPickerOptionText,
                                  { color: colors.textPrimary },
                                ]}
                              >
                                {label}
                              </Text>
                              {selected ? (
                                <AppIcon name="check" size={24} color={colors.accentStrong} />
                              ) : null}
                            </Pressable>
                          );
                        })}
                      </View>
                    ) : null}

                    <TextInput
                      placeholderTextColor={colors.textSecondary}
                      keyboardAppearance={colorScheme}
                      onLayout={measureField("deliverFromDetails")}
                      value={deliverFromDetails}
                      onChangeText={setDeliverFromDetails}
                      onFocus={(event) => keepAdditionalIntelInputVisible(event.nativeEvent.target)}
                      placeholder='Details (e.g. "alley behind building")'
                      style={[intelStyles.input, highlight("deliverFromDetails")]}
                      multiline
                    />

                    <Text style={intelStyles.sectionLabel}>Best Approach</Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ expanded: additionalIntelPicker === "approach" }}
                      accessibilityLabel={`Best Approach, ${approachSummary}`}
                      accessibilityHint="Expands approach choices"
                      onPress={() => {
                        Keyboard.dismiss();
                        setAdditionalIntelPicker((current) =>
                          current === "approach" ? null : "approach",
                        );
                      }}
                      style={({ pressed }) => [
                        styles.intelSelectorRow,
                        { backgroundColor: colors.surface, borderColor: colors.border },
                        pressed ? styles.disclosureRowPressed : null,
                      ]}
                    >
                      <Text
                        numberOfLines={2}
                        style={[styles.intelSelectorValue, { color: colors.textPrimary }]}
                      >
                        {approachSummary}
                      </Text>
                      <MaterialIcons
                        name={additionalIntelPicker === "approach" ? "expand-less" : "expand-more"}
                        size={28}
                        color={colors.textSecondary}
                      />
                    </Pressable>
                    {additionalIntelPicker === "approach" ? (
                      <View style={styles.intelPickerOptionList}>
                        <Text style={intelStyles.helperText}>Choose all that apply.</Text>
                        {approachChips.map((approach) => {
                          const selected = selectedApproachChips.some(
                            (value) => value.toLowerCase() === approach.toLowerCase(),
                          );
                          return (
                            <Pressable
                              accessibilityRole="checkbox"
                              accessibilityState={{ checked: selected }}
                              key={approach}
                              onPress={() => appendApproach(approach)}
                              style={({ pressed }) => [
                                styles.intelPickerOption,
                                { borderColor: colors.border },
                                selected ? { backgroundColor: colors.accentMuted } : null,
                                pressed ? styles.disclosureRowPressed : null,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.intelPickerOptionText,
                                  { color: colors.textPrimary },
                                ]}
                              >
                                {approach}
                              </Text>
                              {selected ? (
                                <AppIcon name="check" size={24} color={colors.accentStrong} />
                              ) : null}
                            </Pressable>
                          );
                        })}
                        <AppButton
                          fullWidth
                          onPress={() => setAdditionalIntelPicker(null)}
                          variant="secondary"
                        >
                          Done
                        </AppButton>
                      </View>
                    ) : null}

                    <TextInput
                      placeholderTextColor={colors.textSecondary}
                      keyboardAppearance={colorScheme}
                      {...writingEvents("approachHint", setApproachHint)}
                      value={approachHint}
                      scrollEnabled
                      placeholder='Approach details (e.g. "come from south")'
                      style={[intelStyles.input, intelInputBounds(intelViewport, 48), highlight("approachHint")]}
                      multiline
                    />

                    {(__DEV__ || process.env.EXPO_PUBLIC_FREIGHTIQ_STOP_RESTRICTION_TEST === "1") && sessionUserId && stopId && Number.isFinite(lat) && Number.isFinite(lng) ? (
                      <StopRoadRestrictionEditor key={`${sessionUserId}:${stopId}`} userId={sessionUserId}
                        stopId={stopId} destination={{ latitude: lat, longitude: lng }} />
                    ) : null}

                    <Text style={intelStyles.sectionLabel}>Driver Notes</Text>
                    <Text style={intelStyles.helperText}>
                      💡 Driver Tip: Share delivery guidance, not gate codes or security
                      credentials.
                    </Text>
                    <TextInput
                      placeholderTextColor={colors.textSecondary}
                      keyboardAppearance={colorScheme}
                      {...writingEvents("notes", setNotes)}
                      value={notes}
                      scrollEnabled
                      placeholder="Construction, weather or temporary issues"
                      style={[intelStyles.input, intelInputBounds(intelViewport, 120), highlight("notes")]}
                      multiline
                    />

                    {reportIsSaved ? (
                      <View
                        accessible
                        accessibilityLabel="Report saved"
                        style={styles.reportSavedStatus}
                      >
                        <MaterialIcons name="check" size={20} color={colors.textSecondary} />
                        <Text style={intelStyles.reportSavedStatusText}>Report saved</Text>
                      </View>
                    ) : (
                      <AppButton
                        size="compact"
                        style={styles.reportSaveAction}
                        onPress={() => void saveMyReport()}
                        loading={loading}
                      >
                        {reportSaveLabel}
                      </AppButton>
                    )}
                  </View>
                </ScrollView>
              </KeyboardAvoidingView>
            </ModalSafeAreaScreen>
          </Modal>

          <Modal
            visible={showManageStop}
            animationType={reduceMotionEnabled ? "none" : "slide"}
            onRequestClose={() => {
              if (!moveBusy) closeManageStop();
            }}
          >
            <ModalSafeAreaScreen style={intelStyles.additionalIntelScreen}>
              <StatusBar style={colorScheme === "dark" ? "light" : "dark"} />
              {manageStopView === "move" ? (
                <MoveStopEditor
                  key={stopId}
                  stopId={stopId}
                  name={currentStopName}
                  onBusyChange={setMoveBusy}
                  onCancel={() => setManageStopView("menu")}
                  onSaved={finishStopMove}
                />
              ) : (
                <KeyboardAvoidingView
                  style={intelStyles.additionalIntelScreen}
                  behavior={Platform.OS === "ios" ? "padding" : "height"}
                >
                  <ScrollView
                    contentContainerStyle={styles.additionalIntelContainer}
                    keyboardShouldPersistTaps="handled"
                    keyboardDismissMode="on-drag"
                  >
                    {manageStopView === "menu" ? (
                      <>
                        <View style={styles.additionalIntelHeader}>
                          <Text style={intelStyles.additionalIntelTitle}>Manage Stop</Text>
                          <Text style={intelStyles.additionalIntelStopName}>{displayStopName(title)}</Text>
                          {currentStopAddress ? (
                            <Text style={intelStyles.additionalIntelAddress}>{displayAddress}</Text>
                          ) : null}
                        </View>

                        <DestinationBackButton label="Back to Intel" onPress={closeManageStop} />

                        <View style={intelStyles.card}>
                          <Pressable
                            style={intelStyles.secondaryBtn}
                            onPress={async () => {
                              if (!(await requireSignedIn())) return;
                              setEditedStopName(currentStopName);
                              setManageStopView("edit-name");
                            }}
                          >
                            <Text style={intelStyles.secondaryBtnText}>Edit Business Name</Text>
                          </Pressable>

                          <Pressable
                            style={intelStyles.secondaryBtn}
                            onPress={async () => {
                              if (!(await requireSignedIn())) return;
                              setEditedStopAddress(currentStopAddress);
                              setManageStopView("edit-address");
                            }}
                          >
                            <Text style={intelStyles.secondaryBtnText}>Correct Address Text</Text>
                          </Pressable>

                          <Pressable
                            style={intelStyles.secondaryBtn}
                            onPress={() => setManageStopView("move")}
                          >
                            <Text style={intelStyles.secondaryBtnText}>Move Stop to New Location</Text>
                          </Pressable>

                          <Pressable
                            style={intelStyles.secondaryBtn}
                            onPress={async () => {
                              if (!(await requireSignedIn())) return;

                              if (!canDeleteStop) {
                                Alert.alert(
                                  "Merge blocked",
                                  "Only the driver who created this stop can merge it.",
                                );
                                return;
                              }

                              Alert.alert(
                                "Start merge?",
                                "You are starting from the stop you want to get rid of. Next you will choose the stop you want to keep.",
                                [
                                  { text: "Cancel", style: "cancel" },
                                  {
                                    text: "Continue",
                                    onPress: () => {
                                      setMergeSourceStopId(stopId);
                                      setMergeMode(true);
                                      setShowManageStop(false);
                                      setManageStopView("menu");

                                      router.push({
                                        pathname: "/(tabs)/(map)",
                                        params: {
                                          mergeMode: "1",
                                          mergeSourceStopId: stopId,
                                          hidePreview: "1",
                                        },
                                      });
                                    },
                                  },
                                ],
                              );
                            }}
                          >
                            <Text style={intelStyles.secondaryBtnText}>Merge Duplicate Stop</Text>
                          </Pressable>

                          <AppButton
                            disabled={deletingStop}
                            fullWidth
                            onPress={confirmDeleteStop}
                            style={deletingStop ? undefined : { borderColor: destructiveTextColor }}
                            textStyle={deletingStop ? undefined : { color: destructiveTextColor }}
                            variant="secondary"
                          >
                            {deletingStop ? "Deleting..." : "Delete This Stop"}
                          </AppButton>
                        </View>
                      </>
                    ) : manageStopView === "edit-name" ? (
                      <>
                        <View style={styles.additionalIntelHeader}>
                          <Text style={intelStyles.additionalIntelTitle}>Edit Business Name</Text>
                          <Text style={intelStyles.additionalIntelStopName}>{displayStopName(title)}</Text>
                          {currentStopAddress ? (
                            <Text style={intelStyles.additionalIntelAddress}>{displayAddress}</Text>
                          ) : null}
                        </View>

                        <DestinationBackButton label="Back to Manage Stop" onPress={returnToManageStopMenu} />

                        <View style={intelStyles.card}>
                          <Text style={intelStyles.sectionLabel}>Business Name</Text>
                          <TextInput
                            ref={editNameInputRef}
                            value={editedStopName}
                            onChangeText={setEditedStopName}
                            placeholder="Enter business name"
                            placeholderTextColor={colors.textSecondary}
                            keyboardAppearance={colorScheme}
                            style={intelStyles.input}
                            autoCapitalize="words"
                            returnKeyType="done"
                          />

                          <Pressable
                            style={intelStyles.saveBtn}
                            onPress={saveStopName}
                            disabled={savingName}
                          >
                            <Text style={intelStyles.saveBtnText}>
                              {savingName ? "Saving..." : "Save Name"}
                            </Text>
                          </Pressable>

                          <Pressable style={intelStyles.secondaryBtn} onPress={returnToManageStopMenu}>
                            <Text style={intelStyles.secondaryBtnText}>Cancel</Text>
                          </Pressable>
                        </View>
                      </>
                    ) : (
                      <>
                        <View style={styles.additionalIntelHeader}>
                          <Text style={intelStyles.additionalIntelTitle}>Edit Address</Text>
                          <Text style={intelStyles.additionalIntelStopName}>{displayStopName(title)}</Text>
                          {currentStopAddress ? (
                            <Text style={intelStyles.additionalIntelAddress}>{displayAddress}</Text>
                          ) : null}
                        </View>

                        <DestinationBackButton label="Back to Manage Stop" onPress={returnToManageStopMenu} />

                        <View style={intelStyles.card}>
                          <Text style={intelStyles.sectionLabel}>Address</Text>
                          <TextInput
                            ref={editAddressInputRef}
                            value={editedStopAddress}
                            onChangeText={setEditedStopAddress}
                            placeholder="Enter stop address"
                            placeholderTextColor={colors.textSecondary}
                            keyboardAppearance={colorScheme}
                            style={intelStyles.input}
                            autoCapitalize="words"
                            returnKeyType="done"
                          />
                          <Text style={intelStyles.cardHelp}>
                            This corrects the displayed address only. It does not move the stop or
                            its Delivery Zone.
                          </Text>

                          <Pressable
                            style={intelStyles.saveBtn}
                            onPress={saveStopAddress}
                            disabled={savingAddress}
                          >
                            <Text style={intelStyles.saveBtnText}>
                              {savingAddress ? "Saving..." : "Save Address"}
                            </Text>
                          </Pressable>

                          <Pressable style={intelStyles.secondaryBtn} onPress={returnToManageStopMenu}>
                            <Text style={intelStyles.secondaryBtnText}>Cancel</Text>
                          </Pressable>
                        </View>
                      </>
                    )}
                  </ScrollView>
                </KeyboardAvoidingView>
              )}
            </ModalSafeAreaScreen>
          </Modal>

          <Modal
            animationType={reduceMotionEnabled ? "none" : "slide"}
            onRequestClose={closePrivateNote}
            visible={privateNoteOpen}
          >
            <ModalSafeAreaScreen style={intelStyles.additionalIntelScreen}>
              <KeyboardAvoidingView
                behavior={Platform.OS === "ios" ? "padding" : "height"}
                style={intelStyles.additionalIntelScreen}
              >
                <View style={styles.privateIntelEditorHeader}>
                  <View style={[styles.additionalIntelHeader, { flex: 1 }]}>
                    <Text style={intelStyles.additionalIntelTitle}>Locked Personal Intel</Text>
                    <Text style={intelStyles.additionalIntelStopName}>{displayStopName(title)}</Text>
                    <Text style={intelStyles.additionalIntelAddress}>
                      Private from other FreightIQ drivers
                    </Text>
                  </View>
                  <AppButton
                    accessibilityLabel="Close locked note"
                    onPress={closePrivateNote}
                    size="icon"
                    style={{ borderRadius: 24 }}
                    variant="secondary"
                  >
                    <AppIcon color={colors.textPrimary} name="close" size={22} />
                  </AppButton>
                </View>
                <ScrollView
                  contentContainerStyle={styles.privateIntelEditorContent}
                  keyboardShouldPersistTaps="handled"
                >
                  <View style={intelStyles.card}>
                    <Text style={intelStyles.sectionLabel}>Personal note</Text>
                    {privateNoteReadOnly ? (
                      <>
                        <Text style={intelStyles.cardHelp}>{privateNoteDraft}</Text>
                        <Text style={intelStyles.cardHelp}>Offline copy. Connect to edit this note.</Text>
                      </>
                    ) : (
                      <>
                        <TextInput
                          autoCapitalize="sentences"
                          autoCorrect
                          maxLength={2000}
                          multiline
                          keyboardAppearance={colorScheme === "dark" ? "dark" : "light"}
                          placeholderTextColor={colors.textSecondary}
                          selectionColor={colors.accent}
                          onChangeText={setPrivateNoteDraft}
                          placeholder="Gate code, where to check in, or another detail just for you"
                          style={[intelStyles.input, styles.privateIntelInput]}
                          textAlignVertical="top"
                          value={privateNoteDraft}
                        />
                        <Text style={intelStyles.cardHelp}>{privateNoteDraft.length}/2000</Text>
                        <Text style={intelStyles.cardHelp}>
                          This note is stored privately for your account. It is not end-to-end encrypted
                          and is never added to shared Driver Intel.
                        </Text>
                        <AppButton
                          disabled={!privateNoteDraft.trim() || privateNoteBusy}
                          loading={privateNoteBusy}
                          onPress={() => void savePrivateNote()}
                          size="compact"
                          style={styles.privateIntelAction}
                        >
                          Save Locked Note
                        </AppButton>
                      </>
                    )}
                  </View>
                  {privateNoteExists && !privateNoteReadOnly ? (
                    <AppButton
                      disabled={privateNoteBusy}
                      onPress={confirmDeletePrivateNote}
                      size="compact"
                      style={[styles.privateIntelAction, { borderColor: colors.danger }]}
                      textStyle={{ color: colors.danger }}
                      variant="secondary"
                    >
                      Delete Locked Note
                    </AppButton>
                  ) : null}
                </ScrollView>
              </KeyboardAvoidingView>
            </ModalSafeAreaScreen>
          </Modal>

          <QuickIntelSheet
            address={displayAddress}
            backInRequired={backInRequired}
            deliveryType={deliveryType}
            deliveryZoneSet={typeof entranceLat === "number" && typeof entranceLng === "number"}
            initialOrder={quickIntelOrder}
            inline={quickIntelRequested}
            fromPreview={quickIntelFromPreview}
            onBackInChange={setBackInRequired}
            onCancel={() => void cancelQuickIntel()}
            onDeliveryTypeChange={setDeliveryType}
            deliveryZoneCard={quickIntelOpen && !coreZoneOpen ? renderDeliveryZoneCard() : null}
            onCloseDeliveryZone={closeCoreZone}
            onDismiss={openStandaloneCoreZone}
            deliveryZoneView={coreZoneOpen && typeof entranceLat === "number" && typeof entranceLng === "number" ? (
              <NavigationDeliveryZone
                stop={{ latitude: previewStopLat, longitude: previewStopLng }}
                zone={{ latitude: entranceLat, longitude: entranceLng }}
                offline={useOfflineZoneMap}
                show3D={coreZone3D}
                onClose={closeCoreZone}
                onChange3D={(show) => {
                  if (show && standaloneZone3D) {
                    coreZoneRoute.current = "dismissing";
                    closeCoreZone();
                    setQuickIntelOpen(false);
                  } else {
                    setCoreZone3D(show);
                  }
                }}
                backLabel="Back to Core Intel"
              />
            ) : null}
            deliveryZone3D={coreZone3D}
            onSave={() => void saveQuickIntel()}
            onTruckFitChange={setTruckFit}
            saving={loading}
            readOnly={Boolean(offlineSavedAt)}
            stopName={title}
            truckFit={truckFit}
            visible={quickIntelOpen}
          />

          <Modal
            visible={entrancePickerOpen}
            animationType={reduceMotionEnabled ? "none" : "slide"}
            onRequestClose={closeEntrancePicker}
          >
            <ModalSafeAreaScreen style={{ backgroundColor: colors.background }}>
              <StatusBar style={colorScheme === "dark" ? "light" : "dark"} />
              <View style={styles.pickerHeader}>
                <Text style={[styles.pickerTitle, { color: colors.textPrimary }]}>
                  {typeof entranceLat === "number" && typeof entranceLng === "number"
                    ? "Update Delivery Zone"
                    : "Set Delivery Zone"}
                </Text>
                <Text style={{ color: colors.textSecondary }}>
                  Move the map so the delivery zone sits under the crosshair, then save.
                </Text>
              </View>

              <View style={styles.pickerMapWrap}>
                <MapView
                  style={styles.pickerMap}
                  // The native map wrapper resets its props when recycled but can retain
                  // disabled UIKit hit testing from a prior read-only preview. A non-default
                  // pointer mode forces re-enabling it while passing touches to MapKit.
                  pointerEvents="box-none"
                  mapType={pickerMapType}
                  userInterfaceStyle={colorScheme}
                  region={entranceRegion}
                  onRegionChangeComplete={setEntranceRegion}
                >
                  <Marker
                          anchor={STOP_MARKER_ANCHOR}
                    coordinate={{ latitude: lat, longitude: lng }}
                    title={title}
                    description="Stop location"
                  >
                    <StopMapMarker />
                  </Marker>
                  {typeof entranceLat === "number" && typeof entranceLng === "number" ? (
                    <Marker
                          anchor={STOP_MARKER_ANCHOR}
                      coordinate={{ latitude: entranceLat, longitude: entranceLng }}
                      title="Current delivery zone"
                      description="Saved delivery zone"
                    >
                      <DeliveryZoneMapMarker />
                    </Marker>
                  ) : null}
                </MapView>

                <View pointerEvents="none" style={styles.crosshairWrap}>
                  <View style={styles.crosshairOuter} />
                  <View style={styles.crosshairDot} />
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={pickerMapType === "standard" ? "Switch to satellite map" : "Switch to street map"}
                  style={[styles.pickerMapToggle, { backgroundColor: colors.surfaceElevated }]}
                  onPress={() =>
                    setPickerMapType((prev) => (prev === "standard" ? "satellite" : "standard"))
                  }
                >
                  <MapIcon>{pickerMapType === "standard" ? "🛰" : "🗺"}</MapIcon>
                </Pressable>
              </View>

              <View style={[styles.pickerFooter, { backgroundColor: colors.surface, borderTopColor: colors.border }]}>
                <View style={styles.pickerRow}>
                  <Pressable
                    accessibilityRole="button"
                    style={[styles.pickerBtn, styles.pickerBtnGhost, pickerSecondaryColors]}
                    onPress={closeEntrancePicker}
                  >
                    <Text style={[styles.pickerBtnText, { color: colors.textPrimary }]}>Cancel</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    style={[styles.pickerBtn, { backgroundColor: colors.accent }]}
                    onPress={saveEntranceAtCurrentCenter}
                    disabled={savingEntrance}
                  >
                    <Text style={[styles.pickerBtnText, { color: colors.textOnAccent }]}>
                      {savingEntrance ? "Saving..." : "Save Delivery Zone"}
                    </Text>
                  </Pressable>
                </View>

                <View style={styles.pickerRow}>
                  <Pressable
                    accessibilityRole="button"
                    style={[styles.pickerBtn, styles.pickerBtnGhost, pickerSecondaryColors]}
                    onPress={useStopLocationAsEntrance}
                    disabled={savingEntrance}
                  >
                    <Text style={[styles.pickerBtnText, { color: colors.textPrimary }]}>Use Stop Location</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    style={[
                      styles.pickerBtn,
                      styles.pickerBtnGhost,
                      pickerSecondaryColors,
                      { borderColor: savingEntrance ? colors.border : colors.danger },
                    ]}
                    onPress={clearEntrance}
                    disabled={savingEntrance}
                  >
                    <Text style={[styles.pickerBtnText, { color: savingEntrance ? colors.disabled : destructiveTextColor }]}>
                      Clear Delivery Zone
                    </Text>
                  </Pressable>
                </View>
              </View>
            </ModalSafeAreaScreen>
          </Modal>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.xl,
    gap: Spacing.sm,
  },
  header: { gap: 4, paddingBottom: Spacing.xs },
  title: { ...Typography.screenTitle },
  coords: { color: "#666" },

  v2SectionCard: {
    padding: Spacing.md,
    gap: Spacing.md,
  },
  v2SectionHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  v2SectionIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  v2SectionHeadingCopy: {
    flex: 1,
    gap: 2,
  },
  v2SectionTitle: {
    ...Typography.sectionTitle,
  },
  v2SectionSubtitle: {
    ...Typography.supporting,
  },
  v2Eyebrow: {
    ...Typography.operationalLabel,
    letterSpacing: 0.8,
  },
  v2ActionRow: {
    flexDirection: "row",
    gap: Spacing.xs,
  },
  deliveryZoneActions: {
    gap: Spacing.xs,
  },
  v2ActionButton: {
    flex: 1,
    minWidth: 0,
  },
  v2DisclosureCopy: {
    flex: 1,
    gap: 2,
  },
  v2SavedStatus: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
  },
  v2SavedStatusText: {
    ...Typography.supporting,
    fontWeight: "700",
  },
  accessibilityStack: {
    alignItems: "stretch",
    flexDirection: "column",
  },
  accessibilityActionButton: {
    flex: 0,
    width: "100%",
  },
  accessibilityDisclosureHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: Spacing.xs,
  },
  groupedDivider: {
    height: StyleSheet.hairlineWidth,
  },
  groupedDisclosureRow: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.sm,
  },

  card: {
    borderWidth: 1,
    borderColor: "#e6e6e6",
    borderRadius: 16,
    padding: 12,
    backgroundColor: "white",
    gap: 10,
  },
  cardTitle: { fontSize: 18, fontWeight: "800" },
  cardHelp: { color: "#666" },

  additionalIntelScreen: {
    flex: 1,
    backgroundColor: "white",
  },
  additionalIntelContainer: {
    padding: 14,
    gap: 12,
  },
  additionalIntelHeader: {
    gap: 4,
  },
  additionalIntelTitle: {
    fontSize: 24,
    lineHeight: 29,
    fontWeight: "800",
  },
  additionalIntelStopName: {
    fontSize: 18,
    fontWeight: "700",
  },
  additionalIntelAddress: {
    color: "#666",
  },
  intelPickerOptionList: {
    gap: 8,
    paddingVertical: 16,
  },
  intelPickerOption: {
    alignItems: "center",
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: 52,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  intelPickerOptionText: {
    flex: 1,
    fontSize: 16,
    fontWeight: "700",
  },
  intelSelectorRow: {
    alignItems: "center",
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: 52,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  intelSelectorValue: {
    flex: 1,
    fontSize: 16,
    fontWeight: "700",
    marginRight: 8,
  },

  operationalZoneSummary: {
    borderTopWidth: 1,
    borderTopColor: "#e6e6e6",
    paddingTop: 10,
    gap: 10,
  },
  operationalZoneHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  operationalZoneStatus: {
    color: "#222",
    fontWeight: "800",
  },
  deliveryZonePreviewWrap: {
    height: 150,
    borderRadius: 14,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#ddd",
    backgroundColor: "#e5e7eb",
  },
  deliveryZonePreviewMap: {
    flex: 1,
  },
  deliveryZonePreviewStopMarker: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  deliveryZonePreviewStopDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: "white",
    backgroundColor: "green",
  },
  deliveryZonePreviewBullseyeOuter: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#2563eb",
    alignItems: "center",
    justifyContent: "center",
  },
  deliveryZonePreviewBullseyeMiddle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "white",
    alignItems: "center",
    justifyContent: "center",
  },
  deliveryZonePreviewBullseyeInner: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#2563eb",
  },

  primaryWideBtn: {
    backgroundColor: "black",
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: "center",
  },
  primaryWideBtnText: {
    color: "white",
    fontWeight: "800",
    fontSize: 16,
  },
  secondaryBtn: {
    minHeight: 44,
    backgroundColor: "white",
    borderWidth: 1,
    borderColor: "#ddd",
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
  },
  secondaryBtnText: {
    color: "black",
    fontWeight: "700",
  },
  mainIntelSecondaryBtn: {
    paddingVertical: 13,
  },
  deliveryZoneActionRow: {
    flexDirection: "row",
    gap: 10,
  },
  deliveryZoneActionBtn: {
    flex: 1,
    minWidth: 0,
  },
  reportDeleteAction: {
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
  },
  reportDeleteActionPressed: {
    opacity: 0.55,
  },
  reportDeleteActionText: {
    color: "#b91c1c",
    fontSize: 14,
    fontWeight: "600",
  },
  disclosureRow: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "white",
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  disclosureHeader: {
    minHeight: 32,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 10,
    paddingHorizontal: 2,
    paddingVertical: 2,
  },
  disclosureRowPressed: {
    opacity: 0.72,
  },
  disclosureLabel: {
    color: "black",
    fontSize: 16,
    fontWeight: "700",
    flexShrink: 1,
  },
  disclosureTrailing: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  disclosureValue: {
    color: "#8e8e93",
    fontWeight: "600",
  },

  sectionLabel: { fontWeight: "700", marginTop: 4 },

  contactEditorCard: {
    gap: 10,
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 14,
    padding: 12,
    backgroundColor: "#fafafa",
  },
  contactFieldLabel: {
    color: "#4b5563",
    fontSize: 14,
    fontWeight: "700",
  },
  contactPhoneCard: {
    gap: 8,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 12,
    padding: 10,
    backgroundColor: "white",
  },
  contactPersonCard: {
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 12,
    padding: 10,
    backgroundColor: "white",
  },
  contactPersonCardExpanded: {
    gap: 10,
  },
  contactSummaryHeader: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  contactSummaryCopy: {
    flex: 1,
    minWidth: 0,
  },
  contactSummaryName: {
    color: "#111827",
    fontSize: 16,
    fontWeight: "800",
  },
  contactSummaryDetail: {
    color: "#6b7280",
    fontSize: 13,
    marginTop: 2,
  },
  collapsedContactPhones: {
    gap: 4,
  },
  collapsedContactPhoneRow: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  collapsedContactPhoneCall: {
    minHeight: 44,
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  collapsedContactMessageButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  collapsedContactActionPressed: {
    opacity: 0.6,
  },
  removeContactButton: {
    alignSelf: "flex-end",
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    minHeight: 44,
  },
  removeContactText: {
    color: "#b91c1c",
    fontSize: 13,
    fontWeight: "700",
  },
  contactPhoneHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  contactPhoneRowTitle: {
    color: "#374151",
    fontWeight: "700",
  },
  contactTypeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
  },
  contactTypeChip: {
    paddingHorizontal: 9,
  },
  contactPhoneInputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  contactPhoneInput: {
    flex: 1,
    minWidth: 0,
  },
  contactActionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  contactActionButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 10,
    backgroundColor: "white",
  },
  contactActionButtonDisabled: {
    opacity: 0.35,
  },
  contactValidationText: {
    color: "#b91c1c",
    fontSize: 13,
    fontWeight: "600",
  },
  addContactPhoneButton: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 10,
    backgroundColor: "white",
  },
  addContactPhoneText: {
    color: "#d45b18",
    fontWeight: "700",
  },
  contactLimitText: {
    color: "#6b7280",
    fontSize: 13,
    textAlign: "center",
  },

  input: {
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 12,
    padding: 12,
    fontSize: 16,
    backgroundColor: "white",
    ...(Platform.OS === "android" ? { textAlignVertical: "top" } : {}),
  },

  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 4 },
  deliveryTypeChipRow: { flexDirection: "row", flexWrap: "nowrap", gap: 4 },
  deliveryTypeChip: { paddingLeft: 2, paddingRight: 6 },
  chip: {
    minHeight: 44,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: "center",
  },
  chipInactive: { borderColor: "#ddd", backgroundColor: "white" },
  chipActive: { borderColor: "black", backgroundColor: "black" },
  chipText: { fontWeight: "700" },
  chipTextInactive: { color: "black" },
  chipTextActive: { color: "white" },

  saveBtn: {
    backgroundColor: "black",
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: "center",
    marginTop: 6,
  },
  saveBtnText: { color: "white", fontWeight: "800", fontSize: 16 },
  reportSavedStatus: {
    minHeight: 36,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 6,
  },
  reportSavedStatusText: {
    color: "#6b7280",
    fontSize: 14,
    fontWeight: "600",
  },

  reportCard: {
    borderTopWidth: 1,
    borderTopColor: "#f0f0f0",
    paddingTop: 10,
    gap: 4,
  },
  reportHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 10,
    alignItems: "center",
  },
  reportUser: { fontWeight: "900", fontSize: 16 },
  reportMeta: { color: "#666", fontSize: 12 },
  reportLine: { color: "#222" },
  fieldUpdatedAt: { fontSize: 12, marginTop: 2 },
  reportContactBlock: {
    gap: 8,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: "#e5e7eb",
    paddingVertical: 10,
  },
  reportContactPerson: {
    gap: 6,
  },
  reportContactHeading: {
    fontWeight: "800",
  },
  reportContactPhoneRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  reportContactPhoneCopy: {
    flex: 1,
    minWidth: 0,
  },
  reportPhoneType: {
    fontSize: 13,
    fontWeight: "700",
  },
  reportPhoneNumber: {
    fontWeight: "700",
  },
  bold: { fontWeight: "800" },
  reportVotes: { color: "#666", marginTop: 4, fontWeight: "700" },
  helperText: {
    color: "#666",
    fontSize: 13,
    marginTop: 4,
    marginBottom: 8,
  },
  emptyText: { color: "#666" },
  reportsLoadingState: {
    alignItems: "center",
    flexDirection: "row",
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
  },
  privateIntelPrivacyCopy: {
    ...Typography.supporting,
    textAlign: "center",
  },
  privateIntelEditorHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.lg,
  },
  reportSaveAction: { alignSelf: "center", borderRadius: 24, maxWidth: "100%" },
  privateIntelAction: {
    alignSelf: "center",
    borderRadius: 24,
    paddingHorizontal: Spacing.lg,
  },
  privateIntelEditorContent: {
    gap: Spacing.md,
    padding: Spacing.lg,
  },
  privateIntelInput: {
    minHeight: 180,
    paddingTop: Spacing.md,
  },

  voteRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 6,
  },
  voteBtn: {
    flex: 1,
    minHeight: 44,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
  },
  voteBtnGhost: {
    backgroundColor: "white",
    borderColor: "#ddd",
  },
  voteBtnActive: {
    backgroundColor: "black",
    borderColor: "black",
  },
  voteBtnText: {
    fontWeight: "900",
  },
  voteBtnTextGhost: {
    color: "black",
  },
  voteBtnTextActive: {
    color: "white",
  },

  topBadge: {
    backgroundColor: "black",
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 999,
  },
  topBadgeText: {
    color: "white",
    fontWeight: "900",
    fontSize: 12,
  },

  btn: {
    flex: 1,
    backgroundColor: "black",
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
  },
  btnGhost: { backgroundColor: "white", borderWidth: 1, borderColor: "#ddd" },
  btnText: { color: "white", fontWeight: "900", fontSize: 16 },
  btnTextGhost: { color: "black" },

  pickerHeader: {
    paddingTop: Spacing.sm,
    paddingHorizontal: 16,
    paddingBottom: 12,
    gap: 4,
  },
  pickerTitle: {
    fontSize: 22,
    fontWeight: "900",
  },
  pickerMapWrap: {
    flex: 1,
    position: "relative",
  },
  pickerMapToggle: {
    position: "absolute",
    right: 12,
    bottom: 12,
    width: 64,
    height: 64,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 4,
  },
  pickerMap: {
    flex: 1,
  },
  crosshairWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  crosshairOuter: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 3,
    borderColor: "#10b981",
  },
  crosshairDot: {
    position: "absolute",
    width: 10,
    height: 10,
    borderRadius: 999,
    backgroundColor: "#10b981",
  },
  pickerFooter: {
    padding: 16,
    gap: 10,
    borderTopWidth: 1,
  },
  pickerRow: {
    flexDirection: "row",
    gap: 10,
  },
  pickerBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: "center",
  },
  pickerBtnGhost: {
    borderWidth: 1,
  },
  pickerBtnText: {
    fontWeight: "900",
  },
  fabIcon: {
    fontSize: 30,
  },
});
