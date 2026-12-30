const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),path=require('node:path');
const cache={};function load(file){if(cache[file])return cache[file];const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports,require:n=>load(path.resolve(path.dirname(file),n)+(n.endsWith('.ts')?'':'.ts')),URL,Error,Set});return cache[file]=exports;}
const {geocodeManifestAddress}=load(process.cwd()+'/supabase/functions/extract-mobile-manifest/geocoding.ts');
const input={street:'120 N Example St',city:'Postal Town',state:'CO',postalCode:'80000'};
function feature(extra={}){return {properties:{mapbox_id:'a',feature_type:'address',name:'120 North Example Street',full_address:'120 North Example Street, Postal Town, Colorado 80000, United States',coordinates:{latitude:39,longitude:-108,accuracy:'rooftop'},context:{address:{name:'120 North Example Street'},place:{name:'Postal Town'},postcode:{name:'80000'},region:{region_code:'CO'},country:{country_code:'US'}},match_code:{address_number:'matched',street:'matched',place:'matched',postcode:'matched',region:'matched',country:'matched',confidence:'exact'},...extra}}}
function area(lat=39,lng=-108){return feature({feature_type:'postcode',name:'80000',coordinates:{latitude:lat,longitude:lng},context:{postcode:{name:'80000'},region:{region_code:'CO'},country:{country_code:'US'}}})}
async function run(a,reply,extra={}){let requests=0,reservations=0;const urls=[];const result=await geocodeManifestAddress(a,{token:'test-only',signal:new AbortController().signal,reserve:async()=>{reservations++;return true},fetch:async url=>{requests++;urls.push(url);return Response.json({features:reply(url,requests)})},...extra});return {result,requests,reservations,urls}}
test('omitted street suffix matches one verified address without weakening house number',async()=>{
 const c=feature();c.properties.match_code.street='unmatched';c.properties.match_code.confidence='high';
 const r=await run({...input,street:'120 N Example'},()=>[c]);assert.equal(r.result.precise,false);assert.equal(r.result.candidates.length,1);assert.equal(r.result.autoCandidateId,null);assert.equal(r.requests,1);assert.equal(r.urls[0].searchParams.get('country'),'US');assert.equal(r.urls[0].searchParams.get('permanent'),'true');
});
test('mailing-town mismatch with matching ZIP requires confirmation at a parcel',async()=>{
 const c=feature();c.properties.match_code.place='unmatched';c.properties.coordinates.accuracy='parcel';c.properties.context.place.name='Municipal Town';
 const r=await run(input,()=>[c]);assert.equal(r.result.precise,false);assert.equal(r.result.candidates.length,1);assert.equal(r.result.autoCandidateId,null);assert.equal(r.result.candidates[0].localityVerified,true);
});
test('different mailing town and ZIP require a same-region postal area within 25 km',async()=>{
 const c=feature();Object.assign(c.properties.match_code,{place:'unmatched',postcode:'unmatched',confidence:'medium'});c.properties.context.place.name='Neighbor';c.properties.context.postcode.name='80001';
 const r=await run(input,url=>url.searchParams.get('types')==='postcode'?[area(39.1,-108)]:[c]);assert.equal(r.result.precise,false);assert.equal(r.result.autoCandidateId,null);assert.equal(r.result.candidates.length,1);assert.equal(r.result.candidates[0].localityReviewRequired,true);assert.equal(r.requests,2);
 const far=await run(input,url=>url.searchParams.get('types')==='postcode'?[area(40,-108)]:[c]);assert.equal(far.result.precise,false);assert.equal(far.result.candidates.length,0);
});
test('missing direction and unknown unit retry stays bounded to supplied postal area',async()=>{
 const c=feature();c.properties.context.address.name='120 Example Street';
 const r=await run({...input,street:'120 S Example St Unit 2'},url=>url.searchParams.get('types')==='postcode'?[area()]:url.searchParams.has('q')?[c]:[]);
 assert.equal(r.result.precise,false);assert.equal(r.result.candidates.length,1);assert.equal(r.result.autoCandidateId,null);assert.equal(r.requests,3);assert.equal(r.reservations,3);assert.ok(r.urls[2].searchParams.get('bbox'));assert.ok(r.urls[2].searchParams.get('proximity'));assert.match(r.urls[2].searchParams.get('q'),/^120 example st,/);
});
test('wrong house, explicit opposite direction/type/unit, state and country never become candidates',async()=>{
 for(const change of [c=>c.context.address.name='121 N Example St',c=>c.context.address.name='120 S Example St',c=>c.context.address.name='120 N Example Rd',c=>{c.context.secondary_address={identifier:'3'}},c=>{c.context.region.region_code='UT';c.match_code.region='unmatched'},c=>c.context.country.country_code='UY']){
  const c=feature();change(c.properties);const a={...input,street:'120 N Example St Unit 2'};const r=await run(a,url=>url.searchParams.get('types')==='postcode'?[area()]:[c]);assert.equal(r.result.candidates.length,0);
 }
});
test('multiple precise entrances are reviewable; interpolated points are not automatically selected',async()=>{
 const a=feature(),b=feature();b.properties.mapbox_id='b';b.properties.coordinates.latitude=39.01;
 const r=await run(input,()=>[a,b]);assert.equal(r.result.precise,false);assert.equal(r.result.candidates.length,2);
 const c=feature();c.properties.coordinates.accuracy='interpolated';const approximate=await run(input,()=>[c]);assert.equal(approximate.result.precise,false);assert.equal(approximate.result.candidates.length,1);
});
test('Fifth and 5th Road match for review without accepting a different street', async () => {
  const candidate = feature({
    name: '27646 5th Road',
    coordinates: { latitude: 39, longitude: -108, accuracy: 'interpolated' },
  });
  candidate.properties.context.address.name = candidate.properties.name;
  const result = await run({ ...input, street: '27646 Fifth Road' }, () => [candidate]);
  assert.equal(result.result.candidates.length, 1);
  assert.equal(result.result.autoCandidateId, null);

  for (const street of ['27646 Sixth Road', '27646 Fifth Avenue', '27647 Fifth Road']) {
    const mismatch = await run({ ...input, street }, () => [candidate]);
    assert.equal(mismatch.result.candidates.length, 0);
  }
});
test('every fallback reserves quota; exhaustion and cancellation stop provider requests',async()=>{
 let calls=0,reserves=0;await assert.rejects(()=>geocodeManifestAddress(input,{token:'test',signal:new AbortController().signal,reserve:async()=>++reserves===1,fetch:async()=>{calls++;return Response.json({features:[]})}}),/geocode_quota/);assert.equal(calls,1);
 const controller=new AbortController();controller.abort();await assert.rejects(()=>geocodeManifestAddress(input,{token:'test',signal:controller.signal,reserve:async()=>true,fetch:async()=>{throw Error('must not call')}}),/aborted/);
});
test('a .00 road label matches its compact number and keeps the locality review', async () => {
  const candidate = feature({ name: '35952 3900 Road' });
  candidate.properties.context.address.name = candidate.properties.name;
  candidate.properties.context.place.name = 'Neighbor';
  candidate.properties.context.postcode.name = '80001';
  Object.assign(candidate.properties.match_code, { place: 'unmatched', postcode: 'unmatched' });
  const reply = url => url.searchParams.get('types') === 'postcode' ? [area()] : [candidate];
  const result = await run({ ...input, street: '35952 39.00 Rd' }, reply);
  assert.equal(result.result.candidates.length, 1);
  assert.equal(result.result.candidates[0].localityReviewRequired, true);
  assert.equal(result.result.autoCandidateId, null);

  for (const street of ['35952 39.25 Rd', '35952 3901 Rd', '35953 39.00 Rd']) {
    const mismatch = await run({ ...input, street }, reply);
    assert.equal(mismatch.result.candidates.length, 0);
  }
});
test('state codes disambiguate country even when postal code is omitted',async()=>{
 const r=await run({...input,postalCode:''},()=>[feature()]);assert.equal(r.urls[0].searchParams.get('country'),'US');
});

