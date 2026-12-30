import type {Snapshot} from './display'

function fahrenheit(value?:number|null,unit?:string){
  if(value==null||!Number.isFinite(value))return null
  return unit==='°C'?value*1.8+32:value
}
function humidity(value?:number|null){
  return value!=null&&value>=0&&value<=100?value:null
}

export function floorReadings(snapshot:Snapshot){
  const live=snapshot.status==='Live'
  const rooms=live?snapshot.rooms??[]:[]
  const office=(metric:string)=>rooms.find(r=>r.room==='Office'&&r.label===metric)
  const first=office('Temperature')
  const second=live?snapshot.thermostats?.find(t=>/^second floor$/i.test(t.name)&&t.available):undefined
  const bedrooms=rooms.filter(r=>r.bedroom&&r.label==='Humidity')
    .map(r=>humidity(r.value)).filter(v=>v!=null)
  return [
    {name:'First floor',temp:fahrenheit(first?.value,first?.unit),rh:humidity(office('Humidity')?.value),source:'Office sensor'},
    {name:'Second floor',temp:fahrenheit(second?.current_temperature,second?.unit),
      rh:bedrooms.length?bedrooms.reduce((sum,v)=>sum+v,0)/bedrooms.length:null,
      source:'Thermostat'+(bedrooms.length?' · Humidity from '+bedrooms.length+' bedroom'+(bedrooms.length===1?'':'s'):'')}
  ]
}
