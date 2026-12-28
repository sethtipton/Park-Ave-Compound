import {readWeek} from './voyager.mjs'
const hour=3600000
const clock=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'})
const median=xs=>{
  const sorted=[...xs].sort((a,b)=>a-b),i=Math.floor(xs.length/2)
  return (sorted[i]+sorted[sorted.length-1-i])/2
}
const tenth=x=>Math.round(x*10)/10

// Only complete, observed off → demand → off calls count. Recovery also
// requires a fixed target and a measured rise to within half a degree.
export function heating(rows){
  let prev,call
  const durations=[],recoveries=[]
  for(const [,t,temp,target,on] of rows){
    if(prev===0&&on===1)call={t,temp,target}
    if(call){
      if(!Number.isFinite(temp)||!Number.isFinite(target)||target!==call.target)call.changed=true
      const elapsed=(t-call.t)/60000
      if(!call.changed&&call.target-call.temp>=1&&temp>=target-.5)call.recovery??=elapsed
      if(on===0&&elapsed>0&&elapsed<=180){
        durations.push(elapsed)
        if(call.recovery>0)recoveries.push(call.recovery)
      }
      if(on!==1)call=undefined
    }
    prev=on
  }
  return {calls:durations.length,recoveries:recoveries.length,
    typical:durations.length>=5?tenth(median(durations)):null,
    recovery:recoveries.length>=5?tenth(median(recoveries)):null}
}

export function predict(rows,config,next){
  const ignore=new Set(config.rules.ignore)
  const zone=clock.format(next),rooms=[]
  for(const room of config.rooms){
    const id=room.metrics.Temperature
    if(!id||ignore.has(id))continue
    const days=new Map(),previous=new Map()
    for(const [key,time,v] of rows){
      if(key!==id||time<next-168*hour||time>=next-hour)continue
      const stamp=clock.format(time)
      const following=clock.format(time+hour)
      if(following.slice(-2)===zone.slice(-2)&&following!==zone&&stamp!==following){
        if(!previous.has(following))previous.set(following,[])
        previous.get(following).push(v)
      }
      if(stamp.slice(-2)!==zone.slice(-2)||stamp===zone)continue
      if(!days.has(stamp))days.set(stamp,[])
      days.get(stamp).push(v)
    }
    const means=[...days.values()].filter(a=>a.every(Number.isFinite)).map(a=>a.reduce((s,v)=>s+v,0)/a.length)
    const changes=[]
    const mean=a=>a.reduce((s,v)=>s+v,0)/a.length
    for(const [stamp,values] of days){
      const before=previous.get(stamp)
      if(before?.every(Number.isFinite)&&values.every(Number.isFinite))changes.push(mean(values)-mean(before))
    }
    if(means.length>=3)rooms.push({name:room.name,changes,days:means.length,expected:tenth(median(means)),
      low:tenth(Math.min(...means)),high:tenth(Math.max(...means))})
  }
  const device=config.thermostats[0]
  const heat=device?.unit==='°F'&&!ignore.has(device.id)?heating(rows.filter(r=>r[0]===device.id&&r[1]>=next-169*hour)):null
  return {next,rooms,heat}
}

export async function outlook(db,config,at,load=readWeek){
  const next=(Math.floor(at/hour)+1)*hour
  const key=JSON.stringify([next,config.rooms,config.thermostats,config.rules.ignore])
  db.exec('CREATE TABLE IF NOT EXISTS outlook(slot INTEGER PRIMARY KEY, identity TEXT, data TEXT)')
  const prior=db.prepare('SELECT data FROM outlook WHERE slot=1 AND identity=?').get(key)
  if(prior)return JSON.parse(prior.data)
  const value=predict(await load(next-hour),config,next)
  db.prepare('INSERT OR REPLACE INTO outlook VALUES(1,?,?)').run(key,JSON.stringify(value))
  return value
}

// Apply the typical same-hour change to the live reading only when the
// historical changes agree and both historical hours were observed.
export function project(baseline,home){
  const rooms=[]
  for(const {name,days,expected,low,high,changes} of baseline.rooms){
    const current=home?.rooms.find(r=>r.name===name)
    const reliable=changes.length>=3&&Math.max(...changes)-Math.min(...changes)<=3
    const estimate=reliable&&current?.f!=null&&current.minutes!=null&&current.minutes<=60?
      tenth(current.f+median(changes)):null
    rooms.push({name,days,expected,low,high,estimate,pairs:changes.length})
  }
  const estimates=rooms.map(r=>r.estimate).filter(Number.isFinite)
  const difference=estimates.length>=2?Math.floor(Math.max(...estimates)-Math.min(...estimates)):0
  return {...baseline,rooms,possibleGap:difference>=4?difference:null}
}
