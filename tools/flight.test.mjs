import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Vector3} from 'three'
import {planFlight,planTour,tourSeconds,planParkTour,parkTourSeconds} from '../src/flight.ts'

const eye=v=>new Vector3(v.x,v.y??v.grade+6*.3048,v.z)
const focus=v=>new Vector3(v.aimX,v.aimY,v.aimZ)
for(const site of ['park-ave','ferguson']){
  const {views}=JSON.parse(readFileSync('profiles/'+site+'/site.json','utf8'))
  test(site+' camera paths ease into exact presets in both directions',()=>{
    for(const from of Object.values(views))for(const to of Object.values(views)){
      if(from===to)continue
      const pos=eye(from),aim=focus(from)
      const path=planFlight(pos,aim,eye(to),focus(to))
      path.sample(.001)
      assert.ok(pos.distanceTo(eye(from))<.001)
      assert.ok(aim.distanceTo(focus(from))<.001)
      for(let i=1;i<=100;i++){
        path.sample(i/100)
        assert.ok(pos.distanceTo(aim)>.5)
        assert.ok(pos.y>1)
      }
      assert.deepEqual(pos,eye(to))
      assert.deepEqual(aim,focus(to))
    }
  })
}
test('interrupted flight starts at the current pose and clears the roof',()=>{
  const eye=new Vector3(-30,2,5),aim=new Vector3(-12,3.65,-.85)
  planFlight(eye,aim,new Vector3(17,2,5),new Vector3(1,3.65,-1.15)).sample(.5)
  assert.ok(eye.y>16)
  const start=eye.clone(),target=aim.clone()
  planFlight(eye,aim,new Vector3(-41,30,20),new Vector3(-5,2,-1.5)).sample(0)
  assert.ok(eye.distanceTo(start)<1e-8 && aim.distanceTo(target)<1e-8)
})

test('Ferguson tour follows a continuous loop at a gentle angular speed',()=>{
  const {views}=JSON.parse(readFileSync('profiles/ferguson/site.json','utf8'))
  const first=views['Front lawn'],pos=eye(first),aim=focus(first)
  const tour=planTour(pos,aim)
  const last=aim.clone().sub(pos)
  let highest=0
  for(let i=0;i<=(tourSeconds+2)*10;i++){
    tour.sample(i/10)
    const heading=aim.clone().sub(pos)
    assert.ok(last.angleTo(heading)<Math.PI/300)
    assert.ok(pos.y>1 && heading.length()>5)
    highest=Math.max(highest,pos.y)
    last.copy(heading)
  }
  assert.ok(highest>=views.Above.y)
  tour.sample(2)
  const a=pos.clone(),b=aim.clone()
  tour.sample(2+tourSeconds)
  assert.ok(pos.distanceTo(a)<1e-6 && aim.distanceTo(b)<1e-6)
  for(const point of Object.values(views)){
    const start=eye(point),target=focus(point)
    planTour(start,target).sample(0)
    assert.ok(start.distanceTo(eye(point))<1e-6 && target.distanceTo(focus(point))<1e-6)
  }
})

test('447 Ambient pans through the three presets at the original speed and loops smoothly',()=>{
  const {views}=JSON.parse(readFileSync('profiles/park-ave/site.json','utf8'))
  const sample=planParkTour(views)
  for(const [name,t] of [['Front yard',30],['Back yard',100],['Overview',170],['Front yard',parkTourSeconds+30]]){
    const preset=views[name]
    const {position,focus:aim}=sample(t)
    assert.ok(position.distanceTo(eye(preset))<1e-8)
    assert.ok(aim.distanceTo(focus(preset))<1e-8)
    const before=sample(t+parkTourSeconds-30).position.clone().sub(aim)
    const after=sample(t+30).position.clone().sub(aim)
    before.y=after.y=0
    assert.ok(Math.abs(before.angleTo(after)*180/Math.PI-5)<1e-8)
  }
  const last=sample(0).position.clone()
  for(let frame=1;frame<=parkTourSeconds*20;frame++){
    const {position,focus}=sample(frame/20)
    assert.ok(position.distanceTo(last)<.85)
    assert.ok(position.distanceTo(focus)>10)
    assert.ok(position.y>1.9)
    last.copy(position)
  }
})
