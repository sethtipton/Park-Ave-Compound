import {useEffect,useRef,useState} from 'react'
import {capability,engines,type Engine,type Material} from './material'
import {available} from './Glass'
export const scenarios=['Static dashboard','Animated background','Scrolling content','Multiple components','Continuous interaction','Modal transitions','Navigation transitions','Large surfaces']
export function download(name:string,data:unknown){
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
  const a=document.createElement('a');a.href=url;a.download=name+'.json';a.click()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}
function stats(times:number[],long:number|null){
  const sorted=[...times].sort((a,b)=>a-b)
  const total=times.reduce((a,b)=>a+b,0)
  const bytes=(performance as Performance&{memory?:{usedJSHeapSize:number}}).memory?.usedJSHeapSize
  return {fps:Math.round(1000*times.length/total),p95ms:+sorted[Math.ceil(times.length*.95)-1].toFixed(1),
    delayed:times.filter(n=>n>25).length,longTasks:long,heapMB:bytes?Math.round(bytes/1048576):null,
    frames:times.length,elapsedMs:Math.round(total),viewport:[innerWidth,innerHeight],screen:[screen.width,screen.height],dpr:devicePixelRatio}
}
export type Run={engine:Engine,scenario:number,tick:number}
type Result=ReturnType<typeof stats>&{engine:string,scenario:string,settings:Material}
export function Monitor({setRun,m,active,background}:{setRun:(v:Run|null)=>void,m:Material,active:string,background:string}){
  const [running,start]=useState(false),[live,watch]=useState(false),[scene,choose]=useState(0)
  const [results,save]=useState<Result[]>([]),[sample,show]=useState<ReturnType<typeof stats>>()
  const [current,rate]=useState<number>()
  const chart=useRef<SVGPolylineElement>(null)
  const config=useRef({m,background,active});config.current={m,background,active}
  useEffect(()=>{
    if(!live&&!running)return
    const queue=engines.filter(available)
    let index=0,id=0,last=0,begin=0,reported=0,tick=-1,long:number|null=null
    const times:number[]=[]
    let observer:PerformanceObserver|undefined
    if(window.PerformanceObserver?.supportedEntryTypes?.includes('longtask')){
      long=0;observer=new PerformanceObserver(list=>{long=(long??0)+list.getEntries().length})
      observer.observe({entryTypes:['longtask']})
    }
    function frame(t:number){
      if(document.hidden){start(false);watch(false);return}
      if(!begin){begin=t;last=t;times.length=0;tick=-1;if(long!==null)long=0}
      const elapsed=t-begin
      if(running){
        const step=Math.floor(elapsed/500)
        if(tick!==step&&(tick<0||scene===5||scene===6)){tick=step;setRun({scenario:scene,engine:queue[index],tick})}
        const preview=document.querySelector<HTMLElement>('.lab-stage')!
        if(scene===2){const list=preview.querySelector('.demo-scroll');if(list)list.scrollTop=(1-Math.cos(elapsed*.003))*300}
        if(scene===4){
          const b=preview.getBoundingClientRect()
          preview.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,clientX:b.x+b.width*(.5+.16*Math.sin(elapsed*.005)),clientY:b.y+b.height*.45}))
        }
      }
      if(elapsed>=600&&t>last)times.push(t-last)
      if(!running&&times.length>300)times.shift()
      last=t
      if(times.length&&t-reported>=350){
        reported=t;show(stats(times,long))
        const recent=times.slice(-15)
        rate(Math.round(recent.length*1000/recent.reduce((a,b)=>a+b,0)))
        chart.current?.setAttribute('points',times.slice(-100).map((v,i)=>[i*3,54-Math.min(54,v)].join(',')).join(' '))
      }
      if(running&&elapsed>=4600&&times.length){
        const result={...stats(times,long),engine:config.current.active,requested:queue[index],scenario:scenarios[scene],
          settings:config.current.m,background:config.current.background,capabilities:{...capability},date:new Date().toISOString()}
        save(old=>[...old.slice(-47),result])
        if(++index>=queue.length){start(false);return}
        begin=0
      }
      id=requestAnimationFrame(frame)
    }
    id=requestAnimationFrame(frame)
    const stop=()=>{if(document.hidden){start(false);watch(false)}}
    document.addEventListener('visibilitychange',stop)
    return ()=>{cancelAnimationFrame(id);observer?.disconnect();document.removeEventListener('visibilitychange',stop);setRun(null)}
  },[live,running,scene,setRun])
  return <div className="metrics">
    <div className="row"><b>{active} · {m.quality}</b><button disabled={running} onClick={()=>watch(!live)}>{live?'Stop monitor':'Live monitor'}</button></div>
    <svg viewBox="0 0 300 56" aria-label="Frame times in milliseconds, capped at 54"><path d="M0 37H300" stroke="#ffffff55" strokeDasharray="3 4"/><polyline fill="none" stroke="#86ddca" ref={chart}/></svg>
    <div className="readout">{Object.entries({'Recent FPS':current,'Average FPS':sample?.fps,'p95 ms':sample?.p95ms,'Over 25 ms':sample?.delayed,'Heap MB':sample?.heapMB,'Long tasks':sample?.longTasks}).map(([k,v])=><div key={k}>{k}<b>{v??'—'}</b></div>)}</div>
    <p>Measured browser frame callbacks. Dashed line at 16.7 ms. Heap is approximate. A dash means unavailable or unmeasured.</p>
    <p>{screen.width} × {screen.height} CSS px · {devicePixelRatio}× DPR<br/>{capability.renderer} · Hardware acceleration unverified<br/>
      {capability.blur?'Blur supported':'Opaque fallback'} · {capability.svg?'SVG candidate':'SVG fallback'} · WebGPU API {capability.gpu?'present':'absent'}</p>
    <select aria-label="Benchmark scenario" disabled={running} value={scene} onChange={e=>choose(+e.target.value)}>{scenarios.map((s,i)=><option key={s} value={i}>{s}</option>)}</select>
    <button className="primary" onClick={()=>{watch(false);start(!running)}}>{running?'Stop benchmark':'Compare supported engines'}</button>
    <p>4 seconds per engine after warm-up. Keep this tab visible.</p>
    {results.map((r,i)=><div className="row" key={i}><span>{r.scenario}<br/>{r.engine}</span><b>{r.fps} fps · {r.p95ms} ms</b></div>)}
    {!!results.length&&<button onClick={()=>download('glass-results',results)}>Export results</button>}
  </div>
}
