const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const cache={};function load(file){if(cache[file])return cache[file];const exports={};const req=(name)=>name.startsWith('.')?load(require('node:path').resolve(require('node:path').dirname(file),name)+(name.endsWith('.ts')?'':'.ts')):name.includes('async-storage')?{}:require(name);vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports,require:req,Date,Set,Map,Error});return cache[file]=exports;}
const root=process.cwd(),m=load(root+'/utils/manifest-intake.ts'),r=load(root+'/utils/todays-route.ts'),id=load(root+'/utils/manifest-identity.ts');
const shipment=(extra={})=>({sourceRecordIndex:1,consigneeName:'Acme',streetAddress:'120 North Main Street',city:'Ouray',state:'CO',postalCode:'81427',proNumber:null,consigneeReviewState:'confident',addressReviewState:'confident',...extra});
const page=(pid,rows)=>m.validateManifestPage({sourcePhotoId:pid,status:'complete',shipments:rows},pid);
test('duplicates across photos group, but suites and businesses remain separate',()=>{
 const stops=m.groupManifestPages([page('a',[shipment(),shipment({sourceRecordIndex:2,streetAddress:'120 North Main Street Suite 2'})]),page('b',[shipment(),shipment({sourceRecordIndex:2,consigneeName:'Other'})])]);
 assert.equal(stops.length,3);assert.equal(stops[0].shipments.length,2);
 assert.notEqual(id.normalizeManifestAddress('30 3/4 Road'),id.normalizeManifestAddress('303/4 Road'));
 assert.notEqual(id.normalizeManifestAddress('120 North Main St'),id.normalizeManifestAddress('120 South Main St'));
});
test('malformed, oversized, mismatched or duplicate record responses fail closed',()=>{
 for(const value of [{sourcePhotoId:'b',status:'complete',shipments:[]},{sourcePhotoId:'a',status:'complete',shipments:Array(101).fill(shipment())},{sourcePhotoId:'a',status:'complete',shipments:[shipment(),shipment()]},{sourcePhotoId:'a',status:'complete',shipments:[shipment({city:undefined})]}])assert.throws(()=>m.validateManifestPage(value,'a'));
});
test('unique exact delivery matches without promoting name-only or wrong-suite matches',()=>{
 const stop=m.groupManifestPages([page('a',[shipment()])])[0];const c={id:'saved',name:'Acme',address:'120 N Main St, Ouray, CO 81427',lat:38,lng:-108,freightIqStop:true};
 assert.equal(m.selectManifestMatch(stop,[c]).id,'saved');
 assert.equal(m.selectManifestMatch(stop,[{...c,address:'120 N Main St, Ouray, CO 81427 Unit 2'}]),undefined);
 assert.equal(m.selectManifestMatch(stop,[c,{...c,id:'other'}]),undefined);
 assert.equal(m.selectManifestMatch({...stop,shipments:[shipment({addressReviewState:'handwritten_correction'})]},[c]),undefined);
});
test('batch append preserves active/completed state, retries deduplicate and overflow changes nothing',()=>{
 const now=new Date();let route=r.addRouteStop(r.emptyTodayRoute(now),{id:'old',name:'Prior',address:'1 Oak St',lat:39,lng:-108},now).route;
 route=r.startRouteExecution(route,now);route=r.arriveAtRouteStop(route,'old','driver',now);
 const input={id:'private1',name:'Acme',address:'120 N Main St, Ouray, CO 81427',lat:38,lng:-108,freightIqStop:false};
 const appended=r.appendManifestStops(route,[input],now);assert.equal(appended.added,1);assert.equal(appended.route.execution,route.execution);assert.equal(appended.route.stops[0],route.stops[0]);
 const retry=r.appendManifestStops(appended.route,[{...input,id:'private2',address:'120 North Main Street, Ouray, CO 81427'}],now);assert.equal(retry.duplicates,1);assert.equal(retry.route,appended.route);
 const full={...route,stops:Array.from({length:50},(_,n)=>({...route.stops[0],id:'old'+n,name:'Prior'+n}))};const before=JSON.stringify(full);assert.throws(()=>r.appendManifestStops(full,[input],now),/Exclude 1/);assert.equal(JSON.stringify(full),before);
 assert.throws(()=>r.appendManifestStops({...route,date:'2001-01-01'},[input],now),/earlier/);
 const restored=r.parseTodayRoute(JSON.stringify(appended.route));assert.equal(restored.stops[1].manifestDeliveryKey,appended.route.stops[1].manifestDeliveryKey);
});
test('importing after a finished run creates a draft, without reviving completed stops',()=>{
 const now=new Date();let route=r.addRouteStop(r.emptyTodayRoute(now),{id:'old',name:'Old',address:'1 Main St',lat:39,lng:-108},now).route;
 route=r.startRouteExecution(route,now);route=r.setRouteStopCompleted(route,'old',true,now);
 const result=r.appendManifestStops(route,[{id:'new',name:'New',address:'2 Main St',lat:39,lng:-108}],now);
 assert.equal(result.route.execution.status,'draft');assert.equal(result.route.stops[0].status,'completed');
 assert.equal(r.parseTodayRoute(JSON.stringify(result.route)).execution.status,'draft');
});
test('address choices collapse duplicate points but preserve suites, businesses and separate entrances',()=>{
 const c={id:'saved',name:'Acme',address:'120 N Main St, Ouray, CO 81427',lat:38,lng:-108,freightIqStop:true};
 const stop=m.groupManifestPages([page('a',[shipment()])])[0];
 assert.equal(m.selectManifestMatch(stop,[c]).id,'saved');
 const provider={...c,id:'provider',freightIqStop:false,address:c.address+', United States'};
 assert.deepEqual(Array.from(m.manifestLocationChoices([provider,c,{...provider,id:'repeat'}]), v=>v.id), ['saved','provider']);
 assert.equal(m.manifestLocationChoices([c,{...c,id:'other',name:'Other business'}, {...provider,id:'suite',address:c.address+' Unit 2'}, {...provider,id:'entrance',lat:38.001}]).length,4);
 assert.equal(m.selectManifestMatch(stop,[c,{...c,id:'other',name:'Other business'}]),undefined);
});
test('manifest choices stay in the supplied town and state, normalizing full state names',()=>{
 const stop=m.groupManifestPages([page('a',[shipment()])])[0];
 const c={id:'local',name:'120 Main',address:'120 North Main Street, Ouray, Colorado 81427, United States',lat:38,lng:-108,freightIqStop:false};
 const candidates=[c,{...c,id:'other-town',address:'120 N Main St, Estes Park, Colorado 80517, United States'},{...c,id:'other-state',address:'120 N Main St, Ouray, Utah 81427, United States'}];
 assert.equal(m.manifestChoicesForStop({...stop,candidates}).length,1);
 assert.equal(m.manifestChoicesForStop({...stop,candidates})[0].id,'local');
 assert.equal(id.normalizeManifestAddress(c.address),id.normalizeManifestAddress('120 N Main St, Ouray, CO 81427'));
 assert.equal(m.selectManifestMatch(stop,[{...c,name:'Acme',freightIqStop:true}]).id,'local');
 assert.equal(m.manifestChoicesForStop({...stop,candidates:[{...c,address:'120 N Main St, Estes Park, CO 80517'}]}).length,0);
});
test('review messages distinguish a different delivery name from an unmatched saved stop',()=>{
 const stop=m.groupManifestPages([page('a',[shipment()])])[0];
 const c={id:'saved',name:'Tree Business',address:'120 N Main St, Ouray, CO 81427',lat:38,lng:-108,freightIqStop:true};
 assert.match(m.manifestReviewMessage({...stop,candidates:[c]}),/delivery name differs/);
 assert.match(m.manifestReviewMessage({...stop,resolution:{...c,freightIqStop:false}}),/no saved FreightIQ stop was matched/);
 assert.equal(m.manifestReviewMessage({...stop,resolution:c}),undefined);
 assert.equal(m.manifestReviewMessage({...stop,excluded:true}),undefined);
});
test('mailing-town differences retain exact street/state/ZIP matches without admitting unrelated addresses',()=>{
 const stop={...m.groupManifestPages([page('a',[shipment()])])[0],street:'365 Whispering Pines Dr',city:'Ouray',postalCode:'81427'};
 const c={id:'border',name:'Acme',address:'365 Whispering Pines Drive, Ridgway, Colorado 81427, United States',lat:38,lng:-108,freightIqStop:true};
 assert.equal(m.manifestChoicesForStop({...stop,candidates:[c]}).length,1);
 assert.equal(m.selectManifestMatch(stop,[c]),undefined);
 assert.match(m.manifestReviewMessage({...stop,candidates:[{...c,freightIqStop:false}]}),/Listed under Ridgway/);
 for(const address of ['365 Whispering Pines Dr, Ridgway, CO 81432','366 Whispering Pines Dr, Ridgway, CO 81427','365 Whispering Pines Dr, Ridgway, UT 81427']) {
   assert.equal(m.manifestChoicesForStop({...stop,candidates:[{...c,address}]}).length,0,address);
 }
 assert.equal(m.manifestChoicesForStop({...stop,postalCode:'',candidates:[c]}).length,0);
 const mountain={...stop,street:'120 Mountain Village Blvd',city:'Telluride',postalCode:'81435'};
 const village={...c,address:'120 Mountain Village Boulevard, Mountain Village, Colorado 81435, United States'};
 assert.equal(m.selectManifestMatch(mountain,[village]),undefined);
 assert.equal(m.manifestChoicesForStop({...mountain,city:'Mtn Village',candidates:[village]}).length,1);
 const elsewhere={...stop,city:'Postal Town',street:'10 Oak St',postalCode:'12345'};
 assert.equal(m.manifestChoicesForStop({...elsewhere,candidates:[{...c,address:'10 Oak Street, Border Town, CO 12345'}]}).length,1);
 assert.equal(m.selectManifestMatch(stop,[c,{...c,id:'other'}]),undefined);
});
test('shortened business names and OCR spelling match only at the same delivery address',()=>{
 const stop={...m.groupManifestPages([page('a',[shipment()])])[0],name:'FAIRMONT HERITAGE FRANZ KLAMME',street:'567 MOUNTAIN VILLAGE BLVD',city:'MOUNTAIN VILLAGE',postalCode:'81435-9555'};
 const c={id:'franz',name:'Fairmont Heritage Place - Franz Klammer Lodge',address:'567 Mountain Village Blvd, Mountain Village, Colorado 81435, United States',lat:38,lng:-108,freightIqStop:true};
 assert.equal(m.selectManifestMatch(stop,[c]).id,'franz');
 const postalTown = {...stop,city:'TELLURIDE'};
 assert.equal(m.selectManifestMatch(postalTown,[c]),undefined);
 assert.equal(m.manifestChoicesForStop({...postalTown,candidates:[c]})[0].id,'franz');
 assert.equal(m.manifestNamesCompatible('Ouray County Sheriffs Officer','Ouray County Sheriff’s Office'),true);
 assert.equal(m.manifestNamesCompatible('Christy Sports','Christy Sports - Placerville'),true);
 assert.equal(m.manifestNamesCompatible('Rachel Ross','Sav A Tree (Aspen Tree Services)'),false);
 assert.equal(m.manifestNamesCompatible('Acme Plumbing','Acme Roofing'),false);
 assert.equal(m.manifestNamesCompatible('Fairmont North Lodge','Fairmont South Lodge'),false);
 assert.equal(m.manifestNamesCompatible('Fairmont','Fairmont Heritage Place'),false);
 const wrong={...c,id:'wrong-number',address:c.address.replace('567','688')};
 assert.equal(m.selectManifestMatch(stop,[wrong]),undefined);
 assert.equal(m.manifestChoicesForStop({...stop,candidates:[c,wrong]}).length,1);
 assert.equal(m.selectManifestMatch(stop,[c,{...c,id:'ambiguous'}]),undefined);
 assert.equal(m.selectManifestMatch({...stop,street:stop.street+' Unit 2'},[{...c,address:c.address.replace('Blvd,','Blvd Unit 3,')}]),undefined);
 const pending={...stop,candidates:[c],issue:'Old name mismatch'};
 const manual={...pending,id:'manual',resolution:{...c,id:'driver-choice'},confirmedSavedStop:{...c,id:'driver-choice'}};
 const excluded={...pending,id:'excluded',excluded:true};
 const refreshed=m.refreshManifestSavedMatches([pending,manual,excluded]);
 assert.equal(refreshed[0].resolution.id,'franz');assert.equal(refreshed[0].issue,undefined);
 assert.equal(refreshed[1],manual);assert.equal(refreshed[2],excluded);
 assert.equal(refreshed[0].name,pending.name);assert.equal(refreshed[0].street,pending.street);
});
test('saved street-only addresses use structured locality without relaxing unit or town checks',()=>{
 const stop={...m.groupManifestPages([page('a',[shipment()])])[0],name:'SAN JUAN SOUND AND VISION',street:'305 SOCIETY DR STE A2',city:'Telluride',postalCode:'81435'};
 const c={id:'san-juan',name:'San Juan Sound & Vision',address:'305 Society Dr Unit A2',city:'Telluride',state_code:'CO',country_code:'US',lat:38,lng:-108,freightIqStop:true};
 assert.equal(m.selectManifestMatch(stop,[c]).id,'san-juan');
 assert.equal(m.manifestChoicesForStop({...stop,candidates:[c]}).length,1);
 for(const change of [{city:'Montrose'},{state_code:'UT'},{address:'305 Society Dr Unit B2'},{address:'306 Society Dr Unit A2'},{city:null},{state_code:null}])assert.equal(m.selectManifestMatch(stop,[{...c,...change}]),undefined);
 assert.equal(m.selectManifestMatch(stop,[{...c,freightIqStop:false}]),undefined);
});
test('unit-first paperwork matches the same saved unit without confusing unit numbers',()=>{
 const stop={...m.groupManifestPages([page('a',[shipment()])])[0],name:'SAN JUAN SOUND AND VISION',street:'STE A2, 305 SOCIETY DR',city:'Telluride',postalCode:'81435'};
 const c={id:'san-juan',name:'San Juan Sound & Vision',address:'305 Society Dr Unit A2',city:'Telluride',state_code:'CO',lat:38,lng:-108,freightIqStop:true};
 assert.equal(m.selectManifestMatch(stop,[c]).id,'san-juan');
 assert.equal(m.selectManifestMatch({...stop,street:'STE B2, 305 SOCIETY DR'},[c]),undefined);
 assert.notEqual(id.normalizeManifestStreet('Unit 102B, 560 Mountain Village Blvd'),id.normalizeManifestStreet('Unit 1028, 560 Mountain Village Blvd'));
});
test('missing apostrophes match the same business at a unique saved address', () => {
  const stop = m.groupManifestPages([page('ruths', [shipment({
    consigneeName: 'RUTHS TOFFEE', streetAddress: '584 MAIN ST',
    city: 'NUCLA', postalCode: '81424',
  })])])[0];
  const saved = {
    id: 'ruths-toffee', name: 'Ruth’s Toffee', address: '584 Main St, Nucla, CO 81424',
    lat: 38, lng: -108, freightIqStop: true,
  };

  for (const name of ['Ruth’s Toffee', "Ruth's Toffee"]) {
    assert.equal(m.selectManifestMatch(stop, [{ ...saved, name }])?.id, saved.id);
  }
  assert.equal(m.manifestSavedStopComparison(stop, saved).differences.name, false);
  assert.equal(m.selectManifestMatch(stop, [{ ...saved, name: 'Another Business' }]), undefined);
  assert.equal(m.selectManifestMatch({ ...stop, street: '585 MAIN ST' }, [saved]), undefined);
  assert.equal(m.selectManifestMatch(stop, [saved, { ...saved, id: 'another-tenant' }]), undefined);
});
test('a different recipient name requires confirmation and keeps the saved choice available',()=>{
 const stop={...m.groupManifestPages([page('a',[shipment()])])[0],name:'ROBYN SHAW TWEED',street:'151 S PINE ST',city:'Telluride',postalCode:'81435'};
 const c={id:'tweed',name:'Tweed Interiors',address:'151 S Pine St, Telluride, Colorado 81435, United States',lat:38,lng:-108,freightIqStop:true};
 const point={...c,id:'provider',name:c.address,lat:38.001,freightIqStop:false};
 assert.equal(m.selectManifestMatch(stop,[c]),undefined);
 assert.equal(m.selectManifestMatch({...stop,confirmedSavedStop:c},[c]).id,'tweed');
 assert.deepEqual(Array.from(m.manifestChoicesForStop({...stop,candidates:[point,c]}), v=>v.id), ['tweed','provider']);
 assert.equal(m.manifestChoicesForStop({...stop,candidates:[point,c]})[0].id,'tweed');
 assert.equal(m.selectManifestMatch(stop,[c,{...c,id:'second',name:'Tweed Design'}]),undefined);
 for(const change of [{street:'151 N Pine St'},{postalCode:'81432'}])assert.equal(m.selectManifestMatch({...stop,...change},[c]),undefined);
 assert.equal(m.selectManifestMatch({...stop,name:'Unrelated Recipient'},[c]),undefined);
 assert.equal(m.manifestChoicesForStop({...stop,candidates:[point]}).length,1);
});

