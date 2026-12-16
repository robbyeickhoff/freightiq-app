import test from 'node:test';
import assert from 'node:assert/strict';
import {compare} from './compare.mjs';

const input = {address:'123 E Example Dr, Town, CO 80000',origin:[-108,39.1],pin:[-108,39]};
const baseline = {name:'Other Rd',location:[-108,38.9982]};
const alternative = {name:'East Example Drive',location:[-108.0025,39]};
function service(routes, names=['East Example Drive']) {
  let index = 0;
  return {
    search:async()=>names.map(name=>({properties:{name},geometry:{coordinates:[-108.004,39]}})),
    route:async()=>{if (!routes[index]) throw Error('provider unavailable'); return routes[index++];},
    calls:()=>index,
  };
}
test('compares repeatable endpoint without moving original pin',async()=>{
  const api=service([baseline,alternative,alternative,alternative]);
  const result=await compare(input,api);
  assert.equal(result.current,'Other Rd');
  assert.equal(result.alternative,alternative.name);
  assert.equal(api.calls(),4);
  assert.deepEqual(input.pin,[-108,39]);
});
test('close arrivals and long setbacks on matching roads do not trigger extra routing',async()=>{
  for(const end of [{...baseline,location:[-108,39.0003]},alternative]){
    const api=service([end]);
    assert.equal((await compare(input,api)).status,'Keep original');
    assert.equal(api.calls(),1);
  }
});
test('ambiguous street, opposing direction, divergent endpoints and failed probes keep baseline',async()=>{
  for(const api of [service([baseline],[alternative.name,alternative.name]),
    service([baseline],['West Example Drive']),service([baseline]),
    service([baseline,alternative,{...alternative,location:[-108.001,39]}]),
    service([baseline,alternative,alternative,baseline])]) {
    const result=await compare(input,api);
    assert.equal(result.current,baseline.name);
    assert.equal(result.alternative,undefined);
  }
});
test('no routing to an unverified address',async()=>{
  const api=service([baseline]);
  assert.equal((await compare({...input,pin:undefined},api)).status,'Check address match');
  assert.equal(api.calls(),0);
});
