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
    if (name.endsWith('.json')) return require(path.resolve(path.dirname(file), name));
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
  await Promise.all([saveConfirmedSequenceRule('owner',draft()),saveConfirmedSequenceRule('owner',{...draft(),id:'two',later:[3803,-10803]})]);
  assert.equal((await readConfirmedSequenceRules('owner')).length,2);
  assert.equal((await readConfirmedSequenceRules('other')).length,0);
  await setConfirmedSequenceRuleEnabled('owner','one',false);
  assert.equal((await readConfirmedSequenceRules('owner')).find(rule=>rule.id==='one').enabled,false);
  await deleteConfirmedSequenceRule('owner','one');
  assert.equal((await readConfirmedSequenceRules('owner')).map(rule=>rule.id).join(','),'two');
});

test('matching instructions require an explicit update and keep the existing ID and enabled state', async () => {
  const account = 'duplicate-check';
  const original = draft();
  await saveConfirmedSequenceRule(account, original);
  await setConfirmedSequenceRuleEnabled(account, original.id, false);
  const revised = { ...original, id: 'new-draft', text: 'Revised explanation.' };
  const { duplicate } = await saveConfirmedSequenceRule(account, revised);
  assert.equal(duplicate.id, original.id);
  assert.equal((await readConfirmedSequenceRules(account))[0].text, original.text);

  const { saved } = await saveConfirmedSequenceRule(account, revised, duplicate.id);
  assert.equal(saved.id, original.id);
  assert.equal(saved.enabled, false);
  assert.equal(saved.text, revised.text);
  assert.equal((await readConfirmedSequenceRules(account)).length, 1);
  await assert.rejects(saveConfirmedSequenceRule(account, { ...revised, earlier: [3804, -10804] }, duplicate.id));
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

test('nearby stops can draft a personal rule and reuse it with the same approach and exit', async () => {
  const lead = { id: 'lead', lat: 38.005, lng: -107.995 };
  const exit = { id: 'exit', lat: 38.015, lng: -108.015 };
  const nick = { id: 'import-1', freightIqStop: false, manifestDeliveryKey: 'nick-at-pacific', lat: 38.016, lng: -108.016 };
  const yx = { id: 'yx', lat: 38.025, lng: -108.025 };
  const stops = [lead, yx, nick, exit];
  const cells = stops.map(stop => [Math.floor(stop.lat * 100), Math.floor(stop.lng * 100)]);
  const rule = draftRouteFlowRule({ explanation: 'Visit Nick before YX on this approach.' },
    { cells, before: [0, 1, 2, 3], after: [0, 2, 1, 3] }, 'nearby', stops);
  assert.ok(rule.stopOrder);
  await saveConfirmedSequenceRule('nearby-driver', rule);
  const rules = await readConfirmedSequenceRules('nearby-driver');
  const nextRoute = [lead, yx, { ...nick, id: 'import-2' }, exit];
  const apply = (route, fixedFirst, withinBudget = () => true) =>
    applyConfirmedSequenceRule(route, rules, fixedFirst, undefined, withinBudget);
  assert.equal(apply(nextRoute).order.map(stop => stop.id).join(','), 'lead,import-2,yx,exit');
  assert.equal(apply(nextRoute, undefined, () => false).order, nextRoute);
  const differentExit = [...nextRoute.slice(0, -1), { ...exit, lat: 39 }];
  assert.equal(apply(differentExit).order, differentExit);
});

test('two stops in one area can draft at the route boundary while preserving fixed stops', () => {
  const stops = [
    { id: 'first', lat: 38.001, lng: -107.991 },
    { id: 'second', lat: 38.002, lng: -107.992 },
  ];
  const rule = draftRouteFlowRule({ explanation: 'Approach the second delivery first.' }, {
    cells: [[3800, -10800], [3800, -10800]], before: [0, 1], after: [1, 0],
  }, 'same-area', stops);
  assert.ok(rule.stopOrder);
  assert.equal(applyConfirmedSequenceRule(stops, [rule], undefined, undefined, () => true).order[0].id, 'second');
  assert.equal(applyConfirmedSequenceRule(stops, [rule], 'first', undefined, () => true).order, stops);
});

test('a draft clipped by an older server displays only its complete sentence', () => {
  const { fitSequenceRuleText } = load(path.resolve('supabase/functions/_shared/sequence-rule-text.ts'));
  const complete = 'Run Nick first for an easier right turn.';
  assert.equal(fitSequenceRuleText((complete + ' ' + 'Another consideration '.repeat(20)).slice(0, 300)), complete);
  assert.equal(fitSequenceRuleText('A'.repeat(300)), '');
});

test('Nextran 7 to 5 keeps its own reasons and editable order without generated wording', async () => {
  const { draftCorrectionRule } = load(path.resolve('utils/confirmed-sequence-rules.ts'));
  const stops = ['A','B','C','D','Nextran Truck Centers','E','G','F'].map(name=>({id:name,name}));
  const edited = stops.map(s=>s.id);
  const original = ['A','B','C','D','E','F','Nextran Truck Centers','G'];
  const index = id=>edited.indexOf(id);
  const intermediate = [...edited.slice(0,6),'F','G'];
  const history = new Map();
  recordSequenceMove(history,edited[4],original,intermediate);
  const [first] = confirmedMoves(original,edited,history).values();
  const move = {before:first.before.map(index),after:first.after.map(index),
    moved:4,cells:stops.map((_,i)=>[3900+i,-10800]),reasons:['road-flow','right-turn']};
  const draft = (proposal, change={})=>draftCorrectionRule(proposal,{...move,...change},'nextran',stops);
  for(const proposal of [undefined,null,{explanation:' '},{explanation:'a'.repeat(310)}]){
    const rule = draft(proposal);
    assert.match(rule.text,/flowing smoothly.*right turn\.$/);
    assert.deepEqual(Array.from(rule.exampleOrder),['Nextran Truck Centers','E','F']);
  }
  assert.equal(draft({explanation:'Use the preferred approach.'}).text,draft(null).text);
  const good = 'Take the right turn to keep the route flowing smoothly.';
  assert.equal(draft({explanation:good}).text,good);
  assert.equal(draft({explanation:'At stop 5, take the right turn for better flow.'}).text,draft(null).text);
  assert.match(draft(null,{reasons:['vehicle-positioning']}).text,/backing or maneuvering at this delivery/);
  assert.equal(draft(null,{reasons:['time-constraint','road-flow']}),undefined);
  assert.equal(draft(null,{after:move.before}),undefined);
  assert.equal(draft(null,{after:move.after.map(()=>0)}),undefined);
  assert.equal((await readConfirmedSequenceRules('pixel-user')).length,0);
  await saveConfirmedSequenceRule('pixel-user',{...draft(null),text:'Edited by the driver.'});
  assert.equal((await readConfirmedSequenceRules('pixel-user'))[0].text,'Edited by the driver.');
});

const { confirmedMoves, sequenceSections, sectionLesson, recordSequenceMove, matchesFinalOrder } = load(path.resolve('utils/route-correction-evidence.ts'));
const { matchesCorrection, matchesSection, draftCorrectionRule, correctionExplanation } = load(path.resolve('utils/confirmed-sequence-rules.ts'));

test('Grand Junction: keep Nextran first and learn the final swap with FHE, never Nextran', () => {
  const original = ['A','B','C','D','Co-op','FHE','Nextran','Katia'];
  const middle = ['A','B','C','D','Nextran','Co-op','FHE','Katia'];
  const final = ['A','B','C','D','Nextran','Co-op','Katia','FHE'];
  const history = new Map();
  recordSequenceMove(history, 'Nextran', original, middle);
  recordSequenceMove(history, 'Katia', middle, final);
  const stops = final.map((id,i)=>({id,name:id,lat:39+i/10,lng:-108}));
  const cells = stops.map(s=>[Math.floor(s.lat*100),-10800]);
  const index = id=>final.indexOf(id);
  const draft = (id, move)=>draftCorrectionRule(null,{
    cells, before:move.before.map(index), after:move.after.map(index),
    moved:index(id), reasons:['road-flow','right-turn','next-stop-setup']
  },id,stops);
  const [first,second] = confirmedMoves(original,final,history).values();
  assert.deepEqual([...draft('Nextran',first).exampleOrder], ['Nextran','Co-op','FHE']);
  assert.ok(matchesCorrection(first,stops,'Nextran',draft('Nextran',first)));
  assert.deepEqual([...second.before],middle);
  assert.deepEqual([...second.after],final);
  const rule = draft('Katia',second);
  assert.deepEqual([...rule.exampleOrder],['Katia','FHE']);
  assert.deepEqual([...rule.stopOrder.preferred],['stop:Katia','stop:FHE']);
  assert.ok(matchesCorrection(second,stops,'Katia',{...rule,text:'Better return to base'}));
  const startingStops = original.map(id=>stops.find(stop=>stop.id===id));
  const replay = (order, preference)=>applyConfirmedSequenceRule(order,[preference],undefined,undefined,()=>true).order;
  const stepOne = replay(startingStops,draft('Nextran',first));
  assert.deepEqual(Array.from(stepOne,s=>s.id),middle);
  assert.deepEqual(Array.from(replay(stepOne,rule),s=>s.id),final);
  const bad = {before:original,after:[...original.slice(0,6),'Katia','Nextran']};
  assert.equal(matchesCorrection(bad,stops,'Katia'),false); // reasons-only path
  assert.equal(matchesCorrection(second,stops,'Katia',draft('Katia',bad)),false);
  assert.equal(matchesCorrection(second,stops,'Katia',{...rule,exampleOrder:['Katia','Nextran']}),false);
  assert.equal(matchesCorrection(second,stops,'Katia',{...rule,stopOrder:{...rule.stopOrder,
    preferred:['stop:Katia','stop:Nextran']}}),false);
  assert.equal(matchesCorrection(second,[...stops].reverse(),'Katia',rule),false);
});

test('repeat taps, reversals, partial undo and return to the original slot',()=>{
  const original = [...'ABCDE'], moves = new Map();
  recordSequenceMove(moves,'D',original,[...'ABDCE']);
  recordSequenceMove(moves,'D',[...'ABDCE'],[...'ADBCE']);
  const resolve = order=>[...confirmedMoves(original,[...order],moves).values()][0];
  assert.deepEqual([...resolve('ADBCE').after], [...'ADBCE']);
  assert.deepEqual([...resolve('ABDCE').after], [...'ABDCE']);
  assert.equal(resolve('ABCDE'),undefined);
  // E later moved ahead of D. D is back in slot four but still before C.
  assert.deepEqual([...resolve('ABEDC').after], [...'ABDCE']);
  recordSequenceMove(moves,'D',[...'ADBCE'],original);
  assert.equal(resolve('ABCDE'),undefined);
});

test('D returns to fourth but keeps D before B after C and E move ahead', async () => {
  const original = [...'ABCDE'], final = [...'ACEDB'], history = new Map();
  recordSequenceMove(history,'D',original,[...'ADBCE']);
  recordSequenceMove(history,'C',[...'ADBCE'],[...'ACDBE']);
  recordSequenceMove(history,'E',[...'ACDBE'],final);
  const reviews = confirmedMoves(original,final,history);
  const move = [...reviews.values()].find(m=>m.moved==='D');
  assert.ok(move);
  const stops = final.map((id,i)=>({id,name:id,lat:39+i/10,lng:-108}));
  const index = id=>final.indexOf(id);
  const rule = draftCorrectionRule(null,{
    cells:stops.map(s=>[Math.floor(s.lat*100),-10800]), moved:index('D'),
    before:move.before.map(index),after:move.after.map(index), reasons:['right-turn']
  },'fourth',stops);
  assert.deepEqual([...rule.exampleOrder],['D','B']);
  assert.ok(matchesCorrection(move,stops,'D',rule));
  await saveConfirmedSequenceRule('same-slot',rule);
  const [saved] = await readConfirmedSequenceRules('same-slot');
  assert.ok(matchesCorrection(move,stops,'D',saved));
  assert.equal(matchesCorrection(move,stops,'D',{...saved,exampleOrder:['D','C']}),false);
});

test('split incompatible crossings and retain the unreviewed part on Back to Sequence',()=>{
  const original = [...'ABCDE'], final = [...'ADCBE'], history = new Map();
  recordSequenceMove(history,'D',original,[...'ADBCE']);
  recordSequenceMove(history,'C',[...'ADBCE'],final);
  const pieces = [...confirmedMoves(original,final,history).values()].filter(m=>m.moved==='D');
  assert.equal(pieces.length,2);
  pieces[0].keys.forEach(key=>history.delete(key));
  const pending = [...confirmedMoves(original,final,history).values()].filter(m=>m.moved==='D');
  assert.deepEqual(pending,[pieces[1]]);
});

test('only the driver who last crossed a pair gets credit, with no passive or undone moves',()=>{
  const original = [...'ABC'], final = [...'ACB'], history = new Map();
  recordSequenceMove(history,'C',original,final);
  recordSequenceMove(history,'B',final,original);
  assert.equal(confirmedMoves(original,original,history).size,0);
  recordSequenceMove(history,'B',original,final);
  assert.deepEqual(Array.from(confirmedMoves(original,final,history).values(),m=>m.moved),['B']);
  assert.equal(confirmedMoves(original,[...'ACC'],history).size,0);
});

// Independent oracle: compare each pair across the actual gesture snapshots.
// Check for missing, duplicate and misattributed lessons, not just valid drafts.
for(const [size,depth] of [[5,2],[5,3],[4,4]]) {
  test('all '+depth+'-move sequences with '+size+' stops preserve every lasting crossing',()=>{
    const original = [...'ABCDE'].slice(0,size);
    let cases = 0;
    function walk(order,steps,history){
      if(steps.length<depth){
        for(let from=0;from<size;from++) for(let to=0;to<size;to++){
          if(from===to) continue;
          const next = [...order];
          next.splice(to,0,...next.splice(from,1));
          const log = new Map(history);
          recordSequenceMove(log,order[from],order,next);
          walk(next,[...steps,{from:order,to:next,id:order[from]}],log);
        }
        return;
      }
      cases++;
      const expected=[], actual=[];
      for(const a of original) for(const b of original){
        if(a>=b || order.indexOf(a)<order.indexOf(b)) continue;
        const precedes = list=>list.indexOf(a)<list.indexOf(b);
        const last = steps.findLast(step=>precedes(step.from)!==precedes(step.to));
        expected.push(last.id+':'+b+a);
      }
      for(const move of confirmedMoves(original,order,history).values()){
        assert.ok(matchesFinalOrder(move,order,move.moved));
        for(const a of move.before) for(const b of move.before){
          if(move.before.indexOf(a)<move.before.indexOf(b) && move.after.indexOf(a)>move.after.indexOf(b))
            actual.push(move.moved+':'+b+a);
        }
      }
      const sections = sequenceSections(original,order);
      const restored=original.slice();
      for (const section of sections.values()) restored.splice(section.start,section.after.length,...section.after);
      assert.deepEqual(restored,order);
      const changes = [...sections.values()].flatMap(({before,after}) =>
        before.flatMap((a,i)=>before.slice(i+1).filter(b=>after.indexOf(a)>after.indexOf(b)).map(b=>b+a)));
      assert.deepEqual(changes.sort(),expected.map(pair=>pair.slice(2)).sort());
      assert.deepEqual(actual.sort(),expected.sort(),JSON.stringify(steps));
    }
    walk(original,[],new Map());
    assert.equal(cases,(size*(size-1))**depth);
  });
}

test('all 24 crossings on a 25-stop drag can be drafted, saved and read back',async()=>{
  const original = Array.from({length:25},(_,i)=>String(i));
  const final = ['24',...original.slice(0,-1)], history = new Map();
  recordSequenceMove(history,'24',original,final);
  const stops = final.map((id,i)=>({id,name:'Same name',lat:39+i/100,lng:-108}));
  const index = id=>final.indexOf(id);
  const reviews = [...confirmedMoves(original,final,history).values()];
  assert.equal(new Set(reviews.flatMap(move=>[...move.keys])).size,24);
  for(const [i,move] of reviews.entries()){
    const rule = draftCorrectionRule(null,{
      cells:stops.map(s=>[Math.floor(s.lat*100),-10800]), moved:0,
      before:move.before.map(index), after:move.after.map(index), reasons:['road-flow']
    },'long-'+i,stops);
    assert.ok(rule);
    assert.ok(matchesCorrection(move,stops,'24',rule));
    await saveConfirmedSequenceRule('long-drag',rule);
  }
  const saved = await readConfirmedSequenceRules('long-drag');
  assert.equal(saved.length,reviews.length);
  for(const move of reviews) assert.ok(saved.some(rule=>matchesCorrection(move,stops,'24',rule)));
});

test('every reason gets a complete explanation alone and in any combination', () => {
  const { routeCorrectionReasons } = load(path.resolve('utils/route-correction-evidence.ts'));
  const codes = Object.keys(routeCorrectionReasons);
  const stops = ['A','Residential','Warehouse'].map(name=>({id:name,name}));
  const move = {before:[0,2,1],after:[0,1,2],moved:1,cells:[[3800,-10800],[3801,-10800],[3802,-10800]]};
  for (let mask=1; mask < 2**codes.length; mask++) {
    const reasons = codes.filter((_,i)=>mask & (1<<i));
    const text = correctionExplanation(reasons);
    assert.ok(text.length < 300 && text.endsWith('.'), text);
    assert.ok(!text.includes('undefined'));
    if (reasons.length === 1) {
      const rule = draftCorrectionRule({explanation:routeCorrectionReasons[reasons[0]]},{...move,reasons},'test',stops);
      assert.equal(rule.text,text);
      assert.notEqual(text,routeCorrectionReasons[reasons[0]]);
      assert.deepEqual(Array.from(rule.exampleOrder),['Residential','Warehouse']);
    }
  }
});

test('Residential 9 to 8 is about positioning here unless setup is explicitly selected', () => {
  const stops = ['A','B','C','Bill','Deliveries','F','G','Residential','Warehouse','Park','K'].map(name=>({id:name,name}));
  const move = {before:[0,1,2,3,4,5,6,8,7,9,10],after:stops.map((_,i)=>i),moved:7,
    cells:stops.map((_,i)=>[3800+i,-10800])};
  for (const extra of [[],['right-turn'],['right-turn','road-flow']]) {
    const reasons = ['vehicle-positioning',...extra];
    for (const proposal of [null,{explanation:'Approach eastbound for driver-side backing and easier access to the next stop.'}]) {
      const rule = draftCorrectionRule(proposal,{...move,reasons},'res',stops);
      assert.deepEqual(Array.from(rule.exampleOrder),['Residential','Warehouse']);
      assert.match(rule.text,/backing or maneuvering at this delivery/);
      assert.doesNotMatch(rule.text,/eastbound|driver-side|previous|next|warehouse/i);
      if (extra.length) assert.match(rule.text,/right turn/);
    }
  }
  assert.match(correctionExplanation(['vehicle-positioning','next-stop-setup']),/this delivery.*previous stop/);
});

test('all 782 paths to the Pixel route give one identical section and one rule without Firepits',async()=>{
  const original=[...'12KFOACX9T'], target=[...'12KACOFX9T'];
  const stops=target.map((id,i)=>({id,name:id,lat:39+i/10,lng:-108}));
  const paths=[0,0,0,0,0], instructions=new Set();
  let rule;
  function walk(order,depth){
    if (order.join('')===target.join('')){
      paths[depth]++;
      const sections=sequenceSections(original,order);
      assert.equal(sections.size,1);
      const [section]=sections.values();
      assert.equal(section.before.join(''),'FOAC');
      assert.equal(section.after.join(''),'ACOF');
      const move=sectionLesson(section,['F']);
      assert.equal(move.before.join(''),'KOACX');
      assert.equal(move.after.join(''),'KACOX');
      const subset=stops.filter(s=>move.after.includes(s.id));
      const index=id=>move.after.indexOf(id);
      rule=draftCorrectionRule(null,{
        before:move.before.map(index),after:move.after.map(index),
        cells:subset.map(s=>[Math.floor(s.lat*100),-10800]),moved:1,reasons:['road-flow','right-turn']
      },'section',subset);
      assert.ok(rule && matchesSection(move,subset,rule));
      assert.equal(matchesSection(move,stops,rule),false);
      assert.equal(matchesSection(move,subset,{...rule,exampleOrder:['F','O']}),false);
      instructions.add(JSON.stringify(rule));
    }
    if(depth===4)return;
    for(let from=3;from<=6;from++)for(let to=3;to<=6;to++){
      if(from===to)continue;
      const next=order.slice();
      next.splice(to,0,...next.splice(from,1));
      walk(next,depth+1);
    }
  }
  walk(original,0);
  assert.deepEqual(paths,[0,0,2,52,728]);
  assert.equal(instructions.size,1);
  assert.deepEqual([...rule.exampleOrder],['A','C','O']);
  await saveConfirmedSequenceRule('section-owner',rule);
  const saved=await readConfirmedSequenceRules('section-owner');
  const route=original.filter(id=>id!=='F').map(id=>stops.find(s=>s.id===id));
  const replay=applyConfirmedSequenceRule(route,saved,undefined,undefined,()=>true);
  assert.deepEqual(Array.from(replay.order,s=>s.id),target.filter(id=>id!=='F'));
  assert.equal(original.join(''),'12KFOACX9T');
});

test('independent sections stay separate, including adjacent swaps, undo and Back to Sequence',()=>{
  const original=[...'ABCDEFGH'], final=[...'ACBEDFGH'];
  const sections=sequenceSections(original,final);
  const [first,second]=sections.values();
  assert.deepEqual([first.start,second.start],[1,3]);
  assert.equal(sectionLesson(first,[]).after.join(''),'ACBF');
  assert.equal(sectionLesson(first,['C']),undefined);
  assert.equal(sectionLesson(first,['B','C']),undefined);
  const handled=new Set([sections.keys().next().value]);
  assert.deepEqual([...sequenceSections(original,final,handled).values()],[second]);
  assert.equal(sequenceSections(original,original).size,0);
  assert.equal(sequenceSections(original,[...'ABCDEFFH']).size,0);
  assert.equal(sequenceSections(original,[...'ABCDEFGHI']).size,0);
  assert.equal(sequenceSections(original,[...'ABCDEXGH']).size,0);
});

test('a two-stop lesson after exclusions can be saved locally without the excluded stop',()=>{
  const [section]=sequenceSections([...'ABC'],[...'CBA']).values();
  const move=sectionLesson(section,['B']);
  const stops=move.after.map(id=>({id,name:id,lat:39,lng:-108}));
  const rule=draftCorrectionRule(null,{before:[1,0],after:[0,1],moved:0,
    cells:[[3900,-10800],[3900,-10800]],reasons:['road-flow']},'two',stops);
  assert.ok(rule && matchesSection(move,stops,rule));
  assert.deepEqual([...rule.stopOrder.preferred],['stop:C','stop:A']);
});

test('one 25-stop change fits a single personal rule and survives reload',async()=>{
  const original=Array.from({length:25},(_,i)=>String(i));
  const final=['24',...original.slice(0,24)];
  const [section]=sequenceSections(original,final).values();
  const move=sectionLesson(section,[]);
  const stops=final.map(id=>({id,name:id,lat:39,lng:-108}));
  const rule=draftCorrectionRule(null,{before:original.map(id=>final.indexOf(id)),
    after:final.map((_,i)=>i),cells:stops.map(()=>[3900,-10800]),moved:0,reasons:['road-flow']},'full',stops);
  assert.ok(rule && matchesSection(move,stops,rule));
  await saveConfirmedSequenceRule('full-route',rule);
  const [saved]=await readConfirmedSequenceRules('full-route');
  assert.deepEqual([...saved.exampleOrder],final);
  assert.ok(matchesSection(move,stops,saved));
});

test('two-stop route and filtered pair can be reported without directional evidence',async()=>{
  const writes=[],exports={};
  let retry = false, attempts = 0, reads = 0, override;
  const expired = new AbortController();
  expired.abort();
  const supabase={from:table=>({
    upsert:(row,options)=>({select:field=>({abortSignal:async()=>{
      assert.equal(table,'route_learning_reports');
      assert.equal(options.ignoreDuplicates,true);
      assert.equal(field,'submitted_rule_text');
      attempts++;
      if (retry === 'lost') throw new Error('Response lost');
      if (retry === 'timeout') return {data:null,error:new Error('Aborted')};
      if (retry) return {data:[],error:null};
      writes.push(row);
      return {data:[{submitted_rule_text:row.submitted_rule_text ?? null}],error:null};
    }})}),
    select:field=>({eq:(key,value)=>({abortSignal:check=>({single:async()=>{
      reads++;
      assert.notEqual(check,expired.signal);
      assert.equal(check.aborted,false);
      assert.match(field,/submitted_rule_text,reason/);
      assert.equal(key,'report_key');
      assert.equal(value,writes[0].report_key);
      return override ?? {data:{manual_after_order:null,...writes[0]},error:null};
    }})})}),
  })};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync('utils/route-learning-pilot.ts','utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS},
  }).outputText,{exports,AbortController,setTimeout,clearTimeout,process:{env:{EXPO_PUBLIC_ROUTE_LEARNING_PILOT:'1'}},
    require:name=>name==='./supabase'?{supabase}:load(path.resolve('utils',name+'.ts'))});
  const ids=['A','B'],chosen=['B','A'];
  const [section]=sequenceSections(ids,chosen).values();
  assert.equal(sectionLesson(section,[]).after.join(''),'BA');
  const record={suggestedIds:ids,chosenIds:chosen,reason:'road-flow',routeKey:'test',recordedAt:'today',
    stops:[{id:'A',lat:39,lng:-108},{id:'B',lat:40,lng:-108}]};
  const signal=new AbortController().signal;
  const text = "  Driver’s edit — right turn.\nNext road  ";
  assert.ok(await exports.submitPilotCorrection(record,signal,{flow:{},text}));
  assert.equal(writes[0].submitted_rule_text,text);
  assert.equal(reads,0);
  retry = 'lost';
  assert.ok(await exports.submitPilotCorrection(record,signal,{text}));
  retry = 'timeout';
  assert.ok(await exports.submitPilotCorrection(record,expired.signal,{text}));
  assert.equal(attempts,3);
  assert.equal(reads,2);
  override={data:null,error:new Error('No receipt')};
  await assert.rejects(exports.submitPilotCorrection(record,signal,{text}),/No receipt/);
  override={data:{...writes[0],manual_after_order:null,reason:'other'},error:null};
  await assert.rejects(exports.submitPilotCorrection(record,signal,{text}),/order or reasons/);
  override=undefined;
  retry = true;
  assert.ok(await exports.submitPilotCorrection(record,signal,{flow:{},text}));
  await assert.rejects(exports.submitPilotCorrection(record,signal,{text:'Changed'}),/verify submitted wording/);
  retry = false;
  for(const invalid of ['  ', 'a'.repeat(301)])
    await assert.rejects(exports.submitPilotCorrection(record,signal,{text:invalid}),/Invalid rule wording/);
  record.stops[1].lat=39;
  assert.ok(await exports.submitPilotCorrection(record,signal));
  assert.ok(!('submitted_rule_text' in writes[1]));
  assert.deepEqual([...writes[0].after_cells],[4000,-10800,3900,-10800]);
  assert.deepEqual([...writes[1].manual_after_order],[2,1]);
  assert.equal(await exports.submitPilotCorrection({...record,chosenIds:ids},signal),false);
  assert.equal(await exports.submitPilotCorrection({...record,chosenIds:['B','B']},signal),false);
  assert.equal(writes.length,2);
  for(const row of writes) for(const key of ['candidate_cells','candidate_flow','reviewed_scope'])
    assert.ok(!(key in row));
  assert.ok(await exports.submitPilotCorrection(record,signal,{text,stopOrder:{}}));
  assert.equal(writes[2].submitted_rule_text,text);
  assert.deepEqual([...writes[2].manual_after_order],[2,1]);
  // Same-area swap with a lost response, followed by a stale order.
  retry = 'lost';
  override={data:writes[2],error:null};
  assert.ok(await exports.submitPilotCorrection(record,signal,{text,stopOrder:{}}));
  override={data:{...writes[2],manual_after_order:[1,2]},error:null};
  await assert.rejects(exports.submitPilotCorrection(record,signal,{text,stopOrder:{}}),/order or reasons/);
  retry = false;
  override=undefined;
  const triple={...record,suggestedIds:['A','B','C'],chosenIds:['A','C','B'],
    stops:[...record.stops,{id:'C',lat:38,lng:-108}]};
  for (const shape of [{stopOrder:{}},{flow:{}},{entry:[1,2],earlier:[3,4],later:[5,6]}]) {
    assert.ok(await exports.submitPilotCorrection(triple,signal,{...shape,text}));
    assert.equal(writes.at(-1).submitted_rule_text,text);
  }
});

