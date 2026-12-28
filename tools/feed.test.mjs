import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {WebSocketServer} from 'ws'
import {feed} from './feed.mjs'

const sensors=[{id:'sensor.room',label:'Room'},{id:'weather.local',label:'Outside'}]

test('no credentials produces no connection or invented values',()=>{
  let state
  const stop=feed({sensors},s=>state=s)
  assert.equal(state.status,'Not configured')
  assert.deepEqual(state.rows.map(r=>r.value),['—','—'])
  stop()
})

test('filtered snapshot, deltas, removal, disconnect and renewed subscription',{timeout:8000},async t=>{
  const server=new WebSocketServer({host:'127.0.0.1',port:0})
  await once(server,'listening')
  const messages=[]
  const next=()=>new Promise(resolve=>{receive=resolve})
  let receive
  const stop=feed({url:'ws://127.0.0.1:'+server.address().port,token:'test-only',sensors},s=>{
    messages.push(s)
    receive?.(s)
  })
  t.after(()=>{stop();for(const ws of server.clients)ws.terminate();server.close()})
  async function subscribe(){
    const [ws]=await once(server,'connection')
    ws.send(JSON.stringify({type:'auth_required'}))
    assert.equal(JSON.parse((await once(ws,'message'))[0]).type,'auth')
    ws.send(JSON.stringify({type:'auth_ok'}))
    assert.deepEqual(JSON.parse((await once(ws,'message'))[0]),{
      type:'subscribe_entities',id:1,entity_ids:sensors.map(x=>x.id)
    })
    ws.send(JSON.stringify({type:'result',id:1,success:true}))
    return ws
  }
  let ws=await subscribe()
  async function event(event){
    ws.send(JSON.stringify({type:'event',id:1,event}))
    return (await next()).rows
  }
  const rows=await event({a:{
    'sensor.room':{s:'70',a:{unit_of_measurement:'°F',private:'hidden'}},
    'weather.local':{s:'rainy',a:{temperature:32,temperature_unit:'°F'}},
    'sensor.other':{s:'hidden'}
  }})
  assert.deepEqual(rows,[{label:'Room',value:'70',unit:'°F'},{label:'Outside',value:'32',unit:'°F'}])
  assert.deepEqual(messages.at(-1).weather,{condition:"rainy"})
  const change=await event({c:{'sensor.room':{'+':{s:'71'}},'weather.local':{'+':{a:{temperature:0}}}}})
  assert.equal(change[0].unit,'°F')
  assert.equal(change[0].value,'71')
  assert.equal(change[1].value,'0')
  const absent=await event({c:{'sensor.room':{'+':{s:'unknown'}},'weather.local':{'-':{a:['temperature']}}}})
  assert.deepEqual(absent.map(r=>r.value),['Unknown','Unknown'])
  assert.equal((await event({r:['sensor.room']}))[0].value,'Unavailable')
  ws.terminate()
  const offline=await next()
  assert.equal(offline.weather,undefined)
  assert.equal(offline.status,'Disconnected')
  assert.deepEqual(offline.rows.map(r=>r.value),['—','—'])
  ws=await subscribe()
  assert.equal((await event({a:{'sensor.room':{s:'72'}}}))[0].value,'72')
  assert.doesNotMatch(JSON.stringify(messages),/hidden|test-only|sensor\./)
  ws.send(JSON.stringify({type:'result',success:false,id:1}))
  assert.equal((await next()).status,'Subscription rejected')
})

import {fixtureRow} from './feed.mjs'
test('only confirmed live on states light the diffuser',()=>{
  const mapping={label:'Fixture',fixture:'example'}
  const current={s:'on',a:{brightness:102,rgb_color:[255,210,128]}}
  assert.deepEqual(fixtureRow(mapping,current,'Live'),{...mapping,value:'On',level:.4,rgb:[255,210,128]})
  assert.equal(fixtureRow(mapping,current,'Disconnected').level,0)
  for(const s of ['off','unknown','unavailable'])assert.equal(fixtureRow(mapping,{...current,s},'Live').level,0)
})

import {thermostatReading} from './thermostats.mjs'
test('thermostat hides restored values and reports actual activity separately from mode',()=>{
  const mapping={name:'Upstairs',unit:'°F',id:'climate.example'}
  const a={current_temperature:70,temperature:71,hvac_action:'idle',fan_mode:'auto',friendly_name:'private',current_humidity:null}
  const absent={name:'Upstairs',available:false}
  for(const state of [undefined,{s:'unavailable',a},{s:'unknown',a},{s:'heat',a:{...a,restored:true}}])
    assert.deepEqual(thermostatReading(mapping,state),absent)
  assert.deepEqual(thermostatReading(mapping,{s:'heat',a}),{
    name:'Upstairs',available:true,unit:'°F',mode:'heat',action:'idle',fan:'auto',current_temperature:70,temperature:71})
  assert.equal(thermostatReading(mapping,{s:'off',a:{}}).available,true)
})

test('opt-in sun state publishes only the night flag, with no stale value',()=>{
  let socket,state
  class Socket {
    constructor(){socket=this}
    send(){}
    close(){}
  }
  const stop=feed({url:'ws://localhost',token:'test',includeSun:true,sensors},s=>state=s,Socket)
  const update=s=>socket.onmessage({data:JSON.stringify({type:'event',id:1,event:{a:{'sun.sun':{s,a:{private:'hidden'}}}}})})
  try{
    update('below_horizon')
    assert.equal(state.night,true)
    assert.doesNotMatch(JSON.stringify(state),/hidden|sun\.sun/)
    update('above_horizon')
    assert.equal(state.night,false)
    update('unavailable')
    assert.equal(state.night,undefined)
  }finally{stop()}
})

test('private media subscription emits only presence and follows changes, removals and disconnects',async t=>{
 let ws
 const sent=[],messages=[]
 class Socket{
   readyState=1
   constructor(){ws=this}
   send(s){sent.push(JSON.parse(s))}
   close(){this.readyState=3;this.onclose()}
   receive(m){this.onmessage({data:JSON.stringify(m)})}
 }
 const ids=['media_player.tv','media_player.mac']
 const stop=feed({url:'ws://example.invalid',token:'test',sensors,discoverMedia:async()=>ids},s=>messages.push(s),Socket)
 t.after(stop)
 ws.receive({type:'auth_ok'})
 await Promise.resolve()
 assert.deepEqual(sent.at(-1),{id:3,type:'subscribe_entities',entity_ids:ids})
 ws.receive({type:'event',id:1,event:{a:{'sensor.room':{s:'68'}}}})
 const media=event=>ws.receive({type:'event',id:3,event})
 media({a:{[ids[0]]:{s:'idle'},[ids[1]]:{s:'unknown'}}})
 assert.equal(messages.at(-1).mediaOn,false)
 for(const state of ['on','buffering','playing','paused']){
   media({c:{[ids[0]]:{'+':{s:state,a:{media_title:'private title'}}}}})
   assert.equal(messages.at(-1).mediaOn,true)
 }
 media({c:{[ids[1]]:{'+':{s:'playing'}}}})
 media({r:[ids[0]]})
 assert.equal(messages.at(-1).mediaOn,true)
 media({c:{[ids[1]]:{'+':{s:'off'}}}})
 assert.equal(messages.at(-1).mediaOn,false)
 media({a:{[ids[0]]:{s:'playing'}}})
 ws.close()
 assert.equal(messages.at(-1).mediaOn,false)
 assert.doesNotMatch(JSON.stringify(messages),/private title|media_player/)
})
