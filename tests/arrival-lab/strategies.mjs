// Mac-only comparison. No production imports of this file.
// node --env-file=.env tests/arrival-lab/strategies.mjs --live < private.json > results.json
// Each case: {id,street,pin,dz|null,origins:[point,point],backing,intel,
// access:[expectedFinalRoad|null,approachRoad?]}. Manually code road evidence
// from Stop Intel. Never include raw notes or send intel to Directions.
// Optional flags: caution (known constraint), directional (approach instruction),
// accessdetail (driveway, receiving or similar). They must come from the case,
// never inferred from the outcome. A zone choice is only a simulation.
import {setTimeout as sleep} from 'node:timers/promises';
import {readFileSync} from 'node:fs';
import {route, meters, road, point} from './compare.mjs';

function evidence(c,r) {
  const [end,via]=c.access ?? [];
  const final=road(r.name);
  const names=r.approach.map(road);
  const matches=!!final && final===road(c.street);
  const named=!!(end||via);
  const supports=named && (!end || final===road(end)) &&
    (!via || names.includes(road(via)) || final===road(via));
  return {matches,named,supports};
}

export function decide(a,b,shift) {
  // Experimental thresholds in metres. Keep uncertain moves for review.
  if(!b) return 'no zone';
  if(a.named && !b.supports && !a.supports) return 'check approach';
  if(a.supports && !b.supports) return 'protect approach';
  if(a.gap<100) return 'keep close arrival';
  if(b.gap>50 || a.gap-b.gap<40) return 'check distance';
  if(shift>350 || b.drive-a.drive>500) return 'check detour';
  if(b.supports || (b.matches && !b.named)) return 'try zone';
  return 'check road';
}

// Keep the original rule above for a paired comparison on identical routes.
export function selective(c,a,b,shift) {
  if(!b) return 'no zone';
  if(c.caution) return 'check restriction';
  if(a.supports && !b.supports) return 'protect approach';
  if(a.named && !b.supports) return 'check approach';
  if(a.gap<25) return 'keep close arrival';
  if(b.gap>50 || a.gap-b.gap<20) return a.gap>=100?'check distance':'keep small gain';
  if(shift>350 || b.drive-a.drive>500) return 'check detour';
  // Road names by themselves do not establish access. Require a shared
  // named approach to accept an unnamed segment, plus a tight zone match.
  const shared=!!a.lastNamed && a.lastNamed===b.lastNamed;
  if(b.supports || b.matches) return 'try zone';
  if(!b.road && b.gap<=15 && shared && (c.accessdetail || c.backing || b.lastNamed===road(c.street)))
    return 'try zone';
  if(b.road && shared && b.gap<=20 && c.accessdetail) return 'try zone';
  return 'check road';
}

// Zone-first experiment. A veto retains the pin for comparison; it does
// not certify either route. The saved responses lack truck clearance data.
export function zoneFirst(c,a,b,shift) {
  if(!b) return 'no zone';
  if(c.caution || c.restricted) return 'constraint';
  if(a.supports && !b.supports) return 'protect approach';
  if(a.named && !b.supports) return 'unverified approach';
  if(b.gap>=100) return 'far from zone';
  if(shift>350 || b.drive-a.drive>500) return 'detour or displacement';
  if(b.gap>=a.gap) return 'no gain';
  if(!b.supports && a.matches && !b.matches && b.road) return 'lost street';
  if(!b.supports && b.lastNamed!==a.lastNamed &&
    (c.directional || (c.backing && !b.road))) return 'access changed';
  return 'zone';
}