// Exercise the real prompt handlers with local-only storage and review doubles.
function reviewPrompt(order, ai = true, options = {}) {
  const slots = [], calls = [], exports = {};
  const hints = options.hints ?? new Map();
  let cursor;
  function useState(initial) {
    const i = cursor++;
    if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial;
    return [slots[i], value => { slots[i] = typeof value === 'function' ? value(slots[i]) : value; }];
  }
  const jsx = (type, props) => typeof type === 'function' ? type(props) : props;
  const modules = {
    react: { useState, useRef: value => useState({ current: value })[0], useEffect: fn => useState(() => fn()) },
    '@react-native-async-storage/async-storage': { __esModule: true, default: {
      getItem: async key => hints.get(key), setItem: async (key, value) => hints.set(key, value),
    } },
    'react/jsx-runtime': { jsx, jsxs: jsx },
    'react-native': { Platform: {}, StyleSheet: { create: x => x }, Keyboard: { dismiss() {} },
      useWindowDimensions: () => ({ width: 360, fontScale: 1 }) },
    'expo-crypto': { randomUUID: () => 'test' },
    '@/context/theme-context': { useAppTheme: () => ({ colors: {} }) },
    '@/constants/theme': { Typography: {}, Spacing: {} },
    '@/utils/address-display': { displayStopName: x => x },
    '@/utils/sequence-ai-client': { sequenceAIEnabled: ai, requestSequenceRule: async () => undefined },
    '@/utils/confirmed-sequence-rule-storage': { saveConfirmedSequenceRule: async (_, rule) => {
      calls.push(rule); return options.save ? options.save(rule) : { saved: rule };
    } },
    '@/utils/route-learning-pilot': { submitPilotCorrection: async (record,signal,rule) => { calls.push(record); return options.submit ? options.submit(record,rule) : true; } },
  };
  const file = 'components/sequence-correction-prompt.tsx';
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    fileName: file, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, { exports, AbortController, setTimeout, clearTimeout,
    require: key => modules[key] ?? (key.startsWith('@/utils/') ? load(path.resolve(key.slice(2)+'.ts')) : {}) });
  const stops = [...order].map(id => ({ id, name: id, lat: 39, lng: -108 }));
  const moves = sequenceSections([...order].sort(), [...order]);
  function find(label) {
    cursor = 0;
    const queue = [exports.SequenceCorrectionPrompt({ stops, moves, canShare: true, ...options })];
    while (queue.length) {
      const item = queue.shift();
      if (!item || typeof item !== 'object') continue;
      if (item.style?.display === "none") continue;
      if ([item.label, item.children, item.accessibilityLabel, item.detail].includes(label)) return item;
      queue.push(...[item.children].flat(Infinity));
    }
  }
  async function press(label) {
    const control = find(label);
    assert.ok(control?.onPress && !control.disabled, label);
    control.onPress();
    await new Promise(resolve => setImmediate(resolve));
  }
  return { find, press, calls, stops };
}

