// The road keys and travel times come from the road network for today's route.
export type SequenceStop = { id: string; roadKey: string }
export type SharedRoadPreference = {
  id: string
  firstRoad: string
  secondRoad: string
  orderedRoads?: readonly string[]
  areaKey: string
  direction: string
  maxExtraSeconds: number
  explanation: string
}
type RouteInput = {
  stops: readonly SequenceStop[]
  startId: string
  finishId?: string
  areaKey: string
  direction?: string
  baselineIds?: readonly string[]
  allowPreferenceOrder?: (order: readonly SequenceStop[]) => boolean
  travelSeconds: (from: string, to: string) => number
}

export function compareSharedSequences(input: RouteInput, approvedPreferences: readonly SharedRoadPreference[]) {
  const { stops, startId, finishId, travelSeconds } = input
  const ids = [startId, ...stops.map(stop => stop.id), ...(finishId && finishId !== startId ? [finishId] : [])]
  if (new Set(ids).size !== ids.length) throw new Error('Route points must have unique IDs.')
  function leg(from: string, to: string) {
    const seconds = from === to ? 0 : travelSeconds(from, to)
    if (!Number.isFinite(seconds) || seconds < 0) throw new Error('Road travel time is unavailable.')
    return seconds
  }

  function routeSeconds(order: readonly SequenceStop[]) {
    let previous = startId
    let seconds = 0
    for (const stop of order) {
      seconds += leg(previous, stop.id)
      previous = stop.id
    }
    return seconds + (finishId ? leg(previous, finishId) : 0)
  }

  function initialOrder() {
    // Cheapest insertion accounts for the end point and treats opposing travel
    // directions independently. Manifest order breaks ties predictably.
    const initial: SequenceStop[] = []
    const remaining = [...stops]
    while (remaining.length) {
      let best = { remainingIndex: 0, position: 0, cost: Infinity }
      for (const [remainingIndex, stop] of remaining.entries()) {
        for (let position = 0; position <= initial.length; position++) {
          const from = initial[position - 1]?.id ?? startId
          const to = initial[position]?.id ?? finishId
          const cost = leg(from, stop.id) + (to ? leg(stop.id, to) - leg(from, to) : 0)
          if (cost < best.cost) best = { remainingIndex, position, cost }
        }
      }
      initial.splice(best.position, 0, remaining.splice(best.remainingIndex, 1)[0])
    }
    return initial
  }

  // Revisit early insertion decisions against the complete route. Score the
  // full candidate because reversing a section changes its directed legs.
  function improve(order: SequenceStop[], allowed: (candidate: SequenceStop[]) => boolean) {
    let seconds = routeSeconds(order)
    for (let pass = 0; pass < order.length; pass++) {
      let bestOrder = order
      let bestSeconds = seconds
      for (let from = 0; from < order.length; from++) {
        for (let to = 0; to < order.length; to++) {
          if (from === to) continue
          const relocated = [...order]
          relocated.splice(to, 0, relocated.splice(from, 1)[0])
          const relocatedSeconds = routeSeconds(relocated)
          if (relocatedSeconds < bestSeconds && allowed(relocated)) {
            bestOrder = relocated
            bestSeconds = relocatedSeconds
          }
          if (to <= from + 1) continue
          const reversed = [
            ...order.slice(0, from),
            ...order.slice(from, to + 1).reverse(),
            ...order.slice(to + 1),
          ]
          const reversedSeconds = routeSeconds(reversed)
          if (reversedSeconds < bestSeconds && allowed(reversed)) {
            bestOrder = reversed
            bestSeconds = reversedSeconds
          }
        }
      }
      if (bestOrder === order) break
      order = bestOrder
      seconds = bestSeconds
    }
    return { order, seconds }
  }

  const byId = new Map(stops.map(stop => [stop.id, stop]))
  const supplied = input.baselineIds
  if (supplied && (supplied.length !== stops.length || new Set(supplied).size !== stops.length ||
    supplied.some(id => !byId.has(id)))) throw new Error('Baseline order must include every stop once.')
  const baseline = supplied ? supplied.map(id => byId.get(id)!) : improve(initialOrder(), () => true).order
  const baselineSeconds = routeSeconds(baseline)
  const present = new Set(stops.map(stop => stop.roadKey))
  const matching = approvedPreferences.filter(rule => {
    const roads = rule.orderedRoads ?? [rule.firstRoad, rule.secondRoad]
    return rule.areaKey === input.areaKey && rule.direction === input.direction &&
      Number.isFinite(rule.maxExtraSeconds) && rule.maxExtraSeconds >= 0 &&
      new Set(roads).size === roads.length && roads.filter(key => present.has(key)).length >= 2
  })
  let proposal = baseline
  const applied: SharedRoadPreference[] = []

  function satisfies(order: readonly SequenceStop[], rule: SharedRoadPreference) {
    const roads = rule.orderedRoads ?? [rule.firstRoad, rule.secondRoad]
    let previous = -1
    for (const stop of order) {
      const rank = roads.indexOf(stop.roadKey)
      if (rank < 0) continue
      if (rank < previous) return false
      previous = rank
    }
    return true
  }

  for (const rule of matching) {
    if (satisfies(proposal, rule)) continue
    const activeRules = matching.filter(other => satisfies(proposal, other))
    const allowed = (order: SequenceStop[]) =>
      satisfies(order, rule) && activeRules.every(other => satisfies(order, other)) &&
      (input.allowPreferenceOrder?.(order) ?? true)
    let seed: SequenceStop[] | undefined
    if (rule.orderedRoads) {
      // Preserve the baseline slots of unrelated stops. Sort the participating
      // deliveries as one unit, so the time allowance is never stacked.
      const roads = rule.orderedRoads
      const grouped = roads.flatMap(key => proposal.filter(stop => stop.roadKey === key))
      let next = 0
      const sorted = proposal.map(stop => roads.includes(stop.roadKey) ? grouped[next++] : stop)
      if (allowed(sorted)) seed = sorted
    } else {
      const first = proposal.filter(stop => stop.roadKey === rule.firstRoad)
      const rest = proposal.filter(stop => stop.roadKey !== rule.firstRoad)
      const lastInsertion = rest.findIndex(stop => stop.roadKey === rule.secondRoad)
      // Try each valid placement of the moved group, then improve the cheapest
      // placement while preserving the road order it was meant to achieve.
      let seedSeconds = Infinity
      for (let position = 0; position <= lastInsertion; position++) {
        const candidate = [...rest.slice(0, position), ...first, ...rest.slice(position)]
        if (!allowed(candidate)) continue
        const seconds = routeSeconds(candidate)
        if (seconds < seedSeconds) {
          seed = candidate
          seedSeconds = seconds
        }
      }
    }
    if (!seed) continue
    const candidate = improve(seed, allowed)
    const costLimit = Math.min(rule.maxExtraSeconds, ...applied.map(item => item.maxExtraSeconds))
    if (candidate.seconds > baselineSeconds + costLimit) continue
    proposal = candidate.order
    applied.push(rule)
  }

  return {
    baselineIds: baseline.map(stop => stop.id),
    proposedIds: proposal.map(stop => stop.id),
    baselineSeconds,
    proposedSeconds: routeSeconds(proposal),
    appliedPreferences: applied.map(({ id, explanation }) => ({ id, explanation })),
  }
}