test('a unique exact saved address with a different name requires explicit confirmation',()=>{
 const stop={...m.groupManifestPages([page('a',[shipment()])])[0],name:'RACHEL ROSS',street:'101 Campbell Ln',city:'Ridgway',postalCode:'81432'};
 const saved={id:'sav-a-tree',name:'Sav A Tree (Aspen Tree Services)',address:'101 Campbell Lane, Ridgway, Colorado 81432, United States',lat:38,lng:-108,freightIqStop:true};
 assert.equal(m.selectManifestMatch(stop,[saved]),undefined);
 assert.equal(m.selectManifestMatch({...stop,confirmedSavedStop:saved},[saved]).id,'sav-a-tree');
 assert.equal(m.selectManifestMatch(stop,[saved,{...saved,id:'other',name:'Another Business'}]),undefined);
 assert.equal(m.selectManifestMatch({...stop,name:'Another Business'},[saved,{...saved,id:'other',name:'Another Business'}]),undefined);
 for(const change of [{street:'102 Campbell Ln'},{state:'UT'},{postalCode:'81435'}])assert.equal(m.selectManifestMatch({...stop,...change},[saved]),undefined);
 const pending={...stop,candidates:[saved],confirmedSavedStop:saved};const refreshed=m.refreshManifestSavedMatches([pending])[0];
 assert.equal(refreshed.resolution.id,'sav-a-tree');assert.equal(refreshed.name,'RACHEL ROSS');
 assert.equal(m.selectManifestMatch({...stop,shipments:[shipment({addressReviewState:'needs_review'})]},[saved]),undefined);
});
test('saved-stop discovery searches street prefixes independently of suffix/unit spelling',()=>{
 const stop={street:'101 CAMPBELL LN',name:'RACHEL ROSS'};
 const queries=m.manifestSavedStopQueries(stop);
 assert.equal(queries[0],'101 campbell');assert.equal(queries.length,3);
 assert.ok(m.manifestSavedStopQueries({...stop,street:'STE A2, 305 SOCIETY DR'}).includes('305 society'));
 assert.ok(m.manifestSavedStopQueries({...stop,street:'100 30 3/4 ROAD'}).includes('100 30 3/4'));
 assert.ok(m.manifestSavedStopQueries({...stop,street:'101 North Campbell Lane'}).includes('101 n campbell'));
 assert.ok(m.manifestSavedStopQueries({...stop,street:'101 CAMPBELL LANE'}).includes('101 campbell'));
 assert.ok(m.manifestSavedStopQueries({...stop,street:'101 Campbell Ln Unit 2'}).includes('101 campbell'));
 assert.equal(new Set(queries).size,queries.length);
});

