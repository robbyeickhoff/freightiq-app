const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),path=require('node:path');
const cache={};function load(file){if(cache[file])return cache[file];const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports,require:n=>load(path.resolve(path.dirname(file),n)+(n.endsWith('.ts')?'':'.ts'))});return cache[file]=exports;}
const m=load(process.cwd()+'/utils/address-identity.ts'),terms=load(process.cwd()+'/utils/address-terms.ts').ADDRESS_TERMS;
test('all shared standard forms are symmetric and idempotent in search keys',()=>{
 for(const [full,short] of Object.entries(terms)){
  assert.equal(m.normalizeAddressText(`101 Example ${full.toUpperCase()}.`),m.normalizeAddressText(`101 Example ${short}`),full);
  assert.equal(m.normalizeAddressText(m.normalizeAddressText(full)),m.normalizeAddressText(full),full);
 }
});
test('SQL address vocabulary stays in parity with every mobile term',()=>{
 const migration=fs.readdirSync('supabase/migrations').find(n=>n.endsWith('_normalize_saved_stop_addresses.sql'));
 const sql=fs.readFileSync('supabase/migrations/'+migration,'utf8');
 for(const [full,short] of Object.entries(terms))if(full!==short)assert.ok(sql.includes(`('${full}','${short}')`),full);
});
test('missing units are compatible; explicit different units, numbers, fractions and directions are distinct',()=>{
 assert.ok(m.sameStreetAddress('STE A2, 305 Society Drive','305 Society Dr'));
 assert.ok(m.sameStreetAddress('305 Society Dr #A2','305 Society Drive Suite A2'));
 for(const [a,b] of [['305 Society Dr Unit A2','305 Society Dr Unit B2'],['101 North Main St','101 South Main St'],['101 NE Main St','101 NW Main St'],['30 3/4 Road','303/4 Rd'],['101 Main Street','102 Main St'],['101 Main Rd','101 Main St']])assert.equal(m.sameStreetAddress(a,b,true),false,`${a} / ${b}`);
 assert.ok(m.sameStreetAddress('30¾ Road','30 3/4 Rd'));
 assert.ok(m.sameStreetAddress('101 Northeast Main Avenue','101 NE Main Ave'));
});
test('street typos tolerate one letter or transposition without fuzzy numeric/unit changes',()=>{
 for(const word of ['Campbel','Campbelle','Campblll','Campblel'])assert.ok(m.sameStreetAddress(`101 ${word} Ln`,'101 Campbell Lane',true),word);
 assert.equal(m.sameStreetAddress('101 Campbel Ln','101 Campbell Lane'),false);
 assert.equal(m.sameStreetAddress('101 Cmpbll Ln','101 Campbell Lane',true),false);
 assert.equal(m.sameStreetAddress('101 Campbel Ln Apt 2','101 Campbell Ln Apt 3',true),false);
});

test('numbered street names match in either spelling while explicit units remain distinct', () => {
  assert.equal(m.normalizeAddressText('125 Third Avenue, Ouray, CO'), m.normalizeAddressText('125 3rd Ave, Ouray, CO'));
  assert.equal(m.sameStreetAddress('125 N Third Avenue #2', '125 North 3rd Ave Apt 2'), true);
  assert.equal(m.sameStreetAddress('125 Third Avenue #2', '125 3rd Ave #3'), false);
  assert.equal(m.sameStreetAddress('125 Third Avenue', '125 Fourth Ave', true), false);
});

test('lookup cleanup splits compact road numbers without damaging numbered street names', () => {
  assert.equal(m.cleanLocationSearchQuery('788 22Rd,, Grand Junction'), '788 22 Rd, Grand Junction');
  assert.equal(m.cleanLocationSearchQuery('125 3rd'), '125 3rd');
  assert.equal(m.cleanLocationSearchQuery('125 21st St, Unit 4'), '125 21st St, Unit 4');
  assert.equal(m.cleanLocationSearchQuery('Company Office, LLC'), 'Company Office, LLC');
});

test('business loop aliases preserve the highway, direction and unit', () => {
  const full = '432 E Interstate 25 Business Loop Suite 6';
  const short = '432 E I-25BL #6';
  assert.equal(m.sameStreetAddress(short, full), true);
  assert.equal(m.sameGeocodedStreet(full, short), true);
  assert.equal(m.normalizeStreet(m.normalizeStreet(full)), m.normalizeStreet(short));
  for (const street of ['432 E I-25', '432 E I-26BL', '432 E US-25BL', '432 W I-25BL',
    '432 E I-25 Business Spur', '432 E I-25BL Unit 7', '433 E I-25BL']) {
    assert.equal(m.sameStreetAddress(street, full, true), false, street);
    assert.equal(m.sameGeocodedStreet(full, street), false, street);
  }
});
