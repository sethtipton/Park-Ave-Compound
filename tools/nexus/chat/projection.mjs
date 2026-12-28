// Reduce a successful, existing family sync to planning categories and times.
// No chat request can initiate a Google refresh.
import {homedir} from 'node:os'
import {join} from 'node:path'
import {mkdirSync,readFileSync,writeFileSync,renameSync,rmSync} from 'node:fs'

const folder=join(homedir(),'.config','park-ave-digital-twin','Nexus','Chat')
const categories=[
  [/\b(no school|school closed|school break)\b/i,'School closure'],
  [/\b(practice|game|tournament)\b/i,'Sports or practice'],
  [/\b(lesson|recital|concert|performance)\b/i,'Lesson or performance'],
  [/\b(birthday|anniversary|wedding)\b/i,'Celebration'],
  [/\b(flight|trip|vacation)\b/i,'Travel'],
  [/\b(meeting|presentation|deadline|exam)\b/i,'Meeting or deadline'],
  [/\b(school|class)\b/i,'School'],
  [/\b(holiday|christmas|thanksgiving)\b/i,'Holiday']
]
export function project(calendar,owner){
  const {at,days,sources,events}=calendar
  const allowed=s=>s&&(!s.person||s.person===owner)
  const entries=events.flatMap(e=>{
    const i=e.sources.find(k=>allowed(sources[k])&&!sources[k].failed)
    if(i===undefined)return []
    const copy=e.copies?.[i]??e
    const kind=categories.find(([re])=>re.test(copy.title))?.[1]??'Calendar item'
    return [{kind,scope:sources[i].person?'Personal':'Shared',start:e.start,end:copy.end,allDay:!!e.allDay,free:!!copy.free}]
  })
  return {at,owner,days:days.slice(0,3),partial:sources.some(s=>allowed(s)&&s.failed),entries}
}

const file=join(folder,'agenda.json')
let expiry
export function mirror(calendar){
  try{
    const owner=readFileSync(join(folder,'owner'),'utf8').trim()
    if(!owner||!calendar.sources.some(s=>s.person===owner))return
    mkdirSync(folder,{recursive:true,mode:0o700})
    const snapshot=project(calendar,owner)
    snapshot.entries=snapshot.entries.filter(e=>e.allDay?e.start<snapshot.days[2].slice(0,10):Date.parse(e.start)<Date.parse(snapshot.days[2]))
    writeFileSync(file+'.tmp',JSON.stringify(snapshot),{mode:0o600})
    renameSync(file+'.tmp',file)
    clearTimeout(expiry)
    expiry=setTimeout(()=>{
      try{if(JSON.parse(readFileSync(file)).at===snapshot.at)rmSync(file)}catch{}
    },900000).unref()
  }catch{/* Chat is optional. Do not interfere with the calendar. */}
}
