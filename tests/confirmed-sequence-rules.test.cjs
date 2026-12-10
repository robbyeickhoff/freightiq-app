const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

const storage = new Map();
function load(file) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText, { exports, require: name => {
    if (name === '@react-native-async-storage/async-storage') return {
      getItem: async key => storage.get(key) ?? null,
      setItem: async (key, value) => { storage.set(key, value); },
    };
    return load(path.resolve(path.dirname(file), name) + '.ts');
  } });
  return exports;
}

const { draftRouteFlowRule, draftSequenceRule, applyConfirmedSequenceRule } = load(path.resolve('utils/confirmed-sequence-rules.ts'));
const { readConfirmedSequenceRules, saveConfirmedSequenceRule, deleteConfirmedSequenceRule,
  setConfirmedSequenceRuleEnabled } = load(path.resolve('utils/confirmed-sequence-rule-storage.ts'));
const evidence = { cells: [[3800,-10800],[3801,-10801],[3802,-10802]], before:[0,2,1], after:[0,1,2], moved:1 };
const draft = () => draftSequenceRule({earlier:1,later:2,explanation:'Finish the nearer area on this approach.'}, evidence, 'one');
const driver = [
  {id:'different-entry',lat:38.005,lng:-107.995},
  {id:'different-later',lat:38.025,lng:-108.015},
  {id:'different-earlier',lat:38.015,lng:-108.005},
];

test('draft requires a supported move and a distinct entry area', () => {
  assert.ok(draft());
  assert.equal(draftSequenceRule({earlier:0,later:2,explanation:'Unsupported'},evidence,'bad'),undefined);
  assert.equal(draftSequenceRule({earlier:1,later:2,explanation:'Same cell'},
    {...evidence,cells:[[3801,-10801],[3801,-10801],[3802,-10802]]},'bad'),undefined);
});

test('a confirmed rule transfers to different stops on the matching approach only', () => {
  const rule = draft();
  const result = applyConfirmedSequenceRule(driver,[rule],driver[0].id,undefined,(_candidate,cap)=>cap===120);
  assert.equal(result.order.map(stop=>stop.id).join(','),'different-entry,different-earlier,different-later');
  assert.equal(result.rule.id,'one');
  const reverse = [driver[1],driver[2],driver[0]];
  assert.equal(applyConfirmedSequenceRule(reverse,[rule],undefined,undefined,()=>true).order,reverse);
  assert.equal(applyConfirmedSequenceRule(driver,[rule],undefined,driver[2].id,()=>true).order,driver);
  assert.equal(applyConfirmedSequenceRule(driver,[rule],undefined,undefined,()=>false).order,driver);
  assert.equal(applyConfirmedSequenceRule(driver,[{...rule,enabled:false}],undefined,undefined,()=>true).order,driver);
});

test('private rules persist per account and can be disabled or deleted', async () => {
  await Promise.all([saveConfirmedSequenceRule('owner',draft()),saveConfirmedSequenceRule('owner',{...draft(),id:'two'})]);
  assert.equal((await readConfirmedSequenceRules('owner')).length,2);
  assert.equal((await readConfirmedSequenceRules('other')).length,0);
  await setConfirmedSequenceRuleEnabled('owner','one',false);
  assert.equal((await readConfirmedSequenceRules('owner')).find(rule=>rule.id==='one').enabled,false);
  await deleteConfirmedSequenceRule('owner','one');
  assert.equal((await readConfirmedSequenceRules('owner')).map(rule=>rule.id).join(','),'two');
});

test('route-flow rule moves a corridor segment only on a matching approach and exit', async () => {
  const cells = Array.from({length: 6}, (_, index) => [3800 + index, -10800]);
  const evidence = {cells,before:[0,1,2,3,4,5],after:[0,4,1,2,3,5]};
  const rule = draftRouteFlowRule({explanation:'Clear the side road before continuing through the corridor.'}, evidence, 'flow');
  assert.ok(rule);
  assert.equal(rule.flow.original.length, 4);
  assert.equal(rule.flow.preferred.length, 4);
  await saveConfirmedSequenceRule('flow-owner',rule);
  const [saved] = await readConfirmedSequenceRules('flow-owner');
  const stops = cells.map(([lat,lng], index) => ({id:`new-${index}`,lat:(lat+0.5)/100,lng:(lng+0.5)/100}));
  const alternateOrder = [stops[0],stops[2],stops[1],stops[3],stops[4],stops[5]];
  const extraDelivery = {...stops[2],id:'extra-delivery'};
  alternateOrder.splice(2,0,extraDelivery);
  const result = applyConfirmedSequenceRule(alternateOrder,[saved],stops[0].id,stops[5].id,(_,cap)=>cap===120);
  assert.equal(result.order.map(stop=>stop.id).join(','),'new-0,new-4,new-1,new-2,extra-delivery,new-3,new-5');
  const reverse = [...stops].reverse();
  const missingExit = stops.slice(0,-1);
  for (const incompatible of [reverse,missingExit]) {
    assert.equal(applyConfirmedSequenceRule(incompatible,[saved],undefined,undefined,()=>true).order,incompatible);
  }
  assert.equal(applyConfirmedSequenceRule(stops,[saved],undefined,undefined,()=>false).order,stops);
});
