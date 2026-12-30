import {useState,type CSSProperties} from 'react'
import type {Entry} from './ParkCalendar'
import {localDay,preference} from './activities'
import {childAdvice,childSentence,morningRoutine,nextForChild} from './kidsAdvice'
import {Buddy,Picture} from './Illustrations'

const steps=[['Clothes','Get dressed'],['Meal','Eat breakfast'],['Teeth','Brush teeth'],['School','Pack my bag']]
const clock=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'})
export function Credit({at}:{at?:number}){
 return at?<small className="assistant-credit">Family assistant · {clock.format(at)}</small>:null
}
function Routine({name,date}:{name:string,date:string}){
 const storage='park-ave.routine.'+name+'.Morning'
 const [saved,save]=useState(true)
 const [done,set]=useState<number[]>(()=>{
   try{
     const old=JSON.parse(localStorage.getItem(storage)||'null')
     if(old?.day===date&&Array.isArray(old.done))return steps.flatMap((_,i)=>old.done.includes(i)?[i]:[])
   }catch{}
   return []
 })
 function toggle(index:number){
   const next=done.includes(index)?done.filter(i=>i!==index):[...done,index]
   set(next)
   try{localStorage.setItem(storage,JSON.stringify({day:date,done:next}));save(true)}catch{save(false)}
 }
 const complete=done.length===steps.length
 return <div className="routine">
   <div className="routine-progress" aria-live="polite">
     <b className={complete?'finish':''}>{complete?'You got all four stars!':'Morning stars'}</b>
     <span aria-label={done.length+' of 4 stars'} role="img">{steps.map(([kind],i)=>
       <svg key={kind} viewBox="0 0 24 24" aria-hidden data-earned={i<done.length}>
         <path d="M12 2l3 6.4 7 1-5 5 1.2 7-6.2-3.3-6.2 3.3 1.2-7-5-5 7-1Z"/>
       </svg>)}</span>
   </div>
   {steps.map(([kind,label],i)=><button key={label} aria-pressed={done.includes(i)} onClick={()=>toggle(i)}>
     <Picture kind={kind}/>{label}<i>{done.includes(i)&&<Picture kind="Done"/>}</i>
   </button>)}
   {!saved&&<small>Progress won’t be saved on this screen.</small>}
 </div>
}

type Tip={at?:number,suggestion?:string,thought?:string}
export function KidsDay({name,index,events,hasToday,now,color,status,tip,isNotice}:{
  status:string,name:string,index:number,events:Entry[],hasToday:boolean,now:number,color:string,tip?:Tip,isNotice:(event:Entry)=>boolean
}){
 const day=localDay.format(now)
 const next=nextForChild(events,now)
 const notice=!!next&&isNotice(next)
 const sentence=next&&childSentence(next,now,hasToday,notice,!!status)
 const {kind,prep,ideas,period}=childAdvice(next,now,index,next?preference(name,next.title):'',notice)
 // Never show cached advice for a previous event or an overridden activity.
 const ranked=ideas.find(idea=>idea.challenge===tip?.suggestion)
 const idea=ranked??ideas[0]
 const thought=ranked&&tip?.thought?tip.thought:idea.thought
 return <section className="kids-day" style={{'--person':color} as CSSProperties}>
   <div className="kid-heading"><Buddy index={index}/><strong>My day</strong></div>
   {next&&sentence?<div className="kid-next">
     <Picture kind={kind}/>
     <div>{sentence.before}<strong>{next.title}</strong>{sentence.after}</div>
   </div>:<p>{status||'No new plans on your calendar for the next few days.'}</p>}
   <div className="kid-advice">
     {prep&&<p>{prep}</p>}
     <b>{period==='quiet'?'A quiet challenge':'Today’s little challenge'}</b>
     <p>{thought} {idea.challenge}</p>
     {ranked&&<Credit at={tip?.at}/>}
   </div>
   {morningRoutine(now)&&<Routine key={day} name={name} date={day}/>}
 </section>
}
