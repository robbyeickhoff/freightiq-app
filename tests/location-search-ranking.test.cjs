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
