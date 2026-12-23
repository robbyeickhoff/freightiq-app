import { supabase } from "./supabase";
import type { ConfirmedSequenceRule } from "./confirmed-sequence-rules";
import type { CorrectionReviewRecord } from "./route-correction-review";
import { learningCell, type ScopedRoadPreference } from "./route-learning-scope";

export const routeLearningPilotEnabled = process.env.EXPO_PUBLIC_ROUTE_LEARNING_PILOT === "1";

export async function readPilotPreferences(signal: AbortSignal): Promise<ScopedRoadPreference[]> {
  if (!routeLearningPilotEnabled) return [];
  const { data, error } = await supabase.from("route_learning_preferences")
    .select("id, entry_bounds, first_bounds, second_bounds, max_extra_seconds, explanation")
    .abortSignal(signal);
  if (error) throw error;
  return (data ?? []).map(row => ({
    id: row.id, areaKey: row.id, direction: "entry-to-corridor",
    firstRoad: "first", secondRoad: "second",
    entryBounds: row.entry_bounds, firstBounds: row.first_bounds, secondBounds: row.second_bounds,
    maxExtraSeconds: row.max_extra_seconds, explanation: row.explanation,
  }));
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
  const { data, error } = await supabase.from("route_learning_reports").upsert({
    report_key: reportKey,
    ...(candidate ? { submitted_rule_text: wording } : {}),
    reason: record.reason, additional_reasons: record.additionalReasons ?? [], before_cells: before, after_cells: after,
    ...(sameAreaOrder ? { manual_after_order: chosenPositions } : positions.size >= 3 && candidate && !("stopOrder" in candidate) && ("flow" in candidate
      ? { candidate_flow: candidate.flow }
      : { candidate_cells: [...candidate.entry, ...candidate.earlier, ...candidate.later] })),
  }, { ignoreDuplicates: true }).select("submitted_rule_text").abortSignal(signal);
  if (error) throw error;
  // A retry after a lost response can hit an existing report. Never silently
  // confirm an edit if the server retained the earlier wording.
  let receipt = data?.[0];
  if (!receipt) {
    const existing = await supabase.from("route_learning_reports")
      .select("submitted_rule_text").eq("report_key", reportKey).abortSignal(signal).single();
    if (existing.error) throw existing.error;
    receipt = existing.data;
  }
  if (!receipt || receipt.submitted_rule_text !== (wording ?? null))
    throw new Error("Could not verify submitted wording");
  return true;
}
