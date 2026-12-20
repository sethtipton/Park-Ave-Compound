import {useLayoutEffect,useRef} from 'react'
import {useFrame,useThree} from '@react-three/fiber'
import {Color,Mesh,MeshStandardMaterial,Object3D,PointLight} from 'three'
import {reduced} from './sky'

export type Fixture={id:string,mesh:string,diffuser:string,position:[number,number,number]}
export type Reading={label:string,value:string,unit?:string,fixture?:string,level?:number,rgb?:[number,number,number]}

export function Lamp({base,spec,reading}:{base:Object3D,spec:Fixture,reading:Reading}){
  const invalidate=useThree(s=>s.invalidate)
  const light=useRef<PointLight>(null!)
  const diffuser=useRef<MeshStandardMaterial|null>(null)
  const target=useRef(new Color())
  useLayoutEffect(()=>{
    const part=base.children.find(p=>p.userData.twin_id===spec.mesh)
    let pane:Mesh|undefined
    part?.traverse(m=>{if(m instanceof Mesh && m.material.userData.twin_id===spec.diffuser)pane=m})
    if(!pane){console.warn('Fixture diffuser missing',spec.id);return}
    const original=pane.material as MeshStandardMaterial
    pane.material=diffuser.current=original.clone()
    return ()=>{pane!.material=original;diffuser.current?.dispose();diffuser.current=null}
  },[base,spec])
  useLayoutEffect(()=>{
    const rgb=reading.rgb
    const color=rgb?new Color().setRGB(rgb[0]/255,rgb[1]/255,rgb[2]/255,'srgb'):new Color(0xffcd91)
    target.current.copy(color).multiplyScalar(reading.level??0)
    invalidate()
  },[reading,invalidate])
  useFrame((_,dt)=>{
    const material=diffuser.current
    if(!material)return
    const color=light.current.color
    color.lerp(target.current,reduced.matches?1:1-Math.exp(-6*Math.min(dt,.1)))
    if(Math.max(Math.abs(color.r-target.current.r),Math.abs(color.g-target.current.g),Math.abs(color.b-target.current.b))>.001)invalidate()
    else color.copy(target.current)
    material.emissive.copy(color).multiplyScalar(4)
  })
  return <pointLight ref={light} color={0} position={spec.position} intensity={7} distance={3.3}/>
}
