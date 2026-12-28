export type Entry = {
  name: string, priority: string, asset?: string, start?: string, end?: string,
  design?: "garden" | "heritage", person?: string, age?: number, colors?: string[], collection?: string,
  manualOnly?: boolean, rule?: string, date?: string | null, daysBefore?: number
}
const day = 86400000

export function siteClock(timeZone: string) {
  const formatter = new Intl.DateTimeFormat('sv-SE', {
    timeZone, year:'numeric', month:'2-digit', day:'2-digit'
  })
  const today = (now = new Date()) => formatter.format(now)
  function nextMidnight(iso: string) {
    // Find the first millisecond of the next local date, including DST changes.
    let low = Date.parse(iso)
    let high = low + 2 * day
    while (high - low > 1) {
      const mid = Math.floor((low + high) / 2)
      if (today(new Date(mid)) <= iso) low = mid
      else high = mid
    }
    return high
  }
  return {today,nextMidnight}
}

export function matches(entry: Entry, iso: string) {
  const year = Number(iso.slice(0,4))
  const date = Date.parse(iso)
  if(entry.rule==='memorialDay')return iso.slice(5,7)==='05'&&Number(iso.slice(8))>=25&&new Date(date).getUTCDay()===1
  if(entry.rule==='easter'){
    // Gregorian Easter (Meeus/Jones/Butcher)
    const a=year%19,b=Math.floor(year/100),c=year%100,f=Math.floor((b+8)/25)
    const h=(19*a+b-Math.floor(b/4)-Math.floor((b-f+1)/3)+15)%30
    const l=(32+2*(b%4)+2*Math.floor(c/4)-h-c%4)%7
    const n=h+l-7*Math.floor((a+11*h+22*l)/451)+114
    return date===Date.UTC(year,Math.floor(n/31)-1,n%31+1)
  }
  if (entry.rule === 'thanksgivingWeek') {
    const nov22 = new Date(Date.UTC(year,10,22))
    const thursday = nov22.getTime() + (4 - nov22.getUTCDay() + 7) % 7 * day
    return date >= thursday - 3 * day && date <= thursday + 3 * day
  }
  if (entry.date) {
    return [year, year+1].some(y => {
      const event = new Date(y + '-' + entry.date)
      const gap = (event.getTime() - date) / day
      return gap >= 0 && gap <= (entry.daysBefore ?? 0) && event.toISOString().slice(5,10) === entry.date
    })
  }
  const {start, end} = entry
  if (!start || !end) return false
  const md = iso.slice(5)
  return start <= end ? md >= start && md <= end : md >= start || md <= end
}

export function resolveScene(mode: string, iso: string, calendar: Entry[]) {
  if (mode === 'Original') return
  if (mode !== 'Automatic') return calendar.find(e => e.asset && e.name === mode)
  for (const priority of ['personal','holiday','season']) {
    const active = calendar.find(e => e.asset && !e.manualOnly && e.priority === priority && matches(e,iso))
    if (active) return active
  }
}