test('missing units do not block saved matches; explicit conflicts and tenant ambiguity do',()=>{
 const stop={...m.groupManifestPages([page('a',[shipment()])])[0],name:'Acme',street:'120 Main St'};
 const saved={id:'unit2',name:'Acme',address:'120 Main Street Suite 2, Ouray, CO 81427',lat:38,lng:-108,freightIqStop:true};
 assert.equal(m.selectManifestMatch(stop,[saved]),undefined);
 assert.equal(m.manifestChoicesForStop({...stop,candidates:[saved]})[0].id,'unit2');
 assert.equal(m.selectManifestMatch({...stop,street:'120 Main St Unit 3'},[saved]),undefined);
 const other={...saved,id:'unit3',name:'Other Business',address:'120 Main St Unit 3, Ouray, CO 81427'};
 assert.equal(m.selectManifestMatch({...stop,name:'Unknown Recipient'},[saved,other]),undefined);
 assert.equal(m.selectManifestMatch(stop,[saved,other]),undefined);
 assert.equal(m.selectManifestMatch({...stop,confirmedSavedStop:saved},[saved,other]).id,'unit2');
 assert.equal(m.selectManifestMatch({...stop,street:'120 Main St Apt 2'},[{...saved,address:'120 Main St, Ouray, CO 81427'}]),undefined);
});
test('one street typo is tolerated with matching business identity and ambiguity remains reviewable',()=>{
 const stop={...m.groupManifestPages([page('a',[shipment()])])[0],street:'101 Campbel Lane',city:'Ridgway',postalCode:'81432'};
 const saved={id:'saved',name:'Acme',address:'101 Campbell Ln, Ridgway, CO 81432',lat:38,lng:-108,freightIqStop:true};
 assert.equal(m.selectManifestMatch(stop,[saved]),undefined);
 assert.equal(m.selectManifestMatch({...stop,street:'101 Campblel Ln'},[saved]),undefined);
 assert.equal(m.selectManifestMatch({...stop,street:'101 Cmpbll Ln'},[saved]),undefined);
 assert.equal(m.selectManifestMatch({...stop,street:'102 Campbell Ln'},[saved]),undefined);
 assert.equal(m.selectManifestMatch({...stop,street:'101 Campbell Rd'},[saved]),undefined);
 assert.equal(m.selectManifestMatch(stop,[saved,{...saved,id:'second'}]),undefined);
 const exact={...saved,id:'exact',address:'101 Campbel Ln, Ridgway, CO 81432'};
 assert.equal(m.selectManifestMatch(stop,[saved,exact]),undefined);
 assert.equal(m.manifestChoicesForStop({...stop,candidates:[saved]}).length,1);
});

test('routes with older stored delivery keys still deduplicate after address vocabulary upgrades',()=>{
 const now=new Date();let route=r.addRouteStop(r.emptyTodayRoute(now),{id:'old',name:'Acme',address:'151 S Pine St, Telluride CO 81435',lat:38,lng:-108,manifestDeliveryKey:'acme|151 s pine st telluride co 81435'},now).route;
 const result=r.appendManifestStops(route,[{id:'new',name:'Acme',address:'151 South Pine Street, Telluride CO 81435',lat:38,lng:-108}],now);
 assert.equal(result.duplicates,1);assert.equal(result.added,0);
});

