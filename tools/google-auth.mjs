import {OAuth2Client} from 'google-auth-library'
import {randomBytes} from 'node:crypto'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {readFileSync,writeFileSync,renameSync} from 'node:fs'

const origin='http://127.0.0.1:4478'
const callback='/oauth/google/callback'
const scope='https://www.googleapis.com/auth/calendar.events.readonly'
const folder=join(homedir(),'.config','park-ave-digital-twin')
const read=(dir,file)=>JSON.parse(readFileSync(join(dir,file),'utf8'))
function client(dir){
  const {web}=read(dir,'google-client.json')
  if(!web.redirect_uris.includes(origin+callback))throw Error('Unexpected redirect URI')
  return new OAuth2Client(web.client_id,web.client_secret,origin+callback)
}

export function googleAuth(dir=folder,makeClient=client){
  const pending=new Map()
  return async(req,res,next)=>{
    const path=req.url.split('?')[0]
    if(!path.startsWith('/oauth/google/'))return next()
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('Content-Security-Policy',"default-src 'none'; frame-ancestors 'none'")
    const end=(status,text)=>res.writeHead(status,{'Content-Type':'text/plain; charset=utf-8'}).end(text)
    if(req.method!=='GET'||req.headers.host!=='127.0.0.1:4478'||req.socket.remoteAddress!=='127.0.0.1')return end(403,'Local access only')
    const redirect=location=>res.writeHead(303,{Location:location}).end()
    try{
      if(path==='/oauth/google/connected')return end(200,'Google Calendar authorization saved on this Mac. You can close this tab and return to the dashboard setup.')
      if(path==='/oauth/google/start'){
        const oauth=makeClient(dir)
        const {codeVerifier,codeChallenge}=await oauth.generateCodeVerifierAsync()
        const state=randomBytes(32).toString('base64url')
        const session=randomBytes(32).toString('base64url')
        for(const [key,value] of pending)if(value.until<Date.now())pending.delete(key)
        pending.set(state,{session,codeVerifier,until:Date.now()+15*60000})
        res.setHeader('Set-Cookie','parkOAuth='+session+'; HttpOnly; SameSite=Lax; Path=/oauth/google; Max-Age=900')
        return redirect(oauth.generateAuthUrl({scope,access_type:'offline',prompt:'consent',state,
          code_challenge:codeChallenge,code_challenge_method:'S256'}))
      }
      if(path!==callback)return end(404,'Not found')
      const query=new URL(req.url,origin).searchParams
      const state=query.get('state'),flow=pending.get(state)
      if(!flow||Date.now()>flow.until||!req.headers.cookie?.split(/; */).includes('parkOAuth='+flow.session))
        return end(400,'The sign-in session is missing or expired. Restart from the Mac dashboard.')
      pending.delete(state)
      res.setHeader('Set-Cookie','parkOAuth=; HttpOnly; SameSite=Lax; Path=/oauth/google; Max-Age=0')
      const code=query.get('code')
      if(!code||query.has('error'))return end(400,'Calendar access was not granted.')
      const {tokens}=await makeClient(dir).getToken({code,codeVerifier:flow.codeVerifier})
      if(!tokens.refresh_token||tokens.scope!==scope)return end(403,'Expected read-only calendar access. No new credentials saved.')
      const dest=join(dir,'google-token.json')
      const tmp=dest+'.'+randomBytes(8).toString('hex')
      writeFileSync(tmp,JSON.stringify({refresh_token:tokens.refresh_token,scope,created:Date.now()}),{mode:0o600,flag:'wx'})
      renameSync(tmp,dest)
      return redirect('/oauth/google/connected')
    }catch{return end(503,'Google Calendar setup could not finish. Check local credentials and try again.')}
  }
}

export function calendarClient(dir=folder){
  const saved=read(dir,'google-token.json')
  if(saved.scope!==scope||!saved.refresh_token)throw Error('Read-only authorization required')
  const oauth=client(dir)
  oauth.setCredentials({refresh_token:saved.refresh_token})
  return oauth
}
export function calendarSelection(){
  const {readOnly,calendars}=read(folder,'calendar-selection.json')
  if(readOnly!==true||!calendars?.length||calendars.some(c=>!c.id||!c.label))throw Error('Missing calendar selection')
  return calendars
}
