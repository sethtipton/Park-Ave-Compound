import {windows} from '../overnight.mjs'
import {stats} from '../voyager.mjs'
import {activityWeather,weatherLabel} from '../../../src/activityWeather.ts'
const hour=3600000
const zone='America/New_York'
const stamp=new Intl.DateTimeFormat('en-US',{timeZone:zone,month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
const day=new Intl.DateTimeFormat('sv-SE',{timeZone:zone})
export const when=t=>stamp.format(t)
const minutes=ms=>Math.round(ms/60000)
export function roomFacts(series,at,question){
  const night=/last night|overnight/i.test(question)
  const {start,end}=night?windows(at).at(-1):{start:at-(/week|7 days/i.test(question)?168:24)*hour,end:at}
  const unit=series.label==='Humidity'?'%':'°F'
  const points=series.points
  let known=0,total=0,min=Infinity,max=-Infinity
  // Do not extend an old observation into a missing overnight window.
  for(let i=0;i<points.length;i++){
    const [t,v]=points[i]
    const duration=Math.min(points[i+1]?.[0]??end,end,t+6*hour)-Math.max(start,t)
    if(v==null||duration<=0)continue
    min=Math.min(min,v);max=Math.max(max,v);known+=duration;total+=v*duration
  }
  const text=known?series.room+' averaged '+(total/known).toFixed(1)+unit+' and ranged from '+min+unit+' to '+max+unit+'.':'No usable '+series.room+' readings for that window.'
  const gap=end-start-known
  return {text,source:'Voyager · '+when(start)+' – '+when(end)+' ET',limit:gap>0?Math.ceil(gap/60000)+' minutes missing. Only known intervals count.':'Time-weighted from recorded room changes.'}
}
export function heatFacts(points,at){
  const start=at-168*hour
  const runs=[]
  for(const [i,p] of points.entries()){
    if(p[3]!==1||p[0]>=at)continue
    const last=runs.at(-1)
    const to=points[i+1]
    const run=last&&last.end===p[0]?last:{start:p[0],uncertainStart:points[i-1]?.[3]!==0}
    run.end=to?.[0]??at
    run.stopped=to?.[3]===0
    run.ongoing=!to
    if(run!==last)runs.push(run)
  }
  const r=runs.at(-1),s=stats(points,start,at,3)
  const text=r?'The most recent second-floor heat call was recorded '+(r.uncertainStart?'at least ':'')+'from '+when(r.start)+' to '+(r.ongoing?'the latest check':when(r.end))+' ET ('+minutes(r.end-r.start)+' min observed).'+(r.stopped?'':r.ongoing?' Last reported as heating.':' The stop time is unknown.'):'No heat calls recorded in the available intervals.'
  return {text,source:'Voyager · previous 7 days through '+when(at)+' ET',limit:'Thermostat demand only. Burner operation is unverified.'+(s.unknownMinutes?' '+(s.unknownMinutes/60).toFixed(1)+' hours unknown.':'')}
}
export function plans(snapshot,owner,at,tomorrow,feed){
  const i=tomorrow?1:0
  if(!snapshot||snapshot.owner!==owner||!(at>=snapshot.at&&at-snapshot.at<900000)||day.format(at)!==snapshot.days[0].slice(0,10))return null
  const start=snapshot.days[i],end=snapshot.days[i+1]
  const entries=snapshot.entries.filter(e=>e.allDay?e.start<end.slice(0,10)&&e.end>start.slice(0,10):
    Date.parse(e.start)<Date.parse(end)&&Date.parse(e.end)>Math.max(at,Date.parse(start)))
  const weather=activityWeather({start:tomorrow?start:new Date(at).toISOString(),end},feed,at)
  const times=entries.slice(0,10).map(e=>{
    const forecast=activityWeather(e,feed,at)
    return (e.allDay?'All day':when(Date.parse(e.start)))+' · '+e.scope+' · '+e.kind+(forecast?' · '+weatherLabel(forecast):'')
  })
  const headline=(tomorrow?'Tomorrow':'Today')+' · '+(times.length?entries.length+' calendar '+(entries.length===1?'item':'items'):'No remaining items in the available calendars')
  const text=[headline,...times,weather?'At home · '+weatherLabel(weather):'Home forecast unavailable.'].join('\n')
  const actions=['Review what you need before leaving.','Pick one thing to get ready ahead of time.']
  if(entries.some(e=>e.kind==='Meeting or deadline'))actions.push('Check the materials for the meeting or deadline.')
  if(entries.some(e=>e.kind==='School closure'))actions.push('Check how the school closure changes the usual routine.')
  if(entries.some(e=>e.kind==='Travel'))actions.push('Review the itinerary and check what needs packing.')
  if(weather?.lowF<=35)actions.unshift('Set out a warm layer if you’ll be outside near home.')
  if(weather?.peakPrecipPct>=50)actions.unshift('Keep rain gear handy if heading outside near home.')
  return {text,actions,source:'Selected calendar sync · '+when(snapshot.at)+' ET'+(weather?' · HA forecast '+when(feed.forecastAt)+' ET':''),
    limit:owner+' and shared calendars only. '+(snapshot.partial?'Some calendars failed. ':'')+(entries.length>10?'First ten shown. ':'')+'Titles omitted. Availability and rides unconfirmed.'}
}
