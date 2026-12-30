import phases from './moonPhases.json' with {type:'json'}
export const phaseNames=['New moon','Waxing crescent','First quarter','Waxing gibbous','Full moon','Waning gibbous','Last quarter','Waning crescent']
// USNO primary phase instants in UTC minutes, beginning with a new moon.
// Interpolate the illustration between the actual quarters, not a fixed month.
export function lunar(now:number){
 const minute=now/60000
 const i=phases.findIndex(t=>t>minute)
 if(i<1)return null
 const position=((i-1)%4+(minute-phases[i-1])/(phases[i]-phases[i-1]))/4
 const fraction=(1-Math.cos(2*Math.PI*position))/2
 const near=Math.min(minute-phases[i-1],phases[i]-minute)<720
 const index=(near?Math.round(position*8):Math.floor(position*4)*2+1)%8
 return {position,index,lit:Math.round(100*fraction),next:phases[i]*60000,nextName:phaseNames[i*2%8]}
}
