const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
function storage(){const values=new Map(),deleted=[],disk={documentDirectory:'file:///private/Documents/',getInfoAsync:async()=>({exists:true}),deleteAsync:async(path)=>deleted.push(path)};let fail=false;const out={};vm.runInNewContext(ts.transpileModule(fs.readFileSync('utils/manifest-storage.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports:out,require:(name)=>name.includes('async-storage')?{getItem:async k=>values.get(k)??null,setItem:async(k,v)=>{if(fail)throw Error('disk full');values.set(k,v)},removeItem:async k=>values.delete(k)}:name.includes('file-system')?disk:{MANIFEST_MAX_PHOTOS:8}});return {out,values,deleted,setFailure:v=>fail=v};}
const draft=userId=>({version:1,userId,id:'test',photos:[],stops:[]});
test('draft saves and cleanup serialize; another account cannot restore it',async()=>{const t=storage();const a=t.out.saveManifestDraft(draft('one'));const b=t.out.clearManifestDraft('one');await Promise.all([a,b]);assert.equal(await t.out.loadManifestDraft('one'),null);await t.out.saveManifestDraft(draft('one'));assert.equal(await t.out.loadManifestDraft('two'),null);assert.equal((await t.out.loadManifestDraft('one')).userId,'one');assert.equal(t.deleted[0],'file:///private/Documents/manifest-intake/one/');});
test('failed writes reject and preserve the previous saved import',async()=>{const t=storage();await t.out.saveManifestDraft(draft('one'));t.setFailure(true);await assert.rejects(t.out.saveManifestDraft({...draft('one'),id:'changed'}));t.setFailure(false);assert.equal((await t.out.loadManifestDraft('one')).id,'test');});

test('app updates rebase existing account photos without losing stops or overwriting storage',async()=>{
 const t=storage();const saved={...draft('one'),photos:[{id:'page-1',uri:'file:///old-container/Documents/manifest-intake/one/page-1.jpg',result:{status:'complete'}}],stops:[{id:'delivery',resolution:{id:'saved-stop'}}]};
 await t.out.saveManifestDraft(saved);const restored=await t.out.loadManifestDraft('one');
 assert.equal(restored.photos[0].uri,'file:///private/Documents/manifest-intake/one/page-1.jpg');
 assert.equal(restored.stops[0].resolution.id,'saved-stop');assert.equal(restored.photos[0].result.status,'complete');
 assert.equal(JSON.parse(t.values.get('freightiq-manifest-v1:one')).photos[0].uri,saved.photos[0].uri);
 for(const uri of ['file:///old/Documents/manifest-intake/two/page-1.jpg','https://example.com/Documents/manifest-intake/one/page-1.jpg','file:///private/Documents/manifest-intake/one/../two/page-1.jpg']){
  await t.out.saveManifestDraft({...saved,photos:[{id:'page-1',uri}]});assert.equal(await t.out.loadManifestDraft('one'),null);
 }
});
