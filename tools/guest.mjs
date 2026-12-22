import {readFileSync} from 'node:fs'
import {build} from 'vite'
import react from '@vitejs/plugin-react'
import {loadSite} from './site.mjs'

// Start from a positive list. Never load a personalized calendar or feed configuration.
export function guestSite(id){
  if(!['ferguson','park-ave'].includes(id))throw Error('Unknown property')
  const {title,views,solar,accentLights,timeZone,calendar}=loadSite(id,null).display
  return {guest:true,id,title,model:'house.glb',
    views,timeZone,accentLights,solar:{...solar,latitude:41,longitude:-81},
    calendar:[
      {name:'Halloween',priority:'holiday',start:'10-15',end:'10-31',asset:'halloween.glb'},
      {name:'Christmas',manualOnly:calendar.find(e=>e.name==='Christmas')?.manualOnly,priority:'holiday',start:'12-01',end:'12-31',asset:'christmas.glb'},
      ...(id==='park-ave'?[{name:'Birthday',priority:'personal',date:null,asset:'birthday.glb',colors:['#067368','#d64141','#ffc457']}]:[])
    ]}
}

// Preserve the binary mesh and texture chunk, plus only the animation and shading metadata.
const keep=new Set('key twin_id replaces_twin_id shell contactVolume ground lakeLevel role delay palette bulbs step_xyz emission_material_id surrounding_role'.split(' '))
export function guestModel(bytes){
  if(bytes.toString('ascii',0,4)!=='glTF'||bytes.toString('ascii',16,20)!=='JSON')throw Error('Expected GLB')
  const offset=20+bytes.readUInt32LE(12)
  const doc=JSON.parse(bytes.toString('utf8',20,offset))
  if([...doc.images??[],...doc.buffers??[]].some(item=>item.uri))throw Error('Expected embedded resources')
  for(const group of ['nodes','scenes','meshes','images','textures','cameras','animations','accessors']){
    for(const item of doc[group]??[])delete item.name
  }
  const json=Buffer.from(JSON.stringify(doc,(key,value)=>{
    if(key==='extras')return Object.fromEntries(Object.entries(value).filter(([name])=>keep.has(name)))
    return value
  }))
  const size=Math.ceil(json.length/4)*4
  const out=Buffer.concat([bytes.subarray(0,20),json,Buffer.alloc(size-json.length,32),bytes.subarray(offset)])
  out.writeUInt32LE(out.length,8)
  out.writeUInt32LE(size,12)
  return out
}

export async function guestFiles(id){
  const site=guestSite(id)
  // No dev middleware, shared dist, environment files or public directory.
  const result=await build({configFile:false,envFile:false,publicDir:false,base:'./',plugins:[react()],
    define:{__SITE__:JSON.stringify(site)},logLevel:'error',build:{write:false}})
  const files=new Map()
  for(const entry of result.output){
    if(entry.fileName==='index.html'||/^assets\/[\w-]+\.(js|css)$/.test(entry.fileName))
      files.set(entry.fileName,Buffer.from(entry.code??entry.source))
  }
  const {assets,display}=loadSite(id,null)
  for(const file of [site.model,'surroundings.glb',...site.calendar.map(e=>'scenes/'+e.asset)]){
    files.set(file,guestModel(readFileSync(assets+'/'+(file===site.model?display.model:file))))
  }
  return files
}
