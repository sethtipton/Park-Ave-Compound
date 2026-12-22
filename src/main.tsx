import {batchShell} from './shell'
import {Lanterns} from './Lanterns'
import {useContact} from './contact'
import {Dashboard} from './Dashboard'
import {HomePreview} from './HomePreview'
import { Component, Suspense, useCallback, useEffect, useMemo, useState, useLayoutEffect, useRef, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {Clock,Fullscreen,Readings,Icon,type Snapshot} from './display'
import {Surroundings} from './surroundings'
import {Sky,reduced} from './sky'
import {planFlight,planTour} from './flight'
import type {Solar} from './sun'
import {Lamp,type Reading,type Fixture} from './fixture'
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber'
import { AgXToneMapping, Vector3, Group, Mesh, MeshStandardMaterial } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import {siteClock, resolveScene, type Entry} from './calendar'
import {useSeason,type Environment} from './season'
import './style.css'
import {WeatherPanel} from './WeatherPanel'
import {Precipitation} from './Precipitation'
import {atmosphere,climateMaterial} from './atmosphere'
import {christmasWeather,restore,type Settings} from './weather'

type View = {x:number, z:number, y?:number, grade?:number, aimX:number, aimY:number, aimZ:number}
declare const __SITE__: {
  guest?:boolean, id:string, title:string, model:string, views:Record<string,View>,
  solar?:Solar, accentLights?:[number,number,number][], fixtures?:Fixture[], calendar:Entry[], timeZone:string, readingsLabel:string|null
}
const site = __SITE__
const readingsLabel=site.guest?null:site.readingsLabel??(document.querySelector('meta[name="local-readings"]')?site.title:null)
document.title = 'Digital Twin · ' + site.title
const {today,nextMidnight} = siteClock(site.timeZone)
const available = site.calendar.filter(entry => entry.asset)

function Compound({env, entry, rows, report}: {env:Environment, entry?:Entry, rows:Reading[], report:(message:string)=>void}) {
  const {scene} = useLoader(GLTFLoader, './' + site.model)
  const gl=useThree(s=>s.gl)
  useLayoutEffect(()=>{gl.shadowMap.needsUpdate=true},[scene,gl])
  const volume=useMemo(()=>scene.children.find(o=>o.userData.contactVolume)?.userData.contactVolume,[scene])
  useContact(volume,env.air.field)
  const accents = useRef<Group>(null)
  const glazing = useMemo(() => {
    const materials = new Set<MeshStandardMaterial>()
    const windows = new Set<MeshStandardMaterial>()
    scene.traverse(part => {
      if (!(part instanceof Mesh)) return
      part.receiveShadow = true
      part.castShadow = !part.userData.ground
      for (const mat of [part.material].flat()) {
        if(mat instanceof MeshStandardMaterial)materials.add(mat)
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
    for(const mat of materials)climateMaterial(mat,env.air,!!volume)
    return windows
  }, [scene,env])
  useFrame(()=>{
    const {asset,progress,air}=env
    const amount=progress*progress*(3-2*progress)
    air.uniforms.festival.value.set(asset==='halloween.glb'?amount:0,asset==='christmas.glb'?amount:0)
    // Architectural preview lights follow dusk independently of live fixtures.
    accents.current?.children.forEach(light=>{
      if ('intensity' in light) light.intensity=3.2*env.dark
    })
    for(const mat of glazing)mat.emissive.set(0xffbf80).multiplyScalar(env.dark)
  })
  useLayoutEffect(()=>batchShell(scene),[scene])
  useSeason(scene,entry,report,env)
  return <><primitive object={scene} />
    {site.id==='ferguson'&&<Lanterns env={env}/>}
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

type CameraView = {yard:Yard|null, touring?:boolean}

function Orbit({view,explore,stopTour}: {view:CameraView,explore:boolean,stopTour:()=>void}) {
  const {camera, gl, invalidate, size} = useThree()
  const controls=useRef<OrbitControls|null>(null)
  const flight=useRef<ReturnType<typeof planFlight>|null>(null)
  const elapsed=useRef(0)
  useLayoutEffect(()=>{
    const orbit=controls.current=new OrbitControls(camera,gl.domElement)
    orbit.minDistance=.5
    orbit.maxDistance=420
    orbit.maxPolarAngle=Math.PI*.56
    orbit.addEventListener('change',()=>invalidate())
    orbit.addEventListener('start',()=>{flight.current=null;stopTour()})
    return ()=>{orbit.dispose();controls.current=null}
  },[camera,gl,invalidate,stopTour])
  useLayoutEffect(()=>{
    const orbit=controls.current!
    flight.current=null
    if(view.yard===null){
      if(view.touring && explore){
        flight.current=planTour(camera.position,orbit.target)
        elapsed.current=0
        invalidate()
      }
      return
    }
    const point=yards[view.yard]
    const end=new Vector3(point.x,point.y??(point.grade??0)+6*.3048,point.z)
    const aim=new Vector3(point.aimX,point.aimY,point.aimZ)
    if(reduced.matches || !explore || !orbit.enabled ||
       (camera.position.distanceTo(end)<.001 && orbit.target.distanceTo(aim)<.001)){
      camera.position.copy(end)
      orbit.target.copy(aim)
      orbit.update()
    }else{
      flight.current=planFlight(camera.position,orbit.target,end,aim)
      elapsed.current=0
    }
    orbit.enabled=explore
    invalidate()
  },[camera,view,explore,invalidate])
  useFrame((_,dt)=>{
    const path=flight.current
    if(!path)return
    elapsed.current+=Math.min(dt,.05)
    const t=elapsed.current/path.duration
    path.sample(view.touring?elapsed.current:t)
    controls.current!.update()
    if(t>=1)flight.current=null
    else invalidate()
  },-3)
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
    return this.state.failed ? <p role="alert">Model unavailable. Check your connection and reload.</p> : this.props.children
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
  const showReadings=site.id!=='ferguson'||snapshot.status==='Live'
  const [winter,setWinter]=useState(false)
  const [override,setOverride]=useState<Settings>()
  const env=useMemo<Environment>(()=>({
    dark:0,progress:0,air:atmosphere(),
    onAsset(asset){
      if(site.id!=='ferguson')return
      setWinter(asset==='christmas.glb')
      setOverride(undefined)
    }
  }),[])
  const key=site.id+'.weather'
  const [weather,setWeather]=useState(()=>restore(key))
  const holiday=useMemo(()=>winter?christmasWeather(weather,snapshot.weather):undefined,[winter,weather,snapshot.weather])
  const options=site.solar?['Day','Auto','Dusk','Night']:['Day','Night']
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
  const [status, report] = useState('Loading house…')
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
  const [view, setView] = useState<CameraView>({yard:Object.keys(yards)[0]})
  const stopTour=useCallback(()=>setView(current=>current.touring?{yard:null}:current),[])
  useEffect(()=>{
    if(!view.touring)return
    const key=(event:KeyboardEvent)=>{if(event.key==='Escape')stopTour()}
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  },[view.touring,stopTour])
  const tourButton=site.id==='ferguson'&&
    <button className="tour" aria-pressed={!!view.touring}
      onClick={()=>setView({yard:null,touring:!view.touring})}>
      <Icon name={view.touring?'stop':'play'}/>{view.touring?'Stop':'Tour'}
    </button>
  function chooseLight(label:string){
    setLighting(label)
    try{localStorage.setItem(lightingKey,label)}catch{}
  }
  function toggle(){
    setView({yard:Object.keys(yards)[0]})
    setPreview('')
    setExplore(!explore)
  }
  const dashboard=!site.guest&&site.id==='ferguson'&&!readingsLabel
  const actions=<>
      <Fullscreen label={dashboard}/>
      <button className="switch" onClick={toggle}><Icon name={explore?'back':'compass'}/>{explore?'Ambient':'Explore'}</button>
  </>
  return <main className={explore?'explore':'ambient'}>
    <ModelBoundary>
      <Canvas shadows frameloop="demand" dpr={[1,1.5]} camera={{fov:36,near:.13,far:650}}
        gl={{antialias:true, toneMapping:AgXToneMapping, toneMappingExposure:1.16}}>
        <Precipitation settings={weather} holiday={override??holiday} live={snapshot.weather} env={env} bearing={site.solar?.bearing??0}/>
        <Sky mode={lighting} solar={site.solar} environment={env}/>
        <Surroundings env={env}/>
        <Orbit view={view} explore={explore} stopTour={stopTour}/>
        <Suspense fallback={null}><Compound env={env} entry={active} rows={snapshot.rows} report={report} /></Suspense>
      </Canvas>
    </ModelBoundary>
    <div className="shade"/>
    <div className="identity">
      <h1><Icon name="house"/>{site.title}</h1>
      {!explore&&<Clock zone={site.timeZone}/>}
      {explore&&!site.guest&&showReadings&&<Readings snapshot={snapshot} label={readingsLabel} explore/>}
    </div>
    {site.guest?<HomePreview park={site.id==='park-ave'} explore={explore}/>:
      dashboard&&<div className="control-bar" role="region" aria-label="Home and display controls">
        <Dashboard explore={explore} zone={site.timeZone}/>
        <div className="display-actions">{actions}</div>
      </div>}
    <nav>
      {explore&&<WeatherPanel hideSetup={site.id==='ferguson'} value={override??holiday??weather} holiday={holiday} live={snapshot.weather} onChange={next=>{
        if(holiday){
          setOverride(next===holiday?undefined:next)
          return
        }
        setWeather(next)
        try{localStorage.setItem(key,JSON.stringify(next))}catch{}
      }}/>}
      {!dashboard&&actions}
    </nav>
    {!explore&&showReadings&&<Readings snapshot={snapshot} label={readingsLabel} explore={false}/>}
    {explore&&<div className="tools">
      <div className="guidance">{view.touring?'Tour playing · Drag or zoom to take control':'Drag to orbit · Pinch or scroll to zoom · Two fingers or right-drag to pan'}</div>
      <div className="dock">
        <div role="group" aria-label="Camera view" className="yards">
          {tourButton}
          {Object.keys(yards).map(yard=>
            <button key={yard} aria-pressed={view.yard===yard} onClick={()=>setView({yard})}>
              {view.yard===yard&&<Icon name="camera"/>}{yard}
            </button>)}
        </div>
        <div role="group" aria-label="Lighting" className="lighting">
          {options.map(label=>
            <button key={label} aria-pressed={lighting===label} onClick={()=>chooseLight(label)}>
              <Icon name={label==='Day'?'day':label==='Auto'?'auto':label==='Dusk'?'dusk':'night'}/>{label}
            </button>)}
        </div>
        {tourButton}
        <label className="compact-choice">
          <span><Icon name="camera"/>Camera</span>
          <strong aria-hidden="true">{view.yard??(view.touring?'Tour':'Free')}</strong>
          <select aria-label="Camera view" value="" onChange={e=>setView({yard:e.target.value as Yard})}>
            <option value="" disabled>Choose a view</option>
            {Object.keys(yards).map(yard=><option key={yard}>{yard}</option>)}
          </select>
        </label>
        <label className="compact-choice">
          <span><Icon name="day"/>Light</span>
          <strong aria-hidden="true">{lighting}</strong>
          <select aria-label="Lighting" value={lighting} onChange={e=>chooseLight(e.target.value)}>
            {options.map(label=><option key={label}>{label}</option>)}
          </select>
        </label>
        {available.length>0&&<label className="scene">
          <span><Icon name="scene"/>Scene</span>
          <strong aria-hidden="true">{mode==='Automatic'?active?.name??'Automatic':mode}</strong>
          <select aria-label="Scene" value={mode} onChange={event=>{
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
    <output className={status==='Loading house…'?'house-loading':undefined}>{status||(explore&&mode==='Automatic'&&active?<span className="auto-label">{active.name}</span>:null)}</output>
  </main>
}
createRoot(document.getElementById('root')!).render(<App />)
