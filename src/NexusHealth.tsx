import {Overnight,type Week} from './Overnight'
import {useEffect,useState} from 'react'
import './nexus-health.css'

type Notice={level:'urgent'|'attention'|'routine',message:string,started:number}
type Meter={count:number,mapped:boolean,value:number|null}
type HomeReport={
  history:{seen:number,connected:number,failed:number}
  rooms:{name:string,f:number|null,rh:number|null,paired:number|null,first:boolean,battery:number|null,minutes:number|null}[]
  spread?:number|null,leak?:{count:number,wet:number,unknown:number},power?:Meter,energy?:Meter
}
type Outlook={possibleGap?:number|null,next:number,rooms:{name:string,days:number,expected:number,low:number,high:number,estimate:number|null,pairs:number}[],
  heat:null|{calls:number,recoveries:number,typical:number|null,recovery:number|null}}
type Delivery={desktop:boolean,minimum:string,quiet:boolean,from:number,to:number,wait:number,deferred:number,last?:{accepted:number,requested:number}}
type Digest={changes?:{message:string,ended:number}[],last:{start:number,end:number,minutes:number,connected:number,known:number,called:number|null,min:number|null,max:number|null},delta:number|null,opened:number,resolved:number}
type Status={digest?:Digest,watch?:{at:number,issues:string[]}|null,outlook?:Outlook,notifications?:Delivery|null,home?:HomeReport,at:number,modelReady?:boolean,lastOK?:number,connected:boolean,quietUntil:number,
  voyager?:null|{gap?:{warm:string,cool:string,degrees:number},weekly?:Week|null,comparison?:{started:number,checked:number,checks:number,flagged:number},at:number,heartbeat:number,rooms:{unit:string,room:string,mean?:number,coverage:number,unknownMinutes:number}[],heat?:{starts?:number,longestMinutes?:number,callMinutes?:number,unknownMinutes:number}},
  patterns?:{at:number,days:number,items:{text:string,advice:string,dates:string[],total?:number}[]},
  counts?:{devices:number,entities:number,states:number,watched:number,batteries:number,detectors:number},
  review:string[],active:Notice[],resolved:{message:string,ended:number}[]}
const stamp=(at:number)=>new Date(at).toLocaleString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})

export function useHealth(){
  const [status,set]=useState<Status|null>()
  useEffect(()=>{
    let pending:AbortController|undefined
    async function check(){
      if(document.hidden)return
      pending?.abort()
      const controller=pending=new AbortController()
      const timeout=setTimeout(()=>controller.abort(),8000)
      try{
        const res=await fetch('/park-health',{headers:{'X-Park-View':'health'},signal:controller.signal})
        const value=await res.json()
        if(!res.ok||!value.at)throw Error()
        if(controller===pending)set(value)
      }catch{if(controller===pending)set(null)}
      finally{clearTimeout(timeout)}
    }
    check()
    const timer=setInterval(check,30000)
    document.addEventListener('visibilitychange',check)
    return ()=>{pending?.abort();pending=undefined;clearInterval(timer);document.removeEventListener('visibilitychange',check)}
  },[])
  const stale=status===null||!!status&&Date.now()-status.at>180000
  const quiet=!!status&&Date.now()<status.quietUntil
  const notices=status?.active.filter(a=>!quiet||a.level!=='routine')??[]
  const watchdog=status&&(!status.watch||Date.now()-status.watch.at>180000?'Independent check overdue':status.watch.issues[0])
  const headline=stale?'Nexus checks are overdue. Home status is unconfirmed.':notices[0]?.message||watchdog||undefined
  return {status,stale,quiet,headline}
}

