// Repack mobile GLBs without changing mesh data, material assignments or placement IDs.
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'

export function mobile(source,output){
  const glb=readFileSync(source)
  const end=20+glb.readUInt32LE(12)
  const doc=JSON.parse(glb.subarray(20,end))
  const images=new Map((doc.images||[]).map(i=>[i.bufferView,i]))
  const temp=mkdtempSync(join(tmpdir(),'park-images-'))
  let before=0,after=0,size=0
  const chunks=[]
  try{
    for(const [index,v] of doc.bufferViews.entries()){
      if(v.buffer!==0)throw Error('Unexpected external data')
      const start=end+8+(v.byteOffset||0)
      let data=glb.subarray(start,start+v.byteLength)
      const image=images.get(index)
      if(image){
        const path=join(temp,'image.'+(image.mimeType==='image/png'?'png':'jpg'))
        writeFileSync(path,data)
        const dims=execFileSync('/usr/bin/sips',['-g','pixelWidth','-g','pixelHeight',path],{encoding:'utf8'})
        const [w,h]=[...dims.matchAll(/pixel\w+: (\d+)/g)].map(m=>Number(m[1]))
        if(!w||!h)throw Error('Invalid image')
        const limit=512
        before+=w*h
        after+=w*h*Math.min(1,limit/Math.max(w,h))**2
        if(Math.max(w,h)>limit){
          execFileSync('/usr/bin/sips',['-Z',String(limit),path])
          data=readFileSync(path)
        }
      }
      v.byteOffset=size
      v.byteLength=data.length
      const pad=(4-data.length%4)%4
      chunks.push(data,Buffer.alloc(pad))
      size+=data.length+pad
    }
  }finally{rmSync(temp,{recursive:true})}
  doc.buffers[0].byteLength=size
  const json=Buffer.from(JSON.stringify(doc))
  const spaces=Buffer.alloc((4-json.length%4)%4,32)
  const head=Buffer.from(glb.subarray(0,20)),bin=Buffer.from(glb.subarray(end,end+8))
  head.writeUInt32LE(28+json.length+spaces.length+size,8)
  head.writeUInt32LE(json.length+spaces.length,12)
  bin.writeUInt32LE(size,0)
  writeFileSync(output,Buffer.concat([head,json,spaces,bin,...chunks]))
  console.log(source,images.size,'images, estimated RGBA MiB',Math.round(before/262144),'to',Math.round(after/262144))
}
