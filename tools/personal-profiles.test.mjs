import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {personalProfiles} from './personal-profiles.mjs'
import {dayBriefing} from './briefing.mjs'

const host='127.0.0.1:4478'
const headers={host,origin:'http://'+host,'x-park-view':'profile','x-park-profile':'A','content-type':'application/json'}
const socket={remoteAddress:'127.0.0.1'}
const response=()=>({setHeader(){},writeHead(code){this.code=code;return this},end(body){return {code:this.code,value:JSON.parse(body)}}})
test('Markdown profiles reload changes and isolate names and unrecognized sections',t=>{
  const dir=mkdtempSync(join(tmpdir(),'park-test-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const {get}=personalProfiles(dir,()=>[{person:'A'},{person:'B'}])
  const save=text=>writeFileSync(join(dir,'A.md'),text)
  save('# A\r\n## About me\r\nReader\r\n## Private notes\nIgnore\n## Favorite quotes\nOne\nTwo')
  const first=get('A')
  assert.deepEqual(first.fields,{bio:'Reader',quotes:'One\nTwo'})
  assert.deepEqual(get('B').fields,{})
  assert.throws(()=>get('../A'))
  assert.throws(()=>get('C'))
  save('## About me\nWriter')
  assert.notEqual(get('A').revision,first.revision)
  assert.deepEqual(get('A').fields,{bio:'Writer'})
})
test('local personal tips use the selected profile, visible calendar copy and saved quote only',async()=>{
  const inputs=[]
  let revision='a'
  const calendar={days:['2026-12-23T00:00:00-05:00','2026-12-24T00:00:00-05:00'],profiles:['A','B'],
    sources:[{person:'A',label:'Hidden'},{person:'A',label:'Visible'}],
    events:[{start:'2026-12-23',end:'2026-12-24',sources:[0,1],title:'Private',copies:{1:{title:'Reading'}},allDay:true}]}
  const handler=dayBriefing(()=>({status:'Live',rows:[],weather:{condition:'cloudy'}}),()=>calendar,async(url,options)=>{
    const body=JSON.parse(options.body)
    inputs.push(JSON.parse(body.messages[1].content))
    return {ok:true,json:async()=>({message:{content:JSON.stringify({brief:'A reading day.',suggestion:revision==='c'?'Finish before the wind picks up.':'Mark a page.',selection:1})}})}
  },()=>Date.parse('2026-12-23T16:00Z'),name=>{
    assert.equal(name,'A')
    return {revision,fields:{interests:'Books',quotes:'One favorite'}}
  })
  const call=()=>handler({socket,method:'GET',headers:{...headers,'x-park-view':'day','x-park-calendars':'["Visible"]'}},response())
  assert.equal((await call()).value.A.thought,'One favorite')
  assert.equal(inputs[0].profile.interests,'Books')
  assert.equal(inputs[0].agenda[0].title,'Reading')
  assert.doesNotMatch(JSON.stringify(inputs),/Private|cloudy/)
  await call()
  assert.equal(inputs.length,1)
  revision='b'
  await call()
  assert.equal(inputs.length,2)
  revision='c'
  assert.equal((await call()).value.A.status,'offline')
})
