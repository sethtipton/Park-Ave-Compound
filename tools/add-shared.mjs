import {readFileSync,renameSync,writeFileSync,existsSync} from 'node:fs'
import {homedir} from 'node:os'
import {createInterface} from 'node:readline/promises'
import {calendarClient,calendarSelection} from './google-auth.mjs'
import {schedule} from './google-calendar.mjs'
const file=homedir()+'/.config/park-ave-digital-twin/shared-calendars.json'
const ask=createInterface({input:process.stdin,output:process.stdout})
try{
 const rows=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):[]
 const label=(await ask.question('Shared calendar name: ')).trim()
 const address=(await ask.question('Google Calendar link, calendar ID or public HTTPS iCal feed: ')).trim()
 const google=address.startsWith('https://calendar.google.com/calendar/embed')?new URL(address).searchParams.get('src'):address.includes('://')?null:address
 const row=google?{label,google}:{label,ics:address}
 if(!label||!address||[...rows,...calendarSelection()].some(r=>r.label.toLowerCase()===label.toLowerCase()||[r.id,r.google,r.ics].includes(google||address)))throw Error()
 const check=await schedule(google?calendarClient():null,[{...row,id:google,person:null}])
 if(check.sources[0].failed)throw Error()
 writeFileSync(file+'.new',JSON.stringify([...rows,row],null,2)+'\n',{flag:'wx',mode:0o600})
 renameSync(file+'.new',file)
 console.log('Added '+label+' to Family calendar. Refresh after two minutes.')
}catch{console.error('Could not add this calendar. Check the name, duplicates and feed access. Existing calendars are unchanged.');process.exitCode=1}
finally{ask.close()}
