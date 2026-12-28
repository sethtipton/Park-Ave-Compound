import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parkScheme} from '../src/parkDisplay.ts'

const noon=new Date('2026-06-21T16:00:00Z')
const midnight=new Date('2026-06-21T04:00:00Z')
const solar={latitude:41,longitude:-81,bearing:22}

test('447 manual lighting overrides HA, Auto follows the sun with an offline fallback',()=>{
  assert.equal(parkScheme('Day',true,solar,midnight),'light')
  for(const mode of ['Dusk','Night'])assert.equal(parkScheme(mode,false,solar,noon),'dark')
  assert.equal(parkScheme('Auto',true,solar,noon),'dark')
  assert.equal(parkScheme('Auto',false,solar,midnight),'light')
  assert.equal(parkScheme('Auto',undefined,solar,noon),'light')
  assert.equal(parkScheme('Auto',undefined,solar,midnight),'dark')
})
