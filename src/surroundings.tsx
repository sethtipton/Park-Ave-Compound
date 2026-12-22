import {climateMaterial} from './atmosphere'
import {fitBankTrees} from './terrain'
import {useEffect,useState} from 'react'
import {useFrame,useThree} from '@react-three/fiber'
import type {Environment} from './season'
import {MathUtils,Color,Group, InstancedMesh, Mesh, MeshStandardMaterial, Texture} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'

declare const __SITE__: {id:string}

// Blender keeps every placement editable. Batch identical meshes only for display.
function prepare(source:Group,env:Environment) {
  const group=new Group()
  const batches=new Map<string,Mesh[]>()
  const materials=new Set<MeshStandardMaterial>()
  source.updateMatrixWorld(true)
  source.traverse(part=>{
    if(!(part instanceof Mesh))return
    const material=part.material
    const role=material.userData.surrounding_role
    if(role==='leaf'||role==='oak'||role==='evergreen'){
      material.transparent=false
      material.alphaTest=.45
      material.depthWrite=true
    }
    if(!materials.has(material))climateMaterial(material,env.air)
    materials.add(material)
    const key=part.geometry.uuid+material.uuid
    const batch=batches.get(key)??[]
    batch.push(part)
    batches.set(key,batch)
  })
  for(const batch of batches.values()){
    const {geometry,material}=batch[0]
    const mesh=new InstancedMesh(geometry,material,batch.length)
    batch.forEach((part,index)=>mesh.setMatrixAt(index,part.matrixWorld))
    mesh.castShadow=!Array.isArray(material) && material.userData.surrounding_role!=='grass'
    mesh.receiveShadow=true
    group.add(mesh)
  }
  function dispose(){
    const textures=new Set<Texture>()
    for(const mat of materials){
      for(const field of Object.values(mat))if(field instanceof Texture)textures.add(field)
      mat.dispose()
    }
    textures.forEach(t=>t.dispose())
    group.children.forEach(child=>{
      if(child instanceof InstancedMesh){child.geometry.dispose();child.dispose()}
    })
  }
  // Each palette holds the ordinary, Halloween and Christmas finishes.
  const palettes:Record<string,number[]>={
    leaf:[0xf2f4da,0xffac63,0xb4bac5],
    oak:[0xb2c893,0xff7345,0xbcaeb3],
    evergreen:[0x799b97,0x799b97,0x7393aa],
    grass:[0xffffff,0xffdcac,0xc7cbd8],
    window:[0xffbf82,0xff9842,0xffd596]
  }
  const tintable=Array.from(materials).flatMap(mat=>{
    const role=mat.userData.surrounding_role
    if(!palettes[role])return []
    const window=role==='window'
    const colors=palettes[role].map(hex=>window?new Color(hex):new Color(hex).multiply(mat.color))
    return [{mat,window,colors}]
  })
  return {group,tintable,dispose}
}

export function Surroundings({env}:{env:Environment}){
  const [context,setContext]=useState<ReturnType<typeof prepare>>()
  const {invalidate,gl}=useThree()
  useEffect(()=>{
    let cancelled=false
    let current:ReturnType<typeof prepare>|undefined
    new GLTFLoader().loadAsync('./surroundings.glb').then(({scene})=>{
      current=prepare(scene,env)
      if(cancelled)return current.dispose()
      gl.shadowMap.needsUpdate=true
      setContext(current)
      invalidate()
    }).catch(()=>console.warn('Surroundings unavailable. Showing the property alone.'))
    return ()=>{cancelled=true;current?.dispose()}
  },[invalidate,gl,env])
  useFrame(({scene})=>{
    if(!context)return
    if(__SITE__.id==='ferguson')fitBankTrees(scene,context.group)
    const autumn=env.asset==='halloween.glb',winter=env.asset==='christmas.glb'
    const amount=MathUtils.smoothstep(env.progress,0,1)
    const index=autumn?1:winter?2:0
    for(const {mat,window,colors} of context.tintable){
      const color=window?mat.emissive:mat.color
      color.lerpColors(colors[0],colors[index],amount)
      if(window)color.multiplyScalar(.46*env.dark)
    }
  })
  return context ? <primitive object={context.group}/> : null
}
