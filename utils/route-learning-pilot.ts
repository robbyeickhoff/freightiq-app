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
  const byId = new Map(record.stops.map(stop => [stop.id, stop]));
  const cells = (ids: string[]) => ids.flatMap(id => {
    const stop = byId.get(id);
    return stop ? learningCell(stop) : [];
  });
  const before = cells(record.suggestedIds);
  const after = cells(record.chosenIds);
  if (before.length !== record.suggestedIds.length * 2 || after.length !== before.length ||
      before.every((value, index) => value === after[index])) return false;
  const { error } = await supabase.from("route_learning_reports").upsert({
    report_key: `${record.routeKey}:${record.recordedAt}`,
    reason: record.reason, additional_reasons: record.additionalReasons ?? [], before_cells: before, after_cells: after,
    ...(candidate && ("flow" in candidate
      ? { candidate_flow: candidate.flow }
      : { candidate_cells: [...candidate.entry, ...candidate.earlier, ...candidate.later] })),
  }, { ignoreDuplicates: true }).abortSignal(signal);
  if (error) throw error;
  return true;
}