test('business identity distinguishes Artistic Systems A from Distilling B with an omitted manifest unit',()=>{
 const stop={...m.groupManifestPages([page('a',[shipment()])])[0],name:'ARTISTIC SYSTEMS, LLC',street:'152 Society Dr',city:'Telluride',postalCode:'81435'};
 const artistic={id:'artistic',name:'Artistic Systems CO',address:'152 Society Dr A, Telluride, Colorado 81435, United States',lat:38,lng:-108,freightIqStop:true};
 const distilling={...artistic,id:'distilling',name:'Telluride Distilling Company',address:'152 Society Drive, Unit B, Telluride, CO 81435'};
 assert.equal(m.selectManifestMatch(stop,[distilling,artistic]),undefined);
 assert.equal(m.selectManifestMatch({...stop,street:'152 Society Dr Unit A'},[distilling,artistic])?.id,'artistic');
 assert.equal(m.selectManifestMatch({...stop,confirmedSavedStop:artistic},[distilling,artistic])?.id,'artistic');
 assert.equal(m.selectManifestMatch(stop,[distilling]),undefined);
 assert.equal(m.selectManifestMatch({...stop,street:'152 Society Dr Unit B'},[artistic]),undefined);
 const old={...stop,candidates:[distilling,artistic],resolution:distilling};
 assert.equal(m.refreshManifestSavedMatches([old])[0].resolution,undefined);
});
test('incomplete saved business addresses require strong name, matching locality and nearby map evidence',()=>{
 const point={id:'provider',name:'Delivery',address:'398 S Davis St, Telluride, CO 81435',lat:37.936,lng:-107.817,freightIqStop:false};
 const stop={...m.groupManifestPages([page('a',[shipment()])])[0],name:'Element 52 LLC',street:'398 S Davis St',city:'Telluride',postalCode:'81435',candidates:[point]};
 const saved={...point,id:'element',name:'Element 52',address:'Telluride, Colorado 81435, United States',city:'Telluride',state_code:'CO',freightIqStop:true};
 assert.equal(m.selectManifestMatch(stop,[saved])?.id,'element');
 assert.equal(m.manifestChoicesForStop({...stop,candidates:[saved,point]})[0].id,'element');
 for(const other of [{...saved,lat:38.1},{...saved,city:'Montrose'},{...saved,state_code:'UT'},{...saved,name:'Element 53'},{...saved,address:'999 Main St, Telluride, CO 81435'}]) assert.equal(m.selectManifestMatch(stop,[other]),undefined);
 assert.equal(m.selectManifestMatch({...stop,candidates:[]},[saved]),undefined);
 assert.equal(m.selectManifestMatch(stop,[saved,{...saved,id:'another-branch'}]),undefined);
});
test('confirmed same delivery merges shipment evidence and keeps explicit unit, order, exclusions and manual splits',()=>{
 const saved={id:'artistic',name:'Artistic Systems',address:'152 Society Dr A, Telluride, CO 81435',lat:38,lng:-108,freightIqStop:true};
 const make=(pid,street)=>({...m.groupManifestPages([page(pid,[shipment({consigneeName:'Artistic Systems',streetAddress:street,city:'Telluride',postalCode:'81435'})])])[0],resolution:saved});
 const left=make('a','152 Society Dr'),right=make('b','152 Society Dr Unit A');
 const before=JSON.stringify([left,right]);const merged=m.coalesceManifestStops([left,right]);
 assert.equal(merged.length,1);assert.equal(merged[0].id,left.id);assert.equal(merged[0].shipments.length,2);assert.equal(merged[0].street,right.street);assert.equal(merged[0].resolution.id,'artistic');assert.equal(JSON.stringify([left,right]),before);
 assert.equal(m.coalesceManifestStops(merged)[0].shipments.length,2);
 assert.equal(m.coalesceManifestStops([left,{...right,excluded:true}]).length,2);
 assert.equal(m.coalesceManifestStops([right,make('c','152 Society Dr Unit B')]).length,2);
 assert.equal(m.coalesceManifestStops([left,right,make('c','152 Society Dr Unit B')]).length,3);
 assert.equal(m.coalesceManifestStops([left,make('c','999 Society Dr')]).length,2);
 const split=m.splitManifestStop(merged[0]).map(s=>({...s,resolution:saved}));assert.equal(m.coalesceManifestStops(split).length,2);
});
test('bare letter unit normalization never reinterprets directions, avenue names or numbered roads',()=>{
 const a=load(root+'/utils/address-identity.ts');
 assert.equal(a.normalizeStreet('152 Society Dr A'),a.normalizeStreet('152 Society Drive Unit A'));
 assert.equal(a.normalizeStreet('152 Society Dr N'),'152 society dr n');
 assert.equal(a.normalizeStreet('123 Avenue A'),'123 ave a');
 assert.equal(a.normalizeStreet('123 County Road A'),'123 county rd a');
 assert.equal(a.normalizeStreet('123 County Road 12'),'123 county rd 12');
 assert.equal(a.sameStreetAddress('152 Society Dr A','152 Society Dr Unit B'),false);
});

test('manual merge selects nonadjacent entries and retains source identity, order and every shipment',()=>{
 const make=(id,name)=>({...m.groupManifestPages([page(id,[shipment({consigneeName:name})])])[0],id,resolution:{id:'saved-'+id,freightIqStop:true}});
 const stops=[make('a','First'),make('b','Middle'),make('c','Last')],before=JSON.stringify(stops);
 const forward=m.mergeSelectedManifestStops(stops,'a','c');assert.equal(forward.map(s=>s.id).join(','),'a,b');assert.equal(forward[0].name,'First');assert.equal(forward[0].shipments.length,2);assert.equal(forward[0].resolution,undefined);assert.equal(forward[0].reviewed,false);assert.equal(forward[1],stops[1]);
 const backward=m.mergeSelectedManifestStops(stops,'c','a');assert.equal(backward.map(s=>s.id).join(','),'b,c');assert.equal(backward[1].name,'Last');assert.equal(backward[1].shipments.length,2);assert.equal(JSON.stringify(stops),before);
});
test('manual merge rejects self, stale and excluded selections without modifying the list',()=>{
 const stops=m.groupManifestPages([page('a',[shipment()]),page('b',[shipment({consigneeName:'Other'})])]);const before=JSON.stringify(stops);
 for(const [source,target] of [[stops[0].id,stops[0].id],[stops[0].id,'missing'],['missing',stops[0].id]])assert.throws(()=>m.mergeSelectedManifestStops(stops,source,target));
 assert.throws(()=>m.mergeSelectedManifestStops([{...stops[0],excluded:true},stops[1]],stops[0].id,stops[1].id));
 assert.throws(()=>m.mergeSelectedManifestStops([stops[0],{...stops[1],excluded:true}],stops[0].id,stops[1].id));assert.equal(JSON.stringify(stops),before);
});

test('Clarks cannot silently become BCC; confirmation is tied to the eligible saved identity',()=>{
 const stop={...m.groupManifestPages([page('clarks',[shipment()])])[0],name:"Clark's Market",street:'700 W Colorado Ave',city:'Telluride',postalCode:'81435'};
 const bcc={id:'bcc',name:'BCC Construction',address:'700 West Colorado Avenue, Telluride, CO 81435',lat:37.937,lng:-107.82,freightIqStop:true};
 assert.equal(m.selectManifestMatch(stop,[bcc]),undefined);
 assert.equal(m.manifestChoicesForStop({...stop,candidates:[bcc]})[0].id,'bcc');
 const confirmed={...stop,confirmedSavedStop:{id:bcc.id,name:bcc.name,address:bcc.address},candidates:[bcc],resolution:bcc};
 assert.equal(m.selectManifestMatch(confirmed,[bcc]).id,'bcc');
 assert.equal(m.selectManifestMatch(confirmed,[{...bcc,name:'Changed Business'}]),undefined);
 assert.equal(m.selectManifestMatch({...confirmed,street:'701 W Colorado Ave'},[bcc]),undefined);
 assert.equal(m.selectManifestMatch({...confirmed,street:'700 W Colorado Ave Unit A'},[{...bcc,address:'700 W Colorado Ave Unit B, Telluride, CO 81435'}]),undefined);
 const restored=JSON.parse(JSON.stringify(confirmed));assert.equal(m.refreshManifestSavedMatches([restored])[0].resolution.id,'bcc');
 const legacy=m.refreshManifestSavedMatches([{...stop,candidates:[bcc],resolution:bcc}])[0];assert.equal(legacy.resolution,undefined);
 assert.equal(m.mergeManifestStops(confirmed,{...confirmed,id:'other'}).confirmedSavedStop,undefined);
});

