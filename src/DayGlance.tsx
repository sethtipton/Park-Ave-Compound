import {type CSSProperties} from 'react'
import {type Snapshot} from './display'
import {at,dayPlan,prepareWeather,slots,type Slot} from './adultSchedule'
import {Credit} from './FamilyDay'
import type {useSchedule} from './ParkCalendar'
import {dailyThought} from './calendarNote'
import {localDay} from './activities'

type Schedule=ReturnType<typeof useSchedule>
export type FamilyContext={schedule:Schedule,profiles:string[],colors:string[]}
type Props={s:Schedule,family:FamilyContext,now:number,snapshot:Snapshot,tip?:{at?:number,suggestion?:string,thought?:string}}
const weekday=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',weekday:'short'})
function stamp(t:number,today:string){
 return (localDay.format(t)===today?'':weekday.format(t)+' ')+at(t)
}

export function AdultDay({s,family,now,snapshot,tip}:Props){
 const name=s.person
 const today=localDay.format(now)
 const index=s.days.findIndex(day=>day.startsWith(today))
 if(index<0||!s.days[index+2])return <p>Updating today’s calendar…</p>
 const notes=s.onDay(index).filter(e=>e.allDay&&e.sources.some(i=>!s.sources[i].community)).map(e=>e.title)
 const color=(owner:string)=>family.colors[family.profiles.indexOf(owner)]??'var(--park-shared)'
 const plan=dayPlan(name,slots(s,name),slots(family.schedule,name,true),now,s.days.slice(index),!!s.failed.length,notes)
 const {start,end,mine,others,greeting,summary,active,next,tomorrow,gap,transition,coordination}=plan
 const weather=snapshot.status==='Live'?prepareWeather(plan.weatherEvent,snapshot,now):''
 const suggestion=tip?.suggestion
 const advice=weather||suggestion||(transition?'Check whether you need extra time to switch plans.':
   tomorrow?'Set out what you need for '+tomorrow.title+' before bed.':'')
 const pct=(t:number)=>100*Math.min(1,Math.max(0,(t-start)/(end-start)))
 const tracks=[name,...new Set(others.map(e=>e.owner))].map(owner=>({
   owner,events:owner===name?mine:others.filter(e=>e.owner===owner)
 }))
 return <section className="adult-day" style={{'--person':color(name)} as CSSProperties}>
   <div className="adult-hello"><strong>{greeting}</strong> {summary}</div>
   <details className="adult-timeline">
     <summary>
       <span className="adult-caption">Your day at a glance</span>
       <span className="adult-scale" aria-hidden>
         <span/><span>{['12a','6a','Noon','6p','12a'].map((label,i)=>
           <i key={i} style={{left:(i?pct(end-(4-i)*6*3600000):0)+'%'}}>{label}</i>)}</span>
       </span>
       {tracks.map(({owner,events})=><span className="adult-track" key={owner} style={{color:color(owner)}}>
         <b>{owner===name?'You':owner}</b>
         <span className="adult-line" aria-hidden>
           {owner===name&&plan.window&&<span className="adult-window" style={{left:pct(plan.window.from)+'%',width:pct(plan.window.to)-pct(plan.window.from)+'%'}}/>}
           {events.map((e,i)=><i key={i} style={{left:pct(e.start)+'%',width:pct(e.end)-pct(e.start)+'%',opacity:e.end<=now ? .38 : 1}}/>)}
           <em style={{left:pct(now)+'%'}}/>
         </span>
       </span>)}
     </summary>
     <div className="adult-list">The red line marks now. Solid bars are timed plans.{gap&&" The striped space is your calendar opening."}</div>
     {tracks.map(({owner,events})=><div key={owner} className="adult-list">
       <b style={{color:color(owner)}}>{owner}</b>
       {events.map((e,i)=><div key={i}>{stamp(e.start,today)} – {stamp(e.end,today)} · {e.title}</div>)}
       {!events.length&&<div>No timed plans listed.</div>}
     </div>)}
     <p className="adult-thought">{tip?.thought??dailyThought(s.onDay(index),s.days[index],s.profileIndex)}</p>
   </details>
   <div className="adult-lines">
     {notes.length>0&&<div><b>All day</b> {notes.join(' · ')}</div>}
     {active.map((e,i)=><div key={i}><b>Now</b> {e.title} until {stamp(e.end,today)}</div>)}
     {next&&<div><b>Next · {at(next.start)}</b> {next.title}</div>}
     {gap&&<div className="adult-gap">{gap}</div>}
     {transition&&<div><b>Timing</b> {transition}</div>}
     {coordination&&<div><b>Family</b> {coordination}</div>}
     {tomorrow&&<div><b>Tomorrow · {at(tomorrow.start)}</b> {tomorrow.title}</div>}
   </div>
   {advice&&<div className="adult-advice"><b>{weather?'Weather':'One idea'}</b> {advice}
     {!weather&&suggestion&&<Credit at={tip?.at}/>}</div>}
 </section>
}
