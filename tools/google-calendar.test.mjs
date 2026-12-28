import {test} from 'node:test'
import assert from 'node:assert/strict'
import {googleCalendar,schedule,week} from './google-calendar.mjs'

test('Eastern schedule crosses daylight saving without losing midnight',()=>{
  const days=week(Date.parse('2026-03-08T04:30Z'))
  assert.equal(days[0],'2026-03-07T00:00:00-05:00')
  assert.equal(days[2],'2026-03-09T00:00:00-04:00')
})
test('calendar pages merge copies, keep repetitions and isolate errors',async()=>{
  const event={iCalUID:'hidden-uid',start:{date:'2026-01-01'},end:{date:'2026-01-02'},summary:'Day'}
  const oauth={async request({url}){
    const u=new URL(url)
    if(u.pathname.includes('/bad/'))throw Error('hidden-error')
    if(u.searchParams.has('pageToken'))return {data:{items:[{...event,start:{date:'2026-01-03'},end:{date:'2026-01-04'}}]}}
    return {data:{items:[event,{...event,status:'cancelled'}],nextPageToken:'next'}}
  }}
  const data=await schedule(oauth,['hidden-a','hidden-b','bad'].map((id,i)=>({label:String(i),id})))
  assert.equal(data.events.length,2)
  assert.deepEqual(data.events[0].sources,[0,1])
  assert.equal(data.sources[2].failed,true)
  assert.ok(!JSON.stringify(data).includes('hidden'))
})
test('reject requests outside local dashboard',async()=>{
  const handle=googleCalendar()
  for(const headers of [{},{'x-park-view':'calendar',origin:'https://example.org'},{'x-park-view':'calendar',host:'example.org'}]){
    const req={headers:{host:'127.0.0.1:4478',...headers},method:'GET',socket:{remoteAddress:'127.0.0.1'}}
    const status=await handle(req,{setHeader(){},writeHead(code){return {end:()=>code}}})
    assert.equal(status,403)
  }
})

test('house and profile reads isolate shared invitation copies before merging and caching',async()=>{
  const {calendarReader}=await import('./google-calendar.mjs')
  const selection=[{id:'shared',label:'Everyone',person:null},{id:'work',label:'Office',person:'One'},{id:'school',label:'School',person:'Two'}]
  const calls=[]
  const read=calendarReader(()=>selection,()=>({async request({url}){
    const calendar=new URL(url).pathname.split('/').at(-2)
    calls.push(calendar)
    return {data:{items:[{iCalUID:'same-invite',start:{date:'2026-12-23'},end:{date:'2026-12-24'},description:calendar}]}}
  }}))
  assert.equal((await read()).events[0].description,'shared')
  assert.deepEqual(calls,['shared'])
  const [first,second]=await Promise.all([read('One'),read('Two')])
  assert.equal(first.events[0].description,'work')
  assert.equal(second.events[0].description,'school')
  assert.deepEqual(first.events[0].sources,[0])
  assert.equal(first.sources.length,1)
  assert.equal((await read()).events[0].description,'shared')
  await assert.rejects(read('unknown'))
  assert.deepEqual(calls,['shared','work','school'])
})
test('profiles can load without calendar authorization or personal event requests',async()=>{
  const handler=googleCalendar(()=>{throw Error()},()=>[{person:'One'},{person:null},{person:'One'},{person:'Two'}])
  const req={method:'GET',headers:{host:'127.0.0.1:4478','x-park-view':'profiles'},socket:{remoteAddress:'127.0.0.1'}}
  assert.deepEqual(await handler(req,{setHeader(){},end(body){return JSON.parse(body)}}),['One','Two'])
})

test('family calendar includes all groups while individual and home reads stay scoped',async()=>{
  const {calendarReader}=await import('./google-calendar.mjs')
  const selection=[{id:'shared',label:'Family',person:null},{id:'one',label:'A',person:'One'},{id:'two',label:'B',person:'Two'}]
  const read=calendarReader(()=>selection,()=>({async request({url}){
    const name=new URL(url).pathname.split('/').at(-2)
    return {data:{items:[{iCalUID:'invite',start:{date:'2026-01-01'},end:{date:'2026-01-02'},summary:name,description:name}]}}
  }}))
  const handle=googleCalendar(read)
  const view=profile=>handle({method:'GET',headers:{host:'127.0.0.1:4478','x-park-view':'calendar','x-park-profile':profile},
    socket:{remoteAddress:'127.0.0.1'}},{setHeader(){},end(body){return JSON.parse(body)}})
  const family=await view('')
  assert.equal(family.sources.length,3)
  assert.equal(family.events.length,1)
  assert.deepEqual(family.events[0].sources,[0,1,2])
  assert.equal(family.events[0].copies[2].description,'two')
  const personal=await view('One')
  assert.deepEqual(personal.sources.map(c=>c.person),['One'])
  assert.equal(personal.events[0].title,'one')
  assert.equal(personal.events[0].copies,undefined)
  assert.deepEqual((await read()).sources.map(c=>c.person),[null])
})
test('extended window returns milestone titles only and never requests locations or notes',async()=>{
  const oauth={async request({url}){
    const q=new URL(url).searchParams
    assert.equal(q.get('timeMin'),'2026-03-08T00:00:00-05:00')
    assert.equal(q.get('timeMax'),'2026-03-31T00:00:00-04:00')
    assert.doesNotMatch(q.get('fields'),/location|description/)
    return {data:{items:['Meeting','Birthday'].map(summary=>({summary,location:'private',description:'secret',start:{date:'2026-03-27'},end:{date:'2026-03-28'}}))}}
  }}
  const plan=await schedule(oauth,[{id:'a',label:'One'}],Date.parse('2026-03-01T17:00Z'),true)
  assert.deepEqual(plan.events.map(e=>e.title),['Birthday'])
  assert.doesNotMatch(JSON.stringify(plan),/secret|private/)
})
