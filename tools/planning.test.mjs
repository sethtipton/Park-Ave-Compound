import {test} from 'node:test'
import assert from 'node:assert/strict'
import {planWeek,overlapsBusy} from '../src/planning.ts'
import {patterns,refreshPatterns} from './nexus/patterns.mjs'
import {database} from './nexus/monitor.mjs'
const sources=['A','A','B',null,null].map((person,i)=>({person,label:'Calendar '+i}))
const date='2026-04-10'
const event=(title,start,end,i)=>({title,start:date+'T'+start+':00-04:00',end:date+'T'+end+':00-04:00',allDay:false,sources:[i]})
test('calendar overlap uses the same person or calendar and respects free events',()=>{
  const a=event('Practice','10:00','11:00',0)
  const b=event('Dentist','10:30','11:30',1)
  assert.ok(overlapsBusy(a,b,sources))
  assert.ok(!overlapsBusy(a,{...b,free:true},sources))
  assert.ok(!overlapsBusy(a,{...b,sources:[2]},sources))
  assert.ok(!overlapsBusy({...a,sources:[3]},{...b,sources:[4]},sources))
  assert.ok(!overlapsBusy({...a,allDay:true},b,sources))
  const plans=planWeek([a,b,event('Flight','11:30','13:00',0)],sources,date,Date.parse(date),()=>({peakPrecipPct:80}))
  assert.equal(plans.conflicts.length,1)
  assert.match(plans.prep.join(' '),/Back to back/)
  assert.match(plans.prep.join(' '),/80%/)
  assert.equal(plans.milestones.length,1)
})
test('profile plans omit past events and use no partial forecast',()=>{
  const a=event('Flight','10:00','11:00',0)
  const b=event('Practice','14:30','15:30',2)
  const result=planWeek([a,b],sources,date,Date.parse(date+'T16:00Z'),()=>({partial:true,lowF:10}))
  assert.equal(result.milestones.length,0)
  assert.doesNotMatch(result.prep.join(' '),/Flight|10°F/)
})
test('patterns require separate well sampled days and are stored at most hourly',t=>{
  const db=database(':memory:')
  t.after(()=>db.close())
  const config={rules:{},rooms:['a','b','c'].map(name=>({name,metrics:{Temperature:name,Humidity:name+'h'}})),thermostats:[{name:'Upper',id:'t'}]}
  const now=Date.parse('2026-03-11T20:00Z')
  const add=(d,n)=>{for(let i=0;i<n;i++)db.prepare('INSERT OR REPLACE INTO observations VALUES(?,1,?)').run(
    Date.parse('2026-03-'+String(d).padStart(2,'0')+'T06:00:00'+(d<8?'-05:00':'-04:00'))+i*600000,
    JSON.stringify({a:66,b:70,c:70,ah:70,t:{heating:true}}))}
  add(7,30);add(8,31);add(9,10)
  assert.equal(patterns(db,config,now).items.length,0)
  add(9,25)
  const report=refreshPatterns(db,config,now)
  assert.equal(report.items.length,3)
  assert.equal(report.items[0].dates.length,3)
  assert.match(report.items[0].text,/cooler.*6 AM/)
  assert.deepEqual(refreshPatterns(db,config,now+60000),report)
  assert.equal(patterns(db,config,now+15*86400000).items.length,0)
})
test('frequent outages in one day are not recurring across days',t=>{
  const db=database(':memory:')
  t.after(()=>db.close())
  const now=Date.now(),config={rules:{},rooms:[],thermostats:[]}
  const add=ms=>db.prepare("INSERT INTO alerts(code,started,ended) VALUES('connection',?,?)").run(ms,ms+1)
  for(let i=0;i<4;i++)add(now-i)
  assert.equal(patterns(db,config,now).items.length,0)
  add(now-86400000);add(now-172800000)
  assert.equal(patterns(db,config,now).items.length,1)
})
test('concurrent family plans at distinct places prompt a travel check without claiming a conflict',()=>{
  const a={...event('Visit','10:00','11:00',0),location:'Place X'}
  const b={...event('Visit','10:15','12:00',2),location:'Place Y'}
  const plans=planWeek([a,b],sources,date,Date.parse(date),()=>undefined)
  assert.deepEqual(plans.conflicts,[])
  assert.equal(plans.prep.length,1)
  assert.doesNotMatch(plans.prep[0],/Place X|Place Y/)
  assert.equal(planWeek([a,{...b,location:'Online'}],sources,date,Date.parse(date),()=>undefined).prep.length,0)
})
