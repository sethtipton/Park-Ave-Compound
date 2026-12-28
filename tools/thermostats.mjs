import {existsSync,readFileSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'

export function thermostatConfig(){
  const path=join(homedir(),'.config','park-ave-digital-twin','thermostats.json')
  if(!existsSync(path))return []
  const items=JSON.parse(readFileSync(path,'utf8'))
  if(!Array.isArray(items)||!items.every(t=>typeof t.name==='string'&&/^climate\.[a-z0-9_]+$/.test(t.id)&&['°F','°C'].includes(t.unit)))
    throw Error('Check private thermostat mapping')
  return items
}

// Treat restored attributes as stale until the physical device is reporting.
export function thermostatReading({name,unit},current){
  const a=current?.a??{}
  const mode=current?.s
  if(a.restored||!['heat','cool','off','auto','heat_cool','dry','fan_only'].includes(mode))return {name,available:false}
  const result={name,unit,available:true,mode}
  for(const field of ['current_temperature','temperature','target_temp_high','target_temp_low','current_humidity']){
    if(Number.isFinite(a[field]))result[field]=a[field]
  }
  if(['heating','cooling','idle','off','drying','fan','preheating','defrosting'].includes(a.hvac_action))
    result.action=a.hvac_action
  if(typeof a.fan_mode==='string'&&/^[a-z0-9_ -]{1,24}$/i.test(a.fan_mode))result.fan=a.fan_mode
  return result
}
