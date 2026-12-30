import {Buddy,Picture} from './Illustrations'
import {activity,categories,preference,remember} from './activities'
import {Almanac,Moon} from './Almanac'
import './family.css'
import {Media} from './Media'
import {EventRow,type Entry} from './ParkCalendar'
import {overlapsBusy} from './planning'
import {Clock} from './display'
import {DayWeather} from './DayWeather'
import {overview,NextUp,FamilyWindow} from './DayAhead'
import {NightDigest,HomeIntelligence,useHealth} from './NexusHealth'
import {Rooms,Hourly} from './RoomHistory'
import {floorReadings} from './floorReadings'
import {Priorities,Upcoming,Profile,profileColors,useSchedule,SchedulePanel,useTips} from './ParkCalendar'
import {useEffect,useState,type ReactNode} from 'react'
import {Icon,type Snapshot,type ThermostatReading} from './display'
import {usePanel} from './usePanel'
import './park-panel.css'

type Brief={text?:string,at?:number,status?:string}
function useBrief(live:boolean,schedule:ReturnType<typeof useSchedule>){
  const selection=encodeURIComponent(JSON.stringify(schedule.active.filter(c=>!c.community).map(c=>c.label)))
  const [brief,set]=useState<Brief>({})
  useEffect(()=>{
    set({})
    if(!live||schedule.data===undefined)return
    const controller=new AbortController()
    let busy=false
    async function refresh(){
      if(document.hidden||busy)return
      busy=true
      try{
        const res=await fetch('/park-briefing',{headers:{'X-Park-View':'briefing','X-Park-Calendars':selection},signal:controller.signal})
        if(!res.ok)throw Error()
        const value=await res.json()
        if(!controller.signal.aborted)set(value)
      }catch{if(!controller.signal.aborted)set({status:'offline'})}
      finally{busy=false}
    }
    refresh()
    const timer=setInterval(refresh,60000)
    document.addEventListener('visibilitychange',refresh)
    return ()=>{clearInterval(timer);controller.abort();document.removeEventListener('visibilitychange',refresh)}
  },[live,selection,schedule.data===undefined])
  return brief
}
function Thermostat({reading:t,status}:{reading:ThermostatReading,status:string}){
  const temp=(n?:number)=>n==null?'':Number(n.toFixed(1))+String(t.unit)
  const label=(s?:string)=>s?s[0].toUpperCase()+s.slice(1).replaceAll('_',' '):''
  const live=status==='Live'&&t.available
  const targets=[temp(t.target_temp_low),temp(t.target_temp_high)].filter(Boolean)
  const fields=[
    ['Temperature',temp(t.current_temperature)],['Target',temp(t.temperature)||(targets.length===2?targets.join(' – '):'')],
    ['Mode',label(t.mode)],['Activity',label(t.action)],['Fan',label(t.fan)],
    ['Humidity',t.current_humidity==null?'':t.current_humidity+'%']
  ]
  return <details className="home-fold thermostat">
    <summary><b>{t.name} thermostat</b><span>{live?[temp(t.current_temperature),label(t.action)||label(t.mode)].filter(Boolean).join(' · '):'Unavailable'}</span></summary>
    {live?<dl>{fields.map(([title,value])=>value&&<div key={title}><dt>{title}</dt><dd>{value}</dd></div>)}</dl>:
      <p>{status==='Live'?'Waiting for the thermostat to reconnect. Check Wi-Fi on the wall display.':'Waiting for Home Assistant to reconnect.'}</p>}
  </details>
}

function FoldCard({id,label,icon,children}:{id:string,label:string,icon:'calendar'|'day',children:ReactNode}){
  const key='park-ave.fold.'+id
  const [collapsed,setCollapsed]=useState(()=>{
    try{return localStorage.getItem(key)==='closed'}catch{return false}
  })
  function toggle(){
    setCollapsed(!collapsed)
    try{localStorage.setItem(key,collapsed?'open':'closed')}catch{}
  }
  return <div className={'fold-card lens fold-'+id}>
    <button className="fold-toggle" aria-controls={id+'-body'} aria-expanded={!collapsed} onClick={toggle}>
      <Icon name={icon}/>{label}<Icon name="next"/>
    </button>
    <div id={id+'-body'} className="fold-body" inert={collapsed}><div>{children}</div></div>
  </div>
}

