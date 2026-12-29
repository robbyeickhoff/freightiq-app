const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const cache={};function load(file){if(cache[file])return cache[file];const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports,require:n=>load(require('node:path').resolve(require('node:path').dirname(file),n)+(n.endsWith('.ts')?'':'.ts')),Request,Response,URL,AbortController,TextDecoder,Uint8Array,Set,setTimeout,clearTimeout});return cache[file]=exports;}const exportsObject=load(process.cwd()+'/supabase/functions/extract-mobile-manifest/handler.ts');
const {createManifestHandler,validExtraction}=exportsObject;
const row={sourceRecordIndex:1,consigneeName:'Test Dock',streetAddress:'120 Main St',city:'Test City',state:'CO',postalCode:'80000',proNumber:null,consigneeReviewState:'confident',addressReviewState:'confident'};
const req=body=>new Request('http://local/manifest',{method:'POST',headers:{Authorization:'Bearer local-test'},body:JSON.stringify(body)});
const photo={action:'extract',photo:{id:'page-1',dataUrl:'data:image/jpeg;base64,/9j/AAAA'}};
function setup(extra={}){let paid=0,reservations=0;const handler=createManifestHandler({identify:async()=> 'owner',ownerIds:['owner'],isPilot:async()=>false,reserve:async()=>{reservations++;return true},openAIKey:'test-only',model:'test-model',mapboxToken:'test-only',permanentGeocoding:true,fetch:async()=>{paid++;return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({status:'complete',shipments:[row]})}]}]})},...extra});return{handler,counts:()=>({paid,reservations})};}
test('signed-out and unapproved calls never reserve quota or call providers',async()=>{
 for(const extra of [{identify:async()=>null},{ownerIds:['other']}]){const t=setup(extra);assert.ok([401,403].includes((await t.handler(req(photo))).status));assert.equal(t.counts().paid,0);assert.equal(t.counts().reservations,0)}
});
test('bad, oversized and quota-exhausted inputs do not make a paid request',async()=>{
 const a=setup();assert.equal((await a.handler(req({...photo,photo:{...photo.photo,dataUrl:'not JPEG'}}))).status,400);assert.equal(a.counts().paid,0);
 const b=setup({reserve:async()=>false});assert.equal((await b.handler(req(photo))).status,429);assert.equal(b.counts().paid,0);
 const c=setup();assert.equal((await c.handler(req({...photo,photo:{...photo.photo,dataUrl:'x'.repeat(8_020_000)}}))).status,400);assert.equal(c.counts().paid,0);
});
test('valid extraction returns source identity with only approved fields',async()=>{
 const t=setup();const out=await t.handler(req(photo));assert.equal(out.status,200);const result=await out.json();assert.equal(result.sourcePhotoId,'page-1');assert.equal(result.shipments.length,1);assert.equal(t.counts().reservations,1);
});
test('refused, incomplete, malformed and over-limit extraction stays retryable',async()=>{
 for(const out of [{status:'incomplete',output:[]},{status:'completed',output:[{content:[{type:'refusal'}]}]},{status:'completed',output:[{content:[{type:'output_text',text:'not-json'}]}]},{status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({status:'complete',shipments:[{...row,driverName:'excluded data'}]})}]}]}]){
  const t=setup({fetch:async()=>Response.json(out)});assert.equal((await t.handler(req(photo))).status,502);
 }
 assert.equal(validExtraction({status:'complete',shipments:[row,row]}),false);
 assert.equal(validExtraction({status:'complete',shipments:Array(101).fill(row)}),false);
});
test('address geocoding requires permanent mode and precise full-component identity',async()=>{
 const body={action:'geocode',address:{street:'120 Main St',city:'Test City',state:'CO',postalCode:'80000'}};
 const denied=setup({permanentGeocoding:false});assert.equal((await denied.handler(req(body))).status,503);assert.equal(denied.counts().paid,0);
 for(const confidence of ['exact','low']){
  const t=setup({fetch:async(url)=>{assert.equal(url.searchParams.get('permanent'),'true');assert.equal(url.searchParams.get('place'),'Test City');return Response.json({features:[{properties:{mapbox_id:'a',feature_type:'address',full_address:'120 Main St, Test City, CO 80000',coordinates:{latitude:39,longitude:-108,accuracy:'rooftop'},context:{address:{name:'120 Main St'},place:{name:'Test City'},region:{region_code:'CO'},country:{country_code:'US'},postcode:{name:'80000'}},match_code:{confidence,address_number:'matched',street:'matched',place:'matched',region:'matched',postcode:'matched'}}}]})}});
  const out=await(await t.handler(req(body))).json();assert.equal(out.candidates.length,1);assert.equal(out.precise,confidence==='exact');
 }
});

