import {useEffect,useLayoutEffect,useRef,useState,type ReactNode,type ButtonHTMLAttributes} from 'react'
import {addAfterEffect} from '@react-three/fiber'
import {capability,load,type Engine,type Material} from './material'
import {shader,release,refraction} from './optics'
import './glass.css'

const targets='.lens,.park-bar,.park-sheet,.wx-toggle,#weather-panel,.explore .dock,nav .full,nav .switch'
const motion=matchMedia('(prefers-reduced-motion: reduce)')
const solid=matchMedia('(prefers-reduced-transparency: reduce)')
let uid=0
export function available(engine:Engine){
  return engine==='SVG'?capability.svg:engine==='WebGL'?capability.webgl:true
}
export function GlassProvider({children,value,lab=false,onEngine}:{children:ReactNode,value?:Material,lab?:boolean,onEngine?:(name:string)=>void}){
  const root=useRef<HTMLDivElement>(null)
  const [saved,set]=useState(load)
  const [slow,lower]=useState(false)
  const [revision,bump]=useState(0)
  const material=value??saved
  const auto=material.quality==='Auto'
  const reduced=material.reduced||motion.matches
  const degraded=slow&&material.adaptive
  const engine=degraded?'CSS':auto&&material.engine==='CSS'&&capability.svg&&!matchMedia('(pointer:coarse)').matches?'SVG':material.engine
  const active=available(engine)?engine:'CSS'
  const enabled=material.enabled&&!solid.matches&&!!window.ResizeObserver
  const m=degraded?{...material,blur:4,pointer:false,morph:0,deform:0}:material
  const state=enabled?active:'Off'
  useEffect(()=>{
    const refresh=()=>{set(load());bump(n=>n+1)}
    const lose=()=>{capability.webgl=false;bump(n=>n+1)}
    window.addEventListener('pageshow',refresh)
    window.addEventListener('storage',refresh);window.addEventListener('lenschange',refresh)
    window.addEventListener('lensloss',lose);window.addEventListener('lensrestore',refresh)
    motion.addEventListener?.('change',refresh);solid.addEventListener?.('change',refresh)
    return ()=>{
      window.removeEventListener('pageshow',refresh)
      window.removeEventListener('storage',refresh);window.removeEventListener('lenschange',refresh)
      window.removeEventListener('lensloss',lose);window.removeEventListener('lensrestore',refresh)
      motion.removeEventListener?.('change',refresh);solid.removeEventListener?.('change',refresh)
      release()
    }
  },[])
  useEffect(()=>{lower(false)},[material.quality,material.engine,material.adaptive])
  useLayoutEffect(()=>{
    const host=root.current!
    onEngine?.(state+(degraded?' · reduced':''))
    const css=host.style
    const vars={tint:m.tint,alpha:m.opacity+'%',blur:m.blur+'px',sat:m.saturation+'%',rim:m.border+'px',rad:m.radius+'px',
      edge:m.edge/100,shine:m.shine/100,angle:m.direction+'deg',shade:m.shadow/100,soft:m.softness+'px',ms:(reduced?0:m.duration)+'ms'}
    for(const [k,v] of Object.entries(vars))css.setProperty('--lg-'+k,String(v))
    if(!enabled)return
    const defs=host.querySelector('defs')!
    const items=new Map<HTMLElement,{canvas?:HTMLCanvasElement,id:string,mode:Engine,r:number}>()
    let frame=0,scanFrame=0,last=0,lastUpload=-Infinity,source:HTMLCanvasElement|null=null,dirty=true
    let pressAnimation:Animation|undefined
    let px=-9999,py=-9999,pressed:HTMLElement|null=null,start=0,slowCount=0
    let sampleId=0
    // Bound performance sampling to a short burst after interaction, even on CSS.
    function sample(){
      if(sampleId||!m.adaptive||degraded||document.hidden)return
      let since=0,count=0
      function measure(t:number){
        if(!since)since=t
        if(document.hidden){sampleId=0;return}
        if(t-since<1200){count++;sampleId=requestAnimationFrame(measure)}
        else{sampleId=0;if(count<28)lower(true)}
      }
      sampleId=requestAnimationFrame(measure)
    }
    const resize=new ResizeObserver(()=>queueScan())
    const scan=()=>{
      scanFrame=0
      const surfaces=Array.from(host.querySelectorAll<HTMLElement>(targets))
      for(const [el,item] of items)if(!surfaces.includes(el)){resize.unobserve(el);item.canvas?.remove();items.delete(el)}
      let filters=''
      for(const el of surfaces){
        const requested=el.closest<HTMLElement>('[data-force]')?.dataset.force as Engine|undefined
        const mode=requested&&available(requested)?requested:active
        el.dataset.optic=mode
        const r=Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius)||0,el.offsetHeight/2,el.offsetWidth/2)
        let item=items.get(el)
        if(!item){item={id:'liquid'+(++uid),mode,r};items.set(el,item);resize.observe(el)}
        item.r=r;item.mode=mode
        if(mode==='SVG'&&el.offsetWidth&&el.offsetHeight){
          filters+=refraction(el.offsetWidth,el.offsetHeight,r,m,item.id)
          el.style.setProperty('--lg-map','url(#'+item.id+')')
        }
        if(mode==='WebGL'&&!item.canvas){
          item.canvas=document.createElement('canvas')
          item.canvas.className='lens-pixels'
          item.canvas.setAttribute('aria-hidden','true')
          el.prepend(item.canvas)
        }
        if(mode!=='WebGL'&&item.canvas){item.canvas.remove();item.canvas=undefined}
      }
      if(defs.innerHTML!==filters)defs.innerHTML=filters
      source=host.querySelector(lab?'canvas.lab-sky':'main canvas:not(.lens-pixels)')
      dirty=true
      if(lab&&source&&[...items.values()].some(i=>i.canvas))upload()
      schedule()
    }
    function queueScan(){if(!scanFrame)scanFrame=requestAnimationFrame(scan)}
    function upload(){
      if(!source?.width||!source.height)return
      try{shader().upload(source);dirty=true}catch{window.dispatchEvent(new Event('lensloss'))}
    }
    let prev=0
    function draw(t:number){
      frame=0
      if(!dirty)return
      if(t-last<1000/m.fps-1){schedule();return}
      if(prev&&t-prev>55&&t-prev<200&&m.fps>=30){if(++slowCount>15)lower(true)}else slowCount=Math.max(0,slowCount-1)
      last=prev=t
      dirty=false
      const scene=source?.getBoundingClientRect()
      for(const [el,item] of items){
        const b=el.getBoundingClientRect()
        if(!b.width||!b.height)continue
        const x=(px-b.x)/b.width,y=(py-b.y)/b.height,inside=x>=0&&x<=1&&y>=0&&y<=1
        const lx=inside&&m.pointer&&!reduced?x:-1,ly=lx<0?-1:y
        el.style.setProperty('--lg-light',lx<0?'24% 0%':(100*x)+'% '+(100*y)+'%')
        if(item.canvas&&scene)shader().paint(item.canvas,b,scene,m,item.r,lx,ly,pressed===el?1:0)
      }
    }
    function schedule(){dirty=true;if(!frame)frame=requestAnimationFrame(draw)}
    const pointer=(e:PointerEvent)=>{
      if(e.type==='pointerdown')sample()
      if(reduced)return
      px=e.clientX;py=e.clientY
      if(e.type==='pointerdown'){
        pressed=(e.target as Element).closest<HTMLElement>(targets)
        start=performance.now()
        pressAnimation?.cancel()
        pressAnimation=pressed?.animate?.([{scale:'1'},{scale:String(1-m.deform*.006),borderRadius:(m.radius+m.morph)+'px'}],{duration:m.duration/2,fill:'forwards'})
      }else if(e.type!=='pointermove'&&pressed){
        const el=pressed
        pressAnimation?.cancel()
        const d=m.duration*Math.max(.6,Math.min(2,180/m.stiffness))
        const k=m.deform*.006*Math.min(1,(performance.now()-start)/80+.4)
        el.animate?.([{scale:String(1-k),borderRadius:(m.radius+m.morph)+'px'},{scale:String(1+k*m.elasticity/Math.max(30,m.damping*5))},{scale:'1'}],{duration:d,easing:'ease-out'})
        pressed=null
      }
      if(m.pointer||pressed||e.type!=='pointermove')schedule()
    }
    const watcher=new MutationObserver(records=>{
      if(records.some(r=>[...Array.from(r.addedNodes),...Array.from(r.removedNodes)].some(n=>n instanceof HTMLElement&&!n.matches('.lens-pixels'))))queueScan()
    })
    watcher.observe(host,{subtree:true,childList:true})
    const update=()=>{
      const t=performance.now()
      if([...items.values()].some(i=>i.canvas)&&t-lastUpload>=1000/m.fps-1){
        lastUpload=t;upload();schedule()
      }
    }
    const off=lab?()=>{}:addAfterEffect(update)
    host.addEventListener('skyframe',update)
    const events=['pointermove','pointerdown','pointerup','pointercancel'] as const
    events.forEach(k=>window.addEventListener(k,pointer))
    window.addEventListener('scroll',schedule,true)
    scan()
    return ()=>{
      cancelAnimationFrame(sampleId);pressAnimation?.cancel();off();resize.disconnect();watcher.disconnect();cancelAnimationFrame(frame);cancelAnimationFrame(scanFrame)
      window.removeEventListener('scroll',schedule,true);host.removeEventListener('skyframe',update)
      events.forEach(k=>window.removeEventListener(k,pointer))
      for(const [el,item] of items){item.canvas?.remove();delete el.dataset.optic;el.style.removeProperty('--lg-map')}
      defs.innerHTML=''
    }
  },[material,state,lab,revision,reduced,degraded])
  return <div ref={root} className="glass-root" data-material={state} data-motion={!reduced}>
    <svg width="0" height="0" style={{position:'absolute'}} aria-hidden><defs/></svg>{children}
  </div>
}
export function GlassPanel({children,className=''}:{children:ReactNode,className?:string}){
  return <section className={'lens g-panel '+className}>{children}</section>
}
export function GlassButton(props:ButtonHTMLAttributes<HTMLButtonElement>){
  return <button {...props} className={'lens g-button '+(props.className??'')}/>
}
export function GlassDock({names,index,select}:{names:string[],index:number,select:(n:number)=>void}){
  return <div className="lens g-dock"><i style={{width:100/names.length+'%',transform:'translateX('+100*index+'%)'}}/>
    {names.map((n,i)=><button key={n} aria-pressed={i===index} onClick={()=>select(i)}>{n}</button>)}</div>
}
export function GlassControls(){
  const [on,toggle]=useState(true),[level,set]=useState(60)
  return <GlassPanel className="g-controls"><label>Porch light <input type="checkbox" role="switch" checked={on} onChange={()=>toggle(!on)}/></label>
    <label>{on?level+'%':'Off'}<input aria-label="Brightness" type="range" disabled={!on} value={level} onChange={e=>set(+e.target.value)}/></label></GlassPanel>
}
export function GlassModal({close}:{close:()=>void}){
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{const dialog=ref.current!;dialog.showModal();return ()=>dialog.close()},[])
  return <dialog ref={ref} className="lens g-panel" onCancel={close}><h2>Porch light</h2><GlassControls/><button onClick={close}>Done</button></dialog>
}
