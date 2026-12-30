import {voyager} from './nexus/voyager.mjs'
import {thermostatReading} from './thermostats.mjs'
import {existsSync,readFileSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'

export function roomConfig(){
  const path=join(homedir(),'.config','park-ave-digital-twin','room-sensors.json')
  if(!existsSync(path))return []
  const rooms=JSON.parse(readFileSync(path,'utf8'))
  return rooms.flatMap(({name,metrics,bedroom})=>Object.entries(metrics).map(([label,id])=>{
    if(typeof name!=='string'||typeof id!=='string'||!(label==='Motion'?/^binary_sensor\.[a-z0-9_]+$/:/^sensor\.[a-z0-9_]+$/).test(id))throw Error('Invalid room sensor')
    return {id,label,room:name,bedroom:bedroom===true}
  }))
}

export function numeric(state,label){
  if(label==='Motion')return state==='on'?1:state==='off'?0:null
  return typeof state==='string'&&state.trim()!==''&&Number.isFinite(Number(state))?Number(state):null
}

async function records({url,token},sensors,at,request,hours,compact){
  if(!url||!token||!sensors.length)throw Error('No room sensors')
  const start=at-hours*3600000
  const target=new URL('/api/history/period/'+new Date(start).toISOString(),url.replace(/^ws/,'http'))
  target.search=new URLSearchParams({filter_entity_id:sensors.map(s=>s.id).join(','),
    end_time:new Date(at).toISOString(),...(compact?{minimal_response:'1',no_attributes:'1'}:{})})
  const response=await request(target,{headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(12000)})
  if(!response.ok)throw Error('History unavailable')
  return new Map((await response.json()).map(rows=>[rows[0]?.entity_id,rows]))
}

// HomeKit updates the action and setpoint without changing the climate mode.
// Request attributes only for the thermostat and never forward raw records.
export async function thermostatHistory(config,device,at,request=fetch,hours=24){
  const groups=await records(config,[device],at,request,hours,false)
  const start=at-hours*3600000
  const points=[]
  for(const row of groups.get(device.id)??[]){
    const t=Date.parse(row.last_updated??row.last_changed)
    if(!Number.isFinite(t)||t>at)continue
    const r=thermostatReading(device,{s:row.state,a:row.attributes})
    const heating=r.action==='heating'?1:['idle','off','cooling','fan','drying'].includes(r.action)?0:null
    const temperature=r.current_temperature??null
    const target=r.mode==='off'?null:r.temperature??r.target_temp_low??null
    if(t<=start)points.length=0
    points.push([Math.max(t,start),temperature,target,heating])
  }
  return {name:device.name,points}
}

export async function history(config,sensors,at,request=fetch,hours=24){
  const groups=await records(config,sensors,at,request,hours,true)
  const start=at-hours*3600000
  return {at,series:sensors.map(({room,label,id})=>{
    const points=[]
    for(const entry of groups.get(id)??[]){
      const t=Date.parse(entry.last_changed)
      if(!Number.isFinite(t)||t>at)continue
      const value=numeric(entry.state,label)
      if(t<=start)points.length=0
      if(!points.length||points.at(-1)[1]!==value)points.push([Math.max(start,t),value])
    }
    return {room,label,points}
  })}
}

export async function chartHistory(config,sensors,device,at,hours,load=voyager,request=fetch){
  let data
  try{data=await load(sensors,device,at,hours)}catch{}
  // Replace whole missing streams only. Never patch gaps with another source.
  const missing=sensors.filter((s,i)=>!data?.series[i].points.length)
  const needsHeat=device&&!data?.thermostat?.points.length
  if(!missing.length&&!needsHeat&&data)return data
  const [backup,heat]=await Promise.all([
    missing.length?history(config,missing,at,request,hours).catch(()=>null):null,
    needsHeat?thermostatHistory(config,device,at,request,hours).catch(()=>null):null])
  if(!data&&!backup&&!heat)throw Error('History unavailable')
  const fallback=[]
  const series=sensors.map(({room,label},i)=>{
    const original=data?.series[i]
    if(original?.points.length)return original
    const found=backup?.series.find(s=>s.room===room&&s.label===label)
    if(found)fallback.push(room+' '+label)
    return found??{room,label,points:[]}
  })
  if(heat)fallback.push(device.name)
  return {at,series,thermostat:heat??data?.thermostat,source:data?'Voyager':'Recorder',fallback}
}

export function roomHistory(config,sensors,device){
  const cache=new Map()
  return async(req,res)=>{
    res.setHeader('Cache-Control','private, no-store')
    res.setHeader('Content-Type','application/json')
    const h=req.headers
    if(req.method!=='GET'||req.socket.remoteAddress!=='127.0.0.1'||h.host!=='127.0.0.1:4478'||
       (h.origin&&h.origin!=='http://127.0.0.1:4478')||h['x-park-view']!=='rooms')return res.writeHead(403).end('{}')
    const hours=Number(h['x-park-hours']??24)
    if(![24,72,168].includes(hours))return res.writeHead(400).end('{}')
    const selected=hours===24?sensors:sensors.filter(s=>s.label!=='Motion')
    try{
      let entry=cache.get(hours)
      if(!entry||Date.now()-entry.at>=60000){
        const at=Date.now()
        entry={at,result:chartHistory(config,selected,device,at,hours)}
        cache.set(hours,entry)
      }
      return res.end(JSON.stringify(await entry.result))
    }catch{cache.delete(hours);return res.writeHead(503).end('{}')}
  }
}
