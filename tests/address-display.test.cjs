const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),cp=require('node:child_process'),os=require('node:os'),path=require('node:path');
function loadUtility(name) {
 const context={exports:{},RegExp,require: dependency => loadUtility(dependency)};
 const source=fs.readFileSync(path.join('utils',name+'.ts'),'utf8');
 vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,context);
 return context;
}
const c=loadUtility('address-display');
test('Map Recents formats both address pins and saved stop addresses without changing the pin', () => {
  const screen = fs.readFileSync('app/(tabs)/(map)/index.tsx', 'utf8');
  const row = screen.split('recent.map(entry => {')[1].split('return (')[0];
  const render = new Function('entry', 'pins', 'displayRouteEndpointAddress', 'displayStopName',
    row + 'return [label, detail]');
  const pin = Object.freeze({name: 'Nucla Co-op', address: '995 Main Street, Nucla, Colorado 81424, United States'});
  const labels = entry => render(entry, [], c.exports.displayRouteEndpointAddress, c.exports.displayStopName);
  assert.deepEqual(labels({kind:'address', pin}), ['995 Main St, Nucla, CO 81424', 'Address']);
  assert.deepEqual(labels({kind:'stop', ...pin}), ['Nucla Co-op', '995 Main St, Nucla, CO 81424']);
});
test('Home Base display abbreviates the street and state and removes the country',()=>{
 assert.equal(c.exports.displayRouteEndpointAddress('788 22 Road, Grand Junction, Colorado 81505, United States'),'788 22 Rd, Grand Junction, CO 81505');
});
const {abbreviateRoadText,abbreviateAddress,displayStopName,ROAD_TYPE_ABBREVIATIONS}=c.exports;
test('collapsed route addresses omit towns after a street period or a unit', () => {
  const { displayRouteStreet } = c.exports;
  assert.equal(displayRouteStreet(abbreviateAddress('300 S Mahoney Drive, Unit 3C Telluride, Colorado 81435')), '300 S Mahoney Dr, Unit 3C');
  assert.equal(displayRouteStreet('650 S Park Rd. Telluride, Co 81435'), '650 S Park Rd');
  assert.equal(displayRouteStreet('100 St. James Rd, Unit 3C, Telluride, CO 81435'), '100 St. James Rd, Unit 3C');
});
const cases=[
 ['North Avenue','North Ave'],['2930 NORTH AVE','2930 NORTH AVE'],
 ['Turn left onto North Avenue.','Turn left onto North Ave.'],
 ['Continue on North Ave / US 6','Continue on North Ave / US 6'],
 ['South Street','South St'],['West Boulevard','West Blvd'],['East Drive','East Dr'],
 ['2121 North Avenue Suite D','2121 North Ave Suite D'],['North Crest Drive','N Crest Dr'],
 ['North Otter Drive','N Otter Dr'],['North 12th Street','N 12th St'],['N Road','N Rd'],
 ['North Highway 50','N Hwy 50'],['West Pacific Avenue','W Pacific Ave'],['326 North Fir Street','326 N Fir St'],['South','South'],['East Main Road','E Main Rd'],['Main Road East','Main Rd E'],['Gunnison River Drive','Gunnison River Dr'],['461 Ponderosa Drive','461 Ponderosa Dr'],['125 3rd Avenue','125 3rd Ave'],['North River Road','N River Rd'],['County Road 17','County Rd 17'],['Highway 50 West','Hwy 50 W'],['Main Street / US 50','Main St / US 50'],['Turn right onto Main Street. Continue on Oak Drive.','Turn right onto Main St. Continue on Oak Dr.'],['120 Main Street North Apt 2','120 Main St N Apt 2'],['120 Main Street #4','120 Main St #4'],['Drive Street','Drive St'],['Avenue Road','Avenue Rd'],['US 50 / CO 141 West','US 50 / CO 141 W'],['Grand Junction','Grand Junction'],['Street Food Market','Street Food Market'],['Driveway','Driveway'],['5 Rue Émile Street','5 Rue Émile St'],['Main St','Main St']];
