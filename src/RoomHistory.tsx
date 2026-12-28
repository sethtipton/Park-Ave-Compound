import {useEffect,useState} from 'react'
import type {RoomReading,Snapshot,ThermostatReading} from './display'
import {freshHours} from './activityWeather'
import './rooms.css'

type Point=[number,number|null]
type ThermostatHistory={name:string,points:[time:number,temperature:number|null,target:number|null,heating:number|null][]}
type History={at:number,source?:string,fallback?:string[],thermostat?:ThermostatHistory|null,series:{room:string,label:string,points:Point[]}[]}
const timeZone='America/New_York'
const hour=new Intl.DateTimeFormat('en-US',{timeZone,hour:'numeric'})
const clock=new Intl.DateTimeFormat('en-US',{timeZone,hour:'numeric',minute:'2-digit'})
const weekday=new Intl.DateTimeFormat('en-US',{timeZone,weekday:'short'})
const format=new Intl.NumberFormat('en-US',{maximumFractionDigits:1})
const display=(r:RoomReading,v=r.value)=>v==null?'—':format.format(v)+(r.unit===r.label?'':r.unit==='lx'?' lx':r.unit)

function useHistory(hours:number){
  const [history,set]=useState<History|null>()
  useEffect(()=>{
    set(undefined)
    if(!hours)return
    const controller=new AbortController()
    let busy=false
    async function refresh(){
      if(busy||document.hidden)return
      busy=true
      try{
        const res=await fetch('/park-history',{headers:{'X-Park-View':'rooms','X-Park-Hours':String(hours)},signal:controller.signal})
        if(!res.ok)throw Error()
        const data=await res.json()
        if(!controller.signal.aborted)set(data)
      }catch{if(!controller.signal.aborted)set(null)}
      finally{busy=false}
    }
    refresh()
    const timer=setInterval(refresh,60000)
    document.addEventListener('visibilitychange',refresh)
    return ()=>{clearInterval(timer);controller.abort();document.removeEventListener('visibilitychange',refresh)}
  },[hours])
  return history
}

type Run={v:number,x:number,end:number}
function intervals(points:Point[],at:number,hours:number):Run[]{
  const span=hours*3600000,start=at-span
  return points.flatMap(([t,v],i)=>{
    const end=points[i+1]?.[0]??at
    return end<=start||v===null?[]:[{v,x:100*Math.max(0,t-start)/span,end:100*(end-start)/span}]
  })
}
function trace(runs:Run[],low:number,high:number,binary=false){
  const y=(v:number)=>high===low?50:92-84*(v-low)/(high-low)
  let line='',bars=''
  runs.forEach(({x,end,v},i)=>{
    line+=(runs[i-1]?.end===x?'V'+y(v):'M'+x+' '+y(v))+'H'+end
    if(binary&&v)bars+='M'+x+' 92V8H'+end+'V92Z'
  })
  return {line,bars,low,high}
}

const dateLabel=new Intl.DateTimeFormat('en-US',{timeZone,month:'short',day:'numeric'})
function Axis({hours,at}:{hours:number,at:number}){
  return <div className="room-axis">{[1,.5,0].map(f=><span key={f}>{f?
    (hours>24?dateLabel:hours===1?clock:hour).format(at-hours*3600000*f):'Now'}</span>)}</div>
}

