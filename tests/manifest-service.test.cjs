const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),path=require('node:path');
function service(geocodeResult, savedLookupError){let saved=[],rows=[],geocodes=0,fail=false;const reads=[],cache={};const point={id:'provider',name:'Delivery',address:'300 Denny Ct, Montrose, CO 81401',lat:38.48,lng:-107.87,freightIqStop:false};
 function load(file){if(cache[file])return cache[file];const exports={};const req=name=>{
  if(file.endsWith('/manifest-service.ts')&&name==='./supabase')return {supabase:{functions:{invoke:async(_name,{body,signal})=>{if(signal.aborted)throw Error('aborted');if(body.action==='saved_stops')return savedLookupError ? {error:{context:new Response(JSON.stringify({error:savedLookupError}),{status:400})}} : {data:{candidates:typeof saved==="function"?saved(body.address):saved}};if(body.action!=='geocode')throw Error('Unexpected photo/access request');geocodes++;if(geocodeResult instanceof Error)throw geocodeResult;return {data:geocodeResult ?? {candidates:[point],precise:true,autoCandidateId:point.id}}}}}};
  if(name==='./freightiq-stop-reads')return {readGuardedFreightIq:async(op,args,signal)=>{reads.push({op,args,signal});if(fail||signal.aborted)throw Error('read failed');return typeof rows==='function'?rows(op,args):rows;}};
  if(file.endsWith('/manifest-service.ts')&&name==='./manifest-storage')return {manifestPhotoData:()=>{throw Error('Photo must not be read')}};
  return name.startsWith('.')?load(path.resolve(path.dirname(file),name)+'.ts'):require(name);
 };vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports,require:req,__DEV__:true,process,Response,Date,Set,Map,Error});return cache[file]=exports;}
 const out=load(path.resolve('utils/manifest-service.ts'));const stop={id:'manifest:a:1',name:'Black Dog Equipment',street:'300 Denny Ct',city:'Montrose',state:'CO',postalCode:'81401',shipments:[{sourcePhotoId:'a',sourceRecordIndex:1,consigneeReviewState:'confident',addressReviewState:'confident'}],reviewed:false,excluded:false,candidates:[]};
 return {out,intake:load(path.resolve("utils/manifest-intake.ts")),stop,point,reads,setSaved:v=>saved=v,setRows:v=>rows=v,setFailure:()=>fail=true,geocodes:()=>geocodes};
}
test('refresh discovers newly saved Black Dog, preserving draft evidence without geocoding or rereading photos',async()=>{
 const t=service(),signal=new AbortController().signal;const located=await t.out.resolveManifestStop(t.stop,signal);assert.equal(located.resolution.freightIqStop,false);assert.equal(t.geocodes(),1);
 t.setRows([{id:'black-dog',name:'Black Dog Equipment',address:t.point.address,lat:t.point.lat,lng:t.point.lng,city:'Montrose',state_code:'CO'}]);const refreshed=await t.out.resolveManifestStop(located,signal);
 assert.equal(refreshed.resolution.id,'black-dog');assert.equal(refreshed.resolution.freightIqStop,true);assert.equal(refreshed.shipments,located.shipments);assert.equal(refreshed.street,located.street);assert.equal(t.geocodes(),1);assert.ok(t.reads.every(r=>r.signal===signal));assert.ok(t.reads.some(r=>r.op==='route_stops'));
});
test('refresh keeps an existing selected private location when no saved delivery exists and does not mutate on failure',async()=>{
 const t=service(),signal=new AbortController().signal;const located=await t.out.resolveManifestStop(t.stop,signal);const before=JSON.stringify(located);const refreshed=await t.out.resolveManifestStop(located,signal);assert.equal(refreshed.resolution.id,located.resolution.id);assert.equal(t.geocodes(),1);t.setFailure();await assert.rejects(t.out.resolveManifestStop(located,signal));assert.equal(JSON.stringify(located),before);
});
test('live refresh clears a saved wrong tenant for explicit selection and searches names without unit/suffix dependence',async()=>{
 const t=service(),signal=new AbortController().signal;const a={id:'artistic',name:'Artistic Systems CO',address:'152 Society Dr A, Telluride, CO 81435',lat:37.93,lng:-107.84,city:'Telluride',state_code:'CO'};
 const b={...a,id:'distilling',name:'Telluride Distilling Company',address:'152 Society Dr Unit B, Telluride, CO 81435'};t.setRows([b,a]);const s={...t.stop,name:'ARTISTIC SYSTEMS LLC',street:'152 Society Dr',city:'Telluride',postalCode:'81435',resolution:{...b,freightIqStop:true}};
 const r=await t.out.resolveManifestStop(s,signal);assert.equal(r.resolution,undefined);assert.ok(r.candidates.some(c=>c.id==='artistic'));const confirmed=await t.out.resolveManifestStop({...r,confirmedSavedStop:{id:a.id,name:a.name,address:a.address}},signal);assert.equal(confirmed.resolution.id,'artistic');assert.equal(t.geocodes(),0);assert.ok(t.reads.some(r=>r.args.p_search_text==='152 society'));
});
test('service retains incomplete or null saved addresses for business/location matching',async()=>{
 for(const address of ['Montrose, CO 81401',null]){
  const t=service(),signal=new AbortController().signal;t.setRows([{id:'legacy',name:t.stop.name,address,lat:t.point.lat,lng:t.point.lng,city:'Montrose',state_code:'CO'}]);const r=await t.out.resolveManifestStop(t.stop,signal);assert.equal(r.resolution?.id,'legacy');
 }
});

