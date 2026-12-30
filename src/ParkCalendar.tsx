import {dailyPlan,planWeek,overlapsBusy,milestone} from './planning'
import {calendarNote} from './calendarNote'
import type {Snapshot} from './display'
import {activityWeather,weatherLabel} from './activityWeather'
import {Credit,KidsDay} from './FamilyDay'
import {AdultDay,type FamilyContext} from './DayGlance'
import './week.css'
import {useEffect,useState,useRef,type CSSProperties} from 'react'

type Source={label:string,person:string|null,failed?:boolean,community?:boolean}
type Copy={free?:boolean,title:string,end:string,location?:string,description?:string}
export type Entry=Copy&{start:string,allDay:boolean,sources:number[],copies?:Record<number,Copy>}
type Schedule={days:string[],sources:Source[],events:Entry[],at:number}
const timeZone='America/New_York'
const clock=new Intl.DateTimeFormat('en-US',{timeZone,hour:'numeric',minute:'2-digit'})
const heading=new Intl.DateTimeFormat('en-US',{timeZone,weekday:'long',month:'short',day:'numeric'})
function readHidden(storage:string):string[]{
  try{
    const saved=JSON.parse(localStorage.getItem(storage)??'[]')
    if(Array.isArray(saved))return saved
  }catch{}
  return []
}
function overlaps(e:Entry,from:string,to:string){
  if(e.allDay)return e.start<to.slice(0,10)&&e.end>from.slice(0,10)
  return Date.parse(e.start)<Date.parse(to)&&
    (Date.parse(e.end)>Date.parse(from)||Date.parse(e.start)>=Date.parse(from))
}
function time(e:Entry,day:string){
  return e.allDay?'All day':Date.parse(e.start)<Date.parse(day)?'Ongoing':clock.format(Date.parse(e.start))
}

export function useSchedule(person='',profileIndex=-1){
  const [data,set]=useState<Schedule|null>()
  const storage='park-ave.calendar.hidden.'+(person?'person.'+person:'family')
  const [hidden,hide]=useState(()=>readHidden(storage))
  useEffect(()=>{
    const controller=new AbortController()
    let busy=false
    async function refresh(){
      if(document.hidden||busy)return
      busy=true
      try{
        const res=await fetch('/park-calendar',{headers:{'X-Park-View':'calendar','X-Park-Profile':encodeURIComponent(person)},signal:controller.signal})
        if(!res.ok)throw Error()
        const value=await res.json()
        if(!controller.signal.aborted)set(value)
      }catch{if(!controller.signal.aborted)set(null)}
      finally{busy=false}
    }
    refresh()
    const timer=setInterval(refresh,120000)
    document.addEventListener('visibilitychange',refresh)
    return ()=>{clearInterval(timer);controller.abort();document.removeEventListener('visibilitychange',refresh)}
  },[person])
  function showAll(){
    hide([])
    try{localStorage.removeItem(storage)}catch{}
  }
  function toggle(name:string){
    const saved=readHidden(storage)
    const next=hidden.includes(name)?saved.filter(n=>n!==name):[...new Set([...saved,name])]
    hide(next)
    try{localStorage.setItem(storage,JSON.stringify(next))}catch{}
  }
  const sources=data?.sources??[]
  const selected=(s:Source)=>!hidden.includes(s.label)
  const active=sources.filter(selected)
  const failed=active.filter(s=>s.failed)
  const events=data?.events.flatMap(e=>{
    const visible=e.sources.filter(i=>!sources[i].failed&&selected(sources[i]))
    // When the first calendar is hidden, use the visible copy's details.
    return visible.length?[{...e,...e.copies?.[visible[0]],sources:visible}]:[]
  })??[]
  const commitments=events.filter(e=>e.sources.some(i=>!sources[i].community))
  const days=data?.days??[]
  const onDay=(i:number)=>events.filter(e=>overlaps(e,days[i],days[i+1]))
  const today=onDay(0)
  const status=data===undefined?'Loading schedule…':!data?'Schedule unavailable':!active.length?'Select calendars':
    failed.length===active.length?'Calendars unavailable':failed.length?'Partial schedule':''
  return {data,person,profileIndex,sources,selected,toggle,showAll,active,failed,days,events,commitments,onDay,today,status,
    summary:status||today.length+' event'+(today.length===1?'':'s')+' today'}
}