const palette=[['var(--park-temperature)','var(--park-blue)'],['var(--park-coral)','var(--park-green)'],['var(--park-pink)','var(--park-violet)'],['var(--park-lime)','var(--park-cyan)']]
type Series={color:string,value:string,runs:Run[],low:number,high:number}
function scale(series:Series[]){
  const active=series.filter(s=>s.runs.length)
  if(!active.length)return {low:0,high:1,empty:true}
  const low=Math.floor(Math.min(...active.map(s=>s.low)))
  const high=Math.ceil(Math.max(...active.map(s=>s.high)))
  return {low:low===high?low-1:low,high:high===low?high+1:high,empty:false}
}
function thermostatPlot(t:ThermostatReading,history:History|null|undefined,at:number,hours:number,cursor:number){
  const records=history?.thermostat
  const points=records?.name===t.name?records.points:[]
  const instant=at-hours*3600000*(1-cursor/100)
  const selected=points.filter(p=>p[0]<=instant).at(-1)
  function series(index:1|2,current:number|undefined,color:string){
    const fahrenheit=(v?:number|null)=>v==null?null:t.unit==='°C'?v*1.8+32:v
    const runs=intervals(points.map(p=>[p[0],fahrenheit(p[index])]),at,hours)
    const values=runs.map(run=>run.v)
    const v=fahrenheit(cursor===100||!history?current:selected?.[index])
    return {color,runs,low:Math.min(...values),high:Math.max(...values),value:v==null?'—':format.format(v)+'°F'}
  }
  const heat=intervals(points.map(p=>[p[0],p[3]]),at,hours)
  const minutes=Math.round(heat.reduce((n,r)=>n+(r.v?r.end-r.x:0),0)*hours*.6)
  const action=cursor===100||!history?t.action:selected?.[3]===1?'heating':selected?.[3]===0?'no heat':''
  const unknown=Math.max(0,Math.round((100-heat.reduce((n,r)=>n+r.end-r.x,0))*hours*.6))
  return {name:t.name,heat,minutes,unknown,action:action||'unknown',
    temperature:series(1,t.current_temperature,'var(--park-thermostat)'),
    target:series(2,t.mode==='off'?undefined:t.temperature??t.target_temp_low,'var(--park-ink)')}
}

function Climate({rows,hours,at,cursor,thermostat:t}:{rows:Series[][],hours:number,at:number,cursor:number,thermostat?:ReturnType<typeof thermostatPlot>}){
  const scales=[scale([...rows.map(row=>row[0]),...(t?[t.temperature,t.target]:[])]),scale(rows.map(row=>row[1]))]
  function ticks(i:number){
    const {low,high,empty}=scales[i]
    return <div className="room-scale">{!empty&&[high,(high+low)/2,low].map(n=>
      <span key={n}>{format.format(n)}{i?'%':'°'}</span>)}</div>
  }
  return <figure className="climate">
    <figcaption><span>Temperature °F</span><span>Humidity %</span></figcaption>
    <div className="room-plot">
      {ticks(0)}
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        <path d="M0 8H100M0 50H100M0 92H100M25 0V100M50 0V100M75 0V100" stroke="var(--park-line)" fill="none" vectorEffect="non-scaling-stroke"/>
        {rows.map((pair,k)=>pair.map(({color,runs},i)=>{
          const {low,high}=scales[i]
          return <path key={k+'-'+i} d={trace(runs,low,high).line} fill="none" stroke={color}
            strokeDasharray={i?'5 4':undefined} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>
        }))}
        {t&&[t.temperature,t.target].map(({color,runs},i)=>
          <path key={color} className={i?'setpoint-line':'thermostat-line'} d={trace(runs,scales[0].low,scales[0].high).line}
            stroke={color} strokeWidth={i?2:4} strokeDasharray={i?'9 5':undefined} fill="none" vectorEffect="non-scaling-stroke"/>)}
        {cursor<100&&<path d={'M'+cursor+' 0V100'} stroke="var(--park-ink)" vectorEffect="non-scaling-stroke"/>}
      </svg>
      {ticks(1)}
      {t&&<div className="heat-track" aria-hidden>
        {t.heat.map(r=><i key={r.x} className={r.v?'heat-on':''} style={{left:r.x+'%',width:(r.end-r.x)+'%'}}/>)}
        {cursor<100&&<b style={{left:cursor+'%'}}/>}
      </div>}
      <Axis hours={hours} at={at}/>
    </div>
    {t&&<div className="thermostat-key">
      <span style={{color:t.temperature.color}}>{t.name} <b>{t.temperature.value}</b></span>
      <span>Setpoint <b>{t.target.value}</b></span>
      <span className="heat-key">Heat call · {t.action}{t.heat.length?' · '+t.minutes+' min recorded':' · No history'}{t.unknown>0&&t.heat.length>0?' · '+t.unknown+' min unknown':''}</span>
    </div>}
  </figure>
}

