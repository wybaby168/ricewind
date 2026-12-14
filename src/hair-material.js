/* Native Meshy hair finish, Three r170.
 * This is a local PBR material treatment of the existing bob, not another scalp.
 * Positions, UVs, skin weights, face texture and the white hair clip stay intact.
 * Shader hooks use r170 lights_physical_fragment's supported anisotropy fields.
 */
(function(){
'use strict';
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t);};

function sourcePixels(texture){
 const source=texture?.image||texture?.source?.data;
 if(!source?.width||!source?.height)return null;
 if(source.data){const channels=source.data.length/(source.width*source.height);return{data:source.data,width:source.width,height:source.height,channels,divisor:source.data instanceof Float32Array?1:255};}
 if(typeof document==='undefined')return null;
 try{const canvas=document.createElement('canvas');canvas.width=source.width;canvas.height=source.height;const context=canvas.getContext('2d',{willReadFrequently:true});context.drawImage(source,0,0);return{data:context.getImageData(0,0,canvas.width,canvas.height).data,width:canvas.width,height:canvas.height,channels:4,divisor:255};}catch{return null;}
}

// Conservative semantic mask: the nape, face, ears and clip are excluded before
// any BRDF or colour operation. Bright native facial texels never become hair.
function hairMask(x,y,z,r,g,b){
 const ax=Math.abs(x),brightness=Math.max(r,g,b),dark=1-smooth(.40,.62,brightness);
 const rear=1-smooth(-.068,-.034,z),side=smooth(.080,.108,ax)*(1-smooth(.018,.060,z));
 const crown=smooth(.878,.906,y),fringe=smooth(.840,.868,y)*smooth(.035,.075,z);
 const region=Math.max(rear,side,crown,fringe)*smooth(.714,.752,y);
 const fullHair=Math.max(rear,crown)*(1-smooth(.42,.64,brightness));
 let mask=region*Math.max(dark,fullHair);
 // The natural part and pale skin on the ear rim are deliberately preserved.
 if(y<.837&&z>-.025&&ax<.104)mask=0;
 const ear=Math.pow((ax-.112)/.029,2)+Math.pow((y-.779)/.060,2)+Math.pow((z+.006)/.050,2)<1;
 if(ear&&brightness>.42)mask=0;
 const clip=x>.052&&x<.119&&y>.818&&y<.879&&z>-.013&&z<.076;
 if(clip&&brightness>.57)mask*=1-smooth(.57,.67,brightness);
 return clamp(mask);
}

// Linear-light shoulder compression only affects implausibly pale baked streaks.
// Ordinary chestnut values and fine source texture contrast remain available.
function finishColour(rgb,gain){
 const c=rgb.map(v=>v*gain),l=.2126*c[0]+.7152*c[1]+.0722*c[2];
 const shoulder=l<=.065?1:(.065+(l-.065)/(1+(l-.065)/.09))/l;
 return[c[0]*shoulder,c[1]*shoulder*.985,c[2]*shoulder*.96];
}

