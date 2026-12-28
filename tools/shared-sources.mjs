import ICAL from 'ical.js'
import {existsSync,readFileSync} from 'node:fs'
import {homedir} from 'node:os'

const file=homedir()+'/.config/park-ave-digital-twin/shared-calendars.json'
export function sharedSources(){
  if(!existsSync(file))return []
  try{
    return JSON.parse(readFileSync(file,'utf8')).map(({label,google,ics,person=null})=>{
      if(!label||(!google&&!ics)||(person!==null&&(typeof person!=="string"||!person.trim())))throw Error()
      const id=google?.startsWith('https:')?new URL(google).searchParams.get('src'):google
      return {label,id:id||ics,person,community:true,ics}
    })
  }catch{return [{label:'Check shared-calendars.json',person:null,invalid:true}]}
}
const cache=new Map()
async function download(url){
  if(new URL(url).protocol!=='https:')throw Error('HTTPS required')
  const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(9000)})
  if(!response.ok)throw Error('Unavailable calendar')
  const body=await response.text()
  if(body.length>5000000||!body.includes('BEGIN:VCALENDAR'))throw Error('Invalid feed')
  return body
}
export function occurrences(body,from,to){
  const root=new ICAL.Component(ICAL.parse(body))
  const result=[]
  const stamp=t=>t.isDate?{date:t.toString()}:{dateTime:t.toJSDate().toISOString()}
  for(const component of root.getAllSubcomponents('vevent')){
    const event=new ICAL.Event(component)
    if(event.isRecurrenceException())continue
    const it=event.iterator()
    for(let i=0;i<10000;i++){
      const time=it.next()
      if(!time)break
      const {startDate,endDate,item}=event.getOccurrenceDetails(time)
      const start=stamp(startDate),end=stamp(endDate)
      if(start.date?start.date>=to.slice(0,10):Date.parse(start.dateTime)>=Date.parse(to))break
      if(end.date?end.date<=from.slice(0,10):Date.parse(end.dateTime)<=Date.parse(from))continue
      if(item.component.getFirstPropertyValue('status')==='CANCELLED')continue
      result.push({iCalUID:item.uid,start,end,summary:item.summary,location:item.location,transparency:'transparent'})
    }
  }
  return result
}
export async function icsEvents(url,days,later){
  let entry=cache.get(url)
  if(!entry||Date.now()-entry.at>900000){
    entry={at:Date.now(),body:download(url)}
    cache.set(url,entry)
  }
  try{return occurrences(await entry.body,days[later?7:0],days[later?30:7])}
  catch(error){cache.delete(url);throw error}
}
