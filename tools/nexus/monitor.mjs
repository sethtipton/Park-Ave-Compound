import {digest} from './digest.mjs'
import {notify,settings} from './notify.mjs'
import {outlook,project} from './outlook.mjs'
import {proposePatterns,proposeOvernight} from './memory.mjs'
import {homeReport} from './home.mjs'
import {archive} from './archive.mjs'
import {refreshPatterns} from './patterns.mjs'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,writeFileSync,renameSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'

const minute=60000,day=1440*minute
export const defaults={quietDays:7,offlineMinutes:15,staleHours:6,batteryPercent:20,
  humidityPercent:65,humidityMinutes:120,heatMinutes:45,minRiseF:0.5,backupDays:8,
  retentionDays:90,ignore:[],watch:[]}
const number=v=>v!=null&&String(v).trim()!==''&&Number.isFinite(+v)?+v:null
const valid=s=>s&&!s.attributes.restored&&!['unavailable','unknown',''].includes(s.state)
const fahrenheit=(v,u)=>number(v)==null?null:u==='°C'?v*1.8+32:u==='°F'?+v:null
export function database(file){
  const db=new DatabaseSync(file)
  db.exec(`PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS observations(at INTEGER PRIMARY KEY,connected INTEGER,metrics TEXT);
    CREATE TABLE IF NOT EXISTS alerts(id INTEGER PRIMARY KEY,code TEXT,level TEXT,message TEXT,started INTEGER,ended INTEGER);
    CREATE UNIQUE INDEX IF NOT EXISTS current_alert ON alerts(code) WHERE ended IS NULL;
    CREATE TABLE IF NOT EXISTS memory(id INTEGER PRIMARY KEY,data TEXT);`)
  return db
}
export function evaluate(db,input,config,now=Date.now()){
  const {rooms,thermostats,rules}=config
  const r={...defaults,...rules}
  for(const [k,v] of Object.entries(defaults)){
    if(Array.isArray(v)?!Array.isArray(r[k])||r[k].some(x=>typeof x!=='string'):!Number.isFinite(r[k])||r[k]<0)throw Error('Invalid rule')
  }
  const prev=JSON.parse(db.prepare('SELECT data FROM memory WHERE id=1').get()?.data??'{}')
  const start=prev.start??now,quietUntil=start+r.quietDays*day
  const continuous=prev.at&&now>=prev.at&&now-prev.at<=3*minute&&prev.connected
  const timers={},metrics={},events=new Map(),seen=new Set(prev.seen),review=[]
  const delay=(key,minutes,initial=null)=>{
    const t=timers[key]=(continuous&&prev.timers[key])||{at:now,initial}
    return now-t.at>=minutes*minute?t:null
  }
  const alert=(code,message,level='routine')=>events.set(code,{message,level})
  let counts=prev.counts??null,automatic=prev.automatic??{}
  if(config.modelReady===false)alert('model','Local briefing model unavailable. Home checks continue.')
  if(!input)alert('connection','Home Assistant cannot be reached. Device status is unconfirmed.','urgent')
  else{
    const {states,registry,devices}=input
    const byId=new Map(states.map(s=>[s.entity_id,s]))
    const device=new Map(registry.map(e=>[e.entity_id,e.device_id]))
    // A disconnected detector cannot confirm that an earlier alarm cleared.
    for(const row of db.prepare("SELECT code,message FROM alerts WHERE ended IS NULL AND code LIKE 'alarm:%'").all()){
      const id=row.code.slice(6),s=byId.get(id)
      if(!r.ignore.includes(id)&&(!valid(s)||s.state!=='off'))alert(row.code,row.message,'urgent')
    }
    const roomByDevice=new Map(),watch=new Map(r.watch.map(id=>[id,id.split('.').pop().replaceAll('_',' ')]))
    const ignored=new Set(r.ignore)
    for(const room of rooms){
      for(const key of ['Temperature','Humidity']){
        const id=room.metrics[key]
        if(!id||ignored.has(id))continue
        watch.set(id,room.name+' '+key.toLowerCase())
        if(device.get(id))roomByDevice.set(device.get(id),room.name)
        const s=byId.get(id)
        if(!valid(s))continue
        const n=number(s.state)
        if(n==null)continue
        const report=Date.parse(s.last_reported)
        if(Number.isFinite(report)&&now-report>r.staleHours*60*minute)
          alert('stale:'+id,watch.get(id)+' has not reported for over '+r.staleHours+' hours.')
        else metrics[id]=n
        if(metrics[id]!=null&&key==='Humidity'&&s.attributes.unit_of_measurement==='%'&&n>=r.humidityPercent&&delay('humid:'+id,r.humidityMinutes))
          alert('humid:'+id,room.name+' humidity has stayed at or above '+r.humidityPercent+'% for '+r.humidityMinutes+' minutes.')
      }
    }
    for(const {id,name,unit} of thermostats){
      if(ignored.has(id))continue
      watch.set(id,name+' thermostat')
      const s=byId.get(id)
      if(!valid(s))continue
      const a=s.attributes,temp=fahrenheit(a.current_temperature,unit),target=fahrenheit(a.temperature,unit)
      metrics[id]={temp,target,heating:a.hvac_action==='heating'?true:['off','idle','cooling','fan','drying'].includes(a.hvac_action)?false:null}
      if(a.hvac_action==='heating'&&temp!=null&&target!=null&&temp<target){
        const key='heat:'+id
        const t=delay(key,r.heatMinutes,temp)
        if(temp-timers[key].initial>=r.minRiseF)timers[key]={at:now,initial:temp}
        else if(t)alert(key,name+' has called for heat for '+r.heatMinutes+'+ minutes with less than '+r.minRiseF+'°F rise. Check the thermostat.','attention')
      }
    }
    for(const [id,name] of Object.entries(prev.automatic??{})){
      if(!ignored.has(id)&&!watch.has(id))watch.set(id,name)
    }
    let batteries=0,detectors=0
    for(const s of states){
      const id=s.entity_id,a=s.attributes,c=a.device_class,domain=id.split('.')[0]
      if(ignored.has(id))continue
      const name=String(a.friendly_name||id.split('.')[1].replaceAll('_',' ')).slice(0,72)
      const room=roomByDevice.get(device.get(id))
      if(['switch','light','climate'].includes(domain)&&!watch.has(id)){
        if(valid(s)||seen.has(id))watch.set(id,name)
        else{review.push(name);continue}
      }
      if(domain==='binary_sensor'&&['moisture','smoke','gas','carbon_monoxide'].includes(c)){
        detectors++
        watch.set(id,name)
        if(valid(s)&&s.state==='on')alert('alarm:'+id,name+' reports '+c.replace('_',' ')+'.','urgent')
      }
      if(!valid(s))continue
      if(c==='problem'&&domain==='binary_sensor'&&s.state==='on')alert('problem:'+id,name+' reports a problem.','attention')
      if(c==='battery'&&(room||r.watch.includes(id))){
        if(domain==='sensor'&&a.unit_of_measurement==='%'&&number(s.state)!=null){
          batteries++
          metrics[id]=+s.state
          if(+s.state<=r.batteryPercent)alert('battery:'+id,(room||name)+' battery is at '+s.state+'%.')
        }else if(domain==='binary_sensor'&&s.state==='on')alert('replace:'+id,name+' is active.')
      }
      if(id==='sensor.backup_last_successful_automatic_backup'&&now-Date.parse(s.state)>r.backupDays*day)
        alert('backup','No successful automatic Home Assistant backup reported in '+r.backupDays+' days.')
      if(id==='event.backup_automatic_backup'&&a.event_type==='failed')alert('backup-failed','Last automatic Home Assistant backup reported failure.','attention')
    }
    for(const [id,label] of watch){
      const s=byId.get(id)
      if(valid(s)&&!(s.attributes.device_class==='connectivity'&&s.state==='off'))seen.add(id)
      else if(delay('missing:'+id,r.offlineMinutes))alert('missing:'+id,label+' unavailable for '+r.offlineMinutes+'+ minutes.',
        id.startsWith('climate.')||['smoke','gas','carbon_monoxide','moisture'].includes(s?.attributes.device_class)?'attention':'routine')
    }
    automatic=Object.fromEntries([...watch].filter(([id])=>/^(switch|light|climate)\./.test(id)))
    counts={devices:devices.length,entities:registry.length,states:states.length,watched:watch.size,batteries,detectors}
  }
  db.exec('BEGIN IMMEDIATE')
  try{
    for(const row of db.prepare('SELECT code FROM alerts WHERE ended IS NULL').all()){
      if((input||row.code==='model')&&!events.has(row.code))db.prepare('UPDATE alerts SET ended=? WHERE code=? AND ended IS NULL').run(now,row.code)
    }
    const save=db.prepare(`INSERT INTO alerts(code,level,message,started) VALUES(?,?,?,?)
      ON CONFLICT(code) WHERE ended IS NULL DO UPDATE SET message=excluded.message,level=excluded.level`)
    for(const [code,{level,message}] of events)save.run(code,level,message,now)
    db.prepare('INSERT OR REPLACE INTO observations VALUES(?,?,?)').run(now,+!!input,JSON.stringify(metrics))
    const cutoff=now-Math.max(1,r.retentionDays)*day
    db.prepare('DELETE FROM observations WHERE at<?').run(cutoff)
    db.prepare('DELETE FROM alerts WHERE ended<?').run(cutoff)
    const memory={start,at:now,connected:!!input,lastOK:input?now:prev.lastOK,counts,automatic,seen:[...seen],timers}
    db.prepare('INSERT OR REPLACE INTO memory VALUES(1,?)').run(JSON.stringify(memory))
    db.exec('COMMIT')
    const active=db.prepare("SELECT level,message,started FROM alerts WHERE ended IS NULL ORDER BY CASE level WHEN 'urgent' THEN 1 WHEN 'attention' THEN 2 ELSE 3 END, started DESC").all()
    const resolved=db.prepare('SELECT message,ended FROM alerts WHERE ended IS NOT NULL ORDER BY ended DESC LIMIT 8').all()
    return {at:now,modelReady:config.modelReady,lastOK:memory.lastOK,connected:!!input,quietUntil,counts,review,active,resolved}
  }catch(e){if(db.isTransaction)db.exec('ROLLBACK');throw e}
}