test('two changed stops never offer Edit Stops, even with nearby context', async () => {
  const { press, find } = reviewPrompt('ACBD');
  await press('Stops 2–3');
  assert.ok(!find('Edit Stops'));
  await press('Better road flow');
  await press('Draft a Rule');
  assert.ok(find('Review your rule'));
  assert.ok(!find('Edit Stops'));
});

test('default review keeps the full changed sequence without a stop picker', async () => {
  for (const ai of [true, false]) {
    const { press, find, calls } = reviewPrompt('BCA', ai);
    await press('Stops 1–3');
    assert.ok(!find('Edit Stops') && !find('Choose Stops for Rule'));
    await press('Better road flow');
    await press(ai ? 'Draft a Rule' : 'Review Reasons');
    assert.ok(!find('Edit Stops') && !find('Update Review'));
    assert.ok(find('Edit Reasons') && find('Today Only'));
    assert.equal(calls.length, 0);
    if (ai) {
      await press('Save for Me');
      await press('Save Preference');
      assert.deepEqual([...calls[0].stopOrder.preferred], ['stop:B','stop:C','stop:A']);
    } else {
      await press('Send Reasons for Review');
      assert.ok(!find('Also save this preference for me'));
      await press('Send Now');
      assert.equal(calls.length, 1);
      assert.equal(calls[0].chosenIds.join(''), 'BCA');
    }
  }
});

