import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compareSharedSequences, type SharedRoadPreference } from '../src/lib/shared-route-sequence.ts'
import { reviewedDriverGuidance, type CorrectionReview } from '../src/lib/reviewed-driver-guidance.ts'
import { parseRouteCorrectionEvidence, routeCorrectionReasons, updateRouteCorrection } from '../../utils/route-correction-evidence.ts'

// Public practice stops only. The practice run's corrections were held out.
const stops = [
  ["Telluride Rebekah Hall","113 W Colorado Ave, Telluride, CO, 81435","Telluride"],
  ["Ouray Community Center","320 6th Ave, Ouray, CO, 81427","Ouray"],
  ["Mountain Village Police Department","411 Mountain Village Blvd, Mountain Village, CO, 81435","Mountain Village"],
  ["Ridgway Town Hall","201 N Railroad St, Ridgway, CO, 81432","Ridgway"],
  ["Sawpit Mercantile","20643 CO-145, Sawpit, CO, 81430","Placerville / Sawpit"],
  ["Placerville Post Office","300 Front St, Placerville, CO, 81430","Placerville / Sawpit"],
  ["Telluride Wilkinson Public Library","100 W Pacific Ave, Telluride, CO, 81435","Telluride"],
  ["Ridgway Public Library","300 Charles St, Ridgway, CO, 81432","Ridgway"],
  ["Mountain Village North Village Center Parking","636 Mountain Village Blvd, Mountain Village, CO, 81435","Mountain Village"],
  ["Ouray County Museum","420 6th Ave, Ouray, CO, 81427","Ouray"],
  ["Placerville Schoolhouse","400 Front St, Placerville, CO, 81430","Placerville / Sawpit"],
]
const areaKey = 'Telluride approach'
const direction = 'inbound'
// Local fixture for a standalone replay. The database test supplies the same
// approved guidance as seen by the second driver via stdin.
const fixtureGuidance: SharedRoadPreference[] = [
  ['approach-before-village', 'Placerville / Sawpit', 'Mountain Village'],
  ['village-before-downtown', 'Mountain Village', 'Telluride'],
].map(([id, firstRoad, secondRoad]) => ({
  id, firstRoad, secondRoad, areaKey, direction, maxExtraSeconds: 120,
  explanation: `Finish ${firstRoad} before ${secondRoad} on the inbound approach.`,
}))
function replayReviewedCorrection() {
  // Reconstruct the reported change using private fixture IDs. The test
  // manifest below has different stops and receives only corridor guidance.
  const suggestedIds = ['review-first', 'review-mountain', 'review-placerville', 'review-last']
  const chosenIds = ['review-first', 'review-placerville', 'review-mountain', 'review-last']
  const captured = updateRouteCorrection({ suggestedIds, chosenIds: suggestedIds, reason: null }, suggestedIds, chosenIds)
  assert(captured)
  const rule = {
    ...fixtureGuidance[0],
    explanation: 'Deliver on the Placerville approach before Mountain Village when the drive time is close, to leave room for pickups.',
  }
  const review: CorrectionReview = {
    areaKey, direction, approved: true,
    evidence: { ...captured, reason: 'pickup-space' },
    roadByStop: { 'review-placerville': rule.firstRoad, 'review-mountain': rule.secondRoad },
  }
  assert.equal(reviewedDriverGuidance(rule, [{ ...review, approved: false }]), undefined)
  assert.equal(reviewedDriverGuidance(rule, [{ ...review, direction: 'outbound' }]), undefined)
  const conflict = { ...review, evidence: { ...review.evidence, suggestedIds: chosenIds, chosenIds: suggestedIds } }
  assert.equal(reviewedDriverGuidance(rule, [review, conflict]), undefined)
  const learning = reviewedDriverGuidance(rule, [review, review])
  assert.deepEqual(learning, rule)
  assert(!JSON.stringify(learning).includes('review-'))
  return [learning]
}

