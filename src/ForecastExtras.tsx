import type {Hour} from './activityWeather'
import {Picture} from './Illustrations'
import {outfit} from './outfit'
export function Wear({hours}:{hours:Hour[]}){
 const pieces=outfit(hours)
 if(!pieces.length)return null
 return <div className="outfit">{pieces.map(piece=><span key={piece}>
    <Picture kind={piece==='Rain gear'?'Rain':piece==='Warm boots'?'Shoes':/coat|jacket/i.test(piece)?'Coat':'Clothes'}/>{piece}
 </span>)}</div>
}
export function Chance({rows,start,end,left,right,base,height}:{rows:Hour[],start:number,end:number,left:number,right:number,base:number,height:number}){
 // A separate baseline keeps probabilities independent from temperature.
 const range=end-start
 if(range<=0)return null
 return <g className="rain-chance" fill="var(--park-rain)" opacity=".52">
  {rows.map(({at,precipPct:p})=>{
   if(p==null||p<=0||p>100||at<start||at>end)return null
   const w=Math.min(20,(right-left)*3600000/range*.74),h=height*p/100
   return <rect key={at} x={left+(right-left)*(at-start)/range-w/2} y={base-h} width={w} height={h} rx="1.5"/>
  })}
 </g>
}
export function chanceText(rows:Hour[]){
 const values=rows.flatMap(h=>h.precipPct==null?[]:[h.precipPct])
 return values.length?'Precipitation chance · '+Math.round(Math.max(...values))+'% peak':''
}
