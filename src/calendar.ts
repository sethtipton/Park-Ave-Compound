import entries from './scenes.json' with {type:'json'}

type Entry = {
  name: string, priority: string, asset?: string, start?: string, end?: string,
  rule?: string, date?: string | null, daysBefore?: number
}
export const available = entries.filter(entry => entry.asset)
const eastern = new Intl.DateTimeFormat('sv-SE', {
  timeZone:'America/New_York', year:'numeric', month:'2-digit', day:'2-digit'
})
export const today = (now = new Date()) => eastern.format(now)
const day = 86400000

export function nextMidnight(iso: string) {
  // New York midnight falls at 04:00 or 05:00 UTC. Check the new day's offset.
  const early = Date.parse(iso) + day + 4 * 3600000
  return today(new Date(early)) === iso ? early + 3600000 : early
}

export function matches(entry: Entry, iso: string) {
  const year = Number(iso.slice(0,4))
  const date = Date.parse(iso)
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

export function resolveScene(mode: string, iso: string, calendar: Entry[] = entries) {
  if (mode === 'Original') return
  if (mode !== 'Automatic') return calendar.find(e => e.asset && e.name === mode)
  for (const priority of ['personal','holiday','season']) {
    const active = calendar.find(e => e.asset && e.priority === priority && matches(e,iso))
    if (active) return active
  }
}
