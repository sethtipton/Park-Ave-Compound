import {behavior} from './decor'
import {reduced} from './sky'
import type {Entry} from './calendar'
import {useLayoutEffect,useMemo,useRef} from 'react'
import {useFrame,useThree} from '@react-three/fiber'
import {PointLight, Material, Mesh, Object3D, Texture, Points, MathUtils} from 'three'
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
      // AgX washes the lead reindeer’s saturated red emission out to peach.
      for(const m of [part.material].flat()){
        if(m.userData.twin_id==="11cdb950-e212-49c8-94af-e2ded4a3da90")m.toneMapped=false
      }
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

function stage(base:Object3D,group:Object3D,entry:Entry){
  const originals=replacements(base,group)
  const roots=group.children
  const motions=roots.map((root,i)=>behavior(root,entry,i))
  const lamps:PointLight[]=[]
  const textures=new Set<Texture>()
  group.traverse(part=>{
    if(part instanceof PointLight){
      part.visible=false
      lamps.push(part)
    }
    if(part instanceof Mesh || part instanceof Points){
      for(const value of Object.values(part.material))if(value instanceof Texture)textures.add(value)
      if(part instanceof Points && part.material.uniforms?.strip)textures.add(part.material.uniforms.strip.value)
    }
  })
  return {entry,group,originals,motions,lamps,textures}
}

function prepare({group,entry,originals,motions,lamps}:ReturnType<typeof stage>){
  const roots=group.children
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
    group,entry,lamps,progress:0,last:performance.now(),
    duration:roots.some(r=>r.userData.bulbs)?4100:2900,
    ambient:roots.some(r=>['lantern','balloon','santa-wave','candle'].includes(r.userData.role)),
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

export type Environment={air:import('./atmosphere').Atmosphere,dark:number,asset?:string,progress:number,onAsset:(asset?:string)=>void}
type Clip=ReturnType<typeof prepare>
const frame=()=>new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()))

export function useSeason(base:Object3D,entry:Entry|undefined,report:(message:string)=>void,env:Environment){
  const {gl,camera,scene,invalidate}=useThree()
  const live=useRef<Clip|null>(null)
  const queued=useRef<ReturnType<typeof stage>|null>(null)
  const loading=useRef(false)
  const wake=useRef<number>(0)
  // Keep shader light counts stable even when individual lanterns grow in and out.
  const slots=useMemo(()=>[new PointLight(0xffffff,0,1.25),new PointLight(0xffffff,0,1.25)],[])
  useLayoutEffect(()=>{
    scene.add(...slots)
    return ()=>{
      scene.remove(...slots)
      clearTimeout(wake.current)
      live.current?.dispose()
      live.current=null
    }
  },[scene,slots,base])
  useLayoutEffect(()=>{
    if(live.current)live.current.last=performance.now()
    invalidate()
    loading.current=false
    if(!entry?.asset||live.current?.entry===entry){report('');return}
    const request=new AbortController()
    const {signal}=request
    loading.current=true
    report('Loading…')
    async function load(item:Entry){
      const response=await fetch('./scenes/'+item.asset,{signal,cache:'no-cache'})
      if(!response.ok)throw Error('Scene request failed')
      const {scene:group}=await new GLTFLoader().parseAsync(await response.arrayBuffer(),'./scenes/')
      try{
        signal.throwIfAborted()
        const next=stage(base,group,item)
        while(slots.length<next.lamps.length){
          const light=new PointLight(0xffffff,0,1.25)
          scene.add(light)
          slots.push(light)
        }
        // Prepare against the real sky, shadows and lights without mounting the asset.
        await gl.compileAsync(group,camera,scene)
        for(const texture of next.textures){
          signal.throwIfAborted()
          gl.initTexture(texture)
          await frame()
        }
        await frame()
        signal.throwIfAborted()
        queued.current=next
        loading.current=false
        invalidate()
      }catch(error){release(group);throw error}
    }
    load(entry).catch(error=>{
      if(signal.aborted)return
      loading.current=false
      console.warn(entry.asset,error)
      report('Unavailable · Original shown')
      invalidate()
    })
    return ()=>{
      request.abort()
      if(queued.current)release(queued.current.group)
      queued.current=null
    }
  },[base,entry,report,invalidate,gl,camera,scene,slots])
  useFrame(()=>{
    clearTimeout(wake.current)
    const now=performance.now()
    slots.forEach(light=>{light.intensity=0})
    if(!live.current && queued.current){
      // Only now capture transforms restored by the outgoing clip.
      const pending=queued.current
      queued.current=null
      try{
        live.current=prepare(pending)
        live.current.last=now
        base.add(live.current.group)
        env.onAsset(live.current.entry.asset)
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
    const leaving=clip.entry!==entry && !loading.current
    const step=reduced.matches?1:Math.min(50,now-clip.last)/clip.duration
    clip.last=now
    const prior=clip.progress
    clip.progress=MathUtils.clamp(clip.progress+(leaving?-1.55:1)*step,0,1)
    if(clip.progress!==prior||leaving)gl.shadowMap.needsUpdate=true
    env.asset=clip.entry.asset
    env.progress=clip.progress
    if(leaving && !clip.progress){
      clip.dispose()
      live.current=null
      env.asset=undefined
      env.onAsset()
      invalidate()
      return
    }
    clip.paint(clip.progress,reduced.matches?0:now/1000,env.dark)
    clip.lamps.forEach((lamp,i)=>{
      const slot=slots[i]
      lamp.getWorldPosition(slot.position)
      slot.color.copy(lamp.color)
      slot.decay=lamp.decay
      slot.distance=lamp.distance
      slot.intensity=lamp.intensity
    })
    if(clip.progress<1||leaving)invalidate()
    else if(clip.ambient&&!reduced.matches)wake.current=window.setTimeout(()=>invalidate(),75)
  },-1)
}
