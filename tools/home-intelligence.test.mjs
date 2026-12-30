import test from 'node:test'
import assert from 'node:assert/strict'
import {database} from './nexus/monitor.mjs'
import {homeReport,sustainedGap} from './nexus/home.mjs'
import {heatRuns,stats} from './nexus/voyager.mjs'

const now=100000000,minute=60000
function state(entity_id,state,device_class,unit_of_measurement,age=1){
  return {entity_id,state,last_reported:new Date(now-age*minute).toISOString(),attributes:{device_class,unit_of_measurement}}
}
const rooms=[{name:'Study',metrics:{Temperature:'sensor.t',Humidity:'sensor.h'}}]
function report(states,rules={}){
  const db=database(':memory:')
  try{
    const add=db.prepare('INSERT INTO observations VALUES(?,?,?)')
    add.run(now-7*minute,0,'{}')
    add.run(now-minute,1,'{}')
    add.run(now-500,1,'{}')
    add.run(now,1,'{"sensor.t":20,"sensor.h":40}')
    return homeReport(db,states&&{states,registry:[]},{rooms,rules},now)
  }finally{db.close()}
}
test('missing minutes and repeat polls are distinct from failed checks',()=>{
  const r=report(null)
  assert.deepEqual(r.history,{seen:3,connected:2,failed:1})
  assert.equal(r.leak,undefined)
})
test('require explicit first floor and fresh units for each metric',()=>{
  const t=state('sensor.t','20','temperature','°C')
  const h=state('sensor.h','42','humidity','%')
  const r=report([t,h],{firstFloorRoom:'Study'}).rooms[0]
  assert.equal(r.first,true)
  assert.equal(r.f,68)
  assert.equal(r.paired,1)
  assert.equal(r.rh,42)
  for(const age of [-1,361]){
    const room=report([state('sensor.t','22','temperature','°C',age),h]).rooms[0]
    assert.equal(room.first,false)
    assert.equal(room.f,null)
    assert.equal(room.minutes,null)
  }
  assert.equal(report([t,h],{ignore:['sensor.h']}).rooms[0].rh,null)
})
test('leak coverage separates unknown from alarms and absent detectors',()=>{
  const states=['on','unavailable','off'].map((v,i)=>state('binary_sensor.water'+i,v,'moisture'))
  assert.deepEqual(report(states).leak,{count:3,wet:1,unknown:1})
  assert.equal(report([]).leak.count,0)
})
test('never sum overlapping meters or display stale readings',()=>{
  const meters=[state('sensor.p','1.2','power','kW'),state('sensor.other','100','power','W'),state('sensor.e','3400','energy','Wh')]
  assert.equal(report(meters).power.value,null)
  const selected=report(meters,{powerEntity:'sensor.p',energyEntity:'sensor.e'})
  assert.equal(selected.power.value,1200)
  assert.equal(selected.energy.value,3.4)
  assert.equal(report([state('sensor.p','10','power','W',16)],{powerEntity:'sensor.p'}).power.value,null)
})
test('heat calls cannot bridge gaps or count an already running start',()=>{
  const points=[1,1,null,1,0,1].map((v,i)=>[i*minute,null,null,v])
  assert.deepEqual(heatRuns(points,0,6*minute),{starts:1,longestMinutes:2})
})
test('a sustained gap needs a full hour, live confirmation and no missing segment',()=>{
  const home={rooms:[{name:'A',minutes:1,f:75},{name:'B',minutes:1,f:70}]}
  const series=home.rooms.map(r=>({room:r.name,label:'Temperature',points:[[now-60*minute,r.f]]}))
  const gap=()=>sustainedGap(home,series,now,stats)
  assert.equal(gap().degrees,5)
  home.rooms[0].f=71
  assert.equal(gap(),undefined)
  home.rooms[0].f=75
  series[0].points.push([now-minute,null],[now-1000,75])
  assert.equal(gap(),undefined)
})
test('the home report quietly suggests action only for fresh out-of-range rooms',()=>{
  for(const [v,age,side] of [[38,1,'below'],[50,1,undefined],[51,1,'above'],[65,361,undefined]]){
    const result=report([state('sensor.h',String(v),'humidity','%',age)])
    assert.equal(result.comfort.advice[0]?.side,side)
  }
})
