import {media} from './tools/media.mjs'
import {localWeather} from './tools/local-weather.mjs'
import {mirror} from './tools/nexus/chat/projection.mjs'
import {health} from './tools/nexus/status.mjs'
import {personalProfiles} from './tools/personal-profiles.mjs'
import {thermostatConfig} from './tools/thermostats.mjs'
import {roomConfig,roomHistory} from './tools/room-history.mjs'
import {googleCalendar,calendarReader,familyView} from './tools/google-calendar.mjs'
import {googleAuth} from './tools/google-auth.mjs'
import {briefing,dayBriefing} from './tools/briefing.mjs'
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
      const privatePark=display.id==='park-ave'&&!display.guest
      const calendar=privatePark?calendarReader(undefined,undefined,mirror):calendarReader()
      if(privatePark)server.middlewares.use('/park-weather',localWeather)
      if(privatePark)server.middlewares.use('/park-health',health)
      const profiles=privatePark?personalProfiles():null
      if(privatePark)server.middlewares.use(googleAuth())
      if(privatePark)server.middlewares.use('/park-calendar',googleCalendar(calendar))
      const config=localConfig(display,readings)
      enabled=!!config
      if(!config){
        server.middlewares.use('/readings',(_req,res)=>res.writeHead(404).end())
        return
      }
      const rooms=privatePark?roomConfig():[]
      const thermostats=privatePark?thermostatConfig():[]
      const players=privatePark?media(config):null
      const {handle,stop,read}=connect({...config,discoverMedia:players?.discover,hourly:privatePark,includeSun:privatePark,rooms,thermostats})
      if(privatePark){
        server.middlewares.use('/park-media',players)
        server.middlewares.use('/park-history',roomHistory(config,rooms,thermostats[0]))
        server.middlewares.use('/park-briefing',briefing(read,fetch,Date.now,()=>calendar(familyView)))
        server.middlewares.use('/park-day',dayBriefing(read,calendar,fetch,Date.now,profiles.get))
      }
      server.middlewares.use('/readings',handle)
      server.httpServer.once('close',stop)
    },
    transformIndexHtml(html){return enabled?enableReadings(html):html}
  }]
})
