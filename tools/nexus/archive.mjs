import {overnight} from './overnight.mjs'
import {history,thermostatHistory} from '../room-history.mjs'
import {sustainedGap} from './home.mjs'
import {voyager,summary,stats} from './voyager.mjs'

const hour=3600000
export async function archive(db,config,at,connection,home){
  const sensors=config.rooms.flatMap(({name,metrics})=>Object.entries(metrics).map(([label,id])=>({room:name,label,id})))
  const device=config.thermostats[0]
  const result=await voyager(sensors,device,at,24)
  const report=summary(result)
  report.gap=sustainedGap(home,result.series,at,stats)
  // Only retain counts for the initial seven-day parallel run.
  db.exec('CREATE TABLE IF NOT EXISTS voyager_check(at INTEGER PRIMARY KEY, paired INTEGER, differences INTEGER)')
  const {first,last}=db.prepare('SELECT min(at) first,max(at) last FROM voyager_check').get()
  if(!first||(at-first<168*hour&&at-last>=hour)){
    try{
      const [url,token]=connection
      const other=await history({url,token},sensors,at)
      const pairs=result.series.map((s,i)=>[s,other.series[i]])
      if(device)pairs.push([result.thermostat,await thermostatHistory({url,token},device,at)])
      let paired=0,differences=0
      for(const [a,b] of pairs){
        const ref=new Map(b.points.map(([t,...v])=>[t,v]))
        for(const [t,...vals] of a.points){
          const row=ref.get(t)
          if(!row||vals.some((v,i)=>row[i]!==v))differences++
          else paired++
          ref.delete(t)
        }
        differences+=ref.size
      }
      db.prepare('INSERT INTO voyager_check VALUES(?,?,?)').run(at,paired,differences)
    }catch{console.error('Recorder comparison unavailable')}
  }
  report.comparison=db.prepare(`SELECT min(at) started,max(at) checked,count(*) checks,
    sum(case when differences>0 then 1 else 0 end) flagged FROM voyager_check`).get()
  if(config.rules.overnight){
    try{report.weekly=await overnight(db,config.rooms,config.rules.overnight,at)}
    catch{report.weekly=null}
  }
  return report
}
