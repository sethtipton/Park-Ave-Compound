import {useEffect,useMemo} from 'react'
import {useFrame} from '@react-three/fiber'
import {AdditiveBlending,BufferGeometry,Float32BufferAttribute,Points,ShaderMaterial} from 'three'
import type {Environment} from './season'

// Visible lamp glass only, in web coordinates. One depth-tested pass, no additional lights.
const fixtures=[
  [6.16,1.88,6.78],[11.85,1.88,6.78],[-.3,1.96,5.07],[-11.85,1.8,6.45],
  ...[[-11.36,8.61],[-9.79,9.19],[-6.73,9.35],[-3.63,9.37],[-.55,8.73],[1.19,8.63],[3.98,8.05]].map(([x,z])=>[x,.43,z]),
  ...[-13.4,-10.557,-7.714,-4.871,-2.2,.19].map(x=>[x,1.626,-7.31])
]

function makeGlow(){
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(fixtures.flat(),3))
  geometry.setAttribute('radius',new Float32BufferAttribute(fixtures.map((_,i)=>i<4?1.38:.71),1))
  const material=new ShaderMaterial({
    transparent:true,depthWrite:false,blending:AdditiveBlending,
    uniforms:{pixels:{value:0},fade:{value:0}},
    vertexShader:`attribute float radius;uniform float pixels;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        p.xyz-=normalize(p.xyz)*.112;
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp(radius*pixels/max(.15,-p.z),4.,128.);
      }`,
    fragmentShader:`uniform float fade;
      void main(){
        float d=2.*length(gl_PointCoord-.5);
        float halo=.48*pow(max(0.,1.-d),4.)+.68*exp(-d*d*82.);
        gl_FragColor=vec4(1.,.58,.22,halo*fade);
      }`
  })
  return new Points(geometry,material)
}

export function Lanterns({env}:{env:Environment}){
  const glow=useMemo(makeGlow,[])
  useEffect(()=>()=>{glow.geometry.dispose();glow.material.dispose()},[glow])
  useFrame(({size,gl,camera})=>{
    glow.visible=env.dark>.005
    glow.material.uniforms.pixels.value=size.height*gl.getPixelRatio()*camera.projectionMatrix.elements[5]*.5
    glow.material.uniforms.fade.value=env.dark
  })
  return <primitive object={glow}/>
}
