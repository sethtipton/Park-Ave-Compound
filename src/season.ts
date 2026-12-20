import {useLayoutEffect} from 'react'
import {useThree} from '@react-three/fiber'
import {Material, Mesh, Object3D, Texture} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'

function release(group: Object3D) {
  const materials = new Set<Material>()
  group.traverse(part => {
    if (!(part instanceof Mesh)) return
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

export function useSeason(base: Object3D, asset: string | undefined, report: (message:string)=>void) {
  const invalidate = useThree(state => state.invalidate)
  useLayoutEffect(() => {
    if (!asset) { report(''); return }
    const request = new AbortController()
    let remove: (()=>void) | undefined
    report('Loading…')
    async function attach() {
      const response = await fetch('/scenes/' + asset, {signal:request.signal, cache:'no-cache'})
      if (!response.ok) throw Error('Scene request failed')
      const {scene} = await new GLTFLoader().parseAsync(await response.arrayBuffer(), '/scenes/')
      if (request.signal.aborted) return release(scene)
      let originals
      try { originals = replacements(base, scene) }
      catch (error) { release(scene); throw error }
      base.add(scene)
      originals.forEach((_, part) => { part.visible = false })
      remove = () => {
        base.remove(scene)
        originals.forEach((visible, part) => { part.visible = visible })
        release(scene)
      }
      report('')
      invalidate()
    }
    attach().catch(error => {
      if (!request.signal.aborted) {
        console.warn(asset, error)
        report('Unavailable · Original shown')
      }
    })
    return () => {
      request.abort()
      remove?.()
      invalidate()
    }
  }, [base,asset,invalidate,report])
}