test('Meredith Bagby postal-town conflict is offered nearby and requires explicit saved-stop confirmation',()=>{
 const point={id:'provider',name:'6515 County Rd 60M',address:'6515 County Rd 60M, Placerville, CO 81430',lat:37.916925,lng:-107.955355,freightIqStop:false};
 const stop={...m.groupManifestPages([page('meredith',[shipment()])])[0],name:'MEREDITH BAGBY',street:'6515 COUNTY RD 60M',city:'PLACERVILLE',state:'CO',postalCode:'81430',candidates:[point]};
 const saved={...point,id:'1790031046937',name:'Residential Remodel Silver Pick Rd',address:'6515 County Road 60m, Telluride, Colorado 81435, United States',freightIqStop:true};
 const pending={...stop,candidates:[saved,point]};
 assert.equal(m.manifestSameDeliveryAddress(stop,saved),false);
 assert.equal(m.manifestPossibleSavedMatch(pending,saved),true);
 assert.equal(m.selectManifestMatch(pending,[saved]),undefined);
 assert.equal(m.selectManifestMatch({...pending,name:saved.name},[saved]),undefined);
 assert.ok(m.manifestChoicesForStop(pending).some(c=>c.id===saved.id));
 assert.ok(m.manifestChoicesForStop(pending).some(c=>c.id===point.id));
 assert.equal(m.manifestReviewMessage(pending),'Possible saved stop match. Confirm location.');
 assert.match(m.manifestCandidateTownNote(pending,saved),/Town or ZIP differs/);
 const confirmed={...pending,resolution:saved,confirmedSavedStop:{id:saved.id,name:saved.name,address:saved.address}};
 assert.equal(m.selectManifestMatch(confirmed,[saved]).id,saved.id);
 const restored=JSON.parse(JSON.stringify(confirmed));assert.equal(m.refreshManifestSavedMatches([restored])[0].resolution.id,saved.id);
 assert.equal(restored.city,'PLACERVILLE');assert.equal(restored.postalCode,'81430');assert.equal(restored.name,'MEREDITH BAGBY');
 assert.equal(m.selectManifestMatch(confirmed,[{...saved,name:'Changed saved identity'}]),undefined);
 for(const other of [{...saved,address:saved.address.replace('6515','6516')},{...saved,address:saved.address.replace('Colorado','Utah')},{...saved,lat:38.2},{...saved,address:saved.address.replace('60m','60n')},{...saved,address:saved.address.replace('Road','Lane')}]) {
   assert.equal(m.manifestPossibleSavedMatch(pending,other),false,other.address);
   assert.equal(m.manifestChoicesForStop({...pending,candidates:[other,point]}).some(c=>c.id===other.id),false);
 }
 assert.equal(m.manifestPossibleSavedMatch({...pending,candidates:[saved]},saved),false);
 assert.equal(m.manifestPossibleSavedMatch({...pending,street:stop.street+' Unit A'},{...saved,address:saved.address.replace('60m,','60m Unit B,')}),false);
 assert.equal(m.manifestPossibleSavedMatch({...pending,street:'6515 N Main St'},{...saved,address:'6515 S Main St, Telluride, CO 81435'}),false);
});

test('photo uncertainty explains the confirmation action before any saved-stop search',()=>{
 const stop=m.groupManifestPages([page('review-copy',[shipment()])])[0];
 const uncertain={...stop,reviewed:false,shipments:stop.shipments.map(s=>({...s,addressReviewState:'needs_review'}))};
 const message=m.manifestReviewMessage(uncertain);
 assert.match(message,/Tap Review Details, then Save and Find Location/);
 assert.doesNotMatch(message,/No matching|not found/i);
});

test('a confidently read address can surface a truncated-name match for confirmation',()=>{
 const stop=m.groupManifestPages([page('name-review',[shipment({
   consigneeName:'Fortenberry & Ricks Constructi',consigneeReviewState:'needs_review',
 })])])[0];
 const saved={id:'saved',name:'Fortenberry and Ricks Construction',address:'120 N Main St, Ouray, CO 81427',lat:38,lng:-108,freightIqStop:true};
 const candidates=[saved,{...saved,id:'other',name:'Different Construction'},
   {...saved,id:'unit',address:'120 N Main St Unit 2, Ouray, CO 81427'},
   {...saved,id:'private',freightIqStop:false}];
 assert.equal(m.manifestNeedsReview(stop),true);
 assert.equal(m.manifestCanLookUpLocation(stop),true);
 assert.deepEqual(Array.from(m.manifestChoicesForStop({...stop,candidates}),c=>c.id),['saved','unit','other','private']);
 assert.equal(m.selectManifestMatch(stop,candidates),undefined);
 const confirmed={...stop,reviewed:true,confirmedSavedStop:saved};
 assert.equal(m.selectManifestMatch(confirmed,candidates).id,'saved');
 for(const incomplete of [{...stop,city:''},{...stop,shipments:stop.shipments.map(s=>({...s,addressReviewState:'unreadable'}))}]) {
   assert.equal(m.manifestCanLookUpLocation(incomplete),false);
   assert.equal(m.manifestChoicesForStop({...incomplete,candidates}).length,0);
 }
});

test('manifest replacement resets only the route, deduplicates new entries and rejects unsafe replacement',()=>{
 const now=new Date('2026-12-01T12:00:00Z');
 const input={id:'old',name:'Old stop',address:'1 Main St, Ouray, CO',lat:38,lng:-108,freightIqStop:true};
 let route=r.appendManifestStops(r.emptyTodayRoute(now),[input],now).route;
 route=r.setRouteStopCompleted(route,'old',true,now);
 const original=JSON.stringify(route);
 const fresh={...input,id:'new',name:'New stop',address:'2 Main St, Ouray, CO'};
 const result=r.replaceManifestStops(route,[fresh,fresh],route.updatedAt,now);
 assert.equal(result.added,1);assert.equal(result.duplicates,1);
 assert.equal(result.route.stops.length,1);assert.equal(result.route.stops[0].id,'new');
 assert.equal(result.route.stops[0].status,'upcoming');assert.equal(result.route.execution.status,'draft');
 assert.equal(JSON.stringify(route),original);
 assert.throws(()=>r.replaceManifestStops(route,[] ,route.updatedAt,now),/at least one/);
 assert.throws(()=>r.replaceManifestStops(route,[fresh],'outdated',now),/route changed/);
 assert.throws(()=>r.replaceManifestStops({...route,execution:{...route.execution,status:'active'}},[fresh],route.updatedAt,now),/End navigation/);
 assert.throws(()=>r.replaceManifestStops(route,[{...fresh,lat:NaN}],route.updatedAt,now),/valid delivery location/);
 const overflow=Array.from({length:51},(_,i)=>({...fresh,id:'new'+i,name:'Stop'+i,address:i+' Main St'}));
 assert.throws(()=>r.replaceManifestStops(route,overflow,route.updatedAt,now),/50 stops/);
 assert.equal(JSON.stringify(route),original);
});

