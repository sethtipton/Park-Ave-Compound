// Private dashboard only. No arbitrary service names or entity IDs cross the bridge.
const actions={
  play:[16384,'media_play'],pause:[1,'media_pause'],previous:[16,'media_previous_track'],
  next:[32,'media_next_track'],mute:[8,'volume_mute'],quieter:[1024,'volume_down'],
  louder:[1024,'volume_up'],on:[128,'turn_on'],off:[256,'turn_off']
}
export function player({entity_id:id,state,attributes:a={}}){
  if(!/^media_player\.[a-z0-9_]+$/.test(id))return
  const features=Number(a.supported_features)||0
  const name=a.friendly_name||id.slice(13).replaceAll('_',' ')
  const active=!['off','unavailable','unknown','standby'].includes(state)
  const controls=Object.keys(actions).filter(k=>{
    if(!(features&actions[k][0]))return false
    if(!active)return k==='on'&&['off','standby'].includes(state)
    if(k==='mute'&&typeof a.is_volume_muted!=='boolean')return false
    if(k==='pause')return state==='playing'
    if(k==='play')return state!=='playing'
    return k!=='on'
  })
  return {id,name,state,controls,muted:active&&a.is_volume_muted,
    volume:active&&Number.isFinite(a.volume_level)?Math.round(a.volume_level*100):null,
    title:active?a.media_title:undefined,artist:active?a.media_artist:undefined,
    source:active?a.app_name||a.source:undefined}
}
export const mediaOn=state=>['on','playing','paused','buffering'].includes(state)

export function media({url,token},request=fetch){
  const api=url?.replace(/^ws/,'http').replace(/websocket$/,'')
  const get=async(path,data)=>{
    const response=await request(api+path,{method:data?'POST':'GET',redirect:'error',
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      signal:AbortSignal.timeout(6000),body:data?JSON.stringify(data):undefined})
    if(!response.ok)throw Error('Media unavailable')
    if(data){await response.body?.cancel();return}
    return response.json()
  }
  let pending,cache=[],until=0
  async function list(){
    if(Date.now()<until)return cache
    pending??=get('states').then(rows=>{
      const devices=rows.filter(r=>r.entity_id.startsWith('media_player.')).map(player).filter(Boolean)
      cache=devices.filter(p=>!['unknown','unavailable'].includes(p.state))
      until=Date.now()+3500
      return cache
    }).finally(()=>{pending=undefined})
    return pending
  }
  const handle=async(req,res)=>{
    res.setHeader('Cache-Control','private, no-store')
    const host=req.headers.host,post=req.method==='POST'
    const fail=code=>res.writeHead(code).end()
    if(!['127.0.0.1:4478','localhost:4478'].includes(host)||!['GET','POST'].includes(req.method)
      ||req.headers['x-park-view']!=='media'||req.headers['sec-fetch-site']!=='same-origin'
      ||(post&&req.headers.origin!=='http://'+host))return fail(403)
    if(!api||!token)return fail(503)
    try{
      if(!post)return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(await list()))
      const id=req.headers['x-park-player'],key=req.headers['x-park-command']
      if(!Object.hasOwn(actions,key)||!cache.some(p=>p.id===id))return fail(403)
      const device=player(await get('states/'+id))
      if(device?.id!==id||!device.controls.includes(key))return fail(409)
      await get('services/media_player/'+actions[key][1],{entity_id:id,...(key==='mute'?{is_volume_muted:!device.muted}:{})})
      until=0
      return fail(204)
    }catch{return fail(502)}
  }
  // Include currently unknown players in discovery so they can recover without a reload.
  handle.discover=async()=> (await get('states')).map(r=>r.entity_id).filter(id=>/^media_player\.[a-z0-9_]+$/.test(id))
  return handle
}
