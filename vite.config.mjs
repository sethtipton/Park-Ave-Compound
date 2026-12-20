import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
import {localConfig,connect,enableReadings} from './tools/readings.mjs'
import {loadSite} from './tools/site.mjs'
const {display,assets,port,readings} = loadSite()

let enabled=false
export default defineConfig({
  cacheDir:'node_modules/.vite-'+display.id,
  publicDir:assets,
  define:{__SITE__:JSON.stringify(display)},
  build:{outDir:'dist/'+display.id},
  server:{host:'127.0.0.1',port,strictPort:true,cors:false,fs:{allow:[process.cwd()],deny:['**/profiles/**','**/public/**',process.cwd()+'/dist/**','**/tools/**','**/sensors.example.json','.env','.env.*','*.{crt,pem}','**/.git/**','**/.local/**']}},
  plugins:[react(),{
    name:'local-readings',
    configureServer(server){
      const config=localConfig(display,readings)
      enabled=!!config
      if(!config){
        server.middlewares.use('/readings',(_req,res)=>res.writeHead(404).end())
        return
      }
      const {handle,stop}=connect(config)
      server.middlewares.use('/readings',handle)
      server.httpServer.once('close',stop)
    },
    transformIndexHtml(html){return enabled?enableReadings(html):html}
  }]
})
