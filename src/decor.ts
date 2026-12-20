import {AdditiveBlending,BufferGeometry,CanvasTexture,Color,DataTexture,Float32BufferAttribute,
  MathUtils,Mesh,MeshStandardMaterial,Object3D,PointLight,Points,ShaderMaterial,SRGBColorSpace,Vector3} from 'three'
import type {Entry} from './calendar'

const ease=MathUtils.smoothstep
export type Motion=(progress:number,time:number,dark:number)=>void

function greeting(entry:Entry) {
  const canvas=document.createElement('canvas')
  canvas.width=2048; canvas.height=530
  const ctx=canvas.getContext('2d')!
  const colors=entry.colors?.length?entry.colors:['#068884','#f2685a','#ffbc43']
  ctx.fillStyle='#fff4d9';ctx.fillRect(0,0,2048,530)
  ctx.strokeStyle=colors[0];ctx.lineWidth=14;ctx.strokeRect(15,15,2018,500)
  for(let i=0;i<34;i++){
    ctx.save();ctx.translate(i%2?1870+(i*53)%120:60+(i*53)%120,55+(i*83)%417)
    ctx.rotate(i*2.4);ctx.fillStyle=colors[i%colors.length];ctx.fillRect(-7,-19,15,38);ctx.restore()
  }
  ctx.textAlign='center';ctx.textBaseline='middle'
  const who=[entry.person,entry.age?.toString()].filter(Boolean).join(' · ')
  ctx.fillStyle='#153b46';ctx.font='bold 205px Georgia'
  ctx.fillText('Happy Birthday'+(who?'':'!'),1024,who?158:267,1660)
  if(who){
    ctx.fillStyle=colors[0];ctx.font='italic bold 232px Georgia'
    ctx.fillText(who+'!',1024,365,1500)
  }
  const texture=new CanvasTexture(canvas)
  texture.flipY=false // GLTF UVs have their origin at the top left.
  texture.colorSpace=SRGBColorSpace
  return texture
}

// One texel per lamp. The array vector is in the mesh's local GLTF axes.
function chase(run:Object3D,index:number):Motion {
  const {bulbs,step_xyz,emission_material_id}=run.userData
  const step=new Vector3().fromArray(step_xyz)
  const data=new Uint8Array(bulbs*4)
  const strip=new DataTexture(data,bulbs,1)
  const centers=Array.from({length:bulbs},()=>new Vector3())
  const sizes=centers.map(()=>0)
  const fade=fadeIn(run)
  run.traverse(m=>{
    if(!(m instanceof Mesh)||m.material.userData.twin_id!==emission_material_id)return
    const attr=m.geometry.attributes.position
    const uv=[],v=new Vector3()
    for(let i=0;i<attr.count;i++){
      v.fromBufferAttribute(attr,i)
      const slot=Math.round(v.dot(step)/step.lengthSq())
      if(!centers[slot])throw Error('Invalid bulb offset')
      centers[slot].add(v);sizes[slot]++
      uv.push((slot+.5)/bulbs,.5)
    }
    m.geometry.setAttribute('uv',new Float32BufferAttribute(uv,2))
    m.material.emissiveMap=strip
  })
  if(sizes.includes(0))throw Error('Missing C9 glass')
  const geometry=new BufferGeometry().setFromPoints(centers.map((p,i)=>p.divideScalar(sizes[i])))
  geometry.setAttribute('slot',new Float32BufferAttribute(centers.map((_,i)=>(i+.5)/bulbs),1))
  const glow=new ShaderMaterial({
    transparent:true,blending:AdditiveBlending,depthWrite:false,
    uniforms:{strip:{value:strip},amount:{value:0}},
    vertexShader:`attribute float slot;varying float u;
      void main(){u=slot;vec4 p=modelViewMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*p;gl_PointSize=clamp(230./max(.1,-p.z),3.,95.);}`,
    fragmentShader:`uniform sampler2D strip;uniform float amount;varying float u;
      void main(){float r=length(gl_PointCoord-.5)*2.;
      gl_FragColor=vec4(1.,.64,.27,amount*texture2D(strip,vec2(u,.5)).r*pow(max(0.,1.-r),3.));}`
  })
  run.add(new Points(geometry,glow))
  const delay=(index%6)*.079+Math.floor(index/6)*.033
  return (p,t,dark)=>{
    fade(ease(p,delay*.52,delay*.52+.21),t,dark)
    const front=(p-delay)/.45
    for(let i=0;i<bulbs;i++){
      const n=index%2?bulbs-1-i:i
      const value=255*ease(front-n/bulbs,0,.086)*(.29+.71*dark)
      data.fill(value,4*i,4*i+4)
    }
    strip.needsUpdate=true
    glow.uniforms.amount.value=.24+.75*dark
  }
}

function fadeIn(root:Object3D):Motion {
  const materials:MeshStandardMaterial[]=[]
  root.traverse(m=>{
    if(!(m instanceof Mesh))return
    m.material=m.material.clone()
    m.material.transparent=true
    materials.push(m.material)
  })
  return p=>{
    root.visible=p>0
    for(const m of materials)m.opacity=p
  }
}

export function behavior(root:Object3D,entry:Entry,index:number):Motion{
  const {role,delay=0}=root.userData
  if(root.userData.bulbs)return chase(root,index)
  if(root.userData.replaces_twin_id){
    const scale=root.scale.clone()
    return p=>{root.visible=p>.36;root.scale.copy(scale).multiplyScalar(ease(p,.36,1))}
  }
  if(role==='fade')return fadeIn(root)
  const scale=root.scale.clone(),rotation=root.rotation.z
  const lamps:PointLight[]=[], flames:MeshStandardMaterial[]=[]
  root.traverse(m=>{
    if(m instanceof PointLight){lamps.push(m);m.distance=1.25}
    if(!(m instanceof Mesh))return
    const mat=m.material as MeshStandardMaterial
    const color=entry.colors?.[mat.userData.palette]
    if(color)mat.color.set(color)
    if(role==='banner'){
      m.material=mat.clone()
      m.material.color.set(0xffffff)
      m.material.map=greeting(entry)
      m.material.emissiveMap=m.material.map
      m.material.emissive.set(0xffffff)
    }
    if(role==='lantern' && mat.emissive.getHex())flames.push(mat)
  })
  const strength=flames.map(m=>m.emissiveIntensity)
  const start=['pumpkin','lantern'].includes(role)?index*.065:delay
  return (p,time,dark)=>{
    const t=ease(p,start,start+.55)
    root.visible=t>0
    root.scale.copy(scale)
    if(role==='banner' && root instanceof Mesh){
      root.scale.y*=t
      root.material.emissiveIntensity=.07+.24*dark
    }else if(role==='balloon'){
      root.scale.multiplyScalar(t)
      root.rotation.z=rotation+.025*Math.sin(time*1.4+delay*23)+.13*(1-t)
    }else{
      root.scale.multiplyScalar(t*(1+.17*Math.sin(t*Math.PI)))
    }
    if(role==='lantern'){
      const phase=time+index*7
      const fire=ease(t,.46,1)*(.5+.5*dark)*(1+.13*Math.sin(phase*9)+.08*Math.sin(phase*17.3)+.05*Math.cos(phase*4.6))
      flames.forEach((m,i)=>m.emissiveIntensity=strength[i]*fire)
      lamps.forEach(m=>m.intensity=1.25*fire)
    }
  }
}
