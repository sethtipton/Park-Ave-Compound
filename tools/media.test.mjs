import test from 'node:test'
import assert from 'node:assert/strict'
import {media,player} from './media.mjs'

test('players disclose current information and only relevant controls',()=>{
 const tv={entity_id:'media_player.tv',state:'off',attributes:{supported_features:385,media_title:'Old title'}}
 assert.deepEqual(player(tv).controls,['on'])
 assert.equal(player(tv).title,undefined)
 assert.equal(player({...tv,entity_id:'switch.tv'}),undefined)
 assert.deepEqual(player({...tv,state:'playing'}).controls,['pause','off'])
})
test('media writes require local origin, prior discovery and current support',async()=>{
 const tv={entity_id:'media_player.tv',state:'playing',attributes:{supported_features:9,is_volume_muted:false}}
 const sent=[]
 const handler=media({url:'ws://example.invalid/api/websocket',token:'test'},async(url,options)=>{
   if(options.method==='POST')sent.push([url,JSON.parse(options.body)])
   return {ok:true,json:()=>url.endsWith('/states')?[tv]:tv}
 })
 const host='127.0.0.1:4478'
 async function run(method,overrides={}){
   const headers={host,origin:'http://'+host,'sec-fetch-site':'same-origin','x-park-view':'media','x-park-player':tv.entity_id,'x-park-command':'mute',...overrides}
   let result
   await handler({method,headers},{setHeader(){},writeHead(status){result=status;return {end(){}}}})
   return result
 }
 assert.equal(await run('POST'),403)
 assert.equal(await run('GET'),200)
 for(const invalid of [{origin:'https://example.invalid'},{'x-park-command':'toggle'},{'x-park-player':'media_player.other'},{'sec-fetch-site':'cross-site'}])assert.equal(await run('POST',invalid),403)
 tv.state='off'
 assert.equal(await run('POST'),409)
 tv.state='playing'
 assert.equal(await run('POST'),204)
 assert.deepEqual(sent,[['http://example.invalid/api/services/media_player/volume_mute',{entity_id:tv.entity_id,is_volume_muted:true}]])
})

test('unreported players can recover but stay out of the media panel',async()=>{
 const players=['unknown','unavailable','off','on'].map(state=>({entity_id:'media_player.'+state,state}))
 const bridge=media({url:'ws://example.invalid/api/websocket',token:'test'},async()=>({
   ok:true,json:()=>[...players,{entity_id:'sensor.private',state:'on'}]
 }))
 assert.deepEqual(await bridge.discover(),players.map(p=>p.entity_id))
 let body
 await bridge({method:'GET',headers:{host:'127.0.0.1:4478','sec-fetch-site':'same-origin','x-park-view':'media'}},
   {setHeader(){},writeHead(status){assert.equal(status,200);return {end(value){body=JSON.parse(value)}}}})
 assert.deepEqual(body.map(p=>p.state),['off','on'])
})