test('numbered highway aliases use the expanded lookup for any supported state and route number', async () => {
  for (const [region, alias, expanded] of [
    ['CO', '120 CO-145', '120 Colorado Highway 145'],
    ['CO', '120 SH-62', '120 Colorado Highway 62'],
    ['CO', '120 Hwy 62', '120 Colorado Highway 62'],
    ['CO', '120 CO 62', '120 Colorado Highway 62'],
    ['UT', '120 SR 24', '120 Utah Highway 24'],
    ['CO', '120 US-50', '120 US Highway 50'],
    ['CO', '120 I-70', '120 Interstate 70'],
    ['CO', '120 CR-10', '120 County Road 10'],
  ]) {
    const candidate = feature({ name: expanded });
    candidate.properties.context.address.name = expanded;
    candidate.properties.context.region.region_code = region;
    const result = await run({ ...input, state: region, street: alias }, url =>
      url.searchParams.get('address_line1') === expanded ? [candidate] : []);
    assert.equal(result.requests, 2, alias);
    assert.equal(result.reservations, 2, alias);
    assert.equal(result.result.precise, true, alias);
    assert.equal(result.result.candidates[0].street, alias, alias);
  }
});

test('numbered highway aliases keep house, route family, number, direction and unit checks', async () => {
  for (const street of [
    '121 Colorado Highway 62 N Unit 2', '120 US Highway 62 N Unit 2',
    '120 County Road 62 N Unit 2', '120 Colorado Highway 63 N Unit 2',
    '120 Colorado Highway 62 S Unit 2', '120 Colorado Highway 62 N Unit 3',
    '120 Utah Highway 62 N Unit 2',
  ]) {
    const candidate = feature({ name: street });
    candidate.properties.context.address.name = street;
    const result = await run({ ...input, street: '120 SH-62 N Unit 2' }, () => [candidate]);
    assert.equal(result.result.candidates.length, 0, street);
  }
});

