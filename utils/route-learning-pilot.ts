import { NORTH_AVENUE_ACCESS, lotMovements } from "./north-avenue-access";
import { FRUITA_FLOW, valleyZone, valleyZones } from "./fruita-flow";
import { localArea, localZone } from "./telluride-local-flow";
import { mappedZone, mappedOperationalZones, microZoneNames } from "./ridgway-westbound-guidance";
import { supabase } from "./supabase";
import type { ConfirmedSequenceRule } from "./confirmed-sequence-rules";
import type { CorrectionReviewRecord } from "./route-correction-review";
import { learningCell, type ScopedRoadPreference } from "./route-learning-scope";

export const routeLearningPilotEnabled = process.env.EXPO_PUBLIC_ROUTE_LEARNING_PILOT === "1";

export async function readPilotPreferences(signal: AbortSignal): Promise<ScopedRoadPreference[]> {
  if (!routeLearningPilotEnabled) return [];
  const [pairs, flows] = await Promise.all([
    supabase.from("route_learning_preferences")
      .select("id, entry_bounds, first_bounds, second_bounds, max_extra_seconds, explanation")
      .abortSignal(signal),
    supabase.from("route_learning_zone_flows")
      .select("id, entry_bounds, zone_groups, max_extra_seconds, explanation")
      .eq("enabled", true).abortSignal(signal),
  ]);
  // A backend without the new table must still serve the existing pairs.
  if (pairs.error && flows.error) throw pairs.error;
  const preferences: ScopedRoadPreference[] = (pairs.data ?? []).map(row => ({
    id: row.id, areaKey: row.id, direction: "entry-to-corridor",
    firstRoad: "first", secondRoad: "second",
    entryBounds: row.entry_bounds, firstBounds: row.first_bounds, secondBounds: row.second_bounds,
    maxExtraSeconds: row.max_extra_seconds, explanation: row.explanation,
  }));
  for (const row of flows.data ?? []) {
    const groups: unknown = row.zone_groups;
    if (row.id === NORTH_AVENUE_ACCESS) {
      if (JSON.stringify(groups) !== JSON.stringify(lotMovements.map(key => [key]))) continue;
      // Resolve these movement keys to actual stop ranks only after checking the road legs.
      preferences.push({
        id: row.id, areaKey: row.id, direction: "driveway", entryBounds: row.entry_bounds,
        firstRoad: lotMovements[0], secondRoad: lotMovements[1], orderedRoads: lotMovements,
        zoneKey: () => "", maxExtraSeconds: row.max_extra_seconds, explanation: row.explanation,
      });
      continue;
    }
    const area = localArea(row.id);
    const fruita = row.id === FRUITA_FLOW;
    const allowedZones = fruita ? valleyZones : area ? microZoneNames(area) : mappedOperationalZones;
    if (!Array.isArray(groups) || groups.length < 2 || groups.length > 12 ||
        !groups.every(group => Array.isArray(group) && group.length &&
          group.every(name => typeof name === "string" && allowedZones.has(name))) ||
        new Set(groups.flat()).size !== groups.flat().length) continue;
    if (fruita && (groups.length !== 2 || groups[0].length !== 1 || groups[0][0] !== "Fruita")) continue;
    const orderedRoads = groups.map((_, i) => String(i));
    const zoneKeys = new Map<string, string>();
    groups.forEach((group, i) => group.forEach((name: string) => zoneKeys.set(name, orderedRoads[i])));
    preferences.push({
      id: row.id, areaKey: row.id, direction: "entry-to-corridor",
      firstRoad: orderedRoads[0], secondRoad: orderedRoads[1], orderedRoads,
      entryBounds: row.entry_bounds, maxExtraSeconds: row.max_extra_seconds, explanation: row.explanation,
      zoneKey: point => zoneKeys.get((fruita ? valleyZone(point) : area ? localZone(point, area) : mappedZone(point)) ?? "") ?? "",
    });
  }
  return preferences;
}

export async function submitPilotCorrection(record: CorrectionReviewRecord, signal: AbortSignal, candidate?: ConfirmedSequenceRule) {
  if (!routeLearningPilotEnabled) return false;
  const wording = candidate?.text;
  if (candidate && (!wording?.trim() || wording.length > 300))
    throw new Error("Invalid rule wording");
  const positions = new Map(record.suggestedIds.map((id, index) => [id, index + 1]));
  const chosenPositions = record.chosenIds.map(id => positions.get(id) ?? 0);
  if (positions.size < 2 || positions.size > 25 || positions.size !== record.suggestedIds.length || chosenPositions.length !== positions.size ||
      new Set(chosenPositions).size !== positions.size || chosenPositions.includes(0) ||
      chosenPositions.every((position, index) => position === index + 1)) return false;

  const byId = new Map(record.stops.map(stop => [stop.id, stop]));
  const cells = (ids: string[]) => ids.flatMap(id => {
    const stop = byId.get(id);
    return stop ? learningCell(stop) : [];
  });
  const before = cells(record.suggestedIds);
  const after = cells(record.chosenIds);
  if (before.length !== positions.size * 2 || after.length !== before.length) return false;
  const sameAreaOrder = before.every((value, index) => value === after[index]);
  const reportKey = `${record.routeKey}:${record.recordedAt}`;
  const report = {
    report_key: reportKey,
    ...(candidate ? { submitted_rule_text: wording } : {}),
    reason: record.reason, additional_reasons: record.additionalReasons ?? [], before_cells: before, after_cells: after,
    ...(sameAreaOrder ? { manual_after_order: chosenPositions } : positions.size >= 3 && candidate && !("stopOrder" in candidate) && ("flow" in candidate
      ? { candidate_flow: candidate.flow }
      : { candidate_cells: [...candidate.entry, ...candidate.earlier, ...candidate.later] })),
  };
  try {
    const { data, error } = await supabase.from("route_learning_reports")
      .upsert(report, { ignoreDuplicates: true }).select("submitted_rule_text").abortSignal(signal);
    if (!error && data?.[0]?.submitted_rule_text === (wording ?? null)) return true;
  } catch {
    // The write can commit even if the phone never receives the response.
  }

  // Read once with a fresh timeout, even if the original write timed out.
  // The driver's own receipt must match this edit. Never repeat the write here.
  const check = new AbortController();
  const timeout = setTimeout(() => check.abort(), 4000);
  try {
    const { data: receipt, error } = await supabase.from("route_learning_reports")
      .select("submitted_rule_text,reason,additional_reasons,before_cells,after_cells,manual_after_order")
      .eq("report_key", reportKey).abortSignal(check.signal).single();
    if (error) throw error;
    if (!receipt || receipt.submitted_rule_text !== (wording ?? null))
      throw new Error("Could not verify submitted wording");
    if (receipt.reason !== report.reason ||
        JSON.stringify(receipt.additional_reasons) !== JSON.stringify(report.additional_reasons) ||
        JSON.stringify(receipt.before_cells) !== JSON.stringify(before) ||
        JSON.stringify(receipt.after_cells) !== JSON.stringify(after) ||
        JSON.stringify(receipt.manual_after_order) !== JSON.stringify(sameAreaOrder ? chosenPositions : null))
      throw new Error("Could not verify submitted order or reasons");
  } finally {
    clearTimeout(timeout);
  }
  return true;
}
