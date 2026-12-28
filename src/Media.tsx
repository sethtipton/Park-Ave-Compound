import {useEffect,useState} from 'react'
type Player={id:string,name:string,state:string,controls:string[],muted?:boolean,volume:number|null,title?:string,artist?:string,source?:string}
const names:Record<string,string>={previous:'Previous',play:'Play',pause:'Pause',next:'Next',mute:'Mute',quieter:'Volume −',louder:'Volume +',on:'Power on',off:'Power off'}
export function Media(){
 const [devices,set]=useState<Player[]>(),[busy,lock]=useState(''),[error,warn]=useState(''),[refresh,reload]=useState(0)
 useEffect(()=>{
   const controller=new AbortController()
   let timer:number
   async function poll(){
     try{
       if(document.hidden)return
       const res=await fetch('/park-media',{headers:{'X-Park-View':'media'},signal:controller.signal})
       if(!res.ok)throw Error()
       const items:Player[]=await res.json()
       if(!controller.signal.aborted)set(items)
     }catch{if(!controller.signal.aborted)set([])}
     finally{if(!controller.signal.aborted)timer=window.setTimeout(poll,5000)}
   }
   poll()
   return ()=>{controller.abort();clearTimeout(timer)}
 },[refresh])
 async function command(id:string,key:string){
   if(busy)return
   lock(id);warn('')
   try{
     const res=await fetch('/park-media',{method:'POST',headers:{'X-Park-View':'media','X-Park-Player':id,'X-Park-Command':key}})
     if(!res.ok)throw Error()
   }catch{warn('Could not confirm that command. Check the device and try again.')}
   finally{lock('');reload(n=>n+1)}
 }
 return <div className="media-panel">
   {!devices?<p>Checking players…</p>:!devices.length?<p>No media players available. Check the Home Assistant connection.</p>:null}
   {error&&<p role="alert">{error}</p>}
   {devices?.map(d=><article key={d.id} aria-busy={busy===d.id}>
     <div><b>{d.name}</b><small>{d.state.replaceAll('_',' ')}{d.volume!=null?' · '+(d.muted?'Muted':d.volume+'%'):''}</small></div>
     {d.title&&<h3>{d.title}</h3>}
     <span>{[d.artist,d.source].filter(Boolean).join(' · ')}</span>
     {d.controls.length?<footer>{d.controls.map(key=><button key={key} disabled={!!busy} onClick={()=>command(d.id,key)}>{key==='mute'&&d.muted?'Unmute':names[key]}</button>)}</footer>:<small>No controls reported in this state</small>}
   </article>)}
 </div>
}
