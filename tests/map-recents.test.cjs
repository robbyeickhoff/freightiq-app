const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const screen = fs.readFileSync('app/(tabs)/(map)/index.tsx', 'utf8');
function compile(source) {
  return ts.transpileModule(source, {compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  }}).outputText;
}
const identity = {};
new Function('exports', compile(fs.readFileSync('supabase/functions/_shared/address-identity.ts','utf8')))(identity);
const compiled = compile(fs.readFileSync('utils/recent-stops.ts','utf8'));
function session() {
  const history = {};
  new Function('exports','require',compiled)(history, name => {
    if (name === 'react') return {useSyncExternalStore: (_, read) => read()};
    if (name === './address-identity') return identity;
    assert.fail('Unexpected dependency in session-only history: ' + name);
  });
  return history;
}
const address = {id:'temp-search-result', name:'135 W Colorado Ave', address:'135 W Colorado Ave, Telluride', lat:37.94, lng:-107.81};
const saved = {...address, id:'1700000000000', name:'Tribe Interior Design'};

test('four original scopes and separate address and business at one location', () => {
  const options = screen.match(/const SEARCH_SCOPE_OPTIONS = (\[[\s\S]*?\]) as const/)[1];
  assert.deepEqual(new Function('return ' + options)().map(o=>o.value), ['all','stops','cities','drivers']);
  const h = session();
  h.rememberRecentAddress('a',address);
  h.rememberRecentStop('a',saved);
  h.rememberRecentStop('a',address);
  h.rememberRecentAddress('a',{...address,address:'135 West Colorado Avenue, Telluride'});
  const entries = h.useRecentStops('a');
  assert.deepEqual(h.visibleRecents(entries,'all').map(e=>e.kind), ['address','stop']);
  assert.deepEqual(h.visibleRecents(entries,'stops').map(e=>e.id),[saved.id]);
  for (const scope of ['cities','drivers']) assert.deepEqual(h.visibleRecents(entries,scope),[]);
  h.removeRecentStop('a',saved.id);
  assert.equal(h.useRecentStops('a').length,1);
  assert.equal(h.useRecentStops('a')[0].kind,'address');
});

test('one ten-location limit, isolated by account and cleared on restart', () => {
  const h = session();
  h.rememberRecentStop('b',saved);
  h.rememberRecentAddress('a',{...address,lat:NaN});
  assert.deepEqual(h.useRecentStops('a'),[]);
  for(let i=0;i<10;i++) h.rememberRecentAddress('a',{...address,address:i+' Main St'});
  h.rememberRecentStop('a',saved);
  const list = h.useRecentStops('a');
  assert.equal(list.length,10);
  assert.equal(list.at(-1).pin.address,'1 Main St');
  assert.deepEqual(session().useRecentStops('a'),[]);
  h.clearRecentStops('a');
  assert.deepEqual(h.useRecentStops('a'),[]);
  assert.equal(h.useRecentStops('b').length,1);
});

