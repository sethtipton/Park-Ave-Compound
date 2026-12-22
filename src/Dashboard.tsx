import {useEffect,useRef,useState} from 'react'
import {Icon} from './display'
import {HomePreview} from './HomePreview'
import {Memories} from './Memories'
import {Agenda} from './Agenda'
import {usePanel} from './usePanel'
import './dashboard.css'

const widgets=[
  {name:'Home',icon:'house'},
  {name:'Calendar',icon:'calendar'},
  {name:'Photo Memories',icon:'scene'}
] as const
type Layout={order:number[],closed:number[],folded:number[]}
const key='ferguson.widgets.v2'
function restore():Layout{
  try{
    const data=JSON.parse(localStorage.getItem(key)??'null')
    if(data?.order.slice().sort().join()==='0,1,2'&&[data.order,data.closed,data.folded].every(
      list=>Array.isArray(list)&&list.every(id=>[0,1,2].includes(id))
    ))return {...data,order:[0,...data.order.filter((id:number)=>id!==0)]}
  }catch{}
  return {order:[0,1,2],closed:[],folded:[]}
}

export function Dashboard({explore,zone}:{explore:boolean,zone:string}){
  const [layout,set]=useState(restore)
  const {order,closed,folded}=layout
  const visible=order.filter(id=>!closed.includes(id))
  const movable=visible.filter(id=>id!==0)
  const [selected,select]=useState<number>()
  const [detail,expand]=useState(0)
  const {root,open,setOpen}=usePanel<HTMLDivElement>()
  const drag=useRef<{x:number,y:number,id:number}|null>(null)
  const dragged=useRef(false)
  const [target,aim]=useState<number>()
  useEffect(()=>{try{localStorage.setItem(key,JSON.stringify(layout))}catch{}},[layout])
  useEffect(()=>{setOpen(false);select(undefined)},[explore])
  useEffect(()=>{
    if(selected===undefined)return
    function dismiss(event:PointerEvent){
      if(!root.current?.contains(event.target as Node))select(undefined)
    }
    document.addEventListener('pointerdown',dismiss)
    return ()=>document.removeEventListener('pointerdown',dismiss)
  },[selected,root])
  function reveal(id:number){
    set({...layout,closed:closed.filter(n=>n!==id),folded:folded.filter(n=>n!==id)})
    select(id)
  }
  function move(from:number,to:number|undefined){
    if(from===0||to===0||from===to||to===undefined)return
    const next=order.filter(n=>n!==from)
    next.splice(order.indexOf(to),0,from)
    set({...layout,order:next})
    select(from)
  }
  const pick=(id:number)=><button key={id} aria-label={(closed.includes(id)?'Restore ':'Show ')+widgets[id].name}
    aria-pressed={!closed.includes(id)&&id===selected} onClick={()=>{setOpen(false);selected===id?select(undefined):reveal(id)}}>
    <Icon name={widgets[id].icon}/>{id===2?'Photos':widgets[id].name}
  </button>
  return <div className="widgets" ref={root} onKeyDown={e=>{if(e.key==='Escape'){setOpen(false);select(undefined)}}}>
    <div className="widget-picker">{order.map(pick)}</div>
    <div className="widget-row">
    {order.map(id=>{
      const {name,icon}=widgets[id]
      const foldedUp=folded.includes(id)
      const expanded=open&&detail===id
      function toggle(){expand(id);setOpen(!expanded)}
      function header(full:boolean,show:()=>void,time?:string){
        return <div className="widget-head">
          {id!==0&&movable.length>1&&<button className="handle" aria-label={'Move '+name} title="Drag or tap to swap Calendar and Photos"
            onPointerDown={e=>{
              e.currentTarget.setPointerCapture(e.pointerId)
              dragged.current=false
              drag.current={x:e.clientX,y:e.clientY,id}
            }}
            onPointerMove={e=>{
              if(drag.current?.id!==id||Math.hypot(e.clientX-drag.current.x,e.clientY-drag.current.y)<6)return
              const hit=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-widget]')
              aim(hit&&hit.dataset.widget!=='0'?Number(hit.dataset.widget):undefined)
            }}
            onPointerCancel={()=>{drag.current=null;aim(undefined)}}
            onPointerUp={e=>{
              if(!drag.current)return
              const dx=e.clientX-drag.current.x
              if(Math.hypot(dx,e.clientY-drag.current.y)>6){
                dragged.current=true
                const offset=visible.indexOf(id)+Math.sign(dx)
                move(id,target===id||target===undefined?visible[offset]:target)
              }
              drag.current=null;aim(undefined)
            }}
            onClick={e=>{
              if(e.detail===0||!dragged.current)move(id,movable.find(other=>other!==id))
            }}
            onKeyDown={e=>{
              if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
                e.preventDefault()
                move(id,visible[visible.indexOf(id)+(e.key==='ArrowLeft'?-1:1)])
              }
            }}><Icon name="grip"/></button>}
          <button className="widget-title" aria-expanded={full&&!foldedUp} onClick={()=>foldedUp?reveal(id):show()}>
            <Icon name={icon}/>{name}{time&&<small>{time}</small>}<Icon name="next"/>
          </button>
          <button aria-label={(foldedUp?'Expand ':'Collapse ')+name} onClick={()=>{
            if(foldedUp)return reveal(id)
            set({...layout,folded:[...folded,id]})
            if(full)show()
          }}><Icon name={foldedUp?'plus':'minus'}/></button>
          <button aria-label={'Close '+name} onClick={()=>{
            if(full)show()
            set({...layout,closed:[...closed,id]})
            if(selected===id)select(undefined)
          }}><Icon name="close"/></button>
        </div>
      }
      return <div data-widget={id} key={id} hidden={closed.includes(id)}
        className={'widget'+(selected===id?' selected':'')+(foldedUp?' folded':'')+(target===id?' receiving':'')}>
        {id===0?<HomePreview park={false} explore={explore} header={header}/>:<>
          {header(expanded,toggle)}
          {id===1?<Agenda zone={zone} open={expanded} toggle={toggle}/>:<Memories open={expanded} toggle={toggle}/>}
        </>}
      </div>
    })}
    {closed.length>0&&<div className="widget-restore">{closed.map(pick)}</div>}
    </div>
  </div>
}
