/* Hinako V11 — complete independent ocular assemblies.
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
 const report={version:11,method:'Closed independent globe, annular iris cup, recessed pupil and corneal cap; rigid ocular pivots',eyeCount:2,completeGlobes:2,sourceFaceTextureUsed:false,triangles:0,drawCalls:0,eyes:[]};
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
 function irisMaterial(){
  const m=new T.MeshStandardMaterial({name:'阳菜子 · 独立虹膜纤维',color:0xffffff,vertexColors:true,roughness:.48,metalness:0,envMapIntensity:.32});
  m.onBeforeCompile=shader=>{
   shader.vertexShader='varying vec2 vHinakoIrisUV;\n'+shader.vertexShader;
   shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nvHinakoIrisUV=uv;');
   shader.fragmentShader='varying vec2 vHinakoIrisUV;\n'+shader.fragmentShader;
   shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    float a=vHinakoIrisUV.x*6.28318530718;
    float r=clamp(vHinakoIrisUV.y,0.0,1.0);
    float angularFootprint=max(fwidth(a),.00001);
    float fibre=.5+sin(a*87.0+sin(r*16.0)*1.4)*.24*exp(-pow(angularFootprint*87.0,2.0))+sin(a*163.0-r*11.0)*.14*exp(-pow(angularFootprint*163.0,2.0))+sin(a*41.0+r*19.0)*.12*exp(-pow(angularFootprint*41.0,2.0));
    float ring=sin(r*82.0+sin(a*13.0))*.025*exp(-pow(fwidth(r)*82.0,2.0));
    diffuseColor.rgb*=.88+.24*fibre+ring;`);
  };
  m.customProgramCacheKey=()=> 'hinako-independent-brown-iris-v11';m.userData.hinakoIndependentEye=true;materials.push(m);return m;
 }
 function colourIris(g){
  // The authored brown iris survives ordinary GLB export. The runtime shader
  // only adds subpixel-filtered fine fibres to these standard vertex colours.
  const uv=g.attributes.uv,colours=new Float32Array(uv.count*3),smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};
  for(let i=0;i<uv.count;i++){const a=uv.getX(i)*TAU,r=uv.getY(i),fibre=.5+.22*Math.sin(a*23+Math.sin(r*9))+.16*Math.sin(a*13-r*8)+.12*Math.sin(a*7+r*11),t=smooth(.22,.70,r),edge=smooth(.79,1,r)*.88,inner=[.012,.0065,.0038],outer=[.032,.017,.009],rim=[.005,.0028,.0016];for(let c=0;c<3;c++)colours[i*3+c]=((inner[c]+(outer[c]-inner[c])*t)*(.80+.35*fibre))*(1-edge)+rim[c]*edge;}
  g.setAttribute('color',new T.BufferAttribute(colours,3));return g;
 }
 const scleraMat=new T.MeshStandardMaterial({name:'阳菜子 · 完整巩膜球',color:0xded8ce,roughness:.43,metalness:0,envMapIntensity:.32});
 const irisMat=irisMaterial(),pupilMat=new T.MeshStandardMaterial({name:'阳菜子 · 独立瞳孔',color:0x080604,roughness:.75,metalness:0,envMapIntensity:.05});
 // A clear corneal shell contributes restrained wet reflection, not a white
 // diffuse veil over the dark iris and pupil. Keep its absorption very low.
 const corneaMat=new T.MeshPhysicalMaterial({name:'阳菜子 · 独立角膜',color:0x000000,transparent:true,opacity:.085,roughness:.075,metalness:0,clearcoat:1,clearcoatRoughness:.045,ior:1.376,specularIntensity:.65,envMapIntensity:.38,depthWrite:false});
 for(const m of[scleraMat,pupilMat,corneaMat]){m.userData.hinakoIndependentEye=true;materials.push(m);}
 const fitCandidates=regions.map(r=>{const width=r.upper.at(-1)[0]-r.upper[0][0],cx=r.centre[0],cy=r.centre[1],furthest=Math.max(...r.upper.concat(r.lower).map(p=>Math.hypot(p[0]-cx,p[1]-cy)));return{width,cx,cy,radius:clamp(Math.max(width*.52,furthest*1.035),.0125,.0210)};});
 const sharedRadius=(fitCandidates[0].radius+fitCandidates[1].radius)*.5;
 for(let side=0;side<regions.length;side++){
  const region=regions[side],fit=fitCandidates[side],explicit=region.globe||{},radius=explicit.radius??Math.max(sharedRadius,fit.radius),irisRadius=explicit.irisRadius??clamp((fitCandidates[0].width+fitCandidates[1].width)*.122,radius*.32,radius*.45),pupilRadius=irisRadius*.36;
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
 function setGaze(x=0,y=0){x=clamp(x,-.16,.16);y=clamp(y,-.10,.10);for(const eye of eyes)eye.pivot.rotation.set(-y,x,0,'YXZ');report.gaze=[x,y];}
 function setDetail(value){const lod=value==='low'?'low':'high';if(report.activeLod===lod)return;report.activeLod=lod;report.triangles=0;for(const eye of eyes){const geometry=eye.lodGeometry[lod];eye.mesh.geometry=geometry.globe;eye.g=geometry.globe;eye.iris.geometry=geometry.iris;eye.pupil.geometry=geometry.pupil;eye.cornea.geometry=geometry.cornea;for(const mesh of eye.meshes)report.triangles+=mesh.geometry.index.count/3;}}
 function dispose(){for(const eye of eyes)eye.pivot.removeFromParent();for(const g of geometries)g.dispose();for(const m of materials)m.dispose();}
 setGaze(0,0);setDetail(options.detail);return{eyes,metrics:report,envelopeDepth,setGaze,setDetail,dispose};
};
})();