test('name discovery removes legal suffixes so an incomplete saved stop is actually fetched',async()=>{
 const t=service(),signal=new AbortController().signal;
 const saved={id:'element',name:'Element 52',address:'Montrose, CO 81401',lat:t.point.lat,lng:t.point.lng,city:'Montrose',state_code:'CO'};
 t.setRows((op,args)=>op==='route_stops'||args.p_search_text==='element 52'?[saved]:[]);
 const r=await t.out.resolveManifestStop({...t.stop,name:'ELEMENT 52, LLC'},signal);
 assert.equal(r.resolution?.id,'element');assert.ok(t.reads.some(r=>r.args.p_search_text==='element 52'));
});

test('precise geocoding cannot bypass a nearby saved postal-conflict confirmation; Recheck preserves the confirmed choice',async()=>{
 const t=service(),signal=new AbortController().signal;
 Object.assign(t.point,{name:'6515 County Rd 60M',address:'6515 County Rd 60M, Placerville, CO 81430',lat:37.916925,lng:-107.955355});
 const saved={id:'silver-pick',name:'Residential Remodel Silver Pick Rd',address:'6515 County Road 60m, Telluride, Colorado 81435, United States',lat:t.point.lat,lng:t.point.lng,city:'Telluride',state_code:'CO'};
 t.setRows([saved]);const stop={...t.stop,name:'MEREDITH BAGBY',street:'6515 COUNTY RD 60M',city:'PLACERVILLE',postalCode:'81430'};
 const pending=await t.out.resolveManifestStop(stop,signal);
 assert.equal(pending.resolution,undefined);assert.ok(pending.candidates.some(c=>c.id===saved.id));
 const confirmed=await t.out.resolveManifestStop({...pending,resolution:{...saved,freightIqStop:true},confirmedSavedStop:{id:saved.id,name:saved.name,address:saved.address}},signal);
 assert.equal(confirmed.resolution.id,saved.id);assert.equal(confirmed.name,stop.name);assert.equal(confirmed.postalCode,'81430');assert.equal(t.geocodes(),1);
});

test('ZIP search center can discover a saved office stop without resolving to the ZIP center',async()=>{
 const center={lat:37.93,lng:-107.84};
 const t=service({candidates:[],searchCenter:center,precise:false});
 t.setRows([{...center,id:'lodge',name:'Mountain Lodge',address:'457 Mountain Village Blvd, Mountain Village, CO 81435'}]);
 const result=await t.out.resolveManifestStop({...t.stop,name:'Mountain Lodge/Telluride',
   street:'457 Mountain Village Blvd, OFC',city:'Telluride',postalCode:'81435-9415'},new AbortController().signal);
 assert.equal(result.resolution,undefined);
 assert.equal(result.issue,'Choose a delivery location.');
 assert.ok(t.reads.some(r=>r.args.p_search_text?.startsWith('457 ') && !r.args.p_search_text.includes('ofc') && r.args.p_center_lat===center.lat));
});

test('reported saved stops are offered alongside a public address lookup', async () => {
  const cases = [
    {
      name: 'TSG SKI AND GOLF', street: '110 Prospect Creek', postalCode: '81435',
      savedName: 'Telluride Ski & Golf Warehouse', savedAddress: '110 Prospect Creek',
      addressReviewState: 'handwritten_correction',
    },
    {
      name: 'Mountain Lodge/Telluride', street: '457 Mountain Village Blvd, OFC', postalCode: '81435-9415',
      savedName: 'Mountain Lodge', savedAddress: '457 Mountain Village Blvd, Mountain Village, CO 81435',
      addressReviewState: 'confident',
    },
  ];
  for (const fixture of cases) {
    const t = service();
    t.setSaved([{
      id: 'saved', name: fixture.savedName, address: fixture.savedAddress, lat: 37.93, lng: -107.84,
      city: 'Mountain Village', state_code: 'CO',
    }]);
    const result = await t.out.resolveManifestStop({
      ...t.stop, name: fixture.name, street: fixture.street, city: 'Telluride', postalCode: fixture.postalCode,
      shipments: [{ ...t.stop.shipments[0], addressReviewState: fixture.addressReviewState }],
    }, new AbortController().signal);
    assert.equal(result.candidates[0]?.id, 'saved');
    assert.equal(result.resolution, undefined);
    assert.equal(t.geocodes(), 1);
    const reviewed = await t.out.resolveManifestStop({ ...result, reviewed: true }, new AbortController().signal);
    assert.equal(reviewed.candidates[0]?.id, 'saved');
    assert.equal(reviewed.issue, 'Choose a delivery location.');
  }
});

