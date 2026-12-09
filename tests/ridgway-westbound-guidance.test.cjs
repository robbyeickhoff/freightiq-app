const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const ts = require('typescript');
const vm = require('node:vm');
const exportsObject = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('utils/ridgway-westbound-guidance.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
}).outputText, {
  exports: exportsObject,
  require: () => require('../routing-lab/src/data/telluride-route-zones.v1.json'),
});
const { ridgwayWestboundGuidance } = exportsObject;
const ridgway = {lat:38.151847,lng:-107.750822};
const logHill = {lat:38.19554,lng:-107.78971};
const mountainVillage = {lat:37.933207,lng:-107.851466};
const northApproach = {lat:39.11842,lng:-108.64458};

test('documented Ridgway and Log Hill guidance is offered on the north approach only', () => {
  const points = [mountainVillage, logHill, ridgway];
  assert.equal(JSON.stringify(ridgwayWestboundGuidance(points,northApproach)),
    JSON.stringify([{before:[2],after:[1]},{before:[1],after:[0]}]));
  assert.equal(ridgwayWestboundGuidance(points,mountainVillage).length,0);
  assert.equal(ridgwayWestboundGuidance([ridgway,logHill],northApproach).length,0);
  assert.equal(ridgwayWestboundGuidance(points,logHill).length,0);
});
