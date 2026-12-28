import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {windows,compare,overnight} from './nexus/overnight.mjs'

const h=3600000,at=Date.parse('2026-12-24T11:00Z'),week=windows(at)
const ids=['a','b','c']
function samples(diffs){
  return diffs.flatMap((d,i)=>Array.from({length:8},(_,j)=>{
    const t=week[i].start+j*h
    return [['a',t,70+d],['b',t,67],['c',t,73],['c',t+1,73]]
  }).flat())
}
test('only completed Eastern nights, including 7 and 9 hour transitions',()=>{
  assert.equal(week.at(-1).end,at)
  assert.equal(windows(at-1).at(-1).end,at-24*h)
  for(const [end,count] of [['2026-03-08T10:00Z',7],['2026-11-01T11:00Z',9]]){
    const n=windows(Date.parse(end)).at(-1)
    assert.equal(n.end,Date.parse(end))
    assert.equal(n.end-n.start,count*h)
  }
})
test('equal weighting, strict threshold and recurrence in at least 70% of complete nights',()=>{
  const result=compare(week,samples([5,4,6,7,6,-2]),ids)
  assert.equal(result.matches,5)
  assert.equal(result.complete,6)
  assert.equal(result.nights[0].reference,70)
  assert.equal(result.direction,'warmer')
  assert.equal(compare(week,samples([-5,-4,-6]),ids).direction,'cooler')
  for(const values of [[5,5],[3,3,3],[4,4,4,4,1,1]])assert.equal(compare(week,samples(values),ids).direction,null)
})
test('missing and flagged hours exclude entire nights, including partial readings',()=>{
  const data=samples([4,4,4])
  data.shift()
  data.push(['b',week[1].start+1,null])
  assert.equal(compare(week,data,ids).complete,1)
  assert.throws(()=>compare(week,data,['a','b','a']))
})
test('one cached report per mapping, refreshed hourly and cleared on failure at read time',async()=>{
  const db=new DatabaseSync(':memory:')
  const rooms=ids.map(name=>({name,metrics:{Temperature:name}}))
  const rule={room:'a',compareWith:['b','c']}
  let calls=0
  const load=async()=>{calls++;return samples([5,5,5])}
  await overnight(db,rooms,rule,at,load)
  await overnight(db,rooms,rule,at+1,load)
  assert.equal(calls,1)
  await overnight(db,rooms,rule,at+h,load)
  assert.equal(calls,2)
  await overnight(db,rooms,{room:'b',compareWith:['a','c']},at+h,load)
  assert.equal(calls,3)
  await assert.rejects(overnight(db,rooms,rule,at+2*h,async()=>{throw Error('offline')}))
  assert.equal(db.prepare('select count(*) n from overnight_report').get().n,1)
  db.close()
})
