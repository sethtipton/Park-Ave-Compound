import {ohioDaylight,type Solar} from './sun'
import {useState} from 'react'
import {lunar,phaseNames} from './lunar'
import {localDay} from './activities'
import facts from './dateFacts.json'
import discoveries from './discoveries.json'
import riddles from './riddles.json'

const stories=[
 'The Moon is between us and the Sun. Its sunny side faces away from Earth.',
 'A sliver of light appears on the right. Waxing means the bright part is growing.',
 'The Moon has made a quarter of its trip around Earth. Half of its face looks bright.',
 'Gibbous means more than half looks bright. A little more lights up each night.',
 'The side facing us is sunlit. Look for the darker plains that make the Moon look like a face.',
 'The light begins to shrink from the right. Waning means the bright part is getting smaller.',
 'The Moon is three quarters of the way around Earth. Look for the bright left half in the morning.',
 'A thin sliver glows on the left before sunrise. Soon the cycle starts again.'
]
function Disk({position}:{position:number}){
 const right=position<=.5
 const cos=Math.cos(2*Math.PI*position)
 const radius=Math.max(.001,Math.abs(cos)*20)
 return <svg viewBox="0 0 48 48" aria-hidden className="lunar-disk">
   <circle cx="24" cy="24" r="20" fill="var(--moon-night)" stroke="var(--moon-light)"/>
   <path fill="var(--moon-light)" d={`M24 4a20 20 0 0 ${right?1:0} 0 40a${radius} 20 0 0 ${right===(cos<0)?1:0} 0-40`}/>
   <g fill="var(--moon-night)" opacity=".15"><circle cx="16" cy="16" r="5"/><circle cx="31" cy="20" r="7"/><circle cx="21" cy="34" r="4"/></g>
 </svg>
}
export function Moon({now}:{now:number}){return <Disk position={lunar(now)?.position??.25}/>}

const zone='America/New_York'
const full=new Intl.DateTimeFormat('en-US',{timeZone:zone,weekday:'long',day:'numeric',month:'long',year:'numeric'})
const short=new Intl.DateTimeFormat('en-US',{timeZone:zone,month:'long',day:'numeric',hour:'numeric',minute:'2-digit'})
export function Almanac({now,site}:{now:number,site?:Solar}){
 const date=localDay.format(now),year=date.slice(0,4)
 const number=1+(Date.parse(date)-Date.parse(year+'-01-01'))/86400000
 const days=1+(Date.parse(year+'-12-31')-Date.parse(year+'-01-01'))/86400000
 const moon=lunar(now)
 const [picked,pick]=useState<number>()
 const index=picked??moon?.index??0
 const [yearThen,story,topic]=facts[date.slice(5) as keyof typeof facts]
 const [title,discovery]=discoveries[topic as keyof typeof discoveries]
 const [question,answer]=riddles[(Date.parse(date)/86400000)%riddles.length]
 const daylight=site?ohioDaylight(date,site):null
 const ago=new Date(Date.parse(date)-7*86400000).toISOString().slice(0,10)
 const difference=site&&daylight?daylight-ohioDaylight(ago,site):0
 return <div className="almanac">
   <div className="moon-sky">
     <Disk position={picked==null&&moon?moon.position:index/8}/>
     <div><small>{picked==null&&moon?'Today · About '+moon.lit+'% lit':'Explore the cycle'}</small>
       <h3>{phaseNames[index]}</h3>{stories[index]}
     </div>
   </div>
   <div className="moon-strip" aria-label="Explore eight lunar phases">
     {phaseNames.map((name,i)=><button key={name} aria-label={name} aria-pressed={i===index} onClick={()=>pick(i)}>
       <Disk position={i/8}/>{name}</button>)}
   </div>
   {moon&&<button className="moon-reset" onClick={()=>pick(undefined)}>{picked!=null?'Back to today · ':''}Next phase · {moon.nextName}, {short.format(moon.next)} Eastern</button>}
   <div className="date-pages">
     <article><b>On this day</b><h3>{yearThen}</h3>{story}</article>
     <article><b>Inventions and discoveries</b><h3>{title}</h3>{discovery}</article>
     <article className="day-riddle">
       <b>Riddle of the day</b>
       <h3>Can you guess?</h3>
       {question}
       <details key={date} onToggle={e=>{
           if(e.currentTarget.open)e.currentTarget.scrollIntoView({block:'nearest'})
         }}>
         <summary><span>Show answer</span><span>Hide answer</span></summary>
         <strong>{answer}</strong>
       </details>
     </article>
     <article><b>{full.format(now)}</b><h3>Day {number} of {days}</h3>
       <div className="year-line">{Array.from({length:12},(_,i)=><i key={i} data-passed={i<+date.slice(5,7)}/>)}</div>
       {daylight!=null&&<p>About {Math.floor(daylight/60)} hours and {daylight%60} minutes of daylight here in Kent. {difference?'That’s about '+Math.abs(difference)+' minute'+(Math.abs(difference)===1?'':'s')+(difference>0?' more':' less')+' than a week ago.':'Almost the same as a week ago.'}</p>}
       {days===366?'It’s a leap year, with an extra day in February.':'This year has 52 whole weeks and one extra day.'}
     </article>
   </div>
   <small>Moon times from the U.S. Naval Observatory. History from Nobel Prize records, shuttle missions, NASA eclipse tables and music history. Space dates use universal time.</small>
 </div>
}
