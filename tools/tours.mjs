import {createServer} from 'node:http'
import {randomBytes} from 'node:crypto'
import {readFileSync,existsSync,mkdirSync,writeFileSync,unlinkSync} from 'node:fs'
import {extname} from 'node:path'
import {once} from 'node:events'
import {spawn,execFileSync} from 'node:child_process'
import {pathToFileURL} from 'node:url'
import {guestFiles} from './guest.mjs'

const key=()=>randomBytes(24).toString('base64url')
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.glb':'model/gltf-binary','.jpg':'image/jpeg'}
export function tourServer(routes,expires=Infinity){
  return createServer((req,res)=>{
    res.setHeader('Cache-Control','private, no-store')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('X-Robots-Tag','noindex, nofollow, noarchive')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self' blob:; worker-src blob:; frame-ancestors 'none'; base-uri 'none'")
    const [,token,...parts]=req.url.split('?')[0].split('/')
    const file=parts.join('/')||'index.html'
    const body=routes.get(token)?.get(file)
    if(!body||!parts.length||Date.now()>=expires||!['GET','HEAD'].includes(req.method)){
      res.writeHead(404).end()
      return
    }
    res.writeHead(200,{'Content-Type':types[extname(file)],'Content-Length':body.length})
    res.end(req.method==='HEAD'?undefined:body)
  })
}

function lanAddress(){
  const nic=execFileSync('/sbin/route',['-n','get','default'],{encoding:'utf8'}).match(/interface: (en\d+)/)?.[1]
  const ip=nic&&execFileSync('/usr/sbin/ipconfig',['getifaddr',nic],{encoding:'utf8'}).trim()
  if(!/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip))throw Error('Connect to your trusted home network first.')
  return ip
}

// A double-clickable local stop switch also works for tours launched outside Terminal.
function stopSwitch(name,stop){
  mkdirSync('.local',{recursive:true})
  const path='.local/'+name+'.running'
  writeFileSync(path,'Remove this file to stop sharing.\n')
  const timer=setInterval(()=>{if(!existsSync(path)){clearInterval(timer);stop()}},500)
  timer.unref()
  process.on('exit',()=>{if(existsSync(path))unlinkSync(path)})
}

export async function pair(remote,ids={park:key(),lake:key(),menu:key()}){
  const {park,lake,menu}=ids
  const gallery=new Map()
  for(const file of ['park-ave.jpg','ferguson.jpg'])gallery.set(file,readFileSync('tools/gallery/'+file))
  let html=readFileSync('tools/gallery/index.html','utf8').replace('../PARK/','../'+park+'/').replace('../LAKE/','../'+lake+'/')
  if(remote)html=html.replace('Home Wi-Fi','Guest tours')
  gallery.set('index.html',Buffer.from(html))
  return {routes:new Map([[menu,gallery],[park,await guestFiles('park-ave')],[lake,await guestFiles('ferguson')]]),ids}
}

async function wifi(){
  const address=lanAddress()
  const {routes,ids:{menu}}=await pair(false)
  const server=tourServer(routes)
  server.listen(4480,address)
  await once(server,'listening')
  stopSwitch('wifi',()=>{server.close();server.closeAllConnections()})
  console.log('Home Wi-Fi only · Stop with Control-C\nhttp://'+address+':4480/'+menu+'/')
}

async function share(trip=false){
  const token=key()
  const {routes,ids}=trip?await pair(true):{routes:new Map([[token,await guestFiles('ferguson')]]),ids:{lake:token}}
  const expires=Date.now()+(trip?168:1)*3600000
  const server=tourServer(routes,expires)
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const child=spawn('cloudflared',['tunnel','--no-autoupdate','--url','http://127.0.0.1:'+server.address().port],{stdio:['ignore','ignore','pipe']})
  let stopped=false,printed=false,log=''
  function stop(){
    if(stopped)return
    stopped=true
    server.close()
    server.closeAllConnections()
    child.kill()
    clearTimeout(timeout)
    clearTimeout(startup)
    console.log('Guest sharing stopped.')
  }
  stopSwitch(trip?'trip-guest':'ferguson-guest',stop)
  const timeout=setTimeout(stop,expires-Date.now())
  const startup=setTimeout(()=>{console.error('Tunnel did not start. Check your connection.');stop()},60000)
  for(const sig of ['SIGINT','SIGTERM','SIGHUP'])process.once(sig,stop)
  child.on('error',err=>{console.error(err.message);process.exitCode=1;stop()})
  child.on('exit',()=>{if(!stopped){console.error('Tunnel closed unexpectedly.');process.exitCode=1;stop()}})
  child.stderr.on('data',chunk=>{
    if(printed||stopped)return
    log=(log+chunk).slice(-8192)
    const origin=log.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com\b/)?.[0]
    if(!origin)return
    printed=true
    clearTimeout(startup)
    const links=Object.entries(ids).map(([id,path])=>id+'  '+origin+'/'+path+'/')
    const notice='Guest access ends by '+new Date(expires).toLocaleString()+' · Control-C to stop now'
    console.log([notice,...links].join('\n'))
    if(trip)writeFileSync('.local/trip-links.txt',[notice,...links].join('\n')+'\n',{mode:0o600})

  })
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  if(process.argv[2]==='wifi')await wifi()
  else if(process.argv[2]==='share-ferguson')await share()
  else if(process.argv[2]==='share-week')await share(true)
  else throw Error('Choose wifi, share-week or share-ferguson')
}
