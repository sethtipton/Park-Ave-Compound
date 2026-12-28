import {build} from 'esbuild'
import {join} from 'node:path'
import {homedir} from 'node:os'
import {copyFileSync,existsSync,mkdirSync,writeFileSync} from 'node:fs'
import {loadSite} from '../site.mjs'
process.umask(0o077)
const dest=join(homedir(),'Library/Application Support/Park Avenue WiFi')
const {display,readings}=loadSite('park-ave')
mkdirSync(join(dest,'.local/park-ave'),{recursive:true})
for(const file of [readings.sensors,'park-ave/lights.json']){
  const src=join('.local',file)
  if(existsSync(src))copyFileSync(src,join(dest,src))
}
writeFileSync(join(dest,'site-private.json'),JSON.stringify({display,readings}))
await build({entryPoints:['tools/private-wifi/backend.mjs'],platform:'node',target:'node22',bundle:true,
  format:'cjs',outfile:join(dest,'backend.cjs')})
copyFileSync('tools/private-wifi/serve.mjs',join(dest,'serve.mjs'))