window.applyHinakoHairMaterial=function(T,options){
 const meshes=options.meshes||[],created=[],records=[],directionMatrix=new T.Matrix3().setFromMatrix4(options.canonicalToMesh||new T.Matrix4());
 const report={version:8,method:'native hair mask, strand-direction anisotropic dielectric BRDF',sourceGeometryUnchanged:true,sourceUVUnchanged:true,sourceTexturesUnchanged:true,levels:[],addedDrawCalls:0};
 for(const mesh of meshes){
  const g=mesh.geometry,canonical=g?.attributes.hinakoCanonical,uv=g?.attributes.uv,normal=g?.attributes.normal,source=Array.isArray(mesh.material)?mesh.material[0]:mesh.material;
  if(!canonical||!uv||!normal||!source?.map||mesh.userData.hinakoHairMaterial)continue;
  const pixels=sourcePixels(source.map);if(!pixels){report.levels.push({lod:mesh.userData.hinakoHeadLod,status:'source texture unreadable; native material preserved'});continue;}
  source.map.updateMatrix();const texUv=new T.Vector2(),flow=new T.Vector3(),n=new T.Vector3(),data=new Float32Array(canonical.count*4),clipRegion=new Float32Array(canonical.count),lod=mesh.userData.hinakoHeadLod||'high';
  const settings={gain:lod==='low'?.69:1.02,roughness:lod==='low'?.88:.84,anisotropy:.42,normalStrength:.24,specular:[.014,.0128,.0112],specularF90:.46};
  let active=0,protectedSkin=0,protectedClip=0,maxFaceMask=0;
  for(let i=0;i<canonical.count;i++){
   const x=canonical.getX(i),y=canonical.getY(i),z=canonical.getZ(i);
   texUv.fromBufferAttribute(uv,i);source.map.transformUv(texUv);
   const px=clamp(Math.round(texUv.x*(pixels.width-1)),0,pixels.width-1),py=clamp(Math.round(texUv.y*(pixels.height-1)),0,pixels.height-1),k=(py*pixels.width+px)*pixels.channels;
   const r=pixels.data[k]/pixels.divisor,green=pixels.data[k+1]/pixels.divisor,b=pixels.data[k+2]/pixels.divisor,mask=hairMask(x,y,z,r,green,b);
   // Project follicle-to-tip direction onto the real native surface. Unlike UV
   // orientation it is continuous across atlas islands and follows the head bone.
   n.fromBufferAttribute(normal,i).normalize();flow.set((x>=0?1:-1)*.06,-1,(z+.025)*.35).applyMatrix3(directionMatrix).normalize();flow.addScaledVector(n,-flow.dot(n));
   if(flow.lengthSq()<1e-6)flow.set(x>=0?1:-1,0,(z+.025)*2).applyMatrix3(directionMatrix).addScaledVector(n,-flow.dot(n));
   flow.normalize();data.set([mask,flow.x,flow.y,flow.z],i*4);if(mask>.001)active++;
   clipRegion[i]=smooth(.025,.040,x)*(1-smooth(.125,.135,x))*smooth(.799,.810,y)*(1-smooth(.885,.898,y))*smooth(-.035,-.020,z)*(1-smooth(.090,.105,z));
   if(y<.837&&z>-.025&&Math.abs(x)<.104){protectedSkin++;maxFaceMask=Math.max(maxFaceMask,mask);}
   if(x>.052&&x<.119&&y>.818&&y<.879&&z>-.013&&z<.076&&Math.min(r,green,b)>.67&&mask<.001)protectedClip++;
  }
  g.setAttribute('hinakoHairData',new T.BufferAttribute(data,4));g.setAttribute('hinakoHairClip',new T.BufferAttribute(clipRegion,1));
  const material=new T.MeshPhysicalMaterial();T.MeshStandardMaterial.prototype.copy.call(material,source);material.defines={...material.defines,STANDARD:'',PHYSICAL:''};
  material.name=source.name+' · 原生棕发纤维';material.anisotropy=settings.anisotropy;material.anisotropyRotation=0;material.clearcoat=0;material.metalness=0;
  // Skin continues with the source isotropic Standard BRDF; the shader sets
  // anisotropy to zero outside the hair mask and keeps its diffuse and normals.
  const previousCompile=source.onBeforeCompile,previousKey=source.customProgramCacheKey.bind(source);
  material.onBeforeCompile=function(shader,renderer){
   previousCompile.call(this,shader,renderer);
   Object.assign(shader.uniforms,{hinakoHairGain:{value:settings.gain},hinakoHairRoughness:{value:settings.roughness},hinakoHairNormalStrength:{value:settings.normalStrength},hinakoHairSpecular:{value:new T.Color(...settings.specular)},hinakoHairF90:{value:settings.specularF90}});
   shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 hinakoHairData;\nattribute float hinakoHairClip;\nvarying float vHinakoHairMask;\nvarying float vHinakoHairClip;\nvarying vec3 vHinakoHairFlow;')
    .replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\nvec3 hinakoHairDirection = hinakoHairData.yzw;')
    .replace('#include <skinnormal_vertex>','#include <skinnormal_vertex>\n#ifdef USE_SKINNING\n hinakoHairDirection = (skinMatrix * vec4(hinakoHairDirection, 0.0)).xyz;\n#endif')
    .replace('#include <defaultnormal_vertex>','#include <defaultnormal_vertex>\nvHinakoHairFlow = normalize((modelViewMatrix * vec4(hinakoHairDirection, 0.0)).xyz);\nvHinakoHairMask = hinakoHairData.x;\nvHinakoHairClip = hinakoHairClip;');
   shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying float vHinakoHairMask;\nvarying float vHinakoHairClip;\nvarying vec3 vHinakoHairFlow;\nuniform float hinakoHairGain;\nuniform float hinakoHairRoughness;\nuniform float hinakoHairNormalStrength;\nuniform vec3 hinakoHairSpecular;\nuniform float hinakoHairF90;')
    .replace('#include <color_fragment>',`#include <color_fragment>
     float hinakoHairMask = clamp(vHinakoHairMask, 0.0, 1.0);
     float hinakoClipMin = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
     float hinakoClipTexel = smoothstep(0.075, 0.14, hinakoClipMin);
     hinakoHairMask *= 1.0 - clamp(vHinakoHairClip, 0.0, 1.0) * hinakoClipTexel;
     vec3 hinakoHairBase = diffuseColor.rgb * hinakoHairGain;
     float hinakoHairLuma = dot(hinakoHairBase, vec3(0.2126, 0.7152, 0.0722));
     float hinakoHairExcess = max(0.0, hinakoHairLuma - 0.065);
     float hinakoHairShoulder = hinakoHairLuma <= 0.065 ? 1.0 : (0.065 + hinakoHairExcess / (1.0 + hinakoHairExcess / 0.09)) / max(0.0001, hinakoHairLuma);
     diffuseColor.rgb = mix(diffuseColor.rgb, hinakoHairBase * hinakoHairShoulder * vec3(1.0, 0.985, 0.96), hinakoHairMask);`)
    .replace('#include <normal_fragment_maps>',`vec3 hinakoNativeHairNormal = normal;
     #include <normal_fragment_maps>
     normal = normalize(mix(normal, hinakoNativeHairNormal, hinakoHairMask * (1.0 - hinakoHairNormalStrength)));`)
    .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, hinakoHairRoughness, hinakoHairMask);')
    .replace('#include <lights_physical_fragment>',`#include <lights_physical_fragment>
     material.specularColor = mix(material.specularColor, hinakoHairSpecular, hinakoHairMask);
     material.specularF90 = mix(material.specularF90, hinakoHairF90, hinakoHairMask);
     #ifdef USE_ANISOTROPY
      vec3 hinakoStrand = vHinakoHairFlow - normal * dot(normal, vHinakoHairFlow);
      float hinakoStrandLength = length(hinakoStrand);
      hinakoStrand = hinakoStrandLength > 0.0001 ? hinakoStrand / hinakoStrandLength : tbn[0];
      material.anisotropy *= hinakoHairMask;
      material.alphaT = mix(pow2(material.roughness), 1.0, pow2(material.anisotropy));
      material.anisotropyT = hinakoStrand;
      material.anisotropyB = normalize(cross(normal, hinakoStrand));
     #endif`);
  };
  material.customProgramCacheKey=()=>previousKey()+'|hinako-native-hair-fibre-v8';material.needsUpdate=true;
  material.userData.hinakoHair={...settings,lod,attribute:'hinakoHairData',version:8};mesh.material=material;mesh.userData.hinakoHairMaterial=true;created.push(material);
  const detail={lod,vertices:canonical.count,hairVertices:active,protectedFaceVertices:protectedSkin,maxProtectedFaceMask:maxFaceMask,protectedWhiteClipVertices:protectedClip,settings};report.levels.push(detail);records.push({mesh,material,detail});
 }
 return{materials:created,records,metrics:report};
};
// Shared deterministic reference for exporter/audits, not a second render path.
window.HinakoHairFinish={hairMask,finishColour};
})();

