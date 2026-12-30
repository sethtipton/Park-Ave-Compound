import {useConditions,WeatherSources} from './WeatherSources'
import {createPortal} from 'react-dom'
import './forecast.css'
import {useEffect,useState,useRef} from 'react'
import {freshHours} from './activityWeather'
import type {Snapshot} from './display'

import {date,hour,note} from './weatherNote'

import {Wear,Chance,chanceText} from './ForecastExtras'
import {Forecast} from './Forecast'
export function DayWeather({snapshot:s}:{snapshot:Snapshot}){
  const card=useRef<HTMLElement>(null)
  const panel=useRef<HTMLDialogElement>(null)
  const [session,reset]=useState(0)
  const [expanded,expand]=useState(false)
  async function reveal(open:boolean){
    const el=panel.current
    if(!el||!card.current||el.open===open)return
    if(open){
      el.showModal()
      el.querySelector('.forecast-list')?.scrollTo(0,0)
      expand(true)
    }
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches&&el.animate){
      const a=card.current.getBoundingClientRect(),b=el.getBoundingClientRect()
      const dx=a.left+a.width/2-b.left-b.width/2,dy=a.top+a.height/2-b.top-b.height/2
      const from={transform:'translate('+dx+'px,'+dy+'px) scale('+a.width/b.width+','+a.height/b.height+')',opacity:.25}
      const to={transform:'none',opacity:1}
      await el.animate(open?[from,to]:[to,from],{duration:open?340:210,easing:'cubic-bezier(.22,.8,.23,1)'}).finished.catch(()=>{})
    }
    if(!open){el.close();expand(false);reset(n=>n+1)}
  }
  const [now,set]=useState(Date.now)
  useEffect(()=>{const timer=setInterval(()=>set(Date.now()),60000);return ()=>clearInterval(timer)},[])
  const data=useConditions(s,now)
  const current=data.temp
  const live=current!=null
  const forecast=freshHours(s,now)
  const hours=forecast.filter(h=>h.at>now&&(date.format(h.at)===date.format(now)||h.at<=now+12*3600000))
  const pts=[...(live?[{at:now,tempF:current}]:[]),...hours.filter(h=>h.tempF!=null)]
  const values=pts.map(p=>p.tempF!)
  const lo=Math.min(...values),hi=Math.max(...values)
  const end=pts[pts.length-1]?.at??now
  const x=(i:number)=>19+270*(pts[i].at-now)/Math.max(1,end-now)
  const y=(i:number)=>41-(values[i]-(lo+hi)/2)*36/Math.max(5,hi-lo)
  const marks=pts.map((_,i)=>i).filter(i=>i===0||i===pts.length-1||i%Math.ceil(pts.length/5)===0&&x(i)>71&&x(i)<237)
  const path=pts.map((p,i)=>(!i||p.at-pts[i-1].at>3600000?'M':'L')+x(i)+' '+y(i)).join(' ')
  const overnight=pts.length>1&&date.format(end)!==date.format(now)
  const condition=s.weather?.condition??''
  const summary=note(hours,condition,now)
  const chance=chanceText(hours)
  return <section ref={card} className="day-weather" aria-label="Weather at home">
    <div><strong>{live?current+'°F':'—'}</strong><span>{condition.replaceAll('-',' ')||'Outside'}</span>{overnight&&<em>Into {date.format(end)}</em>}</div>

    {pts.length>1&&<svg viewBox="0 0 308 86" role="img" aria-label={pts.map((p,i)=>(i||!live?hour.format(p.at):'Now')+' '+values[i]+'°F').join(', ')}>
      <defs><linearGradient id="day-line"><stop stopColor="var(--park-temperature)"/><stop offset="1" stopColor="var(--park-humidity)"/></linearGradient></defs>
      <path d="M19 42H289" stroke="var(--park-edge)" strokeDasharray="2 5"/>
      <Chance rows={hours} start={pts[0].at} end={end} left={19} right={289} base={65} height={25}/>
      <path d={path} stroke="url(#day-line)" strokeWidth="2.6" fill="none" strokeLinejoin="round"/>
      {marks.map((i,j)=><g className={j===0||j===marks.length-1||j===Math.floor(marks.length/2)&&x(i)>92&&x(i)<215?'major-tick':'minor-tick'} key={i} transform={'translate('+x(i)+' 0)'} fill="currentColor" textAnchor="middle">
        <circle cy={y(i)} r="3.5" fill={i?'var(--park-humidity)':'var(--park-temperature)'} stroke="var(--park-surface)"/>
        <text y={y(i)-8} fontSize="14" fontWeight="650">{values[i]}°</text>
        <text y="82" fontSize="12">{!i&&live?'Now':hour.format(pts[i].at).replace(' ','')}</text>
      </g>)}
    </svg>}
    {chance&&<div className="rain-key">{chance}</div>}
    <Wear hours={forecast.filter(h=>h.at<now+6*3600000)}/>
    <p>{summary.split('. ')[0].replace(/\.?$/,'.')}</p>
    <button className="forecast-open" aria-expanded={expanded} aria-haspopup="dialog" aria-label="Expand hourly forecast" onClick={()=>reveal(true)}/>
    {createPortal(<dialog ref={panel} className="forecast-detail" aria-label="Hourly forecast" onCancel={e=>{e.preventDefault();reveal(false)}}
      onClick={e=>{if(e.target===panel.current)reveal(false)}}>
      <Forecast sources={<WeatherSources data={data}/>} key={session} forecast={forecast} now={now} current={live?current:undefined} condition={condition} close={()=>reveal(false)}/>
    </dialog>,document.body)}
  </section>
}