function replayPhoneCorrection() {
  const summary = JSON.parse(readFileSync(0, 'utf8'))
  const expected = Array.from({ length: 10 }, (_, index) => index + 1)
  assert.deepEqual(summary.suggestedOrder, expected, 'Use the saved Thursday correction.')
  assert.deepEqual(summary.chosenOrder, [1, 2, 7, 3, 4, 5, 6, 8, 9, 10], 'Expected only Boot Doctors to move.')
  assert.equal(summary.reason, routeCorrectionReasons['pickup-space'])
  const evidence = parseRouteCorrectionEvidence({
    suggestedIds: expected.map(String),
    chosenIds: summary.chosenOrder.map(String),
    reason: 'pickup-space',
  })
  assert(evidence)
  const rule = {
    ...fixtureGuidance[0],
    explanation: 'Deliver on the Placerville approach before Mountain Village when the drive time is close, to leave room for pickups.',
  }
  const reviewed = reviewedDriverGuidance(rule, [{
    areaKey, direction, evidence, approved: true,
    roadByStop: { 7: rule.firstRoad, 4: rule.secondRoad },
  }])
  assert(reviewed)
  return [reviewed]
}

const fromDatabase = process.argv.includes('--guidance-stdin')
const guidance: SharedRoadPreference[] = fromDatabase
  ? JSON.parse(readFileSync(0, 'utf8'))
  : process.argv.includes('--correction-stdin') ? replayPhoneCorrection()
    : process.argv.includes('--driver-correction') ? replayReviewedCorrection() : fixtureGuidance
if (fromDatabase) assert.deepEqual(guidance.map(rule => rule.id).sort(), fixtureGuidance.map(rule => rule.id))

const token = process.env.EXPO_PUBLIC_MAPBOX_TOKEN
assert(token, 'Load the Mapbox token from the local environment.')
async function mapbox(path: string, params: Record<string, string>) {
  const query = new URLSearchParams({ ...params, access_token: token! })
  const response = await fetch(`https://api.mapbox.com/${path}?${query}`, {
    signal: AbortSignal.timeout(15000),
  }).catch(() => { throw new Error('Mapbox request failed.') })
  assert(response.ok, `Mapbox returned HTTP ${response.status}.`)
  return response.json()
}

const pins = await Promise.all(['Grand Junction, CO', ...stops.map(([, address]) => address)].map(async q => {
  const { features } = await mapbox('search/geocode/v6/forward', { q, country: 'US', limit: '1' })
  assert(features[0], `Public practice pin not found for ${q}`)
  return features[0].geometry.coordinates.join(',')
}))
const { durations } = await mapbox(`directions-matrix/v1/mapbox/driving/${pins.join(';')}`, { annotations: 'duration' })
const input = {
  areaKey, direction, startId: '0', finishId: '0',
  stops: stops.map(([, , roadKey], index) => ({ id: String(index + 1), roadKey })),
  travelSeconds: (from: string, to: string) => durations[Number(from)]?.[Number(to)] ?? Infinity,
}
const baseline = compareSharedSequences(input, [])
const proposal = compareSharedSequences(input, guidance)
const outbound = compareSharedSequences({ ...input, direction: 'outbound' }, guidance)
assert.deepEqual(outbound.proposedIds, baseline.proposedIds)
assert.deepEqual(outbound.appliedPreferences, [])
assert.deepEqual([...proposal.proposedIds].sort(), input.stops.map(stop => stop.id).sort())
const order = proposal.proposedIds.map(id => stops[Number(id) - 1][2])
for (const { firstRoad, secondRoad } of guidance) {
  assert(order.lastIndexOf(firstRoad) < order.indexOf(secondRoad), `${firstRoad} should precede ${secondRoad}`)
}
assert(proposal.appliedPreferences.some(({ id }) => id === 'approach-before-village'))
assert(proposal.proposedSeconds <= baseline.proposedSeconds + 120)
console.log(JSON.stringify({
  stops: order.length,
  baseline: baseline.proposedIds.map(id => stops[Number(id) - 1][0]),
  proposal: proposal.proposedIds.map(id => stops[Number(id) - 1][0]),
  extraSeconds: Math.round(proposal.proposedSeconds - baseline.proposedSeconds),
  applied: proposal.appliedPreferences,
}, null, 2))
