import {approvedNotes} from './nexus/memory.mjs'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {readFileSync} from 'node:fs'
import {calendarSelection} from './google-auth.mjs'

import {parse} from './nexus/profile-data.mjs'
export {headings} from './nexus/profile-data.mjs'

export function personalProfiles(dir=join(homedir(),'.config','park-ave-digital-twin','profiles'),select=calendarSelection){
  function get(name,at=Date.now()){
    if(!name||/[\\/\0]/.test(name)||!select().some(c=>c.person===name))throw Error('Unknown profile')
    let text=''
    try{text=readFileSync(join(dir,name+'.md'),'utf8')}
    catch(e){if(e.code!=='ENOENT')throw e}
    const fields=parse(text)
    const notes=approvedNotes(name,at,join(dir,'..','Nexus','Memory','Review'))
    if(notes.length)fields.approvedNotes=notes
    return {fields,revision:JSON.stringify(fields)}
  }
  return {get}
}
