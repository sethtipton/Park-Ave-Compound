// One synthetic day. One-hour intervals let average kW integrate directly to kWh.
// Positive grid flow is export. Positive battery flow is charging.
export const rooms=[
  {name:'Family room',current:70,temperature:71,humidity:43},
  {name:'Bedroom',current:68,temperature:68,humidity:46},
  {name:'Second floor',current:72,temperature:70,humidity:41},
  {name:'Central',current:69,temperature:69,humidity:44}
]
export const gallons=[1,0,0,0,0,2,11,29,18,6,3,5,9,4,2,3,7,12,21,14,8,10,6,2]
export const production=[0,0,0,0,0,0,.1,.5,1.4,2.6,3.5,4.4,4.8,5.1,4.3,3.1,2.2,1,.3,0,0,0,0,0]
const load=[.6,.6,.5,.5,.5,.7,1.3,2.8,1.9,1.3,1.1,1.4,2.1,1.6,1.2,1.4,1.9,2.6,3.6,2.9,2.2,1.6,.9,.7]
export const capacity=13.5
export const evCapacity=72
function energyDay(scheduled:boolean){
  let stored=2.7,car=31
  return production.map((solar,h)=>{
    const ev=!scheduled?0:h>=11&&h<15?1.4:h>=21?3.6:0
    const use=load[h]+ev
    const balance=solar-use
    const battery=balance>0?Math.min(balance,2,capacity-stored):
      h>=17?-Math.min(-balance,2.5,stored-2.7):0
    stored+=battery
    car+=ev
    return {solar,use,ev,battery,stored,car,grid:Math.round((balance-battery)*10)/10}
  })
}
// Recompute the entire sample day so battery and grid history match the schedule.
export const day=energyDay(true)
export const withoutEV=energyDay(false)
export const waterToDate=gallons.map((_,i)=>gallons.slice(0,i+1).reduce((a,b)=>a+b,0))
