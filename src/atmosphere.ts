import {contact} from './contact'
import {MeshStandardMaterial,Vector2,Vector4} from 'three'
import {clear} from './weather'

export function atmosphere(){
  return {
    field:contact(),
    current:{...clear},
    uniforms:{
      // x,z velocity, time and night factor
      breeze:{value:new Vector4()},
      horizon:{value:new Vector4()},
      lakeSky:{value:new Vector4()}, // zenith RGB, mist
      lakeSun:{value:new Vector4()}, // direction to sun, strength
      ripple:{value:new Vector2()},
      coating:{value:new Vector2()}, // snow and rain
      festival:{value:new Vector2()} // autumn and winter
    }
  }
}
export type Atmosphere=ReturnType<typeof atmosphere>

// Extend the existing PBR shaders. No duplicate scene, reflection render, or per-tree animation loop.
export function climateMaterial(mat:MeshStandardMaterial,air:Atmosphere,shaded=false){
  if(/nature_leaves/.test(mat.name)){
    // The texture describes individual leaves. Cut out the gaps once per side
    // instead of blending two passes over every overlapping transparent card.
    mat.transparent=false
    mat.depthWrite=true
    mat.alphaTest=.37
    mat.alphaToCoverage=true
  }
  const role=mat.userData.surrounding_role
  const leaves=['leaf','oak','evergreen'].includes(role)||
    /nature_leaves|Tree_1Mat|M_Branch|Leaf (?!mulch)|Broadleaf|Needles|Meadow blade|Sedge|Grass \||Hydrangea/i.test(mat.name)
  const water=mat.name.includes('Lake | Wind ripple')
  const pane=mat.name.includes('Window glass | Wooded sky')
  const cedar=mat.name.includes('Cedar rails')
  const garden=/Garden lantern/.test(mat.name)
  const paving=/^8113 .*?(Entry pavers|Bark mulch|Concrete|Fescue)/.test(mat.name)
  const driveway=/^8113 .*?(Asphalt|Concrete|Entry pavers)/.test(mat.name)
  const lawn=mat.name==='8113 | Fescue'
  const pv=mat.name.startsWith('8113 | PV ')
  const deck=mat.name.endsWith('Cedar planks')
  const roof=mat.name.includes('Granite shingles')
  const siding=mat.name.includes('Painted clapboard')
  const occlusion=shaded&&!water&&!leaves&&!pane&&!/Tree_|nature_bark|Branch|M_Bark|Birch|PV /.test(mat.name)
  const key=[occlusion,leaves,water,pane,cedar,garden,paving,roof,siding,driveway,lawn,deck,pv].map(Number).join('')
  mat.customProgramCacheKey=()=>key
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,air.uniforms)
    if(occlusion||pane)Object.assign(shader.uniforms,air.field)
    const common=`
      uniform vec4 breeze,horizon;
      uniform vec2 coating, festival, ripple;
      varying vec3 sitePosition;
      varying float exposureUp;
    `
    shader.vertexShader=common+shader.vertexShader.replace('#include <project_vertex>',`
      vec4 localPoint=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        localPoint=instanceMatrix*localPoint;
      #endif
      sitePosition=(modelMatrix*localPoint).xyz;
      exposureUp=inverseTransformDirection(transformedNormal,viewMatrix).y;
      ${leaves?`
        float phase=dot(sitePosition,vec3(.81,.43,.56));
        float flutter=sin(phase+breeze.z*2.)+.42*sin(phase*3.24+breeze.z*3.65);
        vec2 shift=breeze.xy*(.0045+.0023*flutter)*clamp(.45+sitePosition.y*.15,.35,1.65);
        sitePosition.xz+=shift;
        vec4 mvPosition=viewMatrix*vec4(sitePosition,1.);
        gl_Position=projectionMatrix*mvPosition;`:'#include <project_vertex>'}
    `)
    shader.fragmentShader=common+`
      ${occlusion?`
        uniform highp sampler3D densityField;
        uniform vec3 fieldOrigin,fieldScale;
        uniform float fieldCell;
      `:''}
      ${pane?'uniform sampler2D woodland;':''}
      float frostHash(vec2 v){
        vec3 q=fract(v.xyx*vec3(.1031,.1030,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float frost(vec2 p){
        vec2 i=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(frostHash(i),frostHash(i+vec2(1.,0.)),f.x),
                   mix(frostHash(i+vec2(0.,1.)),frostHash(i+1.),f.x),f.y);
      }
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 loc=sitePosition;
      vec2 patchUV=loc.xz+loc.y*.33;
      float skyward=smoothstep(.16,.82,exposureUp);
      float sunset=breeze.w;
      ${leaves?`
        float pigment=.5+.5*sin(loc.x*.71+loc.z*.26+loc.y*.14);
        diffuseColor.rgb*=mix(vec3(.88,.95,.91),vec3(1.13,1.04,.85),pigment);
        ${role||/Needles|M_Branch/.test(mat.name)?'':`
          float luma=dot(diffuseColor.rgb,vec3(.28,.56,.16));
          diffuseColor.rgb=mix(diffuseColor.rgb,luma*mix(vec3(1.56,.35,.14),vec3(2.1,1.,.19),pigment),festival.x*.89);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.95,1.05)*luma,festival.y*.7);`}
      `:''}
      ${cedar?`diffuseColor.rgb*=.91+.065*sin(loc.y*242.+sin(loc.x*3.1)+loc.z*4.)+.035*sin(loc.x*179.);`:''}
      ${roof?`diffuseColor.rgb*=.92+.05*cos(loc.x*43.+loc.z*5.);`:''}
      ${siding?`
        diffuseColor.rgb*=.77+.23*smoothstep(-1.4,.92,loc.y);
        // Shade below the projecting lake deck and the entry porch.
        if(abs(loc.z+3.05)<.12 && loc.x<.25)
          diffuseColor.rgb*=.48+.52*smoothstep(.25,.91,loc.y);
        if(loc.z>4.7 && loc.z<5.4 && loc.x>-.65 && loc.x<5.)
          diffuseColor.rgb*=1.-.36*smoothstep(1.85,2.81,loc.y);
      `:''}
      ${lawn?`
        // Break up the short turf tile with broad patches and fine, angled blades.
        float patchTone=frost(loc.xz*.81);
        float stripe=sin(dot(loc.xz,vec2(1.36,1.51))+.32*sin(loc.x*.72));
        float detail=1.-smoothstep(.012,.058,length(fwidth(loc.xz)));
        float grain=frost(loc.xz*12.)-.5;
        float blades=frost(vec2(loc.x+.37*loc.z,loc.z)*vec2(68.,21.))-.5;
        diffuseColor.rgb*=mix(vec3(.60,.75,.68),vec3(1.11,1.06,.91),patchTone)
          *(.98+.046*stripe+.19*grain+.38*detail*blades);
      `:''}
      ${deck?`
        if(abs(loc.y-.51)<.018 && loc.z< -3.){
          float shelter=min(-3.-loc.z,loc.z+7.34);
          diffuseColor.rgb*=.54+.46*smoothstep(.0,.43,shelter);
          float seatShade=length((loc.xz+vec2(9.9,5.22))*vec2(.75,1.));
          diffuseColor.rgb*=.54+.46*smoothstep(.35,1.36,seatShade);
        }
      `:''}
      ${pane?`
        float room=frost(loc.xz*.43+vec2(.0,floor((loc.y+.12)/3.)*4.));
        diffuseColor.rgb*=.22;
      `:''}
      ${water?`
        diffuseColor.rgb*=vec3(.65,.88,.82);
      `:`
        if(coating.x>0. && exposureUp>.13){
          float flurry=.56*frost(patchUV*.84)+.3*frost(patchUV*3.7)+.14*frost(patchUV*13.8);
          float layer=smoothstep(.0,.38,coating.x*${pv?'0.77':'1.52'}-flurry*.78)*smoothstep(.13,.71,exposureUp);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.862,.948)*(.847+.143*flurry),layer);
        }
        diffuseColor.rgb*=1.-coating.y*(.09+.21*skyward);
      `}
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor,.27,coating.y*skyward);
    `).replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      ${occlusion?`
        if(fieldCell>0.){
          vec3 n=inverseTransformDirection(normal,viewMatrix);
          vec3 uvw=(vec3(loc.x,-loc.z,loc.y)-fieldOrigin)*fieldScale;
          vec3 off=vec3(n.x,-n.z,n.y)*fieldCell*fieldScale;
          vec3 fade=smoothstep(vec3(.0),vec3(.036),min(uvw,1.-uvw));
          float closeD=texture(densityField,uvw+off*2.22).r;
          float ambient=clamp((closeD-.088)*1.83,0.,.54);
          diffuseColor.rgb*=1.-ambient*fade.x*fade.y*fade.z;
        }
      `:''}
      ${pane?`
        vec3 eye=normalize(cameraPosition-loc);
        float reflectance=pow(1.-abs(dot(eye,inverseTransformDirection(normal,viewMatrix))),2.);
        vec3 reflected=reflect(-eye,inverseTransformDirection(normal,viewMatrix));
        vec3 ray=reflected+vec3(loc.x,loc.y-2.,loc.z)/28.;
        float altitude=ray.y/max(.1,length(ray.xz));
        float azimuth=atan(ray.z,ray.x)/6.2831853+.5;
        float branch=texture(woodland,vec2(azimuth,altitude+.25)).r;
        vec3 mirror=mix(vec3(.04,.065,.043),horizon.rgb,smoothstep(-.21,.055,altitude));
        mirror=mix(mirror,vec3(.023,.053,.044),branch*.9);
        float along=loc.x+loc.z;
        float fold=.84+.07*sin(along*53.)+.09*sin(along*29.);
        float blind=1.-.45*smoothstep(.43,.5,abs(fract(loc.y*17.)-.5));
        float curtain=mix(fold,blind,smoothstep(.38,.62,room));
        totalEmissiveRadiance*=mix(.03,1.49,smoothstep(.32,.82,room))*vec3(1.,.82,.65)*curtain;
        totalEmissiveRadiance+=mirror*vec3(.47,.69,.92)*(.29+.44*reflectance)*(.8+.26*room);
        totalEmissiveRadiance+=vec3(.027,.021,.016)*curtain*(1.-sunset);
      `:''}
      ${driveway?`
        float grazing=1.-abs(normalize(cameraPosition-loc).y);
        float pool=smoothstep(.3,.67,frost(loc.xz*vec2(.83,2.))+.08*frost(loc.xz*19.));
        totalEmissiveRadiance+=vec3(.21,.28,.35)*grazing*grazing*pool*coating.y*(1.-.91*sunset);
      `:''}
      ${garden?'totalEmissiveRadiance*=.09+sunset*3.2;':''}
      ${paving?`
        if(sunset>0. && loc.z>7. && loc.z<11.){
          float spill=0.;
          ${[[-11.36,8.61],[-9.79,9.19],[-6.73,9.35],[-3.63,9.37],[-.55,8.73],[1.19,8.63],[3.98,8.05]].map(([x,z])=>
            `spill+=1.-smoothstep(.05,.93,distance(loc.xz,vec2(${x},${z})));`).join('\n')}
          totalEmissiveRadiance+=vec3(.32,.141,.041)*spill*spill*sunset;
        }
      `:''}
    `)
    if(water)shader.fragmentShader=lakeShader(shader.fragmentShader)
  }
}

// Use the existing value noise's analytic slope: four hashes per layer, no texture.
function lakeShader(source:string){
  return `
    uniform vec4 lakeSky, lakeSun;
    const float lakeF0=.0204;
    float frostHash(vec2 v);
    vec2 lakeSlope(vec2 p){
      vec2 i=floor(p), f=fract(p), u=f*f*(3.-2.*f);
      float a=frostHash(i), b=frostHash(i+vec2(1.,0.));
      float c=frostHash(i+vec2(0.,1.)), d=frostHash(i+1.);
      return 6.*f*(1.-f)*vec2(mix(b-a,d-c,u.y),mix(c-a,d-b,u.x));
    }
  `+source.replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    vec3 lakeEye=cameraPosition-loc;
    float lakeDist=length(lakeEye);
    float chop=smoothstep(0.,9.,length(breeze.xy));
    float fine=1.-smoothstep(14.,62.,lakeDist);
    // Two wind-driven scales. Rotate the short crests and filter at grazing angles.
    mat2 turn=mat2(.96,.28,-.28,.96);
    vec2 broad=(loc.xz-ripple)*vec2(.53,1.37);
    vec2 small=turn*(loc.xz-ripple*1.61)*vec2(2.3,9.);
    fine*=1.-smoothstep(.35,1.2,length(fwidth(small)));
    float resolved=1.-.9*smoothstep(.55,2.,length(fwidth(broad)));
    vec2 slope=resolved*lakeSlope(broad)*vec2(.034,.053)
              +fine*(lakeSlope(small)*vec2(.044,.067))*turn;
    slope*=mix(.72,1.65,chop);
    vec3 lakeN=normalize(vec3(slope.x,1.,slope.y));
    // Three.js expects a view-space normal for lighting. Reflect in world space.
    normal=mat3(viewMatrix)*lakeN;
    roughnessFactor=mix(.155,.265,chop)+.042*(1.-fine);
  `).replace('#include <lights_physical_fragment>',`
    #include <lights_physical_fragment>
    material.specularColor=vec3(lakeF0);
  `).replace('#include <opaque_fragment>',`
    vec3 V=lakeEye/max(lakeDist,.001);
    vec3 R=reflect(-V,lakeN);
    float grazing=1.-clamp(dot(lakeN,V),0.,1.);
    float fresnel=lakeF0+(1.-lakeF0)*pow(grazing,5.);
    // Mirror the sky gradient and broad solar halo. Direct GGX provides the sharp glints.
    vec3 sky=mix(horizon.rgb,lakeSky.rgb,smoothstep(-.1,.46,R.y));
    sky=mix(sky,horizon.rgb*.72,lakeSky.w);
    sky+=lakeSun.w*vec3(1.,.61,.29)*.44*pow(max(dot(R,lakeSun.xyz),0.),12.);
    // Fade rays near/below the horizon toward a muted wooded bank.
    sky*=mix(vec3(.16,.26,.22),vec3(1.),smoothstep(.015,.21,R.y));
    outgoingLight=mix(totalDiffuse,sky,fresnel)+totalSpecular;
    #include <opaque_fragment>
  `)
}
