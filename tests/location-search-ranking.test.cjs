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

test('exact saved street and locality outrank a postal-town place and unrelated local businesses',()=>{
  const saved={...row('saved','freightiq',200,'The Peaks Resort and Spa','Mountain Village'),
    address:'136 Country Club Dr. Mountain Village, Colorado 81435, United States'};
  const place={...row('place','place',10,'136 Country Club Dr','Telluride'),
    address:'136 Country Club Dr, Telluride, CO 81435'};
  const items=[place,row('other','freightiq',30,'Other','Telluride'),saved];
  for(const q of ['136 country club drive, telluride','136 Country Club Dr Telluride','136 Country Club Drive, Telluride, CO 81435','136 Country Club Dr Telluride Colorado 81435','136 Country Club Dr, Telluride, CO'])
    assert.equal(rank(items,q)[0].id,'saved');
  const suffix = ', co 81435';
  for (let i = 1; i <= suffix.length; i++) {
    const query = '136 country club drive telluride' + suffix.slice(0, i);
    assert.equal(rank(items, query)[0].id, 'saved', query);
  }
  assert.notEqual(rank(items,'136 Country Club Drive, Telluride, CO 81401')[0].id,'saved');
});

test('numbered street prefixes keep a matching saved stop above generic suggestions', () => {
  const saved = {...row('saved', 'freightiq', 155000, 'The Peaks'),
    address: '136 Country Club Dr. Mountain Village, CO 81435'};
  const place = row('place', 'place', 1000, '136 Country Club Park Rd', 'Grand Junction');
  for (const end of ['cl', 'clu', 'club', 'club d', 'club dr', 'club dri', 'club driv', 'club drive']) {
    assert.equal(rank([place, saved], '136 country ' + end)[0].id, 'saved', end);
  }
  for (let length = 1; length <= 'telluride'.length; length++) {
    const query = '136 country club drive ' + 'telluride'.slice(0, length);
    assert.equal(rank([place, saved], query)[0].id, 'saved', query);
  }
  for (const query of ['136', '137 country clu', '136 country club park', '136 country club drive Ouray']) {
    assert.equal(rank([place, saved], query)[0].id, 'place', query);
  }
});

test('exact address before street-type variations, then unrelated suggestions', () => {
  const exact = {...row('exact','place',50000),address:'726 Scarlet Drive, Grand Junction, CO 81505'};
  const variant = {...row('variant','freightiq',30000),address:'726 Scarlet St, Grand Junction, CO 81505'};
  const unrelated = {...row('other','freightiq',10),address:'722 Scarlet Street, Grand Junction, CO 81505'};
  const result = rank([unrelated,variant,exact], '726 Scarlet Dr, Grand Junction CO 81505');
  assert.deepEqual(Array.from(result,x=>x.id),['exact','variant','other']);
});

test('exact address outranks an omitted direction, which outranks a nearby wrong building', () => {
  const exact = {...row('exact','place',50000),address:'726 N Scarlet Dr, Grand Junction, CO 81505'};
  const review = {...row('check','freightiq',30000),address:'726 Scarlet Dr, Grand Junction, CO 81505'};
  const unrelated = {...row('other','freightiq',10),address:'722 N Scarlet Dr, Grand Junction, CO 81505'};
  const result = rank([unrelated,review,exact], '726 N Scarlet Dr, Grand Junction CO 81505');
  assert.deepEqual(Array.from(result,x=>x.id),['exact','check','other']);
});

test('nearby saved FHE outranks public spelling variations but an exact address stays first',()=>{
  const fhe={...row('fhe','freightiq',4500,'FHE USA'),address:'1597 Cipolla Rd, Fruita, CO 81521'};
  const local={...row('public','place',4000),address:fhe.address};
  const ohio={...row('ohio','place',2200000),address:'1597 Cupola Way, Columbus, OH 43215'};
  const alabama={...row('alabama','place',2300000),address:'1597 Chipola Rd, Slocomb, AL 36375'};
  for(const query of ['1597 cipola rd','1597 cipola way']){
    const results=[ohio,alabama,local,fhe];
    assert.equal(rank(results,query)[0].id,'fhe');
    const exact={...local,id:'exact',address:query+', Fruita, CO 81521'};
    assert.equal(rank([...results,exact],query)[0].id,'exact');
  }
});

test('split names respect exact spelling, unrelated endings, chain proximity and numeric boundaries',()=>{
 const target=row('joined','freightiq',300000,'Summit Outdoor Firepits');
 const exact=row('exact','freightiq',310000,'Summit Outdoor Fire Pits');
 const other=row('other','freightiq',50,'Summit Outdoor Supply');
 assert.equal(rank([other,target],'Summit Outdoor Fire P')[0].id,'joined');
 assert.equal(rank([other,target,exact],'Summit Outdoor Fire Pits')[0].id,'exact');
 assert.equal(rank([other,target],'Summit Outdoor Fire Pump')[0].id,'other');
 for(const query of ['Walmart','Home Depot']){
   const chain=[row('far','freightiq',300000,query),row('near','freightiq',3000,query)];
   assert.equal(rank(chain,query)[0].id,'near');
 }
 assert.equal(c.exports.locationTextMatch('Shop 121','', 'Shop 12 1'),0);
});
