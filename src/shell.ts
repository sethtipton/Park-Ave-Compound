import {Group,Mesh,Object3D} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// Only explicitly marked, static HOVER parts. Never batch fixture targets,
// trees, or seasonal replacements. Keep original placement IDs in the graph.
export function batchShell(scene:Object3D){
  const groups=new Map<string,Mesh[]>()
  scene.updateMatrixWorld(true)
  const toLocal=scene.matrixWorld.clone().invert()
  for(const root of scene.children){
    if(!root.userData.shell)continue
    root.traverse(part=>{
      if(!(part instanceof Mesh)||Array.isArray(part.material)||part.material.transparent)return
      const g=part.geometry
      const key=[part.material.uuid,part.castShadow,!!g.index,...Object.keys(g.attributes).sort()].join('/')
      const batch=groups.get(key)??[]
      batch.push(part)
      groups.set(key,batch)
    })
  }
  const output=new Group(),originals:Mesh[]=[]
  for(const batch of groups.values()){
    if(batch.length<3)continue
    const pieces=batch.map(m=>m.geometry.clone().applyMatrix4(toLocal.clone().multiply(m.matrixWorld)))
    const joined=mergeGeometries(pieces,false)
    pieces.forEach(g=>g.dispose())
    if(!joined)continue
    const mesh=new Mesh(joined,batch[0].material)
    mesh.castShadow=batch[0].castShadow
    mesh.receiveShadow=true
    output.add(mesh)
    for(const part of batch){part.layers.disable(0);originals.push(part)}
  }
  if(output.children.length)scene.add(output)
  return ()=>{
    output.removeFromParent()
    for(const part of originals)part.layers.enable(0)
    for(const mesh of output.children)if(mesh instanceof Mesh)mesh.geometry.dispose()
  }
}
