import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'

const levels=['urgent','attention','routine']
const clock=new Intl.DateTimeFormat('en-GB',{timeZone:'America/New_York',hour:'2-digit',hourCycle:'h23'})
export const policy={desktop:true,minimum:'attention',quietStart:21,quietEnd:7,waitMinutes:5}

export function settings(dir){
  const p=JSON.parse(readFileSync(join(dir,'Preferences','notifications.json'),'utf8'))
  if(typeof p.desktop!=='boolean'||!levels.includes(p.minimum)||
     ![p.quietStart,p.quietEnd].every(v=>Number.isInteger(v)&&v>=0&&v<24)||
     !Number.isInteger(p.waitMinutes)||p.waitMinutes<0||p.waitMinutes>120)throw Error('Invalid notification settings')
  return p
}

// No home details, calendar data or configurable strings on the lock screen.
export function desktop(level){
  const title=level==='urgent'?'Nexus · Urgent':'Nexus'
  execFileSync('/usr/bin/osascript',['-e','display notification "Review Home health on the local dashboard." with title "'+title+'"'],{timeout:4000,stdio:'ignore'})
}

export function isQuiet(at,p){
  const h=Number(clock.format(at))
  return p.quietStart>p.quietEnd?h>=p.quietStart||h<p.quietEnd:h>=p.quietStart&&h<p.quietEnd
}

export function notify(db,{at,quietUntil},p,send=desktop){
  db.exec('CREATE TABLE IF NOT EXISTS deliveries(alert INTEGER PRIMARY KEY, level TEXT, requested INTEGER, accepted INTEGER)')
  db.prepare('DELETE FROM deliveries WHERE requested<? AND alert NOT IN (SELECT id FROM alerts WHERE ended IS NULL)').run(at-30*86400000)
  const quiet=isQuiet(at,p)
  const alerts=db.prepare(`SELECT a.id,a.level,a.started,d.requested,d.accepted,d.level AS lastLevel
    FROM alerts a LEFT JOIN deliveries d ON a.id=d.alert WHERE a.ended IS NULL`).all()
  const pending=alerts.filter(a=>levels.includes(a.level)&&levels.indexOf(a.level)<=levels.indexOf(p.minimum)&&
    !(a.accepted&&a.lastLevel===a.level))
  const ready=pending.filter(a=>(a.level==='urgent'||(!quiet&&at-a.started>=p.waitMinutes*60000&&
    (a.level!=='routine'||at>=quietUntil)))&&(!a.requested||a.lastLevel!==a.level||at-a.requested>=900000))
  if(p.desktop&&ready.length){
    let accepted=0
    try{send(levels.find(l=>ready.some(a=>a.level===l)));accepted=1}catch{}
    const save=db.prepare('INSERT OR REPLACE INTO deliveries VALUES(?,?,?,?)')
    for(const a of ready)save.run(a.id,a.level,at,accepted)
  }
  const last=db.prepare('SELECT requested,accepted FROM deliveries ORDER BY requested DESC LIMIT 1').get()
  return {desktop:p.desktop,minimum:p.minimum,quiet,from:p.quietStart,to:p.quietEnd,wait:p.waitMinutes,
    deferred:p.desktop?pending.length-ready.length:0,last}
}
