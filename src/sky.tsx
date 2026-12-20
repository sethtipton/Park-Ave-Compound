import {useLayoutEffect, useMemo, useRef} from 'react'
import {useFrame,useThree} from '@react-three/fiber'
import {BackSide,Color,DirectionalLight,HemisphereLight,MathUtils,Vector3} from 'three'
import {sunAt,type Solar} from './sun'

export const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const smooth = MathUtils.smoothstep
function target(mode:string,solar?:Solar) {
  if(mode==='Auto' && solar) return sunAt(new Date(),solar)
  const dark=mode==='Night'
  return {elevation:dark?-14:50,angle:((dark?278:(solar?.previewBearing??195))-(solar?.bearing??0))*Math.PI/180}
}

export function Sky({mode,solar,environment}:{mode:string,solar?:Solar,environment:{dark:number}}) {
  const sun=useRef<DirectionalLight>(null!)
  const fill=useRef<HemisphereLight>(null!)
  const invalidate=useThree(s=>s.invalidate)
  const current=useRef(target(mode,solar))
  const move=useRef({from:current.current,to:current.current,start:0,duration:0})
  const u=useMemo(()=>({top:{value:new Color()},rim:{value:new Color()},dir:{value:new Vector3()},strength:{value:0}}),[])
  useLayoutEffect(()=>{
    function update(){
      const to=target(mode,solar), from={...current.current}
      to.angle=from.angle+Math.atan2(Math.sin(to.angle-from.angle),Math.cos(to.angle-from.angle))
      move.current={from,to,start:performance.now(),duration:mode==='Auto'||reduced.matches?0:Math.min(6500,Math.abs(to.elevation-from.elevation)*115)}
      invalidate()
    }
    update()
    if(mode!=='Auto')return
    const timer=setInterval(update,30000)
    document.addEventListener('visibilitychange',update)
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',update)}
  },[mode,solar,invalidate])
  useFrame(()=>{
    const {from,to,start,duration}=move.current
    const t=duration?smooth(performance.now()-start,0,duration):1
    if(t<1)invalidate()
    const a=MathUtils.lerp(from.angle,to.angle,t)
    // Interpolate in a compressed altitude range to linger at the horizon.
    const e=10*Math.sinh(MathUtils.lerp(Math.asinh(from.elevation/10),Math.asinh(to.elevation/10),t))
    current.current={angle:a,elevation:e}
    const dark=environment.dark=1-smooth(e,-10,9)
    const warmth=smooth(e,-9,1)*(1-smooth(e,1,22))
    const pitch=e*Math.PI/180
    u.dir.value.set(Math.cos(a)*Math.cos(pitch),Math.sin(pitch),Math.sin(a)*Math.cos(pitch))
    u.strength.value=smooth(e,-4,1)
    u.top.value.set(0x75b9ee).lerp(new Color(0x635989),warmth).lerp(new Color(0x08132e),dark)
    u.rim.value.set(0xe1edf6).lerp(new Color(0xff9851),warmth).lerp(new Color(0x233453),dark*dark)
    fill.current.color.set(0xddebff).lerp(new Color(0x94baff),dark)
    fill.current.groundColor.set(0xffe9ce).lerp(new Color(0x726e89),dark)
    fill.current.intensity=1.65-1.31*dark-.38*warmth
    const key=sun.current
    key.color.set(0xfff0d6).lerp(new Color(0xff8244),warmth).lerp(new Color(0xb2ceff),dark*dark)
    key.intensity=3.1*smooth(e,-1,20)+.38*dark*dark
    key.position.copy(u.dir.value).multiplyScalar(65)
    key.position.y=Math.max(3,key.position.y)
    key.position.lerp(new Vector3(-34,49,26),smooth(dark,.5,1))
  },-2)
  return <>
    <mesh frustumCulled={false} renderOrder={-100}>
      <sphereGeometry args={[500,48,24]}/>
      <shaderMaterial side={BackSide} depthWrite={false} uniforms={u}
        vertexShader={`varying vec3 ray;
          void main(){ray=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);}`}
        fragmentShader={`varying vec3 ray; uniform vec3 top,rim,dir;uniform float strength;
          void main(){
            vec3 v=normalize(ray);
            float d=max(dot(v,dir),0.);
            vec3 sky=mix(rim,top,smoothstep(-.07,.62,v.y));
            sky+=strength*vec3(1.,.61,.29)*(.44*pow(d,12.)+1.5*pow(d,310.)+5.*smoothstep(.99985,.99996,d));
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
