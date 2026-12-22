import {spawnSync} from 'node:child_process'
import {existsSync,mkdirSync} from 'node:fs'
import {homedir} from 'node:os'
import {resolve} from 'node:path'

import {loadSite} from './site.mjs'
const {assets,source,variantPrefix,display} = loadSite()
if (!source) throw Error('No Blender source configured for this site')
const override=display.id==='ferguson'?process.env.FERGUSON_SOURCE:process.env.BLENDER_SOURCE
const surroundings=process.argv[2]==='surroundings'
const master=surroundings
  ? resolve(process.env.SURROUNDINGS_SOURCE || '../../Project Support/Surroundings/'+display.id+(display.id==='ferguson'?'-v21.blend':'-v1.blend'))
  : resolve(override || source.replace(/^~\//,homedir()+'/'))
if (!existsSync(master)) throw Error('Check saved .blend source for '+display.id)
mkdirSync(resolve(assets,'scenes'),{recursive:true})
const blender=process.env.BLENDER_BIN || '/Applications/Blender.app/Contents/MacOS/Blender'
const args=['-b','--factory-startup','-noaudio','-Y',master,'--python-exit-code','1','-P']
const dest=resolve(assets,display.model)
if(surroundings){
  args.push(resolve('tools/scene.py'),'--',display.id,'Site | Surroundings',resolve(assets,'surroundings.glb'))
}else if(process.argv[2]==='scene'){
  const name=process.argv.slice(3).join(' ').toLowerCase()
  const scene=display.calendar.find(s=>s.name.toLowerCase()===name || s.collection?.toLowerCase()===name)
  if(!scene?.asset || !/^[a-z0-9_-]+\.glb$/.test(scene.asset)) throw Error('Use npm run scene -- <registered name> with a .glb asset in scenes.json')
  args.push(resolve('tools/scene.py'),'--',(variantPrefix ?? '')+(scene.collection ?? scene.name),resolve(assets,'scenes',scene.asset))
}else args.push(resolve('tools/export.py'),'--',dest,display.id)
const result=spawnSync(blender,args,{stdio:'inherit'})
if(result.error) throw result.error
process.exitCode=result.status ?? 1