export function NexusHealth({health}:{health:ReturnType<typeof useHealth>}){
  const {status:s,stale,quiet}=health
  if(!s)return <p role="status">{stale?'Nexus monitor unavailable.':'Checking home health…'}</p>
  const c=s.counts,n=s.notifications
  const checked=s.watch&&Date.now()-s.watch.at<=180000?s.watch:null
  return <div className="nexus-health">
    <div className="nexus-heading"><b>Home health</b><span>{stale?'Check overdue':!s.connected?'Connection lost':s.active.length?s.active.length+' active':!checked||checked.issues.length?'Check systems':'No active alerts'}</span></div>
    <small>{stale||!s.connected?'Last contact with Home Assistant':'Checked'} · {s.lastOK?stamp(s.lastOK):'Unconfirmed'}</small>
    {(stale||!s.connected)&&<p role="status">Device readings may be out of date.</p>}
    {s.active.map((a,i)=><div className={'nexus-alert '+a.level} key={i}>{a.message}<small>Since {stamp(a.started)}</small></div>)}
    {quiet&&<p>Routine notices stay here until {stamp(s.quietUntil)}. Higher priority alerts appear on the main screen.</p>}
    {s.voyager===null&&<p>Voyager history unavailable or delayed. Live checks continue.</p>}
    <details className="home-fold">
      <summary><b>Nexus systems</b><span>{!checked?'Check overdue':checked.issues.length?checked.issues.length+' to review':'Checks passed'}</span></summary>
      {checked?<><small>Independent check · {stamp(checked.at)}</small>
        {checked.issues.map(issue=><p className="nexus-alert attention" key={issue}>{issue}</p>)}
        <p>Checks the monitor, local history, Voyager collector and database, Home Assistant connection and model availability.</p>
      </>:<p>Independent status unavailable. Check the Mac when convenient.</p>}
    </details>
    {n===null&&<p>Check local notification preferences. Dashboard alerts remain active.</p>}
    {n&&<details className="home-fold">
      <summary><b>Local alerts</b><span>{stale?'Check overdue':!n.desktop?'Dashboard only':n.quiet?'Quiet hours':'Mac enabled'}</span></summary>
      <p>Dashboard alerts remain visible. {n.desktop&&<>Mac notifications use generic text. Minimum priority · {n.minimum}. Urgent alerts bypass quiet hours.</>}</p>
      {n.desktop&&<small>Quiet from {n.from}:00 to {n.to}:00 Eastern · Other alerts wait {n.wait} min · {n.deferred} waiting</small>}
      {n.last&&<small>Last Mac request · {stamp(n.last.requested)} · {n.last.accepted?'Submitted':'Failed'}</small>}
    </details>}
    <HomeIntelligence health={health}/>
    {!stale&&s.voyager?.weekly&&<Overnight week={s.voyager.weekly}/>}
    {s.voyager?.weekly===null&&<p>Overnight comparison unavailable.</p>}
    {s.voyager&&<details className="home-fold">
      <summary><b>Voyager · 24 hours</b><span>{stale?'Check overdue':stamp(s.voyager.at)}</span></summary>
      <p>Time-weighted averages during known intervals · Collector {stamp(s.voyager.heartbeat)}</p>
      {s.voyager.rooms.map(r=><div key={r.room+r.unit}>{r.room} · {r.mean==null?'No data':r.mean.toFixed(1)+r.unit+' · '+r.coverage+'% coverage'}</div>)}
      {s.voyager.heat&&<p>Heat demand · {s.voyager.heat.callMinutes??'—'} min called · {s.voyager.heat.unknownMinutes} min unknown</p>}
      {!!s.voyager.comparison?.checks&&<p>Recorder cross-check · {s.voyager.comparison.checks} checks · {s.voyager.comparison.flagged} with differences · Last checked {stamp(s.voyager.comparison.checked)}</p>}
    </details>}
    {s.patterns&&<details className="home-fold">
      <summary><b>Recurring patterns</b><span>{s.patterns.items.length?s.patterns.items.length+' to review':s.patterns.days<3?'Gathering history':'None yet'}</span></summary>
      <p>{s.patterns.days} Eastern {s.patterns.days===1?'date':'dates'} with readings in the last 14 days · Checked {stamp(s.patterns.at)}</p>
      {!s.patterns.items.length&&<p>Suggestions need at least three days of evidence. Room and heating comparisons need four hours of samples in the same six-hour period each day.</p>}
      <ul className="nexus-patterns">{s.patterns.items.map((item,i)=><li key={i}>
        <b>{item.text}</b> · {item.dates.length}{item.total?' of '+item.total+' comparable':''} days
        <small>{item.dates.map(d=>d.slice(5).replace('-','/')).join(', ')}</small>
        <p>{item.advice}</p>
      </li>)}</ul>
    </details>}
    {c&&<details className="home-fold"><summary><b>Monitor coverage</b><span>{c.devices} devices inventoried</span></summary>
      <p>{c.entities} registered entities · {c.states} current states</p>
      <p>{c.watched} availability checks · {c.batteries} battery readings</p>
      <p>{c.detectors?c.detectors+' alarm inputs':'No leak, smoke, gas or carbon monoxide sensors detected in Home Assistant.'}</p>
      <p>Local briefing model · {s.modelReady==null?'Unchecked':s.modelReady?'Installed and reachable':'Unavailable'}</p>
      <p>Checks run about once a minute while the Mac is awake and signed in.</p>
    </details>}
    {!!s.review.length&&<details className="home-fold"><summary><b>Already offline</b><span>{s.review.length} to review</span></summary>
      <p>These were unavailable when first seen. Monitoring starts when they report.</p>
      <ul>{s.review.map((name,i)=><li key={i}>{name}</li>)}</ul>
    </details>}
    {!!s.resolved.length&&<details className="home-fold"><summary><b>Recent recoveries</b><span>{s.resolved.length}</span></summary>
      {s.resolved.map((a,i)=><div className="nexus-alert" key={i}><small>Cleared {stamp(a.ended)}</small>{a.message}</div>)}
    </details>}
  </div>
}

function meter(m:Meter,unit:string){
  if(m.value!=null)return m.value.toLocaleString('en-US',{maximumFractionDigits:2})+' '+unit
  if(m.mapped)return 'Reading unavailable'
  return m.count?'Choose a meter':'No meter detected'
}

