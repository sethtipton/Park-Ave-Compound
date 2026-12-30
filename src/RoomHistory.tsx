import {useEffect,useState} from 'react'
import type {RoomReading,Snapshot,ThermostatReading} from './display'
import {freshHours} from './activityWeather'
import {floorReadings} from './floorReadings'
import {comfort,preferred,humidityBand} from '../tools/nexus/comfort.mjs'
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

const palette=['var(--park-blue)','var(--park-coral)','var(--park-violet)','var(--park-green)']
type Series={room?:string,color:string,value:string,runs:Run[],low:number,high:number}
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
  const [focus,pick]=useState('')
  const selected=rows.length>1&&rows.some(pair=>pair[0].room===focus)?focus:''
  function lane(metric:number){
    const lines=rows.map(pair=>pair[metric])
    if(!metric&&t)lines.push(t.temperature,t.target)
    const bounds=scale(lines),empty=bounds.empty
    const low=metric?Math.min(bounds.low,preferred[0]-2):bounds.low
    const high=metric?Math.max(bounds.high,preferred[1]+2):bounds.high
    const y=(v:number)=>92-84*(v-low)/(high-low)
    const tight=metric&&high-low>42
    const unit=metric?'%':'°'
    return <div className="climate-lane">
      <div className="lane-title">{metric?'Humidity · Preferred '+preferred.join('–')+'%':'Temperature · °F'}</div>
      <div className="room-plot">
        <div className="room-scale">{!empty&&(metric?[preferred[1],preferred[0]]:[high,(high+low)/2,low]).map(n=>
          <span key={n} style={{top:y(n)+'%',...(tight?{transform:n===preferred[1]?'translateY(-100%)':'none'}:{})}}>{format.format(n)}{unit}</span>)}</div>
        <div className="plot-surface">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            <path d="M0 8H100M0 50H100M0 92H100M25 0V100M50 0V100M75 0V100" stroke="var(--park-grid)" strokeDasharray="3 4" fill="none" vectorEffect="non-scaling-stroke"/>
            {!!metric&&!empty&&<g className="humidity-band">
              <rect x="0" y={y(preferred[1])} width="100" height={y(preferred[0])-y(preferred[1])} fill="currentColor" opacity=".09"/>
              {preferred.map(v=><path key={v} d={'M0 '+y(v)+'H100'} stroke="currentColor" strokeDasharray="5 4" vectorEffect="non-scaling-stroke"/>)}
            </g>}
            {lines.map((line,k)=>{
              const target=line===t?.target
              const dim=selected&&line.room!==selected&&!target
              return <path key={k} className={target?'setpoint-line':line===t?.temperature?'thermostat-line':undefined}
                d={trace(line.runs,low,high).line} fill="none" stroke={line.color} opacity={dim ? .16 : 1}
                strokeDasharray={target?'7 5':undefined} strokeWidth={target?1.6:selected===line.room?3:2.2}
                strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke"/>
            })}
          </svg>
          {!empty&&cursor<100&&<i className="plot-cursor" style={{left:cursor+'%'}}/>}
          {lines.map(({runs,color,room},k)=>{
            if(selected&&room!==selected)return null
            const point=runs.find(r=>r.x<=cursor&&(cursor<r.end||cursor===100&&r.end===100))
            return point&&<i key={k} className="plot-dot" style={{color,left:cursor+'%',top:92-84*(point.v-low)/(high-low)+'%'}}/>
          })}
          {empty&&<span className="plot-empty">No readings</span>}
        </div>
        {!metric&&t&&<div className="heat-track" aria-hidden>
          {t.heat.map(r=><i key={r.x} className={r.v?'heat-on':''} style={{left:r.x+'%',width:(r.end-r.x)+'%'}}/>)}
          {cursor<100&&<b style={{left:cursor+'%'}}/>}
        </div>}
        {metric===1&&<Axis hours={hours} at={at}/>}
      </div>
    </div>
  }
  return <figure className="climate">
    {rows.length>1&&<figcaption aria-label="Highlight a room">{rows.map(([line])=>
      <button key={line.room} aria-pressed={selected===line.room} style={{color:line.color}}
        onClick={()=>pick(selected===line.room?'':line.room!)}><i/>{line.room}</button>)}</figcaption>}
    {lane(0)}
    {t&&<div className="thermostat-key">
      <span style={{color:t.temperature.color}}>{t.name} <b>{t.temperature.value}</b></span>
      <span>Setpoint <b>{t.target.value}</b></span>
      <span className="heat-key">Heat call · {t.action}{t.heat.length?' · '+t.minutes+' min recorded':' · No history'}{t.unknown>0&&t.heat.length>0?' · '+t.unknown+' min unknown':''}</span>
    </div>}
    {lane(1)}
  </figure>
}

