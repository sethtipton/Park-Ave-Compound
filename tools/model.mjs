import {spawnSync} from 'node:child_process'
import {existsSync,mkdirSync} from 'node:fs'
import {resolve} from 'node:path'

import {loadSite} from './site.mjs'
const {assets,source,variantPrefix,display} = loadSite()
const sample = process.argv[2] === 'sample'
if (sample && (source || display.model !== 'sample.glb')) throw Error('Choose a sample profile')
if (!sample && !source) throw Error('No Blender source configured for this site')
const master=resolve(process.env.BLENDER_SOURCE || source || '.')
if (!sample && !existsSync(master)) throw Error('Set BLENDER_SOURCE to your saved .blend file')
mkdirSync(resolve(assets,'scenes'),{recursive:true})
const blender=process.env.BLENDER_BIN || '/Applications/Blender.app/Contents/MacOS/Blender'
const args=['-b','--factory-startup','-noaudio','-Y',...(sample ? [] : [master]),'--python-exit-code','1','-P']
const dest=resolve(assets,display.model)
if(sample){
  if(existsSync(dest)) process.exit(0)
  args.push(resolve('tools/sample.py'),'--',dest)
}else if(process.argv[2]==='scene'){
  const name=process.argv.slice(3).join(' ').toLowerCase()
  const scene=display.calendar.find(s=>s.name.toLowerCase()===name)
  if(!scene?.asset || !/^[a-z0-9_-]+\.glb$/.test(scene.asset)) throw Error('Use npm run scene -- <registered name> with a .glb asset in scenes.json')
  args.push(resolve('tools/scene.py'),'--',(variantPrefix ?? '')+(scene.collection ?? scene.name),resolve(assets,'scenes',scene.asset))
}else args.push(resolve('tools/export.py'),'--',dest)
const result=spawnSync(blender,args,{stdio:'inherit'})
if(result.error) throw result.error
process.exitCode=result.status ?? 1
