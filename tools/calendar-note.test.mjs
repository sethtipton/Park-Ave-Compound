import {test} from 'node:test'
import assert from 'node:assert/strict'
import {calendarNote,dailyThought} from '../src/calendarNote.ts'
const days=[24,25,26,27].map(d=>'2026-12-'+d+'T00:00:00-05:00')
const now=Date.parse('2026-12-24T14:00:00-05:00')
const lesson={title:'Music lesson',start:'2026-12-24T16:00:00-05:00',end:'2026-12-24T17:00:00-05:00',allDay:false,sources:[0]}
const big={...lesson,title:'Recital',start:'2026-12-26',end:'2026-12-27',allDay:true}
const note=events=>calendarNote(events,days,now,()=> 'Sam',()=> '41°F forecast at home')
test('calendar note combines next Eastern activity with a later milestone',()=>{
  assert.equal(note([big,lesson]),'Up next for Sam — Music lesson today at 4:00 PM (41°F forecast at home), and Recital is on Saturday.')
  assert.doesNotMatch(note([lesson]),/Recital/)
})
test('finished plans are skipped and an all-day highlight appears once',()=>{
  assert.equal(note([{...lesson,end:new Date(now).toISOString()}]),'')
  assert.equal(note([big]).match(/Recital/g).length,1)
  assert.equal(calendarNote([lesson],days,now+9000000,()=>'',()=>''),'Underway — Music lesson now.')
})
test('thoughts rotate by profile and respond to the visible schedule',()=>{
  const thought=i=>dailyThought([lesson],days[0],i)
  assert.equal(new Set([0,1,2,3].map(thought)).size,4)
  assert.notEqual(thought(0),dailyThought([],days[0],0))
})