test('numbered street variants bind to the saved pin without a map lookup', async () => {
  const t = service();
  t.setSaved([{
    id: 'third', name: t.stop.name, address: '125 Third Avenue, Montrose, CO 81401',
    lat: 38.47, lng: -107.86, city: 'Montrose', state_code: 'CO',
  }]);
  const result = await t.out.resolveManifestStop({
    ...t.stop, street: '125 3rd Ave',
  }, new AbortController().signal);
  assert.equal(result.resolution?.id, 'third');
  assert.equal(result.resolution?.lat, 38.47);
  assert.equal(result.resolution?.lng, -107.86);
  assert.equal(t.geocodes(), 0);
});

test('older manifest service falls back while other saved lookup errors propagate', async () => {
  const signal = new AbortController().signal;
  const older = service(undefined, 'Unknown manifest action.');
  const result = await older.out.resolveManifestStop(older.stop, signal);
  assert.equal(result.resolution.id, older.point.id);
  assert.equal(older.geocodes(), 1);

  const rejected = service(undefined, 'Enter a complete street, city and state/region.');
  await assert.rejects(rejected.out.resolveManifestStop(rejected.stop, signal));
  assert.equal(rejected.geocodes(), 0);
});

test('initial manifest review suggests Element 52 at the handwritten Davis address', async () => {
  const signal = new AbortController().signal;
  for (const addressReviewState of ['needs_review', 'handwritten_correction']) {
    const t = service();
    const saved = {
      id: 'element-52', name: 'Element 52', address: '398 S Davis St., Telluride, Co, 81435',
      lat: 37.93, lng: -107.81,
    };
    const otherStops = [
      { ...saved, id: 'printed', address: '98 S Davis St, Telluride, CO 81435' },
      { ...saved, id: 'pacific', name: 'YX TECH', address: '232 E Pacific Ave, Telluride, CO 81435' },
      { ...saved, id: 'unit', address: '398 S Davis St Unit 2, Telluride, CO 81435' },
      { ...saved, id: 'zip', address: '398 S Davis St, Telluride, CO 81430' },
    ];
    const stop = {
      ...t.stop, name: 'YX TECH', street: '398 S DAVIS ST', city: 'Telluride', postalCode: '81435',
      shipments: [{ ...t.stop.shipments[0], addressReviewState }],
    };
    t.setSaved([saved, ...otherStops]);
    const result = await t.out.resolveManifestStop(stop, signal);
    assert.equal(result.reviewed, false);
    assert.equal(result.resolution, undefined);
    assert.deepEqual(Array.from(t.intake.manifestChoicesForStop(result), candidate => candidate.id), [saved.id,'unit','zip']);
    assert.equal(t.geocodes(), 1);

    if (addressReviewState === 'needs_review') {
      t.setSaved(otherStops);
      const withoutMatch = await t.out.resolveManifestStop(stop, signal);
      assert.deepEqual(Array.from(t.intake.manifestChoicesForStop(withoutMatch), c => c.id), ['unit','zip']);
      assert.equal(withoutMatch.resolution, undefined);
      assert.equal(t.geocodes(), 2);
    }
  }
});

test('initial lookup offers the Montrose address while retaining photo review', async () => {
  const address = {
    id: 'montrose-address', name: '18436 6415 Court', address: '18436 6415 Court, Montrose, CO 81403',
    street: '18436 6415 Court', state_code: 'CO', lat: 38.45, lng: -107.88,
    freightIqStop: false, localityVerified: true,
  };
  const t = service({ candidates: [address], precise: true, autoCandidateId: address.id });
  const stop = {
    ...t.stop, name: 'MONTROSE HIGH SCHOOL', street: '18436 6415 COURT', postalCode: '81403',
    shipments: [{ ...t.stop.shipments[0], addressReviewState: 'needs_review' }],
  };

  const result = await t.out.resolveManifestStop(stop, new AbortController().signal);
  assert.equal(t.geocodes(), 1);
  assert.equal(t.intake.manifestNeedsReview(result), true);
  assert.equal(result.resolution, undefined);
  assert.deepEqual(Array.from(t.intake.manifestChoicesForStop(result), candidate => candidate.id), [address.id]);
});

test('Peaks Resort matches across postal towns even when the street and town run together', async () => {
  const t = service();
  const saved = { id: 'peaks', name: 'The Peaks Resort and Spa', city: 'Mountain Village',
    state_code: 'CO', lat: 37.94, lng: -107.85,
    address: '136 Country Club Dr. Mountain Village, Colorado 81435, United States' };
  const stop = { ...t.stop, name: 'Peaks Resort', street: '136 Country Club Drive',
    city: 'Telluride', state: 'CO', postalCode: '81435' };
  const signal = new AbortController().signal;
  for (const address of [saved.address, '136 Country Club Dr Mountain Village CO 81435',
    '136 Country Club Drive, Mountain Village, CO 81435-1234']) {
    t.setSaved([{ ...saved, address }]);
    const match = await t.out.resolveManifestStop(stop, signal);
    assert.equal(match.resolution, undefined);
    const [choice] = t.intake.manifestChoicesForStop(match);
    assert.equal(choice.id,'peaks');
    assert.equal(choice.address, address);
  }
  t.setSaved([saved]);
  for (const state of ['confident', 'needs_review']) {
    const other = await t.out.resolveManifestStop({ ...stop, name: 'Different Business',
      shipments: stop.shipments.map(row => ({ ...row, consigneeReviewState: state })) }, signal);
    assert.equal(other.resolution, undefined);
    assert.deepEqual(Array.from(t.intake.manifestChoicesForStop(other), c => c.id), ['peaks']);
  }
  assert.equal(t.geocodes(), 5);
  const suite = { ...saved, freightIqStop: true,
    address: '136 Country Club Dr Suite 4 Mountain Village, CO 81435' };
  assert.equal(t.intake.selectManifestMatch({ ...stop, street: '136 Country Club Dr Suite 5' }, [suite]), undefined);
  for (const change of [{postalCode:'81401'}, {state:'UT'},
    {street:'138 Country Club Dr'}, {street:'136 S Country Club Dr'}]) {
    assert.equal(t.intake.selectManifestMatch({...stop,...change}, [{...saved,freightIqStop:true}]), undefined,JSON.stringify(change));
  }
});

