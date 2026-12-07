// Run from the repository root against the disposable local FreightIQ services.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {registerHooks} from 'node:module'
import {pathToFileURL} from 'node:url'

const root=process.cwd()
const {createClient}=await import(pathToFileURL(root+'/routing-lab/node_modules/@supabase/supabase-js/dist/index.mjs'))
const config=JSON.parse(execFileSync('node_modules/.bin/supabase',['status','-o','json'],{stdio:['ignore','pipe','ignore']}))
assert.equal(new URL(config.API_URL).hostname,'127.0.0.1')
const auth={persistSession:false,autoRefreshToken:false}
const admin=createClient(config.API_URL,config.SERVICE_ROLE_KEY,{auth})
const sql=input=>execFileSync('docker',['exec','-i','supabase_db_mfi','psql','-U','postgres','-XqAt','-v','ON_ERROR_STOP=1'],{input,encoding:'utf8'}).trim()
const tables=['route_learning_reports','route_learning_preferences','route_learning_pilot_accounts']
const absent=()=>sql('select '+tables.map(t=>"to_regclass('public."+t+"') is null").join(' and '))
assert.equal(absent(),'t')
const users=[]
let installed=false
process.env.EXPO_PUBLIC_ROUTE_LEARNING_PILOT='1'
registerHooks({resolve(specifier,ctx,next){
  if(specifier==='./supabase' && ctx.parentURL?.endsWith('/route-learning-pilot.ts'))
    return {shortCircuit:true,url:'data:text/javascript,export const supabase=new Proxy({},{get:(_,p)=>globalThis.learningTestClient[p]})'}
  if(specifier==='@react-native-async-storage/async-storage')
    return {shortCircuit:true,url:'data:text/javascript,export default {}'}
  try{return next(specifier,ctx)}catch(error){
    if(error.code==='ERR_MODULE_NOT_FOUND' && specifier.startsWith('.') && !specifier.endsWith('.ts'))return next(specifier+'.ts',ctx)
    throw error
  }
}})
const {readPilotPreferences,submitPilotCorrection}=await import(pathToFileURL(root+'/utils/route-learning-pilot.ts'))
const {suggestTodayRoute}=await import(pathToFileURL(root+'/utils/today-route-suggestion.ts'))
const signal=AbortSignal.timeout(30000)
try{
 for(const label of ['source','next','outside']){
  const email='learning-'+label+'-'+randomUUID()+'@example.test',password=randomUUID()
  const {data,error}=await admin.auth.admin.createUser({email,password,email_confirm:true})
  assert(!error,error?.message)
  users.push(data.user.id)
  const client=createClient(config.API_URL,config.ANON_KEY,{auth})
  const login=await client.auth.signInWithPassword({email,password})
  assert(!login.error,login.error?.message)
  if(label==='source')globalThis.source=client
  else if(label==='next')globalThis.nextDriver=client
  else globalThis.outside=client
 }
 const schema=readFileSync('supabase/migrations/20261207131559_route_learning_pilot.sql','utf8')
 sql('begin;\n'+schema+`\ninsert into public.route_learning_pilot_accounts values ('${users[0]}'), ('${users[1]}'); notify pgrst,'reload schema'; commit;`)
 installed=true
 for(let attempt=0;attempt<30;attempt++){
  const response=await admin.from('route_learning_reports').select('report_key').limit(1)
  if(!response.error)break
  if(attempt===29)throw Error(response.error.message)
  await new Promise(resolve=>setTimeout(resolve,200))
 }
 const hiddenReports = async () => {
  const response = await globalThis.nextDriver.from('route_learning_reports').select()
  assert(!response.error, response.error?.message)
  assert.deepEqual(response.data, [])
 }
 const cases = [
  {
   id: 'telluride-inbound',
   stops: [
    ['Ridgway Town Hall', -107.756, 38.153],
    ['Placerville Schoolhouse', -108.054, 38.018],
    ['Mountain Village Police', -107.848, 37.936],
    ['Downtown Library', -107.811, 37.937],
    ['Ouray Museum', -107.669, 38.023],
   ],
   first: 1, second: 2,
   finish: { kind: 'yard', address: '788 22 Road, Grand Junction, Colorado 81505, United States' },
  },
  {
   id: 'grand-junction-town',
   stops: [
    ['Start near Lincoln Park', -108.55, 39.068],
    ['Lincoln Park', -108.5482, 39.0782],
    ['Mesa Mall', -108.5996, 39.0912],
    ['Central Library', -108.5661, 39.0703],
    ['Canyon View Park', -108.6112, 39.1072],
    ['Colorado Mesa University', -108.5535, 39.0815],
    ['Botanical Gardens', -108.5616, 39.0554],
    ['Finish near Lincoln Park', -108.55, 39.068],
   ],
   first: 2, second: 4,
   finish: { kind: 'stop', stopId: 'second-7' },
  },
 ]
 const bounds = ({lat,lng}) => {
  const y = Math.floor(lat * 100), x = Math.floor(lng * 100)
  return [y, x, y, x]
 }
 for (const fixture of cases) {
  const stops = fixture.stops.map(([name,lng,lat],index) => ({
   id: `second-${index}`, name, address: 'Different driver fixture', lng, lat,
  }))
  // Source deliveries differ from the second driver's pins and identifiers,
  // but fall inside the same reviewed corridor cells.
  const sourceStops = [stops[0], stops[fixture.first], stops[fixture.second]].map((stop,index) => {
   const [lat,lng] = bounds(stop)
   return { id: `source-${index}`, address: 'Private source fixture', lat: (lat+0.7)/100, lng: (lng+0.7)/100 }
  })
  const sourceRecord = {
   reason: 'road-flow', additionalReasons: ['pickup-space'], routeKey: fixture.id, recordedAt: '2026-12-07T12:00:00Z',
   suggestedIds: ['source-0','source-2','source-1'], chosenIds: ['source-0','source-1','source-2'],
   stops: sourceStops,
  }
  const review = {
   p_user_id: users[0], p_report_key: `${sourceRecord.routeKey}:${sourceRecord.recordedAt}`,
   p_scope_id: fixture.id, p_entry: bounds(stops[0]), p_first: bounds(stops[fixture.first]),
   p_second: bounds(stops[fixture.second]), p_max_extra_seconds: 120,
   p_explanation: 'Work the first area on the way in when the estimated time is close.',
  }
  globalThis.learningTestClient = globalThis.source
  assert(await submitPilotCorrection(sourceRecord,signal))
  assert(await submitPilotCorrection(sourceRecord,signal))
  const sourceOrders = await globalThis.source.from('route_learning_reports').select().eq('report_key',review.p_report_key)
  assert.equal(sourceOrders.data.length,1)
  assert.deepEqual(sourceOrders.data[0].additional_reasons,['pickup-space'])
  assert(!JSON.stringify(sourceOrders.data).includes('source-'))
  assert(!JSON.stringify(sourceOrders.data).includes('Private source fixture'))
  globalThis.learningTestClient = globalThis.nextDriver
  await hiddenReports()
  assert.deepEqual(await readPilotPreferences(signal),[])
  const deny = await globalThis.nextDriver.rpc('review_route_learning_report',review)
  assert(deny.error)
  const approved = await admin.rpc('review_route_learning_report',review)
  assert(!approved.error,approved.error?.message)
  assert.equal(approved.data,true)
  const rules = await readPilotPreferences(signal)
  assert.equal(rules.length,1)
  globalThis.learningTestClient = globalThis.outside
  assert.deepEqual(await readPilotPreferences(signal),[])
  await assert.rejects(submitPilotCorrection(sourceRecord,signal))
  const yard = fixture.finish.kind === 'yard' ? fixture.finish.address : undefined
  const base = await suggestTodayRoute(stops,null,signal,fixture.finish,yard,stops[0].id)
  const guided = await suggestTodayRoute(stops,null,signal,fixture.finish,yard,stops[0].id,rules)
  assert.deepEqual(guided.order.map(s=>s.id).sort(),stops.map(s=>s.id).sort())
  assert.equal(guided.appliedPreferences.length,1)
  assert(guided.order.findIndex(s=>s.id===stops[fixture.first].id) < guided.order.findIndex(s=>s.id===stops[fixture.second].id))
  assert(guided.estimatedSeconds - base.estimatedSeconds <= 120)
  assert.deepEqual((await suggestTodayRoute(stops,null,signal,fixture.finish,yard,stops[1].id,rules)).appliedPreferences,[])
  console.log(JSON.stringify({
   area: fixture.id, before: base.order.map(s=>s.name), after: guided.order.map(s=>s.name),
   extraSeconds: Math.round(guided.estimatedSeconds-base.estimatedSeconds),
  }))
  const conflict = {...sourceRecord,recordedAt:'2026-12-07T12:01:00Z',
   suggestedIds:sourceRecord.chosenIds,chosenIds:sourceRecord.suggestedIds}
  globalThis.learningTestClient = globalThis.source
  assert(await submitPilotCorrection(conflict,signal))
  globalThis.learningTestClient = globalThis.nextDriver
  assert.equal((await readPilotPreferences(signal)).length,1)
  const reviewed = await admin.rpc('review_route_learning_report',{
   ...review,p_report_key:`${conflict.routeKey}:${conflict.recordedAt}`,
  })
  assert(!reviewed.error,reviewed.error?.message)
  assert.equal(reviewed.data,false)
  assert.deepEqual(await readPilotPreferences(signal),[])
 }
 console.log('Independent local accounts verified both areas, including privacy and conflict withdrawal.')

}finally{
 if(installed)sql("begin; drop function public.review_route_learning_report(uuid,text,text,integer[],integer[],integer[],integer,text); drop table public.route_learning_reports, public.route_learning_preferences, public.route_learning_pilot_accounts; drop function public.route_learning_area_order(integer[],integer[],integer[]), public.route_learning_bounds_valid(integer[]); notify pgrst,'reload schema'; commit;")
 for(const id of users){const {error}=await admin.auth.admin.deleteUser(id);assert(!error,error?.message)}
 assert.equal(absent(),'t')
 console.log('Temporary accounts and local pilot tables removed.')
}
