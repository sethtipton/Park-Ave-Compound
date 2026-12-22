import {existsSync, readFileSync} from 'node:fs'

export function loadSite(id = process.env.TWIN_SITE ?? 'park-ave', localRoot = '.local') {
  if (!/^[a-z0-9-]+$/.test(id)) throw Error('Invalid TWIN_SITE')
  const read = name => JSON.parse(readFileSync(`profiles/${id}/${name}.json`, 'utf8'))
  const {title, manualScenes = [], port, timeZone, model, views, solar, accentLights, fixtures, readings, source, variantPrefix} = read('site')
  const privateCalendar = `${localRoot}/${id}/scenes.json`
  const calendar = localRoot && existsSync(privateCalendar)
    ? JSON.parse(readFileSync(privateCalendar, 'utf8'))
    : read('scenes')
  // Apply the property's manual-only choices to both local and stock calendars.
  for(const entry of calendar)if(manualScenes.includes(entry.name))entry.manualOnly=true
  const glb = /^[a-z0-9_-]+\.glb$/
  if (!glb.test(model) || !Object.keys(views).length ||
      calendar.some(entry => entry.asset && !glb.test(entry.asset))) throw Error('Check site model, views and scene filenames')
  new Intl.DateTimeFormat('en', {timeZone})
  return {
    // Only this subset is embedded in the browser.
    display: {id, title, timeZone, model, views, solar, accentLights, fixtures, calendar, readingsLabel: readings?.label ?? null},
    port, source, variantPrefix, readings, assets: 'public/' + id
  }
}
