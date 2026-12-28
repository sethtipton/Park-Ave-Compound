import {milestone} from '../src/planning.ts'
import {activityWeather} from '../src/activityWeather.ts'
const zone='America/New_York'
const date=new Intl.DateTimeFormat('sv-SE',{timeZone:zone})
const hour=new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'numeric',hourCycle:'h23'})
const clock=new Intl.DateTimeFormat('en-US',{timeZone:zone,hour:'numeric',minute:'2-digit'})
export const cleanTitle=title=>(title||'').replace(/https?:\/\/\S+|\S+@\S+/gi,'').replace(/\s+/g,' ').trim().slice(0,120)||'Busy'

export function personalPlan(calendar,labels,person,fields,at,snapshot){
  const {sources,events,days}=calendar
  const h=Number(hour.format(at))
  const period=h<12?'morning':h<17?'afternoon':'evening'
  const today=date.format(at),tomorrow=days[1].slice(0,10)
  if(today!==days[0].slice(0,10))return {period,partial:true}
  const selected=i=>sources[i]?.person===person&&!sources[i].community&&labels.includes(sources[i].label)
  const visible=events.flatMap(e=>{
    const i=e.sources.find(k=>selected(k)&&!sources[k].failed)
    if(i===undefined)return []
    const copy=e.copies?.[i]??e
    const start=Date.parse(e.start),end=Date.parse(copy.end??e.end)
    const day=e.allDay?e.start:date.format(start)
    if(e.allDay?day<today:end<=at)return []
    return [{title:cleanTitle(copy.title),start,end,day,free:!!copy.free,allDay:!!e.allDay}]
  }).sort((a,b)=>a.start-b.start)
  const busy=visible.filter(e=>!e.free&&!e.allDay&&e.day<=today)
  const next=busy.find(e=>e.start>at)
  const lead=fields.lead??30
  const plan={period,partial:sources.some((s,i)=>selected(i)&&s.failed)}
  const forecast=e=>activityWeather({allDay:e.allDay,start:new Date(e.start).toISOString(),end:new Date(e.end).toISOString()},snapshot,at)
  if(next)plan.next={title:next.title,time:clock.format(next.start),prepareNow:lead>0&&next.start-at<=lead*60000,homeForecast:forecast(next)}
  for(let i=1;i<busy.length;i++){
    const gap=Math.floor((busy[i].start-busy[i-1].end)/60000)
    if(gap<0||gap<lead||gap===0){
      plan.transition={from:busy[i-1].title,to:busy[i].title,gapMinutes:gap}
      break
    }
  }
  const mark=visible.find(e=>e.day>today&&milestone.test(e.title))
  if(mark)plan.milestone={title:mark.title,date:mark.day}
  const upcoming=visible.filter(e=>e.day===tomorrow&&!e.free)
  const matches=e=>fields.advance?.some(rule=>e.title.toLowerCase().split(/[^a-z0-9]+/).includes(rule))
  const prep=upcoming.find(matches)??(period==='evening'?upcoming.find(e=>!e.allDay)??upcoming[0]:null)
  if(prep)plan.tomorrow={title:prep.title,time:prep.allDay?'All day':clock.format(prep.start),
    dayBefore:!!matches(prep),homeForecast:forecast(prep)}
  return plan
}

export function planningLine(plan){
  const {period,transition:t,next,tomorrow, milestone:m}=plan
  if(t?.gapMinutes<0)return t.from+' and '+t.to+' overlap. Check the timing.'
  if(next?.prepareNow)return 'Get ready for '+next.title+' at '+next.time+'.'
  if(period==='morning'&&next&&!t)return
  if(t&&period!=='evening')return t.from+' → '+t.to+' · '+(t.gapMinutes?t.gapMinutes+' min between plans.':'Back to back.')
  if(tomorrow&&(period==='evening'||tomorrow.dayBefore))return 'Tomorrow · '+tomorrow.time+' · '+tomorrow.title
  if(m)return new Date(m.date+'T12:00Z').toLocaleDateString('en-US',{timeZone:zone,month:'short',day:'numeric'})+' · '+m.title
}

// For a specific plan, let the model rank supported actions instead of inventing gear.
export function actionsFor(plan){
  if(!plan)return
  const cue=planningLine(plan)
  if(!cue)return
  const t=plan.transition
  if(plan.next?.prepareNow&&!(t?.gapMinutes<0)){
    const f=plan.next.homeForecast
    if(f&&!f.partial&&f.peakPrecipPct>=50)return ['Take rain gear if you’re heading outside near home.']
    if(f&&!f.partial&&f.lowF<=35)return ['Take a warm layer if you’ll be outside near home.']
    return ['Check what you need before you start.','Take a moment to wrap up what you’re doing.']
  }
  if(t&&(plan.period!=='evening'||t.gapMinutes<0))return t.gapMinutes<0?
    ['Check which times are fixed before changing either plan.','Compare the end times and check whether you need to be at both.']:
    ['Set out what you need for both plans together.','Check whether you have enough time to switch between the two.']
  const tomorrow=plan.tomorrow
  const prep=tomorrow&&(plan.period==='evening'||tomorrow.dayBefore)
  const event=prep?tomorrow:plan.milestone
  if(!event)return
  const f=event.homeForecast
  if(f&&!f.partial){
    if(f.peakPrecipPct>=50)return ['If you’re heading out from home tomorrow, put rain gear by the door.','Check the chance of rain at home again before heading out tomorrow.']
    if(f.lowF<=35)return ['Set out a warm layer if you’ll be outside near home tomorrow.','Check the temperature at home before heading outside tomorrow.']
  }
  const title=event.title
  if(/\b(birthday|anniversary|wedding)\b/i.test(title))return ['Think of a favorite memory to share.','Consider writing a short personal message.']
  if(/\b(practice|lesson|recital|concert|exam)\b/i.test(title))return ['Pick one thing you’d like to practice.','Think of one question you’d like to ask.','Check what you need to bring and put it in one spot.']
  if(/\b(trip|flight|vacation)\b/i.test(title))return ['Review the itinerary before packing.','Make a short list of things to bring.']
  if(/\b(no school|school closed|break)\b/i.test(title))return ['Check what changes in your usual routine.','Talk through the change of plans together.']
  return ['Check the details for anything to prepare.','Pick one small thing to get ready ahead of time.']
}