export function ParkPanel({snapshot,timeFirst,site}:{snapshot:Snapshot,timeFirst:boolean,site?:import('./sun').Solar}){
  const {root,open,setOpen}=usePanel<HTMLDivElement>()
  const [panel,pick]=useState('Home')
  const [target,showTarget]=useState<{person:string,event:Entry}>()
  const schedule=useSchedule()
  const current=target&&schedule.events.find(e=>e.start===target.event.start&&e.end===target.event.end&&e.title===target.event.title&&e.sources.some(i=>schedule.sources[i].person===target.person))
  const live=snapshot.status==='Live'
  const health=useHealth()
  const brief=useBrief(live,schedule)
  const tips=useTips(schedule,live,snapshot)
  const rows=snapshot.rows.filter(r=>!r.fixture)
  const outside=rows.find(r=>r.label.startsWith('Outside'))
  const conditions=[outside?.unit&&outside.value+outside.unit,snapshot.weather?.condition.replaceAll('-',' '),
    snapshot.weather?.wind!=null?Math.round(snapshot.weather.wind)+' mph wind':''].filter(Boolean).join(' · ')
  const advice=brief.text||(live?conditions||'Checking home conditions…':'Waiting for Home Assistant')
  const indoor=(snapshot.rooms??[]).filter(r=>r.label==='Temperature'&&r.value!=null).map(r=>Math.round(r.value!))
  const indoorRange=indoor.length?[...new Set([Math.min(...indoor),Math.max(...indoor)])].join('–')+'°F':''
  const stamp=brief.at&&new Date(brief.at).toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'})
  const [profiles,setProfiles]=useState<string[]>([])
  useEffect(()=>{
    const controller=new AbortController()
    const {signal}=controller
    let timer:number
    async function load(){
      try{
        const response=await fetch('/park-calendar',{headers:{'X-Park-View':'profiles'},signal})
        if(!response.ok)throw Error()
        const names=await response.json()
        if(!signal.aborted)setProfiles(names)
      }catch{if(!signal.aborted)timer=window.setTimeout(load,30000)}
    }
    load()
    return ()=>{controller.abort();clearTimeout(timer)}
  },[])
  const [now,tick]=useState(Date.now)
  useEffect(()=>{const timer=setInterval(()=>tick(Date.now()),30000);return ()=>clearInterval(timer)},[])
  const data=overview(schedule,profiles,now)
  const [,refreshLabels]=useState(0)
  const [labelError,showError]=useState(false)
  const nextUp=schedule.data&&profiles.length>0?<NextUp now={now} data={data} timeFirst={timeFirst} open={(name,event)=>{
    showError(false)
    showTarget(event?{person:name,event}:undefined)
    pick(event?'Event':name);setOpen(true)
  }}/>:null
  const floors=floorReadings(snapshot)
  function control(name:string){
    return {'aria-expanded':open&&panel===name,'aria-controls':open&&panel===name?'park-sheet':undefined,
      onClick:()=>{pick(name);setOpen(!open||panel!==name)}}
  }
  const header=(at?:number)=><header><h2 style={{color:profileColors[profiles.indexOf(panel)]}}>{panel==='Media'?'Media':panel==='Event'?target?.person+' · Event':panel==='Home'?'At home':panel==='Calendar'?'Family Calendar':panel==='Date'?'Today’s almanac':panel==='Briefing'?'Family briefing':panel+'’s day'}</h2>
        {at!=null&&<span className="calendar-stamp">Updated {new Date(at).toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'})} <span>· Eastern time</span></span>}
        <button aria-label="Close panel" onClick={()=>setOpen(false)}><Icon name="close"/></button></header>
  return <div className="park-layout">
    <div className="identity">
      <Clock zone="America/New_York"><button className="moon-button" aria-label="Explore today’s moon and history" {...control('Date')}><Moon now={now}/></button></Clock>
      <FoldCard id="upcoming" label="Upcoming" icon="calendar">
      {nextUp??<div className="fold-message">{schedule.status||'Loading calendars…'}</div>}
      </FoldCard>
      <FoldCard id="weather" label="Weather" icon="day"><DayWeather snapshot={snapshot}/></FoldCard>
    </div>
    <div className="park" ref={root} onKeyDown={e=>{if(e.key==='Escape')setOpen(false)}}>
    {profiles.map((name,index)=><Profile key={name} name={name} index={index} active={open&&panel===name}
      header={header} snapshot={snapshot} family={{schedule,profiles,colors:profileColors}}/>)}
    {open&&!profiles.includes(panel)&&<section className="park-sheet" id="park-sheet" key={panel} aria-label={panel}>
      {header(panel==='Calendar'?schedule.data?.at:undefined)}
      <div className="park-sheet-body">
        {panel==='Date'&&<Almanac now={now} site={site}/>}
        {panel==='Media'&&<Media/>}
        {panel==='Event'&&target&&<>
          {current?<EventRow key={JSON.stringify([target.person,current.start,current.title])} event={current}
            day={schedule.days[0]} sources={schedule.sources} snapshot={snapshot}
            conflict={schedule.events.some(e=>overlapsBusy(current,e,schedule.sources))} expanded/>
            :<p>This event is no longer listed.</p>}
          {current&&<label className="category-picker">
            <Picture kind={preference(target.person,current.title)||activity(current.title,data.isCommunity(current))}/>
            <span>Activity for this title<small>Remember for {target.person} on this screen</small></span>
            <select value={preference(target.person,current.title)} onChange={e=>{
              showError(!remember(target.person,current.title,e.target.value));refreshLabels(n=>n+1)
            }}>
              <option value="">Auto · {activity(current.title,data.isCommunity(current))}</option>
              {categories.map(k=><option key={k}>{k}</option>)}
            </select>
          </label>}
          {labelError&&<p>Couldn’t save the activity on this screen.</p>}
          <button className="event-profile" onClick={()=>pick(target.person)}>View {target.person}’s calendar</button>
        </>}
        {panel==='Home'&&<>
          <Rooms snapshot={snapshot}/>
          <HomeIntelligence health={health}/>
          {snapshot.thermostats?.map(t=><Thermostat key={t.name} reading={t} status={snapshot.status}/>)}
          <details className="home-fold"><summary><b>Weather</b><span>{conditions||'Unavailable'}</span></summary>
            <Hourly snapshot={snapshot}/>
          </details>
        </>}
        {panel==='Briefing'&&<div className="family-brief">
          <FamilyWindow tip={brief.text&&!brief.status?brief.text:undefined} data={data} s={schedule} now={now} snapshot={snapshot}/>
          <details className="home-fold briefing-status"><summary><b>More about today</b><span>Home, weather &amp; calendar</span></summary>
          {(!brief.text||brief.status)&&<p>{advice}</p>}
          <small>{brief.text&&!brief.status?'Family assistant':'Home readings'}{stamp&&' · '+stamp}</small>
          <details className="home-fold daily-digest">
            <summary><b>Daily digest</b><span>{schedule.summary}</span></summary>
            <NightDigest health={health}/>
            <b>Coming up</b>
            <Priorities s={schedule} snapshot={snapshot} compact/>
          </details>
          <details className="home-fold"><summary><b>Indoors</b><span>{indoorRange||snapshot.status}</span></summary>
            <Rooms snapshot={snapshot}/>
          </details>
          <details className="home-fold"><summary><b>Weather</b><span>{conditions||'Unavailable'}</span></summary>
            <Hourly snapshot={snapshot}/>
          </details>
          <details className="home-fold"><summary><b>Family plans</b><span>{schedule.summary}</span></summary>
            {schedule.active.length>schedule.failed.length?<Upcoming s={schedule} snapshot={snapshot}/>:<p>{schedule.status}</p>}
          </details>
          </details>
        </div>}
        {panel==='Calendar'&&<SchedulePanel familyNext={nextUp} snapshot={snapshot} schedule={schedule} tips={tips}/>}
      </div>
    </section>}
    <div className="park-bar">
      {!open&&<button className={health.headline?"brief-strip nexus-notice":"brief-strip"} {...control('Briefing')} aria-label={'Family briefing. '+(health.headline||data.highlight||advice)}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M3 17h18M6 21h12M6.5 17a5.5 5.5 0 0 1 11 0M12 4v3M3.5 8l2 2M20.5 8l-2 2M1 14h2M21 14h2"/>
        </svg>
        <strong>{health.headline?'Check home':'Family briefing'}</strong><span aria-live="polite">{health.headline||data.highlight||advice}</span>
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden><path d="m3 12 6-6 6 6"/></svg>
      </button>}
      <div className="park-shared">
        <button {...control('Home')}><Icon name="house"/><span className="floor-summary"><b>Home</b>
          {live?floors.map(({name,temp,rh},i)=><small key={name} aria-label={[name,temp==null?'unavailable':Math.round(temp)+' degrees',rh==null?'':Math.round(rh)+'% humidity'].join(' ')}>
            <em>{i?'2nd':'1st'} floor</em>
            <strong>{temp==null?'—':Math.round(temp)+'°'}</strong>
            {rh!=null&&<i>{Math.round(rh)}%</i>}
          </small>):<small>{snapshot.status}</small>}
        </span></button>
        <button {...control('Calendar')}><Icon name="calendar"/><span><b>Family calendar</b><small>{schedule.summary}</small></span></button>
      </div>
      <div className="park-people" role="group" aria-label="Personal profiles">
        {profiles.map((name,index)=><button key={name} {...control(name)}>
          <span style={{color:profileColors[index]}} aria-hidden="true"><Buddy index={index}/></span><b>{name}</b>
        </button>)}
        {snapshot.mediaOn&&<button className="media-tab" {...control('Media')}><span aria-hidden="true">▶</span><b>Media</b></button>}
      </div>
    </div>
  </div>
  </div>
}
