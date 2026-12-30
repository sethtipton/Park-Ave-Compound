// A household preference. Never send these observations to the alarm pipeline.
export const preferred=[40,50]
export function humidityBand(rh){
  if(!Number.isFinite(rh)||rh<0||rh>100)return
  return rh<preferred[0]?'below':rh>preferred[1]?'above':'within'
}
export function comfort(rooms){
  const advice=[]
  for(const side of ['below','above']){
    const names=rooms.filter(r=>humidityBand(r.rh)===side).map(r=>r.name)
    if(names.length)advice.push({names,side,tip:side==='below'?
      'If it stays dry, check the humidifier setting and look for condensation before adding moisture.':
      'If it stays humid, check for sources of moisture and use the exhaust fan during cooking or showers.'})
  }
  return {preferred,advice}
}