test('numbered street variants are retried after cleaning office punctuation', async () => {
 const c=feature({name:'120 Third Avenue',full_address:'120 Third Avenue, Postal Town, CO 80000'});
 c.properties.context.address.name='120 Third Avenue';
 const r=await run({...input,street:'120 3rd Ave,, OFC'},url=>url.searchParams.get('address_line1')==='120 third Ave'?[c]:[]);
 assert.equal(r.urls[0].searchParams.get('address_line1'),'120 3rd Ave');
 assert.equal(r.requests,2);
 assert.equal(r.result.candidates.length,1);
 assert.equal(r.result.precise,true);
});

test('a close map street typo can be chosen and is not auto-applied', async () => {
 const c=feature();
 const r=await run({...input,street:'120 N Exampel St'},()=>[c]);
 assert.equal(r.result.candidates.length,1);
 assert.equal(r.result.precise,false);
});

test('Pacific Avenue is offered for Pacific Street only at the same house and locality', async () => {
  const input = { street: '651 W PACIFIC ST', city: 'Telluride', state: 'CO', postalCode: '81435' };
  const candidate = feature({
    full_address: '651 West Pacific Avenue, Telluride, Colorado 81435, United States',
  });
  candidate.properties.context.address.name = '651 West Pacific Avenue';
  const runCorrection = () => run(input, url =>
    url.searchParams.get('types') === 'postcode' ? [] :
      url.searchParams.get('address_line1') === '651 w pacific ave' ? [candidate] : []);
  const result = await runCorrection();
  assert.equal(result.result.candidates[0]?.address, candidate.properties.full_address);
  assert.equal(result.result.autoCandidateId, null);
  assert.equal(result.reservations, result.requests);

  for (const address of ['651 East Pacific Avenue', '653 West Pacific Avenue', '651 West Pacific Drive']) {
    candidate.properties.context.address.name = address;
    assert.equal((await runCorrection()).result.candidates.length, 0);
  }
  candidate.properties.context.address.name = '651 West Pacific Avenue';
  candidate.properties.match_code.postcode = 'unmatched';
  assert.equal((await runCorrection()).result.candidates.length, 0);
});

