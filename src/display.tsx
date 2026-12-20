import {useEffect,useState} from 'react'
import type {Reading} from './fixture'

const paths={
  house:'M3 11 12 3l9 8M5 10v10h5v-6h4v6h5V10',
  compass:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM16.5 7.5l-3 6-6 3 3-6Z',
  expand:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
  shrink:'M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5',
  day:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  night:'M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z',
  auto:'M2 16h20M5 20h14M6 16a6 6 0 0 1 12 0M12 4v2M3 8l2 2m14 0 2-2',
  back:'M20 12H4m7-7-7 7 7 7',
  camera:'M3 7h5l2-3h4l2 3h5v13H3ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z'
}
export function Icon({name}:{name:keyof typeof paths}){
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={paths[name]}/></svg>
}

export function Clock({zone}:{zone:string}){
  const [now,set]=useState(()=>new Date())
  useEffect(()=>{
    let timer:number
    function refresh(){
      clearTimeout(timer)
      set(new Date())
      timer=window.setTimeout(refresh,60000-Date.now()%60000)
    }
    refresh()
    document.addEventListener('visibilitychange',refresh)
    return ()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',refresh)}
  },[])
  const [time,period]=now.toLocaleTimeString('en-US',{timeZone:zone,hour:'numeric',minute:'2-digit'}).split(/\s/)
  return <div className="clock"><time>{time}<small>{period}</small></time>
    <div>{now.toLocaleDateString('en-US',{timeZone:zone,weekday:'long',month:'long',day:'numeric'})}</div>
  </div>
}

export function Fullscreen(){
  const [full,set]=useState(!!document.fullscreenElement)
  const [failed,fail]=useState(false)
  useEffect(()=>{
    const sync=()=>set(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange',sync)
    return ()=>document.removeEventListener('fullscreenchange',sync)
  },[])
  if(!document.fullscreenEnabled||failed)return null
  const title=full?'Exit full screen':'Full screen'
  return <button className="full" title={title} aria-label={title} onClick={async()=>{
    try{if(full)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
    catch{fail(true)}
  }}><Icon name={full?'shrink':'expand'}/></button>
}

export type Snapshot={status:string, rows:Reading[]}
export function Readings({snapshot,label,explore}:{snapshot:Snapshot,label:string|null,explore:boolean}){
  if(!label)return explore?<div className="offline">Sensors not connected</div>:null
  const live=snapshot.status==='Live'
  const rows=explore?snapshot.rows:snapshot.rows.filter(r=>r.value!=='Unavailable'&&r.value!=='Unknown').slice(0,2)
  return <aside aria-label={label+' Home Assistant readings'}>
    <span data-live={live}>{snapshot.status}</span>
    {live && <dl>{rows.map(({label,value,unit})=>
      <div key={label}><dt>{label}</dt><dd>{value}{unit && ' '+unit}</dd></div>)}</dl>}
  </aside>
}
