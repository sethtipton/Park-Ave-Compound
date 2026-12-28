import {compact3D} from '../compact3D'
import {capability,type Material} from './material'

const maps=new Map<string,string>()
export function refraction(w:number,h:number,r:number,m:Material,id:string){
  const key=[w,h,r,m.thickness,m.curve,m.distortion].join('/')
  let url=maps.get(key)
  if(!url){
    const canvas=document.createElement('canvas')
    const scale=Math.min(1,820/Math.max(w,h))
    canvas.width=Math.ceil(w*scale);canvas.height=Math.ceil(h*scale)
    const ctx=canvas.getContext('2d')!
    const data=ctx.createImageData(canvas.width,canvas.height)
    for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){
      const u=x/scale-w/2,v=y/scale-h/2
      const a=Math.max(0,Math.abs(u)-w/2+r),b=Math.max(0,Math.abs(v)-h/2+r)
      const len=Math.hypot(a,b)||.001
      const edge=Math.pow(Math.max(0,1-Math.max(0,r-len)/Math.max(1,m.thickness)),.4+m.curve/40)
      const i=(y*canvas.width+x)*4
      data.data[i]=128-120*(edge*a/len+m.distortion/900)*Math.sign(u)
      data.data[i+1]=128-120*(edge*b/len+m.distortion/900)*Math.sign(v)
      data.data[i+3]=255
    }
    ctx.putImageData(data,0,0)
    url=canvas.toDataURL()
    if(maps.size>=32)maps.delete(maps.keys().next().value!)
    maps.set(key,url)
  }
  const scale=m.strength*(m.index-1)*3
  const channel=(c:number)=>'<feDisplacementMap in="SourceGraphic" in2="map" scale="'+(scale+(1-c)*m.dispersion)+'" xChannelSelector="R" yChannelSelector="G"/><feColorMatrix values="'+[0,1,2,3].flatMap(j=>[0,1,2,3,4].map(k=>j===k&&(j===c||j===3)?1:0)).join(' ')+'" result="c'+c+'"/>'
  return '<filter id="'+id+'" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feImage href="'+url+'" width="100%" height="100%" preserveAspectRatio="none" result="map"/>'+
    (m.dispersion?[0,1,2].map(channel).join('')+'<feBlend in="c0" in2="c1" mode="screen" result="rg"/><feBlend in="rg" in2="c2" mode="screen"/>':'<feDisplacementMap in="SourceGraphic" in2="map" scale="'+scale+'" xChannelSelector="R" yChannelSelector="G"/>')+'</filter>'
}

