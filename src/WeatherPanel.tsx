import {usePanel} from './usePanel'
import {useRef} from 'react'
import {defaults,fields,limit,presets,type Field,type Observation,type Settings} from './weather'
import './weather.css'

const labels={rain:'Rain',snow:'Snowfall',cover:'Snow cover',wind:'Wind speed',direction:'Wind from',fog:'Fog',cloud:'Cloud cover',seconds:'Transition'}
type Props={holiday?:Settings,hideSetup:boolean,value:Settings,live?:Observation,onChange:(s:Settings)=>void}
const cardinal='N NE E SE S SW W NW'.split(' ')

export function WeatherPanel({value,live,onChange,hideSetup,holiday}:Props){
  const {root,open,setOpen}=usePanel<HTMLDivElement>()
  const toggle=useRef<HTMLButtonElement>(null)
  const {mode,manual}=value
  const choices:Record<string,Settings['manual']>=holiday?{Christmas:holiday.manual,...presets}:presets
  const chosen=Object.entries(choices).find(([,p])=>fields.every(k=>p[k]===manual[k]))?.[0]??'Custom'
  const condition=live?.condition.replace('partlycloudy','partly cloudy').replaceAll('-',' ')
  const detail=mode==='Manual'?chosen:mode==='Disabled'?'Off':condition??'Auto'
  function close(){setOpen(false);toggle.current?.focus()}
  function slider(field:Field|'seconds'){
    const duration=field==='seconds'
    const n=duration?value.seconds:manual[field]
    const unit=field==='direction'?'° '+cardinal[Math.round(n/45)%8]:field==='wind'?' mph':duration?' s':'%'
    return <label key={field} className="wx-range">
      <span>{labels[field]}</span><b>{n}{unit}</b>
      <input type="range" aria-label={labels[field]} aria-valuetext={n+unit}
        min={duration?.5:0} max={duration?12:limit(field)} step={duration?.5:1}
        value={n} onChange={e=>{
          const v=e.currentTarget.valueAsNumber
          onChange(duration?{...value,seconds:v}:{...value,manual:{...manual,[field]:v}})
        }}/>
    </label>
  }
  return <div ref={root} className="weather" onKeyDown={e=>{if(e.key==='Escape')close()}}>
    <button ref={toggle} className="wx-toggle" aria-label="Weather" aria-expanded={open} aria-controls={open?'weather-panel':undefined} onClick={()=>setOpen(!open)}>
      <svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
        <path d="M6 17a4 4 0 1 1 0-8 6.3 6.3 0 0 1 12.3 1A3.5 3.5 0 0 1 18 17Z"/>
        <path d="M8 20.5h8"/></svg>
      <span>Weather</span><em>{detail}</em>
    </button>
    {open&&<section id="weather-panel" aria-label="Weather controls">
      <header><h2>Weather</h2><button onClick={()=>onChange(holiday??defaults)} title="Reset to defaults">Reset</button>
        <button aria-label="Close weather" onClick={close}>×</button></header>
      <div className="wx-mode" role="group" aria-label="Weather source">
        {(['Automatic','Manual','Disabled'] as const).map(m=>
          <button key={m} aria-label={m} aria-pressed={m===mode} onClick={()=>onChange({...value,mode:m})}>{m==='Automatic'?'Auto':m==='Disabled'?'Off':m}</button>)}
      </div>
      {mode==='Manual'?<>
        <label className="wx-condition">Condition
          <select aria-label="Condition" value={chosen} onChange={e=>onChange({...value,manual:choices[e.target.value]})}>
            {Object.keys(choices).map(name=><option key={name}>{name}</option>)}
            {chosen==='Custom'&&<option disabled>Custom</option>}
          </select>
        </label>
        <div className="wx-grid">{fields.map(slider)}{slider('seconds')}</div>
      </>:<>
        <p role="status">{mode==='Disabled'?'Weather effects are off.':condition?
          <>Home Assistant · <strong>{condition}</strong></>:
          hideSetup?'Choose Manual to set weather conditions.':'No live weather. Choose Manual to preview conditions.'}</p>
        {mode==='Automatic'&&<details className="wx-speed"><summary>Transition · {value.seconds}s</summary>{slider('seconds')}</details>}
      </>}
    </section>}
  </div>
}
