/* Hinako V12 — complete independent ocular assemblies.
 * Each side owns a closed scleral globe, an annular iris cup, a recessed pupil
 * and a thin corneal cap. Gaze rotates the complete assembly about its centre.
 * Dimensions are fitted from the supplied eyelid landmarks, not a face atlas.
 */
(function(){
'use strict';
window.createHinakoEyeParts=function(T,options={}){
 const parent=options.parent,regions=options.regions||[];
 if(!parent||regions.length!==2)throw new Error('Independent eyes require two measured eyelid apertures.');
 const clamp=T.MathUtils.clamp,V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),TAU=Math.PI*2;
 const geometries=[],materials=[],eyes=[];
 const report={version:12,method:'Closed independent globe, annular iris cup, recessed pupil and corneal cap; rigid ocular pivots',eyeCount:2,completeGlobes:2,sourceFaceTextureUsed:false,triangles:0,drawCalls:0,eyes:[]};
 function geometry(p,uv,indices){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();geometries.push(g);return g;}
 function globeGeometry(radius,irisRadius,detail='high'){
  const segments=detail==='low'?24:64,globeRings=detail==='low'?16:40;
  const p=[],uv=[],indices=[],baseZ=Math.sqrt(radius*radius-irisRadius*irisRadius),dent=radius*.060;
  function depth(r,z){return z>0&&r<irisRadius?baseZ-dent*(1-r*r/(irisRadius*irisRadius)):z;}
  p.push(0,0,depth(0,radius));uv.push(.5,0);
  for(let k=1;k<globeRings;k++){const angle=Math.PI*k/globeRings,r=radius*Math.sin(angle),z=depth(r,radius*Math.cos(angle));for(let j=0;j<segments;j++){const a=TAU*j/segments;p.push(r*Math.cos(a),r*Math.sin(a),z);uv.push(j/segments,k/globeRings);}}
  const south=p.length/3;p.push(0,0,-radius);uv.push(.5,1);
  for(let j=0;j<segments;j++)indices.push(0,1+j,1+(j+1)%segments);
  for(let k=0;k<globeRings-2;k++)for(let j=0;j<segments;j++){const a=1+k*segments+j,b=a+segments,c=1+(k+1)*segments+(j+1)%segments,d=1+k*segments+(j+1)%segments;indices.push(a,b,c,a,c,d);}
  const last=1+(globeRings-2)*segments;for(let j=0;j<segments;j++)indices.push(last+j,south,last+(j+1)%segments);
  return geometry(p,uv,indices);
 }
 function radialSurface(radius,innerRadius,rings,depth,segments=64){
  const p=[],uv=[],indices=[],hasPole=innerRadius===0;
  if(hasPole){p.push(0,0,depth(0));uv.push(.5,0);}
  const first=hasPole?1:0;
  for(let k=first;k<=rings;k++){const r=innerRadius+(radius-innerRadius)*k/rings;for(let j=0;j<=segments;j++){const a=TAU*j/segments;p.push(r*Math.cos(a),r*Math.sin(a),depth(r));uv.push(j/segments,r/radius);}}
  if(hasPole)for(let j=0;j<segments;j++)indices.push(0,1+j,1+j+1);
  const ringCount=hasPole?rings:rings+1,offset=hasPole?1:0;
  for(let k=0;k<ringCount-1;k++)for(let j=0;j<segments;j++){const a=offset+k*(segments+1)+j,b=a+segments+1;indices.push(a,b,b+1,a,b+1,a+1);}
  return geometry(p,uv,indices);
 }
 // Eyelids stay attached to the head, not the rotating iris. Express each
 // point in socket space (in globe radii) and let the shadow follow the blink.
 // Sharing these values between both eyes costs no new draw calls or textures.
 const socket={value:new T.Matrix3()},blink={value:0},rotation=new T.Matrix4();
 function shadeEye(m,iris=false){
  m.onBeforeCompile=shader=>{
   shader.uniforms.hinakoSocket=socket;
   shader.uniforms.hinakoBlink=blink;
   if(!iris){
    // Globe UV.y is angular latitude. Use the actual fitted iris/globe ratio.
    const angles=eyes.map(e=>Math.asin(e.irisRadius/e.radius)/Math.PI);
    shader.uniforms.hinakoLimbus={value:(angles[0]+angles[1])*.5};
    shader.fragmentShader='uniform float hinakoLimbus;\n'+shader.fragmentShader;
   }
   shader.vertexShader=`uniform mat3 hinakoSocket;
    varying vec4 vHinakoEye;\n`+shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
    vHinakoEye=vec4((hinakoSocket*position).xy,uv);`);
   shader.fragmentShader=`uniform float hinakoBlink;
    varying vec4 vHinakoEye;\n`+shader.fragmentShader;
   // The dominant iris structure is baked into the vertex colours for DCC
   // export. Only add the finer, footprint-filtered radial strands up close.
   if(iris)shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    float a=vHinakoEye.z*6.28318530718;
    float r=clamp(vHinakoEye.w,0.0,1.0);
    float arc=fwidth(a);
    float fibres=sin(a*33.0+r*7.0+1.2*sin(9.0*a))*0.17*(1.0-smoothstep(.023,.11,arc))
                +sin(a*72.0-r*8.0+sin(17.0*a))*0.12*(1.0-smoothstep(.012,.047,arc));
    float collarette=r-.59+.027*sin(12.0*a)+.014*sin(21.0*a);
    diffuseColor.rgb*=1.0+fibres+.17*(1.0-smoothstep(.00,.08,abs(collarette)));`);
   shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    vec2 socket=vHinakoEye.xy;
    float side=socket.x*socket.x;
    float upper=mix(.22-.47*side,-.28+.105*side,hinakoBlink);
    float lower=mix(-.35+.215*side,-.28+.105*side,hinakoBlink);
    float occlusion=mix(.39,1.0,smoothstep(-.055,.29,upper-socket.y))
                    *mix(.68,1.0,smoothstep(-.055,.11,socket.y-lower));
    ${iris?
      'outgoingLight=(totalDiffuse+.12*totalSpecular)*occlusion;':
      `float canthus=smoothstep(.38,.83,abs(socket.x));
       vec3 corner=mix(vec3(1.0),vec3(.80,.49,.42),canthus);
       float edge=smoothstep(hinakoLimbus-.005,hinakoLimbus+.022,vHinakoEye.w);
       outgoingLight=(totalDiffuse*corner+.44*totalSpecular)*occlusion*mix(.55,1.0,edge);`}
    #include <opaque_fragment>`);
  };
  m.customProgramCacheKey=()=>iris?'hinako-iris-v12':'hinako-sclera-v12';
  return m;
 }
 function colourIris(g){
  const uv=g.attributes.uv,colours=new Float32Array(uv.count*3);
  const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};
  // Linear RGB. Chestnut stroma, amber fibres, soft near-black limbal ring.
  const core=[.016,.006,.003],stroma=[.072,.033,.019],limbus=[.016,.008,.006];
  for(let i=0;i<uv.count;i++){
   const a=uv.getX(i)*TAU,r=uv.getY(i);
   const fibre=.25*Math.sin(17*a+Math.sin(10*r))+.18*Math.sin(9*a-8*r)+.13*Math.sin(5*a+11*r);
   const scatter=smooth(.38,.64,r)*(1-.16*Math.sin(a)),rim=smooth(.75,1,r);
   for(let c=0;c<3;c++){
    const brown=core[c]+(stroma[c]-core[c])*scatter*(1+fibre);
    colours[i*3+c]=brown*(1-rim)+limbus[c]*rim;
   }
  }
  g.setAttribute('color',new T.BufferAttribute(colours,3));return g;
 }
 const scleraMat=shadeEye(new T.MeshStandardMaterial({name:'阳菜子 · 完整巩膜球',color:0xd8d3cc,roughness:.48,metalness:0,envMapIntensity:.33}));
 const irisMat=shadeEye(new T.MeshStandardMaterial({name:'阳菜子 · 独立虹膜纤维',color:0xffffff,vertexColors:true,roughness:.58,metalness:0,envMapIntensity:.36}),true);
 const pupilMat=new T.MeshStandardMaterial({name:'阳菜子 · 独立瞳孔',color:0x181312,roughness:.88,metalness:0,envMapIntensity:.02});
 pupilMat.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>','outgoingLight=totalDiffuse+.18*totalSpecular;\n#include <opaque_fragment>');};
 pupilMat.customProgramCacheKey=()=> 'hinako-pupil-v12';
 const corneaMat=new T.MeshPhysicalMaterial({name:'阳菜子 · 独立角膜',color:0x000000,transparent:true,opacity:.085,roughness:.115,metalness:0,clearcoat:1,clearcoatRoughness:.09,ior:1.376,specularIntensity:.65,envMapIntensity:.38,depthWrite:false});
 // The stable sky probe deliberately lacks bright texels. Approximate two
 // reflected sky openings on the existing corneal surface. Analytic normals
 // follow the eye curvature, even on the coarse LOD. No emissive component.
 corneaMat.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 vHinakoCornea;\n'+shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
   vec3 capNormal=position;
   capNormal.z-=.49*length(position);
   vHinakoCornea=normalMatrix*capNormal;`);
  shader.fragmentShader='varying vec3 vHinakoCornea;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
   vec3 reflected=reflect(-geometryViewDir,normalize(vHinakoCornea));
   vec3 opening=vec3(-.38,.245,1.0);
   vec3 skyRadiance=vec3(0.0);
   #if NUM_HEMI_LIGHTS > 0
    skyRadiance=hemisphereLights[0].skyColor;
   #endif
   #if NUM_DIR_LIGHTS > 0
    opening+=.105*directionalLights[0].direction;
    skyRadiance+=.27*directionalLights[0].color;
   #endif
   vec2 uvLight=reflected.xy-normalize(opening).xy;
   vec2 footprint=fwidth(uvLight);
   float blur=clamp(max(footprint.x,footprint.y),.015,.48);
   float glint=1.0-smoothstep(.04-blur*.3,.147+blur*.45,length(uvLight*vec2(.84,1.08)));
   float satellite=1.0-smoothstep(.01,.07+blur*.3,length(uvLight-vec2(.235,-.038)));
   float lightMask=clamp(glint+.43*satellite,0.0,1.0)*smoothstep(.36,.87,reflected.z);
   lightMask*=smoothstep(.03,.92,skyRadiance.g)*(1.0-smoothstep(.10,.48,blur));
   float skyBand=smoothstep(-.08,.28,reflected.y)*(1.0-smoothstep(.32,.75,reflected.y));
   outgoingLight+=skyRadiance*vec3(.095,.103,.128)*skyBand;
   outgoingLight=mix(outgoingLight,skyRadiance*2.55,lightMask);
   diffuseColor.a=mix(diffuseColor.a,.88,lightMask);
   #include <opaque_fragment>`);
 };
 corneaMat.customProgramCacheKey=()=> 'hinako-cornea-v12';
 for(const m of[scleraMat,irisMat,pupilMat,corneaMat]){m.userData.hinakoIndependentEye=true;materials.push(m);}
 const fitCandidates=regions.map(r=>{const width=r.upper.at(-1)[0]-r.upper[0][0],cx=r.centre[0],cy=r.centre[1],furthest=Math.max(...r.upper.concat(r.lower).map(p=>Math.hypot(p[0]-cx,p[1]-cy)));return{width,cx,cy,radius:clamp(Math.max(width*.52,furthest*1.035),.0125,.0210)};});
 const sharedRadius=(fitCandidates[0].radius+fitCandidates[1].radius)*.5;
 for(let side=0;side<regions.length;side++){
  const region=regions[side],fit=fitCandidates[side],explicit=region.globe||{},radius=explicit.radius??Math.max(sharedRadius,fit.radius),irisRadius=explicit.irisRadius??clamp((fitCandidates[0].width+fitCandidates[1].width)*.122,radius*.32,radius*.45),pupilRadius=irisRadius*.415;
  const cx=explicit.centre?.[0]??fit.cx,cy=explicit.centre?.[1]??fit.cy,cover=.00035,envelope=radius+.00022;
  const candidates=region.upper.concat(region.lower).map(p=>{const d2=(p[0]-cx)**2+(p[1]-cy)**2;return d2<envelope*envelope?p[2]-Math.sqrt(envelope*envelope-d2)-cover:Infinity;}).filter(Number.isFinite);
  const centreZ=explicit.centre?.[2]??Math.min(...candidates),centre=V(cx,cy,centreZ);
  if(!Number.isFinite(centreZ))throw new Error('Independent eye has no valid orbital fit: '+region.name);
  const pivot=new T.Group();pivot.name='阳菜子 · '+region.name+' · 眼球转动中心';pivot.position.copy(centre);parent.add(pivot);
  const baseZ=Math.sqrt(radius*radius-irisRadius*irisRadius),pupilBase=baseZ-radius*.048,pupilRim=baseZ-radius*.031*(1-pupilRadius*pupilRadius/(irisRadius*irisRadius))+.00004;
  function shapes(detail){const high=detail==='high',segments=high?64:24;return{globe:globeGeometry(radius,irisRadius,detail),iris:colourIris(radialSurface(irisRadius,pupilRadius,high?10:4,r=>baseZ-radius*.031*(1-r*r/(irisRadius*irisRadius))+.00006,segments)),pupil:radialSurface(pupilRadius,0,high?4:2,r=>pupilBase+(pupilRim-pupilBase)*(r/pupilRadius)**2,segments),cornea:radialSurface(irisRadius*1.035,0,high?12:6,r=>Math.sqrt(Math.max(0,radius*radius-r*r))+.00018*(1-(r/(irisRadius*1.035))**2),segments)};}
  const lodGeometry={high:shapes('high'),low:shapes('low')},initial=lodGeometry[options.detail==='low'?'low':'high'],globeG=initial.globe,irisG=initial.iris,pupilG=initial.pupil,corneaG=initial.cornea;
  function part(g,material,suffix){const mesh=new T.Mesh(g,material);mesh.name='阳菜子 · '+region.name+' · '+suffix;mesh.castShadow=suffix!=='角膜';mesh.receiveShadow=true;mesh.frustumCulled=false;mesh.userData.hinakoIndependentEye=true;mesh.userData.hinakoEyePart=suffix;pivot.add(mesh);report.triangles+=g.index.count/3;report.drawCalls++;return mesh;}
  const globe=part(globeG,scleraMat,'完整眼球'),iris=part(irisG,irisMat,'虹膜'),pupil=part(pupilG,pupilMat,'瞳孔'),cornea=part(corneaG,corneaMat,'角膜');cornea.renderOrder=2;
  const eye={r:region,region,pivot,centre,radius,irisRadius,pupilRadius,envelopeRadius:envelope,mesh:globe,eye:globe,g:globeG,iris,pupil,cornea,lodGeometry,meshes:[globe,iris,pupil,cornea]};eyes.push(eye);
  report.eyes.push({name:region.name,centre:centre.toArray(),radius,irisRadius,pupilRadius,globeVertices:globeG.attributes.position.count,globeTriangles:globeG.index.count/3,parts:eye.meshes.map(m=>({name:m.userData.hinakoEyePart,vertices:m.geometry.attributes.position.count,triangles:m.geometry.index.count/3})),closedGlobe:true,faceAtlasUsed:false});
 }
 function envelopeDepth(region,x,y){const eye=eyes.find(e=>e.r===region||e.r.name===region.name);if(!eye)return -Infinity;const d2=(x-eye.centre.x)**2+(y-eye.centre.y)**2,r2=eye.envelopeRadius**2;return d2>=r2?-Infinity:eye.centre.z+Math.sqrt(r2-d2);}
 // Centre the resting optical axis between the measured lid margins.
 const neutralPitch=regions.reduce((sum,r)=>{
  const nearest=curve=>curve.reduce((a,b)=>Math.abs(a[0]-r.centre[0])<Math.abs(b[0]-r.centre[0])?a:b);
  return sum+(r.centre[1]-(nearest(r.upper)[1]+nearest(r.lower)[1])*.5)/sharedRadius;
 },0)/regions.length;
 function setGaze(x=0,y=0){
  x=clamp(x,-.16,.16);y=clamp(y,-.10,.10);
  for(const eye of eyes)eye.pivot.rotation.set(neutralPitch*.68-y,x,0,'YXZ');
  socket.value.setFromMatrix4(rotation.makeRotationFromQuaternion(eyes[0].pivot.quaternion)).multiplyScalar(1/sharedRadius);
  report.gaze=[x,y];
 }
 function setBlink(amount){blink.value=clamp(amount,0,1);}
 function setDetail(value){const lod=value==='low'?'low':'high';if(report.activeLod===lod)return;report.activeLod=lod;report.triangles=0;for(const eye of eyes){const geometry=eye.lodGeometry[lod];eye.mesh.geometry=geometry.globe;eye.g=geometry.globe;eye.iris.geometry=geometry.iris;eye.pupil.geometry=geometry.pupil;eye.cornea.geometry=geometry.cornea;for(const mesh of eye.meshes)report.triangles+=mesh.geometry.index.count/3;}}
 function dispose(){for(const eye of eyes)eye.pivot.removeFromParent();for(const g of geometries)g.dispose();for(const m of materials)m.dispose();}
 setGaze(0,0);setDetail(options.detail);return{eyes,metrics:report,envelopeDepth,setGaze,setBlink,setDetail,dispose};
};
})();
