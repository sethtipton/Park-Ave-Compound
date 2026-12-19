import { Component, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { Canvas, useLoader, useThree } from '@react-three/fiber'
import { AgXToneMapping, Mesh, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import './style.css'

function Compound() {
  const {scene} = useLoader(GLTFLoader, '/compound.glb')
  useMemo(() => {
    scene.traverse(part => {
      if (!(part instanceof Mesh)) return
      part.castShadow = part.receiveShadow = true
      for (const mat of [part.material].flat()) {
        if (/glazing|window glass/i.test(mat.name)) {
          part.castShadow = false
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
  }, [scene])
  return <primitive object={scene} />
}

function Orbit() {
  const {camera, gl, invalidate} = useThree()
  useEffect(() => {
    const orbit = new OrbitControls(camera, gl.domElement)
    orbit.target.set(3, 0, -2)
    const distance = Math.max(1.23, 1.52 / (gl.domElement.clientWidth / gl.domElement.clientHeight))
    camera.position.copy(orbit.target).addScaledVector(new Vector3(-44, 56, 51), distance)
    orbit.minDistance = .5
    orbit.maxDistance = 420
    orbit.maxPolarAngle = Math.PI * .496
    orbit.addEventListener('change', () => invalidate())
    orbit.update()
    return () => orbit.dispose()
  }, [camera, gl, invalidate])
  return null
}

class ModelBoundary extends Component<{children: ReactNode}> {
  state = {failed: false}
  static getDerivedStateFromError() { return {failed: true} }
  render() {
    return this.state.failed ? <p>Model unavailable. Run npm run model and refresh.</p> : this.props.children
  }
}

type Snapshot = {status: string, rows: {label: string, value: string, unit?: string}[]}
function Readings() {
  const [snapshot, set] = useState<Snapshot>({status:'Connecting',rows:[]})
  useEffect(() => {
    const stream = new EventSource('/readings')
    stream.onmessage = event => set(JSON.parse(event.data))
    stream.onerror = () => set(old => ({status:'Disconnected', rows:old.rows.map(({label})=>({label,value:'—'}))}))
    return () => stream.close()
  }, [])
  return <aside aria-label="447 Home Assistant readings">
    <header><b>447 Park Ave</b><span data-live={snapshot.status==='Live'}>{snapshot.status}</span></header>
    <dl>{snapshot.rows.map(({label,value,unit}) =>
      <div key={label}><dt>{label}</dt><dd>{value}{unit && ' '+unit}</dd></div>
    )}</dl>
  </aside>
}

function App() {
  return <>
    <ModelBoundary>
      <Canvas shadows frameloop="demand" dpr={[1,1.5]} camera={{fov:36,near:.13,far:650}}
        gl={{antialias:true, toneMapping:AgXToneMapping, toneMappingExposure:1.16}}>
        <color attach="background" args={['#d3dee5']} />
        <hemisphereLight args={[0xddebff,0xffe9ce,1.65]} />
        <directionalLight castShadow color="#fff0d6" intensity={3.1} position={[-34,49,26]}
          shadow-mapSize={[2048,2048]} shadow-camera-left={-48} shadow-camera-right={48}
          shadow-camera-top={48} shadow-camera-bottom={-48} shadow-camera-far={150}
          shadow-bias={-.00028} shadow-normalBias={.014}/>
        <Orbit />
        <Suspense fallback={null}><Compound /></Suspense>
      </Canvas>
    </ModelBoundary>
    <Readings />
  </>
}
createRoot(document.getElementById('root')!).render(<App />)
