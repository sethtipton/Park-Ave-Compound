import {readFileSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'
const dir=join(homedir(),'.config','park-ave-digital-twin','Nexus')
export function guidance(){
  try{return readFileSync(join(dir,'NEXUS.md'),'utf8').trim().slice(0,1200)+'\n'}catch{return ''}
}

export function health(req,res){
  const h=req.headers
  res.setHeader('Cache-Control','private, no-store')
  res.setHeader('Content-Type','application/json')
  if(req.method!=='GET'||req.socket.remoteAddress!=='127.0.0.1'||h.host!=='127.0.0.1:4478'||
    (h.origin&&h.origin!=='http://127.0.0.1:4478')||h['x-park-view']!=='health')return res.writeHead(403).end('{}')
  try{
    let watch=null
    try{
      const {at,issues}=JSON.parse(readFileSync(join(dir,'watch.json'),'utf8'))
      watch={at,issues}
    }catch{}
    const {at,digest,modelReady,lastOK,connected,quietUntil,counts,review,active,resolved,patterns,voyager,home,outlook,notifications}=JSON.parse(readFileSync(join(dir,'status.json'),'utf8'))
    res.end(JSON.stringify({at,digest,watch,modelReady,lastOK,connected,quietUntil,counts,review,active,resolved,patterns,voyager,home,outlook,notifications}))
  }catch{res.writeHead(503).end('{}')}
}

// Only anonymous, rounded temperature comparisons enter the shared prompt.
export function historicalContext(now){
  try{
    const {voyager:v,outlook}=JSON.parse(readFileSync(join(dir,'status.json'),'utf8'))
    if(!v||now<v.at||now-v.at>180000||now-v.heartbeat>180000)return
    const context={}
    if(v.gap&&Number.isFinite(v.gap.degrees))context.minimumRoomDifferenceLastHourF=v.gap.degrees
    if(outlook?.next>now&&outlook.next-now<=3600000&&Number.isFinite(outlook.possibleGap))
      context.possibleNextHourRoomDifferenceF=outlook.possibleGap
    const values=v.rooms.filter(r=>r.unit==='°F'&&r.unknownMinutes===0&&Number.isFinite(r.mean)).map(r=>Math.round(r.mean))
    if(values.length>=2)context.indoorMeansLast24Hours={roomCount:values.length,coolestMeanF:Math.min(...values),warmestMeanF:Math.max(...values)}
    return context
  }catch{/* Optional history must never suppress a live briefing. */}
}