function Outlook({event,snapshot}:{event:Entry,snapshot:Snapshot}){
  const now=Date.now()
  if(event.allDay||Date.parse(event.end)<=now)return null
  return <small className="park-outlook">At home · {weatherLabel(activityWeather(event,snapshot,now))}</small>
}

export function EventRow({event:e,day,sources,snapshot,conflict,family,expanded=false}:{family?:Family,expanded?:boolean,conflict:boolean,event:Entry,day:string,sources:Source[],snapshot:Snapshot}){
  const [open,set]=useState(expanded)
  const end=e.allDay?Date.parse(e.end)-86400000:Date.parse(e.end)
  const range=e.allDay?heading.format(Date.parse(e.start+'T12:00Z'))+
    (end>Date.parse(e.start)?' – '+heading.format(end+43200000):''):
    [Date.parse(e.start),end].map(t=>heading.format(t)+' · '+clock.format(t)).join(' – ')
  return <div className="park-item">
    <button className="park-event" aria-expanded={open} onClick={()=>set(!open)}>
      <b>{time(e,day)}</b><strong>{e.title}{conflict&&<small className="park-meta"> · Overlap</small>}
        {!family&&!open&&<Outlook event={e} snapshot={snapshot}/>}</strong><span style={family?{color:color(family,e.sources[0])}:undefined}>{family?members(family,e):e.sources.map(i=>sources[i].label).join(' · ')}</span>
      <i aria-hidden>{open?'−':'+'}</i>
    </button>
    {open&&<div className="park-detail"><b>{range}</b>{family&&<p>{e.sources.map(i=>sources[i].label).join(' · ')}</p>}<Outlook event={e} snapshot={snapshot}/>
      {e.location&&<p>{e.location}</p>}{e.description&&<p>{e.description}</p>}</div>}
  </div>
}
type Family=ReturnType<typeof useSchedule>
export const profileColors=['var(--park-mint)','var(--park-iris)','var(--park-rose)','var(--park-honey)']
function color(s:Family,index:number){
  if(s.person)return profileColors[s.profileIndex]??'var(--park-shared)'
  const people=[...new Set(s.sources.map(c=>c.person).filter(Boolean))]
  return profileColors[people.indexOf(s.sources[index].person)]??'var(--park-shared)'
}
function members(s:Family,e:Entry){
  return [...new Set(e.sources.map(i=>s.sources[i].person||s.sources[i].label))].join(' · ')
}
export function Upcoming({s,snapshot}:{s:Family,snapshot:Snapshot}){
  const groups=s.days.slice(0,7).map((day,i)=>({day,entries:s.onDay(i).filter(e=>
    (i===0||(e.allDay?e.start>=day.slice(0,10):Date.parse(e.start)>=Date.parse(day)))&&(e.allDay||Date.parse(e.end)>Date.now()))}))
  if(!groups.some(g=>g.entries.length))return <p>No upcoming events this week.</p>
  return <div className="family-list">{groups.map(({day,entries})=>entries.length>0&&<section key={day}>
    <h3>{heading.format(Date.parse(day))}</h3>
    {entries.map((e,k)=><EventRow key={JSON.stringify([e.start,e.sources,e.title,k])} event={e} day={day}
      sources={s.sources} snapshot={snapshot} conflict={entries.some(other=>overlapsBusy(e,other,s.sources))} family={s}/>)}
  </section>)}</div>
}