test('saved-stop lookup requires approval and independent of the geocoder', async () => {
  let lookups = 0;
  const body = {action: 'saved_stops', address: {street: '110 Prospect Creek', city: 'Telluride', state: 'CO', postalCode: '81435'}};
  const findSavedStops = async address => {
    lookups++;
    assert.equal(address.street, body.address.street);
    return [{id: 'warehouse'}];
  };
  for (const [extra, status] of [
    [{identify: async () => null}, 401],
    [{ownerIds: ['other']}, 403],
    [{reserve: async () => false}, 429],
  ]) {
    const t = setup({...extra, findSavedStops});
    assert.equal((await t.handler(req(body))).status, status);
  }
  assert.equal(lookups, 0);
  const t = setup({permanentGeocoding: false, findSavedStops});
  const result = await t.handler(req(body));
  assert.equal(result.status, 200);
  assert.deepEqual(await result.json(), {candidates: [{id: 'warehouse'}]});
  assert.equal(lookups, 1);
  assert.equal(t.counts().paid, 0);
});

test('owner AI review forwards only anonymous input and reserves separate usage', async () => {
 const matrix = [[0,4,7],[5,0,3],[6,3,0]];
 const input = {baseline:[0,1,2],start:0,finish:null,pinnedFirst:0,pinnedLast:null,
  durations:matrix,distances:matrix,zones:[0,1,0],guidance:[],address:'PRIVATE_ADDRESS'};
 const seen = [];
 const t = setup({
  sequenceAIModel:'test-model', sequenceAIExtraSeconds:45, recordCost: metric => seen.push(metric.operation),
  reserve:async(_id,kind)=>{seen.push(kind);return true;},
  fetch:async(_url,{body})=>{
   const payload=JSON.parse(body);
   assert.equal(payload.store,false);
   assert.equal(payload.text.format.strict,true);
   assert.equal(payload.input.includes('PRIVATE_ADDRESS'),false);
   return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({order:[0,2,1],explanation:'Clear the first zone.'})}]}]});
  },
 });
 const result=await t.handler(req({action:'review_sequence',input}));
 assert.equal(result.status,200);
 assert.deepEqual(await result.json(),{proposal:{order:[0,2,1],explanation:'Clear the first zone.'},extraSeconds:45});
 assert.deepEqual(seen,['sequence_ai','review_sequence']);
});

test('invalid or unavailable sequence AI leaves route and manifest flows usable', async () => {
 const request={action:'draft_sequence_rule',input:{cells:[[3800,-10800],[3801,-10801],[3802,-10802]],before:[0,2,1],after:[0,1,2],moved:1,reasons:['right-turn']}};
 const disabled=setup();
 assert.deepEqual(await (await disabled.handler(req(request))).json(),{proposal:null});
 const denied=setup({sequenceAIModel:'test',ownerIds:['other']});
 assert.equal((await denied.handler(req(request))).status,403);
 const malformed=setup({sequenceAIModel:'test'});
 assert.equal((await malformed.handler(req({...request,input:{...request.input,moved:0}}))).status,400);
 assert.equal(malformed.counts().reservations,0);
 const outage=setup({sequenceAIModel:'test',fetch:async()=>new Response(null,{status:503})});
 assert.deepEqual(await (await outage.handler(req(request))).json(),{proposal:null});
 const bad=setup({sequenceAIModel:'test',fetch:async()=>Response.json({status:'completed',output:[{content:[{
  type:'output_text',text:JSON.stringify({pair:2,explanation:'Unsupported pair'})
 }]}]})});
 assert.deepEqual(await (await bad.handler(req(request))).json(),{proposal:null,extraSeconds:null});
 const receipts = [];
 const good=setup({sequenceAIModel:'test',recordCost: metric => receipts.push(metric.operation),fetch:async()=>Response.json({status:'completed',output:[{content:[{
  type:'output_text',text:JSON.stringify({pair:0,explanation:'Use the earlier approach.'})
 }]}]})});
 assert.deepEqual(await (await good.handler(req(request))).json(),{
  proposal:{earlier:1,later:2,explanation:'Use the earlier approach.'},extraSeconds:null});
 assert.deepEqual(receipts,['draft_sequence_rule']);
});

const rightTurnDefinition = [{code:'right-turn',meaning:
 'The driver preferred this stop order because taking a right turn made it easier to enter the stop, leave it on the way to the next delivery, or both.'
}];

