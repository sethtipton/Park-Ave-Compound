import type {Hour} from './activityWeather'
export const hour=new Intl.DateTimeFormat('en-US',{hour:'numeric',timeZone:'America/New_York'})
export const date=new Intl.DateTimeFormat('en-US',{weekday:'short',timeZone:'America/New_York'})
export function note(rows:Hour[],condition:string,now:number){
  const wet=/rain|pouring|snow|hail|lightning/
  const change=rows.find(h=>wet.test(h.condition||'')||(h.precipPct??0)>=55)
  if(wet.test(condition)||change){
    const current=wet.test(condition)
    const kind=current?condition:change!.condition??''
    const when=current?'now':(date.format(change!.at)!==date.format(now)?'tomorrow ':'')+'around '+hour.format(change!.at)
    const event=/snow/.test(kind)?'Snow':/lightning/.test(kind)?'Storms':kind==='hail'?'Hail':/rain|pouring/.test(kind)?'Rain':'Precipitation'
    return event+(current?' ':' possible ')+when+'. '+(event==='Snow'?'Wear warm boots.':event==='Rain'?'Pack a rain jacket.':'Check conditions before heading out.')
  }
  const label=(h:Hour)=>(date.format(h.at)===date.format(now)?'':'tomorrow ')+hour.format(h.at)
  const windy=rows.find(h=>(h.windMph??0)>=20)
  if(windy)return 'Breezy near '+label(windy)+'. Bring a windbreaker.'
  const cold=rows.find(h=>(h.tempF??100)<45)
  if(cold)return 'Chilly near '+label(cold)+'. Bring a warm layer.'
  if(rows.some(h=>h.condition==='sunny'&&date.format(h.at)===date.format(now)))return 'Sun expected. Remember sunscreen for time outdoors.'
  if(!rows.length)return 'Hourly outlook unavailable.'
  return rows.some(h=>(h.tempF??0)>=85)?'Warm hours ahead. Take water along.':rows.every(h=>h.condition||h.precipPct!=null)?'No rain showing in the next few hours.':'Precipitation outlook unavailable.'
}
