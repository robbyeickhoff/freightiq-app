// Mac lab only. Input: [{id,street,pin,origins:[a,b],routes:[a,b]}] from
// the original pin runs. Set usableStreet:false for business or city-only labels. No zones, notes or stop identities go to Mapbox.
// node --env-file=.env tests/arrival-lab/arrival-street.mjs --live < cases
import { readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { meters, point, road, route } from './compare.mjs';

// Compare street labels, preserving direction, street type and road numbers.
// Strip locality spillover only after a street type in this western CO sample.
export function key(label) {
  const raw = String(label ?? '')
    .trim()
    .replace(/\s+(?:ste|suite|suit|unit)\.?\s+[\w-]+$/i, '')
    .replace(
      /\b(rd|road|st|street|dr|drive|ct|blvd|ave|way)\.?\s+(?:grand junction|nucla|telluride|montrose|mountain village)(?: co)?$/i,
      '$1',
    );
  return road(raw)
    .replace(/^colorado hwy (\d+)$/, 'co $1')
    .replace(/^co (\d+) hwy$/, 'co $1')
    .replace(/^us (?:rte|hwy) /, 'us ')
    .replace(/^(?:county rd|co rd|cr) (\d+[a-z]) ([ns])$/, 'cr $1$2')
    .replace(/^(?:county rd|co rd) /, 'cr ')
    .replace(/^(us|hwy) 6 and 50$/, '$1 6 50');
}

export function classify(street, r) {
  const expected = key(street),
    end = key(r.name);
  if (!expected) return 'check label';
  if (!end) return 'unnamed';
  if (end === expected) return 'same';
  return 'different';
}

export function probes(pin) {
  return [20, 65, 150].flatMap((radius) =>
    Array.from({ length: 8 }, (_, i) => {
      const a = (i * Math.PI) / 4;
      return [
        pin[0] + (Math.sin(a) * radius) / (111195 * Math.cos((pin[1] * Math.PI) / 180)),
        pin[1] + (Math.cos(a) * radius) / 111195,
      ];
    }),
  );
}

// One origin and 24 destinations. Matrix is only a road finder. Verify
// the resulting target separately using the same profile as the pin test.
export async function nearby(pin) {
  const coords = [pin, ...probes(pin)].map((p) => p.map((n) => n.toFixed(6)).join(','));
  const url = new URL('https://api.mapbox.com/directions-matrix/v1/mapbox/driving/' + coords.join(';'));
  url.search = new URLSearchParams({
    sources: '0',
    destinations: coords
      .slice(1)
      .map((_, i) => i + 1)
      .join(';'),
    access_token: process.env.EXPO_PUBLIC_MAPBOX_TOKEN,
  });
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw Error('Matrix HTTP ' + response.status);
  const data = await response.json();
  if (data.code !== 'Ok' || data.destinations?.length !== 24) throw Error('Incomplete matrix');
  return data.destinations.filter((d, i) => point(d?.location) && Number.isFinite(data.durations[0][i]));
}

export function baseline(c) {
  if (
    !point(c.pin) ||
    c.origins?.length !== 2 ||
    !c.origins.every(point) ||
    !meters(...c.origins) ||
    c.routes?.length !== 2 ||
    !c.routes.every((r) => point(r.location) && Array.isArray(r.approach) && Number.isFinite(r.driveM))
  )
    throw Error('Invalid paired case');
  const labels = c.routes.map((r) => classify(c.usableStreet === false ? '' : c.street, r));
  const approach = c.routes.map((r) => r.approach.some((n) => key(n) === key(c.street)));
  const finalStep = c.routes.map((r) => key(r.approach.at(-1)) === key(c.street));
  const last = c.routes.map((r) => r.approach.filter(Boolean).at(-1));
  const status =
    labels[0] === labels[1] && key(c.routes[0].name) === key(c.routes[1].name)
      ? labels[0]
      : 'inconsistent';
  return {
    id: c.id,
    street: c.street,
    end: c.routes.map((r) => r.name),
    status,
    last,
    approach,
    finalStep,
    gap: c.routes.map((r) => meters(c.pin, r.location)),
  };
}

// Street-first experiment. Distances describe the outcome, not whether
// the street wins. The 10 m checks below only verify route repeatability.
export function checks(c, base, alternative, target) {
  const reasons = [];
  const expected = key(c.street);
  const gaps = alternative.map((r) => meters(c.pin, r.location));
  const added = alternative.map((r, i) => r.driveM - base[i].driveM);
  if (
    base.some(
      (r, i) => key(r.name) !== key(c.routes[i].name) || meters(r.location, c.routes[i].location) > 10,
    )
  )
    reasons.push('baseline changed');
  if (base.some((r) => /\b(?:(?:frontage|access|service|private) (?:rd|dr|ln|way)|driveway)$/.test(key(r.name))))
    reasons.push('preserve access road');
  // The last maneuver can name a connecting road. Compare the actual arrivals.
  if (alternative.some((r) => key(r.name) !== expected))
    reasons.push('street unconfirmed');
  if (
    alternative.some((r) => meters(target, r.location) > 10) ||
    meters(...alternative.map((r) => r.location)) > 10
  )
    reasons.push('unstable');
  return {
    gaps,
    added,
    reasons,
    arrivals: alternative.map((r) => r.name),
    turns: alternative.map((r) => r.turns),
  };
}

export async function evaluate(c, api) {
  const result = baseline(c);
  if (result.status !== 'different') return result;
  try {
    const hits = (await api.nearby(c.pin))
      .filter((d) => key(d.name) === key(c.street))
      .sort((a, b) => meters(c.pin, a.location) - meters(c.pin, b.location));
    result.samples = hits.length;
    if (!hits.length) return { ...result, outcome: 'no nearby sample' };
    const target = hits[0].location;
    const base = [],
      alternative = [];
    for (const o of c.origins) {
      base.push(await api.route(o, c.pin));
      alternative.push(await api.route(o, target));
    }
    const detail = checks(c, base, alternative, target);
    return { ...result, ...detail, outcome: detail.reasons.length ? 'review' : 'candidate' };
  } catch {
    return { ...result, outcome: 'unavailable' };
  }
}

export function live() {
  let nextMatrix = 0,
    nextRoute = 0;
  return {
    async nearby(pin) {
      await sleep(Math.max(0, nextMatrix - Date.now()));
      nextMatrix = Date.now() + 1100;
      return nearby(pin);
    },
    async route(o, p) {
      await sleep(Math.max(0, nextRoute - Date.now()));
      nextRoute = Date.now() + 225;
      return route(o, p);
    },
  };
}

if (import.meta.main) {
  const cases = JSON.parse(readFileSync(0, 'utf8'));
  if (
    !Array.isArray(cases) ||
    !cases.length ||
    cases.length > 250 ||
    new Set(cases.map((c) => c.id)).size !== cases.length
  )
    throw Error('Supply 1–250 distinct cases');
  const api = live();
  const rows = cases.map(baseline);
  if (process.argv[2] === '--live') {
    if (!process.env.EXPO_PUBLIC_MAPBOX_TOKEN) throw Error('Mapbox token required');
    for (const [i, c] of cases.entries()) rows[i] = await evaluate(c, api);
  }
  if (rows.some((r) => r.outcome === 'unavailable')) process.exitCode = 1;
  console.log(JSON.stringify(rows));
}
