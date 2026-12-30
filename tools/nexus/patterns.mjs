import {preferred} from './comfort.mjs'
// Recurrence is counted across Eastern dates, never across individual polls.
const local=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'})
const day=86400000
const windows=['midnight–6 AM','6 AM–noon','noon–6 PM','6 PM–midnight']
const average=a=>a.reduce((s,v)=>s+v,0)/a.length
const date=ms=>local.format(ms).slice(0,10)

export function patterns(db,{rooms,thermostats,rules},at=Date.now()){
  const since=at-14*day
  const ignored=new Set(rules.ignore)
  const samples=new Map(),dates=new Set()
  // One sample per ten minutes prevents restarts from overweighting a period.
  for(const row of db.prepare(`SELECT max(at) AS at, metrics FROM observations
    WHERE connected=1 AND at BETWEEN ? AND ? GROUP BY cast(at/600000 AS INTEGER) ORDER BY at`).iterate(since,at)){
    const when=local.format(row.at),d=when.slice(0,10),period=Math.floor(Number(when.slice(-2))/6)
    const values=JSON.parse(row.metrics)
    dates.add(d)
    function add(key,value){
      const slot=key+'|'+period
      if(!samples.has(slot))samples.set(slot,new Map())
      const days=samples.get(slot)
      if(!days.has(d))days.set(d,[])
      days.get(d).push(value)
    }
    const read=id=>!ignored.has(id)&&Number.isFinite(values[id])?values[id]:null
    const temps=rooms.map(r=>read(r.metrics.Temperature))
    for(const [i,room] of rooms.entries()){
      const other=temps.filter((n,j)=>i!==j&&n!==null)
      if(temps[i]!=null&&other.length>=2)add('temp'+i,temps[i]-average(other))
      const humidity=read(room.metrics.Humidity)
      if(humidity!==null)add('hum'+i,humidity)
    }
    for(const {id} of thermostats){
      if(!ignored.has(id)&&typeof values[id]?.heating==='boolean')add(id,Number(values[id].heating))
    }
  }
  const items=[]
  function recurring(key,predicate,text,advice){
    const candidates=[]
    for(const [i,window] of windows.entries()){
      const days=samples.get(key+'|'+i)
      if(!days)continue
      const eligible=[...days].filter(([,values])=>values.length>=24)
      const hit=eligible.filter(([,values])=>predicate(average(values)))
      if(hit.length>=3&&hit.length>=eligible.length*.7){
        candidates.push({text:text+' ('+window+')',advice,dates:hit.map(([d])=>d),total:eligible.length})
      }
    }
    candidates.sort((a,b)=>b.dates.length-a.dates.length)
    if(candidates.length)items.push(candidates[0])
  }
  for(const [i,{name}] of rooms.entries()){
    for(const sign of [-1,1])recurring('temp'+i,v=>v*sign>=3,
      name+' averaged at least 3°F '+(sign<0?'cooler':'warmer')+' than the other reporting rooms',
      'Compare the sensor placement and room airflow during this period.')
    recurring('hum'+i,v=>v<preferred[0],name+' humidity averaged below '+preferred[0]+'%',
      'Compare the pattern with heating and humidifier use.')
    recurring('hum'+i,v=>v>preferred[1],name+' humidity averaged above '+preferred[1]+'%',
      'Check whether the timing coincides with showers, cooking or humidifier use.')
  }
  for(const {id,name} of thermostats)recurring(id,v=>v>=.6,name+' requested heat in at least 60% of samples',
    'Compare the setpoint and indoor temperature in Home before drawing conclusions about runtime.')
  const outages=new Map()
  for(const a of db.prepare("SELECT code,started FROM alerts WHERE started BETWEEN ? AND ? AND (code='connection' OR code LIKE 'missing:%')").all(since,at)){
    if(!outages.has(a.code))outages.set(a.code,new Set())
    outages.get(a.code).add(date(a.started))
  }
  for(const [code,days] of outages){
    const id=code.slice(8)
    if(days.size<3||ignored.has(id))continue
    const name=code==='connection'?'Home Assistant':thermostats.find(t=>t.id===id)?.name||
      rooms.find(r=>Object.values(r.metrics).includes(id))?.name||'A monitored device'
    items.push({text:name+' had repeated connection interruptions',dates:[...days].sort(),
      advice:'Compare recent recoveries with device and network availability.'})
  }
  return {at,since,days:dates.size,items}
}

export function refreshPatterns(db,config,at){
  db.exec('CREATE TABLE IF NOT EXISTS pattern_reports(at INTEGER PRIMARY KEY, data TEXT)')
  const last=db.prepare('SELECT at,data FROM pattern_reports ORDER BY at DESC LIMIT 1').get()
  if(last&&at-last.at<3600000)return JSON.parse(last.data)
  const report=patterns(db,config,at)
  db.prepare('INSERT OR REPLACE INTO pattern_reports VALUES(?,?)').run(at,JSON.stringify(report))
  db.prepare('DELETE FROM pattern_reports WHERE at<?').run(at-Math.max(1,config.rules.retentionDays??90)*day)
  return report
}
