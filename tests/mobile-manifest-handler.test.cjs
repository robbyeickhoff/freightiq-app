const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const cache={};function load(file){if(cache[file])return cache[file];const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports,require:n=>load(require('node:path').resolve(require('node:path').dirname(file),n)+(n.endsWith('.ts')?'':'.ts')),Request,Response,URL,AbortController,TextDecoder,Uint8Array,Set,setTimeout,clearTimeout});return cache[file]=exports;}const exportsObject=load(process.cwd()+'/supabase/functions/extract-mobile-manifest/handler.ts');
const {createManifestHandler,validExtraction}=exportsObject;
const row={sourceRecordIndex:1,consigneeName:'Test Dock',streetAddress:'120 Main St',city:'Test City',state:'CO',postalCode:'80000',proNumber:null,consigneeReviewState:'confident',addressReviewState:'confident'};
const req=body=>new Request('http://local/manifest',{method:'POST',headers:{Authorization:'Bearer local-test'},body:JSON.stringify(body)});
const photo={action:'extract',photo:{id:'page-1',dataUrl:'data:image/jpeg;base64,/9j/AAAA'}};
function setup(extra={}){let paid=0,reservations=0;const handler=createManifestHandler({identify:async()=> 'owner',ownerIds:['owner'],reserve:async()=>{reservations++;return true},openAIKey:'test-only',model:'test-model',mapboxToken:'test-only',permanentGeocoding:true,fetch:async()=>{paid++;return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({status:'complete',shipments:[row]})}]}]})},...extra});return{handler,counts:()=>({paid,reservations})};}
test('unauthorized and non-owner calls never reserve quota or call providers',async()=>{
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
