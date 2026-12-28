type Source={person:string|null,label:string}
type Event={title:string,location?:string,start:string,end:string,allDay:boolean,sources:number[],free?:boolean,copies?:Record<number,{free?:boolean}>}
type Forecast={peakPrecipPct?:number,lowF?:number,partial?:boolean}
const date=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',month:'short',day:'numeric'})
const time=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'})
export const milestone=/\b(birthday|anniversary|wedding|graduation|recital|concert|performance|tournament|championship|flight|trip|vacation|holiday|christmas|thanksgiving|new year|no school|school closed|first day|last day|deadline|exam|surgery|[a-z]+ break)\b/i
function busy(e:Event,i:number){return !(e.copies?.[i]?.free??e.free)}
function common(a:Event,b:Event,s:Source[]){
  return a.sources.filter(i=>busy(a,i)&&b.sources.some(j=>busy(b,j)&&(i===j||!!s[i].person&&s[i].person===s[j].person)))
}
export function overlapsBusy(a:Event,b:Event,s:Source[]){
  return a!==b&&!a.allDay&&!b.allDay&&Date.parse(a.start)<Date.parse(b.end)&&Date.parse(b.start)<Date.parse(a.end)&&common(a,b,s).length>0
}
const start=(e:Event)=>Date.parse(e.allDay?e.start+'T12:00Z':e.start)
function stamp(e:Event){
  return date.format(start(e))+(e.allDay?'':' · '+time.format(start(e)))
}
function prepare(title:string){
  if(/\b(birthday|anniversary|wedding)\b/i.test(title))return 'Consider a card or a message ahead of time.'
  if(/\b(no school|school closed|[a-z]+ break)\b/i.test(title))return 'Check whether the usual daytime plans need to change.'
  if(/\b(trip|flight|vacation)\b/i.test(title))return 'Review the itinerary and check what needs packing.'
  if(/\b(game|practice|tournament|recital|performance|lesson|concert)\b/i.test(title))return 'Check the arrival time and set out anything you need.'
  if(/\b(exam|deadline|presentation)\b/i.test(title))return 'Set aside a little time to review materials beforehand.'
  if(/\b(dentist|appointment|checkup|surgery)\b/i.test(title))return 'Check the location and any instructions ahead of time.'
  return ''
}
export function planWeek<T extends Event>(events:T[],sources:Source[],today:string,now:number,forecast:(e:T)=>Forecast|undefined){
  const pending=events.filter(e=>e.allDay?e.end>today:Date.parse(e.end)>now).sort((a,b)=>start(a)-start(b))
  const timed=pending.filter(e=>!e.allDay)
  const conflicts:string[]=[],prep:string[]=[],milestones:string[]=[]
  const people=(indices:number[])=>[...new Set(indices.map(i=>sources[i].person||sources[i].label))].join(', ')
  for(const [i,a] of timed.entries()){
    for(let j=i+1;j<timed.length;j++){
      const b=timed[j],gap=(start(b)-Date.parse(a.end))/60000
      if(gap>=30)break
      const ids=common(a,b,sources)
      if(!ids.length){
        const owners=(e:T)=>e.sources.filter(k=>sources[k].person&&busy(e,k))
        const first=owners(a),second=owners(b)
        const place=(e:T)=>e.location?.trim().toLowerCase()
        if(first.length&&second.length&&gap<0&&start(b)>now&&start(b)-start(a)<1800000&&
          place(a)&&place(b)&&place(a)!==place(b)&&!/(https?:|zoom|online|virtual|teams meeting)/i.test(a.location+' '+b.location)){
          prep.push(people(first)+' · '+stamp(a)+' '+a.title+' and '+people(second)+' · '+stamp(b)+' '+b.title+
            ' have different locations. Check travel plans if needed.')
        }
        continue
      }
      const detail=people(ids)+' · '+stamp(a)+' '+a.title+' → '+stamp(b)+' '+b.title
      if(overlapsBusy(a,b,sources))conflicts.push(detail)
      else if(gap>=0&&start(b)>now)prep.push(detail+' · '+(gap===0?'Back to back':Math.floor(gap)+' min between plans'))
    }
  }
  for(const e of pending){
    const label=stamp(e)+' · '+people(e.sources)+' · '+e.title
    if(milestone.test(e.title))milestones.push(label)
    if(e.allDay?e.start<=today:start(e)<=now)continue
    const f=forecast(e)
    const advice=f&&!f.partial&&(f.peakPrecipPct??0)>=50?
      f.peakPrecipPct+'% chance of precipitation at home. Consider rain gear if heading out.':
      f&&!f.partial&&f.lowF!=null&&f.lowF<=35?'Forecast low of '+f.lowF+'°F at home during this activity. Consider a warm layer.':prepare(e.title)
    if(advice)prep.push(label+' — '+advice)
  }
  return {conflicts,prep,milestones}
}