const shortDay=new Intl.DateTimeFormat('en-US',{timeZone,weekday:'short',day:'numeric'})
const military=new Intl.DateTimeFormat('en-GB',{timeZone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
function minutes(iso:string){
  const [hour,min]=military.format(Date.parse(iso)).split(':').map(Number)
  return hour*60+min
}
// Keep simultaneous events side by side. Reuse lanes as events finish.
function lanes(entries:Entry[],day:string,next:string){
  const blocks=entries.filter(e=>!e.allDay).map(e=>{
    const start=Date.parse(e.start)<Date.parse(day)?0:minutes(e.start)
    const end=Date.parse(e.end)>=Date.parse(next)?1440:minutes(e.end)
    return {e,start,end:Math.min(1440,Math.max(start+30,end)),lane:0,count:1}
  }).sort((a,b)=>a.start-b.start)
  let group:typeof blocks=[],ends:number[]=[]
  for(const b of blocks){
    if(ends.every(end=>end<=b.start)){group=[];ends=[]}
    const free=ends.findIndex(end=>end<=b.start)
    b.lane=free<0?ends.length:free
    ends[b.lane]=b.end
    group.push(b)
    for(const other of group)other.count=ends.length
  }
  return blocks
}
const tabs=['Today','Tomorrow','7 days']
function Week({s,snapshot,view}:{s:Family,snapshot:Snapshot,view:number}){
  const [detail,select]=useState('')
  const scroller=useRef<HTMLDivElement>(null)
  const days=(view===2?[0,1,2,3,4,5,6]:[view]).map(i=>{
    const day=s.days[i],entries=s.onDay(i)
    return {day,all:entries.filter(e=>e.allDay),blocks:lanes(entries,day,s.days[i+1])}
  })
  const row=48
  const allDayRows=Math.max(0,...days.map(d=>d.all.length))
  const gridStyle={
    '--hour-size':row+'px',
    '--top-size':(52+27*allDayRows)+'px',
    '--columns':'54px '+days.map(d=>`minmax(${Math.max(112,...d.blocks.map(b=>b.count*98))}px,1fr)`).join(' ')
  } as CSSProperties
  useEffect(()=>{
    const starts=days.flatMap(d=>d.blocks.filter(b=>Date.parse(b.e.start)>=Date.parse(d.day)).map(b=>b.start))
    const now=new Date()
    const next=view===0&&days[0].blocks.find(b=>Date.parse(b.e.end)>now.getTime())
    const earliest=next?Math.max(next.start,minutes(now.toISOString())):starts.length?Math.min(...starts):540
    if(scroller.current)scroller.current.scrollTop=Math.max(0,earliest-60)*row/60
  },[days[0]?.day])
  const id=(e:Entry,day:string,k:number)=>JSON.stringify([day,e.start,e.title,e.sources,k])
  const item=(e:Entry,day:string,k:number,style?:CSSProperties)=>{
    const key=id(e,day,k)
    return <button className="week-block" key={key} style={{backgroundColor:color(s,e.sources[0]),...style}}
      aria-label={[members(s,e),e.title,time(e,day)].join(', ')} aria-expanded={detail===key}
      onClick={()=>select(detail===key?'':key)}>
      <span className="week-copy"><b>{e.title}</b>{!e.allDay&&<span>{time(e,day)} · {members(s,e)}</span>}</span>
    </button>
  }
  const picked=days.flatMap(({day,all,blocks})=>[all,blocks.map(b=>b.e)].flatMap(list=>
    list.flatMap((e,k)=>id(e,day,k)===detail?[{e,day}]:[])))[0]
  const detailBox=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    if(detail)detailBox.current?.scrollIntoView({block:'nearest'})
  },[detail])
  return <>
    {view<2&&!days[0].all.length&&!days[0].blocks.length&&<p>No events on available calendars.</p>}
    {picked&&<div className="week-detail" ref={detailBox}>
      <EventRow key={detail} event={picked.e} day={picked.day} sources={s.sources} snapshot={snapshot} conflict={s.events.some(other=>overlapsBusy(picked.e,other,s.sources))} expanded/>
    </div>}
    <div className="week-scroll" tabIndex={0} aria-label={tabs[view]+', Eastern time'} ref={scroller}>
      <div className={allDayRows>1?'week-grid week-many':'week-grid'} style={gridStyle}>
        <div className="week-top">
          <div className="week-zone week-heading">ET</div>
          {days.map(({day})=><div key={day} className={day===s.days[0]?'week-heading week-today':'week-heading'}><span>{(view<2?heading:shortDay).format(Date.parse(day))}</span></div>)}
          <div className="week-zone">All day</div>
          {days.map(({day,all})=><div key={day}>{all.map((e,k)=>item(e,day,k))}</div>)}
        </div>
        <div className="week-body" style={{height:24*row}}>
          <div className="week-zone">{Array.from({length:24},(_,h)=><div key={h} style={{height:row}}>{h%12||12}{h<12?' AM':' PM'}</div>)}</div>
          {days.map(({day,blocks})=><div className="week-day" key={day}>
            {blocks.map(({e,start,end,lane,count},k)=>item(e,day,k,{position:'absolute',top:start*row/60,
              height:(end-start)*row/60,width:100/count+'%',left:100*lane/count+'%'}))}
            {day===s.days[0]&&<div className="week-now" style={{top:minutes(new Date().toISOString())*row/60}}/>}
          </div>)}
        </div>
      </div>
    </div>
  </>
}

