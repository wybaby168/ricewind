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

/* V12 chestnut bob. Angular waves are band-limited in screen space so
 * the fine strands subside into the lock colour as the camera pulls back. */
(function(){
'use strict';
window.createHinakoIndependentHairMaterial=function(T,{lod='high'}={}){
 const material=new T.MeshPhysicalMaterial({color:0x30241f,roughness:.54,metalness:0,anisotropy:.55,clearcoat:0,specularIntensity:.46,side:T.DoubleSide});
 material.name='阳菜子 · 独立棕发纤维 · '+lod;material.anisotropyRotation=0;
 const settings={gain:1,roughness:.54,anisotropy:.55,normalStrength:1,specular:[.019,.0175,.016],specularF90:.42};
 material.onBeforeCompile=function(shader){
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 hinakoHairData; attribute vec3 hinakoCanonical;\nvarying vec4 vHinakoIndependentFlow;\nvarying vec3 vHinakoFibreUV;')
   .replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\nvec3 hinakoFibreDirection=hinakoHairData.yzw;')
   .replace('#include <skinnormal_vertex>','#include <skinnormal_vertex>\n#ifdef USE_SKINNING\nhinakoFibreDirection=(skinMatrix*vec4(hinakoFibreDirection,0.0)).xyz;\n#endif')
   .replace('#include <defaultnormal_vertex>','#include <defaultnormal_vertex>\nvHinakoIndependentFlow=vec4(normalize((modelViewMatrix*vec4(hinakoFibreDirection,0.0)).xyz),hinakoHairData.x);\nvHinakoFibreUV=hinakoCanonical;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec4 vHinakoIndependentFlow;\nvarying vec3 vHinakoFibreUV;')
   // These open sheets already carry outward groom-volume normals. Applying
   // Three's per-sheet backface flip breaks that field into dark slivers where
   // a thin generated lock folds over. Reflect only a back-facing view
   // component so the groom's upward lobe is not inverted into black stripes.
   // This is a thin-sheet shading approximation, not a physical strand BSDF.
   // Index winding is still audited in the offline groom bake.
   .replace('#include <normal_fragment_begin>',T.ShaderChunk.normal_fragment_begin
    .replace('normal *= faceDirection;','vec3 hinakoVolumeView=normalize(vViewPosition); normal=normalize(normal-2.0*min(0.0,dot(normal,hinakoVolumeView))*hinakoVolumeView);')
    .replace('tbn[0] *= faceDirection;','tbn[0] *= 1.0;')
    .replace('tbn[1] *= faceDirection;','tbn[1] *= 1.0;'))
   .replace('#include <color_fragment>',`#include <color_fragment>
    // Use the bind surface so neighbouring sheets agree even at the UV
    // seam. Integer angular frequencies also meet at the back of the bob.
    vec3 groom=vHinakoFibreUV;
    float ang=atan(groom.x,groom.z+0.025);
    float lengthwise=(groom.y-0.82)*23.0;
    float turn=ang-0.044*sin(ang*3.0+lengthwise);
    float along=turn+0.016*sin(12.0*turn+lengthwise)+0.011*sin(17.0*turn-lengthwise);
    vec4 phase=along*vec4(39.0,102.0,283.0,473.0);
    vec4 wave=sin(phase)*(1.0-smoothstep(vec4(1.1),vec4(3.65),fwidth(phase)));
    float bundle=wave.x+0.85*wave.y;
    float fibre=wave.z+0.87*wave.w;
    float tint=vHinakoIndependentFlow.w;
    float lift=clamp(0.95+0.069*bundle+0.163*fibre,0.55,1.47);
    diffuseColor.rgb*=lift*tint;`)
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    roughnessFactor=clamp(roughnessFactor-0.03*bundle-0.055*fibre,0.41,0.68);`)
   .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    vec3 across=cross(normal,vHinakoIndependentFlow.xyz);
    normal=normalize(normal+across*(0.037*bundle+0.065*fibre));`)
   .replace('#include <lights_physical_fragment>',`#include <lights_physical_fragment>
    material.specularColor=vec3(0.019,0.0175,0.016);
    material.specularF90=0.42;
    #ifdef USE_ANISOTROPY
     vec3 flow=vHinakoIndependentFlow.xyz;
     vec3 fibreT=flow-normal*dot(normal,flow);
     fibreT=length(fibreT)>0.0001?normalize(fibreT):tbn[0];
     material.anisotropyT=fibreT;material.anisotropyB=normalize(cross(normal,fibreT));
    #endif`)
   // Shifted longitudinal sheen follows the sun. The incoming diffuse term
   // already contains shadow visibility, attenuation and the light colour.
   .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
    #if NUM_DIR_LIGHTS > 0 && defined(USE_ANISOTROPY)
     vec3 halfLight=directionalLights[0].direction+geometryViewDir;
     halfLight*=inversesqrt(max(0.0001,dot(halfLight,halfLight)));
     float incidence=dot(fibreT,halfLight)+0.024*bundle+0.027*fibre;
     float mainGlint=exp2(-78.0*pow2(incidence+0.026));
     float warmGlint=exp2(-27.0*pow2(incidence-0.18));
     vec3 sheen=(mainGlint*vec3(0.87,1.03,1.20)+warmGlint*vec3(0.56,0.44,0.37));
     reflectedLight.directSpecular+=reflectedLight.directDiffuse*sheen*lift;
    #endif`);
 };
 material.customProgramCacheKey=()=> 'hinako-independent-fibre-v12';material.userData.hinakoHair={...settings,lod,attribute:'hinakoHairData',version:12,independentMesh:true,faceAtlasUsed:false,proceduralStrandUV:true,groomVolumeNormalTwoSided:true};return material;
};
})();
