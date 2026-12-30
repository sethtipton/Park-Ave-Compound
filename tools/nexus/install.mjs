import {copyFileSync,mkdirSync,existsSync,writeFileSync,symlinkSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {policy} from './notify.mjs'
import {defaults} from './monitor.mjs'

process.umask(0o077)
const root=join(homedir(),'.config','park-ave-digital-twin'),dir=join(root,'Nexus')
const base='local.park-ave.nexus',domain='gui/'+process.getuid()

mkdirSync(dir,{recursive:true})
for(const folder of ['Home','Memory','Preferences'])mkdirSync(join(dir,folder),{recursive:true})
if(!existsSync(join(dir,'Family')))symlinkSync('../profiles',join(dir,'Family'))
function seed(file,content){
  if(!existsSync(join(dir,file)))writeFileSync(join(dir,file),content+'\n',{flag:'wx'})
}
seed('rules.json',JSON.stringify(defaults,null,2))
seed('NEXUS.md',`# Nexus
Be a quiet, practical household assistant. Prioritize time-sensitive changes and concrete preparation.
Respect each person's preferences. Do not infer attendance, transportation, childcare or availability.
Use only the current supplied facts. Never diagnose equipment faults. Do not issue device commands or claim to have changed anything.
Keep private details out of shared briefings. Use plain, warm language without unnecessary reminders.`)
seed('Home/Property.md','# Property\n\nAdd confirmed equipment and maintenance notes here. Reference only.')
seed('Preferences/notifications.json',JSON.stringify(policy,null,2))
seed('Preferences/Notifications.md','# Notifications\n\nEdit notifications.json for Mac notices. Home Assistant remains read-only. No external delivery.')
seed('Memory/Approved-Memories.md','# Approved memories\n\nManual notes only. No automatic learning or sharing.')
const runtime=join(dir,'runtime','nexus')
mkdirSync(runtime,{recursive:true})
for(const file of ['digest.mjs','watch.mjs','notify.mjs','outlook.mjs','home.mjs','comfort.mjs','patterns.mjs','monitor.mjs','archive.mjs','overnight.mjs','memory.mjs','voyager.mjs','../room-history.mjs','../thermostats.mjs'])
  copyFileSync(new URL(file,import.meta.url),join(runtime,file))
for(const script of ['monitor','watch']){
  const label=script==='monitor'?base:base+'.watch'
  const plist=join(homedir(),'Library','LaunchAgents',label+'.plist')
  writeFileSync(plist,`<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>${label}</string>
<key>ProgramArguments</key><array><string>${process.execPath}</string><string>${runtime}/${script}.mjs</string></array>
<key>RunAtLoad</key><true/>
<key>StartInterval</key><integer>60</integer>
<key>ProcessType</key><string>Background</string>
<key>StandardErrorPath</key><string>${dir}/${script}.log</string>
</dict></plist>`)
  execFileSync('/usr/bin/plutil',['-lint',plist])
  const ctl=(...args)=>execFileSync('/bin/launchctl',args,{stdio:'ignore'})
  let loaded=false
  try{ctl('print',domain+'/'+label);loaded=true}catch{}
  if(loaded)ctl('bootout',domain+'/'+label)
  ctl('bootstrap',domain,plist)
}
