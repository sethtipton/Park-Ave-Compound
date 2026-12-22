import {useLayoutEffect, useMemo, useRef} from 'react'
import {useFrame,useThree} from '@react-three/fiber'
import {BackSide,Color,DirectionalLight,Fog,HemisphereLight,MathUtils,ShaderMaterial,Vector3} from 'three'
import type {Environment} from './season'
import {sunAt,type Solar} from './sun'

export const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const smooth = MathUtils.smoothstep
function target(mode:string,solar?:Solar) {
  if(mode==='Auto' && solar) return sunAt(new Date(),solar)
  if(mode==='Dusk')return {elevation:-2,angle:(272-(solar?.bearing??0))*Math.PI/180}
  const dark=mode==='Night'
  return {elevation:dark?-14:50,angle:((dark?278:(solar?.previewBearing??195))-(solar?.bearing??0))*Math.PI/180}
}

export function Sky({mode,solar,environment}:{mode:string,solar?:Solar,environment:Environment}) {
  const haze=useRef<Fog>(null!)
  const sun=useRef<DirectionalLight>(null!)
  const fill=useRef<HemisphereLight>(null!)
  const {gl,invalidate}=useThree()
  const lastSun=useMemo(()=>new Vector3(),[])
  useLayoutEffect(()=>{
    const previous=gl.shadowMap.autoUpdate
    gl.shadowMap.autoUpdate=false
    gl.shadowMap.needsUpdate=true
    return ()=>{gl.shadowMap.autoUpdate=previous}
  },[gl])
  const current=useRef(target(mode,solar))
  const move=useRef({from:current.current,to:current.current,start:0,duration:0})
  const sky=useRef<ShaderMaterial>(null!)
  const initial=useMemo(()=>({top:{value:new Color()},rim:{value:new Color()},dir:{value:new Vector3()},strength:{value:0},cloud:{value:0},mist:{value:0},skyLight:{value:0},drift:{value:new Vector3()}}),[])
  useLayoutEffect(()=>{
    function update(){
      const to=target(mode,solar), from={...current.current}
      to.angle=from.angle+Math.atan2(Math.sin(to.angle-from.angle),Math.cos(to.angle-from.angle))
      move.current={from,to,start:performance.now(),duration:reduced.matches?0:Math.min(6500,Math.max(Math.abs(to.angle-from.angle)*1650,Math.abs(to.elevation-from.elevation)*115))}
      invalidate()
    }
    update()
    if(mode!=='Auto')return
    const timer=setInterval(update,30000)
    document.addEventListener('visibilitychange',update)
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',update)}
  },[mode,solar,invalidate])
  useFrame(({camera},dt)=>{
    // Fiber copies uniform descriptors on mount. Update the shader's own scalar slots.
    const u=sky.current.uniforms as typeof initial
    const w=environment.air.current
    const wind=environment.air.uniforms.breeze.value
    const overcast=u.cloud.value=w.cloud/100
    const mist=u.mist.value=w.fog/100
    u.drift.value.x-=wind.x*Math.min(.06,dt)*.003
    u.drift.value.z-=wind.y*Math.min(.06,dt)*.003
    const {from,to,start,duration}=move.current
    const t=duration?smooth(performance.now()-start,0,duration):1
    if(t<1)invalidate()
    const a=MathUtils.lerp(from.angle,to.angle,t)
    // Interpolate in a compressed altitude range to linger at the horizon.
    const e=10*Math.sinh(MathUtils.lerp(Math.asinh(from.elevation/10),Math.asinh(to.elevation/10),t))
    current.current={angle:a,elevation:e}
    const dark=environment.dark=1-smooth(e,-10,9)
    environment.air.uniforms.breeze.value.w=dark
    u.skyLight.value=1.-dark
    const warmth=smooth(e,-9,1)*(1-smooth(e,1,22))
    const pitch=e*Math.PI/180
    u.dir.value.set(Math.cos(a)*Math.cos(pitch),Math.sin(pitch),Math.sin(a)*Math.cos(pitch))
    u.strength.value=smooth(e,-4,1)*(1-overcast*.94)*(1-mist)
    u.top.value.set(0x438fdc).lerp(new Color(0x635989),warmth).lerp(new Color(0x08132e),dark)
    u.rim.value.set(0xcde5fa).lerp(new Color(0xff8951),warmth).lerp(new Color(0x233453),dark*dark)
    // Keep the property clear even when zoomed out. Fade the last tree belt
    // into the current sky before the camera clips distant geometry.
    u.top.value.lerp(new Color(0x849bb1).multiplyScalar(1-.94*dark),overcast*.81)
    u.rim.value.lerp(new Color(0xb5c4cc).multiplyScalar(1-.936*dark),Math.max(mist,overcast*.85))
    environment.air.uniforms.horizon.value.set(u.rim.value.r,u.rim.value.g,u.rim.value.b,warmth)
    // Share the weather-adjusted sky in linear color, before tone mapping.
    const top=u.top.value,dir=u.dir.value
    environment.air.uniforms.lakeSky.value.set(top.r,top.g,top.b,mist)
    environment.air.uniforms.lakeSun.value.set(dir.x,dir.y,dir.z,u.strength.value)
    const fog=haze.current
    fog.near=Math.max(43,camera.position.length()+14)
    fog.far=fog.near+(solar?.hazeRange??95)
    fog.color.copy(u.rim.value).multiplyScalar(.72)
    const farPlane=fog.far+3
    const density=1-(1-mist)**2.35
    fog.near=MathUtils.lerp(fog.near,2,density)
    fog.far=MathUtils.lerp(fog.far,49,density)
    if(camera.far!==farPlane){
      camera.far=farPlane
      camera.updateProjectionMatrix()
    }
    fill.current.color.set(0xddebff).lerp(new Color(0x94baff),dark)
    fill.current.groundColor.set(0xffe9ce).lerp(new Color(0x726e89),dark)
    fill.current.intensity=(1.47-1.15*dark-.16*warmth)*(1+.16*overcast)
    const key=sun.current
    key.color.set(0xfff0d6).lerp(new Color(0xff8244),warmth).lerp(new Color(0xb2ceff),dark*dark)
    key.intensity=(3.46*smooth(e,-1,20)+.38*dark*dark)*(1-.87*overcast)*(1-.68*mist)
    key.position.copy(u.dir.value).multiplyScalar(65)
    key.position.y=Math.max(3,key.position.y)
    key.position.lerp(new Vector3(-34,49,26),smooth(dark,.5,1))
    if(!lastSun.equals(key.position)){
      lastSun.copy(key.position)
      gl.shadowMap.needsUpdate=true
    }
  },-2)
  return <>
    <fog ref={haze} attach="fog" args={[0xcde5fa,43,138]}/>
    <mesh frustumCulled={false} renderOrder={999}>
      <sphereGeometry args={[500,48,24]}/>
      <shaderMaterial ref={sky} side={BackSide} depthWrite={false} uniforms={initial}
        vertexShader={`varying vec3 ray;
          void main(){ray=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position.z=gl_Position.w;}`}
        fragmentShader={`varying vec3 ray; uniform vec3 top,rim,dir;uniform float strength,cloud,mist,skyLight;
          uniform vec3 drift;
          float hash(vec2 p){return fract(sin(dot(p,vec2(123.27,359.41)))*4375.33);}
          float noise2d(vec2 p){
            vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
            return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
                       mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
          }
          void main(){
            vec3 v=normalize(ray);
            float d=max(dot(v,dir),0.);
            vec3 sky=mix(rim,top,smoothstep(-.1,.46,v.y));
            sky+=strength*vec3(1.,.61,.29)*(.44*pow(d,12.)+1.5*pow(d,310.)+5.*smoothstep(.99985,.99996,d));
            if(skyLight<1. && v.y>.025){
              vec2 field=vec2(atan(v.x,v.z),asin(clamp(v.y,-1.,1.)))*126.;
              float stellar=hash(floor(field));
              float pin=1.-smoothstep(.015,.175,length(fract(field)-.5));
              sky+=vec3(.38,.46,.6)*smoothstep(.989,.999,stellar)*pin*
                   (1.-skyLight)*(1.-cloud)*smoothstep(.025,.2,v.y);
            }
            if(cloud>0.){
              vec2 p=v.xz*1.55/max(.11,v.y+.15)+drift.xz;
              float n=.54*noise2d(p)+.27*noise2d(p*2.2)+.13*noise2d(p*4.8)+.06*noise2d(p*10.);
              float mask=smoothstep(.86-.68*cloud,1.04-.68*cloud,n)*smoothstep(-.025,.12,v.y)*smoothstep(.0,.17,cloud);
              vec3 billow=mix(vec3(.023,.031,.055),vec3(.86,.90,.96),skyLight)*(.67+.78*n-.54*cloud);
              sky=mix(sky,billow,mask);
            }
            // Warm, broken wisps in the low sun band.
            float twilight=4.*skyLight*(1.-skyLight);
            if(twilight>.01 && v.y>0.){
              vec2 q=v.xz*vec2(3.,1.2)/(.14+v.y)+drift.xz;
              float veil=smoothstep(.45,.81,noise2d(q)*.65+noise2d(q*2.63)*.35);
              sky+=vec3(.39,.104,.025)*veil*twilight*(1.-cloud)*smoothstep(0.,.13,v.y);
            }
            sky=mix(sky,rim*.72,mist);
            gl_FragColor=vec4(sky,1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`}/>
    </mesh>
    <hemisphereLight ref={fill}/>
    <directionalLight ref={sun} castShadow shadow-mapSize={[2048,2048]}
      shadow-camera-left={-48} shadow-camera-right={48} shadow-camera-top={48}
      shadow-camera-bottom={-48} shadow-camera-far={150} shadow-bias={-.00028} shadow-normalBias={.014}/>
  </>
}
