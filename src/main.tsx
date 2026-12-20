import { Component, Suspense, useEffect, useMemo, useState, useLayoutEffect, useRef, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {Clock,Fullscreen,Readings,Icon,type Snapshot} from './display'
import {Sky} from './sky'
import type {Solar} from './sun'
import {Lamp,type Reading,type Fixture} from './fixture'
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber'
import { AgXToneMapping, Group, Mesh, MeshStandardMaterial } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import {siteClock, resolveScene, type Entry} from './calendar'
import {useSeason} from './season'
import './style.css'

type View = {x:number, z:number, y?:number, grade?:number, aimX:number, aimY:number, aimZ:number}
declare const __SITE__: {
  id:string, title:string, model:string, views:Record<string,View>,
  solar?:Solar, accentLights?:[number,number,number][], fixtures?:Fixture[], calendar:Entry[], timeZone:string, readingsLabel:string|null
}
const site = __SITE__
const readingsLabel=site.readingsLabel??(document.querySelector('meta[name="local-readings"]')?site.title:null)
document.title = 'Digital Twin · ' + site.title
const {today,nextMidnight} = siteClock(site.timeZone)
const available = site.calendar.filter(entry => entry.asset)

function Compound({env, entry, rows, report}: {env:{dark:number}, entry?:Entry, rows:Reading[], report:(message:string)=>void}) {
  const {scene} = useLoader(GLTFLoader, '/' + site.model)
  const accents = useRef<Group>(null)
  const glazing = useMemo(() => {
    const windows = new Set<MeshStandardMaterial>()
    scene.traverse(part => {
      if (!(part instanceof Mesh)) return
      part.receiveShadow = true
      part.castShadow = !part.userData.ground
      for (const mat of [part.material].flat()) {
        if (/glazing|window glass/i.test(mat.name)) {
          part.castShadow = false
          if (mat instanceof MeshStandardMaterial) windows.add(mat)
          mat.color.set(mat.name.includes("Wooded sky") ? 0xc0cbd5 : 0x455669)
          mat.roughness = .13
          mat.metalness = .36
        }
        if (/screen plane/i.test(mat.name)) {
          mat.transparent = true
          mat.opacity = .28
          mat.depthWrite = part.castShadow = false
        }
      }
    })
    return windows
  }, [scene])
  useFrame(()=>{
    // Architectural preview lights follow dusk independently of live fixtures.
    accents.current?.children.forEach(light=>{
      if ('intensity' in light) light.intensity=3.2*env.dark
    })
    for(const mat of glazing)mat.emissive.set(0xffbf80).multiplyScalar(env.dark)
  })
  useSeason(scene,entry,report,env)
  return <><primitive object={scene} />
    {site.accentLights && <group ref={accents}>
      {site.accentLights.map((position,i)=>
        <pointLight key={i} position={position} intensity={0} color="#ffbf78" distance={4}/>)}
    </group>}
    {site.fixtures?.map(spec=>{
      const reading=rows.find(row=>row.fixture===spec.id)
      return reading && <Lamp key={spec.id} base={scene} spec={spec} reading={reading}/>
    })}
  </>
}

// GLB coordinates are meters, Y up. Use the walking surface at each viewpoint.
const yards = site.views
type Yard = keyof typeof yards

function Orbit({view,explore}: {view:{yard:Yard},explore:boolean}) {
  const {camera, gl, invalidate, size} = useThree()
  useLayoutEffect(() => {
    const orbit = new OrbitControls(camera, gl.domElement)
    orbit.enabled=explore
    const point = yards[view.yard]
    camera.position.set(point.x, point.y ?? (point.grade??0) + 6 * .3048, point.z)
    orbit.target.set(point.aimX, point.aimY, point.aimZ)
    orbit.minDistance = .5
    orbit.maxDistance = 420
    orbit.maxPolarAngle = Math.PI * .56
    orbit.addEventListener('change', () => invalidate())
    orbit.update()
    invalidate()
    return () => orbit.dispose()
  }, [camera, gl, invalidate, view, explore])
  useLayoutEffect(() => {
    if ('fov' in camera) {
      camera.fov = Math.min(104, Math.max(44, 2 * Math.atan(.68 * size.height / size.width) * 180 / Math.PI))
      camera.updateProjectionMatrix()
      invalidate()
    }
  }, [camera, size.width, size.height, invalidate])
  return null
}

class ModelBoundary extends Component<{children: ReactNode}> {
  state = {failed: false}
  static getDerivedStateFromError() { return {failed: true} }
  render() {
    return this.state.failed ? <p>Model unavailable. Run npm run model and refresh.</p> : this.props.children
  }
}

function useReadings() {
  const [snapshot, set] = useState<Snapshot>({status:'Connecting',rows:[]})
  useEffect(() => {
    if(!readingsLabel)return
    const stream = new EventSource('/readings')
    stream.onmessage = event => set(JSON.parse(event.data))
    stream.onerror = () => set(old => ({status:'Disconnected', rows:old.rows.map(({label,fixture})=>({label,fixture,value:'—'}))}))
    return () => stream.close()
  }, [])
  return snapshot
}
const modes = ['Automatic', 'Original', ...available.map(entry => entry.name)]
const modeKey = site.id + '.scene'
const lightingKey = site.id + '.lighting'
function App() {
  const [explore,setExplore]=useState(false)
  const snapshot=useReadings()
  const env=useMemo(()=>({dark:0}),[])
  const options=site.solar?['Day','Auto','Night']:['Day','Night']
  const [lighting,setLighting]=useState(()=>{
    try{
      const saved=localStorage.getItem(lightingKey)
      if(saved&&options.includes(saved))return saved
    }catch{}
    return site.solar?'Auto':'Day'
  })
  const [mode, setMode] = useState(() => {
    try {
      const saved = localStorage.getItem(modeKey)
      if (saved && modes.includes(saved)) return saved
    } catch { /* Storage can be disabled. */ }
    return 'Automatic'
  })
  const [date, setDate] = useState(today)
  const [preview, setPreview] = useState('')
  const [status, report] = useState('')
  const active = resolveScene(mode, preview || date, site.calendar)
  useEffect(() => {
    let timer: number
    function refresh() {
      clearTimeout(timer)
      const iso = today()
      setDate(iso)
      timer = window.setTimeout(refresh, Math.max(1,nextMidnight(iso) - Date.now()))
    }
    refresh()
    document.addEventListener('visibilitychange',refresh)
    window.addEventListener('focus',refresh)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange',refresh)
      window.removeEventListener('focus',refresh)
    }
  }, [])
  const [view, setView] = useState<{yard: Yard}>({yard:Object.keys(yards)[0]})
  function toggle(){
    setView({yard:Object.keys(yards)[0]})
    setPreview('')
    setExplore(!explore)
  }
  return <main className={explore?'explore':'ambient'}>
    <ModelBoundary>
      <Canvas shadows frameloop="demand" dpr={[1,1.5]} camera={{fov:36,near:.13,far:650}}
        gl={{antialias:true, toneMapping:AgXToneMapping, toneMappingExposure:1.16}}>
        <Sky mode={lighting} solar={site.solar} environment={env}/>
        <Orbit view={view} explore={explore}/>
        <Suspense fallback={null}><Compound env={env} entry={active} rows={snapshot.rows} report={report} /></Suspense>
      </Canvas>
    </ModelBoundary>
    <div className="shade"/>
    <div className="identity">
      <h1><Icon name="house"/>{site.title}</h1>
      {!explore&&<Clock zone={site.timeZone}/>}
      {explore&&<Readings snapshot={snapshot} label={readingsLabel} explore/>}
    </div>
    <nav>
      <Fullscreen/>
      <button className="switch" onClick={toggle}><Icon name={explore?'back':'compass'}/>{explore?'Ambient':'Explore'}</button>
    </nav>
    {!explore&&<Readings snapshot={snapshot} label={readingsLabel} explore={false}/>}
    {explore&&<div className="tools">
      <div className="guidance">Drag to orbit · Scroll or pinch to zoom · Right-drag or use two fingers to pan</div>
      <div className="dock">
        <div role="group" aria-label="Camera view" className="yards">
          {Object.keys(yards).map(yard=>
            <button key={yard} aria-pressed={view.yard===yard} onClick={()=>setView({yard})}>
              {view.yard===yard&&<Icon name="camera"/>}{yard}
            </button>)}
        </div>
        <div role="group" aria-label="Lighting" className="lighting">
          {options.map(label=>
            <button key={label} aria-pressed={lighting===label} onClick={()=>{
              setLighting(label)
              try{localStorage.setItem(lightingKey,label)}catch{}
            }}>
              <Icon name={label==='Day'?'day':label==='Auto'?'auto':'night'}/>{label}
            </button>)}
        </div>
        {available.length>0&&<label className="scene">Scene
          <select value={mode} onChange={event=>{
            setMode(event.target.value)
            setPreview('')
            try{localStorage.setItem(modeKey,event.target.value)}catch{}
          }}>{modes.map(name=><option key={name}>{name}</option>)}</select>
        </label>}
      </div>
      {available.length>0&&import.meta.env.DEV&&mode==='Automatic'&&
        <details><summary>Preview date</summary>
          <input aria-label="Preview date" type="date" value={preview} onChange={event=>setPreview(event.target.value)}/>
          <button onClick={()=>setPreview('')}>Today</button>
        </details>}
    </div>}
    <output>{status||(explore&&mode==='Automatic'?active?.name:'')}</output>
  </main>
}
createRoot(document.getElementById('root')!).render(<App />)
