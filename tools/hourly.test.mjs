import {test} from 'node:test'
import assert from 'node:assert/strict'
import {feed,hourlyRows} from './feed.mjs'
import {activityWeather,weatherLabel} from '../src/activityWeather.ts'
import {dayBriefing} from './briefing.mjs'

const at=Date.parse('2026-12-23T13:00Z')
const activity={title:'Practice',start:'2026-12-23T15:30:00-05:00',end:'2026-12-23T17:00:00-05:00',sources:[0]}
const snapshot={status:'Live',weather:{condition:'sunny'},rows:[],forecastAt:at,hourly:[
  {at:at+7*3600000,condition:'cloudy',tempF:58},
  {at:at+8*3600000,condition:'rainy',tempF:53,windMph:14},
  {at:at+9*3600000,condition:'snowy',tempF:32}
]}
test('hourly allowlist converts units and drops private and malformed data',()=>{
  const rows=hourlyRows([null,{datetime:'2026-12-23T13:00Z',temperature:0,wind_speed:16,
    precipitation_probability:0,condition:'private',other:'private'},{datetime:'bad',temperature:0}],
    {temperature_unit:'°C',wind_speed_unit:'km/h'})
  assert.deepEqual(rows,[{at,tempF:32,windMph:10,precipPct:0}])
})
test('intersects exact hour windows, ignoring the exclusive end and unrelated weather',()=>{
  const w=activityWeather(activity,snapshot,at)
  assert.equal(w.conditions,'cloudy 3:30 PM, rainy 4:00 PM')
  assert.equal(w.lowF,53)
  assert.equal(w.highF,58)
  assert.equal(w.partial,undefined)
  assert.ok(!weatherLabel(w).includes('%'))
  assert.equal(activityWeather({...activity,allDay:true},snapshot,at),undefined)
  assert.equal(activityWeather(activity,snapshot,at+4*3600000),undefined)
  assert.equal(activityWeather(activity,{...snapshot,hourly:[]},at),undefined)
  assert.equal(activityWeather(activity,{...snapshot,hourly:snapshot.hourly.slice(1)},at).partial,true)
})
test('forecast rejection leaves the filtered state subscription live',()=>{
  let ws,state
  class Fake{
    sent=[]
    constructor(){ws=this}
    send(s){this.sent.push(JSON.parse(s))}
    close(){}
    receive(data){this.onmessage({data:JSON.stringify(data)})}
  }
  const stop=feed({url:'local',token:'test',hourly:true,sensors:[{id:'weather.local',label:'Outside'}]},s=>state=s,Fake)
  try{
    ws.receive({type:'auth_ok'})
    assert.deepEqual(ws.sent[1],{id:2,type:'weather/subscribe_forecast',entity_id:'weather.local',forecast_type:'hourly'})
    ws.receive({type:'result',id:2,success:false})
    ws.receive({type:'event',id:1,event:{a:{'weather.local':{s:'cloudy',a:{temperature:45}}}}})
    assert.equal(state.status,'Live')
    assert.equal(state.weather.condition,'cloudy')
    assert.equal(state.hourly,undefined)
  }finally{stop()}
})
test('a changed activity forecast invalidates cached advice and stale forecasts disappear',async()=>{
  const inputs=[]
  let current=structuredClone(snapshot)
  const serve=dayBriefing(()=>current,()=>({events:[activity],sources:[{label:'One',person:'A'}],
    days:['2026-12-23T00:00:00-05:00','2026-12-24T00:00:00-05:00']}),async(_,o)=>{
      inputs.push(JSON.parse(JSON.parse(o.body).messages[1].content))
      return {ok:true,json:async()=>({message:{content:'Bring a towel.'}})}
    },()=>at)
  const run=()=>serve({method:'GET',socket:{remoteAddress:'127.0.0.1'},headers:{host:'127.0.0.1:4478',
    'x-park-view':'day','x-park-calendars':'["One"]'}},{setHeader(){},end(){}})
  await run()
  await run()
  assert.equal(inputs.length,1)
  assert.match(inputs[0].agenda[0].homeForecast.conditions,/rainy/)
  current.hourly[1].condition='sunny'
  await run()
  assert.match(inputs[1].agenda[0].homeForecast.conditions,/sunny/)
  current.forecastAt-=4*3600000
  await run()
  assert.equal(inputs[2].agenda[0].homeForecast,undefined)
})
