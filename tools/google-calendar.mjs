import {sharedSources,icsEvents} from './shared-sources.mjs'
import {milestone} from '../src/planning.ts'
import {calendarClient,calendarSelection} from './google-auth.mjs'

const timeZone='America/New_York'
const date=new Intl.DateTimeFormat('sv-SE',{timeZone})
// Resolve each Eastern midnight separately so a clock change doesn't shift a day.
export function week(now,length=8){
  const today=Date.parse(date.format(now))
  return Array.from({length},(_,i)=>{
    const day=new Date(today+i*86400000).toISOString().slice(0,10)
    const offset=new Intl.DateTimeFormat('en-US',{timeZone,timeZoneName:'longOffset'})
      .formatToParts(new Date(day+'T05:00Z')).find(p=>p.type==='timeZoneName').value.slice(3)
    return day+'T00:00:00'+offset
  })
}

async function list(oauth,id,days,later){
  const url=new URL('https://www.googleapis.com/calendar/v3/calendars/'+encodeURIComponent(id)+'/events')
  url.search=new URLSearchParams({timeZone,timeMin:days[later?7:0],timeMax:days[later?30:7],singleEvents:true,
    orderBy:'startTime',showDeleted:false,maxResults:2500,
    fields:later?'nextPageToken,items(iCalUID,start,end,summary,status)':'nextPageToken,items(iCalUID,start,end,summary,location,description,status,transparency)'})
  const events=[]
  for(;;){
    const {data}=await oauth.request({url:url.href,timeout:15000})
    events.push(...(data.items??[]))
    if(!data.nextPageToken)return events
    url.searchParams.set('pageToken',data.nextPageToken)
  }
}

export async function schedule(oauth,selection,now=Date.now(),later=false){
  const days=week(now,later?31:8)
  const results=await Promise.allSettled(selection.map(async c=>{
    if(c.invalid)throw Error('Calendar configuration')
    return c.ics?icsEvents(c.ics,days,later):list(oauth,c.id,days,later)
  }))
  const events=new Map()
  const sources=selection.map(({label,person,community},index)=>{
    const result=results[index]
    if(result.status==='rejected')return {label,person,failed:true}
    for(const e of result.value){
      if(e.status==='cancelled'||!e.start||!e.end)continue
      const start=e.start.date??e.start.dateTime,end=e.end.date??e.end.dateTime
      if(later&&!milestone.test(e.summary??''))continue
      if(later&&(e.start.date?start<days[7].slice(0,10):Date.parse(start)<Date.parse(days[7])))continue
      const key=e.iCalUID?JSON.stringify([e.iCalUID,start]):Symbol()
      const copy=later?{title:e.summary,end}:{title:e.summary||'Busy',free:!!community||e.transparency==='transparent',location:e.location??'',end,
        description:e.description?.replace(/<br\s*\/?>/gi,'\n').replace(/<[^>]*>/g,'')??''}
      const existing=events.get(key)
      if(existing){
        if(!existing.sources.includes(index)){
          existing.sources.push(index)
          existing.copies??={}
          existing.copies[index]=copy
        }
        continue
      }
      events.set(key,{start,allDay:!!e.start.date,...copy,sources:[index]})
    }
    return community?{label,person,community:true}:{label,person}
  })
  return {at:now,days,sources,events:[...events.values()].sort((a,b)=>Number(b.allDay)-Number(a.allDay)||Date.parse(a.start)-Date.parse(b.start))}
}

// Only the combined viewer uses this scope. The household briefing still uses null.
export const familyView=Symbol('family')
const combinedSelection=()=>[...calendarSelection(),...sharedSources()]
export function calendarReader(select=combinedSelection,client=calendarClient,onFamily){
  const cache=new Map()
  return async(person=null)=>{
    const selection=select()
    const profiles=[...new Set(selection.map(c=>c.person).filter(Boolean))]
    const sources=person===familyView?selection:selection.filter(c=>c.person===person)
    if(!sources.length)throw Error('Unknown calendar group')
    const current=cache.get(person)
    if(current&&Date.now()-current.at<120000&&current.day===date.format(Date.now()))return current.value
    const value=schedule(client(),sources).then(result=>{
      if(person===familyView)onFamily?.(result)
      return {...result,profiles}
    })
    cache.set(person,{at:Date.now(),day:date.format(Date.now()),value})
    try{return await value}
    catch{cache.delete(person);throw Error('Schedule unavailable')}
  }
}

export function googleCalendar(read=calendarReader(),select=combinedSelection){
  let future
  return async(req,res)=>{
    res.setHeader('Cache-Control','private, no-store')
    res.setHeader('Content-Type','application/json')
    const h=req.headers
    if(req.method!=='GET'||req.socket.remoteAddress!=='127.0.0.1'||h.host!=='127.0.0.1:4478'||
      (h.origin&&h.origin!=='http://127.0.0.1:4478')||!['calendar','profiles','later'].includes(h['x-park-view']))
      return res.writeHead(403).end('{}')
    try{
      if(h['x-park-view']==='later'){
        const selection=select()
        const key=JSON.stringify([selection,date.format(Date.now())])
        if(!future||future.key!==key||Date.now()-future.at>900000){
          future={key,at:Date.now(),value:schedule(calendarClient(),selection,Date.now(),true)}
        }
        const data=await future.value
        if(data.sources.some(s=>s.failed))future=undefined
        return res.end(JSON.stringify(data))
      }
      if(h['x-park-view']==='profiles'){
        const names=[...new Set(select().map(c=>c.person).filter(Boolean))]
        return res.end(JSON.stringify(names))
      }
      const {days,sources,events,at}=await read(h['x-park-profile']?decodeURIComponent(h['x-park-profile']):familyView)
      return res.end(JSON.stringify({days,sources,events,at}))
    }catch{res.writeHead(503).end('{}')}
  }
}