export function Rooms({snapshot}:{snapshot:Snapshot}){
  const [hours,range]=useState(24)
  const daily=useHistory(24),long=useHistory(hours>24?hours:0)
  const history=hours>24?long:daily
  const [cursor,move]=useState(100)
  const readings=snapshot.rooms??[]
  const at=history?.at??Date.now()
  const instant=at-hours*3600000*(1-cursor/100)
  const highlight=cursor===100?'Now':(hours>24?weekday.format(instant)+' ':'')+clock.format(instant)
  const motionAt=daily?.at??Date.now()
  const rooms=[...new Set(readings.map(r=>r.room))].map((room,k)=>{
    const reading=(label:string)=>readings.find(r=>r.room===room&&r.label===label)
    const points=(data:History|null|undefined,label:string)=>data?.series.find(s=>s.room===room&&s.label===label)?.points??[]
    const pair=['Temperature','Humidity'].map((label,i)=>{
      const series=points(history,label),r=reading(label)
      const runs=intervals(series,at,hours)
      const values=runs.map(run=>run.v)
      const low=Math.min(...values),high=Math.max(...values)
      const picked=series.filter(([t])=>t<=instant).at(-1)?.[1]??null
      const value=r?display(r,cursor===100||!history?r.value:picked):'—'
      const bounds=!runs.length||!r?'No history':low===high?'Steady':format.format(low)+' – '+display(r,high)
      return {label,value,bounds,low,high,runs,color:palette[k%palette.length][i],live:r?.value!=null}
    })
    const motion=reading('Motion')
    const activity=trace(intervals(points(daily,'Motion'),motionAt,24),0,1,true)
    return {room,pair,motion,activity}
  }).filter(r=>r.pair.some(c=>c.live||c.runs.length)||r.motion?.value!=null)
  const thermostat=snapshot.thermostats?.[0]
  const plot=thermostat?thermostatPlot(thermostat,history,at,hours,cursor):undefined
  if(!rooms.length&&!plot)return <p>Room sensors unavailable</p>
  return <section className="room-data" aria-label="Indoor climate">
    <div className="room-title">
      <select aria-label="Climate history range" value={hours} onChange={e=>{range(+e.target.value);move(100)}}>
        {[1,6,12,24,72,168].map(h=><option key={h} value={h}>{h===1?'1 hour':h<=24?h+' hours':h/24+' days'}</option>)}
      </select>
      {history?<label>{highlight}<input type="range" min={0} max={100} step={.1} value={cursor}
        aria-label="Inspect climate history" aria-valuetext={highlight} onChange={e=>move(+e.target.value)}/></label>:
        <span>{history===null?'History unavailable':'Loading…'}</span>}
    </div>
    {history?.source&&<small className="history-source">{history.source==='Recorder'?'Home Assistant Recorder · Voyager unavailable':'Voyager'+(history.fallback?.length?' · Recorder for '+history.fallback.join(', '):'')} · Gaps indicate missing data</small>}
    <Climate thermostat={plot} rows={rooms.map(r=>r.pair)} hours={hours} at={at} cursor={cursor}/>
    {rooms.map(({room,pair,motion,activity})=><details className="home-fold room-fold" key={room}>
      <summary><b>{room}</b>{pair.map(c=><span key={c.label} style={{color:c.color}} aria-label={c.label+' '+c.value}>
        <i/>{c.value}</span>)}</summary>
      <div className="room-bounds">{pair.map(c=><span key={c.label} style={{color:c.color}}>{c.bounds}</span>)}</div>
      <Climate rows={[pair]} hours={hours} at={at} cursor={cursor}/>
      {motion&&<figure className="motion"><figcaption>Motion · 24 hours <b>{motion.value==null?'Unavailable':motion.value?'Detected':'Clear'}</b></figcaption>
        {activity.line?<><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          <path d={activity.bars} fill="currentColor" opacity=".45"/>
          <path d={activity.line} stroke="currentColor" fill="none" vectorEffect="non-scaling-stroke"/>
        </svg><Axis hours={24} at={motionAt}/></>:<small>{daily===undefined?'Loading…':'No motion history'}</small>}
      </figure>}
    </details>)}
  </section>
}