test('review edits are reversible, preserve wording and only save the remaining order', async () => {
  const { press, find, calls, stops } = reviewPrompt('BCA', true, { allowStopEditing: true });
  await press('Stops 1–3');
  assert.ok(!find('Edit Stops') && !find('Choose Stops for Rule'));
  await press('Better road flow');
  await press('Draft a Rule');
  const input = 'Why you changed the order';
  find(input).onChangeText('My wording');
  await press('Edit Stops');
  assert.ok(['A','B','C'].every(id => find(id).checked));
  assert.ok(!find('Save for Me') && !find('Send for Review'));
  await press('A');
  assert.ok(find('Update Review').disabled);
  await press('Cancel');
  await press('Edit Stops');
  assert.ok(find('A').checked);
  await press('C');
  await press('Update Review');
  assert.equal(find(input).value, 'My wording');
  assert.equal(calls.length, 0);
  await press('Edit Stops');
  assert.equal(find('C').checked, false);
  await press('Cancel');
  await press('Save for Me');
  await press('Save Preference');
  assert.deepEqual([...calls[0].stopOrder.preferred], ['stop:B','stop:A']);
  assert.equal(stops.map(s => s.id).join(''), 'BCA');
});

test('review submissions use only checked stops with or without AI drafting', async () => {
  for (const ai of [true, false]) {
    const { press, calls } = reviewPrompt('CBA', ai, { allowStopEditing: true });
    for (const action of ['Stops 1–3','Better road flow', ai ? 'Draft a Rule' : 'Review Reasons',
      'Edit Stops','B','Update Review',ai ? 'Send for Review' : 'Send Reasons for Review','Send Now']) await press(action);
    assert.equal(calls[0].chosenIds.join(''), 'CA');
    assert.equal(calls[0].suggestedIds.join(''), 'AC');
    assert.equal(calls[0].stops.map(s => s.id).join(''), 'CA');
  }
});

