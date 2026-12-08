import AsyncStorage from "@react-native-async-storage/async-storage";
import { sameDeliveryOrder, type RouteCorrectionEvidence, type RouteCorrectionReason } from "./route-correction-evidence";

export type CorrectionReviewRecord = RouteCorrectionEvidence & {
  reason: RouteCorrectionReason;
  scope?: "personal";
  routeKey: string;
  recordedAt: string;
  stops: { id: string; address: string; lat: number; lng: number }[];
};

function reviewKey(userId: string) {
  return `freightiq:dev:route-correction-review:${userId}`;
}

export async function readCorrectionReviews(userId: string): Promise<CorrectionReviewRecord[]> {
  const raw = await AsyncStorage.getItem(reviewKey(userId));
  if (!raw) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) throw new Error("Saved route corrections could not be read.");
  return parsed;
}

// Called from the Today's Route write queue, so edits and saves cannot race.
export async function archiveCorrectionReview(userId: string, record: CorrectionReviewRecord) {
  const records = await readCorrectionReviews(userId);
  const sameCorrection = (existing: CorrectionReviewRecord) =>
    existing.scope === record.scope &&
    existing.routeKey === record.routeKey &&
    sameDeliveryOrder(existing.suggestedIds, record.suggestedIds) &&
    sameDeliveryOrder(existing.chosenIds, record.chosenIds);
  const next = [record, ...records.filter(existing => !sameCorrection(existing))].slice(0, 30);
  await AsyncStorage.setItem(reviewKey(userId), JSON.stringify(next));
}
