import {useLayoutEffect,useMemo,useRef} from 'react'
import {useFrame,useThree} from '@react-three/fiber'
import {BufferGeometry,Float32BufferAttribute,LineSegments,Points,ShaderMaterial,Vector2,Vector3} from 'three'
import {blend,clear,fields,targetWeather,type Observation,type Settings} from './weather'
import type {Environment} from './season'
import {reduced} from './sky'

// One depth-tested draw per active type. Wrap in world space so orbiting never drags the rain.
function particles(snow:boolean){
  const count=snow?15400:19600
  const positions=[],ends=[]
  for(let i=0;i<count;i++){
    const seed=[Math.random(),Math.random(),Math.random()]
    positions.push(...seed);ends.push(0)
    if(!snow){positions.push(...seed);ends.push(1)}
  }
  const geo=new BufferGeometry()
  geo.setAttribute('position',new Float32BufferAttribute(positions,3))
  geo.setAttribute('tip',new Float32BufferAttribute(ends,1))
  const u={travel:{value:new Vector3()},velocity:{value:new Vector2()},amount:{value:0},time:{value:0},night:{value:0},pixels:{value:1}}
  const mat=new ShaderMaterial({
    uniforms:u,transparent:true,depthWrite:false,
    vertexShader:`
      attribute float tip;
      uniform vec3 travel;
      uniform vec2 velocity;
      uniform float time,pixels,amount;
      varying float opacity;
      void main(){
        float seed=fract(position.x*71.+position.y*131.);
        vec3 box=vec3(38.,32.,38.);
        vec3 p=position*box+travel;
        ${snow?`
        p.x+=.32*sin(time*1.7+seed*67.);
        p.z+=.21*cos(time*.94+seed*51.);
        p.y+=.45*sin(time*1.31+seed*38.);`:''}
        vec3 rel=mod(p-cameraPosition+box*.5,box)-box*.5;
        float d=length(rel);
        opacity=(1.-smoothstep(10.,16.,d))*smoothstep(.65,2.3,d)*smoothstep(0.,.14,amount);
        ${snow?`
        opacity*=.47+.49*seed;
        gl_PointSize=clamp((16.+seed*24.)*pixels/max(1.,d),1.,9.*pixels);`:`
        rel+=vec3(velocity.x,-14.,velocity.y)*tip*(.008+.013*seed);
        opacity*=(.21+.31*seed)*mix(1.,.25,tip);`}
        gl_Position=projectionMatrix*viewMatrix*vec4(rel+cameraPosition,1.);
      }`,
    fragmentShader:`
      uniform float night;
      varying float opacity;
      void main(){
        float alpha=opacity;
        ${snow?'alpha*=1.-smoothstep(.14,.5,length(gl_PointCoord-.5));':''}
        gl_FragColor=vec4(mix(vec3(.94,.98,1.),vec3(.62,.73,.9),night),alpha);
      }`
  })
  const mesh=snow?new Points(geo,mat):new LineSegments(geo,mat)
  mesh.frustumCulled=false
  mesh.renderOrder=15
  mesh.visible=false
  return {mesh,dispose(){geo.dispose();mat.dispose()},
    step(intensity:number,dx:number,dz:number,dt:number,time:number,dark:number,dpr:number){
      mesh.visible=intensity>.001
      if(!mesh.visible)return
      geo.setDrawRange(0,Math.ceil(count*intensity)*(snow?1:2))
      u.velocity.value.set(dx,dz).multiplyScalar(snow?.4:.68)
      const p=u.travel.value
      p.x=(p.x+u.velocity.value.x*dt)%38
      p.y=(p.y-(snow?1.37:14)*dt)%32
      p.z=(p.z+u.velocity.value.y*dt)%38
      u.time.value=time;u.night.value=dark;u.pixels.value=dpr;u.amount.value=intensity
    }}
}

// Keep the underlying weather independent while the holiday fades in and out.
function useWeatherTransition(settings:Settings|undefined,live?:Observation){
  const {invalidate}=useThree()
  const current=useRef({...clear})
  const move=useRef({from:clear,to:clear,start:0,duration:0,enabled:!!settings})
  useLayoutEffect(()=>{
    const previous=move.current
    if(!settings){previous.enabled=false;return}
    const to=targetWeather(settings,live)
    if(previous.enabled&&fields.every(k=>to[k]===previous.to[k])&&previous.duration===settings.seconds*1000)return
    const duration=settings.seconds*1000
    move.current={from:{...current.current},to,start:performance.now()-(previous.enabled?0:duration),duration,enabled:true}
    invalidate()
  },[settings,live,invalidate])
  useFrame(()=>{
    if(!move.current.enabled)return
    const {from,to,start,duration}=move.current
    const t=duration?Math.min(1,(performance.now()-start)/duration):1
    if(t<1)invalidate()
    blend(current.current,from,to,t)
  },-2.6)
  return current
}

type Props={settings:Settings,holiday?:Settings,live?:Observation,env:Environment,bearing:number}
export function Precipitation({settings,holiday,live,env,bearing}:Props){
  const {current:w,uniforms}=env.air
  const {invalidate,gl}=useThree()
  const [rain,snow]=useMemo(()=>[particles(false),particles(true)],[])
  const baseWeather=useWeatherTransition(settings,live)
  const festiveWeather=useWeatherTransition(holiday,live)
  const time=useRef(0)
  const wake=useRef<number>(0)
  useLayoutEffect(()=>()=>{clearTimeout(wake.current);rain.dispose();snow.dispose()},[rain,snow])
  useFrame((_,dt)=>{
    const base=baseWeather.current
    if(holiday)blend(w,base,festiveWeather.current,env.progress)
    else Object.assign(w,base)
    const animate=!reduced.matches
    const elapsed=animate?Math.min(dt,.065):0
    time.current+=elapsed
    const angle=(w.direction-bearing)*Math.PI/180
    const dx=-Math.cos(angle)*w.wind*.44704,dz=-Math.sin(angle)*w.wind*.44704
    uniforms.breeze.value.set(animate?dx:0,animate?dz:0,time.current,env.dark)
    uniforms.ripple.value.x+=dx*elapsed*.082
    uniforms.ripple.value.y+=dz*elapsed*.082
  },-2.5)
  useFrame((_,dt)=>{
    // Use the same frame's scene progress, including reduced-motion jumps.
    if(holiday)blend(w,baseWeather.current,festiveWeather.current,env.progress)
    const {snow:snowfall,cover,rain:rainfall}=w
    uniforms.coating.value.set(cover/100,rainfall/100)
    const animate=!reduced.matches
    const elapsed=animate?Math.min(dt,.065):0
    const {x:dx,y:dz}=uniforms.breeze.value
    rain.step(rainfall/100,dx,dz,elapsed,time.current,env.dark,gl.getPixelRatio())
    snow.step(snowfall/100,dx,dz,elapsed,time.current,env.dark,gl.getPixelRatio())
    clearTimeout(wake.current)
    if(animate&&(rainfall||snowfall))invalidate()
    else if(animate&&w.wind)wake.current=window.setTimeout(()=>invalidate(),35)
  },-.5)
  return <><primitive object={rain.mesh}/><primitive object={snow.mesh}/></>
}
