import {CatmullRomCurve3, MathUtils, Vector3} from 'three'

const shortest=(angle:number)=>Math.atan2(Math.sin(angle),Math.cos(angle))
const yaw=(v:Vector3)=>Math.atan2(v.x,v.z)
const radius=(v:Vector3)=>Math.hypot(v.x,v.z)
const pitch=(v:Vector3)=>Math.atan2(v.y,radius(v))
const mix=MathUtils.lerp

// Travel around the subject instead of cutting a straight path through its walls.
// Lake looks away from the property, so its heading turns independently of travel.
export function planFlight(position:Vector3,focus:Vector3,end:Vector3,aim:Vector3) {
  const start=position.clone(),target=focus.clone()
  const a=start.clone().sub(target), b=end.clone().sub(aim)
  const turn=shortest(yaw(b)-yaw(a))
  const distance=start.distanceTo(end)
  // The local site origin is inside the house. A view facing away from it
  // (e.g. the deck looking out to the lake) cannot orbit the same focus.
  const outward=start.x*a.x+start.z*a.z<0 || end.x*b.x+end.z*b.z<0
  const sweep=Math.sin(turn/2)**2
  const lift=outward?Math.min(26,distance*1.15):sweep*23
  const duration=MathUtils.clamp(.95+distance*.018+Math.abs(turn)*.54,1.15,3.65)
  const direction=new Vector3()
  return {duration,sample(progress:number){
    if(progress>=1){position.copy(end);focus.copy(aim);return}
    const t=MathUtils.smootherstep(progress,0,1)
    const rise=4*t*(1-t)*lift
    const heading=yaw(a)+turn*t
    focus.lerpVectors(target,aim,t)
    if(outward){
      position.lerpVectors(start,end,t)
      position.y+=rise
      const tilt=mix(pitch(a),pitch(b),t)
      const angle=mix(tilt,1.16,4*t*(1-t)*Math.min(1,distance/22))
      direction.setFromSphericalCoords(mix(a.length(),b.length(),t),Math.PI/2-angle,heading)
      focus.copy(position).sub(direction)
    }else{
      const r=mix(radius(a),radius(b),t)
      position.set(focus.x+r*Math.sin(heading),mix(start.y,end.y,t)+rise,focus.z+r*Math.cos(heading))
    }
  }}
}

// Ferguson in GLB metres. Each beat pairs a camera position with a look-at
// point. Lift over the trees on both sides and keep the deck approach in the clearing.
const beats=[
  [3,2.5,29, 0,3.1,3],
  [-4,2.9,21, -6,2,6],
  [-6,2.2,15, -8,1.8,7],
  [-2,1.9,15, 0,1.7,5],
  [6,4,19, 4,2.4,5],
  [15,13,21, 3,2,2],
  [29,25,10, 0,1,-2],
  [31,27,-10, 2,0,-6],
  [23,21,-28, 8,-1,-10],
  [16,10,-33, 13,-2,-15],
  [13,3,-30, 14,-2,-16],
  [5,4,-31, 3,1,-5],
  [-2,2.6,-31, -1,1.65,-4],
  [-5,4,-21, -6,1,-6],
  [-4,4,-16, -6,1,-6],
  [-3,14,-19, -5,1,-5],
  [-7,32,-24, -3,0,-4],
  [-24,45,-14, 0,0,-3],
  [-27,58,8, 0,0,-4],
  [-2,73,22, 0,-1.4,0],
  [6,43,34, 0,1,0],
  [7,16,32, 0,2,0],
]
const eyes=beats.map(p=>new Vector3().fromArray(p))
const aims=beats.map(p=>new Vector3().fromArray(p,3))
const route=new CatmullRomCurve3(eyes,true)
const gaze=new CatmullRomCurve3(aims,true)
export const tourSeconds=beats.length*8

export function planTour(position:Vector3,focus:Vector3){
  // Join near the current view, including after a manual orbit.
  const cost=(i:number)=>position.distanceToSquared(eyes[i])+.4*focus.distanceToSquared(aims[i])
  const start=eyes.reduce((best,_,i)=>cost(i)<cost(best)?i:best,0)
  const approach=planFlight(position,focus,eyes[start],aims[start])
  const join=cost(start)<.01?0:approach.duration*2.5
  return {duration:Infinity,sample(seconds:number){
    if(seconds<join){approach.sample(seconds/join);return}
    const t=seconds-join
    // Ease up to cruising speed once, then loop without stopping at the seam.
    const travel=t<2?t*t/4:t-1
    const u=(start/beats.length+travel/tourSeconds)%1
    route.getPoint(u,position)
    gaze.getPoint(u,focus)
  }}
}
