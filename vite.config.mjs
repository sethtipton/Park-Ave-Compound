import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
import {readFileSync,existsSync} from 'node:fs'
import {homedir} from 'node:os'
import {feed} from './tools/feed.mjs'

import {loadSite} from './tools/site.mjs'
const {display,assets,port,readings} = loadSite()

function localConfig(){
  const map='.local/'+readings.sensors
  const file = existsSync(map) ? map : readings.example
  const sensors = file ? JSON.parse(readFileSync(file,'utf8')) : []
  if(!sensors.every(s=>typeof s.label==='string' && /^(sensor|weather)\.[a-z0-9_]+$/.test(s.id)))
    throw Error('Check sensor labels and entity IDs in '+map)
  const mapping='.local/'+display.id+'/lights.json'
  if(existsSync(mapping)){
    const lights=JSON.parse(readFileSync(mapping,'utf8'))
    for(const {fixture,id,label} of lights){
      if(!display.fixtures?.some(f=>f.id===fixture)||! /^(light|switch)\.[a-z0-9_]+$/.test(id)
        || typeof label!=='string'||sensors.some(s=>s.fixture===fixture))throw Error('Check '+mapping)
      sensors.push({fixture,id,label})
    }
  }
  const path=homedir()+'/.config/'+display.id+'-digital-twin/connection'
  const [base,token]=existsSync(path)?readFileSync(path,'utf8').trim().split(/\r?\n/):[]
  let url
  if(base&&token){
    try{
      const endpoint=new URL(base)
      if(!['http:','https:'].includes(endpoint.protocol)||endpoint.username||endpoint.password)throw Error()
      url=endpoint.origin.replace(/^http/,'ws')+'/api/websocket'
    }catch{throw Error('Check the Home Assistant URL in the local connection file')}
  }
  return {url,token,sensors}
}
export default defineConfig({
  cacheDir:'node_modules/.vite-'+display.id,
  publicDir:assets,
  define:{__SITE__:JSON.stringify(display)},
  build:{outDir:'dist/'+display.id},
  server:{host:'127.0.0.1',port,strictPort:true,cors:false,fs:{allow:[process.cwd()],deny:['**/profiles/**','**/public/**',process.cwd()+'/dist/**','**/tools/**','**/sensors.example.json','.env','.env.*','*.{crt,pem}','**/.git/**','**/.local/**']}},
  plugins:[react(),{
    name:'local-readings',
    configureServer(server){
      if(!readings){
        server.middlewares.use('/readings',(_req,res)=>res.writeHead(404).end())
        return
      }
      const clients=new Set()
      let latest
      const stop=feed(localConfig(),snapshot=>{
        latest='data: '+JSON.stringify(snapshot)+'\n\n'
        for(const client of clients)client.write(latest)
      })
      server.middlewares.use('/readings',(req,res)=>{
        const host='127.0.0.1:'+req.socket.localPort
        if(req.method!=='GET'||req.headers.host!==host||(req.headers.origin&&req.headers.origin!=='http://'+host)){
          res.writeHead(403).end();return
        }
        res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store'})
        clients.add(res);res.write(latest)
        res.on('close',()=>clients.delete(res))
      })
      server.httpServer.once('close',stop)
    }
  }]
})
