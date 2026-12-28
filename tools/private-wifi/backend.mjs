// Private application handlers only. OAuth setup and development tools stay on the Mac.
import {media} from '../media.mjs'
import {localWeather} from '../local-weather.mjs'
import {health} from '../nexus/status.mjs'
import {personalProfiles} from '../personal-profiles.mjs'
import {thermostatConfig} from '../thermostats.mjs'
import {roomConfig,roomHistory} from '../room-history.mjs'
import {googleCalendar,calendarReader,familyView} from '../google-calendar.mjs'
import {briefing,dayBriefing} from '../briefing.mjs'
import {connect,localConfig} from '../readings.mjs'
import {readFileSync} from 'node:fs'

export function routes(){
  const {display,readings}=JSON.parse(readFileSync('site-private.json'))
  const config=localConfig(display,readings)
  const rooms=roomConfig(),thermostats=thermostatConfig()
  const players=media(config)
  const {handle,read}=connect({...config,discoverMedia:players.discover,hourly:true,includeSun:true,rooms,thermostats})
  const calendar=calendarReader()
  const profiles=personalProfiles()
  return new Map([
    ['/readings',handle],['/park-weather',localWeather],['/park-health',health],
    ['/park-calendar',googleCalendar(calendar)],['/park-media',players],
    ['/park-history',roomHistory(config,rooms,thermostats[0])],
    ['/park-briefing',briefing(read,fetch,Date.now,()=>calendar(familyView))],
    ['/park-day',dayBriefing(read,calendar,fetch,Date.now,profiles.get)]
  ])
}