test('rule drafting reviews the full order while validating pairs for the selected move', async () => {
 const before = [0,1,2,3,4,5,6,7,8,9];
 const after = [0,1,2,3,4,7,5,6,8,9];
 const cells = before.map(index => [3800 + index,-10800]);
 cells[6] = cells[7];
 const routeAfter = [0,1,2,3,4,7,5,6,9,8];
 const input = {before,after,routeAfter,cells,moved:7,reasons:['right-turn'],address:'PRIVATE_ADDRESS'};
 const t = setup({sequenceAIModel:'test',fetch:async(_url,{body})=>{
  const payload = JSON.parse(body);
  assert.deepEqual(JSON.parse(payload.input),{
   suggestedOrder:before,editedOrder:routeAfter,editedOrderScope:'all_driver_edits',
   selectedMoveOrder:after,movedStop:7,reasons:rightTurnDefinition,pairs:[{earlier:7,later:5}]
  });
  return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({
   pair:0,explanation:'Prefer the earlier delivery for the right-turn approach.'
  })}]}]});
 }});
 const result = await t.handler(req({action:'draft_sequence_rule',input}));
 assert.deepEqual((await result.json()).proposal,{
  earlier:7,later:5,explanation:'Prefer the earlier delivery for the right-turn approach.'
 });
 assert.equal((await t.handler(req({action:'draft_sequence_rule',input:{...input,routeAfter:[0,1,2,3,4,7,5,6,9,9]}}))).status,400);
 cells[5] = cells[7];
 const noPair = setup({sequenceAIModel:'test',fetch:async()=>assert.fail('provider called without an eligible pair')});
 assert.equal((await (await noPair.handler(req({action:'draft_sequence_rule',input}))).json()).proposal,null);
});

test('route-flow drafting sends the complete edited order without pair choices', async () => {
 const input = {
  before:[0,1,2,3,4,5],after:[0,4,1,2,3,5],routeAfter:[0,4,2,1,3,5],
  cells:[[3800,-10800],[3801,-10800],[3802,-10800],[3803,-10800],[3804,-10800],[3805,-10800]],
  moved:4,reasons:['right-turn'],ruleFormat:'route_flow',
 };
 const t = setup({sequenceAIModel:'test',fetch:async(_url,{body})=>{
  const request = JSON.parse(body);
  assert.match(request.instructions, /Explain the driver’s selected reason in plain language/);
  assert.match(request.instructions, /One reason is sufficient/);
  assert.match(request.instructions, /Vehicle positioning always concerns the moved delivery itself/);
  assert.deepEqual(JSON.parse(request.input),{
   suggestedOrder:input.before,editedOrder:input.routeAfter,editedOrderScope:'all_driver_edits',
   selectedMoveOrder:input.after,movedStop:4,reasons:rightTurnDefinition
  });
  return Response.json({status:'completed',output:[{content:[{type:'output_text',
   text:JSON.stringify({reusable:true,explanation:'Serve the side road before continuing.'})
  }]}]});
 }});
 assert.deepEqual((await (await t.handler(req({action:'draft_sequence_rule',input}))).json()).proposal,
  {explanation:'Serve the side road before continuing.'});
});

test('approved non-owner can check access and read a manifest within quota', async () => {
  const t = setup({
    identify: async () => 'driver',
    isPilot: async (id, auth) => id === 'driver' && auth === 'Bearer local-test',
  });
  const access = await t.handler(req({ action: 'access' }));
  assert.equal(access.status, 200);
  assert.deepEqual(await access.json(), { allowed: true });
  assert.deepEqual(t.counts(), { paid: 0, reservations: 0 });
  assert.equal((await t.handler(req(photo))).status, 200);
  assert.deepEqual(t.counts(), { paid: 1, reservations: 1 });
});

test('membership is checked per request and a lookup failure stops processing', async () => {
  let member = true;
  const t = setup({
    identify: async () => 'driver',
    isPilot: async () => member,
  });
  assert.equal((await t.handler(req({ action: 'access' }))).status, 200);
  member = false;
  for (const action of ['access', 'extract', 'geocode', 'saved_stops', 'review_sequence', 'draft_sequence_rule']) {
    assert.equal((await t.handler(req({ action, userId: 'owner' }))).status, 403);
  }
  assert.deepEqual(t.counts(), { paid: 0, reservations: 0 });
  const offline = setup({
    identify: async () => 'driver',
    isPilot: async () => { throw Error('offline'); },
  });
  assert.equal((await offline.handler(req(photo))).status, 503);
  assert.deepEqual(offline.counts(), { paid: 0, reservations: 0 });
});