// One short-lived connection per poll. Only authentication and three read commands.
export function inventory(base,token){
  const url=new URL(base)
  if(!token||!['http:','https:'].includes(url.protocol)||url.username||url.password||
    !/^(?:[a-z0-9.-]+\.local|localhost|127\.0\.0\.1|(?:10\.\d+|192\.168|172\.(?:1[6-9]|2\d|3[01]))\.\d+\.\d+)$/.test(url.hostname))throw Error('Local HA required')
  return new Promise((resolve,reject)=>{
    const ws=new WebSocket(url.origin.replace(/^http/,'ws')+'/api/websocket')
    const timer=setTimeout(()=>finish(),15000)
    let done=false
    const result={}
    function finish(value){
      if(done)return
      done=true
      clearTimeout(timer)
      ws.close()
      if(value)resolve(value)
      else reject(Error('Read unavailable'))
    }
    ws.onerror=ws.onclose=()=>finish()
    ws.onmessage=e=>{
      try{
        const m=JSON.parse(e.data)
        if(m.type==='auth_required')ws.send(JSON.stringify({type:'auth',access_token:token}))
        if(m.type==='auth_invalid')finish()
        if(m.type==='auth_ok'){
          for(const [i,type] of ['config/device_registry/list','config/entity_registry/list','get_states'].entries())
            ws.send(JSON.stringify({id:i+1,type}))
        }
        if(m.type==='result'){
          if(!m.success||!Array.isArray(m.result))return finish()
          result[['','devices','registry','states'][m.id]]=m.result
          if(result.devices&&result.registry&&result.states?.length)finish(result)
        }
      }catch{finish()}
    }
  })
}

