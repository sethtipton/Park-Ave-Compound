import test from 'node:test'
import assert from 'node:assert/strict'
import {morningRoutine,nextForChild,childSentence,childAdvice} from '../src/kidsAdvice.ts'
import {dayBriefing} from './briefing.mjs'
import {week} from './google-calendar.mjs'

const now=Date.parse('2026-12-28T08:00:00-05:00')
const event=(title,hours)=>({title,start:new Date(now+hours*3600000).toISOString(),allDay:false})
function sentence(e,at,today=false,notice=false,partial=false){
 const {before,after}=childSentence(e,at,today,notice,partial)
 return before+e.title+after
}
test('read-aloud plans count local days and avoid claiming a busy or partial day is empty',()=>{
 const paint=event('Painting with Aunt Amanda',75)
 assert.equal(sentence(paint,now),'Nothing on your calendar today. In 3 days, you have Painting with Aunt Amanda. That’s Thursday at 11:00 AM.')
 assert.equal(sentence(paint,now+48*3600000,true),'Tomorrow, you have Painting with Aunt Amanda at 11:00 AM.')
 assert.equal(sentence(paint,now+72*3600000,true),'Today, you have Painting with Aunt Amanda at 11:00 AM.')
 assert.doesNotMatch(sentence(paint,now,false,false,true),/Nothing/)
 assert.match(sentence(paint,now,true,true),/calendar says/)
 for(const [at,start] of [['2026-03-07T23:50-05:00','2026-03-09T00:10-04:00'],['2026-10-31T23:50-04:00','2026-11-02T00:10-05:00']]){
   assert.match(sentence({...paint,start},Date.parse(at)),/In 2 days/)
 }
})
test('four morning stars use Eastern hours in winter and summer',()=>{
  for(const offset of ['2026-12-28T05:00:00-05:00','2026-07-01T05:00:00-04:00']){
    const start=Date.parse(offset)
    assert.equal(morningRoutine(start-1),false)
    assert.equal(morningRoutine(start),true)
    assert.equal(morningRoutine(start+6*3600000-1),true)
    assert.equal(morningRoutine(start+6*3600000),false)
    assert.equal(morningRoutine(start+17*3600000),false)
  }
})
test('My day skips past and ongoing events and rolls over at each future start',()=>{
  const next=event('Gymnastics',1),later=event('Reading',3),tomorrow=event('School',24)
  const entries=[later,tomorrow,event('Earlier',-2),event('Underway',-.5),next,{title:'Notice',start:'2026-12-28',allDay:true}]
  assert.equal(nextForChild(entries,now),next)
  assert.equal(nextForChild(entries,Date.parse(next.start)),later)
  assert.equal(nextForChild(entries,Date.parse(later.start)),tomorrow)
  assert.equal(sentence(tomorrow,now,true),'Tomorrow, you have School at 8:00 AM.')
  assert.equal(nextForChild(entries,Date.parse(tomorrow.start)),undefined)
})
test('a future all-day notice wins only ahead of the next timed day',()=>{
  const holiday={title:'No school',start:'2026-12-29',allDay:true}
  assert.equal(nextForChild([event('Music',48),holiday],now),holiday)
  assert.equal(nextForChild([holiday,event('Music',24)],now).title,'Music')
  assert.equal(sentence(holiday,now,true),'Tomorrow, your calendar says “No school”.')
  assert.doesNotMatch(childAdvice(holiday,now,2).prep,/bag/)
  assert.equal(childAdvice(event('Soccer game',1),now,2,'',true).prep,'')
})
test('preparation and activities adapt to the event, child, day and time',()=>{
 const gym=event('Gymnastics',1)
 assert.match(childAdvice(gym,now,2).prep,/water bottle/)
 assert.match(childAdvice(gym,now+45*60000,2).prep,/Almost time/)
 assert.match(childAdvice(gym,now,2,'Library').prep,/books/)
 const free=(at,i)=>childAdvice(undefined,at,i)
 assert.notEqual(free(now,2).ideas[0],free(now,3).ideas[0])
 assert.notEqual(free(now,2).ideas[0],free(now+86400000,2).ideas[0])
 assert.equal(free(now+13*3600000,3).period,'quiet')
 assert.ok(Array.from({length:7},(_,d)=>free(now+d*86400000,3).ideas[0]).some(i=>i.thought.includes('sketch')&&i.challenge.includes('squiggle')))
})
test('child briefing ranks paired activities with a visible copy only and refreshes when the event changes',async()=>{
 let at=now
 const inputs=[]
 const calendar={profiles:['A','B','C','D'],days:week(now),sources:[
   {person:'C',label:'Hidden'},{person:'C',label:'Visible'},{person:'C',label:'Public',community:true},{person:'D',label:'Other'}
 ],events:[
   {...event('Private',1),sources:[0,1],copies:{1:{title:'Gymnastics'}}},
   {...event('Listing',.5),sources:[2]},
   {...event('Sibling',.25),sources:[3]},
   {...event('Library',2),sources:[1]}]}
 const handler=dayBriefing(()=>({status:'Live',rows:[],weather:{condition:'cloudy'}}),()=>calendar,async(url,options)=>{
    inputs.push(JSON.parse(JSON.parse(options.body).messages[1].content))
    return {ok:true,json:async()=>({message:{content:'{"idea":2}'}})}
 },()=>at,()=>({revision:'a',fields:{interests:'Books'}}))
 const req={method:'GET',socket:{remoteAddress:'127.0.0.1'},headers:{host:'127.0.0.1:4478','x-park-view':'day','x-park-profile':'C','x-park-calendars':'["Visible","Public","Other"]'}}
 const get=()=>handler(req,{setHeader(){},end(s){return JSON.parse(s).C}})
 const tip=await get()
 assert.equal(tip.suggestion,inputs[0].ideas[1].challenge)
 assert.equal(tip.thought,inputs[0].ideas[1].thought)
 assert.equal(inputs[0].next.title,'Gymnastics')
 assert.doesNotMatch(JSON.stringify(inputs),/Private|Listing|Sibling/)
 await get()
 assert.equal(inputs.length,1)
 at=Date.parse(calendar.events[0].start)
 await get()
 assert.equal(inputs[1].next.title,'Library')
})
