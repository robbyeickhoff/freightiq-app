import assert from 'node:assert/strict'
import { compareSharedSequences } from '../src/lib/shared-route-sequence.ts'

// Approximate public map pins. The first and last points are fixed endpoints.
const routes = [
  {
    name: 'US 50 Western Slope corridor',
    points: [
      ['Grand Junction', -108.5506, 39.0677],
      ['Delta', -108.0675, 38.7425],
      ['Cimarron', -107.5562, 38.4424],
      ['Whitewater', -108.4501, 38.9877],
      ['Montrose', -107.8762, 38.4783],
      ['Olathe', -107.9835, 38.6054],
      ['Bridgeport Road', -108.3137, 38.8218],
      ['Gunnison', -106.9268, 38.5458],
    ],
  },
  {
    name: 'Grand Junction town loop',
    points: [
      ['Downtown start', -108.5615, 39.0671],
      ['Lincoln Park', -108.5482, 39.0782],
      ['Mesa Mall', -108.5996, 39.0912],
      ['Central library', -108.5661, 39.0703],
      ['Canyon View Park', -108.6112, 39.1072],
      ['Colorado Mesa University', -108.5535, 39.0815],
      ['Botanical gardens', -108.5616, 39.0554],
      ['Downtown finish', -108.5615, 39.0671],
    ],
  },
] as const

const token = process.env.EXPO_PUBLIC_MAPBOX_TOKEN
assert(token, 'Load the Mapbox token from the local environment.')
await Promise.all(routes.map(async ({ name, points }) => {
  const coordinates = points.map(([, lon, lat]) => `${lon},${lat}`).join(';')
  const query = new URLSearchParams({ access_token: token, annotations: 'duration,distance' })
  const response = await fetch(`https://api.mapbox.com/directions-matrix/v1/mapbox/driving/${coordinates}?${query}`, {
    signal: AbortSignal.timeout(15000),
  }).catch(() => { throw new Error('Mapbox Matrix request failed.') })
  assert(response.ok, `Mapbox Matrix returned HTTP ${response.status}.`)
  const { durations, distances } = await response.json() as {
    durations: (number | null)[][]
    distances: (number | null)[][]
  }
  const finish = points.length - 1
  const manifest = points.slice(1, -1).map((_, index) => index + 1)
  function score(order: number[], matrix: (number | null)[][]) {
    return [...order, finish].reduce((total, to, index) =>
      total + (matrix[order[index - 1] ?? 0]?.[to] ?? Infinity), 0)
  }
  function* permutations(items: number[]): Generator<number[]> {
    if (!items.length) yield []
    for (const [index, item] of items.entries()) {
      for (const tail of permutations(items.filter((_, position) => position !== index))) yield [item, ...tail]
    }
  }

  const proposal = compareSharedSequences({
    startId: '0',
    finishId: String(finish),
    areaKey: '',
    stops: manifest.map(id => ({ id: String(id), roadKey: '' })),
    travelSeconds: (from, to) => durations[Number(from)]?.[Number(to)] ?? Infinity,
  }, [])
  const order = proposal.proposedIds.map(Number)
  assert.deepEqual([...order].sort((a, b) => a - b), manifest)
  assert.deepEqual(proposal.appliedPreferences, [])
  const bestSeconds = Math.min(...Array.from(permutations(manifest), candidate => score(candidate, durations)))
  assert(proposal.proposedSeconds <= score(manifest, durations))
  console.log(JSON.stringify({
    route: name,
    order: order.map(index => points[index][0]),
    inputMinutes: score(manifest, durations) / 60,
    proposedMinutes: proposal.proposedSeconds / 60,
    bestMinutes: bestSeconds / 60,
    inputMiles: score(manifest, distances) / 1609.344,
    proposedMiles: score(order, distances) / 1609.344,
  }))
}))
