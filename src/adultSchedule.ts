import {localDay} from './activities.ts'
import {activityWeather} from './activityWeather.ts'

const zone='America/New_York'
const clock=new Intl.DateTimeFormat('en-US',{timeZone:zone,hour:'numeric',minute:'2-digit'})
const hour=new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'numeric',hourCycle:'h23'})
const minute=60000
type Copy={title:string,end:string,free?:boolean}
type Item=Copy&{start:string,allDay:boolean,sources:number[],copies?:Record<number,Copy>}
type Schedule={events:Item[],sources:{person:string|null,failed?:boolean,community?:boolean}[]}
export type Slot={title:string,owner:string,start:number,end:number}

// Read only copies from the already filtered schedule. No locations, notes or new requests.
export function slots(schedule:Schedule,person:string,family=false){
 const list:Slot[]=[]
 for(const event of schedule.events){
   if(event.allDay)continue
   const seen=new Set<string>()
   for(const i of event.sources){
     const source=schedule.sources[i],copy=event.copies?.[i]??event
     const owner=source.person||'Shared'
     if((family?owner===person:owner!==person)||source.failed||source.community||copy.free||seen.has(owner))continue
     const start=Date.parse(event.start),end=Date.parse(copy.end)
     if(!(end>start))continue
     seen.add(owner)
     list.push({owner,start,end,title:copy.title})
   }
 }
 return list.sort((a,b)=>a.start-b.start||b.end-a.end)
}

export const at=(t:number)=>clock.format(t)
export function dayPlan(name:string,own:Slot[],family:Slot[],now:number,days:string[],partial:boolean,allDay:string[]){
 const [start,end,after]=days.slice(0,3).map(d=>Date.parse(d))
 const today=(e:Slot)=>e.start<end&&e.end>start
 const mine=own.filter(today)
 const others=family.filter(e=>today(e)&&!mine.some(m=>m.start===e.start&&m.title===e.title))
 const pending=mine.filter(e=>e.end>now)
 const coming=pending.filter(e=>e.start>now)
 const active=pending.filter(e=>e.start<=now)
 const next=coming[0]
 const first=own.find(e=>e.start>=end&&e.start<after)
 const h=Number(hour.format(now))
 const evening=h>=17
 const greeting=(h<5?'Hello':h<12?'Good morning':h<17?'Good afternoon':'Good evening')+', '+name+'.'
 const count=coming.length
 const summary=partial?'Showing confirmed entries only.':
   count?'You have '+count+(count===1?' plan':' plans')+' left today.':
   active.length?'Nothing else scheduled after this.':
   evening&&!allDay.length?'Nothing else scheduled tonight.':mine.length?'No more timed plans today.':'No timed plans today.'
 const tomorrow=evening||!pending.length?first:undefined
 const weatherEvent=[...coming,tomorrow].find(e=>e&&!/\b(phone|call|zoom|webinar|virtual|online|facetime|teams meeting|google meet)\b/i.test(e.title))

 // Compare each start with the latest end in the current group, even with nested meetings.
 let last:Slot|undefined,transition='',window: {from:number,to:number}|undefined
 for(const e of mine){
   if(last&&e.start>now){
     const minutes=Math.floor((e.start-last.end)/minute)
     if(!transition&&minutes<30&&last.end>=now){
       const timing=minutes<0?'Overlaps '+last.title:minutes===0?'Right after '+last.title:minutes+' min after '+last.title
       transition=e.title+' · '+at(e.start)+' · '+timing+'.'
     }
     const from=Math.max(last.end,now)
     if(!window&&!partial&&!allDay.length&&e.start-from>=30*minute)
       window={from,to:e.start}
   }
   if(!last||e.end>last.end)last=e
 }
 if(!window&&!partial&&!allDay.length&&!active.length&&next&&next.start-now>=30*minute)
   window={from:now,to:next.start}
 const gap=window?'Open '+(window.from===now?'now':at(window.from))+' to '+at(window.to)+'.':''

 // Prefer the first nearby handoff or overlap over unrelated family activity.
 const future=others.filter(e=>e.start>now)
 let coordination=''
 for(const f of future){
   const nearby=mine.find(e=>e.end>f.start&&e.start<f.end)||
     mine.filter(e=>e.end<=f.start&&f.start-e.end<=45*minute).sort((a,b)=>b.end-a.end)[0]
   if(!nearby)continue
   const mins=Math.round((f.start-nearby.end)/minute)
   const relation=mins<0?'overlaps':mins===0?'right after':mins+' min after'
   coordination=f.owner+' · '+f.title+' at '+at(f.start)+' · '+relation+' '+nearby.title+'.'
   break
 }
 if(!coordination&&future.length){
   const f=future[0]
   coordination=f.owner+' · '+f.title+' at '+at(f.start)+'.'
 }
 return {start,end,mine,others,greeting,summary,active,next,tomorrow,gap,window,transition,coordination,weatherEvent}
}

export function prepareWeather(event:Slot|undefined,feed:Parameters<typeof activityWeather>[1],now:number){
 if(!event)return ''
 const w=activityWeather({start:new Date(event.start).toISOString(),end:new Date(event.end).toISOString()},feed,now)
 if(!w||w.partial)return ''
 const when=localDay.format(event.start)===localDay.format(now)?'':' tomorrow'
 const context=' near home during '+event.title+when+'. '
 if(/snow/i.test(w.conditions??''))return 'Snow possible'+context+'Keep boots handy if heading out.'
 if((w.peakPrecipPct??0)>=50||/rain|pour/i.test(w.conditions??'')){
   const chance=(w.peakPrecipPct??0)>=50?w.peakPrecipPct+'% chance of precipitation':'Rain possible'
   return chance+context+'Take rain gear if heading out.'
 }
 if(w.lowF!=null&&w.lowF<50)return 'As low as '+w.lowF+'°F'+context+'Bring a warm layer if heading out.'
 if((w.peakWindMph??0)>=20)return 'Wind up to '+w.peakWindMph+' mph'+context+'Take a windbreaker if heading out.'
 return ''
}
