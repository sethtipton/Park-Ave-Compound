import test from 'node:test'
import assert from 'node:assert/strict'
import {database} from './nexus/monitor.mjs'
import {digest,night} from './nexus/digest.mjs'
import {windows} from './nexus/overnight.mjs'
import {assess,incidents} from './nexus/watch.mjs'
import {policy} from './nexus/notify.mjs'
import {dailyPlan} from '../src/planning.ts'
import {week} from './google-calendar.mjs'
const now=Date.parse('2026-12-27T15:00Z'),minute=60000
const cfg={thermostats:[{id:'c'}],rules:{}}
test('unknown demand stays unknown and duplicate samples use last poll',t=>{
 const db=database(':memory:')
 t.after(()=>db.close())
 const w=windows(now).at(-1)
 const insert=db.prepare('insert into observations values(?,?,?)')
 assert.equal(digest(db,cfg,now).last.called,null)
 insert.run(w.start,1,'{"c":{"heating":true}}')
 insert.run(w.start+100,1,'{"c":{"heating":false}}')
 insert.run(w.start+minute,0,'{}')
 insert.run(w.start+2*minute,1,'{"c":{"heating":true}}')
 const d=digest(db,cfg,now)
 assert.equal(d.last.called,1)
 assert.equal(d.last.known,2)
 assert.equal(d.delta,null)
 assert.equal(night(db,w,undefined).called,null)
})
test('overnight comparison uses actual Eastern hours through DST',t=>{
 const db=database(':memory:')
 t.after(()=>db.close())
 for(const [date,length] of [['2026-03-08',420],['2026-11-01',540]]){
  const d=digest(db,cfg,Date.parse(date+'T14:00Z'))
  assert.equal(d.last.minutes,length)
  assert.equal(d.delta,null)
 }
})
test('watchdog separates stale collector, dead monitor, model, database and repeated outages',()=>{
 const s={at:now,connected:true,modelReady:true,digest:{},voyager:{}}
 const tasks={heartbeat:now,quality:now,snapshot:now,recorder:now}
 const db={latest:now,interruptions:0}
 assert.deepEqual(assess(s,db,tasks,now),[])
 assert.deepEqual(assess(s,db,{...tasks,heartbeat:now-3*minute},now),['Collector overdue'])
 assert.deepEqual(assess(null,null,null,now),['Monitor report overdue','Local history unreadable','Voyager database unreachable'])
 assert.deepEqual(assess({...s,modelReady:false},{...db,interruptions:3},tasks,now),['Repeated Home Assistant interruptions','Local model unavailable'])
})
test('watch alerts debounce, resolve, respect quiet hours and do not expose details',()=>{
 const sent=[]
 let previous
 function check(i,issues=['issue'],at=now){
  previous=incidents(previous,issues,at+i*minute,policy,x=>sent.push(x))
 }
 for(let i=0;i<8;i++)check(i)
 assert.deepEqual(sent,['attention'])
 check(8,[])
 for(let i=9;i<16;i++)check(i)
 assert.equal(sent.length,2)
 for(let i=0;i<10;i++)check(i,['new'],Date.parse('2026-12-28T04:00Z'))
 assert.equal(sent.length,2)
})
const sources=[{label:'Personal',person:'A'},{label:'Work',person:'A'},{label:'Other',person:'B'}]
const evt=(start,end,i,title='Plan',location='')=>({start:new Date(now+start*minute).toISOString(),end:new Date(now+end*minute).toISOString(),sources:[i],title,location,allDay:false})
const plan=(events,weather)=>dailyPlan(events,sources,week(now),now,()=>weather)
test('digest uses true overlap, per-calendar free flags and location changes',()=>{
 const a=evt(5,65,0,'Meeting','Here'),b=evt(10,15,1),c=evt(75,95,1,'Practice','There')
 const list=plan([a,b,c])
 assert.match(list.find(x=>x.kind==='Overlap').detail,/10:10 AM–10:15 AM/)
 assert.match(list.find(x=>x.kind==='10 min gap').detail,/travel time/)
 assert.equal(plan([a,{...b,free:true}]).length,1)
 assert.equal(plan([a,evt(10,15,2)]).length,1)
})
test('day-before preparation omits expired, distant and partial forecast tips',()=>{
 const tomorrow=evt(1440,1500,0,'Exam')
 const list=plan([evt(-20,-10,0),tomorrow,evt(2880,2940,1,'Practice')],{partial:true,peakPrecipPct:80})
 assert.equal(list.length,2)
 assert.match(list[1].detail,/review materials/)
 assert.doesNotMatch(JSON.stringify(list),/rain gear|Practice/)
 assert.match(JSON.stringify(plan([tomorrow],{peakPrecipPct:80})),/rain gear/)
})
test('school changes are surfaced only on the covered days',()=>{
 const days=week(now)
 const entry={title:'Early dismissal',start:days[0].slice(0,10),end:days[1].slice(0,10),allDay:true,sources:[0]}
 assert.equal(plan([entry])[0].kind,'Today')
 assert.equal(plan([{...entry,end:entry.start}]).length,0)
})
