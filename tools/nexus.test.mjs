import {test} from 'node:test'
import assert from 'node:assert/strict'
import {database,evaluate,inventory} from './nexus/monitor.mjs'
import {health} from './nexus/status.mjs'

const start=Date.parse('2026-01-01T00:00Z')
const config={rooms:[{name:'Study',metrics:{Temperature:'sensor.temp',Humidity:'sensor.hum'}}],
  thermostats:[{name:'Upper',id:'climate.upper',unit:'°F'}],rules:{}}
function state(entity_id,state,attributes={}){return {entity_id,state,attributes}}
function fixture(t){
  const db=database(':memory:')
  t.after(()=>db.close())
  const input={devices:[],registry:['sensor.temp','sensor.bat'].map(entity_id=>({entity_id,device_id:'a'})),states:[
    state('sensor.temp','68'),state('sensor.hum','40',{unit_of_measurement:'%'}),
    state('climate.upper','heat',{hvac_action:'idle',current_temperature:68,temperature:71}),
    state('switch.seasonal','unavailable'),state('sensor.bat','85',{device_class:'battery',unit_of_measurement:'%'})]}
  const run=(m,source=input,rules={})=>evaluate(db,source,{...config,rules},start+m*60000)
  return {input,db,run,states:input.states}
}
test('Nexus isolates initially unavailable devices and starts monitoring on recovery',t=>{
  const {states,run}=fixture(t)
  assert.equal(run(0).review.length,1)
  states[3].state='off'
  assert.equal(run(1).review.length,0)
  states[3].state='unavailable'
  for(let i=2;i<17;i++)assert.equal(run(i).active.length,0)
  assert.equal(run(17).active.length,1)
  assert.equal(run(18).active.length,1)
  states[3].state='on'
  assert.equal(run(19).resolved.length,1)
})
test('Nexus reports a call without rise only after continuous observations',t=>{
  const {states,run}=fixture(t)
  const a=states[2].attributes
  run(0)
  a.hvac_action='heating'
  for(let i=1;i<=45;i++)assert.equal(run(i).active.length,0)
  assert.match(run(46).active[0].message,/called for heat/)
  a.current_temperature=69
  assert.equal(run(47).active.length,0)
  assert.equal(run(110).active.length,0)
})
test('Nexus persists alarms through HA failure and resolves them on confirmed clear',t=>{
  const {states,run}=fixture(t)
  states.push(state('binary_sensor.leak','on',{device_class:'moisture'}))
  assert.equal(run(0).active[0].level,'urgent')
  assert.equal(run(1,null).active.length,2)
  assert.equal(run(2,null).active.length,2)
  states.at(-1).state='unavailable'
  assert.equal(run(3).active[0].level,'urgent')
  states.at(-1).state='off'
  assert.equal(run(4).resolved.length,2)
})
test('Nexus uses reports, persistence, exclusions and bounded storage',t=>{
  const {db,run,states}=fixture(t)
  states[0].last_reported='2025-12-01T00:00Z'
  states[1].state='70'
  states[4].state='12'
  assert.equal(run(0).active.length,2)
  // Even a legacy threshold override cannot turn comfort advice into an alert.
  assert.equal(run(1,undefined,{ignore:['sensor.bat'],humidityMinutes:1}).active.length,1)
  run(91*1440)
  assert.equal(db.prepare('SELECT count(*) n FROM observations').get().n,1)
})
test('Nexus refuses external origins, nonlocal endpoints and dashboard writes',()=>{
  assert.throws(()=>inventory('https://example.org','fake'))
  const res={setHeader(){},writeHead(code){assert.equal(code,403);return this},end(){}}
  const req={headers:{host:'127.0.0.1:4478','x-park-view':'health'},socket:{remoteAddress:'127.0.0.1'}}
  health({...req,method:'POST'},res)
  health({...req,method:'GET',headers:{...req.headers,origin:'https://example.org'}},res)
})
test('sustained humidity never raises a notice, even with legacy rules',t=>{
  const {run,states}=fixture(t)
  for(let i=0;i<300;i++){
    states[1].state=i<150?'75':'30'
    assert.deepEqual(run(i,undefined,{humidityMinutes:1,humidityPercent:65}).active,[])
  }
})
