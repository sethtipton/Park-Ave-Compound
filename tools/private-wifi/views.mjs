// Capture the existing viewer's house only, without any personal dashboard overlays.
import {chromium} from 'playwright'
import {mkdirSync} from 'node:fs'
mkdirSync('.local/mobile',{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 for(const scene of ['Original','Christmas'])for(const lighting of ['Day','Night']){
  const p=await browser.newPage({viewport:{width:440,height:956},deviceScaleFactor:2,reducedMotion:'reduce'})
  await p.addInitScript(({lighting,scene})=>{
    localStorage.setItem('park-ave.scene',scene)
    localStorage.setItem('park-ave.lighting',lighting)
    localStorage.setItem('park-ave.ambientPan','paused')
  },{lighting,scene})
  await p.goto('http://127.0.0.1:4478/',{waitUntil:'domcontentloaded'})
  await p.locator('main canvas').first().waitFor()
  await p.waitForFunction(()=>document.querySelector('main>output')?.textContent==='')
  await p.addStyleTag({content:'main>:not(:has(canvas)),main>nav,main>.shade,.park-bar,.lens,.story-ambient,.glass-root>svg{visibility:hidden!important}'})
  await p.waitForTimeout(1800)
  await p.locator('main canvas').first().screenshot({path:'.local/mobile/'+scene+lighting+'.jpg',quality:87})
  await p.close()
 }
}finally{await browser.close()}
