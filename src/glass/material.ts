export const engines=['CSS','SVG','WebGL'] as const
export type Engine=typeof engines[number]
export const qualities=['Auto','Low','Medium','High','Ultra'] as const
export const defaults={engine:'CSS' as Engine,quality:'Auto' as typeof qualities[number],enabled:true,
  tint:'#0c2832',opacity:68,blur:16,saturation:135,thickness:15,curve:55,strength:13,index:1.46,dispersion:1.2,
  fresnel:42,shine:48,direction:145,edge:42,border:1,radius:26,shadow:26,softness:28,distortion:10,
  duration:240,stiffness:180,damping:21,deform:3,pointer:true,elasticity:40,morph:6,reduced:false,
  resolution:1,fps:60,adaptive:true}
export type Material=typeof defaults
export const key='447.glass.v1'
export function validate(input:unknown):Material{
  if(!input||typeof input!=='object'||!('engine' in input)||!('quality' in input))throw Error()
  const m={...defaults}
  for(const k of Object.keys(m) as (keyof Material)[]){
    if(!(k in input))continue
    const v=(input as Material)[k]
    if(typeof v!==typeof m[k]||typeof v==='number'&&(!Number.isFinite(v)||v<0||v>1000))throw Error()
    Object.assign(m,{[k]:v})
  }
  if(!engines.includes(m.engine)||!qualities.includes(m.quality)||!/^#[\da-f]{6}$/i.test(m.tint)||m.resolution<.25||m.resolution>2||m.fps<10||m.fps>120||m.opacity>100||m.index<1||m.index>2||m.blur>36||m.border>4||m.softness>65||m.stiffness<1)throw Error()
  return m
}
export function load(){
  try{return validate(JSON.parse(localStorage.getItem(key)??'null'))}catch{return defaults}
}
export const capability={
  blur:CSS.supports('backdrop-filter','blur(2px)')||CSS.supports('-webkit-backdrop-filter','blur(2px)'),
  svg:CSS.supports('backdrop-filter','url(#g)')&&'SVGFEDisplacementMapElement' in window&&/Chrome|Chromium/.test(navigator.userAgent),
  gpu:'gpu' in navigator,
  webgl:false,renderer:'Unavailable'
}
export function preset(q:Material['quality']):Material{
  const base={...defaults,quality:q}
  if(q==='Low')return {...base,blur:5,deform:0,morph:0,dispersion:0,pointer:false,fps:30,resolution:.6}
  if(q==='Medium')return {...base,engine:'SVG',blur:9,deform:1,morph:0,dispersion:0,pointer:false,resolution:.75}
  if(q==='High')return {...base,engine:'WebGL',morph:0}
  if(q==='Ultra')return {...base,engine:'WebGL',resolution:1.5,dispersion:2,morph:9}
  return base
}