test('road suffixes abbreviate consistently, including numbered roads and maneuver text',()=>{for(const [input,expected] of cases){assert.equal(abbreviateRoadText(input),expected,input);assert.equal(abbreviateRoadText(expected),expected)}});
test('address display preserves locality and original data; business names stay original',()=>{
 const original='461 Ponderosa Drive, Grand Terrace, Colorado 81432';assert.equal(abbreviateAddress(original),'461 Ponderosa Dr, Grand Terrace, Colorado 81432');assert.equal(original,'461 Ponderosa Drive, Grand Terrace, Colorado 81432');
 assert.equal(displayStopName('3759 Ponderosa Drive'),'3759 Ponderosa Dr');assert.equal(displayStopName('Street Food Market'),'Street Food Market');assert.equal(displayStopName('River Road Supply'),'River Road Supply');assert.equal(displayStopName('North West Supply'),'North West Supply');assert.equal(abbreviateAddress('326 North Fir Street, North Bend, OR'),'326 N Fir St, North Bend, OR');
 assert.equal(abbreviateAddress('120 Main Street\nUnit 2\nGrand Terrace, CO'),'120 Main St\nUnit 2\nGrand Terrace, CO');
 for(const [word,short] of Object.entries(ROAD_TYPE_ABBREVIATIONS))assert.equal(abbreviateRoadText('123 Maple '+word), '123 Maple '+short);
});
test('native suffix tables match the shared display vocabulary',()=>{
 const swift=fs.readFileSync('native-navigation/FreightIQNavigation.swift','utf8').split('private let displayedRoadPattern')[0];const kotlin=fs.readFileSync('native-navigation-android/FreightIQAndroidNavigationView.kt','utf8').split('private val displayedRoadPattern')[0];
 for(const [key,value] of Object.entries(ROAD_TYPE_ABBREVIATIONS)){assert.ok(swift.includes(`"${key}": "${value}"`),key);assert.ok(kotlin.includes(`"${key}" to "${value}"`),key)}
});
test('iPhone native formatter executes the same street and maneuver cases',{skip:process.platform!=='darwin'},()=>{
 const source=fs.readFileSync('native-navigation/FreightIQNavigation.swift','utf8');const begin=source.indexOf('// Screen text only:');const end=source.indexOf('func navigationRoadKey(');const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fiq-address-display-'));
 try{fs.writeFileSync(path.join(dir,'Checks.swift'),'import Foundation\n'+source.slice(begin,end)+cases.map(([input,expected])=>`precondition(abbreviatedRoadText(${JSON.stringify(input)}) == ${JSON.stringify(expected)})`).join('\n'));cp.execFileSync('xcrun',['swift',path.join(dir,'Checks.swift')])}finally{fs.rmSync(dir,{recursive:true,force:true})}
});
test('preview instructions use road names without appended references',()=>{
 const format=c.exports.displayPreviewInstruction;
 assert.equal(format('Turn left onto Patterson Road/F.','Patterson Road','F'),'Turn left onto Patterson Rd.');
 assert.equal(format('Turn right onto North 1st Street / 26.','North 1st Street','26'),'Turn right onto N 1st St.');
 assert.equal(format('Turn right onto D 1/2 Road/D ½.','D 1/2 Road','D ½'),'Turn right onto D 1/2 Rd.');
 assert.equal(format('Turn right onto US 50.', '', 'US 50'),'Turn right onto US 50.');
 assert.equal(format('Turn left.','Patterson Road','F'),'Turn left.');
});

test('state-named streets retain their names in shared address display',()=>{
 for(const street of ['Colorado','California','Washington','Georgia','New York']) {
  assert.equal(abbreviateAddress(`223 E ${street} Avenue, Telluride, Colorado 81435`),`223 E ${street} Ave, Telluride, Colorado 81435`);
 }
 for(const file of ['app/(tabs)/(map)/index.tsx','app/(tabs)/(map)/todays-route.tsx','app/(tabs)/(map)/search-collection.tsx','components/route-plan-sheet.tsx']) {
  assert.ok(!fs.readFileSync(file,'utf8').includes('replace(/\\bColorado\\b/'), file+' must not replace street-name words globally');
 }
});

test('unit-first delivery labels retain the street in sequence, route and guidance', () => {
 const {displayRouteStreet,displayRouteAddress} = c.exports;
 for(const separator of [', ', '\n', ' ']) {
  const address = 'UNIT 1A'+separator+'620 Mountain Village Boulevard, Mountain Village, CO 81435';
  assert.equal(displayRouteStreet(address),'620 Mountain Village Blvd · Unit 1A');
  assert.equal(displayRouteAddress(address),'620 Mountain Village Blvd · Unit 1A, Mountain Village, CO 81435');
 }
 assert.equal(displayRouteStreet('UNIT 1A, 620 MOUNTAIN VILLAGE BLVD, MOUNTAIN VILLAGE, CO 81435'),'620 MOUNTAIN VILLAGE BLVD · Unit 1A');
 assert.equal(displayRouteStreet('Suite C, 780 Vance Drive, Telluride, CO 81435'),'780 Vance Dr · Suite C');
 assert.equal(displayRouteStreet('#2, 120 North Main Street, Ouray, CO 81427'),'120 N Main St · #2');
 assert.equal(displayRouteStreet('620 Mountain Village Blvd, Unit 1B, Mountain Village, CO 81435'),'620 Mountain Village Blvd, Unit 1B');
 assert.equal(displayRouteStreet('UNIT 1A, Mountain Village, CO 81435'),'UNIT 1A');
});
