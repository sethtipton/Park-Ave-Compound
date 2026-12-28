const timeZone='America/New_York'
const clock=new Intl.DateTimeFormat('en-US',{timeZone,hour:'numeric',minute:'2-digit'})
const day=new Intl.DateTimeFormat('sv-SE',{timeZone})
const weekday=new Intl.DateTimeFormat('en-US',{timeZone,weekday:'short'})
const hour=3600000
const listNames=new Intl.ListFormat('en')
const hourOfDay=new Intl.DateTimeFormat('en-GB',{timeZone,hour:'2-digit',hourCycle:'h23'})
type Item={start:string,end:string,title:string,sources:number[],allDay:boolean,free?:boolean}
type Source={person:string|null,label:string,failed?:boolean,community?:boolean}
export function familyWindow<T extends Item>(events:T[],sources:Source[],people:string[],active:Source[],now:number){
 const today=day.format(now),tomorrow=new Date(Date.parse(today)+86400000).toISOString().slice(0,10)
 const end=now+24*hour
 // A date-only entry starting exactly at the end of the window belongs to the next briefing.
 const lastDay=day.format(end-1)
 const when=(e:T)=>{
   const at=Date.parse(e.allDay?e.start+'T12:00Z':e.start)
   const d=day.format(at)
   if(!e.allDay&&at<=now)return 'Now · until '+clock.format(Date.parse(e.end))
   const prefix=d<=today?'':d===tomorrow?'Tomorrow · ':weekday.format(at)+' · '
   return prefix+(e.allDay?'All day':clock.format(at))
 }
 const future=events.filter(e=>e.allDay?e.end>today:Date.parse(e.end)>now)
 const timed=future.filter(e=>!e.allDay).sort((a,b)=>Date.parse(a.start)-Date.parse(b.start))
 const soon=timed.filter(e=>Date.parse(e.start)<end)
 const names=(e:T)=>[...new Set(e.sources.map(i=>sources[i].person||sources[i].label))]
 const isCommunity=(e:T)=>e.sources.every(i=>sources[i].community)
 const rows=[...people,'Shared'].map((name,i)=>{
   const match=(s:Source)=>i===people.length?!s.person:s.person===name
   const owns=(e:T)=>e.sources.some(k=>match(sources[k]))
   const enabled=active.filter(match)
   const status=!enabled.length?'Calendars hidden':enabled.every(s=>s.failed)?'Unavailable':enabled.some(s=>s.failed)?'Partial calendar':''
   const all=future.filter(e=>e.allDay&&owns(e))
   const list=soon.filter(owns)
   const upcoming=timed.find(e=>owns(e)&&Date.parse(e.start)>=now)
   // Show an earlier school day ahead of a later timed appointment.
   const next=all[0]&&upcoming&&all[0].start<day.format(Date.parse(upcoming.start))?all[0]:upcoming??list[0]??all[0]
   return {name,status,next,list,all:all.filter(e=>e.start<=lastDay)}
 })
 const plans=soon.filter(e=>!isCommunity(e))
 // Select one lead per calendar owner so a busy morning cannot crowd out later plans.
 const personal=rows.slice(0,-1)
 const leads=new Set(rows.map(r=>r.list.find(e=>!isCommunity(e))??r.all.find(e=>!isCommunity(e))).filter((e):e is T=>!!e))
 const entries=[...plans,...future.filter(e=>e.allDay&&e.start<=lastDay&&!isCommunity(e))]
 const describe=(e:T)=>names(e).join(' & ')+' · '+e.title+' ('+when(e)+')'
 const hourAt=(t:number)=>Number(hourOfDay.format(t))
 const h=hourAt(now)
 const period=h<5?'Overnight':h<12?'This morning':h<17?'This afternoon':'This evening'
 const nextMorning=plans.find(e=>day.format(Date.parse(e.start))===tomorrow&&hourAt(Date.parse(e.start))<10)
 const sentence=(e:T)=>{
   const starts=Date.parse(e.start),ends=Date.parse(e.end)
   const people=e.sources.map(i=>sources[i].person).filter((p):p is string=>!!p)
   const participants=[...new Set(people)]
   const subject=participants.length?listNames.format(participants)+(participants.length===1?' has ':' have '):'The shared calendar lists '
   if(e.allDay)return subject+e.title+' all day '+(e.start>today?'tomorrow.':'today.')
   const time=(t:number)=>(day.format(t)===tomorrow?'tomorrow at ':day.format(t)>tomorrow?weekday.format(t)+' at ':'')+clock.format(t)
   if(starts<=now)return subject+e.title+' underway until '+time(ends)+'.'
   const mins=Math.ceil((starts-now)/60000)
   return subject+e.title+(day.format(starts)>today?' ':' at ')+time(starts)+(mins<=60?' (in '+mins+(mins===1?' minute)':' minutes)'):'')+'.'
 }
 const quiet=personal.filter(r=>!r.status&&!r.list.length&&!r.all.length).map(r=>r.name)
 const sentences=entries.filter(e=>leads.has(e)).map(sentence)
 const remaining=entries.length-sentences.length
 for(const row of personal){
   const notice=[...row.all,...row.list].find(isCommunity)
   if(notice)sentences.push(row.name+'’s '+sources[notice.sources[0]].label+' calendar lists '+notice.title+' ('+when(notice)+').')
 }
 if(remaining){
   const extra=entries.filter(e=>!leads.has(e))
   if(remaining===1)sentences.push(sentence(extra[0]))
   else sentences.push(remaining+' more entries include '+listNames.format(extra.slice(0,2).map(e=>e.title+' ('+when(e)+')'))+'.')
 }
 if(quiet.length)sentences.push(listNames.format(quiet)+(quiet.length===1?' has':' have')+' no individual events listed.')
 for(const row of personal){
   if(row.status)sentences.push(row.name+'’s calendar '+(row.status==='Partial calendar'?'is incomplete.':row.status==='Calendars hidden'?'is hidden.':'is unavailable.'))
 }
 if(h>=17&&nextMorning)sentences.push('Consider getting ready tonight for '+nextMorning.title+' at '+clock.format(Date.parse(nextMorning.start))+' tomorrow.')
 const summary=sentences.join(' ')||'No family events are listed in the next 24 hours.'
 const handoffs:string[]=[]
 for(let i=0;i<plans.length;i++)for(const b of plans.slice(i+1)){
   const a=plans[i],gap=Math.floor((Date.parse(b.start)-Date.parse(a.end))/60000)
   if(gap>=30)break
   if(a.free||b.free||names(a).some(n=>names(b).includes(n))||!a.sources.some(k=>sources[k].person)||!b.sources.some(k=>sources[k].person))continue
   const pair=names(a).join(' & ')+' and '+names(b).join(' & ')
   handoffs.push(pair+(gap<0?' have overlapping plans':' have only '+gap+' minutes between plans')+' around '+when(b)+'. Check whether either needs a ride.')
 }
 const highlight=plans.slice(0,2).map(describe).join('  /  ')||rows.slice(0,-1).filter(r=>r.next).slice(0,2).map(r=>r.name+' · '+r.next!.title+' ('+when(r.next!)+')').join('  /  ')
 return {rows,summary,period,when,highlight,quiet,plans,isCommunity,handoffs,end}
}