export function HomeIntelligence({health}:{health:ReturnType<typeof useHealth>}){
  const {status:s,stale}=health
  const h=s?.home
  if(!s||!h||stale)return <p>Home insights unavailable until the next check.</p>
  const {rooms,history,leak,power,energy,spread}=h
  const {heat,gap}=s.voyager&&Date.now()-s.voyager.heartbeat<180000?s.voyager:{}
  const first=rooms.find(r=>r.first)
  const label=!s.connected?'Offline':spread==null?'Limited data':spread+'°F apart'
  return <details className="home-fold home-insights">
    <summary><b>Home insights</b><span>{label}</span></summary>
    {!s.connected?<p>Home Assistant is unreachable. Live readings are unconfirmed.</p>:<>
      {gap&&<p className="room-gap">{gap.warm} read at least {gap.degrees}°F warmer than {gap.cool} for the past hour.</p>}
      <div className="room-readings">{rooms.map(r=><div key={r.name}>
        <b>{r.name}</b><strong>{r.f==null?'—':r.f.toFixed(1)+'°F'} · {r.rh==null?'—':r.rh+'%'}</strong>
        <small>{r.minutes==null?'Incomplete readings':'Both within '+r.minutes+' min'}{r.battery!=null?' · Battery '+r.battery+'%':''}</small>
        {r.paired!=null&&<small>Both readings in {r.paired} of {history.connected} connected minutes</small>}
      </div>)}</div>
      <dl>
        <dt>First floor</dt><dd>{first?.name??'Room unconfirmed'}</dd>
        {leak&&<><dt>Water leaks</dt><dd>{!leak.count?'No detectors found':leak.wet+' active · '+leak.unknown+' unknown of '+leak.count}</dd></>}
        {power&&<><dt>Power</dt><dd>{meter(power,'W')}</dd></>}
        {energy&&<><dt>Energy reading</dt><dd>{meter(energy,'kWh')}</dd></>}
      </dl>
    </>}
    {s.outlook&&s.outlook.next>Date.now()&&<Forecast value={s.outlook}/>}
    <b>Heat demand · Last 24 hours</b>
    {heat?.callMinutes!=null?<p>{heat.callMinutes} min requested · {heat.starts??'—'} observed starts · Longest observed call {heat.longestMinutes??'—'} min<br/>
      <small>{1440-heat.unknownMinutes} of 1,440 min known. Thermostat requests alone cannot confirm furnace runtime.</small></p>:<p>Thermostat history unavailable.</p>}
    <b>Monitor · Last 24 hours</b>
    <p>{history.connected} of {history.seen} sampled minutes connected · {history.failed} failed checks
      <small>{1440-history.seen} minutes without a sample · Checked {stamp(s.at)}</small></p>
  </details>
}

function Forecast({value}:{value:Outlook}){
  const {rooms,heat,next}=value
  const time=new Date(next).toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric'})
  return <div className="room-outlook">
    <b>Looking ahead · {time} Eastern</b>
    {value.possibleGap!=null&&<p className="room-gap">Rooms could be about {value.possibleGap}°F apart next hour.</p>}
    {rooms.map(r=><div key={r.name}>
      <span>{r.name}</span>
      <strong>{r.estimate==null?'History only':'About '+Math.round(r.estimate)+'°F'}</strong>
      <small>Typical {r.expected}°F · {r.low}–{r.high}°F over {r.days} days{r.estimate!=null?' · '+r.pairs+' paired hours':''}</small>
    </div>)}
    <small>{rooms.length?'Estimates use recent readings and the usual change at this hour. Weather and thermostat changes can shift them.':'Gathering three comparable days of hourly readings.'}</small>
    {heat&&<p>Past week · {heat.calls} complete heat calls{heat.typical!=null?' · Median '+heat.typical+' min':''}
      <small>{heat.recovery!=null?'Median time to near target · '+heat.recovery+' min over '+heat.recoveries+' recoveries':'Learning time to target · '+heat.recoveries+' of 5 qualifying recoveries'}</small></p>}
  </div>
}

export function NightDigest({health}:{health:ReturnType<typeof useHealth>}){
  const {status:s,stale}=health
  if(stale||!s?.digest)return <p>Overnight summary unavailable.</p>
  const {last,delta,opened,resolved}=s.digest
  return <div className="night-digest">
    <b>Last completed night</b>
    <small>{stamp(last.start)} – {stamp(last.end)} ET</small>
    <p>{last.called==null?'Heat demand unknown.':<>Heat requested for <b>{last.called} min</b>{delta!=null&&
      (delta===0?' · Same as the night before':' · '+Math.abs(delta)+' min '+(delta>0?'more':'less')+' than the night before')}.</>}
      {last.min!=null&&last.max!=null&&<> Thermostat readings ranged from {last.min} to {last.max}°F.</>}</p>
    <small>{last.known} of {last.minutes} minutes with known demand · {last.connected} connected</small>
    <p>Since {stamp(last.start)} · {opened} alerts opened · {resolved} resolved</p>
    {s.digest.changes?.map((item,i)=><small key={i}>Resolved {stamp(item.ended)} · {item.message}</small>)}
    {s.active.length>0&&<p className="nexus-alert attention">{s.active[0].message}</p>}
  </div>
}
