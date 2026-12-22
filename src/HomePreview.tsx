import {usePanel} from './usePanel'
import {useEffect,useState,type ReactNode} from 'react'
import {Icon} from './display'
import './home-preview.css'

import {rooms,day,capacity,evCapacity,gallons,production,withoutEV,waterToDate} from './fergusonPreview'

const averageTemp=(rooms.reduce((a,r)=>a+r.current,0)/rooms.length).toFixed(1)
const averageHumidity=Math.round(rooms.reduce((a,r)=>a+r.humidity,0)/rooms.length)
const parkSolar=[0,0,0,0,0,0,0,.2,.8,1.6,2.2,3.1,3.6,3.9,3.4,2.3,1.5,.8,.2,0,0,0,0,0]
const parkHome=[.4,.4,.4,.4,.5,.7,1.1,2,1.6,1.2,.8,1.1,1.5,1.2,.9,1.1,1.4,2.2,3.1,2.3,1.9,1.2,.8,.6]
const total=(values:number[])=>values.reduce((a,b)=>a+b,0).toFixed(1)
const line=(values:number[])=>values.map((v,i)=>i*20+','+(110-v*20)).join(' ')

function Arrow({up=false}:{up?:boolean}){
  return <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
    <path d={up?'M3 12L9 6L15 12':'M3 6L9 12L15 6'} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
  </svg>
}

