// Mac-only experiment. Run with Node 24 from the repo root:
// node --env-file=.env tests/arrival-lab/compare.mjs --live < cases.json
// Input is a JSON array of {address:"number street, city, ST ZIP", origin:[lng,lat]}.
// Optional pin:[lng,lat] bypasses address search. Use approved test data only.
// Up to six Mapbox requests per case. No writes, saved stop reads or guidance.
import { readFileSync } from 'node:fs';
import { normalizeStreet } from '../../supabase/functions/_shared/address-identity.ts';

export const point = p => Array.isArray(p) && p.length === 2 &&
  p.every((v,i) => Number.isFinite(v) && Math.abs(v) <= (i ? 90 : 180));
export function meters(a,b) {
  const rad = Math.PI / 180;
  return Math.hypot((a[0]-b[0])*111195*Math.cos(rad*(a[1]+b[1])/2), (a[1]-b[1])*111195);
}
export const road = name => normalizeStreet('1 ' + (name || '')).slice(2);

async function get(path, params) {
  const url = new URL(path, 'https://api.mapbox.com');
  url.search = new URLSearchParams({...params, access_token:process.env.EXPO_PUBLIC_MAPBOX_TOKEN});
  const response = await fetch(url,{signal:AbortSignal.timeout(10000),redirect:'error'});
  if (!response.ok) throw Error('Mapbox HTTP ' + response.status);
  return response.json();
}
async function search(q, types, proximity) {
  const data = await get('/search/searchbox/v1/forward', {
    q, types, country:'US', language:'en', limit:'5', proximity:proximity.join(','),
  });
  return data.features.filter(f => f.properties.feature_type === types && point(f.geometry.coordinates));
}
export async function route(origin, target) {
  const data = await get('/directions/v5/mapbox/driving-traffic/'+origin.join(',')+';'+target.join(','), {
    steps:'true', alternatives:'true', overview:'false', language:'en',
  });
  const last = data.waypoints?.at(-1);
  const steps = data.routes?.[0]?.legs?.[0]?.steps;
  if (!point(last?.location) || !steps?.length) throw Error('No route');
  return {name:last.name, location:last.location, turns:steps.slice(-4,-1).map(s=>s.name),
    driveM:data.routes[0].distance, approach:steps.slice(-6,-1).map(s=>s.name),
    finalMiles:Math.round(steps.at(-2)?.distance/1609.344*100)/100};
}

export async function compare({address,origin,pin}, api={search,route}) {
  const [line,...locality] = address.split(',').map(s=>s.trim());
  const street = line.replace(/^\d+[a-z]?\s+/i,'');
  if (!point(origin) || !street || street === line || !locality.length) throw Error('Check input');
  if (!pin) {
    const matches = (await api.search(address,'address',origin)).filter(f =>
      normalizeStreet(f.properties.name) === normalizeStreet(line) &&
      (!address.match(/\b\d{5}\b/) || f.properties.context?.postcode?.name === address.match(/\b\d{5}\b/)[0]));
    if (matches.length !== 1) return {status:'Check address match'};
    pin = matches[0].geometry.coordinates;
  }
  if (!point(pin)) throw Error('Check pin');
  const current = await api.route(origin,pin);
  const gap = meters(pin,current.location);
  const baseline = {current:current.name || 'Unnamed road', gapM:Math.round(gap), status:'Keep original'};
  // Experimental thresholds for comparison only. Long driveways, side streets
  // and docks may legitimately use another road. Never assume truck access.
  if (gap < 100 || road(current.name) === road(street)) return baseline;
  try {
    const streets = (await api.search([street,...locality].join(', '),'street',pin))
      .filter(f=>road(f.properties.name) === road(street) && meters(pin,f.geometry.coordinates)<2000);
    if (streets.length !== 1) return {...baseline,status:'No unique nearby street'};
    const center = streets[0].geometry.coordinates;
    // Probe two points between the property and the named street. Only flag
    // a repeatable endpoint if routing back to it also reaches the same road.
    const results = [];
    for (const fraction of [0.5,0.65]) {
      const probe = pin.map((v,i)=>v+(center[i]-v)*fraction);
      const result = await api.route(origin,probe);
      if (road(result.name)!==road(street) || meters(pin,result.location)>gap+75)
        return {...baseline,status:'No comparable approach'};
      results.push(result);
    }
    if (meters(results[0].location,results[1].location)>25) return {...baseline,status:'Uncertain endpoint'};
    const check = await api.route(origin,results[0].location);
    if (road(check.name)!==road(street) || meters(check.location,results[0].location)>10)
      return {...baseline,status:'Unstable approach'};
    return {...baseline,status:'Compare only', alternative:check.name, gapAlternativeM:Math.round(meters(pin,check.location)),
      turns:check.turns, finalMiles:check.finalMiles};
  } catch {
    return {...baseline,status:'Comparison unavailable'};
  }
}

if (import.meta.main) {
  if (process.argv[2]!=='--live' || !process.env.EXPO_PUBLIC_MAPBOX_TOKEN)
    throw Error('Live test requires --live and the public Mapbox token');
  const cases = JSON.parse(readFileSync(0,'utf8'));
  if (!Array.isArray(cases) || !cases.length || cases.length>50) throw Error('Supply 1–50 test cases');
  for (const [i, item] of cases.entries()) {
    try { console.log(JSON.stringify({case:i+1,...await compare(item)})); }
    catch { console.log(JSON.stringify({case:i+1,status:'Check input or provider'})); process.exitCode=1; }
  }
}