test('a saved Mountain Village address found by the fallback search needs confirmation without a manifest ZIP', async () => {
  const t = service();
  const saved = { id: 'peaks', name: 'The Peaks Resort and Spa', city: 'Mountain Village',
    state_code: 'CO', lat: 37.94, lng: -107.85,
    address: '136 Country Club Dr. Mountain Village, Colorado 81435, United States' };
  t.setRows([saved]);
  const stop = { ...t.stop, name: 'Peaks Resort', street: '136 Country Club Drive',
    city: 'Telluride', state: 'CO', postalCode: '' };
  const result = await t.out.resolveManifestStop(stop, new AbortController().signal);
  assert.equal(result.resolution, undefined);
  assert.deepEqual(Array.from(t.intake.manifestChoicesForStop(result), c => c.id), ['peaks']);
  assert.equal(t.intake.manifestChoicesForStop({ ...result, city: 'Ouray' }).length, 0);
});

test('FHE Way vs Road is reviewable from the saved lookup and only links after confirmation', async () => {
  const t = service();
  const saved = { ...t.point, id: 'fhe', name: 'FHE USA', city: 'Fruita', state_code: 'CO',
    address: '1597 Cipolla Rd, Fruita, Colorado 81521, United States', freightIqStop: true };
  const input = { ...t.stop, name: 'FHE USA LLC', street: '1597 CIPOLLA WAY', city: 'FRUITA', postalCode: '81521' };
  t.setSaved([saved]);
  const result = await t.out.resolveManifestStop(input, new AbortController().signal);
  assert.equal(result.resolution, undefined);
  assert.equal(t.geocodes(), 1);
  assert.equal(t.intake.manifestChoicesForStop(result)[0]?.id, saved.id);
  assert.match(t.intake.manifestCandidateTownNote(result, saved), /Street type differs/);
  assert.equal(t.intake.selectManifestMatch({ ...result, confirmedSavedStop: saved }, [saved])?.id, saved.id);
  for (const change of [{street:'1597 E Cipolla Way'}, {street:'1597 Cipolla Way Unit 2'},
    {city:'Grand Junction'}, {postalCode:'81505'}, {name:'Other tenant'}, {street:'1597 Cipola Way'}]) {
    const candidate = await t.out.resolveManifestStop({...input,...change},new AbortController().signal);
    assert.equal(candidate.resolution,undefined);
    assert.equal(t.intake.manifestChoicesForStop(candidate)[0]?.id, saved.id);
  }
  assert.equal(t.geocodes(),7);
  for (const change of [{street:'1598 Cipolla Way'}, {state:'UT'}, {city:'Delta',postalCode:'81416'}]) {
    assert.equal(t.intake.manifestChoicesForStop({ ...result, ...change }).length, 0);
  }
  for (const type of ['Drive', 'Street', 'Lane']) {
    const changed = { ...result, street: '1597 Cipolla ' + type };
    assert.equal(t.intake.manifestChoicesForStop(changed).length, 1);
    assert.equal(t.intake.selectManifestMatch(changed, [saved]), undefined);
  }
});

test('Scarlet Street stays visible for confirmation without replacing the manifest street or merging buildings', async () => {
  for (const [house, name] of [['726', 'CRUM ELECTRIC'], ['722', 'BISHOP LIFTING PRODUCTS']]) {
    const street = house + ' SCARLET DR';
    const point = { id: 'geocode:' + house, name, street, localityVerified: true,
      address: house + ' Scarlet Street, Grand Junction, Colorado 81505, United States',
      state_code: 'CO', lat: 39.1, lng: -108.6, freightIqStop: false };
    const t = service({ candidates: [point], precise: false, autoCandidateId: null });
    const result = await t.out.resolveManifestStop({ ...t.stop, name, street, city: 'GRAND JUNCTION',
      postalCode: house === '726' ? '81505' : '81505-9429' }, new AbortController().signal);
    assert.equal(result.resolution, undefined);
    assert.equal(result.street, street);
    const [choice] = t.intake.manifestChoicesForStop(result);
    assert.equal(choice.address, point.address);
    assert.equal(t.intake.manifestStreetTypeDiffers(result, choice), true);
    assert.match(t.intake.manifestCandidateTownNote(result, choice), /Street type differs/);
  }
});

