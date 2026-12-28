import {useEffect,useState} from 'react'
import type {Snapshot} from './display'

type Sample={at:number,name:string,temp:number,wind?:number,humidity?:number}
export function useConditions(s:Snapshot,now:number){
  const [sources,set]=useState<Sample[]>([])
  useEffect(()=>{
    const controller=new AbortController()
    const refresh=async()=>{
      if(document.hidden)return
      try{
        const r=await fetch('/park-weather',{signal:controller.signal})
        if(r.ok)set(await r.json())
      }catch{}
    }
    refresh()
    const id=setInterval(refresh,600000)
    document.addEventListener('visibilitychange',refresh)
    return ()=>{clearInterval(id);controller.abort();document.removeEventListener('visibilitychange',refresh)}
  },[])
  const out=s.rows.find(r=>r.label.startsWith('Outside'))
  const t=Number(out?.value)
  const rows=sources.filter(r=>now-r.at<5400000)
  if(s.status==='Live'&&Number.isFinite(t)&&out?.unit)rows.unshift({at:now,name:'HA',temp:out.unit==='°C'?t*1.8+32:t,wind:s.weather?.wind})
  function mean(field:'temp'|'wind'|'humidity'){
    const values=rows.map(r=>r[field]).filter((n):n is number=>Number.isFinite(n))
    if(values.length)return Math.round(values.reduce((a,b)=>a+b,0)/values.length)
  }
  return {rows,temp:mean('temp'),wind:mean('wind'),humidity:mean('humidity')}
}
export function WeatherSources({data}:{data:ReturnType<typeof useConditions>}){
 const label=(n?:number,suffix='')=>Number.isFinite(n)?n!.toFixed(1)+suffix:'—'
 return <details className="sources-table"><summary>Current sources · {data.rows.length} readings</summary>
   <table><thead><tr><th>Source</th><th>°F</th><th>mph</th><th>RH</th></tr></thead>
   <tbody>{data.rows.map(r=><tr key={r.name}><td>{r.name}</td><td>{label(r.temp)}</td><td>{label(r.wind)}</td><td>{label(r.humidity,'%')}</td></tr>)}</tbody>
   <tfoot><tr><th>Mean</th><th>{data.temp??'—'}</th><th>{data.wind??'—'}</th><th>{data.humidity==null?'—':data.humidity+'%'}</th></tr></tfoot></table>
   <small>Current values only · <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a> model, <a href="https://www.weather.gov/" target="_blank" rel="noreferrer">NWS</a> Akron Fulton observations and Home Assistant where available. Hourly outlook from Home Assistant.</small>
 </details>
}
