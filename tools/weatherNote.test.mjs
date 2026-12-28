import {test} from 'node:test'
import assert from 'node:assert/strict'
import {note} from '../src/weatherNote.ts'
const morning=Date.parse('2026-06-21T12:00Z')
const afternoon=Date.parse('2026-06-21T19:00Z')
test('weather line prioritizes timed rain over sunshine and distinguishes tomorrow',()=>{
  assert.match(note([{at:afternoon,condition:'rainy'}],'sunny',morning),/possible around 3 PM/)
  assert.match(note([{at:afternoon+86400000,condition:'rainy'}],'cloudy',morning),/tomorrow/)
  assert.match(note([],'rainy',morning),/Rain now/)
})
test('sun reminder without fabricated UV, missing forecast stays explicit',()=>{
  assert.match(note([{at:afternoon,condition:'sunny'}],'sunny',morning),/sunscreen/)
  assert.match(note([],'cloudy',morning),/unavailable/)
  assert.match(note([{at:afternoon,tempF:60}],'cloudy',morning),/unavailable/)
})
