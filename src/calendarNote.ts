import {milestone} from './planning.ts'
type Item={title:string,start:string,end:string,allDay:boolean,sources:number[]}
const zone='America/New_York'
const weekday=new Intl.DateTimeFormat('en-US',{timeZone:zone,weekday:'long'})
const clock=new Intl.DateTimeFormat('en-US',{timeZone:zone,hour:'numeric',minute:'2-digit'})
const short=(title:string)=>{
  const text=title.replace(/\s+/g,' ').replace(/[.?!]+$/,'').trim()
  return text.length>46?text.slice(0,43).trimEnd()+'…':text
}

// Input has already been filtered and resolved to the visible calendar copies.
export function calendarNote<T extends Item>(events:T[],days:string[],now:number,owner:(e:T)=>string,weather:(e:T)=>string){
  const pending=events.filter(e=>e.allDay?e.end>days[0].slice(0,10):Date.parse(e.end)>now)
  const timed=pending.filter(e=>!e.allDay)
  const next=timed.find(e=>Date.parse(e.start)>now)??timed[0]??pending[0]
  if(!next)return ''
  const day=(e:T)=>e.allDay?Math.max(0,days.findIndex(d=>d.startsWith(e.start))):
    days.filter(d=>Date.parse(d)<=Date.parse(e.start)).length-1
  const when=(e:T)=>{
    const i=day(e)
    return i<=0?'today':i===1?'tomorrow':'on '+weekday.format(Date.parse(days[i]))
  }
  const big=pending.filter(e=>e!==next&&e.title!==next.title&&milestone.test(e.title))
    .sort((a,b)=>day(a)-day(b)||Date.parse(a.start)-Date.parse(b.start))[0]
  const current=!next.allDay&&Date.parse(next.start)<=now
  const who=owner(next)
  const timing=current?'now':when(next)+(next.allDay?'':' at '+clock.format(Date.parse(next.start)))
  const outlook=weather(next)
  return (current?'Underway':'Up next')+(who?' for '+who:'')+' — '+short(next.title)+' '+timing+
    (outlook?' ('+outlook+')':'')+(big?', and '+short(big.title)+' is '+when(big):'')+'.'
}

const thoughts={
  practice:['A slow try teaches you where to look next.','One good question can unlock a whole lesson.','The awkward part is often where learning starts.','Notice what feels easier than it did last time.'],
  celebration:['Tell someone exactly what you love about them.','Ask for the story behind an old photo.','A favorite memory makes a wonderful gift.','Give someone your full attention for a few minutes.'],
  full:['Take one quiet breath between plans.','Leave a little space for the unexpected.','One thing at a time is a good pace.','Give the person in front of you your whole attention.'],
  everyday:['What would you try if it were fine to be a beginner?','Look for something familiar that changed a little today.','Ask someone what made them laugh today.','Follow one small curiosity a little further.','What’s one thing today you’d like to remember?','A kind word is worth saying out loud.','Try making something just for the fun of it.']
}
export function dailyThought(today:Item[],day:string,profileIndex:number){
  const theme=today.some(e=>/\b(birthday|wedding|anniversary|graduation)\b/i.test(e.title))?'celebration':
    today.some(e=>/\b(practice|lesson|class|rehearsal|exam|game)\b/i.test(e.title))?'practice':
    today.filter(e=>!e.allDay).length>=3?'full':'everyday'
  const pool=thoughts[theme]
  return pool[(Math.floor(Date.parse(day.slice(0,10))/86400000)+profileIndex)%pool.length]
}
