import {useEffect,useRef,useState} from 'react'

// Dismiss another open dashboard panel before a new gesture reaches the canvas.
export function usePanel<T extends HTMLElement>(){
  const root=useRef<T>(null)
  const [open,setOpen]=useState(false)
  useEffect(()=>{
    if(!open)return
    function outside(event:PointerEvent){
      if(!root.current?.contains(event.target as Node))setOpen(false)
    }
    document.addEventListener('pointerdown',outside)
    return ()=>document.removeEventListener('pointerdown',outside)
  },[open])
  return {root,open,setOpen}
}
