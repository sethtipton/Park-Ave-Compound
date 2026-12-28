import test from 'node:test'
import assert from 'node:assert/strict'
import {stats,voyager,summary} from './nexus/voyager.mjs'
import {chartHistory} from './room-history.mjs'
import {briefing} from './briefing.mjs'

const hour=3600000,at=Date.now(),start=at-24*hour
const sensor={room:'Study',id:'sensor.study',label:'Temperature'}
const device={name:'Zone',unit:'°F',id:'climate.zone'}
const health={heartbeat:at,quality:at,snapshot:at,recorder:at}
test('clip boundary state, isolate configured IDs and keep missing calls distinct from idle',async()=>{
  const data=await voyager([sensor],device,at,24,async()=>({health,reports:{[sensor.id]:at,[device.id]:at},rows:[
    [sensor.id,start-hour,67],[sensor.id,start-1,68],['sensor.other',start,76],
    [device.id,start,69,71,1],[device.id,start+hour,null,null,null],[device.id,start+3*hour,71,70,0]
  ]}))
  assert.deepEqual(data.series[0].points,[[start,68]])
  assert.equal(data.thermostat.points[0][2],71)
  assert.equal(summary(data).heat.callMinutes,60)
  assert.equal(summary(data).heat.unknownMinutes,120)
  assert.equal(summary(data).rooms[0].mean,68)
})
test('unchanged but reporting rooms stay valid and overdue readings expire',async()=>{
  const data=await voyager([sensor],null,at,24,async()=>({health,rows:[[sensor.id,at-8*hour,65]]}))
  assert.equal(data.series[0].stale,true)
  assert.equal(summary(data).rooms[0].unknownMinutes,18*60)
})
test('bounded queries, delayed collector and unavailable disk with labeled GET-only rollback',async()=>{
  await assert.rejects(voyager([],null,at,900),/range/)
  await assert.rejects(voyager([],null,at,24,async()=>({health:{...health,heartbeat:at-hour}})),/delayed/)
  const result=await chartHistory({url:'http://localhost',token:'test'},[sensor],null,at,24,async()=>{throw Error('offline')},async(url,opts)=>{
    assert.equal(opts.method??'GET','GET')
    assert.match(url.pathname,/^\/api\/history\/period\//)
    return {ok:true,json:async()=>[[{entity_id:sensor.id,state:'66',last_changed:new Date(start).toISOString()}]]}
  })
  assert.equal(result.source,'Recorder')
  assert.deepEqual(result.series[0].points,[[start,66]])
})
test('a null measurement never gets filled from another source',async()=>{
  const value=await chartHistory({},[sensor],null,at,24,async()=>({source:'Voyager',series:[{points:[[start,null]]}]}),()=>assert.fail())
  assert.equal(value.source,'Voyager')
})
test('spring and fall Eastern days integrate real elapsed time',()=>{
  for(const [from,to,hours] of [['2026-03-08T00:00-05:00','2026-03-09T00:00-04:00',23],['2026-11-01T00:00-04:00','2026-11-02T00:00-05:00',25]]){
    const t=Date.parse(from)
    assert.equal(stats([[t,70,70,1]],t,Date.parse(to),3).callMinutes,hours*60)
  }
})
test('model timeout still returns a local fallback',async()=>{
  const handler=briefing(()=>({status:'Live',rows:[],rooms:[]}),async()=>{throw new DOMException('timeout','TimeoutError')})
  const response=await handler({method:'GET',socket:{localPort:4478,remoteAddress:'127.0.0.1'},headers:{host:'127.0.0.1:4478','x-park-view':'briefing'}},
    {writeHead(){return this},end(body){return JSON.parse(body)}})
  assert.equal(response.status,'offline')
})