function FloorCards({snapshot}:{snapshot:Snapshot}){
  return <div className="floor-cards">{floorReadings(snapshot).map(({name,temp,rh,source},i)=>
    <div key={name}>
      <b><svg aria-hidden viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" fill="none">
        <path d="M3 10 12 3l9 7v11H3Z"/><path d={i?'M6 10 12 5.5 18 10v2H6Z':'M6 15H18V19H6Z'} fill="currentColor" stroke="none"/>
      </svg>{name}</b>
      <div><strong>{temp==null?'—':format.format(temp)+'°F'}</strong>
        {rh!=null&&<span aria-label={'Humidity '+Math.round(rh)+'%'}>
          <svg aria-hidden viewBox="0 0 16 20" fill="currentColor"><path d="M8 1C6 5 1.5 9 1.5 12a6.5 6.5 0 0 0 13 0C14.5 9 10 5 8 1Z"/></svg>
          {Math.round(rh)}%</span>}</div>
      <small>{source}</small>
    </div>)}</div>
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
    const pair=['Temperature','Humidity'].map(label=>{
      const series=points(history,label),r=reading(label)
      const runs=intervals(series,at,hours)
      const values=runs.map(run=>run.v)
      const low=Math.min(...values),high=Math.max(...values)
      const picked=series.filter(([t])=>t<=instant).at(-1)?.[1]??null
      const value=r?display(r,cursor===100||!history?r.value:picked):'—'
      const bounds=!runs.length||!r?'No history':low===high?'Steady':format.format(low)+' – '+display(r,high)
      const band=label==='Humidity'&&r?.unit==='%'?humidityBand(cursor===100||!history?snapshot.status==='Live'?r?.value:null:picked):undefined
      return {room,label,value,band,bounds,low,high,runs,color:palette[k%palette.length],live:r?.value!=null}
    })
    const motion=reading('Motion')
    const activity=trace(intervals(points(daily,'Motion'),motionAt,24),0,1,true)
    return {room,pair,motion,activity}
  }).filter(r=>r.pair.some(c=>c.live||c.runs.length)||r.motion?.value!=null)
  const thermostat=snapshot.thermostats?.[0]
  const plot=thermostat?thermostatPlot(thermostat,history,at,hours,cursor):undefined
  if(!rooms.length&&!plot)return <p>Room sensors unavailable</p>
  const [first,second]=floorReadings(snapshot)
  const diff=first.temp!=null&&second.temp!=null?Math.round(second.temp-first.temp):null
  const humidities=readings.filter(r=>snapshot.status==='Live'&&r.label==='Humidity'&&r.unit==='%'&&humidityBand(r.value))
  const {advice}=comfort(humidities.map(r=>({name:r.room,rh:r.value})))
  return <section className="room-data" aria-label="Indoor climate">
    {(diff!=null||!!humidities.length)&&<div className="home-summary">
      {diff!=null&&<b>{diff?'Upstairs is about '+Math.abs(diff)+'°F '+(diff>0?'warmer':'cooler')+'.':'Both floors are about the same temperature.'}</b>}
      {!!humidities.length&&!advice.length&&<div>All reporting rooms are within your {preferred.join('–')}% humidity range.</div>}
      {advice.map(({names,side,tip})=><div key={side}><strong>{names.join(', ')}</strong> · {side} {side==='below'?preferred[0]:preferred[1]}%. {tip}</div>)}
    </div>}
    <div className="climate-header">
      <FloorCards snapshot={snapshot}/>
      <div className="room-title">
        <b>History</b>
        <select aria-label="Climate history range" value={hours} onChange={e=>{range(+e.target.value);move(100)}}>
          {[1,6,12,24,72,168].map(h=><option key={h} value={h}>{h===1?'1 hour':h<=24?h+' hours':h/24+' days'}</option>)}
        </select>
        {history?<label>{highlight}<input type="range" min={0} max={100} step={.1} value={cursor}
          aria-label="Inspect climate history" aria-valuetext={highlight} onChange={e=>move(+e.target.value)}/></label>:
          <span>{history===null?'History unavailable':'Loading…'}</span>}
      </div>
    </div>
    <Climate thermostat={plot} rows={rooms.map(r=>r.pair)} hours={hours} at={at} cursor={cursor}/>
    {rooms.map(({room,pair,motion,activity})=><details className="home-fold room-fold" key={room}>
      <summary><b>{room}</b>{pair.map(c=><span key={c.label} style={{color:c.color}} data-band={c.band} aria-label={[c.label,c.value,c.band].filter(Boolean).join(' ')}>
        <i/>{c.value}{c.band==='below'?' ↓':c.band==='above'?' ↑':''}</span>)}</summary>
      <div className="room-bounds">{pair.map(c=><span key={c.label} style={{color:c.color}}>{c.bounds}</span>)}</div>
      <Climate rows={[pair]} hours={hours} at={at} cursor={cursor}/>
      {motion&&<figure className="motion"><figcaption>Motion · 24 hours <b>{motion.value==null?'Unavailable':motion.value?'Detected':'Clear'}</b></figcaption>
        {activity.line?<><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          <path d={activity.bars} fill="currentColor" opacity=".45"/>
          <path d={activity.line} stroke="currentColor" fill="none" vectorEffect="non-scaling-stroke"/>
        </svg><Axis hours={24} at={motionAt}/></>:<small>{daily===undefined?'Loading…':'No motion history'}</small>}
      </figure>}
    </details>)}
    {history?.source&&<small className="history-source">Gaps show where readings are missing.</small>}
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
