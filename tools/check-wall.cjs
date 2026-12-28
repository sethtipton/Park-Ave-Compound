// Run with an installed Playwright package and the private 447 server running.
// Only synthetic appointments are rendered. No source data is written to disk.
const {chromium}=require(process.argv[2]||'playwright'),assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
 try{
  const p=await browser.newPage({hasTouch:true,reducedMotion:'reduce'})
  const dev=await p.context().newCDPSession(p)
  p.setDefaultTimeout(12000)
  const errors=[]
  p.on("pageerror",e=>console.error(e.message));p.on("response",r=>{if(r.status()>=400)console.log(r.status(),r.url().split("?")[0])})
  p.on('pageerror',e=>errors.push(e.message))
  const days=(await import('./google-calendar.mjs')).week(Date.now())
  const people=['Avery','Jordan','Robin','Casey']
  const events=['Dinner with friends','School conference','Soccer practice','Library story hour'].map((title,i)=>({title,description:"Bring notes for "+title,allDay:false,sources:[i],start:new Date(Date.now()+1000*(i*27000+900)).toISOString(),end:new Date(Date.now()+1000*(i*27000+4500)).toISOString()}))
  let command
  await p.route('**/park-media',r=>{
    if(r.request().method()==='POST'){
      command=r.request().headers()['x-park-command']
      return r.fulfill({status:204})
    }
    return r.fulfill({json:[{id:'media_player.test',name:'Sample TV',title:'Documentary',state:'playing',controls:['pause','mute','quieter','louder','off'],volume:20}]})
  })
  await p.route('**/park-calendar',r=>{const h=r.request().headers(),names=h['x-park-profile']?[decodeURIComponent(h['x-park-profile'])]:people
    return r.fulfill({json:h['x-park-view']==='profiles'?people:{days,at:Date.now(),sources:names.map(person=>({person,label:person})),events:names.length===1?[events[0]]:events}})})
  await p.route('**/park-briefing',r=>r.fulfill({json:{text:'Sample briefing'}}))
  await p.route('**/park-day',r=>r.fulfill({json:{}}))
  await p.route('**/park-health',r=>r.abort())
  await p.route('**/park-weather',r=>r.fulfill({json:[]}))
  await p.addInitScript(()=>{
    localStorage.setItem('park-ave.scene','Christmas')
    const now=Date.now()
    const data={status:'Live',night:true,rows:[{label:'Outside',value:'37',unit:'°F'}],weather:{condition:'cloudy'},
      forecastAt:now,hourly:Array.from({length:25},(_,i)=>({at:now-now%3600000+i*3600000,tempF:Math.round(37+5*Math.sin(i/3)),condition:'cloudy'}))}
    const Source=window.EventSource
    window.EventSource=class{
      constructor(url){
        if(url!=='/readings')return new Source(url)
        window.setMediaActive=mediaOn=>this.onmessage({data:JSON.stringify({...data,mediaOn})})
        setTimeout(()=>window.setMediaActive(true),0)
      }
      close(){}
    }
  })
  await p.goto('http://127.0.0.1:4478/',{waitUntil:'domcontentloaded'})
  const $=s=>p.locator(s)
  async function checkPanels(width){
    if(width===402||width===1080){
      await p.evaluate(()=>window.setMediaActive(false))
      await $('.media-tab').waitFor({state:'detached'})
      assert.equal(await $('.park-people').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),4)
      for(const id of ['upcoming','weather']){
        await $('.fold-'+id+' .fold-toggle').click()
        assert.ok((await $('#'+id+'-body').boundingBox()).height<1)
        if(process.env.WALL_SHOTS)await p.screenshot({path:process.env.WALL_SHOTS+'/fold-'+id+width+(await p.locator('html').getAttribute('data-park-scheme'))+'.jpg',scale:'css'})
      }
      for(const id of ['upcoming','weather'])await $('.fold-'+id+' .fold-toggle').click()
      await p.evaluate(()=>window.setMediaActive(true))
    }
    assert.equal(await $('.weather-sources').count(),0)
    await $('.forecast-open').click()
    await $('.forecast-detail[open] .sources-table:last-child summary').click()
    await $('.forecast-detail .sources-table table').waitFor()
    await $('.forecast-detail header button').click()
    await $('.next-up button').nth(1).click()
    await $('.park-detail').first().waitFor()
    assert.match(await $('.park-detail').first().innerText(),/Bring notes for School conference/)
    await $('.park-sheet header button').click()
    await $('.media-tab').click()
    await $('.media-panel h3').waitFor()
    assert.equal(await $('.media-panel h3').innerText(),'Documentary')
    assert.ok(await $('.media-panel').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    if(process.env.WALL_SHOTS&&[402,1080].includes(width))await p.screenshot({path:process.env.WALL_SHOTS+'/media'+await p.locator('html').getAttribute('data-park-scheme')+width+'.jpg',scale:'css'})
    command=null
    const sent=p.waitForResponse(r=>r.url().endsWith('/park-media')&&r.request().method()==='POST')
    await $('.media-panel footer button').first().click()
    await sent
    assert.equal(command,'pause')
    await $('.park-sheet header button').click()
  }
  await $('.next-up button').first().waitFor()
  await p.waitForTimeout(1600)
  for(const [width,height] of [[1080,1920],[720,1280],[1440,2560],[402,874],[440,956],[768,1024],[820,1180],[1024,1366],[1024,768],[1024,550],[720,720],[1280,600],[1440,900],[390,844],[320,568],[844,390]]){
    const deviceScaleFactor=width===720?2:width===1080?4/3:width===402||width===440?3:1
    await p.setViewportSize({width,height})
    await dev.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor,mobile:false})
    await p.waitForTimeout(230)
    assert.deepEqual(await p.evaluate(()=>[innerWidth,innerHeight,Math.round(devicePixelRatio*10)]),[width,height,Math.round(deviceScaleFactor*10)])
    const dims=await p.evaluate(()=>{
      const rect=s=>document.querySelector(s).getBoundingClientRect()
      const title=document.querySelector('.clock time'),r=document.createRange()
      r.selectNodeContents(title)
      return [rect('nav').left-r.getBoundingClientRect().right,rect('.park-bar').top-Math.max(rect('.fold-weather').bottom,rect('.fold-upcoming').bottom),innerWidth-rect('nav').right,innerHeight-rect('.park-bar').bottom].map(Math.round)
    })
    const rows=await $('.next-up button').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().top))
    assert.equal(new Set(rows).size,4)
    const gap=await p.evaluate(()=>{
      const rect=s=>document.querySelector(s).getBoundingClientRect()
      const icon=rect('.story-ambient')
      const cards=['.fold-weather','.fold-upcoming'].map(rect).filter(r=>r.right>icon.left)
      return icon.top-Math.max(...cards.map(r=>r.bottom))
    })
    assert.equal(await $('.story-ambient').innerText(),'')
    assert.ok(await $('.story-ambient').evaluate(el=>Math.abs(el.getBoundingClientRect().right-document.querySelector('.park-bar').getBoundingClientRect().right)<2))
    {
      const left=await $('.fold-upcoming').boundingBox(),right=await $('.fold-weather').boundingBox()
      assert.ok(left.x+left.width+5<=right.x&&Math.abs(left.y-right.y)<1,'Card columns at '+width+'×'+height)
      const nav=await $('nav').boundingBox()
      assert.ok(right.y>=nav.y+nav.height+4,'Weather clears controls at '+width+'×'+height)
      assert.ok(Math.min(left.height,right.height)>70)
      assert.ok((await $('.story-ambient').boundingBox()).width<=(height>width?64:42))
    }
    console.log(width,height,deviceScaleFactor,dims,'Story gap',Math.round(gap))
    assert.ok(gap>=5)
    if([402,720,1080,1440].includes(width)&&height>width){
      await $('.story-ambient').click()
      await $('.story-reader[open] article').waitFor()
      assert.ok((await $('.story-reader').boundingBox()).width>width*.8)
      assert.ok((await $('.story-reader article').innerText()).trim().endsWith('?'))
      if(process.env.WALL_SHOTS)await p.screenshot({path:process.env.WALL_SHOTS+'/story'+width+'.jpg',scale:'css'})
      await $('.story-reader header button').click()
    }
    assert.ok(dims.every(v=>v>=0),'Check margins at '+width+'×'+height)
    if(process.env.WALL_SHOTS)await p.screenshot({path:process.env.WALL_SHOTS+'/wall'+height+'.jpg',scale:'css'})
    if(width===1024&&height===550){
      // Extra lines must scroll inside the cards without pushing the dock off screen.
      await p.evaluate(()=>{
        const filler=document.createElement('div')
        filler.style.height='100vh'
        for(const el of document.querySelectorAll('.fold-body>div'))el.append(filler.cloneNode())
      })
      try{
        assert.ok(await p.evaluate(()=>{
          const limit=document.querySelector('.story-ambient').getBoundingClientRect().top
          return [...document.querySelectorAll('.fold-body>div')].every(el=>{
            el.scrollTop=40
            return el.scrollTop===40&&el.closest('.fold-card').getBoundingClientRect().bottom<limit
          })
        }))
      }finally{
        await p.evaluate(()=>document.querySelectorAll('.fold-body>div').forEach(el=>el.lastElementChild.remove()))
      }
    }
    await checkPanels(width)
    await $('.brief-strip').click()
    await $('.day-ahead').waitFor()
    assert.equal(await $('.person-lane').count(),5)
    assert.match(await $('.horizon').first().innerText(),/Next 24 hours/i)
    assert.equal(await $('.brief-agenda article').count(),4)
    for(const e of events)assert.ok((await $('.day-ahead>p').first().textContent()).includes(e.title))
    assert.ok(await $('.day-ahead').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    if(process.env.WALL_SHOTS&&[402,1080].includes(width))await p.screenshot({path:process.env.WALL_SHOTS+'/brief'+width+'.jpg',scale:'css'})
    assert.match(await $('.brief-agenda').innerText(),/Bring notes for School conference/)
    if(process.env.WALL_SHOTS&&[402,1080].includes(width)){
      await $('.family-axis').scrollIntoViewIfNeeded()
      await p.screenshot({path:process.env.WALL_SHOTS+'/axis'+width+'.jpg',scale:'css'})
    }
    const heightOf=async()=>Math.round((await $('.park-sheet').boundingBox()).height)
    const sheetHeight=await heightOf()
    assert.equal(await $('.briefing-status').getAttribute('open'),null)
    if([402,440,720,1080,1440].includes(width)){
      for(const selector of ['.park-shared button:last-child','.park-people button:first-child']){
        await $(selector).click()
        for(const i of [0,1,2]){
          await $('.park-connect button').nth(i).click()
          assert.equal(await heightOf(),sheetHeight)
          assert.equal(await $('.week-day').count(),i===2?7:1)
        }
      }
    }
    await $('.park-sheet header button').click()
    await $('button[aria-label="Display settings"]').click()
    assert.equal(await $('.display-settings input').count(),6)
    assert.ok((await $('.display-settings small').innerText()).startsWith(width+' × '+height+' CSS px'))
    const dialogSize=await $('.display-settings').evaluate(d=>d.scrollWidth-d.clientWidth)
    assert.ok(dialogSize<2,'Settings overflow at '+width)
    if(process.env.WALL_SHOTS&&width===402)await p.screenshot({path:process.env.WALL_SHOTS+'/gear.jpg',scale:'css'})
    await p.keyboard.press('Escape')
  }
  await dev.send('Emulation.clearDeviceMetricsOverride')
  await p.setViewportSize({width:402,height:874})
  await $('.switch').click()
  await $('.compact-choice select').last().selectOption('Day')
  assert.equal(await p.locator('html').getAttribute('data-park-scheme'),'light')
  for(const width of [402,1080]){
    await p.setViewportSize({width,height:width===402?874:1920})
    await $('.explore-readings').waitFor()
    await p.waitForTimeout(400)
    await $('.scene-caption .story-link').click()
    assert.ok((await $('.story-reader').boundingBox()).width>width*.8)
    if(process.env.WALL_SHOTS)await p.screenshot({path:process.env.WALL_SHOTS+'/light-story'+width+'.jpg'})
    await p.keyboard.press('Escape')
    if(process.env.WALL_SHOTS)await p.screenshot({path:process.env.WALL_SHOTS+'/light-explore'+width+'.jpg'})
  }
  await p.setViewportSize({width:402,height:874})
  await $('.switch').click()
  await $('.next-up button').first().waitFor()
  if(process.env.WALL_SHOTS)await p.screenshot({path:process.env.WALL_SHOTS+'/light-wall.jpg'})
  for(const [width,height] of [[1080,1920],[720,1280],[1440,2560],[402,874],[440,956],[768,1024],[1440,900]]){
    await p.setViewportSize({width,height})
    if(process.env.WALL_SHOTS)await p.screenshot({path:process.env.WALL_SHOTS+'/day'+height+'.jpg',scale:'css'})
    await checkPanels(width)
    await $('.brief-strip').click()
    await $('.family-axis').waitFor()
    if(process.env.WALL_SHOTS)await p.screenshot({path:process.env.WALL_SHOTS+'/light-brief'+width+'.jpg',scale:'css'})
    await $('.park-sheet header button').click()
  }
  await p.setViewportSize({width:402,height:874})
  await $('.switch').click()
  await $('.compact-choice select').last().selectOption('Night')
  assert.equal(await p.locator('html').getAttribute('data-park-scheme'),'dark')
  await $('.wx-toggle').click()
  for(const m of ['Disabled','Automatic','Manual']){
    await $('.wx-mode [aria-label="'+m+'"]').click()
    console.log(m,(await $('#weather-panel').boundingBox()).height)
  }
  await $('[aria-label="Close weather"]').click()
  await $('.compact-choice select').first().selectOption('Auto')
  await $('.scene-icons button').filter({hasText:'Juneteenth'}).click()
  await $('.scene-caption .story-link').click()
  await $('.story-reader[open] article').waitFor()
  const tale=await $('.story-reader article').innerText()
  await p.keyboard.press('Escape')
  await $('.explore-readings').waitFor()
  if(process.env.WALL_SHOTS)await p.screenshot({path:process.env.WALL_SHOTS+'/explore.jpg'})
  await $('.switch').click()
  await $('.story-ambient').click()
  assert.equal(await $('.story-reader article').innerText(),tale)
  await p.keyboard.press('Escape')
  await $('button[aria-label="Display settings"]').click()
  await $('.row-choice button').last().click()
  await $('.timing-actions button').last().click()
  await $('.next-up[data-first=time]').waitFor()
  if(process.env.WALL_SHOTS)await p.screenshot({path:process.env.WALL_SHOTS+'/time-first.jpg'})
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})()