test('Scarlet Drive returns Scarlet Street for review only at the correct building', async () => {
  for (const house of ['726', '722']) {
    const stop = { street: house + ' SCARLET DR', city: 'GRAND JUNCTION', state: 'CO',
      postalCode: house === '722' ? '81505-9429' : '81505' };
    const street = house + ' Scarlet Street';
    const f = feature({ name: street, full_address: street + ', Grand Junction, Colorado 81505, United States' });
    const p = f.properties;
    p.context.address.name = street;
    p.context.place.name = 'Grand Junction';
    p.context.postcode.name = '81505';
    Object.assign(p.match_code, { confidence:'high', street:'unmatched' });
    const lookup = () => run(stop, url => url.searchParams.get('types') === 'postcode' ? [] : [f]);
    const {result} = await lookup();
    assert.equal(result.candidates.length, 1);
    assert.equal(result.candidates[0].address, p.full_address);
    assert.equal(result.candidates[0].street, stop.street);
    assert.equal(result.precise, false);
    assert.equal(result.autoCandidateId, null);
    for (const field of ['address_number', 'place', 'postcode']) {
      p.match_code[field] = 'unmatched';
      assert.equal((await lookup()).result.candidates.length, 0);
      p.match_code[field] = 'matched';
    }
    p.context.address.name = (house === '726' ? '722' : '726') + ' Scarlet Street';
    assert.equal((await lookup()).result.candidates.length, 0);
  }
});

test('manifest recovers a street-type suggestion after an empty direct lookup', async () => {
  const stop = {...input, street:'726 Scarlet Dr'};
  const f = feature({name:'726 Scarlet Street',full_address:'726 Scarlet Street, Postal Town, CO 80000'});
  f.properties.context.address.name = f.properties.name;
  const {result,requests,reservations} = await run(stop, url =>
    url.searchParams.get('address_line1') === '726 scarlet' ? [f] : []);
  assert.equal(requests, reservations);
  assert.equal(result.candidates.length, 1);
  assert.equal(result.autoCandidateId, null);
});

test('omitted type preserves Ridge as part of the street and requires strong evidence',async()=>{
 const a={...input,street:'120 Elk Ridge Rd'};
 const point=feature({name:'120 Elk Ridge'});
 point.properties.context.address.name=point.properties.name;
 assert.equal((await run(a,()=>[point])).result.precise,true);
 for(const edit of [p=>p.match_code.confidence='medium',p=>p.context.postcode.name='80001',
   p=>p.coordinates.accuracy='interpolated',p=>p.context.place.name='Other Town',
   p=>p.match_code.street='unmatched',p=>p.context.address.name='120 Elk Ridge Unit 2']){
   const c=structuredClone(point);edit(c.properties);
   assert.equal((await run(a,()=>[c])).result.autoCandidateId,null);
 }
});

test('generic highway can resolve a single US route but competing systems require a choice',async()=>{
 const a={...input,street:'120 Highway 550'};
 function route(label,id){
   const c=feature({mapbox_id:id,name:'120 '+label+' 550'});
   c.properties.context.address.name=c.properties.name;
   return c;
 }
 const us=route('US Route','us'),state=route('Colorado Highway','state');
 assert.equal((await run(a,()=>[us])).result.precise,true);
 for (const pair of [[us,state],[state,us]]) {
   const r=await run(a,()=>pair);
   assert.equal(r.result.candidates.length,2);
   assert.equal(r.result.autoCandidateId,null);
 }
 const r=await run({...a,street:'120 CO 550'},()=>[us]);
 assert.equal(r.result.candidates.length,0);
});

