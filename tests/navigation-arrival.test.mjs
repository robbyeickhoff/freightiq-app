import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
registerHooks({resolve(id,ctx,next){
  return next((id.endsWith('/address-identity') || id.endsWith('/cost-observation')) ? id+'.ts' : id,ctx);
}});
const {arrivalWaypoint, deliveryStreet, streetKey} = await import('../utils/navigation-arrival.ts');
const stop = {name:'Delivery',address:'225 E Serapio Dr, Telluride, CO', lng:-107.880915,lat:37.96462};
const origin = {longitude:-107.878,latitude:38.47};
const base = {name:'Basque Boulevard',location:[-107.881603,37.962904]};
const east = {name:'East Serapio Drive',location:[-107.883282,37.965237]};
const route = end => ({code:'Ok',routes:[{}],waypoints:[{},end]});
const matrix = {code:'Ok',destinations:[east,...Array(23).fill(base)],durations:[Array(24).fill(12)]};
async function run(replies, signal = new AbortController().signal) {
  const urls = [];
  const result = await arrivalWaypoint(stop,origin,signal,'test',async url=>{
    urls.push(url);
    const data = replies.shift();
    if (!data) throw Error('Offline');
    return {ok:true,json:async()=>data};
  });
  return {result,urls};
}

test('E Serapio wins with one sample even though Basque is closer',async()=>{
  const {result,urls} = await run([route(base),matrix,route(east)]);
  assert.deepEqual(result,{longitude:east.location[0],latitude:east.location[1]});
  assert.equal(urls.length,3);
  assert.equal(new URL(urls[1]).pathname.split('/').at(-1).split(';').length,25);
  assert.ok(urls.every(url=>!url.includes('Serapio') && !url.includes('Delivery')));
  assert.equal(stop.lng,-107.880915);
});
test('search title, saved address and unit formats preserve directional and numbered streets',()=>{
  assert.equal(deliveryStreet({...stop,name:'225 East Serapio Drive',address:'Telluride, CO'}),deliveryStreet(stop));
  assert.equal(deliveryStreet({...stop,address:'184 N 1st St Ste B'}),streetKey('North 1st Street'));
  assert.notEqual(streetKey('West Serapio Dr'),deliveryStreet(stop));
  assert.notEqual(streetKey('27 1/2 Road'),streetKey('27 Road'));
  assert.notEqual(streetKey('Scarlet Dr'),streetKey('Scarlet Street'));
  assert.equal(deliveryStreet({name:'Store',address:'Telluride, CO'}),'');
});
test('keep the original when matched, unnamed or on a protected access road',async()=>{
  for(const name of ['E Serapio Dr','','Frontage Road','School Access Rd','Driveway','Private Drive','West Service Road']){
    const {result,urls}=await run([route({...base,name}),matrix,route(east)]);
    assert.equal(result,null);
    assert.equal(urls.length,1);
  }
});
test('offline, missing, unreachable, conflicting and unstable alternatives fall back to the pin',async()=>{
  for(const replies of [[],[route(base)],[route(base),{...matrix,durations:[[null]]}],
    [route(base),matrix,route(base)],[route(base),matrix,route({...east,location:base.location})],
    [route(base),matrix,{code:'NoRoute'}],[route(base),{code:'Ok',destinations:[]}]]){
    assert.equal((await run(replies)).result,null);
  }
  assert.deepEqual(await run([],AbortSignal.abort()),{result:null,urls:[]});
});
test('shared preview and native guidance keep delivery pin separate from routing waypoint',()=>{
  const read = file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
  const screen=read('app/active-navigation.tsx');
  assert.match(screen,/restriction \|\| \(homeBase && directDestination\) \? null/);
  assert.match(screen,/stop.id === active.id && waypoint/);
  assert.match(screen,/latitude: request.latitude, longitude: request.longitude/);
  assert.match(screen,/id: request.id \+ ":pin", stops: previewStops/);
  const android=read('native-navigation-android/FreightIQAndroidNavigationView.kt');
  assert.match(android,/val target = current.deliveryPin\(destination\)/);
  assert.match(android,/withPoint\(current.deliveryPin\(stop\)\)/);
  assert.match(read('native-navigation/FreightIQNavigation.swift'),/CLLocation\(latitude: request.latitude, longitude: request.longitude\)/);
});