type Tips=Record<string,{text?:string,at?:number,cue?:string,suggestion?:string,thought?:string,favorite?:boolean}>
export function useTips(s:ReturnType<typeof useSchedule>,live:boolean,snapshot:Snapshot){
  const labels=s.active.filter(c=>!c.community&&(s.person||!c.person)).map(c=>c.label)
  const selection=live&&labels.length?encodeURIComponent(JSON.stringify(labels)):''
  const [minute,tick]=useState(()=>Math.floor(Date.now()/60000))
  useEffect(()=>{
    const id=setInterval(()=>{if(!document.hidden)tick(Math.floor(Date.now()/60000))},30000)
    return ()=>clearInterval(id)
  },[])
  const key=selection+JSON.stringify([s.person,s.days[0],s.events.map(e=>[e.start,e.end,e.title,e.sources,activityWeather(e,snapshot,Date.now())])])
  const [state,set]=useState<{key:string,tips:Tips}>()
  useEffect(()=>{
    if(!selection)return
    const controller=new AbortController()
    const signal=controller.signal
    const timer=setTimeout(async()=>{
      try{
        const res=await fetch('/park-day',{headers:{'X-Park-View':'day','X-Park-Profile':encodeURIComponent(s.person),'X-Park-Calendars':selection},signal})
        if(!res.ok)throw Error()
        const tips=await res.json()
        if(!signal.aborted)set({key,tips})
      }catch{if(!signal.aborted)set({key,tips:{}})}
    },400)
    return ()=>{clearTimeout(timer);controller.abort()}
  },[selection,key,s.data?.at,s.person,minute])
  return !selection?{}:state?.key===key?state.tips:undefined
}

function CalendarNote({s,snapshot}:{s:Family,snapshot:Snapshot}){
  const [now,tick]=useState(Date.now)
  useEffect(()=>{
    const refresh=()=>tick(Date.now())
    const timer=setInterval(refresh,30000)
    document.addEventListener('visibilitychange',refresh)
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',refresh)}
  },[])
  const note=calendarNote(s.commitments,s.days,now,e=>{
    const names=[...new Set(e.sources.map(i=>s.sources[i].person))]
    return names.length===1&&names[0]?names[0]:''
  },e=>{
    if(snapshot.status!=='Live')return ''
    const forecast=activityWeather(e,snapshot,now)
    if(forecast&&!forecast.partial){
      if((forecast.peakPrecipPct??0)>=40)return forecast.peakPrecipPct+'% chance of precipitation at home'
      if(forecast.lowF!=null)return (forecast.lowF===forecast.highF?forecast.lowF:forecast.lowF+'–'+forecast.highF)+'°F forecast at home'
    }
    const temp=snapshot.rows.find(r=>r.label.startsWith('Outside')&&r.unit&&Number.isFinite(Number(r.value)))
    return temp?temp.value+temp.unit+' at home now':''
  })
  return note?<p className="calendar-note">{note}</p>:null
}

export function Priorities({s,snapshot,compact=false}:{s:Family,snapshot:Snapshot,compact?:boolean}){
  const now=Date.now()
  if(!s.data||s.active.length===s.failed.length)return compact?<p>{s.status}</p>:null
  if(now-s.data.at>600000||now>=Date.parse(s.days[1]))return <p>Waiting for a fresh calendar.</p>
  const list=dailyPlan(s.commitments,s.sources,s.days,now,e=>snapshot.status==='Live'?activityWeather(e,snapshot,now):undefined)
  const rows=(items:typeof list)=><ul>{items.map(c=><li key={c.detail}><b>{c.kind}</b>{' '}{c.detail}</li>)}</ul>
  if(!list.length)return compact?<p>{s.failed.length?'Partial schedule. ':''}No time-sensitive reminders from the selected calendars.</p>:null
  return compact?<div className="calendar-plans">
    {s.failed.length>0&&<small>Partial schedule</small>}
    {rows(list.slice(0,3))}
    {list.length>3&&<details className="home-fold"><summary><b>More reminders</b><span>{list.length-3}</span></summary>{rows(list.slice(3))}</details>}
  </div>:<details className="home-fold"><summary><b>Today &amp; tomorrow</b><span>{list.length}</span></summary>{rows(list)}</details>
}

