import { localStopRead } from "./stop-sync-local";
import type { Region } from "react-native-maps";

import { supabase } from "@/utils/supabase";
import { executeGuardedRead, type FreightIqReadOperation } from "./freightiq-read-protocol";
import { getStopLocationEpoch } from "./stop-relocation";

export async function readGuardedFreightIq<T = Record<string, unknown>[]>(
  operation: FreightIqReadOperation,
  args: Record<string, unknown>,
  signal?: AbortSignal,
) {
  const epoch = getStopLocationEpoch();
  const result = await executeGuardedRead<T>(supabase, operation, args, signal);
  if (epoch !== getStopLocationEpoch()) throw new Error("Stop locations changed. Please refresh.");
  return result;
}

const MAX_ROUTE_STOPS = 50;
const MAX_STATS_STOPS = 50;

export type FreightIqOwnedStopEditor = Pick<
  FreightIqStopReadRow,
  "id" | "name" | "address" | "lat" | "lng" | "entrance_lat" | "entrance_lng"
>;

type StopReadOptions = { requireLive?: boolean; signal?: AbortSignal };

export async function readOwnedFreightIqStopEditor(stopId: string, options?: StopReadOptions) {
  return localStopRead("editor", stopId, async () => {
    const epoch = getStopLocationEpoch();
    const query = supabase.rpc("get_owned_freightiq_stop_editor_v1", {
      p_stop_id: stopId,
    });
    const { data, error } = await (options?.signal ? query.abortSignal(options.signal) : query);
  if (error) throw error;
  if (epoch !== getStopLocationEpoch()) throw new Error("Stop locations changed. Please refresh.");
  if (data === null) return null;
  if (
    !data ||
    typeof data !== "object" ||
    data.id !== stopId ||
    typeof data.name !== "string" ||
    typeof data.lat !== "number" ||
    typeof data.lng !== "number" ||
    !Number.isFinite(data.lat) ||
    !Number.isFinite(data.lng)
  ) {
    throw new Error("Could not confirm your stop's editing details.");
  }
  return data as FreightIqOwnedStopEditor;
  }, options);
}

export type FreightIqStopReadRow = {
  id: string;
  name: string;
  address: string | null;
  lat: number;
  lng: number;
  deliver_from_type?: string | null;
  deliver_from_details?: string | null;
  approach_hint?: string | null;
  back_in_required?: boolean | null;
  truck_fit?: string | null;
  contact?: string | null;
  notes?: string | null;
  entrance_lat?: number | null;
  entrance_lng?: number | null;
  entrance_photo_url?: string | null;
  entrance_photo_path?: string | null;
  user_id?: string | null;
  moderation_status?: string | null;
  city?: string | null;
  state_code?: string | null;
  country_code?: string | null;
};

export type FreightIqReportReadRow = {
  id: string;
  stop_id: string;
  user_id: string;
  deliver_from_type: string | null;
  deliver_from_details: string | null;
  approach_hint: string | null;
  back_in_required: boolean | null;
  truck_fit: string | null;
  contact: string | null;
  notes: string | null;
  votes_up: number;
  votes_down: number;
  created_at: string;
  updated_at: string;
  tractor_type: string | null;
  delivery_type: string | null;
  contact_name: string | null;
  contact_phones: unknown;
  check_in_notes: string | null;
  contact_people: unknown[] | null;
  deliver_from_details_updated_at?: string | null;
  approach_hint_updated_at?: string | null;
  check_in_notes_updated_at?: string | null;
  notes_updated_at?: string | null;
  moderation_status: string;
  username: string | null;
  profile_tractor_type: string | null;
  vote_up_count: number;
  vote_down_count: number;
  caller_vote: number;
};

export type FreightIqStopStatsRow = {
  stop_id: string;
  report_count: number;
  latest_username: string | null;
  delivery_type: string | null;
  truck_fit: string | null;
  back_in_required: boolean | null;
  vote_up_count: number;
  vote_down_count: number;
};

export type FreightIqOfflineSnapshotRow = {
  id: string;
  stop: FreightIqStopReadRow;
  reports: FreightIqReportReadRow[];
};

export type FreightIqOwnedReport = Pick<
  FreightIqReportReadRow,
  | "id"
  | "stop_id"
  | "user_id"
  | "deliver_from_type"
  | "deliver_from_details"
  | "approach_hint"
  | "back_in_required"
  | "truck_fit"
  | "contact"
  | "notes"
  | "delivery_type"
  | "contact_name"
  | "contact_phones"
  | "check_in_notes"
  | "contact_people"
  | "deliver_from_details_updated_at"
  | "approach_hint_updated_at"
  | "check_in_notes_updated_at"
  | "notes_updated_at"
