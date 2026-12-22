import {Data3DTexture,DataTexture,RepeatWrapping,LinearFilter,RedFormat,Vector3} from 'three'
import {useEffect} from 'react'
import {useThree} from '@react-three/fiber'

type Volume={trees:string,size:[number,number,number],origin:[number,number,number],step:number,density:string}

export function contact(){
  return {
    woodland:{value:null as DataTexture|null},
    densityField:{value:null as Data3DTexture|null},
    fieldOrigin:{value:new Vector3()},fieldScale:{value:new Vector3()},fieldCell:{value:0}
  }
}

// Optional, packaged with the ground only. A missing field leaves normal lighting intact.
export function useContact(volume:Volume|undefined,u:ReturnType<typeof contact>){
  const invalidate=useThree(s=>s.invalidate)
  useEffect(()=>{
    if(!volume||typeof DecompressionStream==='undefined')return
    let stopped=false
    async function decode({trees,density,size,origin,step}:Volume){
      const raw=Uint8Array.from(atob(density),c=>c.charCodeAt(0))
      const stream=new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))
      const pixels=new Uint8Array(await new Response(stream).arrayBuffer())
      if(stopped||pixels.length!==size[0]*size[1]*size[2])return
      if(trees){
        const canopy=new DataTexture(Uint8Array.from(atob(trees),c=>c.charCodeAt(0)),1024,256,RedFormat)
        canopy.wrapS=RepeatWrapping
        canopy.minFilter=canopy.magFilter=LinearFilter
        canopy.needsUpdate=true
        u.woodland.value=canopy
      }
      const texture=new Data3DTexture(pixels,...size)
      texture.format=RedFormat
      texture.minFilter=texture.magFilter=LinearFilter
      texture.needsUpdate=true
      u.fieldOrigin.value.fromArray(origin)
      u.fieldScale.value.set(
        1/(size[0]*step),1/(size[1]*step),1/(size[2]*step))
      u.fieldCell.value=step
      u.densityField.value=texture
      invalidate()
    }
    decode(volume).catch(()=>console.warn('Contact shading unavailable'))
    return ()=>{
      stopped=true
      u.woodland.value?.dispose()
      u.densityField.value?.dispose()
      u.woodland.value=null
      u.densityField.value=null
      u.fieldCell.value=0
    }
  },[volume,u,invalidate])
}