test('Save and find location can suggest FHE by address without a business name or ZIP', async () => {
  const t=service();
  t.setSaved([{...t.point,id:'fhe',name:'FHE USA',city:'Fruita',state_code:'CO',
    address:'1597 Cipolla Road, Fruita, CO 81521'}]);
  const input={...t.stop,reviewed:true,name:'',street:'1597 Cipolla Way',city:'Fruita',postalCode:''};
  const result=await t.out.resolveManifestStop(input,new AbortController().signal);
  assert.equal(result.resolution,undefined);
  assert.equal(t.intake.manifestChoicesForStop(result)[0]?.id,'fhe');
  assert.equal(t.geocodes(),1);
});

test('directory can recover an omitted direction without map coverage and never links it silently', async () => {
  const t = service({candidates:[]});
  const queries = [];
  t.setSaved(address => {
    queries.push(address.street);
    return address.street === '300 denny ct' ? [{...t.point,id:'saved',name:t.stop.name}] : [];
  });
  const signal = new AbortController().signal;
  const result = await t.out.resolveManifestStop({...t.stop,street:'300 West Denny Ct'},signal);
  assert.deepEqual(queries,['300 West Denny Ct','300 denny ct']);
  assert.equal(t.geocodes(),1);
  assert.equal(result.resolution,undefined);
  const [choice] = t.intake.manifestChoicesForStop(result);
  assert.equal(choice.id,'saved');
  assert.match(t.intake.manifestCandidateTownNote(result, choice),/direction/);
  assert.equal(t.intake.selectManifestMatch({...result,confirmedSavedStop:choice},[choice]).id,'saved');
});

test('a strong business name supports a street extension but never a different building', async () => {
  const t = service({candidates:[]});
  t.setSaved(['300 Denny Park Ct','301 Denny Park Ct'].map((street,i) =>
    ({...t.point,id:String(i),name:t.stop.name,address:street+', Montrose, CO 81401'})));
  const result = await t.out.resolveManifestStop(t.stop,new AbortController().signal);
  assert.deepEqual(Array.from(t.intake.manifestChoicesForStop(result),c=>c.id),['0']);
  assert.equal(result.resolution,undefined);
  assert.equal(t.geocodes(),1);
});

test('manifest lookup offers a misspelled saved stop for confirmation even when public geocoding only supplies a center', async()=>{
 const center={lat:39.16,lng:-108.73};
 const saved={...center,id:'fhe',name:'FHE USA',address:'1597 Cipolla Rd, Fruita, CO 81521',city:'Fruita',state_code:'CO'};
 for(const street of ['1597 Cipola Rd','1597 Cipola Way']){
  const t=service({candidates:[],searchCenter:center});
  t.setRows((op,args)=>op==='route_stops'||args.p_search_text==='1597'?[saved]:[]);
  const row=await t.out.resolveManifestStop({...t.stop,name:'',street,city:'Fruita',state:'CO',postalCode:''},new AbortController().signal);
  assert.ok(row.candidates.some(c=>c.id==='fhe'&&c.freightIqStop));
  assert.equal(row.resolution,undefined);
  assert.equal(row.issue,'Choose a delivery location.');
 }
});

test('an uncertain name permits a precise private address but never authorizes a shared identity',async()=>{
 const t=service(), signal=new AbortController().signal;
 const stop={...t.stop,shipments:[{...t.stop.shipments[0],consigneeName:t.stop.name,consigneeReviewState:'needs_review'}]};
 const located=await t.out.resolveManifestStop(stop,signal);
 assert.equal(located.resolution.id,t.point.id);
 assert.equal(t.intake.manifestNameNeedsReview(located),true);
 assert.equal(t.intake.manifestNeedsReview(located),false);
 const saved={...t.point,id:'shared',name:t.stop.name,freightIqStop:true};
 t.setSaved([saved]);
 const refreshed=await t.out.resolveManifestStop(located,signal);
 assert.equal(refreshed.resolution,undefined);
 assert.equal(t.intake.manifestNeedsReview(refreshed),true);
 assert.equal(t.intake.selectManifestMatch(located,[saved]),undefined);
 t.setSaved([]);
 const uncertain={...stop,shipments:[{...stop.shipments[0],addressReviewState:'needs_review'}]};
 assert.equal((await t.out.resolveManifestStop(uncertain,signal)).resolution,undefined);
});

test('direction choices survive phone filtering, selection and recheck without swapping the pin', async () => {
  const entry = (id, lat) => ({
    id, name: id, street: '556 ' + id + ' Badger Trl', address: '556 ' + id + ' Badger Trl, Ridgway, CO 81432',
    city: 'Ridgway', state_code: 'CO', postal_code: '81432', lat, lng: -108,
    localityVerified: true, directionReviewRequired: true, freightIqStop: false,
  });
  const south = entry('S', 38), north = entry('N', 38.01);
  const t = service({candidates:[south, north], precise:true, autoCandidateId:'N'});
  const signal = new AbortController().signal;
  const stop = {...t.stop, street:'556 Badger Trl S', city:'Ridgway', postalCode:'81432'};
  const result = await t.out.resolveManifestStop(stop, signal);
  assert.equal(result.resolution, undefined);
  assert.deepEqual(Array.from(t.intake.manifestChoicesForStop(result), c => c.id), ['S','N']);
  assert.equal(t.intake.manifestDirectionChange(stop, north), 'different');
  assert.equal(t.intake.manifestDirectionChange(stop, south), 'moved');
  for (const choice of [south, north]) {
    const selected = t.intake.chooseManifestAddress(result, choice);
    const checked = await t.out.resolveManifestStop(selected, signal);
    assert.equal(checked.resolution.id, choice.id);
    assert.equal(checked.resolution.lat, choice.lat);
    assert.equal(checked.street, choice === north ? north.street : stop.street);
    assert.equal(checked.shipments, stop.shipments);
  }
  assert.equal(t.geocodes(), 1);
});

