import test from 'node:test'
import assert from 'node:assert/strict'
import {matches,siteClock,resolveScene as resolve} from '../src/calendar.ts'

import {loadSite} from './site.mjs'
const {calendar,timeZone} = loadSite('park-ave',null).display
const {today,nextMidnight} = siteClock(timeZone)
const available = calendar.filter(entry => entry.asset)
const resolveScene = (mode,iso,entries=calendar) => resolve(mode,iso,entries)

test('inclusive annual scenes, empty placeholders and manual overrides',()=>{
  assert.deepEqual(available.map(e=>e.name),['Birthday',"Remy's birthday","Ellis's birthday",'Halloween','Christmas'])
  for(const [iso,expected] of Object.entries({
    '2025-10-14':undefined,'2025-10-15':'Halloween','2026-10-31':'Halloween',
    '2026-11-01':undefined,'2026-02-14':undefined,'2024-12-01':'Christmas',
    '2026-12-25':'Christmas','2026-12-31':'Christmas','2027-01-01':undefined
  })) assert.equal(resolveScene('Automatic',iso)?.name,expected)
  assert.equal(resolveScene('Original','2026-12-25'),undefined)
  assert.equal(resolveScene('Halloween','2026-12-25').name,'Halloween')
})

test('Thanksgiving week can reach December',()=>{
  const week={rule:'thanksgivingWeek'}
  for(const date of ['2024-11-25','2024-11-28','2024-12-01','2026-11-23','2026-11-29'])assert.ok(matches(week,date))
  for(const date of ['2024-11-24','2024-12-02','2026-11-30'])assert.ok(!matches(week,date))
})

test('unset dates, personal lead time across year and priority independent of order',()=>{
  const range={start:'12-15',end:'01-05'}
  const entries=[{...range,name:'A',priority:'season',asset:'a'},
    {...range,name:'B',priority:'holiday',asset:'b'},
    {name:'C',priority:'personal',date:null,daysBefore:2,asset:'c'}]
  const pick=iso=>resolveScene('Automatic',iso,entries)?.name
  assert.equal(pick('2026-12-31'),'B')
  entries[2].date='01-02'
  assert.equal(pick('2026-12-30'),'B')
  assert.equal(pick('2026-12-31'),'C')
  assert.equal(pick('2027-01-02'),'C')
  entries[1].asset=undefined
  assert.equal(pick('2027-01-03'),'A')
})
test('Eastern midnight including both daylight saving transitions',()=>{
  for(const [iso,midnight] of [['2026-03-08','2026-03-09T04:00Z'],['2026-11-01','2026-11-02T05:00Z'],['2026-12-31','2027-01-01T05:00Z']]){
    assert.equal(nextMidnight(iso),Date.parse(midnight))
    assert.equal(today(new Date(nextMidnight(iso)-1)),iso)
    assert.notEqual(today(new Date(nextMidnight(iso))),iso)
  }
})

test('site clocks handle fractional offsets and different local dates',()=>{
  const clock = siteClock('Asia/Kathmandu')
  assert.equal(clock.nextMidnight('2026-12-24'),Date.parse('2026-12-24T18:15Z'))
  assert.equal(clock.today(new Date('2026-12-24T19:00Z')),'2026-12-25')
})

test('second home starts independently without readings or inherited events',()=>{
  const park = loadSite('park-ave',null)
  const other = loadSite('ferguson',null)
  assert.notEqual(park.assets,other.assets)
  assert.notEqual(park.port,other.port)
  assert.equal(other.readings,null)
  assert.equal(other.display.readingsLabel,null)
  assert.equal(other.display.model,'ferguson.glb')
  assert.ok(other.source.endsWith('8113_V22_Birthday_Porch.blend'))
  assert.deepEqual(Object.keys(other.display.views),['Front lawn','Porch','Backyard','Deck','Solar','Lake','Above'])
  assert.equal(other.display.fixtures,undefined)
  const schedule = other.display.calendar
  assert.equal(resolve('Automatic','2026-12-25',schedule),undefined)
  assert.equal(resolve('Christmas','2026-12-25',schedule)?.name,'Christmas')
  assert.equal(resolve('Automatic','2026-10-21',schedule)?.name,'Halloween')
  assert.equal(resolve('Automatic','2026-01-12',schedule),undefined)
  assert.ok(!schedule.some(entry=>entry.person))
  assert.equal(resolve('Birthday','2026-10-21',schedule),undefined)
  const personal = {name:'Personal event',priority:'personal',asset:'birthday.glb',date:'10-21'}
  assert.equal(resolve('Automatic','2026-10-21',[...schedule,personal])?.name,personal.name)
  assert.throws(()=>loadSite('missing-site'))
  assert.throws(()=>loadSite('../park-ave'))
})

test('a private schedule replaces only the selected home calendar',async()=>{
  const {mkdtempSync,mkdirSync,writeFileSync,rmSync} = await import('node:fs')
  const {tmpdir} = await import('node:os')
  const root = mkdtempSync(tmpdir()+'/twin-calendar-')
  try {
    mkdirSync(root+'/ferguson')
    const event = {name:'Example', priority:'personal', date:'12-25', asset:'example.glb'}
    writeFileSync(root+'/ferguson/scenes.json',JSON.stringify([event]))
    const pick = id => resolve('Automatic','2026-12-25',loadSite(id,root).display.calendar)
    assert.deepEqual(pick('ferguson'),event)
    assert.equal(pick('park-ave').name,'Christmas')
  } finally {
    rmSync(root,{recursive:true})
  }
})

import {sunAt} from '../src/sun.ts'
test('Kent sun agrees with both calibrated noon studies',()=>{
  const {solar}=loadSite('park-ave',null).display
  for(const [stamp,elevation] of [['2026-06-21T16:00Z',64.6],['2026-12-21T17:00Z',25.2]]){
    assert.ok(Math.abs(sunAt(new Date(stamp),solar).elevation-elevation)<.2)
  }
})
test('one birthday GLB with independent manual previews, no assumed age or dates',()=>{
  for(const name of ['Birthday',"Remy's birthday","Ellis's birthday"]){
    const event=resolveScene(name,'2026-01-01')
    assert.equal(event.asset,'birthday.glb')
    assert.equal(event.date,null)
    assert.equal(event.age,undefined)
  }
})