export async function trial(c,origin,request=route) {
  if(!point(origin)||!point(c.pin)||(c.dz!=null&&!point(c.dz))) throw Error('Invalid coordinates');
  const a=await request(origin,c.pin);
  const b=!c.dz ? null : meters(c.pin,c.dz)===0 ? a : await request(origin,c.dz);
  function score(r){
    if(!Number.isFinite(r.driveM)) throw Error('Missing distance');
    return {road:r.name||'',lastNamed:road(r.name)||r.approach.map(road).filter(Boolean).at(-1),drive:Math.round(r.driveM),gap:c.dz?Math.round(meters(c.dz,r.location)):null,
      pinGap:Math.round(meters(c.pin,r.location)),...evidence(c,r)};
  }
  const pin=score(a),zone=b?score(b):null;
  const shift=b?Math.round(meters(a.location,b.location)):null;
  const previous=decide(pin,zone,shift)==='try zone'?zone:pin;
  const reason=selective(c,pin,zone,shift);
  const smart=reason==='try zone'?zone:pin;
  const veto=zoneFirst(c,pin,zone,shift);
  const preferred=veto==='zone'?zone:pin;
  const inspect=veto==='zone' ? !!(c.backing || c.directional || !zone.road ||
    zone.road!==pin.road || shift>100) : !['no gain','no zone'].includes(veto);
  return {pin,zone,shift,smart,previous,reason,preferred,veto,inspect,review:reason.startsWith('check') ||
    (smart!==pin && (c.directional || !smart.road)) ||
    (smart!==pin && !!(c.intel||c.backing))};
}

export async function run(cases,request=route) {
  if(!Array.isArray(cases)||!cases.length||cases.length>250||
    new Set(cases.map(c=>c.id)).size!==cases.length||
    cases.some(c=>!Number.isInteger(c.id)||!Array.isArray(c.origins)||c.origins.length!==2||
      !c.origins.every(point)||meters(...c.origins)===0||!point(c.pin)||(c.dz!=null&&!point(c.dz)))) throw Error('Invalid cases');
  const results=[];
  for(const c of cases) {
    const runs=[];
    for(const origin of c.origins) runs.push(await trial(c,origin,request));
    // A change must hold for both origins. Disagreement goes to review.
    if(runs.some(x=>x.smart!==x.pin) && runs.some(x=>x.smart===x.pin)){
      for(const r of runs){
        r.smart=r.pin;
        r.reason='check inconsistent approach';
        r.review=true;
      }
    }
    // Require both origins to pass the vetoes independently.
    if(runs.some(r=>r.veto==='zone') && runs.some(r=>r.veto!=='zone')){
      for(const r of runs){
        if(r.veto==='zone') r.veto='other origin veto';
        r.preferred=r.pin;
        r.inspect=true;
      }
    }
    results.push({id:c.id,runs});
  }
  return results;
}

if(import.meta.main){
  if(process.argv[2]!=='--live'||!process.env.EXPO_PUBLIC_MAPBOX_TOKEN) throw Error('Requires --live and a Mapbox token');
  let last=0;
  const results=await run(JSON.parse(readFileSync(0,'utf8')),async (o,p)=>{
    await sleep(Math.max(0,last+225-Date.now()));
    last=Date.now();
    return route(o,p);
  });
  console.log(JSON.stringify({summary:summarize(results),results}));
}

// Evaluate on a common denominator. Gap is a proxy, never proof of access.
export function summarize(results) {
  return [0,1].map(i=>{
    const rows=results.map(x=>x.runs[i]).filter(x=>x.zone);
    return Object.fromEntries(['pin','zone','previous','smart','preferred'].map(key=>{
      const gaps=rows.map(x=>x[key].gap);
      return [key,{
        scored:rows.length,excluded:results.length-rows.length,
        meanM:rows.length?gaps.reduce((a,b)=>a+b,0)/rows.length:null,
        far:gaps.filter(g=>g>=100).length,
        closer:rows.filter(x=>x[key].gap<x.pin.gap).length,
        farther:rows.filter(x=>x[key].gap>x.pin.gap).length,
        lostRoadMatches:rows.filter(x=>x.pin.supports&&!x[key].supports).length,
      }];
    }));
  });
}