async function openDraft(options = {}) {
  const prompt = reviewPrompt('BCA', true, options);
  for (const action of ['Stops 1–3', 'Better road flow', 'Draft a Rule']) await prompt.press(action);
  return prompt;
}

const copyLabel = 'Also save this preference for me';
test('cancel keeps the draft, help remains available and Today Only never saves or sends', async () => {
  const hints = new Map();
  const { press, find, calls } = await openDraft({ hints });
  find('Why you changed the order').onChangeText('Keep my wording');
  for (const choice of ['Save for Me', 'Send for Review', 'Today Only']) {
    await press(choice);
    await press('Cancel');
    assert.equal(find('Why you changed the order').value, 'Keep my wording');
  }
  assert.equal(hints.size, 0);
  await press('What do these choices mean?');
  assert.ok(find('Today Only') && find('Save for Me') && find('Send for Review'));
  await press('Done');
  await press('Today Only');
  await press('Keep for Today');
  assert.equal(calls.length, 0);
  assert.equal(hints.size, 1);
  const next = reviewPrompt('BCA', true, { hints });
  await next.press('Stops 1–3');
  await next.press('Today Only');
  assert.ok(next.find('Done') && !next.find('Keep for Today'));
  assert.equal(next.calls.length, 0);
});

test('personal save is remembered per driver and never submits a report', async () => {
  const hints = new Map();
  for (const [userId, first] of [['one', true], ['one', false], ['two', true]]) {
    const { press, calls } = await openDraft({ hints, userId });
    await press('Save for Me');
    if (first) await press('Save Preference');
    assert.equal(calls.length, 1);
    assert.ok(calls[0].stopOrder);
  }
});