test('saved stop confirmation highlights unit and locality changes instead of address formatting', () => {
  const stop = m.groupManifestPages([page('a', [shipment({
    consigneeName: 'ARTISTIC SYSTEMS LLC', streetAddress: '152 Society Drive',
    city: 'TELLURIDE', state: 'CO', postalCode: '81435-1234',
  })])])[0];
  const candidate = {
    id: 'saved', name: 'Artistic Systems', address: '152 Society Dr A, Telluride, Colorado 81435, United States',
    lat: 38, lng: -108, freightIqStop: true,
  };
  const comparison = m.manifestSavedStopComparison(stop, candidate);
  assert.equal(comparison.manifest.unit, '');
  assert.equal(comparison.savedStop.unit, 'A');
  assert.deepEqual(Object.keys(comparison.differences).filter(key => comparison.differences[key]), ['unit']);
  const differentTown = m.manifestSavedStopComparison(stop, {
    ...candidate, address: '152 Society Dr, Norwood, CO 81423',
  });
  assert.deepEqual(Object.keys(differentTown.differences).filter(key => differentTown.differences[key]), ['city', 'postal']);
  const explicitUnit = m.manifestSavedStopComparison({ ...stop, street: '152 Road A Unit 2' }, candidate);
  assert.match(explicitUnit.manifest.street, /\b(?:Road|Rd) A$/);
  assert.equal(explicitUnit.manifest.unit, '2');
});

test('handwritten street and office annotation offer saved stops for confirmation', () => {
 const base=m.groupManifestPages([page('annotated',[shipment()])])[0];
 for(const [street,name,savedAddress,savedName,state] of [
   ['110 Prospect Creek','TSG Ski and Golf','110 Prospect Creek Dr, Telluride, CO 81435','Telluride Ski and Golf','handwritten_correction'],
   ['457 Mountain Village Blvd, OFC','Mountain Lodge/Telluride','457 Mountain Village Blvd, Mountain Village, CO 81435','Mountain Lodge','confident'],
 ]) {
   const saved={id:'saved',name:savedName,address:savedAddress,lat:38,lng:-108,freightIqStop:true};
   const wrong={...saved,id:'wrong',address:savedAddress.replace(/^\d+/, '999')};
   const stop={...base,name,street,city:'Telluride',state:'CO',postalCode:'81435-9415',
     shipments:base.shipments.map(s=>({...s,addressReviewState:state})),candidates:[saved,wrong]};
   assert.equal(m.manifestCanLookUpLocation(stop),true);
   assert.deepEqual(Array.from(m.manifestChoicesForStop(stop),c=>c.id),['saved']);
   assert.equal(m.selectManifestMatch(stop,[saved]),undefined);
   assert.equal(m.selectManifestMatch({...stop,reviewed:true,confirmedSavedStop:saved},[saved]).id,'saved');
 }
});

test('short saved street spelling with the same nearby business is offered for confirmation', () => {
 const base=m.groupManifestPages([page('prospect',[shipment()])])[0];
 const saved={id:'saved',name:'Telluride Ski and Golf',address:'110 Prospect Dr, Telluride, CO 81435',lat:38,lng:-108,freightIqStop:true};
 const point={...saved,id:'provider',address:'110 Prospect Creek Dr, Telluride, CO 81435',freightIqStop:false};
 const stop={...base,name:'TSG Ski and Golf',street:'110 Prospect Creek Dr',city:'Telluride',state:'CO',postalCode:'81435',
   reviewed:true,candidates:[saved,point,{...saved,id:'other',name:'Other Business'}]};
 assert.ok(m.manifestSavedStopQueries(stop).includes('110 prospect'));
 assert.deepEqual(Array.from(m.manifestChoicesForStop(stop),c=>c.id),['saved','provider']);
 assert.equal(m.selectManifestMatch(stop,[saved]),undefined);
 assert.equal(m.selectManifestMatch({...stop,confirmedSavedStop:saved},[saved]).id,'saved');
});

test('actual TSG warehouse address matches handwriting and a retry with Dr for confirmation', () => {
 const base=m.groupManifestPages([page('warehouse',[shipment()])])[0];
 const saved={id:'warehouse',name:'Telluride Ski & Golf Warehouse',address:'110 Prospect Creek',
   city:'Telluride',state_code:'CO',lat:38,lng:-108,freightIqStop:true};
 const handwritten={...base,name:'TSG Ski and Golf',street:'110 Prospect Creek',city:'Telluride',state:'CO',postalCode:'81435',
   shipments:base.shipments.map(s=>({...s,addressReviewState:'handwritten_correction'})),candidates:[saved]};
 const edited={...handwritten,street:'110 Prospect Creek Dr',reviewed:true};
 for(const stop of [handwritten,edited]) {
   assert.equal(m.manifestCanLookUpLocation(stop),true);
   assert.deepEqual(Array.from(m.manifestChoicesForStop(stop),c=>c.id),['warehouse']);
   assert.equal(m.selectManifestMatch(stop,[saved]),undefined);
 }
});

test('edit lookup stays disabled for unchanged located deliveries and enables for meaningful edits', () => {
  const base = m.groupManifestPages([page('edit', [shipment()])])[0];
  const candidate = { id:'saved', name:'Acme', address:'120 N Main St, Ouray, CO 81427',
    lat:38, lng:-108, freightIqStop:true };
  const saved = { ...base, reviewed:true, candidates:[candidate], resolution:candidate };
  assert.equal(m.canSaveManifestDelivery(saved, { ...saved }), false);
  assert.equal(m.canSaveManifestDelivery(saved, { ...saved, street:'  '+saved.street+' ' }), false);
  for (const [field,value] of [['street','121 N Main St'], ['city','Ridgway'],
    ['state','UT'], ['postalCode','81428'], ['name','Acme Warehouse']]) {
    assert.equal(m.canSaveManifestDelivery(saved, { ...saved, [field]:value }), true);
  }
  assert.equal(m.canSaveManifestDelivery(saved, { ...saved, street:'' }), false);
  const pending = { ...saved, resolution:undefined };
  assert.equal(m.canSaveManifestDelivery(pending,pending), false);
  assert.equal(m.canSaveManifestDelivery(base,base), true);
  const needsReview = { ...pending, reviewed:false, shipments:[shipment({addressReviewState:'handwritten_correction'})] };
  assert.equal(m.canSaveManifestDelivery(needsReview,needsReview), true);
});

test('Inland Truck Parts combines only after both public addresses are confirmed, in either order',()=>{
 const rows=[
  ['All Terrain Motorsports','637 24 1/2 RD'],['CoorsTek Medical','2451 Riverside Pkwy'],
  ['Power Equipment Co','2329 River Rd'],['Power Equipment Co','2329 River Rd'],
  ['Accurate Insulation','2173 River Rd'],['INLAND TRUCK PARTS COMPANY - G','2192 H Rd'],
  ['INLAND TRUCK PARTS % DRIVETRAI','2192 H RD']
 ].map(([consigneeName,streetAddress],i)=>shipment({sourceRecordIndex:i+1,proNumber:String(10000+i),
  consigneeName,streetAddress,city:'Grand Junction',postalCode:'81505',addressReviewState:i>=5?'needs_review':'confident'}));
 const initial=m.groupManifestPages([page('second-route',rows)]);
 assert.equal(initial.length,6);
 const confirm=(s,i)=>({...s,reviewed:true,resolution:{id:'address-'+i,freightIqStop:false,
   name:'2192 H Road',address:'2192 H Road, Grand Junction, CO 81505',lat:39.1,lng:-108.6,
   street:i===4?'2192 H Rd':'2192 H Road',city:'Grand Junction',state_code:'CO',postal_code:'81505'}});
 for(const first of [4,5]){
  const once=m.coalesceManifestStops(initial.map((s,i)=>i===first?confirm(s,i):s));
  assert.equal(once.length,6);
  const merged=m.coalesceManifestStops(once.map((s,i)=>i===9-first?confirm(s,i):s));
  assert.equal(merged.length,5);
  assert.equal(merged[2].shipments.length,2);
  assert.equal(merged[4].id,initial[4].id);
  assert.equal(merged[4].resolution.id,'address-4');
  assert.deepEqual(Array.from(merged[4].shipments,s=>s.proNumber),['10005','10006']);
  assert.equal(m.manifestNeedsReview(merged[4]),false);
  assert.equal(m.refreshManifestSavedMatches(merged)[4].shipments.length,2);
  const split=m.splitManifestStop(merged[4]).map(confirm);
  assert.equal(m.coalesceManifestStops(split).length,2);
 }
 const left=confirm(initial[4],4),right=confirm(initial[5],5);
 for(const change of [{excluded:true},{reviewed:false},{keepSeparate:true},{name:'Inland Truck Service'},
    {name:'Inland Truck Parts West'},{street:'2192 H Rd Suite B'},{name:''}]){
  assert.equal(m.coalesceManifestStops([left,{...right,...change}]).length,2);
 }
 for(const point of [{freightIqStop:true},{street:'2193 H Rd'},{street:'2192 H Rd #2'},
    {city:'Fruita'},{state_code:'UT'},{postal_code:'81501'}]){
  assert.equal(m.coalesceManifestStops([left,{...right,resolution:{...right.resolution,...point}}]).length,2);
 }
 const suite=(s,unit)=>({...s,street:s.street+' Suite '+unit});
 assert.equal(m.coalesceManifestStops([suite(left,'A'),suite(right,'B')]).length,2);
 assert.equal(m.coalesceManifestStops([suite(left,'A'),suite(right,'A')]).length,1);
});

