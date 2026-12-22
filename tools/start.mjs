// Local display host. Only files in the compiled display are served.
import {createServer} from 'node:http'
import {readFileSync,createReadStream,existsSync} from 'node:fs'
import {join,extname} from 'node:path'
import {spawn} from 'node:child_process'
import {connect,localConfig,enableReadings} from './readings.mjs'

const root=join(import.meta.dirname,'display')
const port=Number(process.env.DISPLAY_PORT||8113)
const host='127.0.0.1:'+port
const url='http://'+host+'/'
let stream
let html=readFileSync(join(root,'index.html'),'utf8')
try{
  const config=localConfig({id:'ferguson'},null)
  if(config){
    stream=connect(config)
    html=enableReadings(html)
  }
}catch{
  console.warn('Check the Ferguson connection and sensors.json. Starting without readings.')
}
const types={'.json':'application/json','.jpg':'image/jpeg','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary'}
const server=createServer((req,res)=>{
  if(req.method!=='GET'||req.headers.host!==host||(req.headers.origin&&req.headers.origin!=='http://'+host)){
    res.writeHead(403).end();return
  }
  const path=req.url.split('?')[0]
  if(path==='/'||path==='/index.html'){
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}).end(html)
    return
  }
  if(path==='/readings'&&stream)return stream.handle(req,res)
  if(!/^\/(ferguson\.glb|surroundings\.glb|memories\/(album\.json|(porch|lake|garden|[0-9]{4})\.jpg)|assets\/[\w-]+\.(js|css)|scenes\/[\w-]+\.glb)$/.test(path)||!existsSync(join(root,path))){
    res.writeHead(404).end();return
  }
  res.writeHead(200,{'Content-Type':types[extname(path)],'Cache-Control':'no-cache'})
  createReadStream(join(root,path)).on('error',()=>res.destroy()).pipe(res)
})
server.on('close',()=>stream?.stop())
server.on('error',err=>{
  console.error(err.code==='EADDRINUSE'?'Port in use. Check the existing display at '+url:err.message)
  stream?.stop()
  process.exitCode=1
})
server.listen(port,'127.0.0.1',()=>{
  console.log('Ferguson Road   '+url+'   Stop with Ctrl+C')
  if(process.argv.includes('--open')){
    const cmd=process.platform==='darwin'?'open':process.platform==='win32'?'explorer.exe':'xdg-open'
    spawn(cmd,[url]).on('error',()=>console.log('Open '+url+' in your browser.'))
  }
})
