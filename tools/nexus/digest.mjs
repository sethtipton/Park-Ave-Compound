import {windows} from './overnight.mjs'

const minute=60000
// One observation per wall-clock minute. Sleep, missed polls and unknown
// demand never become zero readings. Eastern nights may span 7 or 9 hours.
export function night(db,{start,end},id){
  const bins=new Map()
  for(const row of db.prepare('SELECT at,connected,metrics FROM observations WHERE at>=? AND at<? ORDER BY at').iterate(start,end))
    bins.set(Math.floor(row.at/minute),row)
  let connected=0,called=0,known=0,min=null,max=null
  for(const r of bins.values()){
    if(!r.connected)continue
    connected++
    const m=id&&JSON.parse(r.metrics)[id]
    if(typeof m?.heating==='boolean'){known++;called+=Number(m.heating)}
    if(Number.isFinite(m?.temp)){
      min=Math.min(min??m.temp,m.temp)
      max=Math.max(max??m.temp,m.temp)
    }
  }
  return {start,end,minutes:(end-start)/minute,connected,known,called:known?called:null,min,max}
}
export function digest(db,config,at){
  const id=config.thermostats[0]?.id
  const sensor=config.rules.ignore?.includes(id)?undefined:id
  const [prior,last]=windows(at).slice(-2).map(w=>night(db,w,sensor))
  let delta=null
  if([prior,last].every(n=>n.known>=.95*n.minutes)&&prior.minutes===last.minutes)
    delta=last.called-prior.called
  const {opened,resolved}=db.prepare(`SELECT count(*) FILTER(WHERE started>=?) opened,
    count(*) FILTER(WHERE ended>=?) resolved FROM alerts WHERE started<=?`).get(last.start,last.start,at)
  const changes=db.prepare(`SELECT message,ended FROM alerts WHERE ended BETWEEN ? AND ?
    ORDER BY CASE level WHEN 'urgent' THEN 1 WHEN 'attention' THEN 2 ELSE 3 END, ended DESC LIMIT 2`).all(last.start,at)
  return {last,delta,opened,resolved,changes}
}
