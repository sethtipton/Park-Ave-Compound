import {profileColors,useSchedule} from './ParkCalendar'
import {familyWindow} from './upcomingWindow'
import {planWeek} from './planning'
import {outfit} from './outfit'
import {activityWeather,freshHours} from './activityWeather'
import {Picture} from './Illustrations'
import {activity,friendlyTime,preference} from './activities'
import type {Snapshot} from './display'
type Schedule=ReturnType<typeof useSchedule>
export function overview(s:Schedule,people:string[],now:number){
 return familyWindow(s.events,s.sources,people,s.active,now)
}
type View=ReturnType<typeof overview>
export function NextUp({data,open,timeFirst,now}:{data:View,now:number,open:(name:string,event?:Schedule['events'][number])=>void,timeFirst:boolean}){
 return <section className="next-up" data-first={timeFirst?'time':'activity'} aria-label="Next for each person">
 {data.rows.slice(0,-1).map(({name,next,status},i)=>{
   const [first,second]=next?data.when(next).split(' · '):['Calendar']
   const kind=next?preference(name,next.title)||activity(next.title,data.isCommunity(next)):''
   const relative=next&&!next.allDay&&i>=2?friendlyTime(Date.parse(next.start),now):''
   return <button key={name} style={{color:profileColors[i]}} onClick={()=>open(name,next)}>
     <Picture kind={kind||'Event'}/>
     <b>{name}</b><span>{next?.title||status||'No event this week'}</span>
     <small>{second&&<em>{first}</em>}{second||first}</small>
     {kind&&<i>{kind}{relative&&relative!=='Now'&&' · '+relative}</i>}
   </button>
 })}
 </section>
}
export function FamilyWindow({data,s,now,snapshot,tip}:{tip?:string,data:View,s:Schedule,now:number,snapshot:Snapshot}){
 if(!s.data||s.active.length===s.failed.length)return <p>{s.status}</p>
 const plan=planWeek(data.plans,s.sources,s.days[0].slice(0,10),now,e=>snapshot.status==='Live'?activityWeather(e,snapshot,now):undefined)
 const events=[...new Set(data.rows.flatMap(r=>[...r.all,...r.list]))]
 const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'})
 const clock=new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/New_York'})
 const dayOf=(e:typeof events[number])=>e.allDay?e.start:date.format(Date.parse(e.start))
 events.sort((a,b)=>dayOf(a).localeCompare(dayOf(b))||Number(b.allDay)-Number(a.allDay)||Date.parse(a.start)-Date.parse(b.start))
 const owners=(e:typeof events[number])=>[...new Set(e.sources.map(i=>s.sources[i].person||s.sources[i].label))]
 const advice:string[]=[]
 const closures=events.filter(e=>e.allDay&&/no school|school closed|winter break|spring break/i.test(e.title))
 if(closures.length)advice.push('Check daytime coverage for '+[...new Set(closures.flatMap(owners))].join(' and ')+'. The school calendar lists '+closures[0].title+'. Confirm any changes to usual drop-off and pickup.')
 const sport=/gymnast|ninja|practice|soccer|swim|dance/i
 const starts=new Map<number,typeof events>()
 for(const e of data.plans.filter(e=>!e.free)){
   const at=Date.parse(e.start)
   starts.set(at,[...(starts.get(at)??[]),e])
 }
 for(const [at,group] of starts){
   if(group.length<2||new Set(group.flatMap(owners)).size<2)continue
   const last=Math.max(...group.map(e=>Date.parse(e.end)))
   const next=data.plans.find(e=>Date.parse(e.start)>=last&&Date.parse(e.start)-last<=3600000&&!e.free)
   const gap=next?Math.round((Date.parse(next.start)-last)/60000):0
   advice.push(group.map(e=>owners(e).join(' & ')+' ('+e.title+')').join(' and ')+' start together at '+clock.format(at)+(group.some(e=>sport.test(e.title))?'. Confirm locations and who will handle each pickup.':'. Check whether both plans need the same person or car.')+(next?' The last activity ends at '+clock.format(last)+', leaving '+gap+' minutes before '+next.title+'.':''))
 }
 const sports=events.filter(e=>!e.allDay&&Date.parse(e.start)>now&&!data.isCommunity(e)&&sport.test(e.title))
 if(sports.length)advice.push('Set out activity clothes and water bottles for '+[...new Set(sports.flatMap(owners))].join(' and ')+' before departure.')
 const hours=snapshot.status==='Live'?freshHours(snapshot,now):[]
 const nextWet=hours.find(h=>h.at<data.end&&((h.precipPct??0)>=50||/rain|snow|pour/.test(h.condition??'')))
 if(nextWet){
   const when=date.format(nextWet.at)===date.format(now)?'today':'tomorrow'
   const gear=outfit([nextWet]).join(' and ').toLowerCase()
   advice.push('Precipitation is possible near home '+when+' around '+clock.format(nextWet.at)+'.'+(gear?' Set out '+gear+' if heading outside.':''))
 }
 const following=s.commitments.filter(e=>e.allDay?e.start>date.format(data.end-1):Date.parse(e.start)>=data.end)
   .sort((a,b)=>dayOf(a).localeCompare(dayOf(b))||a.start.localeCompare(b.start)).slice(0,3)
 const cues=[...new Set([...plan.conflicts.map(t=>'Check the overlap · '+t),...data.handoffs.filter(t=>!t.includes('overlapping plans')||!advice.some(a=>a.includes('start together'))),...advice,...plan.prep.filter(t=>!(sport.test(t)&&t.includes('set out anything')))])].slice(0,4)
 const pct=(at:number)=>Math.min(100,Math.max(0,100*(at-now)/(data.end-now)))
 return <div className="day-ahead">
   <div className="horizon">What matters today · Next 24 hours</div>
   <p>{data.summary}</p>
   <section className="brief-advice"><b>Get ready</b>
    {cues.map(c=><p key={c}>{c}</p>)}
    {tip&&!cues.includes(tip)&&<p>{tip}</p>}
    {!tip&&!cues.length&&<p>No special preparation stands out in the visible calendars.</p>}
   </section>
   {s.status&&<p>{s.status}</p>}
   <div className="horizon">Who needs to be where · Eastern</div>
   <div className="family-axis">
    <div className="rail-labels">{[0,6,12,18,24].map(n=><span key={n}>{n?clock.format(now+n*3600000):'Now'}</span>)}</div>
    {data.rows.map(({name,list,all},i)=><div className="person-lane" key={name} style={{color:profileColors[i]||'var(--park-shared)'}}>
      <b>{name}</b><div className="time-rail">{list.map((e,k)=><i key={k} title={e.title}
        style={{left:pct(Date.parse(e.start))+'%',width:Math.max(.6,pct(Date.parse(e.end))-pct(Date.parse(e.start)))+'%'}}/>)}
        {!!all.length&&<small>All day</small>}
      </div>
    </div>)}
   </div>
   <div className="brief-agenda">
    {events.map((e,k)=><article key={k}>
      <strong>{data.when(e)}{!e.allDay&&Date.parse(e.start)>now?' – '+clock.format(Date.parse(e.end)):''}</strong>
      <div>{owners(e).map(name=><b key={name} style={{color:profileColors[data.rows.findIndex(r=>r.name===name)]||'var(--park-shared)'}}>{name} </b>)}{e.title}</div>
      {e.location&&<small>{e.location}</small>}
      {e.description&&<p>{e.description}</p>}
      {data.isCommunity(e)&&<small>{s.sources[e.sources[0]].label} · Calendar notice</small>}
    </article>)}
    {!!following.length&&<section className="coming-up"><div className="horizon">Looking ahead · After the next 24 hours</div>
      {following.map((e,i)=><p key={i}><b>{data.when(e)} · {owners(e).join(' & ')}</b> {e.title}</p>)}
    </section>}
    {data.rows.filter(r=>r.status).map(r=><small key={r.name}>{r.name} · {r.status}</small>)}
   </div>
 </div>
}
