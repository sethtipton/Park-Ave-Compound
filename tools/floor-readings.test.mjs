import test from 'node:test'
import assert from 'node:assert/strict'
import {floorReadings} from '../src/floorReadings.ts'
const data={status:'Live',rows:[],rooms:[
  {room:'Office',label:'Temperature',unit:'°F',value:70.5},
  {room:'Office',label:'Humidity',value:38},
  {room:'Hall',label:'Humidity',value:82},
  ...[40,43,49].map((value,i)=>({room:'Room '+i,bedroom:true,label:'Humidity',value}))
],thermostats:[
  {name:'Other',available:true,current_temperature:65},
  {name:'Second floor',available:true,temperature:72,current_temperature:20,unit:'°C',current_humidity:70}
]}
test('floor summaries use the office, measured upstairs temperature and one reading per bedroom',()=>{
  const [first,second]=floorReadings(data)
  assert.deepEqual([first.temp,first.rh,second.temp,second.rh],[70.5,38,68,44])
})
test('skip offline bedrooms and never substitute a target or stale reading',()=>{
  const rooms=data.rooms.map((r,i)=>({...r,value:[null,null,null,0,null,101][i]}))
  const thermostats=[{name:'Second floor',temperature:74,current_temperature:72,available:false}]
  const [,second]=floorReadings({...data,rooms,thermostats})
  assert.equal(second.temp,null)
  assert.equal(second.rh,0)
  assert.equal(floorReadings({...data,rooms:[]})[1].rh,null)
  assert.equal(floorReadings({...data,thermostats:[{...thermostats[0],available:true,current_temperature:undefined}]})[1].temp,null)
  assert.ok(floorReadings({...data,status:'Disconnected'}).every(r=>r.temp===null&&r.rh===null))
})