test('review always offers the default personal copy and honors opt-out', async () => {
  const hints = new Map();
  for (const save of [true, false]) {
    let submitted;
    const { press, find, calls } = await openDraft({ hints, submit: (record,rule) => {
      submitted = rule.text;
      return true;
    } });
    find('Why you changed the order').onChangeText('Edited order');
    await press('Send for Review');
    assert.equal(find(copyLabel).checked, true);
    if (!save) await press(copyLabel);
    assert.equal(find(copyLabel).checked, save);
    const send = find('Send Now');
    send.onPress();
    send.onPress();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(calls.length, save ? 2 : 1);
    assert.ok(calls[0].chosenIds);
    assert.equal(submitted,'Edited order');
    if (save) assert.equal(calls[1].text, 'Edited order');
  }
});

test('failed review preserves draft and retry uses the same report key', async () => {
  let attempts = 0;
  const { press, calls } = await openDraft({ submit: () => {
    if (!attempts++) throw new Error('offline');
    return true;
  } });
  for (let i = 0; i < 2; i++) {
    await press('Send for Review');
    await press('Send Now');
  }
  assert.equal(calls.length, 3);
  assert.equal(calls[0].recordedAt, calls[1].recordedAt);
  assert.ok(calls[2].stopOrder);
});

test('retry after partial failure only saves locally and keeps an existing disabled rule', async () => {
  let attempts = 0;
  const { press, find, calls } = await openDraft({ save: rule => {
    if (!attempts++) throw new Error('storage');
    return { duplicate: { ...rule, enabled: false, text: 'Original wording' } };
  } });
  await press('Send for Review');
  await press('Send Now');
  assert.ok(!find('Send Now'));
  await press('Retry Personal Save');
  assert.equal(calls.filter(x => x.chosenIds).length, 1);
  assert.equal(calls.length, 3);
  assert.ok(find('Sent for Review · Existing rule is off'));
  await press('Stops 1–3');
  assert.ok(find('Original wording'));
});

