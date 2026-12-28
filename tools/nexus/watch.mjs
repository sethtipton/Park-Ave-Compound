import {readFileSync,writeFileSync,renameSync} from 'node:fs'
import {join} from 'node:path'
import {homedir} from 'node:os'
import {pathToFileURL} from 'node:url'
import {DatabaseSync} from 'node:sqlite'
import {desktop,settings,isQuiet} from './notify.mjs'
import {probe} from './voyager.mjs'

const minute=60000
const fresh=(t,at)=>at>=t&&at-t<=3*minute
function read(file){
  try{return JSON.parse(readFileSync(file,'utf8'))}catch{return null}
}
function local(file){
  const db=new DatabaseSync(file,{readOnly:true})
  try{
    const {latest}=db.prepare('SELECT max(at) latest FROM observations').get()
    const {interruptions}=db.prepare(`SELECT count(*) interruptions FROM alerts WHERE
      code='connection' AND started>=?`).get(Date.now()-1440*minute)
    return {latest,interruptions}
  }finally{db.close()}
}
export function assess(s,db,tasks,at){
  const current=fresh(s?.at,at)
  const issues=[]
  if(!current)issues.push('Monitor report overdue')
  if(!db)issues.push('Local history unreadable')
  else if(!fresh(db.latest,at))issues.push('Local history overdue')
  if(db?.interruptions>=3)issues.push('Repeated Home Assistant interruptions')
  if(!tasks)issues.push('Voyager database unreachable')
  else for(const [key,name] of Object.entries({heartbeat:'Collector',quality:'Quality checks',snapshot:'Snapshot',recorder:'Recorder'})){
    const age=at-tasks[key]
    if(!(age>=-minute&&age<(key==='heartbeat'?2:15)*minute))issues.push(name+' overdue')
  }
  if(current){
    if(!s.modelReady)issues.push('Local model unavailable')
    if(!s.connected)issues.push('Home Assistant disconnected')
    if(!s.voyager&&tasks&&!issues.some(i=>i.endsWith('overdue')))issues.push('History analysis unavailable')
    if(s.notifications===null)issues.push('Notification settings unavailable')
    if(!s.digest)issues.push('Nightly summary unavailable')
  }
  return issues
}

// Keep a separate incident clock even when the main SQLite file is unreadable.
export function incidents(previous,issues,at,p,send=desktop){
  const ongoing={}
  const due=[]
  for(const issue of issues){
    const prior=fresh(previous?.at,at)&&previous.ongoing?.[issue]
    const item=ongoing[issue]=prior?{...prior}:{since:at}
    // The main agent already handles a disconnected Home Assistant.
    if(issue==='Home Assistant disconnected'||!p?.desktop||p.minimum==='urgent'||isQuiet(at,p))continue
    if(!item.sent&&at-item.since>=p.waitMinutes*minute&&(!item.attempt||at-item.attempt>=15*minute))due.push(item)
  }
  if(due.length){
    for(const item of due)item.attempt=at
    try{send('attention');for(const item of due)item.sent=true}catch{}
  }
  return {at,issues,ongoing}
}
export async function watch(dir){
  const file=join(dir,'watch.json')
  let db,tasks,p
  try{db=local(join(dir,'nexus.sqlite'))}catch{}
  try{tasks=await probe()}catch{}
  try{p=settings(dir)}catch{}
  const at=Date.now()
  const issues=assess(read(join(dir,'status.json')),db,tasks,at)
  const report=incidents(read(file),issues,at,p)
  writeFileSync(file+'.tmp',JSON.stringify(report),{mode:0o600})
  renameSync(file+'.tmp',file)
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  await watch(join(homedir(),'.config','park-ave-digital-twin','Nexus'))
