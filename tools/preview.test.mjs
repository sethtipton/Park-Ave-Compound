import test from 'node:test'
import assert from 'node:assert/strict'
import {day,withoutEV,waterToDate,capacity,evCapacity,rooms,gallons} from '../src/fergusonPreview.ts'
test('Ferguson sample balances solar, storage, EV and household demand for every hour',()=>{
  assert.equal(day.length,24)
  let stored=2.7,car=31
  for(const d of day){
    assert.ok(Math.abs(d.solar-d.grid-d.use-d.battery)<1e-6)
    assert.ok(d.use>=d.ev && d.stored>=2.69 && d.stored<=capacity && d.car<=evCapacity)
    stored+=d.battery;car+=d.ev
    assert.equal(d.stored,stored)
    assert.equal(d.car,car)
  }
  for(const key of ['battery','grid']){
    assert.ok(day.some(d=>d[key]>0)&&day.some(d=>d[key]<0))
  }
  assert.equal(gallons.length,24)
  assert.ok(gallons.every(n=>n>=0))
  assert.equal(rooms.length,4)
  assert.ok(rooms.every(r=>r.humidity>0&&r.humidity<=100))
})

test('Disabling sample charging preserves household load and recalculates stored energy',()=>{
  assert.equal(withoutEV.length,24)
  let stored=2.7
  for(const [hour,d] of withoutEV.entries()){
    assert.equal(d.ev,0)
    assert.equal(d.car,31)
    assert.ok(Math.abs(d.use+day[hour].ev-day[hour].use)<1e-6)
    assert.ok(Math.abs(d.solar-d.grid-d.use-d.battery)<1e-6)
    stored+=d.battery
    assert.equal(d.stored,stored)
    assert.ok(stored<=capacity && stored>=2.69)
  }
  assert.ok(withoutEV[12].stored>day[12].stored)
  assert.ok(withoutEV[23].grid>day[23].grid)
})

test('Water summary includes each selected hour exactly once',()=>{
  assert.equal(waterToDate.length,24)
  for(const [hour,volume] of gallons.entries()){
    assert.equal(waterToDate[hour]-(waterToDate[hour-1]??0),volume)
  }
})
