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
  // Keep wall checks reproducible across time zones and actual time of day.
  const morning=Date.parse('2026-12-28T08:00:00-05:00')
  await p.clock.setFixedTime(morning)
  const days=(await import('./google-calendar.mjs')).week(morning)
  const people=['Avery','Jordan','Robin','Casey']
  const events=['Dinner with friends','School conference','Soccer practice','Library story hour'].map((title,i)=>({title,description:"Bring notes for "+title,allDay:false,sources:[i],start:new Date(morning+1000*(i*27000+900)).toISOString(),end:new Date(morning+1000*(i*27000+4500)).toISOString()}))
  const kidEvents=['Breakfast','Gymnastics','Library story hour','School'].map((title,i)=>({
    title,sources:[0],allDay:false,start:new Date(morning+[-2,1,5,25][i]*3600000).toISOString(),
    end:new Date(morning+[-1,2,6,26][i]*3600000).toISOString()
  }))
  const adultEvents=['Team call','Lunch','Walk','Coffee'].map((title,i)=>({
    title,sources:[0],allDay:false,start:new Date(morning+[1,4,5.25,25][i]*3600000).toISOString(),
    end:new Date(morning+[2,5,6,26][i]*3600000).toISOString()
  }))
  let command
  await p.route('**/park-media',r=>{
    if(r.request().method()==='POST'){
      command=r.request().headers()['x-park-command']
      return r.fulfill({status:204})
    }
    return r.fulfill({json:[{id:'media_player.test',name:'Sample TV',title:'Documentary',state:'playing',controls:['pause','mute','quieter','louder','off'],volume:20}]})
  })
  await p.route('**/park-calendar',r=>{const h=r.request().headers(),names=h['x-park-profile']?[decodeURIComponent(h['x-park-profile'])]:people
    return r.fulfill({json:h['x-park-view']==='profiles'?people:{days,at:morning,sources:names.map(person=>({person,label:person})),events:names.length===1?people.indexOf(names[0])>=2?kidEvents:adultEvents:events}})})
  await p.route('**/park-briefing',r=>r.fulfill({json:{text:'Sample briefing'}}))
  await p.route('**/park-day',r=>r.fulfill({json:{Robin:{at:morning,suggestion:'Make a tall letter I. Now open your arms to make a T.'},Avery:{at:morning,text:'Dinner with friends is next on your calendar.',cue:'Check the travel time before leaving.',suggestion:'Pick one small thing to get ready ahead of time.'}}}))
  const rooms=['Office','North','South','Bedroom']
  const climate=rooms.flatMap((room,i)=>['Temperature','Humidity','Motion'].map((label,j)=>({
    room,label,unit:['°F','%',''][j],value:[[70,69,68,66],[38,40,43,49],[0,1,0,0]][j][i],bedroom:i>0
  })))
  await p.route('**/park-history',r=>{
    const at=Date.now(),hours=Number(r.request().headers()['x-park-hours'])
    const points=fn=>Array.from({length:48},(_,k)=>[at-hours*3600000*(1-k/48),...fn(k)])
    const series=climate.map(({room,label,value},i)=>({room,label,points:points(k=>[
      label==='Motion'?Number(k%7===2):i===0&&k===10?null:value+Math.round(1.4*Math.sin(k/6+i/7))
    ])}))
    return r.fulfill({json:{at,source:'Voyager',series,thermostat:{name:'Second floor',points:points(k=>[67+k%3,Math.floor(k/16)===1?68:70,Number(k%7<2)])}}})
  })
  await p.route('**/park-health',r=>r.fulfill({json:{
    at:Date.now(),connected:true,quietUntil:0,review:[],resolved:[],
    active:[{level:'routine',message:'Sample low battery',started:Date.now()}]
  }}))
  await p.route('**/park-weather',r=>r.fulfill({json:[]}))
  await p.addInitScript(rooms=>{
    localStorage.setItem('park-ave.scene','Christmas')
    const now=Date.now()
    const data={status:'Live',rooms,thermostats:[{name:'Second floor',available:true,unit:'°F',current_temperature:68,temperature:70,action:'idle'}],night:true,rows:[{label:'Outside',value:'37',unit:'°F'}],weather:{condition:'cloudy'},
      forecastAt:now,hourly:Array.from({length:25},(_,i)=>({at:now-now%3600000+i*3600000,tempF:Math.round(37+5*Math.sin(i/3)),condition:'cloudy',precipPct:i%3*30}))}
    const Source=window.EventSource
    window.EventSource=class{
      constructor(url){
        if(url!=='/readings')return new Source(url)
        window.setMediaActive=mediaOn=>this.onmessage({data:JSON.stringify({...data,mediaOn})})
        setTimeout(()=>window.setMediaActive(true),0)
      }
      close(){}
    }
  },climate)
  await p.goto('http://127.0.0.1:4478/',{waitUntil:'domcontentloaded'})
  const $=s=>p.locator(s)
  async function checkHomeAndCalendars(width,height){
    const scheme=await $('html').getAttribute('data-park-scheme')
    const shot=async name=>{
      if(process.env.WALL_SHOTS)await p.screenshot({path:process.env.WALL_SHOTS+'/'+name+'-'+scheme+height+'.jpg',scale:'css'})
    }
    if(width>=720&&height>width||width===402||width===440||width===1440){
      await $('.moon-button').click()
      await $('.almanac').waitFor()
      assert.match(await $('.date-pages').innerText(),/daylight here in Kent/)
      assert.equal(await $('.moon-strip button').count(),8)
      for(const target of ['.moon-reset','.day-riddle summary']){
        const {height:h}=await $(target).boundingBox()
        assert.ok(h>=44&&h<=60,target+' height '+h)
      }
      await shot('moon')
      assert.match(await $('.date-pages').innerText(),/Inventions and discoveries/)
      const answer=$('.day-riddle strong')
      assert.equal(await answer.isVisible(),false)
      await $('.day-riddle summary').click()
      await p.waitForFunction(()=>{
        const bottom=document.querySelector('.day-riddle strong').getBoundingClientRect().bottom
        return bottom>0&&bottom<=document.querySelector('.park-sheet-body').getBoundingClientRect().bottom+1
      })
      assert.ok(await answer.isVisible())
      await shot('riddle')
      await $('.moon-strip button').nth(4).click()
      assert.ok(await answer.isVisible())
      await $('.day-riddle summary').click()
      assert.equal(await answer.isVisible(),false)
      assert.equal(await $('.moon-sky h3').textContent(),'Full moon')
      assert.ok(await $('.park-sheet-body').evaluate(el=>el.scrollWidth<=el.clientWidth+2))
      await $('.park-sheet header button').click()
      await $('.forecast-open').click()
      if(!await $('.brief-forecast').count())await $('.forecast-trend .rain-chance rect').first().waitFor()
      await shot('gear')
      await $('.forecast-detail header button').click()
    }
    const floors=$('.floor-summary small')
    assert.match(await floors.nth(0).textContent(),/1st floor70°38%/)
    assert.match(await floors.nth(1).textContent(),/2nd floor68°44%/)
    await $('.park-shared button:first-child').click()
    await $('.room-data .history-source').waitFor()
    const body=$('.park-sheet-body')
    const {height:sheet,y}=await $('.park-sheet').boundingBox()
    assert.ok(y>=0,'Home header clearance at '+width+'×'+height+' top '+y)
    await shot('climate')
    assert.equal(await $('.room-data>.climate .humidity-band path').count(),2)
    assert.equal(await $('.room-fold [data-band=below]').count(),1)
    assert.equal(await $('.room-fold [data-band=within]').count(),3)
    assert.ok(await body.evaluate(el=>el.scrollWidth<=el.clientWidth+2),'Home overflow '+width)
    assert.equal(await $('.room-data>.climate .plot-surface').count(),2)
    assert.equal(await $('.room-data>.climate .plot-dot').count(),10)
    assert.match(await $('.floor-cards').textContent(),/Humidity from 3 bedrooms/)
    if(width===402||width===1440){
      const legend=$('.climate figcaption button').first()
      await legend.click()
      assert.equal(await $('.room-data>.climate .plot-dot').count(),2)
      await legend.click()
      await $('.room-title input').press('ArrowLeft')
      assert.equal(await $('.room-data>.climate .plot-cursor').count(),2)
      await $('.room-fold summary').first().click()
      await $('.room-fold[open] .motion').waitFor()
    }
    const calendars=[['family','.park-shared button:last-child'],['person','.park-people button:first-child']]
    if(width===1440||width===402||width===440||width===1080||width===720)for(const n of [2,3,4])calendars.push(['person'+n,'.park-people button:nth-child('+n+')'])
    for(const [kind,selector] of calendars){
      await $(selector).click()
      for(const i of [0,1,2]){
        await $('.park-connect button').nth(i).click()
        assert.equal((await $('.park-sheet').boundingBox()).height,sheet)
        assert.equal(await $('.week-day').count(),i===2?7:1)
        const adult=!i&&(kind==='person'||kind==='person2')
        assert.equal(await $('.adult-day').count(),Number(adult))
        if(adult){
          const name=kind==='person'?'Avery':'Jordan'
          assert.ok((await $('.adult-hello').innerText()).includes('Good morning, '+name))
          assert.match(await $('.adult-gap').innerText(),/10:00 AM to 12:00 PM/)
          assert.match(await $('.adult-lines').innerText(),/15 min after Lunch/)
          assert.match(await $('.adult-advice').innerText(),/near home/)
          assert.ok(await $('.adult-scale i').evaluateAll(list=>list.every(el=>el.offsetHeight<=el.parentElement.offsetHeight+1)))
          assert.match(await $('.adult-advice').innerText(),/Lunch/)
          assert.equal(await $('.adult-window').count(),1)
          assert.equal(await $('.adult-track').first().locator('i').count(),3)
          assert.ok(await $('.adult-track').count()>1)
          if(width===402||width===1080){
            await $('.adult-timeline summary').click()
            assert.match(await $('.adult-timeline').innerText(),/Team call/)
            await $('.adult-timeline summary').click()
          }
        }
        const nextRows=$('.calendar-brief .next-up button')
        if(kind==='family'&&i===0){
          assert.deepEqual(await $('.calendar-brief .calendar-note + .next-up b').allTextContents(),people)
          assert.deepEqual(await nextRows.locator('span').allTextContents(),events.map(e=>e.title))
          assert.ok(await nextRows.evaluateAll(rows=>rows.every(r=>r.offsetHeight>=44&&r.scrollWidth<=r.clientWidth+1)))
        }else assert.equal(await nextRows.count(),0)
        const brief=await $('.calendar-brief').boundingBox(),main=await $('.calendar-main').boundingBox()
        if(width>=960&&width>height){
          assert.ok(brief.x+brief.width<main.x&&main.width>brief.width*1.8)
        }else assert.ok(brief.y+brief.height<=main.y+1)
        assert.ok(await body.evaluate(el=>el.scrollWidth<=el.clientWidth+2),'Calendar overflow '+width)
        assert.equal(await $('.kids-day').count(),!i&&['person3','person4'].includes(kind)?1:0)
        if(!i&&['person3','person4'].includes(kind)){
          assert.equal(await $('.kid-next strong').innerText(),'Gymnastics')
          assert.equal(await $('.kid-next').innerText(),'Today, you have Gymnastics at 9:00 AM.')
          assert.doesNotMatch(await $('.calendar-brief').innerText(),/Earlier|Breakfast at|Library story|Bedtime|shoes|Try this/)
          assert.equal(await $('.park-quote').count(),0)
          assert.equal(await $('.routine button').count(),4)
          if(kind==='person3'&&width===402){
            await $('.kid-advice .assistant-credit').waitFor()
            for(const row of await $('.routine button').all())await row.click()
            await $('.finish').waitFor()
            assert.equal(await $('.routine-progress [data-earned=true]').count(),4)
            await $('.park-connect button').nth(1).click()
            await $('.park-connect button').first().click()
            await $('.finish').waitFor()
            for(const row of await $('.routine button').all())await row.click()
          }
        }
        if(!i||width===1440&&height===900)await shot(kind+i)
      }
    }
    await $('.park-sheet header button').click()
    if(width===402||width===1080||width===1440&&height===900){
      try{
        await p.clock.setFixedTime(morning+13*3600000)
        await $('.park-people button').nth(2).click()
        await $('.kid-advice').waitFor()
        assert.equal(await $('.routine').count(),0)
        assert.match(await $('.kid-next').innerText(),/Tomorrow/)
        assert.equal(await $('.kid-next strong').innerText(),'School')
        assert.match(await $('.kid-advice').innerText(),/quiet challenge/)
        assert.doesNotMatch(await $('.kid-advice').innerText(),/gymnastics|tall letter I|water bottle/i)
        await shot('evening')
        await $('.park-people button').nth(1).click()
        await $('.adult-day').waitFor()
        assert.match(await $('.adult-hello').innerText(),/Good evening, Jordan. Nothing else scheduled tonight/)
        assert.match(await $('.adult-lines').innerText(),/Tomorrow · 9:00 AM.*Coffee/)
        await shot('wind-down')
        await $('.park-sheet header button').click()
      }finally{await p.clock.setFixedTime(morning)}
    }
  }
  async function checkPanels(width){
    if(width===402||width===1080){
      await p.evaluate(()=>window.setMediaActive(false))
      await $('.media-tab').waitFor({state:'detached'})
      assert.equal(await $('.park-people').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),4)
      for(const id of ['upcoming','weather']){
        await $('.fold-'+id+' .fold-toggle').click()
        assert.ok((await $('#'+id+'-body').boundingBox()).height<1)
        const card=await $('.fold-'+id).boundingBox()
        const header=await $('.fold-'+id+' .fold-toggle').boundingBox()
        assert.ok(card.height-header.height<5,'Collapsed card fits the heading')
        if(id==='upcoming')assert.ok((await $('.fold-weather').boundingBox()).height>card.height)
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
  for(const [width,height] of [[1080,1920],[720,1280],[1440,2560],[402,874],[440,956],[768,1024],[820,1180],[1024,1366],[1024,768],[1024,550],[720,720],[1280,600],[1440,900],[1920,1080],[390,844],[320,568],[844,390]]){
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
    assert.equal(await $('nav [aria-label*="full screen" i]').count(),0)
    assert.equal(await $('nav .story-link').innerText(),'')
    const layout=await $('.park-layout').boundingBox()
    assert.ok(Math.abs(layout.y-(height-layout.y-layout.height))<1,'Equal vertical margins')
    const story=await $('nav .story-link').boundingBox()
    const gear=await $('nav [aria-label="Display settings"]').first().boundingBox()
    assert.equal(story.width,gear.width)
    assert.equal(story.height,gear.height)
    assert.equal(story.y,gear.y)
    {
      const left=await $('.fold-upcoming').boundingBox(),right=await $('.fold-weather').boundingBox()
      assert.ok(left.x+left.width+5<=right.x&&Math.abs(left.y-right.y)<1,'Card columns at '+width+'×'+height)
      const nav=await $('nav').boundingBox()
      assert.ok(right.y>=nav.y+nav.height+4,'Weather clears controls at '+width+'×'+height)
      assert.ok(Math.min(left.height,right.height)>70)
      assert.ok(Math.abs(left.height-right.height)<1,'Equal heights at '+width+'×'+height)
      assert.ok(Math.abs(layout.y-nav.y)<1)
    }
    console.log(width,height,deviceScaleFactor,dims)
    assert.ok(dims[1]>=5)
    if([402,720,1080,1440].includes(width)&&height>width){
      await $('nav .story-link').click()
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
          const limit=document.querySelector('.park-bar').getBoundingClientRect().top
          return [...document.querySelectorAll('.fold-body>div')].every(el=>{
            el.scrollTop=40
            return el.scrollTop===40&&el.closest('.fold-card').getBoundingClientRect().bottom<limit
          })
        }))
      }finally{
        await p.evaluate(()=>document.querySelectorAll('.fold-body>div').forEach(el=>el.lastElementChild.remove()))
      }
    }
    await checkHomeAndCalendars(width,height)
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
    assert.equal(await $('.briefing-status').getAttribute('open'),null)
    await $('.park-sheet header button').click()
    await $('button[aria-label="Display settings"]').click()
    assert.equal(await $('.display-settings input').count(),6)
    await $('.system-fold>summary').click()
    await $('.system-details .nexus-alert').first().waitFor()
    assert.doesNotMatch(await $('.brief-strip').textContent(),/low battery/)
    assert.ok((await $('.system-fold>small').innerText()).startsWith(width+' × '+height+' CSS px'))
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
    assert.equal(await $('nav [aria-label*="full screen" i]').count(),0)
    await p.waitForTimeout(400)
    await $('nav .story-link').click()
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
    await checkHomeAndCalendars(width,height)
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
  await $('.scene-icons button').filter({hasText:'Original'}).click()
  assert.equal(await $('nav .story-link').count(),0)
  await $('.scene-icons button').filter({hasText:'Juneteenth'}).click()
  await $('nav .story-link').click()
  await $('.story-reader[open] article').waitFor()
  const tale=await $('.story-reader article').innerText()
  await p.keyboard.press('Escape')
  await $('.explore-readings').waitFor()
  if(process.env.WALL_SHOTS)await p.screenshot({path:process.env.WALL_SHOTS+'/explore.jpg'})
  await $('.switch').click()
  await $('nav .story-link').click()
  assert.equal(await $('.story-reader article').innerText(),tale)
  await p.keyboard.press('Escape')
  await $('button[aria-label="Display settings"]').click()
  await $('.row-choice button').last().click()
  await $('.timing-actions button').last().click()
  await $('.next-up[data-first=time]').waitFor()
  if(process.env.WALL_SHOTS)await p.screenshot({path:process.env.WALL_SHOTS+'/time-first.jpg'})
  await $('.park-shared button:last-child').click()
  await $('.calendar-brief .next-up[data-first=time] button').nth(1).click()
  assert.match(await $('.park-detail').first().innerText(),/Bring notes for School conference/)
  await $('.category-picker select').selectOption('Call')
  await $('.park-sheet header button').click()
  assert.equal(await $('.identity .next-up button i').nth(1).innerText(),'Call')
  await $('.identity .next-up button').nth(1).click()
  await $('.category-picker select').selectOption('')
  await $('.park-sheet header button').click()
  assert.equal(await $('.identity .next-up button i').nth(1).innerText(),'School')
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})()
