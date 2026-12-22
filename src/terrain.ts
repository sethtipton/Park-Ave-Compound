import {Group,InstancedMesh,Matrix4,Mesh,Object3D} from 'three'

// Terrain exports have a regular X/Z grid (spacing varies). Looking up its four
// surrounding samples avoids raycasting against the entire site for every tree.
function heightSampler(ground:Mesh){
  const positions=ground.geometry.getAttribute('position')
  const rows=new Map<number,Map<number,number>>()
  const columns=new Set<number>()
  for(let i=0;i<positions.count;i++){
    const x=positions.getX(i),z=positions.getZ(i)
    if(!rows.has(z))rows.set(z,new Map())
    rows.get(z)!.set(x,positions.getY(i))
    columns.add(x)
  }
  const xs=[...columns].sort((a,b)=>a-b)
  const zs=[...rows.keys()].sort((a,b)=>a-b)
  return (x:number,z:number)=>{
    const i=xs.findIndex(v=>v>x),j=zs.findIndex(v=>v>z)
    if(i<1||j<1)return 0
    const u=(x-xs[i-1])/(xs[i]-xs[i-1]),v=(z-zs[j-1])/(zs[j]-zs[j-1])
    const sample=(k:number)=>{
      const row=rows.get(zs[k])!
      return (row.get(xs[i-1])??0)*(1-u)+(row.get(xs[i])??0)*u
    }
    return sample(j-1)*(1-v)+sample(j)*v
  }
}

// The two GLBs can arrive in either order. Keep trunks and crowns together.
// Skip legacy background placements in the expanded lake, preserving source IDs.
export function fitBankTrees(root:Object3D,group:Group){
  if(group.userData.fitted)return
  let ground:Object3D|undefined
  root.traverse(o=>{if(o.userData.ground)ground=o})
  if(!(ground instanceof Mesh))return
  const height=heightSampler(ground)
  const level=ground.userData.lakeLevel
  const matrix=new Matrix4()
  for(const batch of group.children){
    if(!(batch instanceof InstancedMesh))continue
    let kept=0
    for(let i=0;i<batch.count;i++){
      batch.getMatrixAt(i,matrix)
      const x=matrix.elements[12],z=matrix.elements[14]
      if(z<0){
        const y=height(x,z)
        if(typeof level==='number' && y<=level+.04)continue
        matrix.elements[13]+=y
      }
      batch.setMatrixAt(kept++,matrix)
    }
    batch.count=kept
    batch.instanceMatrix.needsUpdate=true
    batch.boundingSphere=null
  }
  group.userData.fitted=true
}
