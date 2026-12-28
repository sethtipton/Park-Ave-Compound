import {useEffect,useRef,useState} from 'react'
import {GlassProvider,GlassPanel,GlassButton,GlassModal,GlassDock,GlassControls,available} from './Glass'
import {defaults,engines,qualities,key,load,preset,validate,type Material} from './material'
import {Monitor,download,scenarios,type Run} from './Monitor'
import lake from './lake.jpg'
import lines from './lines.jpg'
import './lab.css'

// The generated house preview stays on the machine that owns the model.
const [home]=Object.values(import.meta.glob<string>('../../tools/gallery/park-ave.jpg',{eager:true,import:'default',query:'?inline'}))
const environments=['Alpine lake','Spectrum','Grid','Architecture','Daylight','Midnight','Drift']
const photos:Record<string,string>={'Alpine lake':lake,Architecture:lines}
if(home){
  environments.push('Park Avenue')
  photos['Park Avenue']=home
}
function Sky({name,m,tiles,animate}:{name:string,m:Material,tiles:number,animate:boolean}){
  const ref=useRef<HTMLCanvasElement>(null)
  useEffect(()=>{
    const c=ref.current!,ctx=c.getContext('2d')!
    let id=0,prev=-Infinity
    const image=new Image()
    const moving=(animate||name==='Drift')&&!m.reduced&&!matchMedia('(prefers-reduced-motion: reduce)').matches
    function draw(t=0){
      if(id)cancelAnimationFrame(id)
      if(moving)id=requestAnimationFrame(draw)
      if(t&&t-prev<1000/m.fps-1)return
      prev=t
      const scale=Math.min(m.resolution,devicePixelRatio,2000/Math.max(c.clientWidth,c.clientHeight))
      const width=Math.max(1,Math.round(c.clientWidth*scale)),height=Math.max(1,Math.round(c.clientHeight*scale))
      if(width!==c.width||height!==c.height){c.width=width;c.height=height}
      const vertical=c.clientWidth<860
      const w=vertical?width:width/tiles,h=vertical?height/tiles:height
      for(let i=0;i<tiles;i++){
        ctx.save();ctx.translate(vertical?0:w*i,vertical?h*i:0)
        ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip()
        const grad=ctx.createLinearGradient(0,0,w,h)
        const colors=name==='Daylight'?['#fefdf3','#c5d8df']:name==='Midnight'?['#162333','#07101e']:['#102e67','#08797c','#f9b972','#e26943']
        colors.forEach((s,j)=>grad.addColorStop(j/(colors.length-1),s))
        ctx.fillStyle=grad;ctx.fillRect(0,0,w,h)
        if(image.naturalWidth){
          const ratio=Math.max(w/image.naturalWidth,h/image.naturalHeight)
          ctx.drawImage(image,(w-image.naturalWidth*ratio)/2,(h-image.naturalHeight*ratio)/2,image.naturalWidth*ratio,image.naturalHeight*ratio)
        }else if(name==='Grid'){
          ctx.fillStyle='#132637';ctx.fillRect(0,0,w,h);ctx.fillStyle='#dffbff'
          for(let a=0;a<w;a+=32){ctx.fillRect(a,0,2,h)}
          for(let b=0;b<h;b+=32)ctx.fillRect(0,b,w,2)
        }
        if(moving||name==='Spectrum'||name==='Drift'){
          const x=w*(.5+.37*Math.sin(t*.001)),y=h*(.5+.31*Math.cos(t*.0013))
          const glow=ctx.createRadialGradient(x,y,1,x,y,w*.52)
          glow.addColorStop(0,'#ffdb9f');glow.addColorStop(1,'#f9421800');ctx.fillStyle=glow;ctx.fillRect(0,0,w,h)
        }
        ctx.restore()
      }
      c.dispatchEvent(new Event('skyframe',{bubbles:true}))
    }
    if(photos[name]){image.onload=()=>draw();image.src=photos[name]}
    const resize=new ResizeObserver(()=>draw());resize.observe(c);draw()
    return ()=>{cancelAnimationFrame(id);resize.disconnect();image.onload=null}
  },[name,m.resolution,m.fps,m.reduced,tiles,animate])
  return <canvas className="lab-sky" ref={ref} aria-hidden/>
}
type NumberKey={[K in keyof Material]:Material[K] extends number?K:never}[keyof Material]
type Field=[NumberKey,string,number,number,number,string]
const groups:Record<string,Field[]>={
 Material:[
 ['opacity','Opacity',10,100,1,'Amount of tint over the scene'],['blur','Blur',0,36,1,'Softens background detail'],['saturation','Saturation',0,220,1,'Background color intensity'],
 ['thickness','Thickness',1,50,1,'Width of the curved rim'],['curve','Curvature',1,100,1,'Falloff toward the center'],['strength','Refraction',0,40,1,'Background displacement'],['index','Refractive index',1,2,.01,'Scales the optical approximation'],['dispersion','Dispersion',0,6,.1,'Separation of color channels'],['fresnel','Fresnel',0,100,1,'Brightness at grazing angles']],
 'Light and shape':[
 ['shine','Highlights',0,100,1,'Intensity of surface sheen'],['direction','Light angle',0,360,1,'Direction in degrees'],['edge','Edge brightness',0,100,1,'Contrast against the view'],['border','Edge thickness',0,4,.5,'Outline width in pixels'],['radius','Corner radius',0,56,1,'Roundness of surfaces'],['shadow','Shadow',0,85,1,'Depth below the glass'],['softness','Softness',0,65,1,'Shadow blur'],['distortion','Surface distortion',0,100,1,'Interior lens distortion']],
 Interaction:[['duration','Duration',0,800,10,'Transition in milliseconds'],['stiffness','Stiffness',50,400,5,'Speed of elastic return'],['damping','Damping',1,50,1,'Reduces overshoot'],['deform','Touch depth',0,12,1,'Compression when pressed'],['elasticity','Elasticity',0,100,1,'Bounce on release'],['morph','Shape morph',0,32,1,'Extra rounding on touch']],
 Rendering:[['resolution','Resolution',.4,2,.1,'Canvas scale capped at device density'],['fps','Frame limit',15,120,5,'Animation and lens updates per second']]
}
function Section({title,children,open=false}:{title:string,children:React.ReactNode,open?:boolean}){
  const [expanded,set]=useState(open)
  return <section className="lab-section"><button className="row" aria-label={title} aria-expanded={expanded} onClick={()=>set(!expanded)}>{title}<span>{expanded?'−':'+'}</span></button>
    <div hidden={!expanded}>{children}</div></section>
}
const demos=['Dashboard','Panel','Buttons','Dock','Controls','Modal']
function Demo({demo,run}:{demo:string,run:Run|null}){
  const [tab,change]=useState(0),[modal,toggle]=useState(false),[on,set]=useState(false)
  const index=run?.scenario===6?run.tick%3:tab
  const all=demo==='Dashboard'
  const panel=<GlassPanel className="demo-panel">
    <span>{['PARK AVENUE','THURSDAY','CLIMATE'][index]}</span>
    <strong>{['7:42','3 plans','68°F'][index]}</strong>
    <p>{['Morning light · 56°F','Piano lesson at 4 PM','Living room · 44% humidity'][index]}</p>
    <svg viewBox="0 0 256 50" aria-hidden><path d="M0 40 Q35 43 60 24 T112 14 T165 18 T214 28 T256 36" stroke="#ffdd9f" fill="none" strokeWidth="3"/></svg>
  </GlassPanel>
  return <div className={'demo scene-'+run?.scenario}>
    {(all||demo==='Panel')&&panel}
    {run?.scenario===2&&<div className="demo-scroll">{Array.from({length:6},(_,i)=><div key={i}>{panel}</div>)}</div>}
    {run?.scenario===3&&<div className="demo-many">{Array.from({length:8},(_,i)=><GlassButton key={i}>Room {i+1}</GlassButton>)}</div>}
    {(demo==='Controls'||all&&!run)&&<GlassControls/>}
    {(all||demo==='Buttons'||demo==='Modal')&&<div className="buttons">
      <GlassButton onClick={()=>toggle(true)}>Open light</GlassButton>
      {demo!=='Modal'&&<GlassButton className="round" aria-label="Favorite" aria-pressed={on} onClick={()=>set(!on)}>{on?'★':'☆'}</GlassButton>}
      {demo==='Buttons'&&<GlassButton disabled>Off</GlassButton>}</div>}
    {(all||demo==='Dock')&&<GlassDock names={['Home','Plans','Rooms']} index={index} select={change}/>}
    {(modal||run?.scenario===5&&run.tick%2===1)&&<GlassModal close={()=>toggle(false)}/>}
  </div>
}
const library=key+'.presets'
function list():[string,Material][]{
  try{return JSON.parse(localStorage.getItem(library)??'[]').map(([n,v]:[string,unknown])=>[String(n),validate(v)])}catch{return []}
}
export function Lab(){
  const [m,set]=useState(load),[background,sky]=useState(environments[0]),[demo,select]=useState(demos[0])
  const [compare,split]=useState(false),[active,report]=useState(''),[run,setRun]=useState<Run|null>(null)
  const [name,rename]=useState(''),[presets,store]=useState(list),[notice,say]=useState('')
  function patch(change:Partial<Material>){set({...m,...change});say('')}
  function save(apply:boolean){
    try{
      if(apply){localStorage.setItem(key,JSON.stringify(m));say('Applied on this device.');return}
      const next:[string,Material][]=[[name.trim(),m],...presets.filter(([n])=>n!==name.trim())]
      localStorage.setItem(library,JSON.stringify(next));store(next);say('Saved on this device.')
    }catch{say('Storage unavailable. Export a file instead.')}
  }
  const options=run?{...m,quality:'High' as const,engine:run.engine,adaptive:false,enabled:true}:m
  const columns=compare&&!run?engines:[undefined]
  const disabled=(k:string)=>!compare&&(k==='fresnel'?!active.startsWith('WebGL'):['curve','thickness','strength','index','dispersion','distortion'].includes(k)&&active.startsWith('CSS'))
  return <div className="laboratory">
    <header><a href="/">← 447</a><h1>Glass Lab</h1><span>{active} · {m.quality}</span><button className="primary" disabled={!!run} onClick={()=>save(true)}>Apply to Dashboard</button></header>
    <div className="bench">
    <div className="play">
      <div className="toolbar"><select aria-label="Environment" disabled={!!run} value={background} onChange={e=>sky(e.target.value)}>{environments.map(n=><option key={n}>{n}</option>)}</select>
        <select aria-label="Component" disabled={!!run} value={demo} onChange={e=>select(e.target.value)}>{demos.map(n=><option key={n}>{n}</option>)}</select>
        <button disabled={!!run} aria-pressed={compare} onClick={()=>split(!compare)}>Side by side</button>
      </div>
      <GlassProvider value={options} lab onEngine={report}>
        <div className={'lab-stage '+(columns.length>1?'three':'')}>
          <Sky name={run&&background==='Drift'?'Spectrum':background} m={options} tiles={columns.length} animate={run?.scenario===1}/>
          {columns.map(mode=><div className="lab-cell" data-force={mode} key={mode??'solo'}>
            <span>{mode?mode+(!available(mode)?' → CSS':''):run?scenarios[run.scenario]+' · '+run.engine:'447   /   Preview'}</span>
            <Demo demo={run?'Dashboard':demo} run={run}/>
          </div>)}
        </div>
      </GlassProvider>
      <footer role="status">{notice||'Local preview  ·  Optical effects are approximations. WebGL samples the scene behind the controls.'}</footer>
    </div>
    <div className="inspector">
      <fieldset disabled={!!run}>
        <label className="row">Liquid Glass<input type="checkbox" checked={m.enabled} onChange={()=>patch({enabled:!m.enabled})}/></label>
        <label className="row">Quality<select value={m.quality} onChange={e=>set(preset(e.target.value as Material['quality']))}>{qualities.map(q=><option key={q}>{q}</option>)}</select></label>
        <div className="engine">{engines.map(e=><button disabled={!available(e)} key={e} aria-pressed={m.quality==='Auto'?active.startsWith(e):m.engine===e} onClick={()=>patch({engine:e,quality:e==='CSS'?'Low':e==='SVG'?'Medium':'High'})}>{e}</button>)}</div>
        <p>Auto uses browser capabilities and frame pacing. Manual engines retain your slider values.</p>
      </fieldset>
      <Section title="Performance"><Monitor m={m} setRun={setRun} active={active} background={background}/></Section>
      <fieldset disabled={!!run}>
      {Object.entries(groups).map(([title,fields])=><Section key={title} title={title} open={title==='Material'}>
        {title==='Material'&&<label className="row">Tint<input type="color" value={m.tint} onChange={e=>patch({tint:e.target.value})}/></label>}
        {fields.map(([k,label,min,max,step,help])=><label className="knob" key={k} title={help}>
          <span className="row">{label}<b>{disabled(k)?'Inactive':m[k]}</b></span>
          <input aria-label={label} type="range" min={min} max={max} step={step} disabled={disabled(k)} value={m[k]} onChange={e=>patch({[k]:+e.target.value})}/>
          <small>{help}</small>
        </label>)}
        {title==='Interaction'&&<>
          <label className="row">Pointer lighting<input type="checkbox" checked={m.pointer} onChange={()=>patch({pointer:!m.pointer})}/></label>
          <label className="row">Reduce motion<input type="checkbox" checked={m.reduced} onChange={()=>patch({reduced:!m.reduced})}/></label></>}
        {title==='Rendering'&&<label className="row">Adaptive quality<input type="checkbox" checked={m.adaptive} onChange={()=>patch({adaptive:!m.adaptive})}/></label>}
      </Section>)}
      <Section title="Presets">
        <input placeholder="Preset name" aria-label="Preset name" maxLength={48} value={name} onChange={e=>rename(e.target.value)}/>
        <button disabled={!name.trim()} onClick={()=>save(false)}>Save</button>
        {presets.map(([n,v])=><button key={n} onClick={()=>{rename(n);set(v)}}>{n}</button>)}
        <div className="row"><button onClick={()=>download('glass-preset',m)}>Export JSON</button>
        <label className="upload">Import JSON<input type="file" accept=".json" onChange={async e=>{
          const file=e.target.files?.[0];e.target.value=''
          if(!file)return
          try{if(file.size>16384)throw Error();set(validate(JSON.parse(await file.text())));say('Preset imported.')}catch{say('Invalid preset. Settings unchanged.')}
        }}/></label></div>
      </Section>
      <button onClick={()=>{set(defaults);say('Defaults restored in preview.')}}>Reset material</button>
      </fieldset>
    </div></div>
  </div>
}
