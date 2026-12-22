import {AdditiveBlending,BufferGeometry,CanvasTexture,Color,DataTexture,Float32BufferAttribute,
  MathUtils,Mesh,MeshStandardMaterial,Object3D,PointLight,Points,ShaderMaterial,SRGBColorSpace,Vector3} from 'three'
import type {Entry} from './calendar'

const ease=MathUtils.smoothstep
export type Motion=(progress:number,time:number,dark:number)=>void

// The private calendar supplies both the inscription and the decorative scheme.
function birthdayPanel(entry:Entry){
  const canvas=document.createElement('canvas')
  canvas.width=2048; canvas.height=656
  const ctx=canvas.getContext('2d')!
  const garden=entry.design==='garden'
  const ink=entry.colors?.[0]??(garden?'#782c48':'#132f49'),gold=garden?'#a87432':'#ecc686',ivory='#fff3d8'
  ctx.fillStyle=garden?ivory:ink
  ctx.fillRect(0,0,2048,656)
  ctx.strokeStyle=gold
  for(const d of [20,37]){
    ctx.lineWidth=d===20?7:3
    ctx.strokeRect(d,d,2048-2*d,656-2*d)
  }
  ctx.textAlign='center'
  ctx.fillStyle=garden?ink:ivory
  ctx.font='bold 110px Georgia, serif'
  ctx.letterSpacing='15px'
  ctx.fillText('HAPPY BIRTHDAY',1031,187,1650)
  ctx.letterSpacing='0px'
  ctx.font=(garden?'italic ':'')+'bold 342px Georgia, serif'
  ctx.fillText(entry.person??'',1024,497,1320)
  for(const x of [244,1804]){
    ctx.save();ctx.translate(x,387);ctx.fillStyle=gold
    if(garden){
      ctx.beginPath();ctx.moveTo(0,-106);ctx.lineTo(0,106);ctx.stroke()
      for(const side of [-1,1])for(let j=0;j<4;j++){
        ctx.beginPath();ctx.ellipse(29*side,63-j*46,38,12,-side*.7,0,2*Math.PI);ctx.fill()
      }
    }else{
      ctx.beginPath()
      for(let i=0;i<16;i++){
        const r=i%2?29:i%4?66:108
        ctx.lineTo(r*Math.cos(i*Math.PI/8),r*Math.sin(i*Math.PI/8))
      }
      ctx.closePath();ctx.fill()
    }
    ctx.restore()
  }
  const map=new CanvasTexture(canvas)
  map.colorSpace=SRGBColorSpace;map.flipY=false;map.anisotropy=4
  return map
}

