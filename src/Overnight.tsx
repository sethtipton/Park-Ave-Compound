import {useState} from 'react'

type Night={start:number,end:number,hours?:[number,number][],office?:number,reference?:number,delta?:number}
export type Week={room:string,compareWith:string[],nights:Night[],complete:number,matches:number,direction:'warmer'|'cooler'|null,source:string}
const zone='America/New_York'
const date=new Intl.DateTimeFormat('en-US',{timeZone:zone,month:'short',day:'numeric'})
const time=new Intl.DateTimeFormat('en-US',{timeZone:zone,hour:'numeric'})
const temp=(v:number)=>v.toFixed(1)+'°F'
const difference=(v:number)=>(v>0?'+':'')+v.toFixed(1)+'°'

function Detail({night:n,week:w}:{night:Night,week:Week}){
  const rows=n.hours!
  const values=rows.flat(),min=Math.floor(Math.min(...values))-1,max=Math.ceil(Math.max(...values))+1
  const x=(i:number)=>32+256*i/(rows.length-1)
  const y=(v:number)=>12+82*(max-v)/(max-min)
  const times=rows.map((_,i)=>time.format(n.start+i*3600000))
  return <figure aria-live="polite">
    <figcaption>{date.format(n.start)} 10 PM – {date.format(n.end)} 6 AM ET</figcaption>
    <div className="night-legend"><span>{w.room} {temp(n.office!)}</span><span>Pair average {temp(n.reference!)}</span></div>
    <svg role="img" viewBox="0 0 304 122" aria-label={rows.map(([a,b],i)=>times[i]+' '+w.room+' '+temp(a)+', pair '+temp(b)).join('. ')}>
      {[min,Math.round((min+max)/2),max].map(v=><g key={v}>
        <path d={'M28 '+y(v)+'H296'} stroke="var(--park-line)" strokeDasharray="2 3"/>
        <text x="0" y={y(v)+4}>{v}°</text>
      </g>)}
      {[0,1].map(k=><g key={k} color={k?'var(--park-humidity)':'var(--park-accent)'}>
        <polyline points={rows.map((r,i)=>x(i)+','+y(r[k])).join(' ')} fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray={k?'5 3':undefined}/>
        {rows.map((r,i)=><circle key={i} cx={x(i)} cy={y(r[k])} r="2.7" fill="currentColor"/>)}
      </g>)}
      {times.map((t,i)=>i%2===0&&<text key={i} x={x(i)} y="116" textAnchor="middle">{t}</text>)}
    </svg>
    <small>{w.source} · Each point shows the hour starting at that time. The pair average gives {w.compareWith.join(' and ')} equal weight.</small>
  </figure>
}

export function Overnight({week:w}:{week:Week}){
  const [selected,select]=useState<number>()
  const available=w.nights.filter(n=>n.hours)
  const active=available.find(n=>n.start===selected)??available[available.length-1]
  return <details className="home-fold overnight">
    <summary><b>Overnight · {w.room}</b><span>{w.direction?w.matches+' of '+w.complete+' nights '+w.direction:w.complete+' of 7 complete'}</span></summary>
    {w.direction?<p>{w.room} averaged more than 3°F {w.direction} than the average of {w.compareWith.join(' and ')} on {w.matches} of {w.complete} complete nights. Check sensor placement and the overnight heating schedule before drawing conclusions.</p>:
      <p>{w.complete<3?'Waiting for three complete nights.':'No consistent temperature difference above 3°F this week.'}</p>}
    <small>10 PM – 6 AM Eastern · Select a night to compare hourly temperatures.</small>
    <div className="night-list" role="group" aria-label="Overnight differences by start date">
      {w.nights.map(n=><button key={n.start} disabled={!n.hours} aria-pressed={n===active} onClick={()=>select(n.start)}>
        <span>{date.format(n.start)}</span><b>{n.delta==null?'—':difference(n.delta)}</b>
      </button>)}
    </div>
    {active&&<Detail night={active} week={w}/>}
    {w.complete<7&&<small>— Missing hourly readings in at least one room. These nights are excluded.</small>}
  </details>
}
