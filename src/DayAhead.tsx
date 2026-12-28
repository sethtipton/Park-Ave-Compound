import {profileColors,useSchedule} from './ParkCalendar'
import {familyWindow} from './upcomingWindow'
import {planWeek} from './planning'
import {activityWeather} from './activityWeather'
import type {Snapshot} from './display'
type Schedule=ReturnType<typeof useSchedule>
export function overview(s:Schedule,people:string[],now:number){
 return familyWindow(s.events,s.sources,people,s.active,now)
}
type View=ReturnType<typeof overview>
// Inline line art keeps the wall legible without loading a separate icon library.
const pictures:[RegExp,string][]=[
 [/school|class|pto|teacher|library|book|reading/i,'M12 7Q8 3 2 5v14q6-2 10 2 4-4 10-2V5Q16 3 12 7v14'],
 [/gymnast|soccer|game|sport|swim|dance|practice|gym /i,'M12 2l3 6.5 7 1-5 5 1 7-6-3.5-6 3.5 1-7-5-5 7-1z'],
 [/party|birthday|celebrat/i,'M3 8h18v4H3zM5 12v9h14v-9M12 8v13m0-13Q2 7 7 3q3-2 5 5 2-7 5-5 5 4-5 5'],
 [/dinner|lunch|breakfast|brunch|meal/i,'M4 3v6q3 4 6 0V3M7 3v18M18 21V3q-5 4-4 10h4'],
 [/music|piano|concert|sing/i,'M8 17V6l12-3v12M8 17a3 3 0 1 1-3-3h3M20 15a3 3 0 1 1-3-3h3'],
 [/dentist|doctor|health|medical/i,'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z']
]
function ActivityIcon({title,listing}:{title?:string,listing:boolean}){
 const path=title?(listing?pictures[0][1]:pictures.find(([pattern])=>pattern.test(title))?.[1])??'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M8 15l3 3 5-5':'M3 17h18M6 17a6 6 0 0 1 12 0M12 4v3M4 8l2 2m14-2-2 2'
 return <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8"><path d={path}/></svg>
}
export function NextUp({data,open,timeFirst}:{data:View,open:(name:string,event?:Schedule['events'][number])=>void,timeFirst:boolean}){
 return <section className="next-up" data-first={timeFirst?'time':'activity'} aria-label="Next for each person">
 {data.rows.slice(0,-1).map(({name,next,status},i)=>{
   const [first,second]=next?data.when(next).split(' · '):['Calendar']
   return <button key={name} style={{color:profileColors[i]}} onClick={()=>open(name,next)}>
     <ActivityIcon title={next?.title} listing={!!next&&data.isCommunity(next)}/>
     <b>{name}</b><span>{next?.title||status||'No event this week'}</span>
     <small>{second&&<em>{first}</em>}{second||first}</small>
   </button>
 })}
 </section>
}
export function FamilyWindow({data,s,now,snapshot}:{data:View,s:Schedule,now:number,snapshot:Snapshot}){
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
 const activity=/gymnast|ninja|practice|soccer|swim|dance/i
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
   advice.push(group.map(e=>owners(e).join(' & ')+' ('+e.title+')').join(' and ')+' start together at '+clock.format(at)+(group.some(e=>activity.test(e.title))?'. Confirm locations and who will handle each pickup.':'. Check whether both plans need the same person or car.')+(next?' The last activity ends at '+clock.format(last)+', leaving '+gap+' minutes before '+next.title+'.':''))
 }
 const sports=events.filter(e=>!e.allDay&&!data.isCommunity(e)&&activity.test(e.title))
 if(sports.length)advice.push('Set out activity clothes and water bottles for '+[...new Set(sports.flatMap(owners))].join(' and ')+' before departure.')
 const cues=[...new Set([...plan.conflicts.map(t=>'Check the overlap · '+t),...advice,...plan.prep.filter(t=>!(activity.test(t)&&t.includes('set out anything'))),...data.handoffs.filter(t=>!t.includes('overlapping plans')||!advice.some(a=>a.includes('start together')))])].slice(0,4)
 const pct=(at:number)=>Math.min(100,Math.max(0,100*(at-now)/(data.end-now)))
 return <div className="day-ahead">
   <div className="horizon">{data.period} · Next 24 hours</div>
   <p>{data.summary}</p>
   {cues.length>0&&<section className="brief-advice"><b>Plan ahead</b>{cues.map(c=><p key={c}>{c}</p>)}</section>}
   {s.status&&<p>{s.status}</p>}
   <div className="horizon">Family timeline · Eastern</div>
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
    {data.rows.filter(r=>r.status).map(r=><small key={r.name}>{r.name} · {r.status}</small>)}
   </div>
 </div>
}
