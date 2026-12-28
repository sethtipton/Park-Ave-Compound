// The installed copy runs from a private directory outside the development tree.
import {createServer} from 'node:https'
import {fileURLToPath} from 'node:url'
import backend from './backend.cjs'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
import {createReadStream,readFileSync,readdirSync} from 'node:fs'
import {networkInterfaces} from 'node:os'
import {execFileSync} from 'node:child_process'
import {timingSafeEqual} from 'node:crypto'
import {extname} from 'node:path'

const read=name=>readFileSync(new URL(name,import.meta.url))
const {ip,device,router,mac,hostname}=JSON.parse(read('network.json'))
const authorities=[ip,hostname].map(x=>x.toLowerCase()+':4479')
const expected=Buffer.from('Basic '+Buffer.from('park:'+read('password').toString().trim()).toString('base64'))
function home(){
  try{
    if(!networkInterfaces()[device]?.some(n=>n.address===ip&&n.netmask==='255.255.255.0'))return false
    const arp=execFileSync('/usr/sbin/arp',['-n',router],{encoding:'utf8',timeout:1500})
    return arp.includes(' at '+mac+' on '+device+' ')
  }catch{return false}
}
const files=new Map([['/','index.html'],['/glass-lab','index.html'],['/compound.glb','compound.glb'],['/surroundings.glb','surroundings.glb']])
for(const dir of ['assets','scenes']){
  for(const name of readdirSync(new URL('web/'+dir+'/',import.meta.url))){
    if(/^[\w.-]+\.(js|css|glb|jpg)$/.test(name))files.set('/'+dir+'/'+name,dir+'/'+name)
  }
}
const types={".jpg":"image/jpeg",'.js':'text/javascript','.css':'text/css','.html':'text/html; charset=utf-8','.glb':'model/gltf-binary'}
// Dispatch only after TLS, network, origin, method and password checks below.
// Preserve the local middleware contract without a second listening port.
let paths
const local='127.0.0.1:4478'
function proxy(req,res){
  const headers={host:local,origin:'http://'+local,'sec-fetch-site':'same-origin'}
  for(const key of ['view','hours','profile','calendars','command','player']){
    const h='x-park-'+key
    if(req.headers[h])headers[h]=req.headers[h]
  }
  const internal={method:req.method,url:req.url,headers,socket:{remoteAddress:'127.0.0.1',localPort:4478}}
  Promise.resolve().then(()=>paths.get(req.url)(internal,res)).catch(()=>{
    if(res.headersSent)res.destroy()
    else res.writeHead(503).end()
  })
}
const subnet=ip.slice(0,ip.lastIndexOf('.')+1)
let trusted=home()
const server=createServer({key:read('server.key'),cert:read('server.pem'),minVersion:'TLSv1.2'},(req,res)=>{
  const h=req.headers,host=h.host?.toLowerCase(),origin='https://'+host
  res.setHeader('Cache-Control','private, no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('Content-Security-Policy',"default-src 'self'; connect-src 'self' blob: data:; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
  if(!trusted||!authorities.includes(host)||(h.origin&&h.origin!==origin)||
    (h['sec-fetch-site']&&!['same-origin','none'].includes(h['sec-fetch-site']))||
    (req.method!=='GET'&&!(req.method==='POST'&&req.url==='/park-media'&&h.origin===origin&&h['sec-fetch-site']==='same-origin')))
    return res.writeHead(403).end()
  const auth=Buffer.from(h.authorization||'')
  if(auth.length!==expected.length||!timingSafeEqual(auth,expected))
    return res.writeHead(401,{'WWW-Authenticate':'Basic realm="Park Avenue"'}).end()
  if(paths.has(req.url))return proxy(req,res)
  const file=files.get(req.url)
  if(!file)return res.writeHead(404).end()
  res.setHeader('Content-Type',types[extname(file)])
  createReadStream(new URL('web/'+file,import.meta.url)).on('error',()=>res.destroy()).pipe(res)
})
server.on('connection',socket=>{
  const addr=socket.remoteAddress||''
  if(!trusted||!addr.startsWith(subnet)||addr===router||addr===subnet+'0'||addr===subnet+'255')socket.destroy()
})
if(!trusted)process.exit(1)
paths=backend.routes()
server.listen(4479,ip)
setInterval(()=>{trusted=home();if(!trusted)process.exit(1)},5000)
