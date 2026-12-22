import {useEffect,useState} from 'react'
import {siteClock} from './calendar'
import {Icon} from './display'

type Appointment={name:string,at:string}
const key='ferguson.appointments.v1'
const dayLabel=new Intl.DateTimeFormat('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'})
const stamp=(at:string)=>new Date(at+'Z')
const timeLabel=new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit',timeZone:'UTC'})

// Store wall times at the house, independent of the viewer's browser zone.
export function Agenda({zone,open,toggle}:{zone:string,open:boolean,toggle:()=>void}){
  const [now,tick]=useState(()=>new Date())
  const [saved,save]=useState<Appointment[]|null>(()=>{
    try{return JSON.parse(localStorage.getItem(key)??'null')}catch{return null}
  })
  const [error,warn]=useState('')
  useEffect(()=>{
    const timer=setInterval(()=>tick(new Date()),30000)
    return ()=>clearInterval(timer)
  },[])
  const today=siteClock(zone).today(now)
  const clock=new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:zone}).format(now)
  const current=today+'T'+clock
  const next=(n:number)=>new Date(Date.parse(today)+n*86400000).toISOString().slice(0,10)
  const events=(saved??[
    {name:'Coffee with friends',at:next(1)+'T09:30'},
    {name:'Piano lesson',at:next(1)+'T15:00'},
    {name:'Family dinner',at:next(3)+'T18:30'}
  ]).filter(e=>e.at>=current).sort((a,b)=>a.at.localeCompare(b.at))
  function update(items:Appointment[]){
    try{localStorage.setItem(key,JSON.stringify(items));save(items);warn('');return true}
    catch{warn('Could not save in this browser.')}
  }
  return <div className="agenda">
    {!open&&<><button className="agenda-next" aria-label="See upcoming appointments" onClick={toggle}>
      {events.length?<><span className="date-tile">{dayLabel.format(stamp(events[0].at)).split(',')[0]}
        <b>{events[0].at.slice(8,10)}</b></span>
        <span><small>Up next · {events[0].at.startsWith(today)?'Today':events[0].at.startsWith(next(1))?'Tomorrow':dayLabel.format(stamp(events[0].at))}</small>
          <strong>{events[0].name}</strong>{timeLabel.format(stamp(events[0].at))}</span></>:<span>No upcoming appointments</span>}
      <Icon name="next"/>
    </button>
    {events[1]&&<button className="agenda-later" onClick={toggle}>
      <small>{dayLabel.format(stamp(events[1].at))} · {timeLabel.format(stamp(events[1].at))}</small>
      <strong>{events[1].name}</strong>
    </button>}</>}
    {open&&<>
      <div className="agenda-heading">{events.length?'Upcoming appointments':'No upcoming appointments'}</div>
      {events.map((e,i)=><div className="appointment" key={e.at+i}>
        <span><small>{dayLabel.format(stamp(e.at))} · {timeLabel.format(stamp(e.at))}</small>{e.name}</span>
        {saved&&<button aria-label={'Remove '+e.name} onClick={()=>update(events.filter((_,j)=>i!==j))}><Icon name="close"/></button>}
      </div>)}
      <form onSubmit={e=>{
        e.preventDefault()
        const data=new FormData(e.currentTarget)
        const name=String(data.get('name')).trim(),at=String(data.get('at'))
        if(!name||at<current)return warn('Enter a title and an upcoming time.')
        if(update([...(saved?events:[]),{name,at}]))e.currentTarget.reset()
      }}>
        <label>New appointment<input name="name" required maxLength={80} placeholder="Title"/></label>
        <input type="datetime-local" aria-label="Appointment time" name="at" min={current} required defaultValue={next(1)+'T10:00'}/>
        <small>{zone.replaceAll('_',' ')} · Saved in this browser only.</small>
        {error&&<span role="alert">{error}</span>}
        <button><Icon name="plus"/>Add appointment</button>
      </form>
    </>}
  </div>
}