test('saved directory retry recovers relocated direction for review only', async () => {
  const t = service({candidates:[]});
  t.setSaved(a => a.street === '556 badger trl' ? [{...t.point, id:'saved', name:t.stop.name,
    address:'556 South Badger Trail, Ridgway, CO 81432'}] : []);
  const result = await t.out.resolveManifestStop({...t.stop, street:'556 Badger Trl S', city:'Ridgway',
    postalCode:'81432'}, new AbortController().signal);
  assert.equal(result.resolution, undefined);
  assert.equal(t.intake.manifestChoicesForStop(result)[0]?.id, 'saved');
  assert.equal(t.geocodes(), 1);
});

test('choosing the public address over another tenant survives recheck and repeated pins', async () => {
  const t = service(), signal = new AbortController().signal;
  t.setSaved([{...t.point, id:'tenant', name:'Another Company'}]);
  const found = await t.out.resolveManifestStop(t.stop, signal);
  assert.equal(found.resolution, undefined);
  const choices = t.intake.manifestReviewChoices(found);
  assert.deepEqual(Array.from(choices, c => c.id), ['tenant','provider']);
  const privateStop = t.intake.chooseManifestAddress(found, choices[1]);
  const refreshed = await t.out.resolveManifestStop(privateStop, signal);
  assert.equal(refreshed.resolution.id, 'provider');
  assert.equal(refreshed.resolution.freightIqStop, false);
  assert.equal(t.geocodes(), 1);
});

test('fresh lookup uses new results, default lookup keeps cached suggestions', async () => {
  const t = service(), signal = new AbortController().signal;
  const stop = {...t.stop, candidates:[{...t.point,id:'old'}]};
  const checked = await t.out.resolveManifestStop(stop, signal);
  assert.equal(checked.candidates[0].id, 'old');
  assert.equal(t.geocodes(), 0);
  const retried = await t.out.resolveManifestStop(checked, signal, {fresh:true});
  assert.equal(t.geocodes(), 1);
  assert.equal(retried.resolution.id, 'provider');
  assert.equal(checked.candidates[0].id, 'old');
});

test('number review is enforced even with a contradictory auto ID', async () => {
  const point = {...service().point,numberReviewRequired:true};
  const t = service({ candidates:[point], precise:true, autoCandidateId:point.id });
  const found = await t.out.resolveManifestStop(t.stop, new AbortController().signal);
  assert.equal(found.resolution, undefined);
  assert.match(t.intake.manifestCandidateTownNote(found,point),/number unverified/);
});

test('provider outage keeps a saved option and a failed fresh lookup preserves the draft', async () => {
  const t = service(new Error('offline')), signal = new AbortController().signal;
  t.setSaved([{...t.point,id:'other',name:'Other tenant'}]);
  const result = await t.out.resolveManifestStop(t.stop,signal);
  assert.equal(result.resolution,undefined);
  assert.equal(t.intake.manifestChoicesForStop(result)[0].id,'other');
  const original = JSON.stringify(result);
  await assert.rejects(t.out.resolveManifestStop(result,signal,{fresh:true}),/offline/);
  assert.equal(JSON.stringify(result),original);
});

test('Recheck Stop List only searches unresolved rows, preserves failures and never combines confirmed stops', async () => {
  const t = service();
  const rows = [
    {...t.stop, id:'saved', resolution:{...t.point,freightIqStop:true}},
    {...t.stop, id:'chosen', resolution:{...t.point,driverConfirmed:true}},
    {...t.stop, id:'located', resolution:t.point},
    {...t.stop, id:'removed', excluded:true},
    {...t.stop, id:'offline', candidates:[{...t.point,id:'prior'}]},
    {...t.stop, id:'pending', candidates:[{...t.point,id:'cached'}]},
  ];
  const current = {current:{stops:rows}};
  const calls = [], errors = [], writes = [];
  const screen = fs.readFileSync('app/import-manifest.tsx','utf8');
  assert.doesNotMatch(screen, /Retry Lookup/);
  // Exercise the screen's batch and save handlers without mounting native controls.
  const code = screen.slice(screen.indexOf('  async function commit('), screen.indexOf('  async function run(')) +
    screen.slice(screen.indexOf('  function canRecheckStop('), screen.indexOf('  async function updateStop('));
  const recheck = vm.runInNewContext(ts.transpileModule(code, {
    compilerOptions:{target:ts.ScriptTarget.ES2022},
  }).outputText + '\nrecheckUnresolvedStops', {
    current, generation:{current:1}, operation:{current:null},
    run:(_,action)=>action(1,new AbortController().signal),
    setPendingMatchIds(){}, setBusy(){}, setDraft(){}, setError:e=>errors.push(e),
    saveManifestDraft:d=>writes.push(d), coalesceManifestStops:()=>assert.fail('unexpected merge'),
    manifestCanLookUpLocation:t.intake.manifestCanLookUpLocation,
    resolveManifestStop:(s,signal,options)=>{
      calls.push(s.id);
      if (s.id==='offline') throw Error('offline');
      return t.out.resolveManifestStop(s,signal,options);
    },
  });
  await recheck();
  assert.deepEqual(calls,['offline','pending']);
  assert.equal(t.geocodes(),1);
  assert.equal(errors.length,1);
  assert.equal(writes.length,1);
  rows.slice(0,5).forEach((row,i)=>assert.equal(current.current.stops[i],row));
  assert.equal(current.current.stops[5].resolution.id,'provider');
  await recheck();
  assert.deepEqual(calls,['offline','pending','offline']);
  assert.equal(writes.length,1);
});