function celebration(root:Object3D,entry:Entry):Motion{
  const {role,design,delay=0}=root.userData
  if(design&&design!==entry.design){
    root.visible=false
    return ()=>{}
  }
  const materials=new Set<MeshStandardMaterial>()
  const candles:PointLight[]=[]
  root.traverse(part=>{
    if(part instanceof PointLight){candles.push(part);part.distance=1.5}
    if(!(part instanceof Mesh))return
    const m=part.material as MeshStandardMaterial
    materials.add(m)
    const color=entry.colors?.[m.userData.palette]
    if(color)m.color.set(color)
    if(role==='inscription'){
      m.map=m.emissiveMap=birthdayPanel(entry)
      m.emissive.set(0xffffff)
    }
  })
  return (progress,time,dark)=>{
    const opacity=ease(progress,.04,.85)
    root.visible=opacity>0
    for(const m of materials){
      if(m.transparent!==(opacity<1)){
        m.transparent=opacity<1
        m.needsUpdate=true
      }
      m.opacity=opacity
      if(role==='inscription')m.emissiveIntensity=.12+.74*dark
    }
    for(const lamp of candles){
      const shimmer=.033*Math.sin(time*1.71+delay)+.018*Math.sin(time*2.43+delay)
      lamp.intensity=opacity*dark*1.14*(1+shimmer)
    }
  }
}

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
  // The classic strands at Ferguson warm up together, then stay steady.
  const steady=run.userData.role==='steady'
  const delay=(index%6)*.079+Math.floor(index/6)*.033
  return (p,t,dark)=>{
    const warmth=ease(p,.08,.9)
    fade(steady?warmth:ease(p,delay*.52,delay*.52+.21),t,dark)
    const front=(p-delay)/.45
    for(let i=0;i<bulbs;i++){
      const n=index%2?bulbs-1-i:i
      const value=255*(steady?warmth:ease(front-n/bulbs,0,.086))*(.29+.71*dark)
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

// Shared tempo keeps the spider and thread, and each ghost and costume, together.
const halloweenTempo=.78

// A single pass per kettle for the green haze and wandering sparks.
function brewGlow(root:Object3D):Motion {
  const positions=[0,.97,0], phases=[-1]
  for(let i=0;i<18;i++){
    const radius=.37+(i%4)*.14
    positions.push(radius*Math.cos(i*2.4),.86+.047*i,radius*Math.sin(i*2.4))
    phases.push(i*2.4)
  }
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
  geometry.setAttribute('phase',new Float32BufferAttribute(phases,1))
  const material=new ShaderMaterial({
    transparent:true,depthWrite:false,blending:AdditiveBlending,
    uniforms:{clock:{value:0},opacityFactor:{value:0}},
    vertexShader:`attribute float phase;
      uniform float clock;
      varying float spark;
      void main(){
        vec3 pos=position;
        spark=0.;
        if(phase>=0.){
          pos+=vec3(.14*cos(phase+clock),.18*sin(clock*1.35+phase),.16*sin(phase+clock));
          spark=.64+.23*sin(phase+clock*2.1);
        }
        vec4 p=modelViewMatrix*vec4(pos,1.);
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp((spark>0.?175.:2400.)/max(.2,-p.z),3.,256.);
      }`,
    fragmentShader:`varying float spark;
      uniform float opacityFactor;
      void main(){
        float r=length(gl_PointCoord-.5)*2.;
        float light=spark>0.?spark*(exp(-r*r*44.)+.34*exp(-r*r*4.)):.46*exp(-r*r*5.);
        gl_FragColor=vec4(.39,1.,.15,light*opacityFactor);
      }`
  })
  root.add(new Points(geometry,material))
  const scale=root.scale.clone()
  return (p,time,dark)=>{
    const enter=ease(p,.12,.84)
    root.visible=enter>0
    root.scale.copy(scale).multiplyScalar(enter)
    material.uniforms.clock.value=time*halloweenTempo+root.position.x
    material.uniforms.opacityFactor.value=enter*(.32+.68*dark)
  }
}

// Ferguson Halloween. Costumes, sheets and faces share the same phase and pivot.
// Use the scene clock (zero for reduced motion) and avoid stale moving shadows.
const haunting=new Set(['spirit','flock','host','brew','spider','thread'])
function haunt(root:Object3D,role:string,delay:number):Motion {
  const origin=root.position.clone(),scale=root.scale.clone(),angle=root.rotation.z
  root.traverse(part=>{if(part instanceof Mesh)part.castShadow=false})
  return (progress,time)=>{
    const enter=ease(progress,.12,.84)
    root.visible=enter>0
    time*=halloweenTempo
    const phase=delay*Math.PI*2
    root.scale.copy(scale).multiplyScalar(enter)
    if(role==='spirit'){
      root.position.y=origin.y+.21+.135*Math.sin(time*1.53+phase)
      root.rotation.z=angle+.066*Math.sin(time*1.13+phase)
    }else if(role==='host'){
      root.rotation.z=angle+.045*Math.sin(time*1.8+phase)
    }else if(role==='flock'){
      root.position.x=origin.x+.88*Math.sin(time*.71+phase)
      root.position.y=origin.y+.38+.27*Math.sin(time*1.42+phase)
      root.rotation.z=angle+.075*Math.sin(time*1.73+phase)
    }else if(role==='brew'){
      const cycle=(time*.47+delay)%1
      root.position.y=origin.y+cycle*.76
      root.position.x=origin.x+.09*Math.sin(phase+cycle*5)
      root.scale.multiplyScalar(ease(cycle,0,.17)*(1-ease(cycle,.7,1)))
    }else{
      // The thread starts at the eave, 1.05 m above the spider's origin.
      const drop=.68*Math.pow(.5+.5*Math.sin(time*.91),3)
      if(role==='thread')root.scale.y*=.57+drop
      else{
        root.position.y=origin.y-drop
        root.rotation.z=angle+.062*Math.sin(time*2.1)
      }
    }
  }
}

export function behavior(root:Object3D,entry:Entry,index:number):Motion{
  const {role,delay=0}=root.userData
  if(entry.design)return celebration(root,entry)
  if(role==='coach'||role==='santa-wave'){
    const rest=root.rotation.z
    return (p,time)=>{
      root.visible=p>.42
      if(role==='santa-wave')root.rotation.z=rest+.42*Math.sin(time*3.5)
    }
  }
  if(role==='moonbrew')return brewGlow(root)
  if(haunting.has(role))return haunt(root,role,delay)
  if(root.userData.bulbs)return chase(root,index)
  if(root.userData.replaces_twin_id){
    const scale=root.scale.clone()
    return p=>{root.visible=p>.36;root.scale.copy(scale).multiplyScalar(ease(p,.36,1))}
  }
  if(role==='fade'){
    const fade=fadeIn(root)
    // Keep the materials of one ornament in sync, stagger across the garden.
    const at=.08+.23*MathUtils.smoothstep(root.position.x,-14,14)
    return (p,t,dark)=>fade(ease(p,at,at+.62),t,dark)
  }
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
  const start=Math.min(.45,['pumpkin','lantern'].includes(role)?index*.065:delay)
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
