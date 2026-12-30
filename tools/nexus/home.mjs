import {comfort} from './comfort.mjs'
// Derive coverage from existing polls. A missing minute says nothing about device uptime.
const minute=60000
export function homeReport(db,input,{rooms,rules},now){
  const ignored=new Set(rules.ignore)
  const live=(input?.states??[]).filter(s=>!ignored.has(s.entity_id))
  const states=new Map(live.map(s=>[s.entity_id,s]))
  const devices=new Map(input?.registry?.map(e=>[e.entity_id,e.device_id]))
  const age=s=>now-Date.parse(s?.last_reported)
  function reading(s,units,limit){
    const unit=s?.attributes.unit_of_measurement
    if(!s||s.attributes.restored||!Object.hasOwn(units,unit)||!String(s.state??'').trim()||
       !Number.isFinite(+s.state)||!(age(s)>=0&&age(s)<=limit*minute))return null
    return units[unit](+s.state)
  }
  const percent=x=>x>=0&&x<=100?x:null
  const samples=db.prepare('SELECT at,connected,metrics FROM observations WHERE at>? AND at<=? ORDER BY at')
    .all(now-1440*minute,now)
  const bins=new Map()
  for(const row of samples)bins.set(Math.floor((now-row.at)/minute),row)
  const connected=[...bins.values()].filter(x=>x.connected).map(x=>JSON.parse(x.metrics))
  const history={seen:bins.size,connected:connected.length,failed:samples.filter(x=>!x.connected).length}
  if(!input)return {history,rooms:[]}
  const sensors=live.filter(s=>s.entity_id.startsWith('sensor.'))
  const climate=rooms.map(({name,metrics:{Temperature:t,Humidity:h}})=>{
    const temp=states.get(t),humidity=states.get(h)
    const device=devices.get(t)
    const battery=device&&sensors.find(s=>s.attributes.device_class==='battery'&&devices.get(s.entity_id)===device)
    const limit=(rules.staleHours??6)*60
    const f=reading(temp,{'°F':x=>x,'°C':x=>x*1.8+32},limit)
    const rh=reading(humidity,{'%':percent},limit)
    const paired=ignored.has(t)||ignored.has(h)?null:connected.filter(m=>Number.isFinite(m[t])&&Number.isFinite(m[h])).length
    return {name,f,rh,paired,first:name===rules.firstFloorRoom,
      battery:reading(battery,{'%':percent},limit),
      minutes:f!=null&&rh!=null?Math.ceil(Math.max(age(temp),age(humidity))/minute):null}
  })
  const leaks=live.filter(s=>s.entity_id.startsWith('binary_sensor.')&&s.attributes.device_class==='moisture')
  const wet=leaks.filter(s=>!s.attributes.restored&&s.state==='on').length
  const clear=leaks.filter(s=>!s.attributes.restored&&s.state==='off').length
  function meter(kind,id,units){
    const candidates=sensors.filter(s=>s.attributes.device_class===kind)
    const selected=candidates.find(s=>s.entity_id===id)
    return {count:candidates.length,mapped:!!id,value:reading(selected,units,15)}
  }
  const temps=climate.flatMap(r=>r.f==null?[]:[r.f])
  return {history,rooms:climate,comfort:comfort(climate),spread:temps.length>=2?+(Math.max(...temps)-Math.min(...temps)).toFixed(1):null,
    leak:{count:leaks.length,wet,unknown:leaks.length-wet-clear},
    power:meter('power',rules.powerEntity,{W:x=>x,kW:x=>x*1000}),
    energy:meter('energy',rules.energyEntity,{Wh:x=>x/1000,kWh:x=>x})}
}

// Require an entire hour of separation, including both live readings.
// A conservative lower bound avoids combining unrelated peaks.
export function sustainedGap(home,series,now,stats){
  if(!home?.rooms.length)return
  const ranges=[]
  for(const r of home.rooms){
    const source=series.find(s=>s.room===r.name&&s.label==='Temperature')
    if(!source||source.stale||r.f==null||r.minutes==null||r.minutes>60)continue
    const start=now-3600000
    const points=source.points.filter(([t])=>t<=now)
    const i=points.findLastIndex(([t])=>t<=start)
    if(i<0||points.slice(i).some(p=>!Number.isFinite(p[1])))continue
    const {min,max}=stats(points,start,now)
    ranges.push({name:r.name,min:Math.min(r.f,min),max:Math.max(r.f,max)})
  }
  if(ranges.length<2)return
  const warm=ranges.reduce((a,b)=>a.min>b.min?a:b)
  const cool=ranges.reduce((a,b)=>a.max<b.max?a:b)
  const degrees=Math.floor(warm.min-cool.max)
  if(degrees>=4)return {warm:warm.name,cool:cool.name,degrees}
}
