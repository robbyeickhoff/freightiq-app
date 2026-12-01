const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),path=require('node:path');
function service(){let rows=[],geocodes=0,fail=false;const reads=[],cache={};const point={id:'provider',name:'Delivery',address:'300 Denny Ct, Montrose, CO 81401',lat:38.48,lng:-107.87,freightIqStop:false};
 function load(file){if(cache[file])return cache[file];const exports={};const req=name=>{
  if(file.endsWith('/manifest-service.ts')&&name==='./supabase')return {supabase:{functions:{invoke:async(_name,{body,signal})=>{if(signal.aborted)throw Error('aborted');if(body.action!=='geocode')throw Error('Unexpected photo/access request');geocodes++;return {data:{candidates:[point],precise:true,autoCandidateId:point.id}}}}}};
  if(file.endsWith('/manifest-service.ts')&&name==='./freightiq-stop-reads')return {readGuardedFreightIq:async(op,args,signal)=>{reads.push({op,args,signal});if(fail||signal.aborted)throw Error('read failed');return typeof rows==='function'?rows(op,args):rows;}};
  if(file.endsWith('/manifest-service.ts')&&name==='./manifest-storage')return {manifestPhotoData:()=>{throw Error('Photo must not be read')}};
  return name.startsWith('.')?load(path.resolve(path.dirname(file),name)+'.ts'):require(name);
 };vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports,require:req,__DEV__:true,process,Response,Date,Set,Map,Error});return cache[file]=exports;}
 const out=load(path.resolve('utils/manifest-service.ts'));const stop={id:'manifest:a:1',name:'Black Dog Equipment',street:'300 Denny Ct',city:'Montrose',state:'CO',postalCode:'81401',shipments:[{sourcePhotoId:'a',sourceRecordIndex:1,consigneeReviewState:'confident',addressReviewState:'confident'}],reviewed:false,excluded:false,candidates:[]};
 return {out,stop,point,reads,setRows:v=>rows=v,setFailure:()=>fail=true,geocodes:()=>geocodes};
}
test('refresh discovers newly saved Black Dog, preserving draft evidence without geocoding or rereading photos',async()=>{
 const t=service(),signal=new AbortController().signal;const located=await t.out.resolveManifestStop(t.stop,signal);assert.equal(located.resolution.freightIqStop,false);assert.equal(t.geocodes(),1);
 t.setRows([{id:'black-dog',name:'Black Dog Equipment',address:t.point.address,lat:t.point.lat,lng:t.point.lng,city:'Montrose',state_code:'CO'}]);const refreshed=await t.out.resolveManifestStop(located,signal,true);
 assert.equal(refreshed.resolution.id,'black-dog');assert.equal(refreshed.resolution.freightIqStop,true);assert.equal(refreshed.shipments,located.shipments);assert.equal(refreshed.street,located.street);assert.equal(t.geocodes(),1);assert.ok(t.reads.every(r=>r.signal===signal));assert.ok(t.reads.some(r=>r.op==='route_stops'));
});
test('refresh keeps an existing selected private location when no saved delivery exists and does not mutate on failure',async()=>{
 const t=service(),signal=new AbortController().signal;const located=await t.out.resolveManifestStop(t.stop,signal);const before=JSON.stringify(located);const refreshed=await t.out.resolveManifestStop(located,signal,true);assert.equal(refreshed.resolution.id,located.resolution.id);assert.equal(t.geocodes(),1);t.setFailure();await assert.rejects(t.out.resolveManifestStop(located,signal,true));assert.equal(JSON.stringify(located),before);
});
test('live refresh clears a saved wrong tenant for explicit selection and searches names without unit/suffix dependence',async()=>{
 const t=service(),signal=new AbortController().signal;const a={id:'artistic',name:'Artistic Systems CO',address:'152 Society Dr A, Telluride, CO 81435',lat:37.93,lng:-107.84,city:'Telluride',state_code:'CO'};
 const b={...a,id:'distilling',name:'Telluride Distilling Company',address:'152 Society Dr Unit B, Telluride, CO 81435'};t.setRows([b,a]);const s={...t.stop,name:'ARTISTIC SYSTEMS LLC',street:'152 Society Dr',city:'Telluride',postalCode:'81435',resolution:{...b,freightIqStop:true}};
 const r=await t.out.resolveManifestStop(s,signal,true);assert.equal(r.resolution,undefined);assert.ok(r.candidates.some(c=>c.id==='artistic'));const confirmed=await t.out.resolveManifestStop({...r,confirmedSavedStop:{id:a.id,name:a.name,address:a.address}},signal,true);assert.equal(confirmed.resolution.id,'artistic');assert.equal(t.geocodes(),0);assert.ok(t.reads.some(r=>r.args.p_search_text==='152 society'));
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
 const confirmed=await t.out.resolveManifestStop({...pending,resolution:{...saved,freightIqStop:true},confirmedSavedStop:{id:saved.id,name:saved.name,address:saved.address}},signal,true);
 assert.equal(confirmed.resolution.id,saved.id);assert.equal(confirmed.name,stop.name);assert.equal(confirmed.postalCode,'81430');assert.equal(t.geocodes(),1);
});