export function HomePreview({explore,park,header}:{explore:boolean,park:boolean,header?:(open:boolean,toggle:()=>void,time:string)=>ReactNode}){
  const solar=park?parkSolar:production
  const [scheduled,setScheduled]=useState(true)
  const [leak,setLeak]=useState(false)
  const [mode,setMode]=useState('Heat')
  const schedule=scheduled?day:withoutEV
  const home=park?parkHome:schedule.map(d=>d.use)
  const [temps,adjust]=useState(()=>rooms.map(r=>r.temperature))
  const active=rooms.filter((r,i)=>mode==='Heat'?r.current<temps[i]:mode==='Cool'&&r.current>temps[i]).length
  const [tab,choose]=useState('Climate')
  const zones=[['Main floor',70],['Upstairs',72],['Basement',65]]
  const {root,open,setOpen}=usePanel<HTMLElement>()
  const [hour,setHour]=useState(12)
  useEffect(()=>setOpen(false),[explore])
  const time=(hour%12||12)+(hour<12?' AM':' PM')
  const current=schedule[hour]
  const net=park?solar[hour]-home[hour]:current.grid
  const energy=park||tab==='Energy'
  const battery=current.battery
  const percent=(n:number,max:number)=>Math.round(n/max*100)
  const change=(index:number,delta:number)=>adjust(old=>old.map((v,i)=>i===index?Math.min(85,Math.max(55,v+delta)):v))
  const share=Math.min(100,Math.round(100*solar[hour]/home[hour]))
  const power=[['Solar',solar[hour]],['Home use',home[hour]],[net>0?'To grid':net<0?'From grid':'Balanced',Math.abs(net)]] as const
  const stats=<span className="hp-stats">
        {power.map(([label,value])=><span key={label}>{label}<strong>{value.toFixed(1)} <span>kW</span></strong></span>)}
        {park&&zones.map(([label,temp])=><span key={label}>{label}<strong>{temp}°<span>F</span></strong></span>)}
      </span>
  const sections=[
    {name:'Climate',icon:'climate',value:averageTemp+'°F',unit:'avg',detail:averageHumidity+'% humidity'},
    {name:'Water',icon:'water',value:waterToDate[hour],unit:'gal today',detail:leak?'Test leak':'All sensors dry'},
    {name:'Energy',icon:'energy',value:current.solar.toFixed(1),unit:'kW solar',detail:current.use.toFixed(1)+' kW used'}
  ] as const
  return <section ref={root} className={park?'home-preview':'home-preview lake-home'} aria-label={park?'Home dashboard sample data':'Home dashboard'}
    onKeyDown={e=>{if(e.key==='Escape')setOpen(false)}}>
    {header?header(open,()=>setOpen(!open),time):<button className="hp-toggle" aria-expanded={open} onClick={()=>setOpen(!open)}>
      <span className="hp-heading"><Icon name="house"/> Home <span>{park&&'Sample data · '}{time}</span>
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden><path d="M3 6l5 5 5-5" stroke="currentColor" strokeWidth="2" fill="none"/></svg>
      </span>
      {park&&(!explore||open)&&stats}
    </button>}
    {!park&&<div className={open?'hp-tabs':'hp-overview'} role="group" aria-label="Home sections">
      {sections.map(({name,icon,value,unit,detail})=><button key={name}
        aria-expanded={open&&tab===name} onClick={()=>{
          choose(name)
          setOpen(true)
          root.current?.scrollTo(0,0)
        }}>
        <span><Icon name={icon}/>{name}</span>
        {!open&&<><strong>{value} <small>{unit}</small></strong>
          <span className={name==='Water'&&leak?'hp-alert':''}>{detail}</span></>}
      </button>)}
    </div>}
    {open&&!energy&&tab==='Climate'&&<section className="hp-climate" aria-label="Thermostat settings">
      <section className="hp-action">
        <label htmlFor="hp-mode">{mode==='Off'?'System off':(mode==='Heat'?'Heating':'Cooling')+' requested · '+active+' of '+rooms.length+' zones'}</label>
        <select id="hp-mode" aria-label="HVAC mode" value={mode} onChange={e=>setMode(e.target.value)}>
          <option>Heat</option><option>Cool</option><option>Off</option>
        </select>
      </section>
      <header><span>Room</span><span>Now</span><span>Target</span></header>
      {rooms.map((r,i)=><div key={r.name}>
        <span>{r.name}<small>{r.humidity}% humidity</small></span>
        <b>{r.current}°F</b>
        <button disabled={mode==='Off'||temps[i]<=55} aria-label={'Lower '+r.name} onClick={()=>change(i,-1)}><Arrow/></button>
        <strong aria-live="polite">{temps[i]}°F</strong>
        <button aria-label={'Raise '+r.name} disabled={mode==='Off'||temps[i]>=85} onClick={()=>change(i,1)}><Arrow up/></button>
      </div>)}
      <footer>Settings reset on reload.</footer>
    </section>}
    {open&&(energy||tab==='Water')&&<div className="hp-day">
      {energy?<>
      {!park&&stats}
      <section className="hp-flow" aria-label="Power balance">
        <span><Icon name="day"/> Solar covers <b>{share}%</b> of home use</span>
        <span>{!park?'Grid import · '+total(schedule.map(d=>Math.max(0,-d.grid)))+' kWh/day':net===0?'Grid balanced':net>0?'Sending '+net.toFixed(1)+' kW to grid':net<0?'Drawing '+(-net).toFixed(1)+' kW from grid':'Grid balanced'}</span>
        <div><i style={{width:share+'%'}}/></div>
      </section>
      <div className="hp-legend"><span>Solar · {total(solar)} kWh</span><span>Home use · {total(home)} kWh</span></div>
      <svg viewBox="0 0 460 116" role="img" aria-label={(park?'Sample ':'')+'24-hour solar production and electricity use in kilowatts'}>
        {[30,70,110].map(y=><path key={y} d={'M0 '+y+'h460'} stroke="#ffffff30"/>)}
        <defs><linearGradient id="hp-sun" x2="0" y2="1"><stop stopColor="#ffcf79" stopOpacity=".29"/><stop offset="1" stopColor="#ffcf79" stopOpacity=".01"/></linearGradient></defs>
        <polygon points={'0,110 '+line(solar)+' 460,110'} fill="url(#hp-sun)"/>
        {[solar,home].map((series,i)=><g key={i} stroke={i?'#8de8db':'#ffcf79'}>
          <polyline points={line(series)} fill="none" strokeWidth="2.6" strokeLinejoin="round"/>
          <circle cx={hour*20} cy={110-series[hour]*20} r="4" fill="#102f33" strokeWidth="2.5"/>
        </g>)}
        <path d={'M'+hour*20+' 0v112'} stroke="white" strokeDasharray="3 4"/>
      </svg>
      {!park&&<section className="hp-reserves" aria-label="Battery and EV">
        <section><b>Battery · {percent(current.stored,capacity)}%</b>
          <meter min={0} max={capacity} value={current.stored} aria-label="Battery charge"/>
          <span>{battery>0?'Charging':battery<0?'Supplying':'Idle'} · {Math.abs(battery).toFixed(1)} kW</span>
        </section>
        <section><b>EV · {percent(current.car,evCapacity)}%</b>
          <meter min={0} max={evCapacity} value={current.car} aria-label="EV charge"/>
          <span>{current.ev?'Charging':'Parked'} · {current.ev.toFixed(1)} kW</span>
        </section>
        <div className="hp-action">
          <span>EV charging schedule<small>11 AM – 3 PM · 9 PM – midnight</small></span>
          <button role="switch" aria-label="EV charging schedule" aria-checked={scheduled} onClick={()=>setScheduled(!scheduled)}>{scheduled?'On':'Off'}</button>
        </div>
        <footer>Home use includes EV charging. Grid balance includes battery flow.</footer>
      </section>}
      </>:<>
      <section className="hp-action">
        <span role="status" className={leak?'hp-alert':''}>{leak?'Water heater leak':'3 leak sensors dry'}
          <small>Kitchen · Laundry · Water heater</small></span>
        <button onClick={()=>setLeak(!leak)}>{leak?'Clear test':'Test leak'}</button>
      </section>
      <section className="hp-reserves" aria-label="Water system">
        <section><b>Hot water</b><strong>120°F</strong></section>
        <section><b>Water softener salt</b><strong>68%</strong></section>
      </section>
      <div className="hp-water"><b>{waterToDate[hour]} of {waterToDate.at(-1)} gal for the day</b><span>{gallons[hour]} gal at {time} · {(gallons[hour]/60).toFixed(2)} gal/min avg</span></div>
      <svg viewBox="-9 0 478 108" role="img" aria-label="Whole-house water use by hour, in gallons">
        {gallons.map((n,i)=><rect key={i} x={20*i-7} width="14" y={106-3.5*n} height={Math.max(2,n*3.5)} rx="3" fill={i===hour?'#ffcf79':'#83d6db'} opacity={i===hour?1:.75}/>)}
      </svg>
      </>}
      <input aria-label={park?'Sample hour':'Hour'} aria-valuetext={time} type="range" min="0" max="23" value={hour} onChange={e=>setHour(e.currentTarget.valueAsNumber)}/>
      <div><span>12 AM</span><span>6 AM</span><span>Noon</span><span>6 PM</span><span>11 PM</span></div>
    </div>}
  </section>
}