export async function poll(root){
  const dir=join(root,'Nexus')
  const read=file=>JSON.parse(readFileSync(file,'utf8'))
  function save(file,data){
    const path=join(dir,file)
    writeFileSync(path+'.tmp',JSON.stringify(data,null,2),{mode:0o600})
    renameSync(path+'.tmp',path)
  }
  const config={rooms:read(join(root,'room-sensors.json')),thermostats:read(join(root,'thermostats.json')),rules:read(join(dir,'rules.json'))}
  let input
  for(let attempt=0;attempt<2&&!input;attempt++){
    if(attempt)await new Promise(resolve=>setTimeout(resolve,2000))
    try{input=await inventory(...readFileSync(join(root,'connection'),'utf8').trim().split(/\r?\n/))}catch{}
  }
  try{
    const res=await fetch('http://127.0.0.1:11434/api/tags',{redirect:'error',signal:AbortSignal.timeout(3500)})
    config.modelReady=res.ok&&(await res.json()).models.some(m=>m.name==='qwen3.5:4b')
  }catch{config.modelReady=false}
  const db=database(join(dir,'nexus.sqlite'))
  try{
    const status=evaluate(db,input,config)
    try{status.notifications=notify(db,status,settings(dir))}
    catch{status.notifications=null;console.error('Local notification settings or storage unavailable.')}
    try{status.digest=digest(db,config,status.at)}
    catch{console.error('Daily digest unavailable.')}
    try{status.home=homeReport(db,input,config,status.at)}
    catch{console.error('Nexus home report unavailable.')}
    // Never let pattern analysis interrupt the health checks.
    try{status.patterns=refreshPatterns(db,config,status.at)}
    catch{console.error('Nexus pattern analysis unavailable.')}
    try{status.voyager=await archive(db,config,status.at,readFileSync(join(root,'connection'),'utf8').trim().split(/\r?\n/),status.home)}
    catch{status.voyager=null}
    if(status.connected&&status.voyager){
      try{status.outlook=project(await outlook(db,config,status.at),status.home)}
      catch{console.error('Home outlook unavailable.')}
    }
    try{proposePatterns(dir,status.patterns,status.at);proposeOvernight(dir,status.voyager?.weekly,status.at)}
    catch{console.error('Nexus review folder unavailable.')}
    save('status.json',status)
    if(input)save('inventory.json',{at:status.at,
      devices:input.devices.map(d=>({id:d.id,name:d.name_by_user||d.name,model:d.model})),
      entities:input.registry.map(e=>({id:e.entity_id,device:e.device_id,disabled:!!e.disabled_by,platform:e.platform}))})
  }finally{db.close()}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  process.umask(0o077)
  try{await poll(join(homedir(),'.config','park-ave-digital-twin'))}
  catch{console.error('Nexus poll failed. Check local configuration and storage.');process.exitCode=1}
}
