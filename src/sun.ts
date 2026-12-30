export type Solar = {latitude:number,longitude:number,bearing:number,previewBearing?:number,hazeRange?:number}
const rad = Math.PI/180
// Fractional year approximation. UTC avoids applying the local DST offset twice.
export function sunAt(date:Date, site:Solar) {
  const hour = date.getUTCHours()+date.getUTCMinutes()/60+date.getUTCSeconds()/3600
  const year = date.getUTCFullYear()
  const start = Date.UTC(year,0,1)
  const g = 2*Math.PI*(date.getTime()-start-43200000)/(Date.UTC(year+1,0,1)-start)
  const c = Math.cos, s = Math.sin
  const eq = 229.18*(.000075+.001868*c(g)-.032077*s(g)-.014615*c(2*g)-.040849*s(2*g))
  const d = .006918-.399912*c(g)+.070257*s(g)-.006758*c(2*g)+.000907*s(2*g)-.002697*c(3*g)+.00148*s(3*g)
  const h = ((hour-12)*15+site.longitude+eq/4)*rad
  const lat = site.latitude*rad
  const north = c(lat)*s(d)-s(lat)*c(d)*c(h)
  const east = -c(d)*s(h)
  const elevation = Math.asin(s(lat)*s(d)+c(lat)*c(d)*c(h))/rad
  return {elevation, angle:Math.atan2(east,north)-site.bearing*rad}
}

// Find the two horizon crossings around local noon in Ohio. This is a
// geometric estimate. Local hills, trees and refraction change actual visibility.
export function ohioDaylight(day:string,site:Solar){
  const noon=Date.parse(day+'T17:00Z'),half=12*3600000
  function crossing(from:number,to:number,rising:boolean){
    while(to-from>30000){
      const mid=(to+from)/2
      if((sunAt(new Date(mid),site).elevation>0)===rising)to=mid
      else from=mid
    }
    return (from+to)/2
  }
  return Math.round((crossing(noon,noon+half,false)-crossing(noon-half,noon,true))/60000)
}
