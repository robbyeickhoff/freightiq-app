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
 const c={id:'saved',name:'120 North Main Street',address:'120 N Main St, Ouray, CO 81427',lat:38,lng:-108,freightIqStop:true};
 const stop=m.groupManifestPages([page('a',[shipment()])])[0];
 assert.equal(m.selectManifestMatch(stop,[c]).id,'saved');
 const provider={...c,id:'provider',freightIqStop:false,address:c.address+', United States'};
 assert.equal(m.manifestLocationChoices([provider,c,{...provider,id:'repeat'}]).length,1);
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
 assert.equal(m.selectManifestMatch(stop,[c]).id,'border');
 assert.match(m.manifestReviewMessage({...stop,candidates:[{...c,freightIqStop:false}]}),/Listed under Ridgway/);
 for(const address of ['365 Whispering Pines Dr, Ridgway, CO 81432','365 Whispering Pines Rd, Ridgway, CO 81427','366 Whispering Pines Dr, Ridgway, CO 81427','365 Whispering Pines Dr, Ridgway, UT 81427']) {
   assert.equal(m.manifestChoicesForStop({...stop,candidates:[{...c,address}]}).length,0,address);
 }
 assert.equal(m.manifestChoicesForStop({...stop,postalCode:'',candidates:[c]}).length,0);
 const mountain={...stop,street:'120 Mountain Village Blvd',city:'Telluride',postalCode:'81435'};
 const village={...c,address:'120 Mountain Village Boulevard, Mountain Village, Colorado 81435, United States'};
 assert.equal(m.selectManifestMatch(mountain,[village]).id,'border');
 assert.equal(m.manifestChoicesForStop({...mountain,city:'Mtn Village',candidates:[village]}).length,1);
 const elsewhere={...stop,city:'Postal Town',street:'10 Oak St',postalCode:'12345'};
 assert.equal(m.manifestChoicesForStop({...elsewhere,candidates:[{...c,address:'10 Oak Street, Border Town, CO 12345'}]}).length,1);
 assert.equal(m.selectManifestMatch(stop,[c,{...c,id:'other'}]),undefined);
});
test('shortened business names and OCR spelling match only at the same delivery address',()=>{
 const stop={...m.groupManifestPages([page('a',[shipment()])])[0],name:'FAIRMONT HERITAGE FRANZ KLAMME',street:'567 MOUNTAIN VILLAGE BLVD',city:'TELLURIDE',postalCode:'81435-9555'};
 const c={id:'franz',name:'Fairmont Heritage Place - Franz Klammer Lodge',address:'567 Mountain Village Blvd, Mountain Village, Colorado 81435, United States',lat:38,lng:-108,freightIqStop:true};
 assert.equal(m.selectManifestMatch(stop,[c]).id,'franz');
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
 const manual={...pending,id:'manual',resolution:{...c,id:'driver-choice'}};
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
test('a recipient surname links one saved business at the exact address and hides the address-only duplicate',()=>{
 const stop={...m.groupManifestPages([page('a',[shipment()])])[0],name:'ROBYN SHAW TWEED',street:'151 S PINE ST',city:'Telluride',postalCode:'81435'};
 const c={id:'tweed',name:'Tweed Interiors',address:'151 S Pine St, Telluride, Colorado 81435, United States',lat:38,lng:-108,freightIqStop:true};
 const point={...c,id:'provider',name:c.address,lat:38.001,freightIqStop:false};
 assert.equal(m.selectManifestMatch(stop,[c]).id,'tweed');
 assert.equal(m.manifestChoicesForStop({...stop,candidates:[point,c]}).length,1);
 assert.equal(m.manifestChoicesForStop({...stop,candidates:[point,c]})[0].id,'tweed');
 assert.equal(m.selectManifestMatch(stop,[c,{...c,id:'second',name:'Tweed Design'}]),undefined);
 for(const change of [{street:'151 N Pine St'},{postalCode:'81432'}])assert.equal(m.selectManifestMatch({...stop,...change},[c]),undefined);
 assert.equal(m.selectManifestMatch({...stop,name:'Unrelated Recipient'},[c]).id,'tweed');
 assert.equal(m.manifestChoicesForStop({...stop,candidates:[point]}).length,1);
});

test('a unique exact saved address wins even with an unrelated recipient name',()=>{
 const stop={...m.groupManifestPages([page('a',[shipment()])])[0],name:'RACHEL ROSS',street:'101 Campbell Ln',city:'Ridgway',postalCode:'81432'};
 const saved={id:'sav-a-tree',name:'Sav A Tree (Aspen Tree Services)',address:'101 Campbell Lane, Ridgway, Colorado 81432, United States',lat:38,lng:-108,freightIqStop:true};
 assert.equal(m.selectManifestMatch(stop,[saved]).id,'sav-a-tree');
 assert.equal(m.selectManifestMatch(stop,[saved,{...saved,id:'other',name:'Another Business'}]),undefined);
 assert.equal(m.selectManifestMatch({...stop,name:'Another Business'},[saved,{...saved,id:'other',name:'Another Business'}]).id,'other');
 for(const change of [{street:'102 Campbell Ln'},{state:'UT'},{postalCode:'81435'}])assert.equal(m.selectManifestMatch({...stop,...change},[saved]),undefined);
 const pending={...stop,candidates:[saved]};const refreshed=m.refreshManifestSavedMatches([pending])[0];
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
 assert.equal(m.selectManifestMatch(stop,[saved]).id,'unit2');
 assert.equal(m.selectManifestMatch({...stop,street:'120 Main St Unit 3'},[saved]),undefined);
 const other={...saved,id:'unit3',name:'Other Business',address:'120 Main St Unit 3, Ouray, CO 81427'};
 assert.equal(m.selectManifestMatch({...stop,name:'Unknown Recipient'},[saved,other]),undefined);
 assert.equal(m.selectManifestMatch(stop,[saved,other]).id,'unit2');
 assert.equal(m.selectManifestMatch({...stop,street:'120 Main St Apt 2'},[{...saved,address:'120 Main St, Ouray, CO 81427'}]).id,'unit2');
});
test('one street typo is tolerated for saved identity; exact matches win and ambiguity remains reviewable',()=>{
 const stop={...m.groupManifestPages([page('a',[shipment()])])[0],street:'101 Campbel Lane',city:'Ridgway',postalCode:'81432'};
 const saved={id:'saved',name:'Different Business',address:'101 Campbell Ln, Ridgway, CO 81432',lat:38,lng:-108,freightIqStop:true};
 assert.equal(m.selectManifestMatch(stop,[saved]).id,'saved');
 assert.equal(m.selectManifestMatch({...stop,street:'101 Campblel Ln'},[saved]).id,'saved');
 assert.equal(m.selectManifestMatch({...stop,street:'101 Cmpbll Ln'},[saved]),undefined);
 assert.equal(m.selectManifestMatch({...stop,street:'102 Campbell Ln'},[saved]),undefined);
 assert.equal(m.selectManifestMatch({...stop,street:'101 Campbell Rd'},[saved]),undefined);
 assert.equal(m.selectManifestMatch(stop,[saved,{...saved,id:'second'}]),undefined);
 const exact={...saved,id:'exact',address:'101 Campbel Ln, Ridgway, CO 81432'};
 assert.equal(m.selectManifestMatch(stop,[saved,exact]).id,'exact');
 assert.equal(m.manifestChoicesForStop({...stop,candidates:[saved]}).length,1);
});

test('routes with older stored delivery keys still deduplicate after address vocabulary upgrades',()=>{
 const now=new Date();let route=r.addRouteStop(r.emptyTodayRoute(now),{id:'old',name:'Acme',address:'151 S Pine St, Telluride CO 81435',lat:38,lng:-108,manifestDeliveryKey:'acme|151 s pine st telluride co 81435'},now).route;
 const result=r.appendManifestStops(route,[{id:'new',name:'Acme',address:'151 South Pine Street, Telluride CO 81435',lat:38,lng:-108}],now);
 assert.equal(result.duplicates,1);assert.equal(result.added,0);
});