/* The two atlas strips per depth represent core, broken locks, loose strands
 * and fine flyaways from the Blender groom. Store pixel coverage and pigment
 * separately. The transparent gutters protect neighbouring strips at minification. */
(function(){
'use strict';
window.createHinakoFibreMap=function(T){
 const stripe=128,width=stripe*8,height=128,data=new Uint8Array(width*height*4);
 let seed=146779;
 function random(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;}
 const saturate=x=>Math.max(0,Math.min(1,x));
 const smooth=x=>{x=saturate(x);return x*x*(3-2*x);};
 for(let i=0;i<data.length;i+=4){data[i]=183;data[i+1]=179;data[i+2]=175;}
 for(let tile=0;tile<8;tile++){
  const layer=tile>>1,count=[167,98,39,11][layer];
  for(let i=0;i<count;i++){
   const u=(i+random())/count,base=6+(stripe-12)*u;
   // Vary length within each lock. Shorter neighbours break up the
   // silhouette below the temples, while narrow wisp tips extend farther.
   const edge=4*u*(1-u),taper=[.122,.103,.086,.074][layer];
   const stop=.998-taper*(.11+.75*random()+.54*(1-edge));
   const phase=random()*Math.PI*2,curl=(random()-.5)*.192,drift=random()-.5;
   const tone=124+random()*100+24*Math.sin(u*23+tile);
   const radius=[1.67,1.20,1.02,1.33][layer]*(.70+random()*.58);
   const strength=(.82+.18*random())*(.30+.70*smooth(edge*1.78));
   for(let y=1;y<height;y++){
    const t=y/(height-1),v=t/stop;
    if(v>=1)break;
    const p=base+Math.sin(t*4+phase)*2.11+stripe*curl*t*t
       +4.3*Math.sin(4.1*t+tile+u*9)+drift*3*Math.sin(6*t+phase);
    const span=radius*(1-.93*smooth((v-.838)/.162));
    const coverage=strength*smooth(t*58)*smooth((1-v)*19);
    for(let x=Math.max(2,Math.floor(p-span));x<=Math.min(stripe-3,Math.ceil(p+span));x++){
     const dist=Math.abs(x-p),k=(y*width+tile*stripe+x)*4;
     const alpha=saturate(span+.50-dist)*coverage*smooth(Math.min(x,stripe-x-1)/8);
     const c=tone+18*(1-dist/radius)+5*Math.sin(phase+t*11);
     data[k]+=Math.round((c-data[k])*alpha);
     data[k+1]+=Math.round((c*.985-data[k+1])*alpha);
     data[k+2]+=Math.round((c*.958-data[k+2])*alpha);
     data[k+3]+=Math.round((255-data[k+3])*alpha);
    }
   }
  }
 }
 const tex=new T.DataTexture(data,width,height,T.RGBAFormat);
 tex.colorSpace=T.SRGBColorSpace;tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
 tex.anisotropy=4;tex.generateMipmaps=true;tex.flipY=false;tex.needsUpdate=true;
 tex.name='阳菜子 · 分束发丝';return tex;
};
window.createHinakoIndependentHairMaterial=function(T,{lod='high',atlas=null}={}){
 // One blended pass per module. Guides are emitted from the inside out
 // and write depth. Tiny coverages must not hide the next layer, even
 // when the GPU has no multisampled framebuffer.
 const m=new T.MeshPhysicalMaterial({color:atlas?0x463735:0x291d1b,roughness:.47,metalness:0,anisotropy:.55,clearcoat:0,specularIntensity:.48,side:T.DoubleSide,vertexColors:!!atlas,transparent:true,forceSinglePass:true});
 if(atlas)m.color.multiplyScalar(3);
 m.name=atlas?'阳菜子 · 轻透栗发 · '+lod:'阳菜子 · 发根层 · '+lod;
 m.hinakoFibreMap=atlas;
 m.onBeforeCompile=function(shader){
  if(atlas)shader.uniforms.hinakoFibreMap={value:atlas};
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 hinakoHairData;\nvarying vec4 vHinakoFlow;\nvarying vec2 vHinakoLock;')
   .replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\nvec3 hinakoDirection=hinakoHairData.yzw;')
   .replace('#include <skinnormal_vertex>','#include <skinnormal_vertex>\n#ifdef USE_SKINNING\nhinakoDirection=(skinMatrix*vec4(hinakoDirection,0.0)).xyz;\n#endif')
   .replace('#include <defaultnormal_vertex>','#include <defaultnormal_vertex>\nvHinakoFlow=vec4(normalize((modelViewMatrix*vec4(hinakoDirection,0.0)).xyz),hinakoHairData.x);\nvHinakoLock=uv;');
  if(!atlas)shader.vertexShader=shader.vertexShader
   .replace('#include <common>','#include <common>\nattribute vec3 hinakoCanonical;')
   .replace('vHinakoLock=uv;',`vec3 rest=hinakoCanonical;
    float front=smoothstep(.012,.070,rest.z);
    float rim=mix(.835,.865,front)-.035*smoothstep(.056,.082,abs(rest.x))*(1.-smoothstep(.021,.060,rest.z));
    float fade=smoothstep(rim-.002,rim+.031,rest.y);
    vHinakoLock=vec2(mix(1.,fade,smoothstep(-.022,.036,rest.z)),0.);`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec4 vHinakoFlow;\nvarying vec2 vHinakoLock;'+(atlas?'\nuniform sampler2D hinakoFibreMap;':''))
   .replace('#include <normal_fragment_begin>',T.ShaderChunk.normal_fragment_begin
    .replace('normal *= faceDirection;','vec3 hinakoView=normalize(vViewPosition); normal=normalize(normal-2.0*min(0.0,dot(normal,hinakoView))*hinakoView);')
    .replace('tbn[0] *= faceDirection;','').replace('tbn[1] *= faceDirection;',''))
   .replace('#include <color_fragment>',`#include <color_fragment>
    ${atlas?`// Filtering by projected strand width damps specular sparkle on moving
    // subpixel hairs. A single anisotropic sample also serves low detail.
    float footprint=fwidth(vHinakoLock.x)*1024.;
    float unresolved=smoothstep(1.2,8.,footprint);
    vec4 fibres=texture2D(hinakoFibreMap,vHinakoLock,.14+.20*unresolved);
    float layer=floor(vHinakoLock.x*4.);
    float tail=smoothstep(.79,1.,vHinakoLock.y);
    float body=1.-smoothstep(.66,.88,vHinakoLock.y);
    float coverage=min(1.,fibres.a*(1.37-.074*layer-.17*tail));
    coverage=mix(coverage,smoothstep(.04,.87,fibres.a),body*.48);
    coverage*=vHinakoFlow.w*smoothstep(.012,.105,coverage);
    if(coverage<.025) discard;
    diffuseColor.a=coverage;
    diffuseColor.rgb*=fibres.rgb*vec3(1.097,1.034,1.017);
    float grain=(fibres.g-0.47)*(1.-.61*unresolved);
    diffuseColor.rgb*=vec3(1.0)+grain*vec3(1.40,1.33,1.21);`:`float grain=0.;
    diffuseColor.a=vHinakoLock.x;
    if(diffuseColor.a<.025)discard;
    diffuseColor.rgb*=vHinakoFlow.w;`}`)
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    roughnessFactor=clamp(roughnessFactor-0.29*grain,0.38,0.65);`)
   .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    normal=normalize(normal+cross(normal,vHinakoFlow.xyz)*(grain*0.41));`)
   .replace('#include <lights_physical_fragment>',`#include <lights_physical_fragment>
    material.specularColor=vec3(0.0155,0.014,0.0135);
    material.specularF90=0.45;
    #ifdef USE_ANISOTROPY
     vec3 fibreT=vHinakoFlow.xyz-normal*dot(normal,vHinakoFlow.xyz);
     fibreT=length(fibreT)>0.0001?normalize(fibreT):tbn[0];
     material.anisotropyT=fibreT;material.anisotropyB=normalize(cross(normal,fibreT));
    #endif`)
   .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
    #if NUM_DIR_LIGHTS > 0 && defined(USE_ANISOTROPY)
     vec3 halfLight=directionalLights[0].direction+geometryViewDir;
     halfLight*=inversesqrt(max(0.0001,dot(halfLight,halfLight)));
     float incidence=dot(fibreT,halfLight)+0.245*grain;
     float mainGlint=exp2(-82.0*pow2(incidence+0.068));
     float warmGlint=exp2(-48.0*pow2(incidence-0.180));
     vec3 sheen=(mainGlint*vec3(1.68,1.91,2.27)+warmGlint*vec3(1.47,1.13,.96));
     // Fibre tips catch warm light against the sky. Scale the rim by
     // actual irradiance instead of adding a constant halo in the dark.
     float edge=pow2(1.0-max(0.0,dot(normal,geometryViewDir)));
     vec3 rim=edge*vec3(4.35,2.70,1.62);
     // Diffuse skylight reaches the outward strands on the unlit side.
     vec3 sky=reflectedLight.indirectDiffuse;
     reflectedLight.directSpecular+=((reflectedLight.directDiffuse+sky*.40)*sheen+
        (reflectedLight.directDiffuse+sky*.41)*rim)*(.88+grain*1.45);
    #endif`);
 };
 m.customProgramCacheKey=()=>atlas?'hinako-chestnut-v21':'hinako-roots-v14';
 m.userData.hinakoHair={lod,anisotropy:m.anisotropy,roughness:m.roughness,attribute:'hinakoHairData',version:14,independentMesh:true,faceAtlasUsed:false,proceduralStrandUV:!!atlas,groomVolumeNormalTwoSided:true};return m;
};
})();
