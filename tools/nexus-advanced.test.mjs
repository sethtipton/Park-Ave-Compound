import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readdirSync,rmSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {database} from './nexus/monitor.mjs'
import {notify,policy} from './nexus/notify.mjs'
import {heating,predict,project} from './nexus/outlook.mjs'
import {approvedNotes,proposePatterns} from './nexus/memory.mjs'
import {parse} from './nexus/profile-data.mjs'
import {filterActions,personalInput} from './briefing.mjs'

const at=Date.parse('2026-12-24T15:00:00Z'),minute=60000,hour=60*minute
test('estimate needs three pairs, recent data and consistent changes',()=>{
  const rows=[1,2,3].flatMap(n=>[['t',at-n*24*hour-hour,68],['t',at-n*24*hour,70]])
  const config={rooms:[{name:'A',metrics:{Temperature:'t'}}],thermostats:[],rules:{}}
  const get=(minutes=20)=>project(predict(rows,config,at),{rooms:[{name:'A',f:67,minutes}]}).rooms[0]
  assert.equal(get().estimate,69)
  assert.equal(get(90).estimate,null)
  rows[1][2]=77
  assert.equal(get().estimate,null)
  rows[1][2]=null
  assert.equal(get(),undefined)
  config.rules.ignore=['t']
  assert.equal(get(),undefined)
})
test('stable recovery excludes gaps, changed targets and open calls',()=>{
  const calls=Array.from({length:5},(_,i)=>[[0,68,70,0],[1,68,70,1],[7,69.5,70,1],[11,70,70,0]].map(([t,...v])=>['c',at+i*hour+t*minute,...v]))
  assert.deepEqual(heating(calls.flat()),{calls:5,recoveries:5,typical:10,recovery:6})
  calls[0][2][4]=null
  calls[1][2][3]=68
  calls[4].pop()
  assert.deepEqual(heating(calls.flat()),{calls:3,recoveries:2,typical:null,recovery:null})
})
test('overnight deferral, urgent bypass, batching, escalation and deduplication',t=>{
  const db=database(':memory:')
  t.after(()=>db.close())
  const put=db.prepare('insert into alerts(code,level,message,started) values(?,?,?,?)')
  const night=at-10*hour,sent=[]
  const run=time=>notify(db,{at:time,quietUntil:at+hour},policy,l=>sent.push(l))
  put.run('a','attention','x',night)
  put.run('b','attention','x',night)
  put.run('c','routine','x',night)
  assert.equal(run(night).deferred,2)
  put.run('d','urgent','x',night)
  run(night)
  run(night+minute)
  run(at)
  run(at+minute)
  assert.deepEqual(sent,['urgent','attention'])
  db.exec("update alerts set level='urgent' where code='a'")
  run(at+minute)
  assert.deepEqual(sent,['urgent','attention','urgent'])
})
test('failed requests retry after cooldown and resolved alerts stay quiet',t=>{
  const db=database(':memory:')
  t.after(()=>db.close())
  db.prepare("insert into alerts(code,level,message,started) values('a','attention','x',?)").run(at)
  let count=0
  const run=n=>notify(db,{at:at+n*minute},policy,()=>{count++;throw Error()})
  run(4)
  assert.equal(count,0)
  assert.equal(run(5).last.accepted,0)
  run(10)
  run(21)
  assert.equal(count,2)
  db.exec('update alerts set ended=1')
  run(45)
  assert.equal(count,2)
})
test('only approved, useful scoped decisions apply and proposals never overwrite them',t=>{
  const dir=mkdtempSync(join(tmpdir(),'nexus-test-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const report={items:[{text:'Repeated gap',advice:'Compare readings.',dates:['2026-12-20','2026-12-21','2026-12-22']}]}
  proposePatterns(dir,report,at)
  const review=join(dir,'Memory','Review'),file=join(review,readdirSync(review)[0])
  const get=()=>approvedNotes('Household',at,review)
  assert.deepEqual(get(),[])
  const approved=readFileSync(file,'utf8').replace('pending','approved')
  writeFileSync(file,approved)
  assert.deepEqual(get(),['Compare readings.'])
  writeFileSync(file,approved.replace('Usefulness: ','Usefulness: unhelpful'))
  proposePatterns(dir,report,at)
  assert.deepEqual(get(),[])
})
test('profile feedback scopes time, suggestions and quotes',()=>{
  const fields=parse('## Morning guidance\nFirst\n## Evening guidance\nLater\n## Helpful suggestions\npack\n## Skip suggestions\numbrella\n## Favorite quotes\nTry again\nOne step\n## Skip quotes\nagain')
  const input=personalInput({person:'A'},{fields},'2026-12-24',['A'],'morning')
  assert.equal(input.profile.currentGuidance,'First')
  assert.equal(JSON.stringify(input).includes('Later'),false)
  assert.equal(input.reflections[0].line,'One step')
  assert.deepEqual(filterActions(['Pack umbrella','Pack lunch','Review'],fields),['Pack lunch'])
})
test('next-hour difference requires two supported projections',()=>{
  const rooms=['A','B'].map(name=>({name,changes:[1,1,1]}))
  const home={rooms:[{name:'A',minutes:1,f:72},{name:'B',minutes:1,f:67}]}
  assert.equal(project({rooms},home).possibleGap,5)
  home.rooms[0].minutes=100
  assert.equal(project({rooms},home).possibleGap,null)
})
