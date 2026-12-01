const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
function harness(){let state=null,effect;const requests=[];const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync('utils/use-manifest-draft-summary.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports,require:name=>{
 if(name==='react')return {useCallback:fn=>fn,useState:()=>[state,next=>state=next]};
 if(name==='expo-router')return {useFocusEffect:fn=>effect=fn};
 if(name==='./manifest-intake')return {manifestNeedsReview:stop=>stop.reviewed===false};
 if(name==='./manifest-storage')return {loadManifestDraft:userId=>new Promise(resolve=>requests.push({userId,resolve}))};
 throw Error(name);
 }});return {render:(userId='owner',enabled=true)=>exports.useManifestDraftSummary(userId,enabled),focus:()=>effect(),requests};}
const flush=()=>new Promise(resolve=>setImmediate(resolve));
test('pending manifest summary counts selected deliveries without adding them to the route',async()=>{
 const t=harness();t.render();t.focus();t.requests[0].resolve({photos:[{id:'photo'}],stops:[{reviewed:true,resolution:{}},{reviewed:true},{excluded:true}]});await flush();const s=t.render();assert.equal(s.hasDraft,true);assert.equal(s.stopCount,2);assert.equal(s.needsAttention,1);
});
test('returning after successful draft cleanup removes pending state; unread photos still count as a draft',async()=>{
 const t=harness();t.render();let cleanup=t.focus();t.requests[0].resolve({photos:[{}],stops:[]});await flush();assert.equal(t.render().hasDraft,true);assert.equal(t.render().stopCount,0);cleanup();t.render();t.focus();t.requests[1].resolve(null);await flush();assert.equal(t.render().hasDraft,false);
});
test('late prior-account reads and disabled access never expose another account’s manifest summary',async()=>{
 const t=harness();t.render('one');const cleanup=t.focus();cleanup();t.render('two');t.focus();t.requests[1].resolve({photos:[{}],stops:[]});await flush();t.requests[0].resolve({photos:[{}],stops:[{},{}]});await flush();assert.equal(t.render('two').userId,'two');assert.equal(t.render('one'),null);assert.equal(t.render('two',false),null);
});