function badger(street) {
  const f = feature({ mapbox_id: street, name: street, full_address: street + ', Ridgway, CO 81432' });
  Object.assign(f.properties.context, {
    address: { name: street }, place: { name: 'Ridgway' }, postcode: { name: '81432' },
  });
  return f;
}
const delivery = { street: '556 BADGER TRL S', city: 'Ridgway', state: 'CO', postalCode: '81432' };
for (const [direction, opposite] of [['N','S'], ['S','N'], ['E','W'], ['W','E'],
  ['NE','SW'], ['SW','NE'], ['NW','SE'], ['SE','NW']]) {
  for (const trailing of [true, false]) {
    const line = d => trailing ? '556 Badger Trl ' + d : '556 ' + d + ' Badger Trl';
    test('directional retry keeps only ' + line(direction), async () => {
      const correct = line(direction);
      const other = badger(line(opposite));
      const { result, urls, reservations } = await run({ ...delivery, street: correct }, url => {
        if (url.searchParams.has('q')) return [other, badger(correct), badger(correct.replace('556','557'))];
        return url.searchParams.has('address_line1') ? [other] : [];
      });
      assert.equal(urls[2].searchParams.get('q'), '556 badger trl, Ridgway, CO, 81432');
      assert.equal(reservations, 3);
      assert.equal(result.candidates.length, 1);
      assert.equal(result.candidates[0].street, correct);
      assert.equal(result.autoCandidateId, 'geocode:' + correct);
    });
  }
}
test('South never resolves to North alone, even on retry', async () => {
  const { result } = await run(delivery, () => [badger('556 Badger Trail North')]);
  assert.equal(result.candidates.length, 0);
  assert.equal(result.autoCandidateId, null);
});
test('exact South skips retries and conflicting suites stay excluded', async () => {
  const matched = await run(delivery, () => [badger('556 Badger Trail South')]);
  assert.equal(matched.requests, 1);
  assert.ok(matched.result.precise);
  const suite = await run({ ...delivery, street: '556 Badger Trail South Unit 3' },
    url => url.searchParams.has('q') ? [badger('556 Badger Trl S Unit 4')] : []);
  assert.equal(suite.result.candidates.length, 0);
});

test('relocated direction needs review, never merges different houses, road types or suites', async () => {
  for (const [street, expected] of [
    ['556 South Badger Trail', 1], ['556 N Badger Trail', 0], ['557 S Badger Trail', 0],
    ['556 S Badger Road', 0], ['556 S Badger Trl Unit 4', 0],
  ]) {
    const {result} = await run(delivery, () => [badger(street)]);
    assert.equal(result.candidates.length, expected, street);
    assert.equal(result.autoCandidateId, null);
  }
});
test('no direction on the manifest offers both directions even when there is only one strong pin', async () => {
  for (const choices of [['N'], ['N','S']]) {
    const {result} = await run({...delivery,street:'556 Badger Trail'}, () =>
      choices.map(d => badger('556 ' + d + ' Badger Trl')));
    assert.equal(result.candidates.length, choices.length);
    assert.equal(result.precise, false);
  }
});

test('a last free-text search can recover an address for review only', async () => {
  const street = '556 Cedar Lane', stop = {...delivery,street};
  const {result,urls,reservations} = await run(stop, url =>
    url.searchParams.get('q') === '556 Cedar Lane, Ridgway, CO, 81432' ? [badger(street)] : []);
  assert.equal(urls.filter(url => url.searchParams.has('q')).length, 1);
  assert.equal(urls.length, reservations);
  assert.equal(result.candidates.length, 1);
  assert.equal(result.autoCandidateId, null);
});

