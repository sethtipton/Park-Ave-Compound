import {spawnSync} from 'node:child_process'
import {existsSync,mkdirSync,readFileSync} from 'node:fs'
import {resolve} from 'node:path'

const master=resolve(process.env.BLENDER_SOURCE || '../../Blender/Working/ParkAveCompound_v1.32_447_Christmas.blend')
if (!existsSync(master)) throw Error('Set BLENDER_SOURCE to your saved compound .blend file')
mkdirSync('public/scenes',{recursive:true})
const blender=process.env.BLENDER_BIN || '/Applications/Blender.app/Contents/MacOS/Blender'
const args=['-b','--factory-startup','-noaudio','-Y',master,'--python-exit-code','1','-P']
if(process.argv[2]==='scene'){
  const name=process.argv.slice(3).join(' ').toLowerCase()
  const scene=JSON.parse(readFileSync('src/scenes.json','utf8')).find(s=>s.name.toLowerCase()===name)
  if(!scene?.asset || !/^[a-z0-9_-]+\.glb$/.test(scene.asset)) throw Error('Use npm run scene -- <registered name> with a .glb asset in scenes.json')
  args.push(resolve('tools/scene.py'),'--','447 | '+scene.name,resolve('public/scenes',scene.asset))
}else args.push(resolve('tools/export.py'))
const result=spawnSync(blender,args,{stdio:'inherit'})
if(result.error) throw result.error
process.exitCode=result.status ?? 1
