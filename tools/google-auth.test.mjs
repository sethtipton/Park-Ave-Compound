import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,statSync,existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {googleAuth} from './google-auth.mjs'

test('Google callback requires the original browser, fresh state, PKCE and read-only grant',async t=>{
  const dir=mkdtempSync(tmpdir()+'/park-auth-')
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  let options,grant,exchange
  const handler=googleAuth(dir,()=>({
    generateCodeVerifierAsync:async()=>({codeVerifier:'proof',codeChallenge:'test'}),
    generateAuthUrl:o=>{options=o;return 'https://accounts.google.com'},
    getToken:async o=>{exchange=o;return {tokens:{scope:grant,refresh_token:'test'}}}
  }))
  async function run(url,cookie){
    const res={setHeader(k,v){this[k]=v},writeHead(status){this.status=status;return this},end(){}}
    await handler({url,method:'GET',socket:{remoteAddress:'127.0.0.1'},headers:{host:'127.0.0.1:4478',cookie}},res)
    return res
  }
  for(const valid of [false,true]){
    const r=await run('/oauth/google/start')
    assert.equal(r.status,303)
    assert.equal(options.scope,'https://www.googleapis.com/auth/calendar.events.readonly')
    grant=valid?options.scope:'broader'
    const url='/oauth/google/callback?code=test&state='+options.state
    const cookie=r['Set-Cookie'].split(';')[0]
    assert.equal((await run(url)).status,400)
    assert.equal((await run(url,cookie)).status,valid?303:403)
    assert.equal(exchange.codeVerifier,'proof')
    assert.equal((await run(url,cookie)).status,400)
    assert.equal(existsSync(dir+'/google-token.json'),valid)
  }
  assert.equal(statSync(dir+'/google-token.json').mode&0o777,0o600)
})
