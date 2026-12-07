import type { RouteCorrectionEvidence } from '../../../utils/route-correction-evidence'
import type { SharedRoadPreference } from './shared-route-sequence'

export type CorrectionReview = {
  areaKey: string
  direction: string
  evidence: RouteCorrectionEvidence
  roadByStop: Readonly<Record<string, string>>
  approved: boolean
}

// A reviewer supplies the corridor and direction. The order change and driver
// reason are evidence for that scope, never an automatic rule for other areas.
export function reviewedDriverGuidance(
  candidate: SharedRoadPreference,
  reviews: readonly CorrectionReview[],
): SharedRoadPreference | undefined {
  let supported = false
  for (const { areaKey, direction, evidence, roadByStop, approved } of reviews) {
    if (!approved || !evidence.reason || areaKey !== candidate.areaKey || direction !== candidate.direction) continue
    function relationship(ids: readonly string[]) {
      const roads = ids.map(id => roadByStop[id])
      const first = roads.indexOf(candidate.firstRoad)
      const second = roads.indexOf(candidate.secondRoad)
      if (first < 0 || second < 0) return 0
      if (roads.lastIndexOf(candidate.firstRoad) < second) return 1
      if (roads.lastIndexOf(candidate.secondRoad) < first) return -1
      return 0
    }
    const before = relationship(evidence.suggestedIds)
    const after = relationship(evidence.chosenIds)
    if (before !== -1 && after === -1) return undefined
    if (before !== 1 && after === 1) supported = true
  }
  return supported ? candidate : undefined
}