type Cue={kind:string,detail:string}
const physical=(s?:string)=>s&&!/https?:|zoom|online|virtual|teams meeting/i.test(s)?s.trim().toLowerCase():''
// Caller supplies only the selected copies. No background calendar fetch or stored agenda.
export function dailyPlan<T extends Event>(events:T[],sources:Source[],days:string[],now:number,forecast:(e:T)=>Forecast|undefined){
  const cues:Cue[]=[]
  const tomorrow=Date.parse(days[1]),until=Date.parse(days[2])
  if(!(Date.parse(days[0])<=now&&now<tomorrow&&tomorrow<until))return cues
  const names=(ids:number[])=>[...new Set(ids.map(i=>sources[i].person||sources[i].label))].join(', ')
  const who=(e:T)=>names(e.sources)
  const timed=events.filter(e=>!e.allDay&&Date.parse(e.end)>now&&start(e)<until).sort((a,b)=>start(a)-start(b))
  const next=timed.find(e=>start(e)>=now&&e.sources.some(i=>busy(e,i)))
  if(next){
    const mins=Math.ceil((start(next)-now)/60000)
    cues.push({kind:start(next)>=tomorrow?'Tomorrow':mins===0?'Now':mins<=60?'In '+mins+' min':'Next',
      detail:time.format(start(next))+' · '+who(next)+' · '+next.title})
  }
  const overlaps:Cue[]=[],changes:Cue[]=[],prep:Cue[]=[]
  for(const [i,a] of timed.entries()){
    for(const b of timed.slice(i+1)){
      const gap=(start(b)-Date.parse(a.end))/60000
      if(gap>=30)break
      const ids=common(a,b,sources)
      if(!ids.length)continue
      const prefix=(start(b)>=tomorrow?'Tomorrow':'Today')+' · '+names(ids)+' · '+a.title+' → '+b.title
      if(gap<0){
        const end=Math.min(Date.parse(a.end),Date.parse(b.end))
        if(end>start(b))overlaps.push({kind:'Overlap',detail:prefix+' · '+time.format(start(b))+'–'+time.format(end)})
      }else if(start(b)>now){
        const x=physical(a.location),y=physical(b.location)
        changes.push({kind:gap<1?'Back to back':Math.floor(gap)+' min gap',detail:prefix+
          ' · '+time.format(start(b))+(x&&y&&x!==y?' · Check travel time between locations.':'')})
      }
    }
  }
  for(const e of events){
    const later=e.allDay?e.start===days[1].slice(0,10):start(e)>=tomorrow&&start(e)<until
    if(e.allDay&&e.start<=days[0].slice(0,10)&&e.end>days[0].slice(0,10)&&/\b(no school|school closed|early dismissal|late start)\b/i.test(e.title)){
      prep.unshift({kind:'Today',detail:who(e)+' · '+e.title+' · Check any changes to the usual schedule.'})
      continue
    }
    if(!later&&(e.allDay||start(e)<=now||start(e)>=tomorrow))continue
    const advice=prepare(e.title),w=forecast(e)
    const weather=!w||w.partial?'':(w.peakPrecipPct??0)>=50?
      'Precipitation possible near home. Check rain gear.':(w.lowF??100)<=35?'Consider a warm layer near home.':''
    if(weather||later&&advice)prep.push({kind:later?'For tomorrow':'Before leaving',
      detail:who(e)+' · '+e.title+(e.allDay?'':' · '+time.format(start(e)))+' · '+[later?advice:'',weather].filter(Boolean).join(' ')})
  }
  const seen=new Set<string>()
  return [...cues,...overlaps,...changes,...prep].filter(c=>!seen.has(c.detail)&&seen.add(c.detail))
}
