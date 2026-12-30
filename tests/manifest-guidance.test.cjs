const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const ts = require("typescript");

const screen = fs.readFileSync("app/import-manifest.tsx","utf8");
function run(start, end, expression, scope) {
  const source = screen.slice(screen.indexOf(start), screen.indexOf(end, screen.indexOf(start)));
  const code = ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
  return vm.runInNewContext(code + "\n" + expression,scope);
}
const draft = {userId:"driver",id:"manifest",photos:[],stops:[1,2].map(id => ({
  id:String(id), name:"Stop "+id, resolution:{id:String(id),name:"Stop "+id,freightIqStop:true},
}))};
function review(options={}) {
  const events = [];
  const scope = {
    guidedId:"1", expandedStop:"1", userId:"driver", draft, busy:"", findingMatches:false, error:"",
    unresolved:[], selected:draft.stops, isStale:false, routeLearningPilotEnabled:true,
    route:{stops:[],execution:{status:"draft"}}, MAX_SUGGESTION_STOPS:25, __DEV__:false,
    pagesNeedAttention:false, unprocessedManifestPages:()=>[], useEffect:fn=>fn(),
    setGuidedId:id=>events.push(id), setExpandedStop:()=>{}, reveal:{toggle:id=>events.push("open "+id)},
    reviewScroll:{current:{scrollTo:()=>events.push("summary")}}, ...options,
  };
  const result = run("  function guideTo(", "  function chooseImportAction(", "({canAdd,canSequence})",scope);
  return {...result,events};
}

test("guided review advances only after successful resolution and returns to the summary",()=>{
  const unresolved=[{id:"2"}];
  assert.deepEqual(review({unresolved}).events,["2","open 2"]);
  assert.deepEqual(review().events,[null,"summary"]);
  for (const state of [{busy:"Saving"},{findingMatches:true},{error:"failed"},{guidedId:null},
    {userId:"other"},{unresolved:[{id:"1"}]}]) {
    assert.deepEqual(review({unresolved,...state}).events,[]);
  }
});

test("both actions wait for all required checks and manual import stays available without sequencing",()=>{
  assert.ok(review().canSequence);
  for (const state of [{unresolved:[{id:"1"}]},{selected:[]},{pagesNeedAttention:true},
    {busy:"Reading"},{findingMatches:true},{unprocessedManifestPages:()=>[{shipments:[{}]}]}]) {
    const result=review(state);
    assert.equal(result.canAdd,false);
    assert.equal(result.canSequence,false);
  }
  for (const state of [{selected:[{}]},{selected:Array(26).fill({})},{isStale:true},
    {routeLearningPilotEnabled:false},{route:{stops:[],execution:{status:"active"}}}]) {
    const result=review(state);
    assert.ok(result.canAdd);
    assert.equal(result.canSequence,false);
  }
});

test("only a saved eligible import opens setup, with the actual post-duplicate stop count",async()=>{
  for (const [sequence,added,upcoming,expected] of [[true,2,2,"setup"],[false,2,2,"manual"],[true,1,1,"manual"],[true,0,2,"manual"]]) {
    const events=[];
    const add = run("  async function add(sequence:", "  const text = { color: colors.textPrimary };", "add",{
      isStale:false,run:(_,fn)=>fn(1),current:{current:draft},generation:{current:1},
      stopNeedsAttention:()=>false,photoNeedsAttention:()=>false,unprocessedManifestPages:()=>[],
      addManifest:async()=>{events.push("persist");return {added,upcoming,duplicates:2-added,updatedAt:"saved"};},
      manifestDeliveryKey:()=>"",recordFeatureUsage:()=>{},clearManifestDraft:async()=>events.push("clear"),
      setDraft:()=>{},MAX_SUGGESTION_STOPS:25,Alert:{alert:()=>{}},
      router:{back:()=>events.push("manual"),replace:({params})=>{
        assert.equal(params.sequenceImport,"saved");events.push("setup");
      }},
    });
    await add(sequence);
    assert.deepEqual(events,["persist","clear",expected]);
  }
});

test("route setup consumes the import request once and refuses changed, active or ineligible routes",()=>{
  const routeScreen=fs.readFileSync("app/(tabs)/(map)/todays-route.tsx","utf8");
  const start=routeScreen.indexOf("  useEffect(",routeScreen.indexOf("const [importSetup,"));
  const code=ts.transpileModule(routeScreen.slice(start,routeScreen.indexOf("  const routeList =",start)),{
    compilerOptions:{target:ts.ScriptTarget.ES2022},
  }).outputText;
  for (const change of [{},{isStale:true},{canSuggestOrder:false},{upcoming:[{}]},
    {route:{updatedAt:"new",execution:{status:"draft"}}},{route:{updatedAt:"saved",execution:{status:"active"}}}]) {
    const params={sequenceImport:"saved",added:"3",skipped:"1"};
    const setup=[];
    const scope={
      routeDetailsFocused:true,isTab:true,params,router:{setParams:values=>Object.assign(params,values)},
      route:{updatedAt:"saved",execution:{status:"draft"}},canSuggestOrder:true,isStale:false,upcoming:[{},{}],
      MAX_SUGGESTION_STOPS:25,routeKey:"current",useEffect:fn=>fn(),setShowRouteList:()=>{},
      sequenceStart:{current:null},setSequencing:()=>{},setImportSetup:value=>setup.push(value),...change,
    };
    vm.runInNewContext(code,scope);
    vm.runInNewContext(code,scope);
    assert.equal(setup.length,Object.keys(change).length?0:1);
    if (setup.length) assert.match(setup[0].summary,/3 stops added. 1 already/);
  }
});
