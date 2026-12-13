const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const cache={};function load(file){if(cache[file])return cache[file];const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports,Set,require:n=>load(require('node:path').resolve(require('node:path').dirname(file),n)+(n.endsWith('.ts')?'':'.ts'))});return cache[file]=exports;}
const c={exports:load(process.cwd()+'/utils/location-search-ranking.ts')};const rank=c.exports.rankLocationSearchResults;
const row=(id,source,distanceMeters,name='Acme',locality)=>({id,source,distanceMeters,name,locality});
test('nearby first, FreightIQ preferred within nearby region, farther exact matches later',()=>{
 const data=[row('farstop','freightiq',500000),row('localplace','place',500),row('regionalplace','place',70000),row('localstop','freightiq',20000,'Acme warehouse')];
 assert.deepEqual(Array.from(rank(data,'Acme'),x=>x.id),['localstop','localplace','regionalplace','farstop']);
});
test('distance precedes exact text within a source and region',()=>{
 const data=[row('exact','place',10000),row('close','place',200,'Acme depot')];assert.equal(rank(data,'Acme')[0].id,'close');
});
test('explicit destination city outranks nearby results elsewhere',()=>{
 const data=[row('local','freightiq',200,'Acme','Grand Junction'),row('target','place',150000,'Acme','Telluride')];assert.equal(rank(data,'Acme Telluride')[0].id,'target');
});
test('unknown or invalid distance is never considered nearby; stable ties preserve provider order',()=>{
 const data=[row('unknown','freightiq',undefined),row('negative','place',-1),row('real','place',200),row('nan','place',NaN)];assert.deepEqual(Array.from(rank(data,'Acme'),x=>x.id),['real','unknown','negative','nan']);
});
test('Stops-only list uses same nearby and distance priorities without hiding results',()=>{
 const data=[row('distant','freightiq',300000),row('near2','freightiq',5000),row('near1','freightiq',1000)];assert.deepEqual(Array.from(rank(data,'Acme'),x=>x.id),['near1','near2','distant']);
});
test('business and locality ranking ignore straight, curly, or missing apostrophes', () => {
  for (const name of ["Ruth's Toffee", 'Ruth’s Toffee', 'Ruths Toffee']) {
    assert.equal(c.exports.locationTextMatch(name, '', 'RUTHS TOFFEE'), 4);
  }
  const results = [row('near', 'place', 100, 'Acme', 'Other Town'),
    row('target', 'place', 60000, 'Acme', 'O’Fallon')];
  assert.equal(rank(results, 'Acme OFallon')[0].id, 'target');
});

test('all typed name prefixes beat closer one-word matches in Stops and All', () => {
  const warehouse = row('target', 'freightiq', 150000, 'Telluride Ski & Golf Warehouse', 'Telluride');
  const nearby = row('near', 'freightiq', 1200, 'CMU Warehouse', 'Grand Junction');
  const place = row('place', 'place', 35, 'Ski Shop', 'Grand Junction');
  const farPlace = row('far', 'place', 2200000, 'Golf Warehouse Atlanta', 'Smyrna');
  for (const query of ['Telluride Warehouse', 'Tell Ski', 'Tell Ware', 'Ski Golf',
    'Telluride Golf', 'Golf Warehouse', 'Warehouse Golf', '  TELL, ski & ware  ']) {
    for (const items of [[warehouse, nearby], [place, warehouse, nearby, farPlace]]) {
      assert.equal(rank(items, query)[0].id, 'target', query);
    }
  }
});

test('multi-word names keep exact matches first, then proximity among other complete matches', () => {
  const items = [
    row('near', 'freightiq', 10, 'Summit West Freight'),
    row('far', 'freightiq', 300000, 'Summit East Freight'),
    row('exact', 'freightiq', 400000, 'Summit Freight'),
    row('prefix', 'freightiq', 350000, 'Summit Freight Depot'),
    row('partial', 'freightiq', 2, 'Summit Shop'),
  ];
  assert.deepEqual(Array.from(rank(items, 'Summit Freight'), x => x.id),
    ['exact', 'near', 'far', 'prefix', 'partial']);
});

test('word priority respects explicit towns, word boundaries and address searches', () => {
  const local = row('near', 'freightiq', 200, 'Shop', 'Grand Junction');
  const distant = row('far', 'freightiq', 170000, 'Telluride Ski', 'Telluride');
  const town = row('town', 'freightiq', 160000, 'Supply Shop', 'Telluride');
  const exact = row('exact', 'place', 20, 'Telluride Ski', 'Grand Junction');
  assert.equal(rank([exact, town], 'Telluride Ski')[0].id, 'town');
  for (const [name, query] of [['HotelTell Ski', 'Tell Ski'], ['110 Prospect', '110 Prospect'],
    ['Telluride Ski', 'Tell Ski Depot'], ['St Mary', 'St Mary'], ['Golf Co', 'Golf Golf']]) {
    assert.equal(rank([local, {...distant, name}], query)[0].id, 'near', query);
  }
});