test('a blank manifest title uses only a resolved FreightIQ name and preserves the shipment',()=>{
 const saved={name:'FHE USA',freightIqStop:true};
 const row={name:'',candidates:[saved],shipments:[shipment({consigneeName:'FHE USA LLC'})]};
 assert.equal(m.manifestDisplayName(row),'');
 assert.equal(m.manifestDisplayName({...row,resolution:{...saved,freightIqStop:false}}),'');
 const accepted={...row,resolution:saved};
 assert.equal(m.manifestDisplayName(accepted),'FHE USA');
 assert.equal(m.manifestDisplayName({...accepted,name:'  '}),'FHE USA');
 assert.equal(m.manifestDisplayName({...accepted,name:'FHE USA LLC'}),'FHE USA LLC');
 assert.equal(accepted.name,'');
 assert.equal(accepted.shipments[0].consigneeName,'FHE USA LLC');
});

test('private grouping keeps ambiguous names, distinct care-of recipients and separate pins apart',()=>{
 function row(i,suffix){
   const name='Sample Mountain Equipment'+suffix;
   const s=m.groupManifestPages([page(String(i),[shipment({consigneeName:name})])])[0];
   return {...s,resolution:{id:'addr'+i,name,address:'120 North Main Street, Ouray, CO 81427',lat:38,lng:-108,freightIqStop:false}};
 }
 const a=row(1,''),b=row(2,' C/O North'),c=row(3,' C/O South');
 assert.equal(m.coalesceManifestStops([a,b]).length,1);
 assert.equal(m.coalesceManifestStops([a,b,c]).length,2);
 const confirmed={...b,reviewed:true};
 for(const rows of [[a,confirmed],[confirmed,a]]){
   const [merged]=m.coalesceManifestStops(rows);
   assert.equal(merged.id,rows[0].id);
   assert.equal(merged.resolution.id,confirmed.resolution.id);
   assert.equal(merged.shipments.length,2);
 }
 assert.equal(m.coalesceManifestStops([a,{...b,resolution:{...b.resolution,lat:38.01}}]).length,2);
 b.shipments[0].consigneeReviewState='needs_review';
 assert.equal(m.coalesceManifestStops([a,b]).length,2);
});

test('review shows Mountain Lodge once with a short address and keeps the original draft intact',()=>{
 const stop=m.groupManifestPages([page('lodge',[shipment({consigneeName:'MOUNTAIN LODGE/TELLURIDE',streetAddress:'457 MOUNTAIN VILLAGE BLVD',city:'Telluride',postalCode:'81435'})])])[0];
 const saved={id:'lodge',name:'Mountain Lodge',address:'457 Mountain Village Boulevard, Mountain Village, Colorado 81435, United States',lat:37.94,lng:-107.84,freightIqStop:true,city:'Mountain Village',state_code:'CO'};
 const point={...saved,id:'public',freightIqStop:false,address:'457 Mountain Village Blvd, Mountain Village, CO 81435',street:stop.street,localityVerified:true};
 stop.candidates=[saved,point];
 assert.equal(m.manifestChoicesForStop(stop).length,2);
 assert.deepEqual(Array.from(m.manifestReviewChoices(stop),c=>c.id),['lodge']);
 assert.equal(m.manifestChoiceAddress(saved),'457 Mountain Village Blvd\nMountain Village, CO 81435');
 assert.equal(m.manifestCandidateTownNote(stop,saved),'Verify city');
 assert.equal(stop.candidates.length,2);
 assert.equal(stop.resolution,undefined);
 const tenant={...saved,id:'tenant',name:'Other Business'};
 assert.deepEqual(Array.from(m.manifestReviewChoices({...stop,candidates:[saved,tenant,point]}),c=>c.id),['lodge','tenant','public']);
 const mailingTown={...point,address:'457 Mountain Village Blvd, Telluride, CO 81435',city:'Telluride'};
 assert.deepEqual(Array.from(m.manifestReviewChoices({...stop,candidates:[saved,mailingTown]}),c=>c.id),['lodge']);
 for(const address of ['457 Mountain Village Blvd, Mountain Village, CO 81436','457 Mountain Village Blvd Unit 2, Mountain Village, CO 81435']){
   const other={...point,address};
   assert.deepEqual(Array.from(m.manifestReviewChoices({...stop,candidates:[saved,other]}),c=>c.id),['lodge','public']);
 }
});

test('public directional choices remain separate and use compact addresses',()=>{
 const stop=m.groupManifestPages([page('badger',[shipment({streetAddress:'556 BADGER TRL S',city:'Ridgway',postalCode:'81432'})])])[0];
 stop.candidates=['S','N'].map(dir=>({id:dir,street:'556 '+dir+' Badger Trl',name:'',address:'556 '+dir+' Badger Trl, Ridgway, Colorado 81432, United States',state_code:'CO',lat:38,lng:-108,localityVerified:true,directionReviewRequired:true,freightIqStop:false}));
 const choices=m.manifestReviewChoices(stop);
 assert.deepEqual(Array.from(choices,c=>c.id),['S','N']);
 assert.equal(m.manifestChoiceAddress(choices[1]),'556 N Badger Trl\nRidgway, CO 81432');
 assert.equal(m.manifestCandidateTownNote(stop,choices[1]),'Different street direction');
});

test('Shumway keeps the address alongside The Peaks across city labels', () => {
 const stop = m.groupManifestPages([page('shumway', [shipment({consigneeName:'SHUMWAY CONSTRUCTION',
   streetAddress:'136 COUNTRY CLUB DR.',city:'Telluride',postalCode:'81435'})])])[0];
 const saved = {id:'peaks',name:'The Peaks Resort and Spa',city:'Mountain Village',state_code:'CO',
   address:'136 Country Club Dr. Mountain Village, Colorado 81435, United States',
   lat:37.94,lng:-107.85,freightIqStop:true};
 const point = {...saved,id:'public',freightIqStop:false,city:'Telluride',street:'136 Country Club Drive',
   address:'136 Country Club Dr, Telluride, CO 81435',localityVerified:true,lat:37.9408};
 stop.candidates = [saved,point];
 const ids = (...candidates) => Array.from(m.manifestReviewChoices({...stop,candidates}), c=>c.id);
 assert.deepEqual(ids(saved,point),['peaks','public']);
 assert.equal(m.manifestCandidateTownNote(stop,saved),'Verify city');
 assert.equal(stop.resolution,undefined);
 assert.equal(m.manifestChoicesForStop(stop).length,2);
 assert.deepEqual(ids(saved,{...saved,id:'tenant',name:'Another tenant'},point),['peaks','tenant','public']);
 for (const change of [
   {lat:37.941}, {lng:-107.852},
   {address:'136 Country Club Dr, Telluride, CO'},
   {address:'136 Country Club Dr, Telluride, CO 81436'},
   {address:'136 Country Club Dr Unit 2, Telluride, CO 81435'},
   {address:'136 Country Club Dr, Telluride, UT 81435'},
 ]) {
   assert.deepEqual(ids(saved,{...point,...change}),['peaks','public'],JSON.stringify(change));
 }
});