test('unverified numbers require a literal local address, never an explicit conflict', async () => {
  for (const status of [undefined, 'inferred']) {
    const c = badger('556 S Badger Trl');
    const p = c.properties;
    p.match_code.address_number = status;
    const {result} = await run(delivery, () => [c]);
    assert.equal(result.candidates[0].numberReviewRequired,true);
    assert.equal(result.autoCandidateId,null);
    for (const edit of [v=>v.match_code.address_number='unmatched',v=>v.context.address.name='557 S Badger Trl',
      v=>v.full_address='557 S Badger Trl, Ridgway, CO 81432',v=>v.context.place.name='Other',
      v=>v.context.postcode.name='81431',v=>v.context.secondary_address={identifier:'B'}]) {
      const copy = structuredClone(c);
      edit(copy.properties);
      assert.equal((await run(delivery, () => [copy])).result.candidates.length,0);
    }
  }
});

test('an optional retry failure preserves the bare street for review', async () => {
  const {result} = await run(delivery, url => {
    if (url.searchParams.has('q')) throw Error('offline');
    return [badger('556 Badger Trl')];
  });
  assert.equal(result.candidates[0].street,'556 Badger Trl');
  assert.equal(result.autoCandidateId,null);
});

test('local labels can recover an interpolated suffix change or missing town signals for review', async () => {
  const stop = {...delivery,street:'556 Cedar Lane'};
  const other = badger('556 Cedar Drive');
  other.properties.coordinates.accuracy = 'interpolated';
  const same = badger(stop.street);
  Object.assign(same.properties.match_code,{place:'unmatched',postcode:'unmatched'});
  for (const candidate of [other,same]) {
    const {result} = await run(stop,()=>[candidate]);
    assert.equal(result.candidates.length,1);
    assert.equal(result.autoCandidateId,null);
  }
});

const liddell = { street: '160 LIDDELL Dr Unit C1', city: 'Ridgway', state: 'CO', postalCode: '81432' };
function liddellBuilding() {
  const f = feature({ name: '160 Liddell Dr', full_address: '160 Liddell Dr, Ridgway, Colorado 81432, United States' });
  const ctx = f.properties.context;
  ctx.address.name = f.properties.name;
  ctx.place.name = 'Ridgway';
  ctx.postcode.name = '81432';
  return f;
}
test('a single precise building can locate a delivery when the map omits the unit', async () => {
  for (const unit of ['Unit C1', 'Suite 202', 'Apt 5', '#4B']) {
    const { result } = await run({ ...liddell, street: '160 LIDDELL Dr ' + unit }, () => [liddellBuilding()]);
    assert.equal(result.precise, true, unit);
    assert.equal(result.autoCandidateId, result.candidates[0].id);
    assert.equal(result.candidates[0].street, '160 Liddell Dr');
  }
});
test('a missing unit cannot excuse uncertainty, another unit or multiple building pins', async () => {
  for (const change of [
    p => p.context.secondary_address = { identifier: 'C2' },
    p => p.feature_type = 'secondary_address',
    p => p.full_address = '160 Liddell Dr, Unit C2, Ridgway, Colorado 81432, United States',
    p => p.name = '160 Liddell Dr Unit C2',
    p => p.context.region.region_code = 'UT',
    p => p.context.place.name = 'Neighbor',
    p => p.context.postcode.name = '81401',
    p => p.coordinates.accuracy = 'interpolated',
    p => p.match_code.confidence = 'low',
    p => p.match_code.street = 'unmatched',
  ]) {
    const f = liddellBuilding();
    change(f.properties);
    const { result } = await run(liddell, () => [f]);
    assert.equal(result.autoCandidateId, null, String(change));
    assert.equal(result.precise, false);
  }
  const other = liddellBuilding();
  other.properties.mapbox_id = 'other';
  other.properties.coordinates.latitude += 0.001;
  const { result } = await run(liddell, () => [liddellBuilding(), other]);
  assert.equal(result.candidates.length, 2);
  assert.equal(result.autoCandidateId, null);
});
test('a building pin must preserve the direction and highway identity', async () => {
  for (const [requested, mapped, precise] of [
    ['120 N Example St', '120 North Example Street', true],
    ['120 N Example St', '120 Example Street', false],
    ['120 SH-62 N', '120 SH-62 N', true],
    ['120 SH-62 N', '120 SH-62', false],
    ['120 SH-62 N', '120 SH-62 N Unit 3', false],
  ]) {
    const f = feature({ name: mapped, full_address: mapped + ', Postal Town, Colorado 80000, United States' });
    f.properties.context.address.name = mapped;
    const { result } = await run({ ...input, street: requested + ' Unit 2' }, () => [f]);
    assert.equal(result.precise, precise, mapped);
  }
});

