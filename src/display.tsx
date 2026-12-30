import {useEffect,useState} from 'react'
import type {Reading} from './fixture'

const paths={
  calendar:'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M7 14h2m4 0h2m-8 3h2',
  grip:'M9 6h.2M15 6h.2M9 12h.2M15 12h.2M9 18h.2M15 18h.2',
  close:'M6 6l12 12M6 18 18 6',
  minus:'M5 12h14',
  plus:'M5 12h14M12 5v14',
  next:'M9 6l6 6-6 6',
  climate:'M9 13V5a3 3 0 0 1 6 0v8a5 5 0 1 1-6 0ZM12 9v8m-1 0a1 1 0 1 0 2 0 1 1 0 1 0-2 0M18 6h2m-2 4h2',
  water:'M12 2C10 6 5 10 5 14a7 7 0 1 0 14 0C19 10 14 6 12 2ZM9 14q0 3 3 3',
  energy:'M14 2 4 14h7l-1 8 10-13h-7Z',
  pause:'M8 5v14M16 5v14',
  play:'M6 4 20 12 6 20Z',
  stop:'M5 5H19V19H5Z',
  scene:'M3 4h18v16H3ZM3 16l5-6 5 5 3-3 5 5M16 8h.1',
  house:'M3 11 12 3l9 8M5 10v10h5v-6h4v6h5V10',
  compass:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM16.5 7.5l-3 6-6 3 3-6Z',
  expand:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
  shrink:'M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5',
  day:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  dusk:'M2 16h20M5 20h14M6 16a6 6 0 0 1 12 0M9 4l3 3 3-3M12 2v5M3 9l2 2M21 9l-2 2',
  night:'M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z',
  auto:'M2 16h20M5 20h14M6 16a6 6 0 0 1 12 0M12 4v2M3 8l2 2m14 0 2-2',
  back:'M20 12H4m7-7-7 7 7 7',
  camera:'M3 7h5l2-3h4l2 3h5v13H3ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z'
}
export function Icon({name}:{name:keyof typeof paths}){
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={paths[name]}/></svg>
}

export function Clock({zone,children}:{zone:string,children?:React.ReactNode}){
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
    <div>{now.toLocaleDateString('en-US',{timeZone:zone,weekday:'long',month:'long',day:'numeric'})}{children}</div>
  </div>
}

export function Fullscreen({label=false}:{label?:boolean}){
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
  }}><Icon name={full?'shrink':'expand'}/>{label&&<span>{title}</span>}</button>
}

export type RoomReading={room:string,bedroom?:boolean,label:string,unit:string,value:number|null}
export type ThermostatReading={name:string,available:boolean,unit?:string,mode?:string,action?:string,fan?:string,
  current_temperature?:number,temperature?:number,target_temp_low?:number,target_temp_high?:number,current_humidity?:number}
export type Snapshot={mediaOn?:boolean,night?:boolean,thermostats?:ThermostatReading[],rooms?:RoomReading[],hourly?:import('./activityWeather').Hour[],forecastAt?:number,status:string, rows:Reading[], weather?:import('./weather').Observation}
function ExploreTemperatures({snapshot,label}:{snapshot:Snapshot,label:string}){
  const rooms=snapshot.rooms?.filter(r=>r.label==='Temperature')??[]
  const other=snapshot.rows.filter(r=>!rooms.some(t=>t.room===r.label))
  const format=(n:number|null|undefined,unit='')=>n==null?'—':Number(n.toFixed(1))+unit
  return <aside className="explore-readings lens" aria-label={label+' Home Assistant readings'}>
    <span data-live={snapshot.status==='Live'}>{snapshot.status}</span>
    {snapshot.status==='Live'&&<>
      <dl>{rooms.map(r=><div key={r.room}><dt>{r.room}</dt><dd>{format(r.value,r.unit)}</dd></div>)}
        {other.map(r=><div key={r.label}><dt>{r.label.replace(' · forecast','')}</dt><dd>{r.value}{r.unit}</dd></div>)}
      </dl>
      {snapshot.thermostats?.map(t=>{
        const range=[t.target_temp_low,t.target_temp_high].filter(v=>v!=null).join('–')
        const target=t.temperature!=null?format(t.temperature,t.unit):range&&range+t.unit
        return <div className="explore-stat" key={t.name}>
          <Icon name="climate"/><b>{t.name} thermostat</b>
          {t.available?<><strong>{format(t.current_temperature,t.unit)}</strong>
          {target&&<em>Set to {target}</em>}<em className="stat-action">{t.action??t.mode}</em></>:'Unavailable'}
        </div>
      })}
    </>}
  </aside>
}
export function Readings({snapshot,label,explore,showRooms=false}:{snapshot:Snapshot,label:string|null,explore:boolean,showRooms?:boolean}){
  if(!label)return explore?<div className="offline">Sensors not connected</div>:null
  if(showRooms&&explore)return <ExploreTemperatures snapshot={snapshot} label={label}/>
  const live=snapshot.status==='Live'
  const rows=explore?snapshot.rows:snapshot.rows.filter(r=>r.value!=='Unavailable'&&r.value!=='Unknown').slice(0,2)
  return <aside aria-label={label+' Home Assistant readings'}>
    <span data-live={live}>{snapshot.status}</span>
    {live && <dl>{rows.map(({label,value,unit})=>
      <div key={label}><dt>{label}</dt><dd>{value}{unit && ' '+unit}</dd></div>)}</dl>}
  </aside>
}