function Planning({s,snapshot}:{s:Family,snapshot:Snapshot}){
  const [later,set]=useState<Schedule|null>()
  useEffect(()=>{
    if(s.person)return
    const controller=new AbortController()
    fetch('/park-calendar',{headers:{'X-Park-View':'later'},signal:controller.signal})
      .then(r=>{if(!r.ok)throw Error();return r.json()})
      .then(data=>{if(!controller.signal.aborted)set(data)})
      .catch(()=>{if(!controller.signal.aborted)set(null)})
    return ()=>controller.abort()
  },[s.person,s.data?.at])
  const now=Date.now()
  const {conflicts,prep,milestones}=planWeek(s.commitments,s.sources,s.days[0].slice(0,10),now,
    e=>snapshot.status==='Live'?activityWeather(e,snapshot,now):undefined)
  const selected=new Set(s.active.map(c=>c.label))
  const extra=later?.days[0]===s.days[0]?later:undefined
  if(extra){
    const events=extra.events.flatMap(e=>{
      const visible=e.sources.filter(i=>!extra.sources[i].community&&!extra.sources[i].failed&&selected.has(extra.sources[i].label))
      const i=visible.find(i=>milestone.test((e.copies?.[i]??e).title))
      return i===undefined?[]:[{...e,...e.copies?.[i],sources:visible}]
    })
    milestones.push(...planWeek(events,extra.sources,s.days[0].slice(0,10),now,()=>undefined).milestones)
  }
  const partial=extra?.sources.some(c=>selected.has(c.label)&&c.failed)
  const groups:[string,string[]][]=[['Schedule conflicts',conflicts],['Get ready',prep],['Coming up',milestones]]
  return <div className="calendar-plans">
    {groups.map(([label,items])=>items.length>0&&<details key={label} className="home-fold">
      <summary><b>{label}</b><span>{items.length} · {label==='Coming up'&&extra?'30':'7'} days</span></summary>
      <ul>{items.map((text,i)=><li key={i}>{text}</li>)}</ul>
    </details>)}
    {!s.person&&(later===null||partial)&&<small>Some later milestones are unavailable.</small>}
  </div>
}

export function Profile({name,index,active,header,snapshot,family}:{family:FamilyContext,name:string,index:number,active:boolean,header:(at?:number)=>React.ReactNode,snapshot:Snapshot}){
  const schedule=useSchedule(name,index)
  const tips=useTips(schedule,snapshot.status==='Live',snapshot)
  if(!active)return null
  return <section className="park-sheet" id="park-sheet" aria-label={name}>
    {header(schedule.data?.at)}<div className="park-sheet-body">
    <SchedulePanel schedule={schedule} snapshot={snapshot} tips={tips} family={family}/></div></section>
}

