import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,writeFileSync,readFileSync,readdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {personalProfiles} from './personal-profiles.mjs'
import {dayBriefing} from './briefing.mjs'
import {approvedNotes,proposeOvernight} from './nexus/memory.mjs'
import {personalPlan,planningLine,actionsFor} from './personal-plan.mjs'

const morning=Date.parse('2026-12-24T14:00Z'),hour=3600000
const days=['2026-12-24T00:00-05:00','2026-12-25T00:00-05:00','2026-12-26T00:00-05:00']
const sources=[{person:'A',label:'Shown'},{person:'A',label:'Hidden'},{person:'B',label:'Other'}]
const event=(title,start,end)=>({title,start:new Date(start).toISOString(),end:new Date(end).toISOString(),sources:[0]})
const schedule={days,sources,events:[event('Lesson',morning+25*hour,morning+26*hour)]}
const profile={lead:30,advance:['lesson']}
const plan=(events,at=morning,data={})=>personalPlan({days,sources,events},['Shown','Other'],'A',profile,at,data)
function temp(t){
  const dir=mkdtempSync(join(tmpdir(),'nexus-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  return dir
}
test('optional profile sections are parsed under known headings only',t=>{
  const dir=temp(t)
  const get=personalProfiles(dir,()=>[{person:'A'}]).get
  const save=value=>writeFileSync(join(dir,'A.md'),value)
  save('## How to talk to me\nFriendly\n## Favorite activities\nReading\n## Preparation minutes\n20\n## Recurring responsibilities\nLibrary books\n## Reminders to avoid\nRides\n## Quote themes\nFocus, Joy\n## Prepare the day before\nLesson, game\n## Private notes\nHidden')
  assert.deepEqual(get('A').fields,{tone:'Friendly',activities:'Reading',lead:20,responsibilities:'Library books',avoid:'Rides',themes:['focus','joy'],advance:['lesson','game']})
  for(const bad of ['181','-2','1.2','20 minutes']){save('## Preparation minutes\n'+bad);assert.equal(get('A').fields.lead,undefined)}
})
test('hidden and other-person plans stay out of tomorrow and milestones, including duplicate copies',()=>{
  const copy={...schedule.events[0],title:'Secret',sources:[1,0],copies:{0:{title:'Lesson',end:schedule.events[0].end}}}
  const p=plan([copy,{...copy,title:'Hidden birthday',sources:[1]},{...copy,title:'Private trip',sources:[2]}])
  assert.equal(p.tomorrow.title,'Lesson')
  assert.doesNotMatch(JSON.stringify(p),/Secret|Hidden|Private/)
  assert.equal(plan([]).next,undefined)
  assert.equal(planningLine(plan([])),undefined)
  assert.match(planningLine(plan([{...copy,title:'Birthday',sources:[0],copies:{}}])),/Dec 25/)
})
test('lead time, transitions and evening preparation handle overlaps, free copies and stale forecasts',()=>{
  const first=event('A',morning+hour,morning+2*hour)
  const second=event('B',morning+2.25*hour,morning+3*hour)
  assert.match(planningLine(plan([first,second])),/15 min/)
  assert.match(planningLine(plan([first,{...second,start:first.start}])),/overlap/)
  assert.equal(plan([first,{...second,free:true}]).transition,undefined)
  assert.equal(plan([first],morning+hour/2).next.prepareNow,true)
  const cold=plan([first],morning+hour/2,{forecastAt:morning,hourly:[{at:morning+hour,tempF:30}]})
  assert.match(actionsFor(cold)[0],/warm layer/)
  assert.equal(plan([first],morning+hour/2-1).next.prepareNow,false)
  const at=morning+9*hour
  const hourly=[{at:morning+25*hour,precipPct:90}]
  const p=plan(schedule.events,at,{hourly,forecastAt:at})
  assert.equal(p.period,'evening')
  assert.match(actionsFor(p)[0],/rain/)
  assert.doesNotMatch(actionsFor(plan(schedule.events,at,{hourly,forecastAt:at-4*hour})).join(' '),/rain/)
})
test('pending, expired, dismissed, duplicate status or wrong audience cannot enter prompts',t=>{
  const dir=temp(t),review=join(dir,'Memory','Review')
  const week={room:'Study',compareWith:['X','Y'],complete:3,matches:3,direction:'warmer',nights:[1,2,3].map(i=>({start:morning-i*24*hour,delta:4}))}
  proposeOvernight(dir,week,morning)
  const file=join(review,readdirSync(review)[0])
  const pending=readFileSync(file,'utf8')
  const read=(who='Household',at=morning)=>approvedNotes(who,at,review)
  assert.deepEqual(read(),[])
  const approved=pending.replace('pending','approved')
  writeFileSync(file,approved)
  assert.equal(read().length,1)
  assert.deepEqual(read('A'),[])
  assert.deepEqual(read('Household',morning+7*24*hour),[])
  writeFileSync(file,approved.replace('Expires: 2027-01-23','Expires: 2026-12-24'))
  assert.deepEqual(read(),[])
  writeFileSync(file,approved+'Status: approved\n')
  assert.deepEqual(read(),[])
  writeFileSync(file,approved.replace('Household','A').replace(/^Note:.*$/m,'Note: Corrected'))
  assert.deepEqual(read('A'),['Corrected'])
  assert.deepEqual(read(),[])
  writeFileSync(file,pending.replace('pending','dismissed'))
  proposeOvernight(dir,week,morning)
  assert.deepEqual(read(),[])
  assert.match(readFileSync(file,'utf8'),/dismissed/)
})
test('local ranking uses only allowed suggestions, suppresses repeats and refreshes when facts change',async()=>{
  let at=morning+9*hour,calls=0
  const cal=structuredClone(schedule)
  const handler=dayBriefing(()=>({status:'Live',rows:[],weather:{condition:'cloudy'}}),()=>cal,async(url,init)=>{
    assert.equal(url,'http://127.0.0.1:11434/api/chat')
    calls++
    const input=JSON.parse(JSON.parse(init.body).messages[1].content)
    assert.equal(input.reflections.length,1)
    return {ok:true,json:async()=>({message:{content:'{"selection":1,"action":999}'}})}
  },()=>at,()=>({fields:{themes:['focus']},revision:'a'}))
  const call=()=>handler({method:'GET',socket:{remoteAddress:'127.0.0.1'},headers:{host:'127.0.0.1:4478','x-park-view':'day','x-park-profile':'A','x-park-calendars':'["Shown"]'}},{setHeader(){},end(x){return JSON.parse(x).A}})
  const a=await call()
  assert.match(a.thought,/finishing/)
  assert.match(a.suggestion,/practice/)
  await call()
  assert.equal(calls,1)
  at+=31*60000
  assert.equal((await call()).suggestion,undefined)
  cal.events[0].title='Birthday'
  assert.match((await call()).suggestion,/memory/)
})