>;

// This endpoint can return only the signed-in driver's own contribution. Never
// substitute the shared reports list on failure: missing data is not "no report".
export async function readOwnedFreightIqReport(stopId: string, options?: StopReadOptions) {
  return localStopRead("report", stopId, async () => {
    const query = supabase.rpc("get_owned_freightiq_report_v1", {
      p_stop_id: stopId,
    });
    const { data, error } = await (options?.signal ? query.abortSignal(options.signal) : query);
  if (error) throw error;
  if (data === null) return null;
  if (!data || typeof data !== "object" || typeof data.id !== "string" || data.stop_id !== stopId) {
    throw new Error("Could not confirm your existing report.");
  }
  return data as FreightIqOwnedReport;
  }, options);
}

function chunk<T>(values: T[], size: number) {
  const chunks: T[][] = [];
  for (let index = 0; index < values.length; index += size) {
    chunks.push(values.slice(index, index + size));
  }
  return chunks;
}

export function regionBounds(region: Region) {
  const halfLatitudeDelta = Math.max(region.latitudeDelta, 0.0001) / 2;
  const halfLongitudeDelta = Math.max(region.longitudeDelta, 0.0001) / 2;

  return {
    south: Math.max(-90, region.latitude - halfLatitudeDelta),
    west: Math.max(-180, region.longitude - halfLongitudeDelta),
    north: Math.min(90, region.latitude + halfLatitudeDelta),
    east: Math.min(180, region.longitude + halfLongitudeDelta),
  };
}

export type StopPinStatus = "empty" | "intel" | "upvoted";

export async function readFreightIqStopsInRegion(region: Region, options?: { includeIntel: boolean }) {
  const bounds = regionBounds(region);
  const data = await readGuardedFreightIq<(FreightIqStopReadRow & { pin_status?: StopPinStatus })[]>("map_bounds", {
    ...(options?.includeIntel ? { p_include_intel: true } : {}),
    p_south_lat: bounds.south,
    p_west_lng: bounds.west,
    p_north_lat: bounds.north,
    p_east_lng: bounds.east,
    p_result_limit: 500,
  });
  return data;
}

export async function readFreightIqStop(stopId: string, options?: StopReadOptions) {
  return localStopRead("stop", stopId, async () => {
    const data = await readGuardedFreightIq<FreightIqStopReadRow[]>("stop_detail", {
      p_stop_id: stopId,
    }, options?.signal);
  if (data.length > 1) throw new Error("Could not confirm this stop.");
  return data[0] ?? null;
  }, options);
}

export async function readFreightIqRouteStops(stopIds: string[], signal?: AbortSignal) {
  const uniqueStopIds = [...new Set(stopIds)];
  if (uniqueStopIds.length > MAX_ROUTE_STOPS) {
    throw new Error("A route can contain no more than 50 stops.");
  }

  const data = await readGuardedFreightIq<(FreightIqStopReadRow & { route_position: number })[]>(
    "route_stops",
    {
      p_stop_ids: uniqueStopIds,
    },
    signal,
  );
  return data;
}

export async function readFreightIqStopReports(stopId: string, signal?: AbortSignal) {
  const data = await readGuardedFreightIq<FreightIqReportReadRow[]>("stop_reports", {
    p_stop_id: stopId,
    p_result_limit: 100,
  }, signal);
  return data;
}

export async function readFreightIqOfflineSnapshots(stopIds: string[], signal?: AbortSignal) {
  const uniqueStopIds = [...new Set(stopIds)];
  if (uniqueStopIds.length < 1 || uniqueStopIds.length > MAX_ROUTE_STOPS) {
    throw new Error("Choose between 1 and 50 stops to save offline.");
  }
  const data = await readGuardedFreightIq<FreightIqOfflineSnapshotRow[]>("offline_snapshots", {
    p_stop_ids: uniqueStopIds,
  }, signal);
  if (
    data.length !== uniqueStopIds.length ||
    data.some((row, index) => row.id !== uniqueStopIds[index] || row.stop?.id !== row.id)
  ) {
    throw new Error("Could not confirm a complete offline copy.");
  }
  return data;
}

export async function readFreightIqStopStats(stopIds: string[]) {
  const uniqueStopIds = [...new Set(stopIds)];
  const results: FreightIqStopStatsRow[] = [];
  for (const stopIdChunk of chunk(uniqueStopIds, MAX_STATS_STOPS)) {
    const data = await readGuardedFreightIq<FreightIqStopStatsRow[]>("stop_stats", {
      p_stop_ids: stopIdChunk,
    });
    results.push(...data);
  }
  return results;
}
