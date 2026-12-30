import type {Hour} from './activityWeather'
export function outfit(hours:Hour[]){
 const temps=hours.flatMap(h=>h.tempF==null?[]:[h.tempF])
 const low=temps.length?Math.min(...temps):null
 const windy=hours.some(h=>(h.windMph??0)>=20)
 const snow=hours.some(h=>h.condition?.includes('snow'))
 const wet=hours.some(h=>/rain|pour|hail/.test(h.condition??'')||(h.precipPct??0)>=50)
 const layers=low==null?[]:low<=35?['Winter coat','Gloves']:low<50?['Warm jacket']:low<66?['Sweater']:['Light clothes']
 if(snow)layers.push('Warm boots')
 else if(wet)layers.push('Rain gear')
 else if(windy&&(low==null||low>=50))layers.push('Windbreaker')
 return layers
}
