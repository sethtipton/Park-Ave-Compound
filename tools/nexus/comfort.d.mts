export const preferred:readonly [number,number]
export function humidityBand(rh?:number|null):'below'|'above'|'within'|undefined
export function comfort(rooms:{name:string,rh?:number|null}[]):{preferred:typeof preferred,advice:{names:string[],side:string,tip:string}[]}
