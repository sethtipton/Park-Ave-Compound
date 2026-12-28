import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {occurrences} from './shared-sources.mjs'
import {familyWindow} from '../src/upcomingWindow.ts'
import {matches} from '../src/calendar.ts'
import {reading} from './local-weather.mjs'
import {defaultTiming,planParkTour} from '../src/flight.ts'
const now=Date.parse('2027-01-01T23:00:00Z')
test('shared ICS feed keeps date-only events and clips recurring events to the requested window',()=>{
 const body=['BEGIN:VCALENDAR','VERSION:2.0','BEGIN:VEVENT','UID:holiday','DTSTART;VALUE=DATE:20270102','DTEND;VALUE=DATE:20270103','SUMMARY:No school','END:VEVENT','BEGIN:VEVENT','UID:series','DTSTART:20270101T123000Z','DTEND:20270101T133000Z','RRULE:FREQ=DAILY;COUNT=5','SUMMARY:Meeting','END:VEVENT','END:VCALENDAR'].join('\r\n')
 const items=occurrences(body,'2027-01-02T00:00:00-05:00','2027-01-04T00:00:00-05:00')
 assert.equal(items.length,3)
 assert.equal(items[0].start.date,'2027-01-02')
 assert.equal(items[1].start.dateTime,'2027-01-02T12:30:00.000Z')
})
test('family rolling summary excludes optional community listings, respects hidden people and detects overlapping plans',()=>{
 const sources=['A','B','C',null].map((person,i)=>({person,label:person||'School',community:i===3}))
 const items=[0,1,3].map(i=>({title:'event'+i,start:new Date(now+i*600000).toISOString(),end:new Date(now+3600000).toISOString(),sources:[i],allDay:false}))
 const data=familyWindow(items,sources,['A','B','C'],sources.filter(s=>s.person!=='C'),now)
 assert.equal(data.plans.length,2)
 assert.equal(data.handoffs.length,1)
 assert.match(data.summary,/event0/)
 assert.doesNotMatch(data.summary,/School/)
 assert.equal(data.rows[2].status,'Calendars hidden')
 assert.equal(data.rows[3].list.length,1)
})
test('current weather converts metric observations, rejects stale or missing readings',()=>{
 const properties={timestamp:new Date(now).toISOString(),temperature:{value:5,unitCode:'wmoUnit:degC'},windSpeed:{value:16.09344,unitCode:'wmoUnit:km_h-1'}}
 assert.equal(reading({properties},1,now).temp,41)
 assert.equal(reading({properties},1,now).wind,10)
 assert.equal(reading({properties},1,now+7200000),undefined)
 properties.temperature.value=null
 assert.equal(reading({properties},1,now),undefined)
})
test('new holiday dates are independent of model availability',()=>{
 for(const [rule,date] of [['easter','2027-03-28'],['easter','2028-04-16'],['memorialDay','2027-05-31'],['memorialDay','2028-05-29']]){
   assert.ok(matches({rule},date))
   assert.ok(!matches({rule},date.slice(0,8)+'01'))
 }
})
test('all six camera timings drive the same loop',()=>{
 const {views}=JSON.parse(readFileSync('profiles/park-ave/site.json','utf8'))
 const sample=planParkTour(views,defaultTiming.map((t,i)=>({...t,dwell:10+10*i,travel:3+i})))
 for(const [at,moving] of [[0,false],[9.99,false],[10,true],[13,false],[33,true],[37,false],[67,true],[72,false]])assert.equal(sample(at).moving,moving)
 for(const [at,name] of [[5,'Front yard'],[23,'Back yard'],[52,'Overview'],[77,'Front yard']]){
   const {position}=sample(at)
   assert.ok(Math.abs(position.x-views[name].x)<1e-6)
 }
})
test('overnight briefing uses Eastern time and separates free entries from ride conflicts',()=>{
 const sources=['A','B'].map(person=>({person,label:person}))
 const events=sources.map((_,i)=>({title:'Morning '+i,start:'2027-01-02T13:00Z',end:'2027-01-02T14:00Z',sources:[i],allDay:false,free:i===1}))
 const data=familyWindow(events,sources,['A','B'],sources,Date.parse('2027-01-02T02:00Z'))
 assert.equal(data.period,'This evening')
 assert.match(data.summary,/tomorrow at 8:00 AM/)
 assert.equal(data.handoffs.length,0)
 assert.deepEqual(data.quiet,[])
 assert.match(data.summary,/Morning 1/)
})
test('briefing includes every person across a rolling 24 hours and cuts off at exactly 24 hours',()=>{
 const sources=['Avery','Jordan','Robin','Casey'].map(person=>({person,label:person}))
 const event=(index,title,offset)=>({title,sources:[index],allDay:false,start:new Date(now+offset).toISOString(),end:new Date(now+offset+3600000).toISOString()})
 const events=[
  event(0,'Ongoing',-1000),event(0,'Extra',60000),event(0,'Another',120000),
  event(1,'Later',12*3600000),event(2,'Last minute',86400000-1),event(3,'Too late',86400000)
 ]
 const data=familyWindow(events,sources,sources.map(s=>s.person),sources,now)
 for(const title of ['Ongoing','Later','Last minute','Casey','2 more entries'])assert.ok(data.summary.includes(title))
 assert.doesNotMatch(data.summary,/Too late/)
 assert.deepEqual(data.quiet,['Casey'])
 assert.equal(data.rows[3].next.title,'Too late')
 assert.equal(data.rows[3].list.length,0)
})
test('all-day entries respect the Eastern cutoff and shared family plans appear once',()=>{
 const sources=['Avery','Jordan'].map(person=>({person,label:person}))
 const events=[{title:'Family day',allDay:true,sources:[0,1],start:'2027-01-03',end:'2027-01-04'}]
 const midnight=Date.parse('2027-01-02T05:00Z')
 const view=t=>familyWindow(events,sources,['Avery','Jordan'],sources,t)
 assert.deepEqual(view(midnight).quiet,['Avery','Jordan'])
 const data=view(midnight+1)
 assert.equal(data.summary.match(/Family day/g)?.length,1)
 assert.deepEqual(data.quiet,[])
 assert.equal(data.rows[1].all.length,1)
})
test('a school listing belongs to the assigned child without implying attendance',()=>{
 const people=['Avery','Robin']
 const sources=[{label:'School',person:'Robin',community:true},{label:'Arts',person:null,community:true}]
 const event={title:'Winter break',allDay:true,start:'2027-01-02',end:'2027-01-03',sources:[0]}
 const v=familyWindow([event],sources,people,sources,now)
 assert.equal(v.rows[1].next,event)
 assert.equal(v.rows[2].all.length,0)
 assert.match(v.summary,/Robin’s School calendar lists Winter break/)
 assert.equal(v.plans.length,0)
})
test('each read-aloud contains a story and ends in a discussion question',()=>{
 const stories=JSON.parse(readFileSync('src/holidayStories.json','utf8'))
 for(const story of Object.values(stories)){
   assert.ok(story.split(/\s+/).length>100)
   assert.match(story,/\n\n[^\n]+\?$/)
 }
})
