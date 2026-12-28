import {test} from 'node:test'
import assert from 'node:assert/strict'
import {briefing,context} from './briefing.mjs'

const live={status:'Live',weather:{condition:'cloudy',wind:16.53},rows:[
  {label:'Outside · forecast',value:'58',unit:'°F'},
  {label:'Secret fixture',fixture:'door',value:'1'},
  {label:'Unmapped',value:'Unknown'}
]}
test('briefing receives current numeric observations only',()=>{
  assert.deepEqual(context(live),{sensors:[['Outside','58°F']],condition:'cloudy',windMph:17})
  assert.equal(context({...live,status:'Disconnected'}),undefined)
})
const req={method:'GET',socket:{localPort:4478,remoteAddress:'127.0.0.1'},headers:{host:'127.0.0.1:4478','x-park-view':'briefing'}}
async function run(handler,request=req){
  const res={writeHead(code){this.code=code;return this},end(body){return body?JSON.parse(body):this.code}}
  return handler(request,res)
}
test('briefings stay local, share one generation, expire and handle outages',async()=>{
  let calls=0,at=1,snapshot=live
  const handler=briefing(()=>snapshot,async(url,options)=>{
    calls++
    assert.equal(url,'http://127.0.0.1:11434/api/chat')
    assert.equal(JSON.parse(options.body).model,'qwen3.5:4b')
    assert.ok(!options.body.includes('Secret fixture'))
    return {ok:true,json:async()=>({message:{content:'Bring a jacket.'}})}
  },()=>at)
  assert.equal(await run(handler,{...req,headers:{...req.headers,origin:'https://example.org'}}),403)
  assert.equal(await run(handler,{...req,method:'POST'}),403)
  assert.equal(calls,0)
  await Promise.all([run(handler),run(handler)])
  assert.equal((await run(handler)).text,'Bring a jacket.')
  assert.equal(calls,1)
  at+=1800000
  await run(handler)
  assert.equal(calls,2)
  snapshot=undefined
  assert.equal((await run(handler)).status,'waiting')
  assert.equal((await run(briefing(()=>live,async()=>{throw Error()}))).status,'offline')
})

import {dayBriefing,agendas} from './briefing.mjs'
const day={days:['2026-12-23T00:00:00-05:00','2026-12-24T00:00:00-05:00'],
  sources:[{label:'One',person:'A'},{label:'Two',person:'B'},{label:'Work',person:'A'},{label:'Family',person:null}],
  events:[{title:'Swim practice',start:'2026-12-23T17:00Z',end:'2026-12-23T18:00Z',description:'Private text',location:'Private location',sources:[0]},
    {title:'Private work',start:'2026-12-23T16:00Z',end:'2026-12-23T17:00Z',sources:[2]},
    {title:'Holiday',start:'2026-12-23',end:'2026-12-24',allDay:true,sources:[3]},
    {title:'Yesterday',start:'2026-12-22',end:'2026-12-23',allDay:true,sources:[0]},
    {title:'Tomorrow',start:'2026-12-24T05:00Z',end:'2026-12-24T06:00Z',sources:[0]}]}
const morning=Date.parse('2026-12-23T15:00Z')
const selected=['One','Two','Family']
const local={method:'GET',socket:{remoteAddress:'127.0.0.1'},headers:{host:'127.0.0.1:4478','x-park-view':'day',
  'x-park-calendars':encodeURIComponent(JSON.stringify(selected))}}
test('personal agendas respect Eastern boundaries, hidden sources and shared events',()=>{
  const [a,b,shared]=agendas(day,selected,morning)
  assert.deepEqual(a.agenda,[{title:'Swim practice',time:'12:00 PM'}])
  assert.equal(b.agenda.length,0)
  assert.deepEqual(shared.agenda,[{title:'Holiday',time:'All day'}])
  assert.deepEqual(agendas(day,['One'],Date.parse('2026-12-23T18:00Z'))[0].agenda,[])
  assert.deepEqual(agendas(day,[],morning),[])
})
test('day tips restrict input, isolate people, invalidate changed events and block nonlocal reads',async()=>{
  const inputs=[]
  const data=structuredClone(day)
  const handler=dayBriefing(()=>live,()=>data,async(url,options)=>{
    assert.equal(url,'http://127.0.0.1:11434/api/chat')
    const input=JSON.parse(JSON.parse(options.body).messages[1].content)
    inputs.push(input)
    return {ok:true,json:async()=>({message:{content:'Bring a towel.'}})}
  },()=>morning)
  const call=(request=local)=>handler(request,{setHeader(){},writeHead(code){this.code=code;return this},end(body){return this.code??JSON.parse(body)}})
  assert.equal(await call({...local,socket:{remoteAddress:'192.0.2.1'}}),403)
  assert.equal(inputs.length,0)
  const value=await call()
  assert.equal(value.A.text,'Bring a towel.')
  await call()
  assert.equal(inputs.length,3)
  assert.ok(!JSON.stringify(inputs).includes('Private'))
  assert.equal(inputs[0].currentReadings.condition,'cloudy')
  assert.equal(inputs[1].agenda.length,0)
  data.events[0].title='Library'
  await call()
  assert.equal(inputs.length,4)
})

