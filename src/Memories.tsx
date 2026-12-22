import {useEffect,useState,useRef} from 'react'
import {Icon} from './display'

type Entry={highlight?:string,name:string,file:string,date:string,focus?:string,zoom?:number,captionTop?:boolean}
type Slide=Entry & {src:string,id?:number}
const views:Slide[]=[
  {date:'Model view',file:'',src:'./memories/lake.jpg',name:'By the lake'},
  {date:'Model view',file:'',src:'./memories/porch.jpg',name:'Ferguson at dusk'},
  {date:'Model view',file:'',src:'./memories/garden.jpg',name:'The backyard'}
]

// Blobs stay in the display browser. Never send a selected file to the host.
function album(files?:File[],remove?:number){
  return new Promise<{id:number,file:File}[]>((resolve,reject)=>{
    const request=indexedDB.open('ferguson.memories',1)
    request.onupgradeneeded=()=>request.result.createObjectStore('photos',{keyPath:'id',autoIncrement:true})
    request.onerror=()=>reject(request.error)
    request.onsuccess=()=>{
      const db=request.result
      const tx=db.transaction('photos',files||remove?'readwrite':'readonly')
      const store=tx.objectStore('photos')
      files?.forEach(file=>store.add({file}))
      if(remove)store.delete(remove)
      const items=store.getAll()
      tx.oncomplete=()=>resolve(items.result)
      tx.onabort=()=>reject(tx.error)
      db.close()
    }
  })
}

const captionKey='ferguson.captions.v1'
export function Memories({open,toggle}:{open:boolean,toggle:()=>void}){
  const input=useRef<HTMLInputElement>(null)
  const frame=useRef<HTMLButtonElement>(null)
  const [shared,setShared]=useState<Slide[]>([])
  const [photos,setPhotos]=useState<Slide[]>([])
  const [index,show]=useState(0)
  const [error,warn]=useState('')
  const [visible,setVisible]=useState(false)
  const [paused,pause]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [editing,edit]=useState(false)
  const [captions,setCaptions]=useState<Record<string,string>>(()=>{
    try{return JSON.parse(localStorage.getItem(captionKey)??'{}')??{}}catch{return {}}
  })
  const slides=[...shared,...photos]
  const count=slides.length
  const slide=slides[index]
  const key=slide?.id?'local-'+slide.id:slide?.file||slide?.src
  const caption=captions[key]??slide?.name
  const highlight=slide?.highlight
  useEffect(()=>{
    fetch('./memories/album.json').then(async r=>{
      const entries:Entry[]=await r.json()
      if(!entries.length)throw Error()
      setShared(entries.map(e=>({...e,src:'./memories/'+e.file.slice(4,8)+'.jpg'})))
    }).catch(()=>setShared(views))
    void load()
    const observer=new IntersectionObserver(([entry])=>setVisible(entry.isIntersecting))
    observer.observe(frame.current!)
    return ()=>observer.disconnect()
  },[])
  useEffect(()=>()=>photos.forEach(p=>URL.revokeObjectURL(p.src)),[photos])
  useEffect(()=>{if(!open)edit(false)},[open])
  useEffect(()=>{
    if(paused||!visible||editing||count<2)return
    const timer=setInterval(()=>{if(!document.hidden)show(i=>(i+1)%count)},8000)
    return ()=>clearInterval(timer)
  },[paused,visible,editing,count,index,open])
  async function load(files?:File[],remove?:number){
    try{
      const items=await album(files,remove)
      if(files||remove)show(files?shared.length+items.length-files.length:0)
      setPhotos(items.map(({id,file})=>({id,src:URL.createObjectURL(file),file:file.name,
        name:file.name.replace(/\.[^.]+$/,''),date:'Local photo'})))
      warn('')
    }catch{warn('Photo storage unavailable. Check browser storage.')}
  }
  // Decode before displaying. Keep the last frame beneath the incoming fade.
  const [frames,display]=useState<Slide[]>([])
  useEffect(()=>{
    if(!slide)return
    let current=true
    const image=new Image()
    image.src=slide.src
    image.decode().then(()=>{
      if(current)display(old=>[...old.slice(-1).filter(s=>s.src!==slide.src),slide])
    }).catch(()=>{if(current)warn('Unable to display '+slide.file)})
    return ()=>{current=false}
  },[slide])
  return <div className="album">
    <button ref={frame} className="picture" onClick={toggle} aria-label={open?'Shrink photo':'Open photo'}>
      {frames.map(item=><span className="memory-frame" key={item.src} aria-hidden={slide?.src!==item.src}>
        <img src={item.src} alt={item===slide?caption:item.name} style={{
          objectPosition:item.focus,transformOrigin:item.focus,transform:item.zoom?'scale('+item.zoom+')':undefined
        }}/>
      </span>)}
      {slide&&<span key={key} className={'memory-caption'+(slide.captionTop?' top':'')}>
        {highlight&&caption.endsWith(highlight)?<>{caption.slice(0,-highlight.length)}<strong>{highlight}</strong></>:caption}
        <small>{slide.date}</small>
      </span>}
    </button>
    {open&&slide&&<>
      <div className="album-controls">
        <button disabled={editing} aria-label="Previous photo" onClick={()=>show((index+count-1)%count)}><Icon name="next"/></button>
        <span>{index+1} / {count}<small>{slide.file}</small></span>
        <button disabled={editing} aria-label="Next photo" onClick={()=>show((index+1)%count)}><Icon name="next"/></button>
      </div>
      {editing?<form className="caption-form" onSubmit={e=>{
        e.preventDefault()
        const text=String(new FormData(e.currentTarget).get('caption')).trim()
        const next={...captions,[key]:text||slide.name}
        try{localStorage.setItem(captionKey,JSON.stringify(next));setCaptions(next);edit(false);warn('')}
        catch{warn('Could not save the caption.')}
      }}>
        <input aria-label="Photo caption" name="caption" autoFocus maxLength={64} defaultValue={caption}/>
        <button type="button" onClick={()=>edit(false)}>Cancel</button><button>Save caption</button>
      </form>:<div className="album-add">
        <button onClick={()=>pause(!paused)}>{paused?'Play':'Pause'}</button>
        <button onClick={()=>edit(true)}>Edit caption</button>
        <button onClick={()=>input.current?.click()}><Icon name="plus"/>Add photos</button>
        {slide.id&&<button onClick={()=>void load(undefined,slide.id)}>Remove</button>}
      </div>}
      <input hidden ref={input} type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={e=>{
        const files=Array.from(e.target.files??[])
        e.target.value=''
        if(files.some(f=>!['image/jpeg','image/png','image/webp'].includes(f.type)))return warn('Choose JPEG, PNG or WebP files.')
        if(files.length)void load(files)
      }}/>
      <small>Caption edits and added photos stay in this browser.</small>
      {error&&<span role="alert">{error}</span>}
    </>}
  </div>
}
