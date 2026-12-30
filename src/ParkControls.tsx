import {useEffect,useRef,useState} from 'react'
import {defaultTiming,type Timing} from './flight'
import {NexusHealth,useHealth} from './NexusHealth'
import stories from './holidayStories.json'

export function savedTiming(){
  try{
    const saved=JSON.parse(localStorage.getItem('park-ave.timing')||'null')
    if(defaultTiming.every((s,i)=>saved[i].name===s.name&&Number.isInteger(saved[i].dwell)&&saved[i].dwell>=10&&saved[i].dwell<=240&&Number.isInteger(saved[i].travel)&&saved[i].travel>=3&&saved[i].travel<=30))return saved as Timing
  }catch{}
  return defaultTiming
}
function SystemDetails(){
  const health=useHealth()
  return <div className="system-details"><NexusHealth health={health}/><a className="glass-link" href="/glass-lab">Glass Lab ↗</a></div>
}
export function SettingsButton({timing,apply,timeFirst,changeRows}:{timing:Timing,apply:(t:Timing)=>void,timeFirst:boolean,changeRows:(v:boolean)=>void}){
  const dialog=useRef<HTMLDialogElement>(null)
  const [draft,set]=useState(timing)
  const [rowStyle,chooseRow]=useState(timeFirst)
  const [diagnostics,inspect]=useState(false)
  const [screenSize,resize]=useState('')
  useEffect(()=>{
    const measure=()=>resize(window.innerWidth+' × '+window.innerHeight+' CSS px · '+devicePixelRatio.toFixed(2)+'× pixel density')
    measure()
    window.addEventListener('resize',measure)
    return ()=>window.removeEventListener('resize',measure)
  },[])
  return <>
    <button className="full" title="Display settings" aria-label="Display settings" onClick={()=>{set(timing);chooseRow(timeFirst);dialog.current?.showModal()}}>
      <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden>
        <path d="M10 2h4l.6 2.6 2.2 1.2 2.5-.8 2 3.5-1.9 1.9v3.2l1.9 1.9-2 3.5-2.5-.8-2.2 1.2L14 22h-4l-.6-2.6-2.2-1.2-2.5.8-2-3.5 1.9-1.9v-3.2L2.7 8.5l2-3.5 2.5.8 2.2-1.2Z"/><circle cx="12" cy="12" r="3.4"/>
      </svg>
    </button>
    <dialog onClose={()=>inspect(false)} className="display-settings" ref={dialog} aria-label="Display settings">
      <header><h2>Display settings</h2><button onClick={()=>dialog.current?.close()} aria-label="Cancel">×</button></header>
      <fieldset className="row-choice"><legend>Upcoming events</legend>
        <button aria-pressed={!rowStyle} onClick={()=>chooseRow(false)}>Activity icons</button>
        <button aria-pressed={rowStyle} onClick={()=>chooseRow(true)}>Time first</button>
      </fieldset>
      <strong>Camera timing</strong>
      <p>Ambient and Explore Auto share these settings on this screen. After you drag the house, Auto resumes after 90 seconds of inactivity unless paused.</p>
      {draft.map((row,i)=><fieldset key={row.name}><legend>{row.name}</legend>
        {(['dwell','travel'] as const).map(key=><label key={key}>{key==='dwell'?'Slow pan':'Move to '+draft[(i+1)%3].name}
          <input type="range" min={key==='dwell'?10:3} max={key==='dwell'?240:30} step={key==='dwell'?5:1} value={row[key]}
           aria-label={row.name+' '+key} aria-valuetext={row[key]+' seconds'} onChange={e=>set(draft.map((v,j)=>i===j?{...v,[key]:e.target.valueAsNumber}:v))}/>
          <b>{row[key]}s</b></label>)}
      </fieldset>)}
      <div className="timing-actions"><button onClick={()=>{set(defaultTiming);chooseRow(false)}}>Defaults</button><button onClick={()=>{if(draft!==timing)apply(draft);changeRows(rowStyle);dialog.current?.close()}}>Save settings</button></div>
      <details className="system-fold" open={diagnostics} onToggle={e=>inspect(e.currentTarget.open)}>
        <summary>System details</summary>
        {diagnostics&&<><small>{screenSize}</small><SystemDetails/></>}
      </details>
    </dialog>
  </>
}
const shapes:Record<string,string>={
 Automatic:'M12 2v4m0 12v4M2 12h4m12 0h4M4 4l3 3m10 10 3 3M4 20l3-3M17 7l3-3M12 8a4 4 0 1 0 .1 0',
 Original:'M2 11 12 3l10 8M5 9v12h14V9M10 21v-7h4v7',
 Birthday:'M3 12h18v9H3ZM3 15q3 4 6 0 3 4 6 0 3 4 6 0M8 12V7m8 5V7M8 4V2m8 2V2',
 Anniversary:'M9 7a6 6 0 1 0 .1 0M15 7a6 6 0 1 0 .1 0',
 "Valentine's Day":'M12 21 4 13C-3 5 7 0 12 7 17 0 27 5 20 13Z',
 Easter:'M12 2C5 2-1 22 12 22S19 2 12 2ZM5 13l4-3 3 3 3-3 4 3M6 17h12',
 'Memorial Day':'M5 22V3m0 1q4-2 8 0t7 0v10q-4 2-7 0t-8 0',
 Juneteenth:'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z',
 'Independence Day':'M12 22V12m-8 5 5-5m6 0 5 5M2 9h5m10 0h5M5 3l4 3m6 0 4-3M12 2v4',
 Halloween:'M12 8C1 2-2 23 12 20 26 23 23 2 12 8Zm0 0q-2-4 2-6M7 12l2 1m8-1-2 1m-6 3 3 1 3-1',
 Thanksgiving:'M3 15Q5 3 21 4 21 20 9 20ZM3 22 17 8m-7 7V8m3 4h6',
 Christmas:'M12 2 5 11h3l-5 7h18l-5-7h3ZM12 18v4',
 Winter:'M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3M9 20l3-3 3 3',
 Spring:'M12 22v-9C6 14 3 11 3 6q9 0 9 7 0-10 9-10 0 9-9 10',
 Pride:'M2 18a10 10 0 0 1 20 0M6 18a6 6 0 0 1 12 0M10 18a2 2 0 0 1 4 0',
 Autumn:'M12 22v-6M2 10l6 1 4-9 4 9 6-1-5 9H7Z'
}
function SceneIcon({name}:{name:string}){
 return <svg width="24" height="24" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6" aria-hidden>
   <path d={shapes[name]??shapes.Birthday}/></svg>
}
export function StoryButton({theme}:{theme:string}){
 const ref=useRef<HTMLDialogElement>(null)
 const story=(stories as Record<string,string>)[theme]
 if(!story)return null
 const paragraphs=story.split('\n\n')
 return <>
   <button className="full story-link" aria-label={'Read about '+theme} title={'Read about '+theme} aria-haspopup="dialog" onClick={()=>{
     ref.current?.showModal()
     ref.current?.querySelector('article')?.scrollTo(0,0)
   }}>
     <SceneIcon name={theme}/>
   </button>
   <dialog key={theme} ref={ref} className="story-reader" aria-label={'Read about '+theme} onClick={e=>{if(e.target===ref.current)ref.current.close()}}>
     <header><SceneIcon name={theme}/><h2>{theme}</h2><button aria-label="Close story" onClick={()=>ref.current?.close()}>×</button></header>
     <article tabIndex={0}>{paragraphs.map((paragraph,i)=><p key={i}>{paragraph}</p>)}</article>
   </dialog>
 </>
}
export function SceneRow({names,mode,pick,models}:{names:string[],mode:string,pick:(s:string)=>void,models:string[]}){
 const placeholder=!models.includes(mode)
 return <div className="scene-library">
   <div className="scene-icons" role="group" aria-label="Scene">{names.map(name=>
     <button key={name} aria-pressed={name===mode} onClick={()=>pick(name)} title={name}>
       <SceneIcon name={name}/>{name}
     </button>)}</div>
   {placeholder&&<div className="scene-caption">Original house · model planned</div>}
 </div>
}