test('import and fresh recheck retain the delivery unit when using a verified building pin', async () => {
  const point = { id: 'geocode:a', name: '160 Liddell Dr', street: '160 Liddell Dr',
    address: '160 Liddell Dr, Ridgway, Colorado 81432, United States', city: 'Ridgway',
    state_code: 'CO', postal_code: '81432', localityVerified: true, lat: 38, lng: -108, freightIqStop: false };
  const t = service({ candidates: [point], precise: true, autoCandidateId: point.id });
  const stop = { ...t.stop, name: 'Spring Branch Forestry LLC', street: '160 Liddell Dr Unit C1',
    city: 'Ridgway', postalCode: '81432' };
  for (const fresh of [false, true]) {
    const unresolved = fresh ? { ...stop, candidates: [point], issue: 'Choose a delivery location.' } : stop;
    const resolved = await t.out.resolveManifestStop(unresolved, new AbortController().signal, { fresh });
    assert.equal(resolved.resolution?.id, point.id);
    assert.equal(t.intake.manifestNeedsReview(resolved), false);
    assert.equal(t.intake.manifestAddress(resolved), '160 Liddell Dr Unit C1, Ridgway, CO 81432');
  }
  assert.equal(t.geocodes(), 2);
});

test('Overland matches across word spacing at Unit A on import, recheck and draft reopen', async () => {
  const t = service();
  const stop = { ...t.stop, name: 'OVERLAND SHEEP SKIN CO', street: '100 W COLORADO AVE UNIT A',
    city: 'Telluride', postalCode: '81435' };
  const saved = { id: 'overland', name: 'Overland Sheepskin Co.', freightIqStop: true,
    address: '100 W Colorado Ave Unit a, Telluride, CO 81435', city: 'Telluride', state_code: 'CO',
    lat: 37.94, lng: -107.81 };
  const building = { ...saved, id: 'building', freightIqStop: false, street: '100 W Colorado Ave',
    address: '100 W Colorado Ave, Telluride, CO 81435', localityVerified: true };
  const pending = { ...stop, candidates: [saved, building], issue: 'Choose a delivery location.' };
  t.setSaved([saved]);
  for (const resolved of [
    await t.out.resolveManifestStop(stop, new AbortController().signal),
    await t.out.resolveManifestStop(pending, new AbortController().signal, { fresh: true }),
    t.intake.refreshManifestSavedMatches([pending])[0],
  ]) {
    assert.equal(resolved.resolution?.id, saved.id);
    assert.equal(resolved.street, stop.street);
    assert.equal(resolved.issue, undefined);
  }
  assert.equal(t.geocodes(), 0);
  assert.deepEqual(Array.from(t.intake.manifestReviewChoices(pending), c => c.id), [saved.id]);
  const otherUnit = { ...saved, address: saved.address.replace('Unit a', 'Unit B') };
  assert.equal(t.intake.selectManifestMatch(stop, [otherUnit]), undefined);
  assert.equal(t.intake.selectManifestMatch(stop, [saved, { ...saved, id: 'second' }]), undefined);
  assert.equal(t.intake.selectManifestMatch({ ...stop, name: 'Overland Sheepskin' }, [
    { ...saved, name: 'Overland Sheep Skin' },
  ])?.id, saved.id);
});

test('mobile accepts the verified town correction while retaining the original manifest spelling', async () => {
  const address = '555 Chipeta Dr, Ridgway, CO 81432';
  const pin = { id: 'geocode:example', address, name: address, street: '555 Chipeta Dr',
    city: 'Ridgway', state_code: 'CO', postal_code: '81432', lat: 38, lng: -108,
    localityVerified: true, freightIqStop: false };
  const t = service({ candidates: [pin], precise: true, autoCandidateId: pin.id });
  const stop = { ...t.stop, name: 'Example', street: '555 CHIPETA DR', city: 'RIDGEWAY', postalCode: '81432' };
  const result = await t.out.resolveManifestStop(stop, new AbortController().signal);
  assert.equal(result.resolution?.id, pin.id);
  assert.equal(result.city, stop.city);
  assert.equal(t.intake.manifestNeedsReview(result), false);
});

