import {useState} from 'react'
import type {Hour} from './activityWeather'
import {Wear,Chance,chanceText} from './ForecastExtras'
import {hour} from './weatherNote'

const zone='America/New_York'
const calendar=new Intl.DateTimeFormat('en-US',{timeZone:zone,weekday:'short',day:'numeric',month:'short'})
const label=(c?:string)=>({
  partlycloudy:'Partly cloudy','clear-night':'Clear', 'windy-variant':'Windy',
  'snowy-rainy':'Sleet','lightning-rainy':'Thunderstorms',lightning:'Lightning',exceptional:'Severe'
} as Record<string,string>)[c??'']|| (c?c[0].toUpperCase()+c.slice(1):'—')

function Sky({condition:c=''}:{condition?:string}){
  const sun=c==='sunny'||c==='partlycloudy'
  const wind=/wind|fog/.test(c)
  const moon=c==='clear-night'
  return <svg className="sky-mark" aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    {sun&&<g transform={c==='sunny'?'translate(16 16)':'translate(11 11) scale(.76)'} stroke="var(--park-sun)">
      <circle r="6" fill="var(--park-sun-glow)"/>{Array.from({length:8},(_,i)=><path key={i} transform={'rotate('+i*45+')'} d="M0 -10v-3"/>)}
    </g>}
    {moon&&<path d="M25 20A11 11 0 0 1 12 6a11 11 0 1 0 13 14Z" stroke="var(--park-sun)" fill="var(--park-sun-glow)"/>}
    {wind&&<path d="M4 11h13a3 3 0 1 0-3-3M6 16h19a3 3 0 1 0-3-3M4 21h15a3 3 0 1 1-3 3"/>}
    {c&&!wind&&!moon&&c!=='sunny'&&<path d="M10 22a5 5 0 0 1 0-10 8 8 0 0 1 15 2 4 4 0 0 1 0 8Z" fill="var(--park-cloud)"/>}
    {/lightning/.test(c)?<path d="M18 18l-5 7h6l-4 6" stroke="var(--park-sun)"/>:
      /rain|pour|hail|snow/.test(c)&&<path stroke="var(--park-rain)" d={/snow|hail/.test(c)?'M10 26h.1M17 29h.1M24 26h.1':'M11 25l-2 4m9-4-2 4m9-4-2 4'}/>}
  </svg>
}

function Trend({rows}:{rows:Hour[]}){
  const points=rows.filter(r=>r.tempF!=null)
  if(points.length<2)return null
  const values=points.map(r=>r.tempF!)
  const lo=Math.min(...values),hi=Math.max(...values)
  const x=(i:number)=>24+304*(points[i].at-points[0].at)/(points[points.length-1].at-points[0].at)
  const y=(i:number)=>51-(values[i]-(lo+hi)/2)*52/Math.max(4,hi-lo)
  const marks=[0]
  for(let i=1;i<points.length-1;i++)if(x(i)-x(marks[marks.length-1])>=68&&328-x(i)>=62)marks.push(i)
  marks.push(points.length-1)
  const path=points.map((p,i)=>!i||p.at-points[i-1].at>3600000?'M'+x(i)+' '+y(i):
    'L'+x(i)+' '+y(i)).join(' ')
  return <svg className="forecast-trend" aria-label="Hourly temperature in Fahrenheit" role="img" viewBox="0 0 352 118">
    <defs><linearGradient id="forecast-fill" x2="0" y2="1"><stop stopColor="var(--park-temperature)" stopOpacity=".24"/><stop offset="1" stopColor="var(--park-temperature)" stopOpacity="0"/></linearGradient></defs>
    {marks.map(i=><path key={i} d={'M'+x(i)+' 21V94'} stroke="var(--park-grid)" strokeDasharray="2 4"/>)}
    {path.indexOf('M',1)<0&&<path d={path+'L328 96H24Z'} fill="url(#forecast-fill)"/>}
    <Chance rows={rows} start={points[0].at} end={points.at(-1)!.at} left={24} right={328} base={94} height={39}/>
    <path d={path} stroke="var(--park-accent)" strokeWidth="2.4" strokeLinejoin="round" fill="none"/>
    {marks.map(i=><g key={i} textAnchor="middle" transform={'translate('+x(i)+' 0)'}>
      <circle cy={y(i)} r="4" stroke="var(--park-accent)" strokeWidth="2" fill="var(--park-surface)"/>
      <text y={y(i)-11} fontSize="15" fill="var(--park-accent)" fontWeight="600">{values[i]}°</text>
      <text y="111" fontSize="12" fill="var(--park-muted)">{hour.format(points[i].at)}</text>
    </g>)}
  </svg>
}

export function Forecast({forecast,now,current,condition,close,sources}:{sources?:React.ReactNode,forecast:Hour[],now:number,current?:number,condition:string,close:()=>void}){
  const [selected,select]=useState('')
  const days=[...new Set(forecast.map(h=>calendar.format(h.at)))]
  const active=days.includes(selected)?selected:days[0]
  const rows=forecast.filter(h=>calendar.format(h.at)===active)
  const temps=rows.flatMap(h=>h.tempF==null?[]:[h.tempF])
  const wet=rows.some(h=>h.precipPct!=null)
  const today=calendar.format(now)
  return <div className="forecast-body">
    <header>
      <div><b>Weather at home</b><small>{current!=null?current+'°F now · ':''}{condition?label(condition)+' · ':''}Eastern time</small></div>
      <button aria-label="Close forecast" onClick={close}>×</button>
    </header>
    {!days.length?<p>Hourly forecast unavailable.</p>:<>
      <div className="forecast-days" role="group" aria-label="Forecast day">
        {days.map(d=><button key={d} aria-pressed={active===d} onClick={()=>select(d)}>{d===today?'Today':d.split(',')[0]} <span>{d.split(', ')[1]}</span></button>)}
      </div>
      <Wear hours={rows}/>
      <div className={temps.length<2?"forecast-content brief-forecast":"forecast-content"} key={active}>
        <div className="forecast-plot">
          {!!temps.length&&<div className="forecast-range">
            <span>{active}</span>
            <strong>{Math.min(...temps)}°{Math.min(...temps)!==Math.max(...temps)?' – '+Math.max(...temps)+'°':''}F</strong>
            <span>{hour.format(rows[0].at)}{rows.length>1?' – '+hour.format(rows[rows.length-1].at):''}</span>
          </div>}
          <Trend rows={rows}/>
          {wet&&<div className="rain-key">{chanceText(rows)}</div>}
          </div>
        <div className={'forecast-list'+(wet?' with-rain':'')} tabIndex={0} role="region" aria-label={'Forecast by hour for '+active}>
          <div className="forecast-row forecast-key"><span>Time</span><span>Outlook</span><span>Temp</span>{wet&&<span>Precip.</span>}<span>Wind</span></div>
          {rows.map(h=><div className="forecast-row" key={h.at}>
            <time dateTime={new Date(h.at).toISOString()}>{hour.format(h.at)}</time>
            <span className="forecast-condition"><Sky condition={h.condition}/>{label(h.condition)}</span>
            <b>{h.tempF==null?'—':Math.round(h.tempF)+'°'}</b>
            {wet&&<span className="forecast-chance">{h.precipPct==null?'—':Math.round(h.precipPct)+'%'}</span>}
            <span>{h.windMph==null?'—':Math.round(h.windMph)+' mph'}</span>
          </div>)}
        </div>
      </div>
    </>}
    {sources}
  </div>
}