test('map selection and reopening use the temporary preview without another lookup or Stop Intel', async () => {
  const h = session();
  const previews = [], opened = [];
  let requests = 0;
  const noop = () => {};
  const deps = {
    ...h, userId:'a', pins:[saved], selectFreightIqSearchResult:p=>opened.push(p),
    searchInputRef:{}, Keyboard:{dismiss:noop}, setRecentsExpanded:noop, region:{latitudeDelta:1},
    hasUserInteractedRef:{}, setRegion:noop, mapRef:{}, setQuery:noop, setFreightIqResults:noop,
    setCityResults:noop, setDriverResults:noop, setResults:noop, setTempSearchPin:noop,
    setSelectedStop:p=>previews.push(p), setSelectedStopId:noop, selectedReportStatsRequestIdRef:{current:0},
    setSelectedReportStatsStatus:noop, resetSelectedEntranceState:noop, setPreviewVisible:noop,
    lastRequestId:{current:0}, debounceRef:{}, setSearching:noop, MAPBOX_TOKEN:'test',
    readSearchResultLocality:()=>({}), cleanAddress:s=>s, stopNamePrefill:()=>'', mapboxSessionTokenRef:{current:null},
    findNearbyExistingStop:()=>assert.fail('Address must not resolve to a business'),
    Alert:{alert:()=>assert.fail('Unexpected error')},
    fetch:async()=>{requests++;return {ok:true,json:async()=>({features:[{
      geometry:{coordinates:[address.lng,address.lat]},properties:{feature_type:'address',full_address:address.address},
    }]})};},
  };
  const code = screen.slice(screen.indexOf('  function showAddressPin('),screen.indexOf('  const resultLabel = useMemo'));
  const handlers = new Function(...Object.keys(deps),compile(code)+'\nreturn {selectResult,openRecent}')(...Object.values(deps));
  await handlers.selectResult({name:address.name,mapboxId:'example',sessionToken:'session'});
  h.rememberRecentStop('a',saved);
  const [stop,place] = h.useRecentStops('a');
  handlers.openRecent(stop);
  handlers.openRecent(place);
  assert.deepEqual(opened,[saved]);
  assert.equal(requests,1);
  assert.deepEqual(previews.map(p=>[p.id,p.lat,p.lng]),Array(2).fill([address.id,address.lat,address.lng]));
  assert.deepEqual(h.useRecentStops('a').map(e=>e.kind),['address','stop']);
});

test('Map search and Recents center a saved pin before Intel, while Add Stop keeps its preview', () => {
  const history = session();
  const noop = () => {};
  const centers = [], opened = [];
  let selected, visible = true;
  const deps = {
    ...history, userId:'a', pins:[saved], logRecentsDev:noop, searchInputRef:{current:null},
    Keyboard:{dismiss:noop}, setTimeout:fn=>fn(), setQuery:noop, setFreightIqResults:noop,
    setCityResults:noop, setDriverResults:noop, setResults:noop, setTempSearchPin:noop,
    setPins:noop, setRecentsExpanded:noop, setSelectedStopId:noop, setSelectedStop:p=>selected=p,
    prepareForNewSearch:()=>{ visible=false; }, region:{latitudeDelta:1,longitudeDelta:1},
    mapRef:{current:{animateToRegion:r=>centers.push([r.latitude,r.longitude])}},
    hasUserInteractedRef:{}, setRegion:noop, recomputeClusters:noop, mergeMode:false,
    selectStop:(pin,options)=>{visible=true;opened.push([pin, options.skipNearbyChoice]);},
    routePreviewReturnView:null,
  };
  const between = (start,end) => screen.slice(screen.indexOf(start),screen.indexOf(end,screen.indexOf(start)));
  const code = between('  function centerStop(', '  function openSearchCollection(') +
    between('  function selectFreightIqSearchResult(', '  openCollectionStopRef.current =') +
    between('  function openRecent(', '  async function selectResult(') +
    between('  function selectMapMarker(', '  async function selectStop(');
  const make = new Function(...Object.keys(deps),'routeAddMode','previewVisible','selectedStopId',
    compile(code)+'\nreturn {selectFreightIqSearchResult,openRecent,selectMapMarker}');
  const render = add => make(...Object.values(deps),add,visible,selected?.id);
  render(false).selectFreightIqSearchResult(saved);
  assert.equal(visible,false);
  assert.equal(selected,saved);
  render(false).openRecent(history.useRecentStops('a')[0]);
  assert.equal(visible,false);
  assert.deepEqual(centers,Array(2).fill([saved.lat,saved.lng]));
  assert.deepEqual(opened,[]);
  render(false).selectMapMarker(selected);
  assert.deepEqual(opened,[[saved,true]]);
  render(true).selectFreightIqSearchResult(saved);
  assert.deepEqual(opened,[[saved,true],[saved,true]]);
});
