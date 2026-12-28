import {readFileSync,readdirSync,mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {homedir} from 'node:os'

const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'})
const valid=d=>/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().startsWith(d)
export function approvedNotes(scope,at,dir=join(homedir(),'.config','park-ave-digital-twin','Nexus','Memory','Review')){
  const today=date.format(at),notes=[]
  let files
  try{files=readdirSync(dir,{withFileTypes:true})}catch{return notes}
  for(const file of files.filter(f=>f.isFile()&&f.name.endsWith('.md')).sort((a,b)=>a.name.localeCompare(b.name))){
    try{
      const text=readFileSync(join(dir,file.name),'utf8')
      const field=name=>{
        const lines=text.split(/\r?\n/).filter(l=>l.startsWith(name+':'))
        return lines.length===1?lines[0].slice(name.length+1).trim():''
      }
      if(field('Status')!=='approved'||field('Scope')!==scope||!scope)continue
      const review=field('Review'),expires=field('Expires'),dates=field('Evidence dates').split(/,\s*/)
      if(!valid(review)||!valid(expires)||today>=review||today>=expires||
        !dates.every(d=>valid(d)&&d<=today)||!field('Evidence quality'))continue
      if(text.split(/\r?\n/).filter(l=>l.startsWith('Usefulness:')).length>1)continue
      const feedback=field('Usefulness').toLowerCase()
      if(feedback&&!['helpful','useful','yes'].includes(feedback))continue
      const note=field('Note')
      if(note&&note.length<=200&&!/https?:|@|[<>]/i.test(note))notes.push(note)
      if(notes.length===4)break
    }catch{/* A malformed or concurrently edited file grants no access. */}
  }
  return notes
}

// One proposal per comparison and direction. Existing decisions always win.
export function proposeOvernight(dir,week,at){
  if(!week?.direction)return
  const nights=week.nights.filter(n=>week.direction==='warmer'?n.delta>3:n.delta< -3)
  if(nights.length<3||nights.length!==week.matches)return
  const folder=join(dir,'Memory','Review')
  mkdirSync(folder,{recursive:true,mode:0o700})
  const key=[week.room,...week.compareWith,week.direction].join('-').replace(/[^a-z0-9-]/gi,'_')
  const start=Date.parse(date.format(at))
  const later=n=>new Date(start+n*86400000).toISOString().slice(0,10)
  const room=week.room.replace(/[\r\n]/g,' ')
  const text=[
    '# Overnight temperature comparison','',
    'Status: pending','Scope: Household',
    'Evidence dates: '+nights.map(n=>date.format(n.start)).join(', '),
    'Evidence quality: Voyager hourly samples from all three rooms, 10 PM to 6 AM Eastern. '+nights.length+' of '+week.complete+' complete nights showed '+room+' more than 3°F '+week.direction+' than the comparison average. Cause unknown.',
    'Review: '+later(7),'Expires: '+later(30),
    'Note: When overnight temperatures differ between rooms, suggest checking sensor placement and comparing the heating schedule before drawing conclusions.',
    'Usefulness: ',''
  ].join('\n')
  try{writeFileSync(join(folder,key+'.md'),text,{mode:0o600,flag:'wx'})}
  catch(e){if(e.code!=='EEXIST')throw e}
}

// Suggestions never approve themselves. Keep one decision per stable observation.
export function proposePatterns(dir,report,at){
  if(!report?.items?.length)return
  const folder=join(dir,'Memory','Review')
  mkdirSync(folder,{recursive:true,mode:0o700})
  const later=n=>new Date(Date.parse(date.format(at))+n*86400000).toISOString().slice(0,10)
  for(const item of report.items){
    if(new Set(item.dates).size<3||!item.dates.every(valid)||/[\r\n]/.test(item.text+item.advice))continue
    const key=item.text.replace(/[^A-Za-z0-9]+/g,'-').slice(0,110)
    const text=['# Recurring observation','','Status: pending','Scope: Household',
      'Evidence dates: '+item.dates.join(', '),'Evidence quality: Local monitor · '+item.text,
      'Review: '+later(7),'Expires: '+later(30),'Note: '+item.advice,'Usefulness: ',''].join('\n')
    try{writeFileSync(join(folder,'Pattern-'+key+'.md'),text,{mode:0o600,flag:'wx'})}
    catch(e){if(e.code!=='EEXIST')throw e}
  }
}