import {familyContext} from './family-context.mjs'
const familyDay={...day,days:[...day.days,'2026-12-25T00:00:00-05:00']}
const house={...live,rooms:[
  {label:'Temperature',value:71.2},{label:'Temperature',value:68.7},
  {label:'Temperature',value:null},{label:'Humidity',value:40},{label:'Motion',value:1}],
  forecastAt:morning,hourly:[{at:morning+7200000,condition:'rainy',tempF:48}]}
test('family context combines visible, anonymous slots with indoor ranges and event weather',()=>{
  const data=familyContext(house,familyDay,selected,morning)
  assert.deepEqual(data.indoorF,[69,71])
  assert.deepEqual(data.humidityPct,[40,40])
  assert.equal(data.period,'morning')
  assert.equal(data.upcoming.length,1)
  assert.equal(data.upcoming[0].homeForecast.lowF,48)
  assert.deepEqual(data.occasions,[{day:'today',title:'Holiday'}])
  assert.doesNotMatch(JSON.stringify(data),/Swim|Private|Yesterday|Tomorrow|Motion|Secret/)
  const hidden=familyContext(house,familyDay,['Two'],morning)
  assert.deepEqual(hidden.upcoming,[])
  assert.deepEqual(hidden.occasions,[])
  assert.equal(familyContext(house,familyDay,selected,morning+4*3600000).nextSixHours,undefined)
})
test('evening shifts to tomorrow and shared duplicates use only the visible copy',()=>{
  const calendar=structuredClone(familyDay)
  calendar.events.push({start:"2026-12-24",end:"2026-12-25",title:"Tomorrow",allDay:true,sources:[3]})
  calendar.events.push({start:'2026-12-24T13:00Z',end:'2026-12-24T14:00Z',title:'Hidden',sources:[0,3],copies:{3:{title:'Breakfast'}}})
  const data=familyContext(house,calendar,['Family'],Date.parse('2026-12-24T01:00Z'))
  assert.equal(data.period,'evening')
  assert.equal(data.upcoming[0].day,'tomorrow')
  assert.equal(data.upcoming[0].title,'Breakfast')
  assert.equal(data.upcoming[0].time,'8:00 AM')
  assert.equal(data.occasions[1].title,'Tomorrow')
})
test('family briefing refreshes on context or time changes, stays local and falls back to facts',async()=>{
  const inputs=[]
  let at=morning
  const snapshot=structuredClone(house)
  const handler=briefing(()=>snapshot,async(url,options)=>{
    const body=JSON.parse(options.body)
    inputs.push(JSON.parse(body.messages[1].content))
    return {ok:true,json:async()=>({message:{content:inputs.length>3?'x'.repeat(106):'Keep an umbrella handy.'}})}
  },()=>at,()=>familyDay)
  const request={...req,headers:{...req.headers,'x-park-calendars':local.headers['x-park-calendars']}}
  assert.equal(await run(handler,{...request,socket:{localPort:4478,remoteAddress:'192.168.0.1'}}),403)
  await run(handler,request)
  at+=60000
  await run(handler,request)
  assert.equal(inputs.length,1)
  snapshot.weather.condition='rainy'
  await run(handler,request)
  assert.equal(inputs.length,2)
  at+=900000
  await run(handler,request)
  assert.equal(inputs.length,3)
  const fallback=await run(handler,req)
  assert.equal(fallback.status,'offline')
  assert.doesNotMatch(fallback.text,/Next up|Holiday/)
  assert.equal(inputs[3].upcoming,undefined)
  assert.doesNotMatch(JSON.stringify(inputs),/Swim|Private/)
})
