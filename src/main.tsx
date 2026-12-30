import {compact3D} from './compact3D'
import {batchShell} from './shell'
import {Lanterns} from './Lanterns'
import {useContact} from './contact'
import {ParkPanel} from './ParkPanel'
import {Dashboard} from './Dashboard'
import {HomePreview} from './HomePreview'
import { Component, Suspense, useCallback, useEffect, useMemo, useState, useLayoutEffect, useRef, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {Clock,Fullscreen,Readings,Icon,type Snapshot} from './display'
import {Surroundings} from './surroundings'
import {Sky,reduced} from './sky'
import {planFlight,planTour,planParkTour} from './flight'
import type {Solar} from './sun'
import {Lamp,type Reading,type Fixture} from './fixture'
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber'
import { AgXToneMapping, Vector3, Group, Mesh, MeshStandardMaterial } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import {matches,siteClock, resolveScene, type Entry} from './calendar'
import {useSeason,type Environment} from './season'
import './style.css'
import './park-theme.css'
import './wall.css'
import {SettingsButton,savedTiming,SceneRow,StoryButton} from './ParkControls'
import type {Timing} from './flight'
import {parkScheme} from './parkDisplay'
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
const park=import.meta.env.DEV&&!site.guest&&site.id==='park-ave'
const available = site.calendar.filter(entry => entry.asset)

// The 441 door centers are at Y -298 and -455.52 inches in the site model.
// Keep these architectural lights independent from Home Assistant fixtures.
function WorkshopLights({env}:{env:Environment}){
  const rig=useRef<Group>(null)
  useFrame(()=>{
    rig.current?.children.forEach(lamp=>{
      const [light,diffuser]=lamp.children
      if('intensity' in light)light.intensity=3.2*env.dark
      if(diffuser instanceof Mesh)diffuser.material.emissiveIntensity=2.4*env.dark
    })
  })
  return <group ref={rig}>
    {[298,455.52].map(center=><group key={center} position={[19.38,2.94,center*.0254]}>
      <pointLight position={[-.42,-.21,0]} intensity={0} distance={4} color="#ffbf78"/>
      <mesh position={[.12,0,0]}>
        <boxGeometry args={[.14,.055,.62]}/>
        <meshStandardMaterial color="#514634" emissive="#ffd298" emissiveIntensity={0}/>
      </mesh>
    </group>)}
  </group>
}

function Compound({env, entry, rows, report}: {env:Environment, entry?:Entry, rows:Reading[], report:(message:string)=>void}) {
  const {scene} = useLoader(GLTFLoader, compact3D?'./assets/phone.glb':'./'+site.model)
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
        if(mat.map&&/filtered (cells|planks)/.test(mat.name)){
          mat.map.anisotropy=Math.min(8,gl.capabilities.getMaxAnisotropy())
          mat.map.needsUpdate=true
        }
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
    {site.id==='park-ave'&&<WorkshopLights env={env}/> }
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

type CameraView = {yard:Yard|null, touring?:boolean,auto?:boolean}

function Orbit({view,explore,stopTour,pan,timing}: {timing:Timing,pan:boolean,view:CameraView,explore:boolean,stopTour:()=>void}) {
  const {camera, gl, invalidate, size} = useThree()
  const controls=useRef<OrbitControls|null>(null)
  const flight=useRef<ReturnType<typeof planFlight>|null>(null)
  const elapsed=useRef(0)
  const panSeconds=useRef(0)
  useLayoutEffect(()=>{
    if(!view.yard||explore&&!view.auto){panSeconds.current=0;return}
    if(!park||!pan)return
    const sample=planParkTour(yards,timing)
    let last=performance.now(),frame=0,timer=0
    function step(){
      const now=performance.now()
      const dt=Math.min(.15,(now-last)/1000)
      last=now
      if(document.hidden){
        frame=requestAnimationFrame(step)
        return
      }
      if(flight.current){frame=requestAnimationFrame(step);return}
      panSeconds.current+=dt
      const {position,focus,moving}=sample(panSeconds.current)
      camera.position.copy(position)
      controls.current?.target.copy(focus)
      controls.current?.update()
      invalidate()
      // Use display frames for flights and limit redraws during the slow pans.
      if(moving)frame=requestAnimationFrame(step)
      else timer=window.setTimeout(step,50)
    }
    frame=requestAnimationFrame(step)
    return ()=>{cancelAnimationFrame(frame);clearTimeout(timer)}
  },[pan,explore,view,camera,invalidate,timing])
  useLayoutEffect(()=>{
    const orbit=controls.current=new OrbitControls(camera,gl.domElement)
    orbit.enabled=false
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
    if(park)panSeconds.current=0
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
    if(park&&(!explore||view.auto)){
      // Arrive at the start of the front sweep, including after a free orbit.
      end.copy(planParkTour(yards,timing)(0).position)
    }
    if(reduced.matches || (!explore&&!park) || !orbit.enabled ||
       (camera.position.distanceTo(end)<.001 && orbit.target.distanceTo(aim)<.001)){
      camera.position.copy(end)
      orbit.target.copy(aim)
      orbit.update()
    }else{
      flight.current=planFlight(camera.position,orbit.target,end,aim)
      elapsed.current=0
    }
    orbit.enabled=explore||park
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
      // Keep the house in the open band between the portrait cards and dock.
      if(park&&size.height>size.width&&!explore){
        const shift=size.width>=720?.135:.105
        camera.setViewOffset(size.width,size.height,0,-size.height*shift,size.width,size.height)
      }else if(park)camera.clearViewOffset()
      camera.updateProjectionMatrix()
      invalidate()
    }
  }, [camera, size.width, size.height, invalidate, explore])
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
const choices=park?[...new Set([...modes,...site.calendar.map(e=>e.name)])]:modes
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
      if (saved && choices.includes(saved)) return saved
    } catch { /* Storage can be disabled. */ }
    return 'Automatic'
  })
  const [date, setDate] = useState(today)
  const [preview, setPreview] = useState('')
  const [status, report] = useState('Loading house…')
  const active = resolveScene(mode, preview || date, site.calendar)
  const theme=mode==='Automatic'?active?.name??site.calendar.find(e=>e.priority==='holiday'&&matches(e,preview||date))?.name??'':mode
  const [timeFirst,setTimeFirst]=useState(()=>{
    try{return park&&localStorage.getItem('park-ave.row')==='time'}catch{return false}
  })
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
  const [timing,setTiming]=useState(savedTiming)
  const stopTour=useCallback(()=>setView(current=>current.touring||park?{yard:null}:current),[])
  const autoView=()=>setView({yard:Object.keys(yards)[0],auto:true})
  useEffect(()=>{
    if(!park)return
    let timer:number
    function reset(){
      clearTimeout(timer)
      timer=window.setTimeout(()=>{
        if(document.hidden){reset();return}
        const dialog=document.querySelector<HTMLDialogElement>('dialog[open]')
        if(dialog?.classList.contains('story-reader')){reset();return}
        if(dialog?.classList.contains('forecast-detail'))dialog.dispatchEvent(new Event('cancel',{cancelable:true}))
        else dialog?.close()
        if(explore||view.yard===null){
          setExplore(false);setPreview('');setView({yard:Object.keys(yards)[0]})
        }
        window.dispatchEvent(new Event('park-idle'))
      },90000)
    }
    const events=['pointerdown','pointermove','wheel','keydown','touchstart','focus','visibilitychange']
    for(const e of events)window.addEventListener(e,reset,{passive:true})
    reset()
    return ()=>{clearTimeout(timer);for(const e of events)window.removeEventListener(e,reset)}
  },[explore,view])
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
  const panKey=site.id+'.ambientPan'
  const [pan,setPan]=useState(()=>{
    if(compact3D||!park||reduced.matches)return false
    try{return localStorage.getItem(panKey)!=='paused'}catch{return true}
  })
  useEffect(()=>{
    if(!park)return
    const motion=matchMedia(reduced.media)
    const stop=(event:MediaQueryListEvent)=>{if(event.matches){setPan(false);setView(v=>v.auto?{yard:null}:v)}}
    motion.addEventListener('change',stop)
    return ()=>motion.removeEventListener('change',stop)
  },[park])
  useLayoutEffect(()=>{
    if(!park)return
    const root=document.documentElement
    const update=()=>{root.dataset.parkScheme=parkScheme(lighting,snapshot.night,site.solar,new Date())}
    update()
    const timer=setInterval(update,30000)
    document.addEventListener('visibilitychange',update)
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',update);delete root.dataset.parkScheme}
  },[park,lighting,snapshot.night])
  const showModel=!compact3D||explore||pan
  const background=active?.asset==='christmas.glb'?'Christmas':'Original'
  const panLabel=pan?'Pause camera pan':'Resume camera pan'
  const dashboard=!site.guest&&site.id==='ferguson'&&!readingsLabel
  const actions=<>
      {park&&!explore&&<button className="pan-control full" aria-label={panLabel} title={panLabel} onClick={()=>{
        try{localStorage.setItem(panKey,pan?'paused':'playing')}catch{}
        if(!pan&&view.yard===null)autoView()
        setPan(!pan)
      }}><Icon name={pan?'pause':'play'}/></button>}
      {park?<StoryButton theme={theme}/>:<Fullscreen label={dashboard}/>}
      <button className="switch" aria-label={park&&!explore?'Explore our home':undefined} onClick={toggle}><Icon name={explore?'back':'compass'}/>{explore?'Ambient':park?<>Explore<span className="explore-extra"> our home</span></>:'Explore'}</button>
      {park&&<SettingsButton timeFirst={timeFirst} changeRows={value=>{
        setTimeFirst(value)
        try{localStorage.setItem('park-ave.row',value?'time':'activity')}catch{}
      }} timing={timing} apply={value=>{
        setTiming(value)
        try{localStorage.setItem('park-ave.timing',JSON.stringify(value))}catch{}
        if(!explore||view.auto)autoView()
      }}/>}
  </>
  return <main className={explore?'explore':'ambient'}>
    {!showModel?<div className="phone-house" aria-hidden style={{
      '--house-day':'url(/assets/'+background+'Day.jpg)',
      '--house-night':'url(/assets/'+background+'Night.jpg)'
    } as React.CSSProperties}/>:<ModelBoundary>
      <Canvas shadows={!compact3D} frameloop="demand" dpr={compact3D?1:park?[.75,Math.min(1.5,Math.max(.75,Math.sqrt(2000000/(innerWidth*innerHeight))))]:[1,1.5]} camera={{fov:36,near:site.id==='park-ave' ? .3 : .13,far:650}}
        gl={{antialias:!compact3D, toneMapping:AgXToneMapping, toneMappingExposure:1.16}}>
        <Precipitation settings={weather} holiday={override??holiday} live={snapshot.weather} env={env} bearing={site.solar?.bearing??0}/>
        <Sky mode={lighting} solar={site.solar} environment={env}/>
        <Surroundings env={env}/>
        <Orbit timing={timing} pan={explore?!!view.auto:pan} view={view} explore={explore} stopTour={stopTour}/>
        <Suspense fallback={null}><Compound env={env} entry={active} rows={snapshot.rows} report={report} /></Suspense>
      </Canvas>
    </ModelBoundary>}
    <div className="shade"/>
    {(!park||explore)&&<div className="identity">
      {!park&&<h1><Icon name="house"/>{site.title}</h1>}
      {!explore&&<Clock zone={site.timeZone}/>}
      {explore&&!site.guest&&showReadings&&<Readings snapshot={snapshot} label={readingsLabel} explore showRooms={park}/>}
    </div>}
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
    {!explore&&park&&<ParkPanel site={site.solar} snapshot={snapshot} timeFirst={timeFirst}/>}
    {!explore&&!park&&showReadings&&<Readings snapshot={snapshot} label={readingsLabel} explore={false}/>}
    {explore&&<div className="tools">
      <div className="guidance">{view.touring?'Tour playing · Drag or zoom to take control':'Drag to orbit · Pinch or scroll to zoom · Two fingers or right-drag to pan'}</div>
      <div className="dock">
        <div role="group" aria-label="Camera view" className="yards">
          {tourButton}
          {park&&<button aria-pressed={!!view.auto} onClick={autoView}>Auto</button>}
          {Object.keys(yards).map(yard=>
            <button key={yard} aria-pressed={!view.auto&&view.yard===yard} onClick={()=>setView({yard})}>
              {!view.auto&&view.yard===yard&&<Icon name="camera"/>}{yard}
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
          <strong aria-hidden="true">{view.auto?'Auto':view.yard??(view.touring?'Tour':'Free')}</strong>
          <select aria-label="Camera view" value="" onChange={e=>e.target.value==='Auto'?autoView():setView({yard:e.target.value as Yard})}>
            <option value="" disabled>Choose a view</option>{park&&<option>Auto</option>}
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
        {park&&<SceneRow names={choices} models={modes} mode={mode} pick={name=>{
          setMode(name);setPreview('')
          try{localStorage.setItem(modeKey,name)}catch{}
        }}/>}
        {!park&&available.length>0&&<label className="scene">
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
    {showModel&&<output className={status==='Loading house…'?'house-loading':undefined}>{status||(explore&&mode==='Automatic'&&active?<span className="auto-label">{active.name}</span>:null)}</output>}
  </main>
}
const root=createRoot(document.getElementById('root')!)
if(import.meta.env.DEV&&!site.guest&&site.id==='park-ave'){
  if(location.pathname.replace(/\/$/,'')==='/glass-lab'){
    import('./glass/Lab').then(({Lab})=>root.render(<Lab/>))
  }else import('./glass/Glass').then(({GlassProvider})=>root.render(<GlassProvider><App/></GlassProvider>))
}else root.render(<App/>)