test('one precise Chipeta result allows a single town spelling edit with a verified ZIP', async () => {
  for (const city of ['RIDGEWAY', 'Ridgawy', 'Ridgwey', 'Ridway']) {
    const c = badger('555 Chipeta Drive');
    Object.assign(c.properties.match_code, { place: 'unmatched', confidence: 'medium' });
    const { result, requests } = await run({ ...delivery, street: '555 CHIPETA DR', city }, () => [c]);
    assert.equal(result.autoCandidateId, 'geocode:555 Chipeta Drive');
    assert.equal(result.precise, true);
    assert.equal(result.candidates[0].localityReviewRequired, undefined);
    assert.equal(requests, 1);
  }
});

test('town typo cannot override a second discrepancy, weak evidence or competing result', async () => {
  for (const [reason, change] of Object.entries({
    zip: (a,p) => p.context.postcode.name = '81433',
    unverifiedZip: (a,p) => p.match_code.postcode = 'unmatched',
    missingZip: a => a.postalCode = '',
    state: (a,p) => p.context.region.region_code = 'UT',
    town: a => a.city = 'Ridgewood',
    qualifier: a => a.city = 'North Ridgway',
    street: (a,p) => p.match_code.street = 'unmatched',
    unit: a => a.street += ' Unit A',
    number: (a,p) => p.match_code.address_number = 'inferred',
    missingDirection: a => a.street = '555 N Chipeta Dr',
    oppositeDirection: a => a.street = '555 S Chipeta Dr',
    approximate: (a,p) => p.coordinates.accuracy = 'interpolated',
    low: (a,p) => p.match_code.confidence = 'low',
    multiple: () => {},
  })) {
    const a = { ...delivery, street: '555 CHIPETA DR', city: 'RIDGEWAY' };
    const c = badger(reason === 'oppositeDirection' ? '555 N Chipeta Dr' : '555 Chipeta Dr');
    c.properties.match_code.place = 'unmatched';
    change(a,c.properties);
    const other = structuredClone(c);
    other.properties.mapbox_id = 'other';
    other.properties.coordinates.latitude += 0.01;
    const { result } = await run(a, url => url.searchParams.get('types') === 'postcode' ? [] :
      reason === 'multiple' ? [c, other] : [c]);
    assert.equal(result.autoCandidateId, null, reason);
    assert.equal(result.precise, false, reason);
  }
});

test('a town spelling fix is not applied to a fallback search', async () => {
  const c = badger('555 Chipeta Dr');
  c.properties.match_code.place = 'unmatched';
  const { result } = await run({ ...delivery, street: '555 Chipeta Dr', city: 'Ridgeway' },
    (_, attempt) => attempt === 1 ? [] : [c]);
  assert.equal(result.candidates[0].localityReviewRequired, true);
  assert.equal(result.autoCandidateId, null);
});

test('a business loop map result cannot silently switch to the main Interstate', async () => {
  const address = { ...input, street: '2135 I 70 BUSINESS LOOP' };
  for (const name of ['2135 I-70BL', '2135 I-70']) {
    const hit = feature({ name, full_address: name + ', Postal Town, Colorado 80000, United States' });
    hit.properties.context.address.name = name;
    const { result } = await run(address, () => [hit]);
    assert.equal(result.candidates.length, name.endsWith('BL') ? 1 : 0);
  }
});
