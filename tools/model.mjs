import {spawnSync} from 'node:child_process'
import {existsSync,mkdirSync} from 'node:fs'
import {resolve} from 'node:path'

const master=resolve(process.env.BLENDER_SOURCE || '../../Blender/Working/ParkAveCompound_v1.30_True_North_and_Sun.blend')
if (!existsSync(master)) throw Error('Set BLENDER_SOURCE to your saved compound .blend file')
mkdirSync('public',{recursive:true})
const blender=process.env.BLENDER_BIN || '/Applications/Blender.app/Contents/MacOS/Blender'
const result=spawnSync(blender,['-b','--factory-startup','-noaudio','-Y',master,'--python-exit-code','1','-P',resolve('tools/export.py')],{stdio:'inherit'})
if (result.error) throw result.error
process.exitCode=result.status ?? 1
