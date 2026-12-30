import test from 'node:test'
import assert from 'node:assert/strict'
import {dayPlan,slots,prepareWeather} from '../src/adultSchedule.ts'
import {week} from './google-calendar.mjs'

const start=Date.parse('2026-12-28T00:00:00-05:00')
const h=3600000
const plan=(title,a,b,owner='Jordan')=>({owner,title,start:start+a*h,end:start+b*h})
const read=(mine,family=[],hour=8,partial=false,notes=[])=>dayPlan('Jordan',mine,family,start+hour*h,week(start),partial,notes)
test('personal and family rows honor visible copies, ignore community listings and free time',()=>{
 const scheduled=plan('First',9,10)
 const calendar={
   sources:[{person:'Jordan'},{person:'Robin'},{person:'Casey',community:true},{person:null},{person:'Avery',failed:true}],
   events:[{sources:[0,1,2,3,4],title:'First',start:new Date(scheduled.start).toISOString(),end:new Date(scheduled.end).toISOString(),
     copies:{1:{title:'Second',end:new Date(scheduled.end+h).toISOString()},3:{title:'Free',free:true}},description:'Private',location:'Private'}]
 }
 assert.deepEqual(slots(calendar,'Jordan'),[scheduled])
 assert.deepEqual(slots(calendar,'Jordan',true),[plan('Second',9,11,'Robin')])
 calendar.events[0].sources=[0,2,3,4]
 assert.deepEqual(slots(calendar,'Jordan',true),[])
})
test('the end of the longest overlapping plan determines the next gap',()=>{
 const mine=[plan('Design',9,12),plan('Review',10,11),plan('Lunch',13,14)]
 const a=read(mine)
 assert.equal(a.greeting,'Good morning, Jordan.')
 assert.equal(a.gap,'Open 12:00 PM to 1:00 PM.')
 assert.match(a.transition,/overlap/i)
 assert.equal(read(mine,[],8,true).gap,'')
 assert.equal(read(mine,[],8,false,['Trip']).gap,'')
 assert.equal(read(mine,[],12.25).gap,'Open now to 1:00 PM.')
 assert.equal(read(mine,[],12.75).gap,'')
})
test('nearby family transitions are prioritized, with no duplicate of shared plans',()=>{
 const a=read([plan('Call',8,9),plan('Lunch',9.25,10)],[
   plan('Call',8,9,'Avery'),plan('Painting',9.1,9.2,'Robin')])
 assert.equal(a.others.length,1)
 assert.match(a.coordination,/Robin.*Painting.*6 min after Call/)
 assert.match(a.transition,/15 min after Call/)
 assert.equal(a.active[0].title,'Call')
 assert.equal(read([plan('Zoom meeting',9,10),plan('Lunch',12,13)]).weatherEvent.title,'Lunch')
 assert.match(read([plan('Team',10,11)],[plan('Practice',10,11,'Robin')]).coordination,/overlaps Team/)
 assert.equal(read([plan('Call',8,9),plan('Lunch',9,10)]).gap,'')
})
test('evenings include the next day and partial schedules never imply all clear',()=>{
 const a=read([plan('Coffee',33,34)],[],20)
 assert.equal(a.tomorrow.title,'Coffee')
 assert.match(a.summary,/tonight/)
 assert.equal(read([plan('Overnight',22,26)],[],23).tomorrow,undefined)
 assert.doesNotMatch(read([],[],20,true).summary,/nothing/i)
})
test('the timeline follows Eastern day boundaries through both clock changes',()=>{
 for(const [date,length] of [['2026-03-08T08:00-04:00',23],['2026-11-01T08:00-05:00',25]]){
   const now=Date.parse(date),days=week(now)
   const {start,end}=dayPlan('Jordan',[],[],now,days,false,[])
   assert.equal(end-start,length*h)
 }
})
test('weather guidance uses only fresh forecast hours covering that specific event',()=>{
 const now=start+8*h
 const feed={forecastAt:now,hourly:[{at:now,tempF:70},{at:now+h,precipPct:80}]}
 assert.equal(prepareWeather(plan('Call',8,9),feed,now),'')
 assert.match(prepareWeather(plan('Walk',9,10),feed,now),/80%.*near home.*Walk/)
 assert.equal(prepareWeather(plan('Walk',9,11),feed,now),'')
 assert.equal(prepareWeather(plan('Walk',9,10),{...feed,forecastAt:now-4*h},now),'')
})
