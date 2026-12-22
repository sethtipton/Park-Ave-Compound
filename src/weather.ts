// User-facing units are percent, mph, degrees clockwise from north (wind FROM), seconds.
export const clear={rain:0,snow:0,cover:0,wind:0,direction:270,fog:0,cloud:0}
export type Weather=typeof clear
export type Field=keyof Weather
export const fields=Object.keys(clear) as Field[]
export const presets={
  Clear:clear,
  Cloudy:{...clear,cloud:80,wind:6},
  Rain:{...clear,rain:62,cloud:88,wind:12,fog:19},
  Snow:{...clear,snow:65,cover:58,cloud:72,wind:6,fog:24},
  Sleet:{...clear,snow:42,rain:38,cover:12,cloud:91,wind:12,fog:23},
  Wind:{...clear,wind:26,cloud:34},
  Fog:{...clear,fog:78,cloud:63}
}
export type Mode='Automatic'|'Manual'|'Disabled'
export type Settings={mode:Mode,manual:Weather,seconds:number}
export const defaults:Settings={mode:'Automatic',manual:clear,seconds:3}
export type Observation={condition:string,wind?:number,direction?:number,cloud?:number}

export function restore(key:string):Settings{
  try{
    const {mode,manual,seconds}=JSON.parse(localStorage.getItem(key)??'null')
    if(['Automatic','Manual','Disabled'].includes(mode)&&Number.isFinite(seconds)&&seconds>=.5&&seconds<=12&&
      fields.every(k=>Number.isFinite(manual[k])&&manual[k]>=0&&manual[k]<=limit(k)))return {mode,manual,seconds}
  }catch{}
  return defaults
}
export const limit=(k:Field)=>k==='wind'?60:k==='direction'?360:100

// A visual interpretation of current conditions. No estimates go into the readings UI.
export function targetWeather(settings:Settings,live?:Observation):Weather{
  if(settings.mode==='Manual')return settings.manual
  if(settings.mode==='Disabled'||!live)return clear
  const {condition,wind,direction,cloud}=live
  const looks:Record<string,Weather>={
    cloudy:presets.Cloudy,partlycloudy:{...clear,cloud:44},fog:presets.Fog,
    rainy:presets.Rain,pouring:{...presets.Rain,rain:100,wind:19,cloud:100,fog:38},
    snowy:{...presets.Snow,cover:0},'snowy-rainy':{...presets.Sleet,cover:0},
    windy:presets.Wind,'windy-variant':{...presets.Wind,cloud:71},
    lightning:{...presets.Cloudy,cloud:100},'lightning-rainy':{...presets.Rain,rain:87,cloud:100},
    hail:{...presets.Sleet,cover:0}
  }
  const w=looks[condition]??clear
  return {...w,wind:Math.min(60,wind??w.wind),direction:direction??w.direction,cloud:cloud??w.cloud}
}

export function blend(out:Weather,a:Weather,b:Weather,t:number){
  const f=t*t*(3-2*t)
  for(const key of fields){
    const d=b[key]-a[key]
    out[key]=key==='direction'?(a[key]+((d+540)%360-180)*f+360)%360:a[key]+d*f
  }
}

// Seed a temporary, editable scene preset. The minimums apply only at entry.
export function christmasWeather(settings:Settings,live?:Observation):Settings{
  const base=targetWeather(settings,live)
  return {mode:'Manual',seconds:settings.seconds,manual:{
    ...base,rain:0,snow:Math.max(base.snow,36),cover:Math.max(base.cover,58)
  }}
}