export function SchedulePanel({schedule:s,tips,snapshot,familyNext,family}:{
  family?:FamilyContext
  familyNext?:React.ReactNode
  schedule:ReturnType<typeof useSchedule>,tips?:Tips,snapshot:Snapshot
}){
  const [view,pick]=useState(0)
  const [now,tick]=useState(Date.now)
  useEffect(()=>{
    const update=()=>tick(Date.now())
    const timer=setInterval(update,30000)
    document.addEventListener('visibilitychange',update)
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',update)}
  },[])
  const [filters,show]=useState(false)
  const child=!!s.person&&s.profileIndex>=2
  const tip=tips?.[s.person||'shared']
  const kids=child&&view===0&&<KidsDay name={s.person} index={s.profileIndex} events={s.events} hasToday={!!s.today.length} now={now}
    color={profileColors[s.profileIndex]} status={s.status} tip={tip} isNotice={e=>e.sources.every(i=>!!s.sources[i].community)}/>
  if(!s.data)return <>{kids||<p>{s.status}</p>}</>
  const available=s.active.length>s.failed.length
  const remaining=s.today.filter(e=>e.allDay||Date.parse(e.end)>Date.now())
  const tomorrow=s.onDay(1)
  const first=tomorrow.find(e=>!e.allDay)??tomorrow[0]
  const counts=view===2?s.days.slice(0,7).map((_,i)=>s.onDay(i).length):[]
  return <div className="calendar-layout">
    <div className="calendar-brief">
      {!s.active.length&&<p>Select a calendar to see its events.</p>}
      {!!s.failed.length&&<p role="status">Unavailable · {s.failed.map(c=>c.label).join(', ')}</p>}
      {kids}
      {view===0&&available&&s.person&&!child&&family&&
        <AdultDay s={s} now={now} family={family} snapshot={snapshot} tip={tip}/>}
      {available&&!s.person&&view===0&&<>
        <CalendarNote s={s} snapshot={snapshot}/>
        {!s.commitments.some(e=>e.allDay||Date.parse(e.end)>Date.now())&&<p>No upcoming commitments this week.</p>}
        {familyNext}
      </>}
      {available&&view===1&&<>
        <b>{heading.format(Date.parse(s.days[1]))}</b>
        <p>{tomorrow.length} {tomorrow.length===1?'event':'events'} tomorrow</p>
        {first&&<p className="calendar-note"><b>{time(first,s.days[1])}</b> · {first.title}{!s.person&&' · '+members(s,first)}</p>}
      </>}
      {available&&view===2&&<>
        <CalendarNote s={s} snapshot={snapshot}/>
        <div className="calendar-counts" aria-label="Events per day">{counts.map((count,i)=><div key={i}>
          <span>{shortDay.format(Date.parse(s.days[i]))}</span>
          <i style={{width:100*count/Math.max(...counts,1)+'%'}}/>
          <b>{count}</b>
        </div>)}</div>
      </>}
      {available&&!s.person&&view===0&&remaining.some(e=>e.sources.some(i=>!s.sources[i].person&&!s.sources[i].community))&&<div className="park-tip">
          {tip?.text??(tips?'Tip unavailable':'Preparing your tip…')}
          {tip?.text&&<Credit at={tip.at}/>}
        </div>}
    </div>
    <div className="calendar-main">
      <div className="park-connect">{tabs.map((label,i)=>
        <button key={i} aria-pressed={view===i} onClick={()=>pick(i)}>{label}</button>)}
        <button aria-expanded={filters} onClick={()=>show(!filters)}>Calendars · {s.active.length}/{s.sources.length} {filters?'−':'+'}</button>
      </div>
      {!s.person&&<div className="family-key">{[...new Set(s.sources.map(c=>c.person))].map(person=>{
        const index=s.sources.findIndex(c=>c.person===person)
        const list=s.sources.filter(c=>c.person===person)
        const count=list.filter(s.selected).length
        return <span key={person||'shared'} style={{color:color(s,index)}}>● {person||'Shared'}{count<list.length&&' ('+count+'/'+list.length+')'}</span>
      })}{s.active.length<s.sources.length&&<button onClick={s.showAll}>Show all</button>}</div>}
      {filters&&<div className="park-filters">{s.sources.map(c=><label key={c.label}>
        <input type="checkbox" checked={s.selected(c)} onChange={()=>s.toggle(c.label)}/>{c.label}</label>)}</div>}
      {available&&
        <Week key={view} view={view} s={s} snapshot={snapshot}/>}
      {available&&s.person&&view===0&&<Priorities s={s} snapshot={snapshot}/>}
      {available&&view!==1&&<Planning s={s} snapshot={snapshot}/>}
      {view===0&&available&&s.person&&!!tomorrow.length&&<details className="home-fold"><summary><b>Tomorrow</b><span>{tomorrow.length} planned</span></summary>
          {tomorrow.map((e,i)=><EventRow key={e.start+i} event={e} day={s.days[1]} sources={s.sources} snapshot={snapshot} conflict={false}/>)}
        </details>}
    </div>
  </div>
}