test('retrying a failed submission preserves the opt-out', async () => {
  let attempts = 0;
  const { press, find, calls } = await openDraft({ submit: () => ++attempts > 1 });
  await press('Send for Review');
  await press(copyLabel);
  await press('Send Now');
  await press('Send for Review');
  assert.equal(find(copyLabel).checked, false);
  await press('Send Now');
  assert.equal(calls.length, 2);
  assert.ok(calls.every(x => x.chosenIds));
});

test('local rule labels survive storage without changing the routing instruction', async () => {
  const { routingRuleLabel } = load(path.resolve('utils/routing-rule-label.ts'));
  const { sequenceRuleInstruction } = load(path.resolve('utils/confirmed-sequence-rules.ts'));
  const labels = routingRuleLabel(['10 Main St', '12 North Avenue', '14 North Ave', '16 North Ave']
    .map(line => line + ', Grand Junction, CO 81501'), ['road-flow', 'right-turn']);
  assert.equal(labels.areaLabel, 'North Ave · Grand Junction');
  assert.equal(labels.reasonLabel, 'Road flow · Right turns');
  assert.equal(routingRuleLabel(['1 Main St', '2 State St'], []).areaLabel, '');
  assert.equal(routingRuleLabel(['1 Main St', '2 Main St'].map(line =>
    line + ', Ouray, CO'), []).areaLabel, 'Main St · Ouray');
  const original = draft();
  await saveConfirmedSequenceRule('labels', { ...original, ...labels });
  const [saved] = await readConfirmedSequenceRules('labels');
  assert.equal(saved.areaLabel, labels.areaLabel);
  assert.equal(saved.reasonLabel, labels.reasonLabel);
  assert.equal(sequenceRuleInstruction(saved), sequenceRuleInstruction(original));
});

test('My Routing Rules passes the label and count to AppButton as a single string', () => {
  const file = 'components/routing-rules-disclosure.tsx';
  const exports = {};
  const element = (_, props) => props;
  const state = [];
  const modules = {
    react: { useEffect() {}, useState: () => [state.shift(), () => {}] },
    'react/jsx-runtime': { jsx: element, jsxs: element },
    '@/constants/theme': { Typography: {}, Spacing: {} },
    '@/context/theme-context': { useAppTheme: () => ({ colors: {} }) },
  };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    fileName: file, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, { exports, require: key => modules[key] ?? {} });
  for (const open of [false, true]) {
    for (const count of [0, 4]) {
      state.push(open, Array.from({ length: count }, (_, id) => ({ id, reasonLabel: 'Flow' })), undefined, false, '');
      const button = exports.RoutingRulesDisclosure({ userId: 'driver' }).children[0];
      assert.equal(button.children, (open ? 'Hide My Routing Rules' : 'My Routing Rules') + ' (' + count + ')');
    }
  }
});