test('another tenant at 620 is optional Intel only, including after recheck', async () => {
 const t = service(), signal = new AbortController().signal;
 const street = '620 Mountain Village Blvd', city = 'Mountain Village';
 Object.assign(t.point, {name:street,address:street+', Mountain Village, CO 81435'});
 const saved = {id:'wagner',name:'Wagner Custom Skis',address:street+' UNIT 1B, Mountain Village, CO 81435',city,state_code:'CO',lat:t.point.lat,lng:t.point.lng};
 t.setRows([saved]);
 const stop = {...t.stop,name:'ACCO ENGINEERED SYSTEMS',street:street+' UNIT 1A',city,postalCode:'81435'};
 const located = await t.out.resolveManifestStop(stop,signal);
 for (const result of [located,await t.out.resolveManifestStop(located,signal)]) {
  assert.equal(result.resolution?.freightIqStop,false);
  assert.equal(result.street,stop.street);
  assert.equal(t.intake.manifestNeedsReview(result),false);
  assert.ok(!t.intake.manifestChoicesForStop(result).some(c=>c.id===saved.id));
  const refs = t.intake.manifestSameAddressIntel(result);
  assert.deepEqual(Array.from(refs,r=>[r.candidate.id,r.unit]),[['wagner','1B']]);
  const c = refs[0].candidate;
  for (const address of [c.address.replace('1B','1A'),c.address.replace('81435','81401'),c.address.replace('620','622'),c.address.replace('620','620 N'),c.address.replace(' UNIT 1B','')]) {
   assert.equal(t.intake.manifestSameAddressIntel({...result,candidates:[{...c,address}]}).length,0);
  }
  assert.equal(t.intake.manifestSameAddressIntel({...result,resolution:c}).length,0);
  assert.equal(t.intake.manifestSameAddressIntel({...result,excluded:true}).length,0);
 }
});

test('photo review summary counts outstanding pages and selected stops before showing readiness', () => {
  const screen = fs.readFileSync('app/import-manifest.tsx', 'utf8');
  const code = screen.slice(screen.indexOf('function photoNeedsAttention('), screen.indexOf('function photoReviewMessage('));
  const {importSummary, photoNeedsAttention} = vm.runInNewContext(ts.transpileModule(code, {
    compilerOptions: {target: ts.ScriptTarget.ES2022},
  }).outputText + '\n({importSummary, photoNeedsAttention})');
  const partial = {result: {status: 'partial'}};
  const pages = [partial, {result: {status: 'complete'}}, {...partial, reviewedPartial: true}];
  assert.equal(importSummary(9,9,0,pages.filter(photoNeedsAttention).length,''),'9 stops · 1 photo needs review');
  assert.equal(importSummary(1,2,1,[{}, {result:{status:'unreadable'}}].filter(photoNeedsAttention).length,''),
    '1 stop selected · 2 photos need review · 1 stop needs attention');
  assert.equal(importSummary(0,2,0,0,''),'0 stops selected · Select a stop');
  assert.equal(importSummary(9,9,0,0,'Reading…'),'9 stops · Reading…');
  assert.equal(importSummary(9,9,0,0,''),'9 stops · Ready to add');
});

test('Interstate business loop spelling matches the saved pin without changing the manifest', async () => {
  const t = service({ candidates: [], precise: false });
  const pin = { id: 'teltech', name: 'TelTech Communications', lat: 39.07, lng: -108.6,
    address: '2135 I-70BL, Grand Junction, CO 81501', city: 'Grand Junction', state_code: 'CO' };
  t.setSaved(({ street }) => ['2135 I-70BL', '2135 I-70BL STE 6'].includes(street) ? [pin] : []);
  const resolve = (street, name = 'TELTECH COMMUNICATIONS') => t.out.resolveManifestStop({
    ...t.stop, street, name, city: pin.city, postalCode: '81501',
  }, new AbortController().signal);
  for (const street of ['2135 I 70 BUSINESS LOOP', '2135 I-70 BL', '2135 Interstate 70 Business Loop']) {
    const result = await resolve(street);
    assert.equal(result.resolution?.id, pin.id, street);
    assert.equal(result.street, street);
  }
  assert.equal(t.geocodes(), 0);
  const suite = await resolve('2135 I 70 BUSINESS LOOP STE 6');
  assert.equal(suite.resolution, undefined);
  assert.equal(t.intake.savedReviewReason(suite, suite.candidates[0]), 'unit');
  const other = await resolve('2135 I 70 BUSINESS LOOP', 'TELTECH GROUP CROSSINGS');
  assert.equal(other.resolution, undefined);
  assert.deepEqual(Array.from(t.intake.manifestReviewChoices(other), c => c.freightIqStop), [true, false]);
  const merged = t.intake.mergeManifestStops(suite, other);
  assert.equal(merged.resolution, undefined);
  assert.equal(merged.candidates.length, 0);
  t.setSaved([{ ...pin, address: '2135 I-70BL Suite 7, Grand Junction, CO 81501' }]);
  const conflict = await resolve('2135 I 70 BUSINESS LOOP STE 6');
  assert.equal(conflict.resolution, undefined);
  assert.ok(!t.intake.manifestReviewChoices(conflict).some(c => c.id === pin.id));
});
