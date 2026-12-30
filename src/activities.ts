// Order matters. Prefer a specific activity over a location or school affiliation.
const matches:[string,RegExp][]=[
  ['Gymnastics',/\b(gymnastics?|gymnasts?|tumbling)\b/i],
  ['Birthday',/\b(birthdays?|bday)\b/i],
  ['Pickup',/\b(pick[ -]?up|drop[ -]?off|carpool)\b/i],
  ['Call',/\b(call|phone|facetime|zoom)\b/i],
  ['Appointment',/\b(dentist|dental|doctor|check[ -]?up|medical|therapy|appointment|pediatrician)\b/i],
  ['Library',/\b(library|reading|books?|story ?time)\b/i],
  ['Meal',/\b(dinner|lunch|breakfast|brunch|meal|supper)\b/i],
  ['Music',/\b(music|piano|concert|choir|singing|recital)\b/i],
  ['Party',/\b(party|celebration|festival|wedding)\b/i],
  ['Sports',/\b(soccer|game|sports?|swim(ming)?|dance|practice|gym|baseball|basketball|tennis)\b/i],
  ['School',/\b(school|class|pto|pta|teacher|kindergarten|preschool|recess)\b/i],
  ['Work',/\b(meeting|work|office|interview|standup|conference)\b/i],
  ['Travel',/\b(trip|travel|flight|airport|vacation)\b/i],
  ['Home',/\b(home|house|chores)\b/i]
]
export const categories=[...matches.map(([key])=>key),'Notice','Event']
export function activity(title:string,notice=false){
  return matches.find(([,rule])=>rule.test(title))?.[0]??(notice?'Notice':'Event')
}
// Keep calendar titles out of browser storage. This is a local lookup key only.
function key(name:string,title:string){
  let id=0
  for(const c of (name+'\n'+title).trim().toLowerCase())id=(Math.imul(id,31)+c.charCodeAt(0))|0
  return 'park-ave.activity.'+id
}
export function preference(name:string,title:string){
  try{
    const value=localStorage.getItem(key(name,title))
    if(value&&categories.includes(value))return value
  }catch{}
  return ''
}
export function remember(name:string,title:string,value:string){
  try{
    if(value)localStorage.setItem(key(name,title),value)
    else localStorage.removeItem(key(name,title))
    return true
  }catch{return false}
}
const eastern={timeZone:'America/New_York'}
export const localDay=new Intl.DateTimeFormat('sv-SE',eastern)
const hour=new Intl.DateTimeFormat('en-GB',{...eastern,hour:'numeric',hourCycle:'h23'})
export function friendlyTime(start:number,now:number){
  const minutes=Math.ceil((start-now)/60000)
  if(minutes<=0)return 'Now'
  if(minutes<=60)return 'In '+minutes+' min'
  if(localDay.format(start)!==localDay.format(now))return ''
  const h=+hour.format(start)
  return h<12?'This morning':h<17?'This afternoon':'This evening'
}
