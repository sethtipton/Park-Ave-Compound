// The only upstream requests are authentication, one filtered subscription and heartbeats.
export function fixtureRow({label,fixture},current,status){
  const state=status==='Live'?current?.s:null
  const attrs=current?.a??{}
  const on=state==='on'
  const rgb=attrs.rgb_color
  const row={label,fixture,value:on?'On':state==='off'?'Off':'Unavailable',
    level:on?Math.min(255,Math.max(0,attrs.brightness??255))/255:0}
  if(on&&Array.isArray(rgb)&&rgb.length===3&&rgb.every(n=>Number.isFinite(n)&&n>=0&&n<=255))row.rgb=rgb
  return row
}
export function feed({url,token,sensors}, publish, Socket=WebSocket) {
  const states=new Map()
  let socket, timer, watchdog, heartbeat, stopped=false, delay=1000
  function send(status){
    const rows=sensors.map(({label,id,fixture})=>{
      const current=states.get(id)
      if(fixture)return fixtureRow({label,fixture},current,status)
      const weather=id.startsWith('weather.')
      const attrs=current?.a ?? {}
      const unit=weather ? attrs.temperature_unit : attrs.unit_of_measurement
      const state=current?.s
      const value=weather ? attrs.temperature : state
      if(status!=='Live') return {label,value:'—'}
      if(!current || state==='unavailable') return {label,value:'Unavailable'}
      if(state==='unknown'||value==null||value==='') return {label,value:'Unknown'}
      return {label,value:String(value),unit:typeof unit==='string'?unit:''}
    })
    const weather=status==='Live' ? sensors.filter(s=>s.id.startsWith('weather.'))
      .map(s=>observation(states.get(s.id))).find(Boolean) : undefined
    publish(weather?{status,rows,weather}:{status,rows})
  }
  function apply(event){
    for(const {id} of sensors){
      if(event.a?.[id]) states.set(id,event.a[id])
      const change=event.c?.[id], current=states.get(id)
      if(change && current){
        const plus=change['+'] ?? {}
        if('s' in plus) current.s=plus.s
        current.a={...current.a,...plus.a}
        for(const attr of change['-']?.a ?? []) delete current.a[attr]
      }
      if(event.r?.includes(id)) states.delete(id)
    }
    delay=1000
    send('Live')
  }
  function connect(){
    send('Connecting')
    const ws=socket=new Socket(url)
    let next=2
    const arm=()=>{clearTimeout(watchdog);watchdog=setTimeout(()=>ws.close(),35000)}
    arm()
    ws.onmessage=({data})=>{
      if(stopped) return
      const message=JSON.parse(data)
      if(message.type==='auth_required') ws.send(JSON.stringify({type:'auth',access_token:token}))
      if(message.type==='auth_ok'){
        ws.send(JSON.stringify({id:1,type:'subscribe_entities',entity_ids:sensors.map(x=>x.id)}))
        heartbeat=setInterval(()=>{if(ws.readyState===1)ws.send(JSON.stringify({type:'ping',id:next++}))},20000)
      }
      if(message.type==='auth_invalid'||(message.type==='result'&&!message.success)){
        stopped=true
        send(message.type==='auth_invalid'?'Token rejected':'Subscription rejected')
        ws.close()
      }
      if(message.type==='pong') arm()
      if(message.type==='event'&&message.id===1){arm();apply(message.event)}
    }
    ws.onerror=()=>ws.close()
    ws.onclose=()=>{
      clearInterval(heartbeat);clearTimeout(watchdog);states.clear()
      if(stopped)return
      send('Disconnected')
      timer=setTimeout(connect,delay)
      delay=Math.min(30000,delay*2)
    }
  }
  if(!url || !token || !sensors.length) send('Not configured')
  else connect()
  return ()=>{stopped=true;clearTimeout(timer);clearInterval(heartbeat);clearTimeout(watchdog);socket?.close()}
}

const conditions=new Set(('clear-night cloudy fog hail lightning lightning-rainy partlycloudy pouring rainy snowy snowy-rainy sunny windy windy-variant exceptional').split(' '))
const toMph=new Map([['mph',1],['km/h',1/1.609344],['m/s',2.236936],['kn',1.150779],['knots',1.150779],['ft/s',.681818]])
const compass='N NNE NE ENE E ESE SE SSE S SSW SW WSW W WNW NW NNW'.split(' ')

// Strict allowlist for the existing weather entity. Keep the source and other attributes private.
export function observation(current){
  if(!conditions.has(current?.s))return
  const {wind_speed,wind_speed_unit,wind_bearing,cloud_coverage}=current.a??{}
  const result={condition:current.s}
  const scale=toMph.get(wind_speed_unit)
  if(scale&&Number.isFinite(wind_speed)&&wind_speed>=0&&wind_speed<1000)result.wind=wind_speed*scale
  const bearing=typeof wind_bearing==='string'?compass.indexOf(wind_bearing.toUpperCase())*22.5:wind_bearing
  if(Number.isFinite(bearing)&&bearing>=0&&bearing<=360)result.direction=bearing%360
  if(Number.isFinite(cloud_coverage)&&cloud_coverage>=0&&cloud_coverage<=100)result.cloud=cloud_coverage
  return result
}
