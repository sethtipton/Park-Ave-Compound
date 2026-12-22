import {test} from 'node:test'
import assert from 'node:assert/strict'
import {observation} from './feed.mjs'
import {defaults,clear,presets,blend,targetWeather,christmasWeather,restore} from '../src/weather.ts'

test('only current HA condition and known attributes cross the feed',()=>{
  assert.equal(observation({s:'unavailable'}),undefined)
  assert.equal(observation({s:'unknown'}),undefined)
  assert.deepEqual(observation({s:'sunny',a:{wind_bearing:360,wind_speed:0,wind_speed_unit:'mph',cloud_coverage:0,private:'x'}}),
    {condition:'sunny',direction:0,wind:0,cloud:0})
  assert.deepEqual(observation({s:'rainy',a:{wind_bearing:'WNW',wind_speed:16.09344,wind_speed_unit:'km/h',cloud_coverage:95}}),
    {condition:'rainy',direction:292.5,wind:10,cloud:95})
  assert.deepEqual(observation({s:'snowy',a:{wind_speed_unit:'?',wind_speed:23,wind_bearing:'?',cloud_coverage:-1}}),{condition:'snowy'})
})
test('weather modes are independent and no live snow depth is inferred',()=>{
  const live={condition:'snowy',wind:0,direction:90,cloud:41}
  assert.deepEqual(targetWeather(defaults),clear)
  assert.deepEqual(targetWeather(defaults,live),{...presets.Snow,wind:0,direction:90,cloud:41,cover:0})
  const manual={...defaults,mode:'Manual',manual:presets.Rain}
  assert.equal(targetWeather(manual),presets.Rain)
  assert.equal(targetWeather(manual,live),presets.Rain)
  assert.equal(targetWeather({...manual,mode:'Disabled'},live),clear)
})
test('cross north along the shortest arc and reverse from the rendered state',()=>{
  const a={...presets.Snow,direction:350},b={...presets.Rain,direction:10}
  const now={}
  blend(now,a,b,.5)
  assert.equal(now.direction,0)
  assert.equal(now.rain,b.rain/2)
  assert.equal(now.snow,a.snow/2)
  const start={...now}
  blend(now,start,a,0)
  assert.deepEqual(now,start)
  blend(now,start,a,1)
  assert.deepEqual(now,a)
})
test('settings tolerate missing storage or out-of-range data',()=>{
  assert.deepEqual(restore('absent'),defaults)
  const saved={...defaults,manual:{...clear,wind:61}}
  globalThis.localStorage={getItem:()=>JSON.stringify(saved)}
  try{
    assert.deepEqual(restore('bad'),defaults)
    saved.manual.wind=55
    assert.deepEqual(restore('good'),saved)
  }finally{delete globalThis.localStorage}
})

test('Christmas seeds editable snow without changing normal weather',()=>{
  for(const mode of ['Automatic','Disabled']){
    const winter=christmasWeather({...defaults,mode})
    assert.deepEqual(winter,{mode:'Manual',seconds:3,manual:{...clear,snow:36,cover:58}})
    winter.manual.snow=winter.manual.cover=0
    assert.deepEqual(targetWeather(winter),clear)
  }
  const saved={mode:'Manual',seconds:2,manual:{...presets.Rain,snow:75,cover:88}}
  const original=structuredClone(saved)
  assert.deepEqual(christmasWeather(saved),{...original,manual:{...original.manual,rain:0}})
  assert.deepEqual(saved,original)
  const live=christmasWeather(defaults,{condition:'rainy',wind:9})
  assert.equal(live.manual.wind,9)
  assert.equal(live.manual.rain,0)
})