test('both owner profiles inherit tester feature settings', () => {
  const { build } = require('../eas.json');
  for (const [platform, profile] of [['ios', 'production-road-restriction-test'], ['android', 'production-android-navigation']]) {
    const owner = build['production-owner-manifest-' + platform];
    assert.equal(owner.extends, profile);
    const { env } = build[profile];
    assert.deepEqual({ ...env, ...owner.env }, env);
    for (const key of ['MANIFEST_INTAKE', 'ROUTE_LEARNING_PILOT', 'SEQUENCE_AI']) {
      assert.equal(env['EXPO_PUBLIC_' + key], '1');
    }
    assert.match(env.EXPO_PUBLIC_ROUTE_SOLVER_URL, /^https:\/\/.+\/sequence$/);
  }
});

test("verified free drivers may extract pages, limits block provider calls and legacy clients stay gated", async () => {
  const key = "a".repeat(64);
  const modern = {...photo,allowanceVersion:1,allowanceKey:key};
  for (const [state,status] of [["available",200],["limit",409],["denied",403]]) {
    const t=setup({ownerIds:[], checkAllowance:async(_user,_auth,feature)=>{assert.equal(feature,"manifest");return state;}});
    assert.equal((await t.handler(req(photo))).status,403);
    assert.equal((await t.handler(req(modern))).status,status);
    assert.equal(t.counts().paid,status===200?1:0);
    assert.equal((await t.handler(req({action:"access",allowanceVersion:1}))).status,state==="denied"?403:200);
  }
});

test('AI receipts precede output validation, contain no prompt and never block parsing', async () => {
  const calls = [];
  const t = setup({
    recordCost(metric, id) { calls.push([metric,id]); throw Error('offline'); },
    fetch: async () => Response.json({id:'response1',model:'gpt-5.6-terra',service_tier:'default',
      status:'incomplete',usage:{input_tokens:100,input_tokens_details:{cached_tokens:30},
      output_tokens:40,output_tokens_details:{reasoning_tokens:20}},output:[]}),
  });
  assert.equal((await t.handler(req({...photo,platform:'ios',build:'release'}))).status,502);
  assert.deepEqual(JSON.parse(JSON.stringify(calls)),[[{actor:'owner',operation:'extract',
    outcome:'incomplete',platform:'ios',build:'release',model:'gpt-5.6-terra',tier:'default',
    input:100,cached:30,output:40},'response1']]);
  const legacy = setup({recordCost(metric){ calls.push([metric]); throw Error('offline'); }});
  assert.equal((await legacy.handler(req(photo))).status,200);
  assert.equal(calls[1][0].input,null);
  assert.equal(calls[1][0].build,'unknown');
});

test('saved database lookup and each permanent geocoder attempt have separate receipts', async () => {
  const address = {street:'120 Main St',city:'Test City',state:'CO',postalCode:'80000'};
  const events = [];
  let paid = 0;
  const t = setup({ recordCost: metric => events.push(metric.operation), findSavedStops: async () => [],
    fetch: async () => { paid++; return Response.json({features:[]}); } });
  await t.handler(req({action:'saved_stops',address}));
  assert.deepEqual(events,['saved_lookup']);
  await t.handler(req({action:'geocode',address}));
  assert.ok(paid > 0);
  assert.deepEqual(events.slice(1), Array(paid).fill('permanent_geocode'));
});

test('carrier column stays out of names on full and single-row pages without disturbing other fields', async () => {
  async function read(names, proNumber) {
    const shipments = names.map((consigneeName,i)=>({...row,proNumber,consigneeName,sourceRecordIndex:i+1}));
    const t = setup({fetch:async (_,options)=>{
      assert.match(JSON.parse(options.body).input[0].content,/R0.*PRO and CONSIGNEE/);
      return Response.json({status:'completed',output:[{content:[{type:'output_text',
        text:JSON.stringify({status:'complete',shipments})}]}]});
    }});
    const result = await (await t.handler(req(photo))).json();
    assert.deepEqual(result.shipments.map(s=>({...s,consigneeName:null})),shipments.map(s=>({...s,consigneeName:null})));
    return result.shipments.map(s=>s.consigneeName);
  }
  assert.deepEqual(await read(['R0  F AND H MINING','R0 GOLD MOUNTAIN GALLERY','R0 STORE 3760','R0 CHRISTY SPORTS'],null),
    ['F AND H MINING','GOLD MOUNTAIN GALLERY','STORE 3760','CHRISTY SPORTS']);
  assert.deepEqual(await read(['R0 CHRISTY SPORTS PLACERVILLE - 9'],'0123456789'),['CHRISTY SPORTS PLACERVILLE - 9']);
  assert.deepEqual(await read(['R0'],'0123456789'),[null]);
  const intact = ['RO WATER','ROSE','R0BOT','STUDIO R0','R01 SHOP',null];
  assert.deepEqual(await read(intact,'0123456789'),intact);
  assert.deepEqual(await read(['R0 DESIGN'],null),['R0 DESIGN']);
});