const buffer=document.createElement('canvas')
const gl=compact3D?null:buffer.getContext('webgl',{antialias:false,alpha:false})
if(gl){
  const ext=gl.getExtension('WEBGL_debug_renderer_info')
  capability.webgl=true
  capability.renderer=gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER)
}
const fragment=`
precision highp float;
varying vec2 uv;
uniform sampler2D image;
uniform vec4 rect,optics,light,shape;
uniform vec2 size,mouse;
uniform float saturation;
vec3 sampleAt(vec2 p){
 vec2 b=rect.zw/size*shape.w;
 return (texture2D(image,p).rgb*2.+texture2D(image,p+b).rgb+texture2D(image,p-b).rgb+
  texture2D(image,p+vec2(b.x,-b.y)).rgb+texture2D(image,p+vec2(-b.x,b.y)).rgb)/6.;
}
void main(){
 vec2 p=(uv-.5)*size;
 float radius=min(shape.x,min(size.x,size.y)*.5);
 vec2 q=abs(p)-size*.5+radius;
 float d=length(max(q,0.))+min(max(q.x,q.y),0.)-radius;
 vec2 normal=sign(p)*normalize(max(q,.001));
 float rim=pow(clamp(1.+d/max(1.,shape.y),0.,1.),.45+shape.z);
 vec2 delta=(mouse-uv)*size;
 float touch=exp(-length(delta)/75.);
 vec2 bend=normal*(rim*optics.x+optics.z*.025)+touch*delta*optics.w;
 vec2 scale=rect.zw/size;
 vec2 center=rect.xy+uv*rect.zw-bend*scale;
 vec2 shift=normal*rim*optics.y*scale;
 vec3 col=vec3(sampleAt(center-shift).r,sampleAt(center).g,sampleAt(center+shift).b);
 col=mix(vec3(dot(col,vec3(.2126,.7152,.0722))),col,saturation);
 float glint=pow(max(0.,dot(normal,light.xy)),6.);
 gl_FragColor=vec4(col+rim*(light.z*rim*.52+light.w*glint)+touch*.08,1.);
}`
function renderer(g:WebGLRenderingContext){
  const program=g.createProgram()!
  function attach(kind:number,src:string){
    const shader=g.createShader(kind)!
    g.shaderSource(shader,src);g.compileShader(shader)
    if(!g.getShaderParameter(shader,g.COMPILE_STATUS))throw Error('Glass shader unavailable')
    g.attachShader(program,shader);g.deleteShader(shader)
  }
  attach(g.VERTEX_SHADER,'attribute vec2 pos; varying vec2 uv; void main(){uv=pos*vec2(.5,-.5)+.5;gl_Position=vec4(pos,0.,1.);}')
  attach(g.FRAGMENT_SHADER,fragment)
  g.linkProgram(program)
  if(!g.getProgramParameter(program,g.LINK_STATUS))throw Error()
  g.useProgram(program)
  const quad=g.createBuffer(),tex=g.createTexture()
  g.bindBuffer(g.ARRAY_BUFFER,quad)
  g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),g.STATIC_DRAW)
  const a=g.getAttribLocation(program,'pos')
  g.enableVertexAttribArray(a);g.vertexAttribPointer(a,2,g.FLOAT,false,0,0)
  g.bindTexture(g.TEXTURE_2D,tex)
  for(const k of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T])g.texParameteri(g.TEXTURE_2D,k,g.CLAMP_TO_EDGE)
  g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR)
  const u=(name:string)=>g.getUniformLocation(program,name)
  let ready=false
  return {
    upload(source:HTMLCanvasElement){
      g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,source)
      ready=true
    },
    paint(out:HTMLCanvasElement,b:DOMRect,scene:DOMRect,m:Material,r:number,x:number,y:number,press:number){
      if(!ready||!b.width||!b.height||!scene.width)return
      const ratio=Math.min(devicePixelRatio,m.resolution,1800/Math.max(b.width,b.height))
      const w=Math.ceil(b.width*ratio),h=Math.ceil(b.height*ratio)
      if(buffer.width<w)buffer.width=w
      if(buffer.height<h)buffer.height=h
      if(out.width!==w)out.width=w
      if(out.height!==h)out.height=h
      g.viewport(0,0,w,h)
      g.uniform4f(u('rect'),(b.x-scene.x)/scene.width,(b.y-scene.y)/scene.height,b.width/scene.width,b.height/scene.height)
      g.uniform2f(u('size'),b.width,b.height)
      g.uniform2f(u('mouse'),x,y)
      g.uniform4f(u('shape'),r,m.thickness,m.curve/40,m.blur*.18)
      g.uniform4f(u('optics'),m.strength*(m.index-1)*1.5,m.dispersion,m.distortion,press*m.deform*.04)
      g.uniform1f(u('saturation'),m.saturation/100)
      const angle=m.direction*Math.PI/180
      const lx=Math.cos(angle)+(x>=0?x-.5:0),ly=-Math.sin(angle)+(y>=0?y-.5:0)
      g.uniform4f(u('light'),lx,ly,m.fresnel/100,m.shine/100)
      g.drawArrays(g.TRIANGLES,0,3)
      out.getContext('2d')!.drawImage(buffer,0,buffer.height-h,w,h,0,0,w,h)
    },
    dispose(){g.deleteTexture(tex);g.deleteBuffer(quad);g.deleteProgram(program)}
  }
}
let shared:ReturnType<typeof renderer>|undefined
export function shader(){
  if(!gl||gl.isContextLost())throw Error()
  return shared??=renderer(gl)
}
export function release(){shared?.dispose();shared=undefined}
buffer.addEventListener('webglcontextlost',e=>{e.preventDefault();shared=undefined;capability.webgl=false;window.dispatchEvent(new Event('lensloss'))})
buffer.addEventListener('webglcontextrestored',()=>{capability.webgl=true;window.dispatchEvent(new Event('lensrestore'))})
