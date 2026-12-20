import { Component, Suspense, useEffect, useMemo, useState, useLayoutEffect, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {Sky} from './sky'
import type {Solar} from './sun'
import {Lamp,type Reading,type Fixture} from './fixture'
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber'
import { AgXToneMapping, Mesh, MeshStandardMaterial } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import {siteClock, resolveScene, type Entry} from './calendar'
import {useSeason} from './season'
import './style.css'

type View = {x:number, z:number, grade:number, aimX:number, aimY:number, aimZ:number}
declare const __SITE__: {
  id:string, title:string, model:string, views:Record<string,View>,
  solar?:Solar, fixtures?:Fixture[], calendar:Entry[], timeZone:string, readingsLabel:string|null
}
const site = __SITE__
document.title = 'Digital Twin · ' + site.title
const {today,nextMidnight} = siteClock(site.timeZone)
const available = site.calendar.filter(entry => entry.asset)

function Compound({env, entry, rows, report}: {env:{dark:number}, entry?:Entry, rows:Reading[], report:(message:string)=>void}) {
  const {scene} = useLoader(GLTFLoader, '/' + site.model)
  const glazing = useMemo(() => {
    const windows = new Set<MeshStandardMaterial>()
    scene.traverse(part => {
      if (!(part instanceof Mesh)) return
      part.castShadow = part.receiveShadow = true
      for (const mat of [part.material].flat()) {
        if (/glazing|window glass/i.test(mat.name)) {
          part.castShadow = false
          if (mat instanceof MeshStandardMaterial) windows.add(mat)
          mat.color.set(0x455669)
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
    for(const mat of glazing)mat.emissive.set(0xffbf80).multiplyScalar(env.dark)
  })
  useSeason(scene,entry,report,env)
  return <><primitive object={scene} />
    {site.fixtures?.map(spec=>{
      const reading=rows.find(row=>row.fixture===spec.id)
      return reading && <Lamp key={spec.id} base={scene} spec={spec} reading={reading}/>
    })}
  </>
}

// GLB coordinates are meters, Y up. Use the walking surface at each viewpoint.
const yards = site.views
type Yard = keyof typeof yards

function Orbit({view}: {view: {yard: Yard}}) {
  const {camera, gl, invalidate, size} = useThree()
  useLayoutEffect(() => {
    const orbit = new OrbitControls(camera, gl.domElement)
    const point = yards[view.yard]
    camera.position.set(point.x, point.grade + 6 * .3048, point.z)
    orbit.target.set(point.aimX, point.aimY, point.aimZ)
    orbit.minDistance = .5
    orbit.maxDistance = 420
    orbit.maxPolarAngle = Math.PI * .56
    orbit.addEventListener('change', () => invalidate())
    orbit.update()
    invalidate()
    return () => orbit.dispose()
  }, [camera, gl, invalidate, view])
  useLayoutEffect(() => {
    if ('fov' in camera) {
      camera.fov = Math.min(85, Math.max(44, 2 * Math.atan(.56 * size.height / size.width) * 180 / Math.PI))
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

type Snapshot = {status: string, rows:Reading[]}
function useReadings() {
  const [snapshot, set] = useState<Snapshot>({status:'Connecting',rows:[]})
  useEffect(() => {
    if(!site.readingsLabel)return
    const stream = new EventSource('/readings')
    stream.onmessage = event => set(JSON.parse(event.data))
    stream.onerror = () => set(old => ({status:'Disconnected', rows:old.rows.map(({label,fixture})=>({label,fixture,value:'—'}))}))
    return () => stream.close()
  }, [])
  return snapshot
}
function Readings({snapshot}:{snapshot:Snapshot}){
  return <aside aria-label={site.readingsLabel + ' Home Assistant readings'}>
    <header><b>{site.readingsLabel}</b><span data-live={snapshot.status==='Live'}>{snapshot.status}</span></header>
    <dl>{snapshot.rows.map(({label,value,unit}) =>
      <div key={label}><dt>{label}</dt><dd>{value}{unit && ' '+unit}</dd></div>
    )}</dl>
  </aside>
}

const modes = ['Automatic', 'Original', ...available.map(entry => entry.name)]
const modeKey = site.id + '.scene'
const lightingKey = site.id + '.lighting'
function App() {
  const snapshot=useReadings()
  const env=useMemo(()=>({dark:0}),[])
  const options=site.solar?['Day','Auto','Night']:['Day','Night']
  const [lighting,setLighting]=useState(()=>{
    try{
      const saved=localStorage.getItem(lightingKey)
      if(saved&&options.includes(saved))return saved
    }catch{}
    return 'Day'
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
  return <>
    <ModelBoundary>
      <Canvas shadows frameloop="demand" dpr={[1,1.5]} camera={{fov:36,near:.13,far:650}}
        gl={{antialias:true, toneMapping:AgXToneMapping, toneMappingExposure:1.16}}>
        <Sky mode={lighting} solar={site.solar} environment={env}/>
        <Orbit view={view} />
        <Suspense fallback={null}><Compound env={env} entry={active} rows={snapshot.rows} report={report} /></Suspense>
      </Canvas>
    </ModelBoundary>
    {site.readingsLabel && <Readings snapshot={snapshot} />}
    <section aria-label="Scene selection" className="season">
      {available.length ? <label>Scene
        <select value={mode} onChange={event => {
          setMode(event.target.value)
          try { localStorage.setItem(modeKey,event.target.value) } catch { /* Session only */ }
        }}>
          {modes.map(name => <option key={name}>{name}</option>)}
        </select>
      </label> : <b>{site.title}</b>}
      <div role="group" aria-label="Lighting" className="lighting">
        {options.map(label =>
          <button key={label} aria-pressed={lighting===label} onClick={() => {
            setLighting(label)
            try { localStorage.setItem(lightingKey,label) } catch { /* Session only */ }
          }}>{label}</button>
        )}
      </div>
      <output>{status || (mode === 'Automatic' ? active?.name ?? 'Original' : '')}</output>
      {available.length > 0 && import.meta.env.DEV && mode === 'Automatic' &&
        <label>Preview <input type="date" value={preview} onChange={event => setPreview(event.target.value)} />
          {preview && <button onClick={() => setPreview('')}>Today</button>}
        </label>}
    </section>
    <div role="group" aria-label="Camera view" className="yards">
      {(Object.keys(yards) as Yard[]).map(yard =>
        <button key={yard} aria-pressed={view.yard === yard} onClick={() => setView({yard})}>
          {yard}
        </button>
      )}
    </div>
  </>
}
createRoot(document.getElementById('root')!).render(<App />)
