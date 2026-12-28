import {test} from 'node:test'
import assert from 'node:assert/strict'
import {project} from './nexus/chat/projection.mjs'
import {roomFacts,heatFacts,plans} from './nexus/chat/facts.mjs'
import {route,answer} from './nexus/chat/answer.mjs'

const at=Date.parse('2026-12-24T16:00:00-05:00'),h=3600000
const days=['2026-12-24T00:00:00-05:00','2026-12-25T00:00:00-05:00','2026-12-26T00:00:00-05:00']
const calendar={days,at,sources:[{person:'Other'},{person:'Owner'},{person:null,failed:true}],events:[
  {sources:[0],title:'Confidential',start:days[1],end:days[2]},
  {sources:[0,1],title:'Hidden trip',description:'Secret',location:'address',copies:{1:{title:'Meeting with someone',end:days[2]}},start:days[1],end:days[2]}]}
test('owner projection never includes raw event content or another private calendar',()=>{
  const snapshot=project(calendar,'Owner')
  assert.equal(snapshot.entries.length,1)
  assert.equal(snapshot.entries[0].kind,'Meeting or deadline')
  assert.doesNotMatch(JSON.stringify(snapshot),/Confidential|Hidden|Secret|address|someone|Other/)
  assert.equal(snapshot.partial,true)
  assert.equal(plans(snapshot,'Other',at,true,{}),null)
  assert.equal(plans(snapshot,'Owner',at+900000,true,{}),null)
  assert.equal(plans(snapshot,'Owner',at-1,true,{}),null)
  assert.equal(plans(undefined,'Owner',at,true,{}),null)
  const result=plans(snapshot,'Owner',at,true,{})
  assert.match(result.text,/Meeting or deadline/)
  assert.match(result.limit,/Some calendars failed/)
  assert.match(result.text,/forecast unavailable/)
})
test('overnight range clips changes and leaves missing intervals unknown',()=>{
  const start=Date.parse('2026-12-23T22:00:00-05:00')
  const r=roomFacts({room:'Study',points:[[start,70],[start+2*h,null],[start+4*h,76]]},at,'last night')
  assert.match(r.text,/74.0°F/)
  assert.match(r.limit,/120 minutes/)
  assert.match(r.source,/10:00 PM.*6:00 AM/)
})
test('heat calls merge attribute changes but never bridge unavailable readings',()=>{
  const r=heatFacts([[at-h,68,70,0],[at-50*60000,68,70,1],[at-40*60000,69,70,1],[at-30*60000,null,null,null]],at)
  assert.match(r.text,/20 min observed/)
  assert.match(r.text,/stop time is unknown/)
  assert.match(r.limit,/Burner operation is unverified/)
  assert.match(heatFacts([],at).text,/No heat calls/)
})
test('Mac chat selects narrow handlers and cannot operate devices',async()=>{
  assert.equal(route('How warm was the office last night?'),'room')
  assert.equal(route('When did the thermostat last call for heat?'),'heat')
  assert.equal(route('What should I prepare for tomorrow?'),'plans')
  assert.equal(route('Any device alerts right now?'),'health')
  for(const question of ['Turn on the heat','Set the thermostat to 77','Cancel my plans']){
    assert.equal((await answer({question})).limit,'Read-only session.')
  }
})
