import {test} from 'node:test'
import assert from 'node:assert/strict'
import {history,roomHistory,numeric} from './room-history.mjs'

const config={url:'ws://localhost:8123/api/websocket',token:'secret'}
const sensors=[{room:'Study',label:'Humidity',id:'sensor.study'}]
test('request only the configured sensors and retain missing intervals and zero',async()=>{
  const at=Date.parse('2026-12-23T16:00Z')
  const value=await history(config,sensors,at,async(url,init)=>{
    assert.equal(url.origin,'http://localhost:8123')
    assert.equal(url.searchParams.get('filter_entity_id'),'sensor.study')
    assert.equal(url.searchParams.get('end_time'),new Date(at).toISOString())
    assert.ok(url.pathname.endsWith(new Date(at-86400000).toISOString()))
    assert.equal(init.redirect,'error')
    return {ok:true,json:async()=>[[{entity_id:'sensor.study',state:'40',last_changed:'2026-12-21T20:00Z',attributes:{note:'secret'}},
      {state:'unavailable',last_changed:'2026-12-23T10:00Z'},{state:'0',last_changed:'2026-12-23T11:00Z'},
      {state:'60',last_changed:'2026-12-23T17:00Z'}],[{entity_id:'sensor.unrelated',state:'10'}]]}
  })
  assert.deepEqual(value.series,[{room:'Study',label:'Humidity',points:[[at-86400000,40],[at-21600000,null],[at-18000000,0]]}])
  assert.equal(numeric(''),null)
  assert.equal(numeric('unknown'),null)
})
test('room history rejects other origins and unmarked requests',async()=>{
  const handle=roomHistory(config,sensors)
  for(const headers of [{},{'x-park-view':'rooms',origin:'https://example.com'}]){
    const status=await handle({method:'GET',headers:{host:'127.0.0.1:4478',...headers},socket:{remoteAddress:'127.0.0.1'}},
      {setHeader(){},writeHead(code){return {end:()=>code}}})
    assert.equal(status,403)
  }
})
test('motion is binary and recorder gaps stay unknown',async()=>{
  assert.equal(numeric('on','Motion'),1)
  assert.equal(numeric('off','Motion'),0)
  assert.equal(numeric('unavailable','Motion'),null)
  assert.equal(numeric('off','Temperature'),null)
  const at=Date.now()
  await history(config,sensors,at,async url=>{
    assert.ok(url.pathname.endsWith(new Date(at-7*86400000).toISOString()))
    return {ok:true,json:async()=>[]}
  },168)
})

import {thermostatHistory} from './room-history.mjs'
test('climate history uses attribute timestamps, excludes stale and unrelated data, and separates heat calls from mode',async()=>{
  const device={name:'Upstairs',unit:'°F',id:'climate.example'}
  const start=Date.parse('2026-12-24T00:00Z')
  const at=start+86400000
  const row=(ms,action,attributes={})=>({entity_id:device.id,state:'heat',last_changed:new Date(start).toISOString(),
    last_updated:new Date(start+ms).toISOString(),attributes:{current_temperature:69,temperature:70,hvac_action:action,private:'secret',...attributes}})
  const result=await thermostatHistory(config,device,at,async url=>{
    assert.equal(url.searchParams.get('filter_entity_id'),device.id)
    assert.equal(url.searchParams.has('minimal_response'),false)
    assert.equal(url.searchParams.has('no_attributes'),false)
    return {ok:true,json:async()=>[[row(-1,'idle'),row(1000,'heating'),row(2000,'idle',{temperature:68}),
      row(3000,'heating',{restored:true}),row(4000,undefined),row(86400001,'heating')]]}
  })
  assert.deepEqual(result,{name:'Upstairs',points:[[start,69,70,0],[start+1000,69,70,1],[start+2000,69,68,0],
    [start+3000,null,null,null],[start+4000,69,70,null]]})
})
