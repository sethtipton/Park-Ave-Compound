import {readWeek} from './voyager.mjs'

const hour=3600000,day=24*hour
const eastern=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'})
// Both endpoints are unambiguous on daylight saving transition nights.
function wallTime(date,h){
  const guess=date+(h+5)*hour
  return +eastern.format(guess).slice(-2)===h?guess:guess-hour
}
export function windows(at){
  const local=eastern.format(at)
  const last=Date.parse(local.slice(0,10)+'T00:00Z')-(+local.slice(-2)<6?day:0)
  return Array.from({length:7},(_,i)=>{
    const morning=last-(6-i)*day
    return {start:wallTime(morning-day,22),end:wallTime(morning,6)}
  })
}
const mean=values=>values.reduce((n,x)=>n+x,0)/values.length

// Each room contributes equally, even when one sensor reports more frequently.
export function compare(windows,rows,ids){
  if(ids.length!==3||new Set(ids).size!==3||ids.some(id=>!id))throw Error('Check room mapping')
  const buckets=new Map()
  for(const [id,t,v] of rows){
    const index=ids.indexOf(id)
    if(index<0)continue
    const key=Math.floor(t/hour)*hour
    if(!buckets.has(key))buckets.set(key,[[],[],[]])
    buckets.get(key)[index].push(v)
  }
  const nights=windows.map(({start,end})=>{
    const hours=[]
    for(let t=start;t<end;t+=hour){
      const group=buckets.get(t)
      if(!group||group.some(a=>!a.length||!a.every(Number.isFinite)))return {start,end}
      const [office,a,b]=group.map(mean)
      hours.push([office,(a+b)/2])
    }
    const office=mean(hours.map(r=>r[0])),reference=mean(hours.map(r=>r[1]))
    return {start,end,hours,office,reference,delta:office-reference}
  })
  const usable=nights.filter(n=>n.hours)
  const warmer=usable.filter(n=>n.delta>3).length
  const cooler=usable.filter(n=>n.delta< -3).length
  const matches=Math.max(warmer,cooler)
  const direction=matches>=3&&matches/usable.length>=.7?(warmer>cooler?'warmer':'cooler'):null
  return {nights,complete:usable.length,matches,direction}
}

export async function overnight(db,rooms,rule,at,load=readWeek){
  const names=[rule.room,...rule.compareWith]
  const ids=names.map(name=>rooms.find(r=>r.name===name)?.metrics.Temperature)
  const week=windows(at),end=week.at(-1).end
  // One replaceable derived report. Never retain query rows or raw device IDs here.
  db.exec('CREATE TABLE IF NOT EXISTS overnight_report(slot INTEGER PRIMARY KEY, data TEXT)')
  const previous=db.prepare('SELECT data FROM overnight_report WHERE slot=1').get()
  const prior=previous&&JSON.parse(previous.data)
  const identity=JSON.stringify(ids)
  const {createHash}=await import('node:crypto')
  const key=createHash('sha256').update(identity).digest('hex')
  let value=prior?.value
  if(prior?.key!==key||value?.end!==end||at-value.at>=hour||at<value.at){
    const rows=await load(end)
    value={at,end,source:'Voyager',...compare(week,rows,ids)}
    db.prepare('INSERT OR REPLACE INTO overnight_report VALUES(1,?)').run(JSON.stringify({key,value}))
  }
  return {...value,room:rule.room,compareWith:rule.compareWith}
}
