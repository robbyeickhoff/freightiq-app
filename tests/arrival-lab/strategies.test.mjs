import test from 'node:test';
import assert from 'node:assert/strict';
import {run,trial,decide,selective,summarize,zoneFirst} from './strategies.mjs';
const origin=[-108,38],pin=[-108,38.1],dz=[-108,38.102];
const item={id:1,street:'Alpha Rd',pin,dz,origins:[origin,[-108,38.2]]};
const sample = async (_,location)=>({location,driveM:100,name:location===pin?'Beta St':'Alpha Road',approach:['Main St','Alpha Road']});
test('both origins share the same candidates across all three scores',async()=>{
  let calls=0;
  const [row]=await run([item],async (...args)=>{calls++;return sample(...args);});
  assert.equal(calls,4);
  for(const r of row.runs){
    assert.equal(r.smart,r.zone);
    assert.equal(r.zone.gap,0);
    assert.equal(r.pin.gap,222);
  }
});
test('missing zone excluded, identical zone reuses route',async()=>{
  let calls=0;
  const request=async (...args)=>{calls++;return sample(...args);};
  const missing=await trial({...item,dz:null},origin,request);
  assert.equal(missing.zone,null);
  assert.equal(missing.pin.gap,null);
  assert.equal(missing.reason,'no zone');
  assert.equal((await trial({...item,dz:pin},origin,request)).reason,'keep close arrival');
  assert.equal(calls,2);
});
test('explicit access requires approach and destination and backing requires review',async()=>{
  const r=await trial({...item,access:['Alpha Rd','Main Street'],backing:true},origin,sample);
  assert.equal(r.smart,r.zone);
  assert.equal(r.review,true);
  assert.equal((await trial({...item,access:['Alpha Rd','Missing St']},origin,sample)).reason,'check approach');
  assert.equal((await trial({...item,access:['Beta St']},origin,sample)).reason,'protect approach');
});
test('do not switch close, remote, unnamed, or large detour endpoints',()=>{
  const a={gap:120,drive:100},b={gap:20,drive:100,matches:true};
  assert.equal(decide({...a,gap:99},b,100),'keep close arrival');
  assert.equal(decide(a,{...b,gap:51},100),'check distance');
  assert.equal(decide(a,{...b,matches:false},100),'check road');
  assert.equal(decide(a,b,351),'check detour');
  assert.equal(decide(a,{...b,drive:601},100),'check detour');
});
test('bad inputs and failed routes cannot be counted as passes',async()=>{
  await assert.rejects(run([item,item],sample));
  await assert.rejects(run([{...item,dz:[null,null]}],sample));
  await assert.rejects(run([item],async()=>{throw Error('offline');}),/offline/);
});
test('aggregate by origin without counting missing zones or masking regressions',async()=>{
  const rows=await run([item,{...item,id:2,dz:null}],sample);
  rows[0].runs[1].smart={gap:250};
  const [one,two]=summarize(rows);
  assert.equal(one.smart.scored,1);
  assert.equal(one.smart.excluded,1);
  assert.equal(one.smart.closer,1);
  assert.equal(one.smart.far,0);
  assert.equal(two.smart.farther,1);
  assert.equal(two.smart.far,1);
});
test('unnamed access needs a common approach, close zone and supporting evidence',()=>{
  const a={lastNamed:'shared rd',gap:153,drive:1000};
  const b={lastNamed:'shared rd',gap:3,drive:900,road:''};
  const c={accessdetail:true};
  assert.equal(selective(c,a,b,152),'try zone');
  assert.equal(selective({},a,b,152),'check road');
  assert.equal(selective(c,a,{...b,lastNamed:'other rd'},152),'check road');
  assert.equal(selective(c,a,{...b,gap:16},152),'check road');
  assert.equal(selective(c,{...a,lastNamed:''},{...b,lastNamed:''},152),'check road');
});
test('cautions, detours and weak gains veto zone even with a street match',()=>{
  const a={gap:110,drive:500};
  const b={matches:true,gap:10,drive:510};
  assert.equal(selective({caution:true},a,b,100),'check restriction');
  assert.equal(selective({},a,b,351),'check detour');
  assert.equal(selective({},a,{...b,drive:1001},100),'check detour');
  assert.equal(selective({},a,{...b,gap:51},100),'check distance');
  assert.equal(selective({},{...a,gap:29},b,20),'keep small gain');
  assert.equal(selective({},{...a,gap:22},{...b,gap:1},21),'keep close arrival');
});
test('two origins must agree before a change, previous rule scored separately',async()=>{
  const [r]=await run([item],async (o,t)=>{
    const s=await sample(o,t);
    return o!==origin && t===dz ? {...s,name:'Other St',approach:['Other St']} : s;
  });
  assert.equal(r.runs[0].previous,r.runs[0].zone);
  assert.ok(r.runs.every(x=>x.smart===x.pin && x.review));
  await assert.rejects(run([{...item,origins:[origin,origin]}],sample));
});
test('250 distinct cases run in order and the size limit precedes routing',async()=>{
  const items=Array.from({length:250},(_,id)=>({...item,id}));
  const rows=await run(items,sample);
  assert.equal(rows.length,250);
  assert.equal(rows[249].id,249);
  assert.equal(summarize(rows)[1].smart.closer,250);
  await assert.rejects(run([...items,{...item,id:251}],sample),/Invalid cases/);
});
test('zone first accepts small gains but protects constraints and matched approach',()=>{
  const a={gap:20,drive:200},b={gap:13,drive:210};
  assert.equal(zoneFirst({},a,b,10),'zone');
  assert.equal(zoneFirst({},a,null,null),'no zone');
  for(const key of ['caution','restricted'])
    assert.equal(zoneFirst({[key]:true},a,b,10),'constraint');
  assert.equal(zoneFirst({},{...a,supports:true},b,10),'protect approach');
  assert.equal(zoneFirst({},{...a,named:true},b,10),'unverified approach');
  assert.equal(zoneFirst({},a,{...b,gap:20},10),'no gain');
  assert.equal(zoneFirst({},{...a,matches:true},{...b,road:'Other'},10),'lost street');
});
test('rejects far zones, detours, big shifts and changed backing approaches',()=>{
  const a={gap:420,drive:500,lastNamed:'main'},b={gap:1,drive:510,lastNamed:'other'};
  assert.equal(zoneFirst({},a,{...b,gap:100},320),'far from zone');
  assert.equal(zoneFirst({},a,b,351),'detour or displacement');
  assert.equal(zoneFirst({},a,{...b,drive:1001},100),'detour or displacement');
  assert.equal(zoneFirst({backing:true},a,b,200),'access changed');
});
test('one veto prevents a switch on either approach',async()=>{
  const [row]=await run([item],async(o,t)=>{
    const r=await sample(o,t);
    return o!==origin && t===dz ? {...r,driveM:1700}:r;
  });
  assert.deepEqual(row.runs.map(r=>r.veto),['other origin veto','detour or displacement']);
  assert.ok(row.runs.every(r=>r.preferred===r.pin && r.inspect));
  assert.equal(summarize([row])[0].preferred.closer,0);
});