test('Todd spelling variants suggest once, preserving all three shipments on either merge path', () => {
 const rows = ['TODD PASTERNAK','TODD PASTEMAK','TODD PASTEMAK'].map((consigneeName,i) =>
  shipment({consigneeName, sourceRecordIndex:i+1, proNumber:String(100+i),
   streetAddress:i?'650 SOUTH PARK ROAD':'650 SOUTH PARK RD',city:'TELLURIDE',postalCode:'81435'}));
 const stops = m.groupManifestPages([page('todd',rows)]);
 const [first,second] = stops;
 const suggestions = m.manifestDuplicateSuggestions(stops);
 assert.equal(suggestions.size,1);
 assert.equal(suggestions.get(first.id),second);
 assert.deepEqual(Array.from(stops,s=>s.shipments.length),[1,2]);
 const saved = {freightIqStop:true,id:'same',name:'Todd',address:'650 S Park Rd, Telluride, CO 81435',lat:37.9,lng:-107.8};
 const storage = {...saved,name:'Telluride Storage'};
 const left = {...first,candidates:[storage,{...storage,id:'left-only'}]};
 const right = {...second,candidates:[{...storage}, {...storage,id:'right-only'}]};
 const [combined] = m.mergeSelectedManifestStops([left,right],left.id,right.id);
 assert.deepEqual(Array.from(m.manifestReviewChoices(combined),c=>c.id),['same','location:'+combined.id]);
 assert.equal(combined.resolution,undefined);
 assert.equal(combined.confirmedSavedStop,undefined);
 assert.equal(combined.reviewed,false);
 assert.equal(combined.shipments.length,3);
 const uncertain = {...right,shipments:right.shipments.map(s=>({...s,consigneeReviewState:'needs_review'}))};
 const review = m.mergeManifestStops(left,uncertain);
 assert.equal(m.manifestNeedsReview(review),true);
 assert.deepEqual(Array.from(m.manifestReviewChoices(review),c=>c.id),['same']);
 for(const change of [{street:'650 N PARK RD'},{street:'650 S PARK RD UNIT A'},
   {city:'OURAY'},{postalCode:'81427'},{candidates:[]},{resolution:storage},
   {candidates:[{...storage,freightIqStop:false}]}]) {
  assert.equal(m.mergeManifestStops(left,{...right,...change}).candidates.length,0,JSON.stringify(change));
 }
 for(const merged of [m.mergeSelectedManifestStops(stops,first.id,second.id),
                     m.coalesceManifestStops(stops.map(s=>({...s,resolution:saved})))]) {
  assert.equal(merged.length,1);
  assert.deepEqual(Array.from(merged[0].shipments,s=>s.proNumber),['100','101','102']);
  assert.equal(m.manifestDuplicateSuggestions(merged).size,0);
  assert.equal(m.manifestDuplicateSuggestions(m.splitManifestStop(merged[0])).size,0);
 }
 for(const change of [{name:'TODD SMITH'},{name:'BOB PASTEMAK'},{street:'650 N PARK RD'},
    {street:'650 S PARK RD UNIT A'},{city:'OURAY'},{postalCode:'81427'},{excluded:true},{keepSeparate:true}]) {
  assert.equal(m.manifestDuplicateSuggestions([first,{...second,...change}]).size,0,JSON.stringify(change));
 }
 assert.equal(m.manifestDuplicateSuggestions([{...first,resolution:saved},{...second,resolution:{...saved,id:'other'}}]).size,0);
 assert.equal(m.manifestDuplicateSuggestions([first,{...second,name:'Todd Pasternac'}]).size,1);
});

test('Gold Mountain keeps its own address and name when Tribe shares the pin', () => {
  const stop = m.groupManifestPages([page('gallery',[shipment({consigneeName:'GOLD MOUNTAIN GALLERY',
    streetAddress:'135 W COLORADO AVE',city:'Telluride',postalCode:'81435'})])])[0];
  const saved = {id:'tribe',name:'Tribe Interior Design',address:'135 W Colorado Ave, Telluride, CO 81435',
    lat:37.94,lng:-107.81,freightIqStop:true};
  const point = {...saved,id:'map',name:'',freightIqStop:false};
  for (const candidates of [[saved,point],[saved]]) {
    const draft = {...stop,candidates};
    const choices = m.manifestReviewChoices(draft);
    assert.equal(choices.length,2);
    assert.equal(choices[0],saved);
    assert.equal(choices[1].id,candidates.length === 2 ? 'map' : 'location:'+stop.id);
    const chosen = m.chooseManifestAddress(draft,choices[1]);
    assert.equal(chosen.name,stop.name);
    assert.equal(chosen.resolution.freightIqStop,false);
    assert.equal(chosen.confirmedSavedStop,undefined);
    assert.equal(chosen.resolution.driverConfirmed,true);
    assert.equal(draft.resolution,undefined);
  }
  for (const address of ['135 W Colorado Ave Unit B, Telluride, CO 81435','135 E Colorado Ave, Telluride, CO 81435',
    '135 W Colorado Ave, Telluride, CO 81436']) {
    assert.ok(m.manifestReviewChoices({...stop,candidates:[{...saved,address}]}).every(c=>c.freightIqStop));
  }
  const mahoney = {...stop,street:'300 MAHONEY DR',candidates:[
    {...saved,id:'festival',address:'300 S Mahoney Dr, Unit 3C, Telluride, CO 81435',name:'Telluride Film Festival'},
    {...point,address:'300 Mahoney Dr, Telluride, CO 81435'}]};
  assert.deepEqual(Array.from(m.manifestReviewChoices(mahoney),c=>c.id),['festival','map']);
});

test('review colors follow actual import eligibility, including stale saved stops and private pins', () => {
  const stop = m.groupManifestPages([page('p',[shipment()])])[0];
  const saved = {id:'shop',name:'Acme',address:'120 N Main St, Ouray, CO 81427',
    lat:38,lng:-107,freightIqStop:true};
  const matched = {...stop, resolution:saved, candidates:[saved]};
  const status = (row, pending=false) => m.manifestStopStatus(row, m.manifestReviewChoices(row), pending);
  assert.equal(status(matched).tone,'ready');
  assert.equal(status(matched,true).tone,'muted');
  assert.equal(status({...matched,excluded:true}).tone,'muted');
  const changed = {...matched,resolution:{...saved,address:'190 Other Rd, Ouray, CO 81427'}};
  assert.equal(status(changed).tone,'review');
  assert.equal(m.canSaveManifestDelivery(changed,changed),true);
  assert.equal(m.canSaveManifestDelivery(matched,matched),false);
  assert.equal(status({...stop,resolution:{...saved,freightIqStop:false}}).tone,'ready');
  assert.equal(status(stop).tone,'error');
  assert.equal(status({...stop,issue:'Location lookup failed.'}).tone,'review');
  assert.equal(status({...matched,street:''}).tone,'review');
});

test('guidance explains different businesses and missing units without accepting a match', () => {
  const stop = m.groupManifestPages([page('p',[shipment({streetAddress:'120 North Main Street Ste 6'})])])[0];
  const saved = {id:'other',name:'Other tenant',address:'120 N Main St, Ouray, CO 81427',
    lat:38,lng:-107,freightIqStop:true};
  const warning = m.manifestChoiceReason(stop,saved);
  assert.match(warning,/business names differ/);
  assert.match(warning,/Unit 6/);
  assert.equal(m.manifestStopNeedsAttention(stop),true);
  assert.equal(m.selectManifestMatch(stop,[saved]),undefined);
  assert.equal(stop.resolution,undefined);
});
