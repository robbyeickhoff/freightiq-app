import assert from 'node:assert/strict'
import { hasRouteCorrection, parseRouteCorrectionEvidence, updateRouteCorrection } from '../../utils/route-correction-evidence.ts'
import { compareSharedSequences, type SharedRoadPreference } from '../src/lib/shared-route-sequence.ts'

const preference: SharedRoadPreference = {
  id: 'reviewed-road-flow',
  areaKey: 'test-corridor',
  direction: 'outbound',
  firstRoad: 'inner-road',
  secondRoad: 'exit-road',
  maxExtraSeconds: 60,
  explanation: 'Work the deeper road before the exit-side road.',
}
const positions: Record<string, number> = { start: 0, 'driver-b-stop-1': 10, 'driver-b-stop-2': 20, finish: 30 }
const input = {
  startId: 'start',
  finishId: 'finish',
  areaKey: 'test-corridor',
  direction: 'outbound',
  stops: [
    { id: 'driver-b-stop-2', roadKey: 'inner-road' },
    { id: 'driver-b-stop-1', roadKey: 'exit-road' },
  ],
  travelSeconds: (from: string, to: string) => Math.abs(positions[from] - positions[to]),
}

const baseline = compareSharedSequences(input, [])
assert.deepEqual(baseline.proposedIds, ['driver-b-stop-1', 'driver-b-stop-2'])
const shared = compareSharedSequences(input, [preference])
assert.deepEqual(shared.proposedIds, ['driver-b-stop-2', 'driver-b-stop-1'])
assert.deepEqual(shared.baselineIds, baseline.proposedIds)
assert.deepEqual(shared.appliedPreferences, [{ id: preference.id, explanation: preference.explanation }])
assert.equal(shared.proposedSeconds - shared.baselineSeconds, 20)
for (const candidate of [
  compareSharedSequences({ ...input, direction: 'return' }, [preference]),
  compareSharedSequences({ ...input, areaKey: 'new-area' }, [preference]),
  compareSharedSequences(input, [{ ...preference, maxExtraSeconds: 19 }]),
  compareSharedSequences(input, [preference, { ...preference, id: 'conflict', firstRoad: preference.secondRoad, secondRoad: preference.firstRoad }]),
]) {
  assert.deepEqual(candidate.proposedIds, baseline.proposedIds)
  assert.deepEqual(candidate.appliedPreferences, [])
}
assert.throws(() => compareSharedSequences({ ...input, travelSeconds: () => Infinity }, []), /Road travel time/)

const directedTravel = [
  [0, 17, 10, 23, 8, 17],
  [6, 0, 5, 6, 14, 12],
  [1, 12, 0, 18, 9, 15],
  [13, 13, 12, 0, 9, 14],
  [8, 12, 7, 18, 0, 11],
  [20, 23, 19, 29, 12, 0],
]
const directedInput = {
  startId: '0',
  finishId: '5',
  areaKey: preference.areaKey,
  direction: preference.direction,
  stops: ['1', '2', '3', '4'].map(id => ({ id, roadKey: id })),
  travelSeconds: (from: string, to: string) => directedTravel[Number(from)][Number(to)],
}
const firstPass = compareSharedSequences(directedInput, [])
// Cheapest insertion alone picks 1 → 3 → 2 → 4 and takes 55 seconds.
assert.deepEqual(firstPass.proposedIds, ['4', '2', '1', '3'])
assert.equal(firstPass.proposedSeconds, 47)

// Moving only stop 1 before stop 4 costs 70 seconds. Reordering nearby stops
// makes the same preference viable within a two-second test budget.
const roadOrder = { ...preference, firstRoad: '1', secondRoad: '4', maxExtraSeconds: 2 }
const replanned = compareSharedSequences(directedInput, [roadOrder])
assert.deepEqual(replanned.proposedIds, ['2', '1', '3', '4'])
assert.equal(replanned.proposedSeconds, 48)
assert.equal(replanned.appliedPreferences.length, 1)
const overBudget = compareSharedSequences(directedInput, [{ ...roadOrder, maxExtraSeconds: 0 }])
assert.deepEqual(overBudget.proposedIds, firstPass.proposedIds)

const suggestedIds = ['ridgway', 'telluride-area', 'downtown', 'placerville', 'west-end']
const chosenIds = ['ridgway', 'placerville', 'telluride-area', 'downtown', 'west-end']
const accepted = { suggestedIds, chosenIds: suggestedIds, reason: null }
const correction = updateRouteCorrection(accepted, suggestedIds, chosenIds)
assert(correction && hasRouteCorrection(correction))
const reviewed = { ...correction, reason: 'pickup-space' as const }
assert.deepEqual(parseRouteCorrectionEvidence(JSON.parse(JSON.stringify(reviewed))), reviewed)
assert.equal(updateRouteCorrection(reviewed, chosenIds.slice(1), chosenIds.slice(1).reverse()), reviewed)
assert.equal(updateRouteCorrection(reviewed, chosenIds, [...chosenIds.slice(1), 'new-stop']), reviewed)
const restored = updateRouteCorrection(reviewed, chosenIds, suggestedIds)
assert(restored && !hasRouteCorrection(restored))
assert.equal(restored.reason, null)
console.log('Shared route sequence checks passed.')
