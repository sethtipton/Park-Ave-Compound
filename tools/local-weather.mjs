// Public Kent grid and nearby Akron Fulton station. No household data in requests.
const urls=[
 'https://api.open-meteo.com/v1/forecast?latitude=41.15&longitude=-81.36&current=temperature_2m,relative_humidity_2m,wind_speed_10m&temperature_unit=fahrenheit&wind_speed_unit=mph',
 'https://api.weather.gov/stations/KAKR/observations/latest'
]
export function reading(data,index,now=Date.now()){
 const p=data.properties,c=data.current
 const at=Date.parse(index?p.timestamp:c.time+'Z')
 if(!Number.isFinite(at)||now-at>5400000||at-now>900000)return
 const temp=index?(Number.isFinite(p.temperature?.value)&&p.temperature.unitCode.endsWith('degC')?p.temperature.value*1.8+32:undefined):c.temperature_2m
 const wind=index?(Number.isFinite(p.windSpeed?.value)&&p.windSpeed.unitCode.endsWith('km_h-1')?p.windSpeed.value/1.609344:undefined):c.wind_speed_10m
 const humidity=index?p.relativeHumidity?.value:c.relative_humidity_2m
 if(!Number.isFinite(temp)||temp< -100||temp>150)return
 return {name:index?'NWS · KAKR':'Open-Meteo',at,temp,wind,humidity}
}
let cache
export async function localWeather(req,res){
 if(req.method!=='GET'||req.headers.host!=='127.0.0.1:4478')return res.writeHead(403).end()
 if(!cache||Date.now()-cache.at>600000){
   cache={at:Date.now(),value:Promise.all(urls.map(async(url,i)=>{
     try{
       const r=await fetch(url,{headers:{'User-Agent':'ParkAveWeather/1.0 (private home display)'},signal:AbortSignal.timeout(7000)})
       if(r.ok)return reading(await r.json(),i)
     }catch{}
   }))}
 }
 res.setHeader('Content-Type','application/json')
 res.end(JSON.stringify((await cache.value).filter(Boolean)))
}
