import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {guestModel,guestSite} from './guest.mjs'
import {tourServer} from './tours.mjs'

test('guest profiles have no personal event, fixture or live feed',()=>{
  for(const id of ['park-ave','ferguson']){
    const site=guestSite(id)
    assert.equal(site.guest,true)
    assert.deepEqual(site.calendar.map(x=>x.name),id==='park-ave'?['Halloween','Christmas','Birthday']:['Halloween','Christmas'])
    if(id==='park-ave')assert.equal(site.calendar.at(-1).date,null)
    assert.ok(!site.fixtures&&!site.readingsLabel&&!site.readings)
    assert.ok(Number.isInteger(site.solar.latitude)&&Number.isInteger(site.solar.longitude))
  }
  assert.throws(()=>guestSite('../private'))
})

test('guest GLB strips location, object labels and fixture info and keeps render tags and binary chunk',()=>{
  const doc={nodes:[{name:'Private',extras:{twin_id:'abc',fixture_id:'hidden',ground:true}}],scenes:[{extras:{latitude:41.25,longitude:-81.22}}]}
  const header=Buffer.alloc(20),json=Buffer.from(JSON.stringify(doc)),binary=Buffer.from([1,2,3,4])
  header.write('glTF')
  header.write('JSON',16)
  header.writeUInt32LE(json.length,12)
  const out=guestModel(Buffer.concat([header,json,binary]))
  const end=20+out.readUInt32LE(12)
  assert.deepEqual(JSON.parse(out.toString('utf8',20,end)),{nodes:[{extras:{twin_id:'abc',ground:true}}],scenes:[{extras:{}}]})
  assert.deepEqual(out.subarray(end),binary)
  assert.equal(out.readUInt32LE(8),out.length)
})

test('each tour serves its own exact file list only, expires and forbids caching',async t=>{
  for(const expires of [Infinity,0]){
    const server=tourServer(new Map([['one',new Map([['index.html',Buffer.from('first')]])],['two',new Map([['house.glb',Buffer.from('second')]])]]),expires)
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    t.after(()=>server.close())
    const get=path=>fetch('http://127.0.0.1:'+server.address().port+path)
    for(const path of ['/','/wrong/','/one/readings','/one/house.glb','/one/.local/sensors.json','/two/','/two/src/main.tsx']){
      assert.equal((await get(path)).status,404)
    }
    const r=await get('/one/')
    assert.equal(r.status,expires?200:404)
    assert.match(r.headers.get('cache-control'),/no-store/)
    assert.equal(await r.text(),expires?'first':'')
    assert.equal(await (await get('/two/house.glb')).text(),expires?'second':'')
  }
})

test('guest address labels and automatic Christmas are property-specific',async()=>{
  const {resolveScene}=await import('../src/calendar.ts')
  const park=guestSite('park-ave'),lake=guestSite('ferguson')
  assert.equal(park.title,'447 Park Ave')
  assert.equal(lake.title,'8113 Ferguson Rd')
  assert.equal(resolveScene('Automatic','2026-12-20',park.calendar)?.name,'Christmas')
  assert.equal(resolveScene('Automatic','2026-12-20',lake.calendar),undefined)
  assert.equal(resolveScene('Christmas','2026-12-20',lake.calendar)?.asset,'christmas.glb')
  assert.equal(resolveScene('Automatic','2026-10-31',lake.calendar)?.name,'Halloween')
})
