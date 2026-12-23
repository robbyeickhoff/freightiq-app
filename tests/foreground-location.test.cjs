/* global __dirname */
const test = require("node:test");
const assert = require("node:assert/strict");
const ts = require("typescript");
const read = name => require("node:fs").readFileSync(require("node:path").join(__dirname,"..",name),"utf8");
const compile = source => ts.transpileModule(source, { compilerOptions: {
  module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
}}).outputText;
const granted = { status:"granted", granted:true };
const denied = { status:"denied", granted:false };
const fix = { coords:{latitude:39,longitude:-108} };
const map = read("app/(tabs)/(map)/index.tsx");
const locate = compile(map.slice(map.indexOf("  const locate = useCallback"), map.indexOf("  useEffect(() => {\n    if (!mapFocused || !appIsActive || mapSuspended) return;",map.indexOf("  const locate = useCallback")))+"\nreturn locate;");
const wait = (callback, ms) => setTimeout(callback, ms===15000 ? 100 : 0);
function setup(overrides={}) {
  const events=[], alerts=[], moves=[];
  const Location = {
    Accuracy:{ Balanced:3 },
    getForegroundPermissionsAsync:async()=>granted,
    hasServicesEnabledAsync:async()=>true,
    getCurrentPositionAsync:async()=>fix,
    getLastKnownPositionAsync:async()=>null,
    ...overrides,
  };
  const api={};
  new Function("require","exports","setTimeout",compile(read("utils/foreground-location.ts")))(()=>Location,api,wait);
  const controls={
    ...api,Location,useCallback:f=>f,locationRequest:{current:null},needsInitialFix:{current:true},
    hasUserInteractedRef:{current:false},setLocationGranted:v=>events.push(v),
    setMapInitialRegion:()=>{},setRegion:()=>{},recomputeClusters:()=>{},
    mapRef:{current:{animateToRegion:r=>moves.push(r)}},regionRef:{current:{latitudeDelta:1,longitudeDelta:1}},
    Alert:{alert:(...a)=>alerts.push(a)},setTimeout:wait,
  };
  const run=new Function(...Object.keys(controls),locate)(...Object.values(controls));
  return {run,events,alerts,moves,controls,Location,api};
}
test("restart with failed cache and two GPS failures recovers without recording denial",async()=>{
  let calls=0;
  const s=setup({getLastKnownPositionAsync:async()=>{throw Error();},getCurrentPositionAsync:async()=>{
    if(++calls<3)throw Error();return fix;
  }});
  await s.run(false);
  assert.deepEqual(s.events,[true,true,true]);
  assert.equal(s.moves.length,1);
  assert.deepEqual(s.alerts,[]);
});
test("temporary permission read failure and GPS outage permit another tap",async()=>{
  const s=setup({getForegroundPermissionsAsync:async()=>{throw Error();}});
  await s.run(false);
  assert.deepEqual(s.events,[]);
  s.Location.getForegroundPermissionsAsync=async()=>granted;
  s.Location.getCurrentPositionAsync=async()=>{throw Error();};
  await s.run(true);
  assert.match(s.alerts[0][1],/try again/);
  assert.ok(!s.events.includes(false));
  s.Location.getCurrentPositionAsync=async()=>fix;
  await s.run(true);
  assert.equal(s.moves.length,1);
});
test("denial and device-wide services off are distinct, restoring either works without restart",async()=>{
  const s=setup({getForegroundPermissionsAsync:async()=>denied,hasServicesEnabledAsync:async()=>false});
  await s.run(true);
  assert.match(s.alerts[0][1],/Location Services/);
  s.Location.hasServicesEnabledAsync=async()=>true;
  await s.run(true);
  assert.match(s.alerts[1][1],/FreightIQ.*Settings/);
  s.Location.getForegroundPermissionsAsync=async()=>granted;
  await s.run(true);
  assert.deepEqual(s.events,[false,true]);
  assert.equal(s.moves.length,1);
});
test("resume checks revoked permission without moving a previously centered map",async()=>{
  const s=setup();
  await s.run(false);
  s.Location.getForegroundPermissionsAsync=async()=>denied;
  await s.run(false);
  assert.deepEqual(s.events,[true,false]);
  assert.equal(s.moves.length,1);
});
test("a late fix cannot override a driver action or newer request",async()=>{
  for(const manual of [false,true]){
    let release;
    const s=setup({getCurrentPositionAsync:()=>new Promise(resolve=>{release=resolve;})});
    const first=s.run(false);
    await new Promise(resolve=>setImmediate(resolve));
    if(manual){
      s.Location.getCurrentPositionAsync=async()=>fix;
      await s.run(true);
    }else s.controls.hasUserInteractedRef.current=true;
    release({coords:{latitude:0,longitude:0}});
    await first;
    assert.deepEqual(s.moves.map(x=>x.latitude),manual?[39]:[]);
    assert.deepEqual(s.alerts,[]);
  }
});
test("navigation and route startup use a fresh fix and stop waiting on cancellation or timeout",async()=>{
  const s=setup({getCurrentPositionAsync:()=>new Promise(()=>{})});
  const controller=new AbortController();
  const request=()=>s.api.foregroundLocation({signal:controller.signal,accuracy:4,prompt:true});
  await assert.rejects(request(),{reason:"temporary"});
  const pending=request();
  await new Promise(resolve=>setImmediate(resolve));
  controller.abort();
  await assert.rejects(pending,/cancelled/);
  for(const file of ["app/active-navigation.tsx","hooks/use-route-plan.ts"])
    assert.match(read(file),/await foregroundLocation\(\{\s*signal: .*accuracy: Location.Accuracy.High/);
});