function WeatherMark({condition:c=''}:{condition?:string}){
  const sun=c==='sunny',moon=c==='clear-night',part=c==='partlycloudy'
  return <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {(sun||part)&&<g stroke="var(--park-sun)" transform={part?'translate(3 0) scale(.72)':''}><circle cx="16" cy="16" r="6" fill="var(--park-sun)"/>
      <path d="M16 3v3m0 20v3M3 16h3m20 0h3M7 7l2 2m14 14 2 2M7 25l2-2M23 9l2-2"/></g>}
    {moon?<path d="M24 23A12 12 0 0 1 12 4a12 12 0 1 0 12 19Z" fill="var(--park-moon)"/>:
      c==='fog'?<path d="M6 10H24M3 16H28M8 22H25"/>:
      c.includes('wind')?<path d="M3 12h15a4 4 0 1 0-4-4M6 17h19a3 3 0 1 0-3-3M3 22h12a3 3 0 1 1-3 3"/>:
      !sun&&<>{c&&c!=='exceptional'?<path d="M8 22a5 5 0 0 1-1-10 8 8 0 0 1 15 1 4.6 4.6 0 0 1 2 9Z" fill="var(--park-cloud-fill)" stroke="var(--park-cloud-edge)"/>:<path d="M10 16h12"/>}
        {c.includes('lightning')?<path d="M17 17l-5 7h5l-3 6 8-9h-5l3-4" fill="var(--park-sun)" stroke="var(--park-sun)"/>:
          /snow|hail/.test(c)?<path d="M9 26h.1m6 2h.1m6-2h.1" strokeWidth="3"/>:
          /rain|pour/.test(c)&&<path d="M10 25l-2 4m9-4-2 4m9-4-2 4" stroke="var(--park-rain)"/>}</>}
  </svg>
}

export function Hourly({snapshot}:{snapshot:Snapshot}){
  const rows=freshHours(snapshot,Date.now())
  const [selected,pick]=useState<number>()
  const active=rows.find(h=>h.at===selected)
  if(!rows.length)return null
  return <section className="home-hours"><b>Hourly at home</b>
    <div className="park-hours" aria-label="Hourly forecast at home">
      {rows.map((h,i)=><button key={h.at}
        className={i>0&&weekday.format(h.at)!==weekday.format(rows[i-1].at)?'day-start':undefined}
        aria-pressed={selected===h.at} onClick={()=>pick(selected===h.at?undefined:h.at)}
        aria-label={[weekday.format(h.at),hour.format(h.at),h.condition,h.tempF!=null?h.tempF+'°F':''].join(' ')}>
        <small>{hour.format(h.at)}</small>
        <WeatherMark condition={h.condition}/><b>{h.tempF!=null?h.tempF+'°':'—'}</b>
      </button>)}
    </div>
    {active&&<div role="status">{[weekday.format(active.at)+' '+hour.format(active.at),active.condition?.replaceAll('-',' '),
      active.windMph!=null?'Wind '+active.windMph+' mph':'',active.precipPct!=null?active.precipPct+'% precipitation':''].filter(Boolean).join(' · ')}</div>}
  </section>
}
