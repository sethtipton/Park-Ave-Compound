export type Hour={at:number,condition?:string,tempF?:number,windMph?:number,precipPct?:number}
type Feed={forecastAt?:number,hourly?:Hour[]}
type Activity={start:string,end:string,allDay?:boolean}
const hour=3600000
const clock=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'})
export function freshHours(feed:Feed,now:number){
  if(!feed.forecastAt||now-feed.forecastAt>3*hour)return []
  return (feed.hourly??[]).filter(h=>h.at+hour>now)
}

// Intersect half-open intervals in absolute time, including repeated fall-back hours.
export function activityWeather(e:Activity,feed:Feed,now:number){
  if(e.allDay)return
  const start=Math.max(now,Date.parse(e.start)),end=Date.parse(e.end)
  if(!(start<end))return
  const rows=freshHours(feed,now).filter(h=>h.at<end&&h.at+hour>start)
  if(!rows.length)return
  const nums=(key:'tempF'|'windMph'|'precipPct')=>rows.flatMap(h=>h[key]===undefined?[]:[h[key]])
  const temps=nums('tempF'),winds=nums('windMph'),chances=nums('precipPct')
  const partial=rows[0].at>start||rows[rows.length-1].at+hour<end||rows.some((h,i)=>i&&h.at-rows[i-1].at>hour)
  const changes=rows.flatMap((h,i)=>h.condition&&h.condition!==rows[i-1]?.condition?
    [h.condition.replaceAll('-',' ')+' '+clock.format(Math.max(h.at,Date.parse(e.start)))]:[])
  return {
    conditions:changes.length?changes.slice(0,6).join(', '):undefined,
    lowF:temps.length?Math.min(...temps):undefined,highF:temps.length?Math.max(...temps):undefined,
    peakWindMph:winds.length?Math.max(...winds):undefined,
    peakPrecipPct:chances.length?Math.max(...chances):undefined,
    partial:partial||undefined
  }
}
export function weatherLabel(w:ReturnType<typeof activityWeather>){
  if(!w)return 'No hourly forecast'
  return [w.conditions,w.lowF!=null?(w.lowF===w.highF?w.lowF:w.lowF+'–'+w.highF)+'°F':'',
    w.peakWindMph!=null?'Wind '+w.peakWindMph+' mph':'',
    w.peakPrecipPct!=null?w.peakPrecipPct+'% precipitation':'',w.partial?'Partial coverage':''].filter(Boolean).join(' · ')
}
