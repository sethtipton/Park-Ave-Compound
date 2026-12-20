import {behavior} from './decor'
import {reduced} from './sky'
import type {Entry} from './calendar'
import {useLayoutEffect,useRef} from 'react'
import {useFrame,useThree} from '@react-three/fiber'
import {Material, Mesh, Object3D, Texture, Points, MathUtils} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'

function release(group: Object3D) {
  const materials = new Set<Material>()
  group.traverse(part => {
    if (!(part instanceof Mesh || part instanceof Points)) return
    part.geometry.dispose()
    for (const material of [part.material].flat()) materials.add(material)
  })
  for (const material of materials) {
    for (const value of Object.values(material)) if (value instanceof Texture) value.dispose()
    material.dispose()
  }
}

function replacements(base: Object3D, group: Object3D) {
  const targets = new Set<string>()
  let meshes = 0
  group.traverse(part => {
    if (part.userData.replaces_twin_id) {
      if (!part.getObjectByProperty('isMesh',true)) throw Error('Missing replacement geometry')
      targets.add(part.userData.replaces_twin_id)
    }
    if (part instanceof Mesh) {
      part.castShadow = part.receiveShadow = true
      meshes++
    }
  })
  if (!meshes) throw Error('Empty scene')
  const originals = new Map<Object3D, boolean>()
  const found = new Set<string>()
  if (targets.size) base.traverse(part => {
    // Instanced trees have one placement ID followed by several component IDs.
    const id = part.userData.key?.split('/')[0] ?? part.userData.twin_id
    if (targets.has(id)) {
      originals.set(part,part.visible)
      found.add(id)
    }
  })
  if (found.size !== targets.size) throw Error('Unknown replacement target')
  return originals
}

function prepare(base:Object3D,group:Object3D,entry:Entry){
  const originals=replacements(base,group)
  const roots=group.children
  const motions=roots.map((root,i)=>behavior(root,entry,i))
  const trees=Array.from(originals,([part,visible])=>{
    const id=part.userData.key?.split('/')[0]??part.userData.twin_id
    const pivot=roots.find(r=>r.userData.replaces_twin_id===id)!.position
    const position=part.position.clone(),scale=part.scale.clone()
    return (factor:number)=>{
      part.visible=visible&&factor>0
      part.position.copy(position)
      if(factor!==1)part.position.lerp(pivot,1-factor)
      part.scale.copy(scale).multiplyScalar(factor)
    }
  })
  group.visible=false
  return {
    group,entry,progress:0,last:performance.now(),
    duration:roots.some(r=>r.userData.bulbs)?4100:2900,
    ambient:roots.some(r=>['lantern','balloon'].includes(r.userData.role)),
    paint(p:number,time:number,dark:number){
      group.visible=true
      const factor=1-MathUtils.smoothstep(p,0,.49)
      trees.forEach(apply=>apply(factor))
      motions.forEach(apply=>apply(p,time,dark))
    },
    dispose(){
      group.removeFromParent()
      trees.forEach(apply=>apply(1))
      release(group)
    }
  }
}

type Clip=ReturnType<typeof prepare>
export function useSeason(base:Object3D,entry:Entry|undefined,report:(message:string)=>void,env:{dark:number}){
  const invalidate=useThree(s=>s.invalidate)
  const live=useRef<Clip|null>(null)
  const queued=useRef<{group:Object3D,entry:Entry}|null>(null)
  const wake=useRef<number>(0)
  useLayoutEffect(()=>()=>{
    clearTimeout(wake.current)
    live.current?.dispose()
    live.current=null
  },[base])
  useLayoutEffect(()=>{
    if(live.current)live.current.last=performance.now()
    invalidate()
    if(!entry?.asset||live.current?.entry===entry){report('');return}
    const request=new AbortController()
    report('Loading…')
    async function load(item:Entry){
      const response=await fetch('/scenes/'+item.asset,{signal:request.signal,cache:'no-cache'})
      if(!response.ok)throw Error('Scene request failed')
      const {scene}=await new GLTFLoader().parseAsync(await response.arrayBuffer(),'/scenes/')
      if(request.signal.aborted)return release(scene)
      queued.current={group:scene,entry:item}
      invalidate()
    }
    load(entry).catch(error=>{
      if(!request.signal.aborted){console.warn(entry.asset,error);report('Unavailable · Original shown')}
    })
    return ()=>{
      request.abort()
      if(queued.current)release(queued.current.group)
      queued.current=null
    }
  },[base,entry,report,invalidate])
  useFrame(()=>{
    clearTimeout(wake.current)
    const now=performance.now()
    if(!live.current && queued.current){
      // Capture baseline transforms only after the previous clip restored its trees.
      const pending=queued.current
      queued.current=null
      try{
        live.current=prepare(base,pending.group,pending.entry)
        live.current.last=now
        base.add(live.current.group)
        report('')
      }catch(error){
        release(pending.group)
        console.warn(pending.entry.asset,error)
        report('Unavailable · Original shown')
        return
      }
    }
    const clip=live.current
    if(!clip)return
    const leaving=clip.entry!==entry
    const step=reduced.matches?1:(now-clip.last)/clip.duration
    clip.last=now
    clip.progress=MathUtils.clamp(clip.progress+(leaving?-1.55:1)*step,0,1)
    if(leaving && !clip.progress){
      clip.dispose()
      live.current=null
      invalidate()
      return
    }
    clip.paint(clip.progress,reduced.matches?0:now/1000,env.dark)
    if(clip.progress<1||leaving)invalidate()
    else if(clip.ambient&&!reduced.matches)wake.current=window.setTimeout(()=>invalidate(),75)
  })
}
