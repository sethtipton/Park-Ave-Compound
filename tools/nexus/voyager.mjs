import {execFile} from 'node:child_process'

const hour=3600000
// All identifiers come from server mappings. Only the two time bounds enter SQL.
const query=`
select json_build_object('health',(select json_object_agg(task,floor(extract(epoch from completed)*1000)) from nexus.health),
'reports',(select json_object_agg(entity_id,floor(extract(epoch from reported)*1000)) from nexus.reports),
'rows',(select json_agg(json_build_array(entity_id,floor(extract(epoch from t)*1000),v,target,heat) order by t)
from (
  (select distinct on (entity_id) * from nexus.samples
   where t>=to_timestamp(:'start'::bigint/1000.0)-interval '7 days' and t<to_timestamp(:'start'::bigint/1000.0)
   order by entity_id,t desc)
  union all
  select * from nexus.samples where t between to_timestamp(:'start'::bigint/1000.0) and to_timestamp(:'end'::bigint/1000.0)
) windowed));`
export function probe(){
  return read(0,0,true)
}
function read(start,end,healthOnly=false){
  return new Promise((resolve,reject)=>{
    const child=execFile('/opt/homebrew/bin/psql',['-XwqAt','-v','ON_ERROR_STOP=1','-h','/Volumes/Voyager Data/Home Assistant/run',
      '-U','nexus_reader','-d','ha_history','-v','start='+start,'-v','end='+end],
      {timeout:5000,maxBuffer:6000000,env:{PGCONNECT_TIMEOUT:'2',PGOPTIONS:'-c default_transaction_read_only=on -c statement_timeout=4000'}},
      (err,out)=>{
        if(!err)try{return resolve(JSON.parse(out))}catch{}
        reject(Error('Voyager unavailable'))
      })
    child.stdin.on('error',()=>{})
    child.stdin.end(healthOnly?'select json_object_agg(task,floor(extract(epoch from completed)*1000)) from nexus.health;':query)
  })
}

function checkHealth(health){
  for(const task of ['heartbeat','quality','snapshot','recorder']){
    const age=Date.now()-health?.[task]
    if(!(age>=-60000&&age<(task==='heartbeat'?2:15)*60000))throw Error('Voyager delayed')
  }
}

// Retain unchanged reports here because the weekly chart requires a sample every hour.
export async function readWeek(end){
  if(!Number.isSafeInteger(end))throw Error('Invalid week')
  const {health,rows}=await read(end-168*hour,end)
  checkHealth(health)
  return rows??[]
}

export async function voyager(sensors,device,at,hours,load=read){
  if(!Number.isSafeInteger(at)||![8,24,72,168].includes(hours))throw Error('Invalid range')
  const start=at-hours*hour
  const {health,rows,reports}=await load(start,at)
  checkHealth(health)
  const mapped=new Map(sensors.map(s=>[s.id,{room:s.room,label:s.label,points:[]}]))
  const thermostat=device&&{name:device.name,points:[]}
  if(device?.unit==='°F')mapped.set(device.id,thermostat)
  for(const [id,time,value,target,heat] of rows??[]){
    const item=mapped.get(id)
    if(!item)continue
    const points=item.points
    if(time<=start)points.length=0
    const point=item===thermostat?[Math.max(start,time),value,target,heat]:[Math.max(start,time),value]
    if(!points.length||point.some((v,i)=>i&&points.at(-1)[i]!==v))points.push(point)
    item.observed=time
  }
  for(const [id,item] of mapped){
    if(item.label==='Motion'||!item.points.length)continue
    const reported=reports?.[id]??item.observed
    const cutoff=reported+6*hour
    if(cutoff<at&&cutoff>=item.observed){
      item.points.push(item===thermostat?[Math.max(start,cutoff),null,null,null]:[Math.max(start,cutoff),null])
      item.stale=true
    }
  }
  return {at,start,source:'Voyager',heartbeat:health.heartbeat,series:sensors.map(s=>mapped.get(s.id)),thermostat}
}

// Integrate step changes by duration. No interpolation through unknown intervals.
export function stats(points,start,end,index=1){
  let known=0,sum=0,min=Infinity,max=-Infinity
  for(const [i,p] of points.entries()){
    const ms=Math.min(end,points[i+1]?.[0]??end)-Math.max(start,p[0])
    const v=p[index]
    if(ms<=0||!Number.isFinite(v))continue
    known+=ms
    sum+=v*ms
    min=Math.min(min,v)
    max=Math.max(max,v)
  }
  return {coverage:Math.round(100*known/(end-start)),unknownMinutes:Math.round((end-start-known)/60000),
    ...(known?{min,max,mean:+(sum/known).toFixed(2),...(index===3?{callMinutes:Math.round(sum/60000)}:{})}:{})}
}

// Count only directly observed off-to-on transitions. Unknown intervals break runs.
export function heatRuns(points,start,end){
  let previous=null,starts=0,run=0,longest=0
  for(const [i,p] of points.entries()){
    const duration=Math.min(end,points[i+1]?.[0]??end)-Math.max(start,p[0])
    if(duration<=0)continue
    if(p[3]===1){
      if(previous===0)starts++
      run+=duration
      longest=Math.max(longest,run)
    }else run=0
    previous=p[3]
  }
  return {starts,longestMinutes:Math.round(longest/60000)}
}

export function summary({start,at,series,thermostat,heartbeat}){
  return {start,at,heartbeat,source:'Voyager',chart:'indoor-climate',
    rooms:series.filter(s=>s.label!=='Motion').map(({room,label,points,observed})=>({
      room,label,unit:label==='Temperature'?'°F':'%',observed,...stats(points,start,at)})),
    heat:thermostat&&{...stats(thermostat.points,start,at,3),...heatRuns(thermostat.points,start,at)}}
}
