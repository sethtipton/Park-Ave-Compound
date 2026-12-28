import {build} from 'vite'
import {join} from 'node:path'
import {homedir} from 'node:os'
import {copyFileSync,readFileSync,writeFileSync} from 'node:fs'
import {enableReadings} from '../readings.mjs'
import {mobile} from './mobile.mjs'
process.umask(0o077)
const outDir=join(homedir(),'Library/Application Support/Park Avenue WiFi/web')
process.env.TWIN_SITE='park-ave'
await build({define:{'import.meta.env.DEV':'true'},build:{outDir,emptyOutDir:true}})
const index=join(outDir,'index.html')
writeFileSync(index,enableReadings(readFileSync(index,'utf8')).replace('</head>','<meta name="park-wifi" content="1"></head>'))
for(const name of ['Original','Christmas'])for(const light of ['Day','Night']){
  const file=name+light+'.jpg'
  copyFileSync(join('.local/mobile',file),join(outDir,'assets',file))
}
mobile(join(outDir,'compound.glb'),join(outDir,'assets/phone.glb'))
await import('./package.mjs')
