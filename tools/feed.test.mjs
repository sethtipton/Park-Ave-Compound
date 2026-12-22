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
