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
