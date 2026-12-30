import {test} from 'node:test'
import assert from 'node:assert/strict'
import {activity,friendlyTime,localDay} from '../src/activities.ts'
import {outfit} from '../src/outfit.ts'
import {lunar} from '../src/lunar.ts'
import {ohioDaylight} from '../src/sun.ts'
import facts from '../src/dateFacts.json' with {type:'json'}
import discoveries from '../src/discoveries.json' with {type:'json'}
import riddles from '../src/riddles.json' with {type:'json'}
import {comfort,humidityBand} from './nexus/comfort.mjs'
import {familyContext} from './family-context.mjs'

test('activity words are distinct from name fragments and community notices',()=>{
 assert.equal(activity('Tipton family dinner'),'Meal')
 assert.equal(activity('Tipton'),'Event')
 assert.equal(activity('Singing lesson'),'Music')
 assert.equal(activity('PTO meeting'),'School')
 assert.equal(activity('Gymnastics at school'),'Gymnastics')
 assert.equal(activity('School closure',true),'School')
 assert.equal(activity('Community listing',true),'Notice')
 assert.equal(activity('Breakfast with the booking team'),'Meal')
})
test('short times and routine dates use Eastern midnight and absolute elapsed time',()=>{
 const at=Date.parse('2026-12-29T04:45Z')
 assert.equal(localDay.format(at),'2026-12-28')
 assert.equal(localDay.format(at+900000),'2026-12-29')
 assert.equal(friendlyTime(at+900000,at),'In 15 min')
 assert.equal(friendlyTime(at+7200000,at),'')
})
test('dressing uses reported conditions and tolerates absent temperatures',()=>{
 assert.deepEqual(outfit([]),[])
 assert.deepEqual(outfit([{tempF:28,condition:'snowy'}]),['Winter coat','Gloves','Warm boots'])
 assert.deepEqual(outfit([{precipPct:60}]),['Rain gear'])
 assert.deepEqual(outfit([{tempF:60,windMph:22}]),['Sweater','Windbreaker'])
})
test('all 366 dates have local facts and the quarter times match USNO',()=>{
 assert.equal(Object.keys(facts).length,366)
 for(let i=0;i<366;i++){
   const d=new Date(Date.UTC(2024,0,1+i)).toISOString().slice(5,10)
   assert.ok(facts[d][0]<2025)
 }
 const full=lunar(Date.parse('2026-12-24T01:28Z'))
 assert.equal(full.lit,100)
 assert.equal(full.nextName,'Last quarter')
 assert.equal(full.next,Date.parse('2026-12-30T18:59Z'))
 assert.equal(lunar(Date.parse('2026-01-18T19:52Z')).index,0)
 assert.equal(lunar(Date.parse('2040-01-01')),null)
 const site={latitude:41.15,longitude:-81.36,bearing:0}
 assert.ok(ohioDaylight('2026-06-21',site)>890)
 assert.ok(ohioDaylight('2026-12-21',site)<565)
})
test('every almanac story has a discovery and each daily riddle has a hidden answer',()=>{
 const used=new Set()
 for(const [day,[year,story,topic]] of Object.entries(facts)){
   assert.ok(Number.isInteger(year)&&story.length>90,day)
   assert.ok(discoveries[topic]?.every(part=>part.trim()),day)
   used.add(topic)
 }
 assert.equal(used.size,Object.keys(discoveries).length)
 assert.equal(new Set(riddles.map(([q])=>q)).size,riddles.length)
 assert.ok(riddles.length>=31&&riddles.every(([q,a])=>q.endsWith('?')&&a.trim()))
 assert.doesNotMatch(facts['02-14'][1],/STS-133/)
})
test('comfort preferences are inclusive, anonymous in the model and skip invalid readings',()=>{
 const readings=[null,-1,0,39.9,40,50,50.1,100,101,NaN]
 assert.deepEqual(readings.map(humidityBand),[undefined,undefined,'below','below','within','within','above','above',undefined,undefined])
 const rooms=readings.map((value,i)=>({room:'Private'+i,label:'Humidity',unit:'%',value}))
 const data=familyContext({rooms,rows:[]},null,[],Date.now())
 assert.deepEqual(data.humidityPreference,{percent:[40,50],below:2,above:2})
 assert.ok(!JSON.stringify(data).includes('Private'))
 assert.deepEqual(comfort(rooms.map(r=>({rh:r.value,name:r.room}))).advice.map(a=>a.names),[['Private2','Private3'],['Private6','Private7']])
})
