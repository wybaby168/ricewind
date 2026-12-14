/* Hinako V14 — complete independent ocular assemblies.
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
 const report={version:14,gaze:[0,0],method:'Closed independent globe, annular iris cup, recessed pupil and corneal cap; rigid ocular pivots',eyeCount:2,completeGlobes:2,sourceFaceTextureUsed:false,triangles:0,drawCalls:0,eyes:[]};
 function geometry(p,uv,indices){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();geometries.push(g);return g;}
 function globeGeometry(radius,irisRadius,detail='high'){
  const segments=detail==='low'?24:64,globeRings=detail==='low'?16:40;
  const p=[],uv=[],indices=[],baseZ=Math.sqrt(radius*radius-irisRadius*irisRadius),dent=radius*.060;
  // Make the transition from convex sclera to the iris cup an actual ring
  // on both LODs. Otherwise an interpolated globe triangle can cover the rim.
  const rim=Math.asin(irisRadius/radius),frontRings=Math.max(3,Math.round(globeRings*rim/Math.PI));
  function depth(r,z){return z>0&&r<irisRadius?baseZ-dent*(1-r*r/(irisRadius*irisRadius)):z;}
  p.push(0,0,depth(0,radius));uv.push(.5,0);
  for(let k=1;k<globeRings;k++){const angle=k<=frontRings?rim*k/frontRings:rim+(Math.PI-rim)*(k-frontRings)/(globeRings-frontRings),r=radius*Math.sin(angle),z=depth(r,radius*Math.cos(angle));for(let j=0;j<segments;j++){const a=TAU*j/segments;p.push(r*Math.cos(a),r*Math.sin(a),z);uv.push(j/segments,k/globeRings);}}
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
 // The lids are measured in the head frame while the optics rotate inside
 // them. Both eyes share materials but carry separate orientation matrices.
 const sockets=[new T.Matrix3(),new T.Matrix3()],blink={value:0},rotation=new T.Matrix4();
 // Sample both lid arcs in canonical, inner-to-outer order. Use a quartic
 // interpolant at the vertices instead of sampling another texture per pixel.
 function lidPolynomial(region,radius,curve){
  const knots=region[curve],left=knots[0][0],right=knots.at(-1)[0],positive=region.centre[0]>0;
  const samples=[0,.25,.5,.75,1].map(u=>{
   const x=left+(right-left)*(positive?u:1-u);
   let i=1;while(i<knots.length-1&&knots[i][0]<x)i++;
   const a=knots[i-1],b=knots[i],t=(x-a[0])/(b[0]-a[0]);
   return (a[1]+(b[1]-a[1])*t-region.centre[1])/radius;
  });
  const coefs=[];
  for(let degree=0,factorial=1;degree<5;degree++){
   coefs.push(samples[0]/factorial);
   for(let j=0;j<4-degree;j++)samples[j]=samples[j+1]-samples[j];
   factorial*=degree+1;
  }
  return coefs;
 }
 function socketShader(shader){
  shader.uniforms.hinakoLeftSocket={value:sockets[0]};
  shader.uniforms.hinakoRightSocket={value:sockets[1]};
  shader.uniforms.hinakoBlink=blink;
  shader.uniforms.hinakoLidFit={value:eyes[0].lidFit.map((c,i)=>c.clone().lerp(eyes[1].lidFit[i],.5))};
  shader.vertexShader=`uniform mat3 hinakoLeftSocket,hinakoRightSocket;
   uniform vec2 hinakoLidFit[5];
   uniform float hinakoBlink;
   attribute vec3 hinakoOrbit;
   varying vec3 vHinakoMargin;
   varying vec2 vHinakoPolar;\n`+shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
   vec3 inSocket=(hinakoOrbit.x<0.0?hinakoLeftSocket:hinakoRightSocket)*position;
   float along=clamp(inSocket.x*hinakoOrbit.x+hinakoOrbit.y,0.0,1.0);
   float q=along*4.0;
   vec2 lids=hinakoLidFit[0]+q*(hinakoLidFit[1]+(q-1.0)*(hinakoLidFit[2]
            +(q-2.0)*(hinakoLidFit[3]+(q-3.0)*hinakoLidFit[4])));
   lids=mix(lids,vec2(mix(lids.y,lids.x,.16)),hinakoBlink);
   vHinakoMargin=vec3(lids.x-inSocket.y*hinakoOrbit.z,inSocket.y*hinakoOrbit.z-lids.y,along);
   vHinakoPolar=uv;`);
  shader.fragmentShader='varying vec3 vHinakoMargin;\nvarying vec2 vHinakoPolar;\n'+shader.fragmentShader;
 }
 function shadeEye(m,iris=false){
  m.onBeforeCompile=shader=>{
   socketShader(shader);
   if(!iris){
    const angles=eyes.map(e=>Math.asin(e.irisRadius/e.radius)/Math.PI);
    shader.uniforms.hinakoLimbus={value:(angles[0]+angles[1])*.5};
    shader.fragmentShader='uniform float hinakoLimbus;\n'+shader.fragmentShader;
   }
   if(iris)shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    float a=vHinakoPolar.x*6.28318530718;
    // Stroma fibers bend through the collarette. Break their radial
    // regularity without a texture fetch, then filter by screen footprint.
    float r=clamp(vHinakoPolar.y,0.0,1.0);
    float arc=fwidth(a);
    a+=.024*sin(5.0*a+7.0*r)+.016*sin(14.0*a-11.0*r);
    float fibres=sin(a*37.0+r*5.0+1.2*sin(9.0*a))*.084*(1.0-smoothstep(.023,.11,arc))
                +sin(a*82.0-r*7.0+sin(17.0*a))*.105*(1.0-smoothstep(.012,.047,arc));
    float crypt=.5+.5*sin(a*13.0-1.65*sin(r*23.0)+.5*sin(a*22.0));
    fibres+=.25*(crypt-.5)*smoothstep(.32,.58,r)*(1.0-smoothstep(.68,.90,r))*(1.0-smoothstep(.09,.34,arc));
    float collarette=r-.50+.033*sin(12.0*a)+.014*sin(21.0*a);
    float glintRing=(1.0-smoothstep(.00,.078,abs(collarette)))*(1.0-smoothstep(.12,.45,arc));
    diffuseColor.rgb*=1.0+fibres+glintRing*vec3(.26,.16,.05);`);
   shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    float top=vHinakoMargin.x,bottom=vHinakoMargin.y;
    float horizontal=vHinakoMargin.z;
    float lidShadow=mix(.18,1.0,smoothstep(-.065,.405,top))*mix(.62,1.0,smoothstep(-.046,.145,bottom));
    ${iris?
      'outgoingLight=(totalDiffuse+.12*totalSpecular)*lidShadow;':
      `float along=horizontal;
       float canthus=1.0-smoothstep(.065,.365,along);
       float corner=max(.8*canthus,.98*smoothstep(.62,.995,along));
       vec3 vascular=mix(vec3(1.0),vec3(.77,.43,.43),corner);
       float edge=smoothstep(hinakoLimbus-.005,hinakoLimbus+.027,vHinakoPolar.y);
       // A thin peach transition into the tarsal surfaces, with deeper
       // occlusion where the upper lid overhangs the eye white.
       float upperFold=1.0-smoothstep(-.06,.34,top);
       float wetRim=1.0-smoothstep(-.025,.134,bottom);
       vec3 fold=mix(vec3(1.0),vec3(.51,.37,.37),upperFold);
       fold*=mix(vec3(1.0),vec3(.90,.68,.65),wetRim);
       outgoingLight=(totalDiffuse*vascular+.33*totalSpecular)*fold*lidShadow*mix(.32,.88,edge);`}
    #include <opaque_fragment>`);
  };
  m.customProgramCacheKey=()=>iris?'hinako-iris-v14':'hinako-sclera-v14';
  return m;
 }
 function colourIris(g){
  const uv=g.attributes.uv,colours=new Float32Array(uv.count*3);
  const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};
  // Linear reflectance. A warm pupillary zone, an umber collarette and a
  // narrow dark limbus are preserved as vertex colours in the editable GLB.
  const core=[.038,.018,.016],stroma=[.097,.044,.032],limbus=[.037,.021,.018];
  for(let i=0;i<uv.count;i++){
   const a=uv.getX(i)*TAU,r=uv.getY(i);
   const fibre=.105*Math.sin(17*a+Math.sin(10*r))+.087*Math.sin(9*a-8*r)+.068*Math.sin(5*a+11*r);
   const scatter=smooth(.32,.61,r)*(1-.26*Math.sin(a)),rim=smooth(.76,1,r);
   for(let c=0;c<3;c++){
    const brown=core[c]+(stroma[c]-core[c])*scatter*(1+fibre);
    colours[i*3+c]=brown*(1-rim)+limbus[c]*rim;
   }
  }
  g.setAttribute('color',new T.BufferAttribute(colours,3));return g;
 }
 const scleraMat=shadeEye(new T.MeshStandardMaterial({name:'阳菜子 · 完整巩膜球',color:0xcebdc1,roughness:.43,metalness:0,envMapIntensity:.33}));
 const irisMat=shadeEye(new T.MeshStandardMaterial({name:'阳菜子 · 独立虹膜纤维',color:0xffffff,vertexColors:true,roughness:.59,metalness:0,envMapIntensity:.43}),true);
 const pupilMat=new T.MeshStandardMaterial({name:'阳菜子 · 独立瞳孔',color:0x21191a,roughness:.89,metalness:0,envMapIntensity:.09});
 pupilMat.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>','outgoingLight=totalDiffuse+.18*totalSpecular;\n#include <opaque_fragment>');};
 pupilMat.customProgramCacheKey=()=> 'hinako-pupil-v14';
 const corneaMat=new T.MeshPhysicalMaterial({name:'阳菜子 · 独立角膜',color:0x000000,transparent:true,opacity:.095,roughness:.115,metalness:0,clearcoat:1,clearcoatRoughness:.09,ior:1.376,specularIntensity:.65,envMapIntensity:.38,depthWrite:false});
 // The stable game probe has no bright texels. Approximate an area reflection
 // of that sky using the corneal normal and the scene lights. The reflected
 // image moves with gaze and the viewer, and fades behind the upper lid.
 corneaMat.onBeforeCompile=shader=>{
  socketShader(shader);
  shader.vertexShader='varying vec4 vHinakoCornea;\n'+shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
   vec3 capNormal=position;
   capNormal.z-=.565*length(position);
   vHinakoCornea=vec4(normalMatrix*capNormal,normalize(normalMatrix[2]).x);`);
  shader.fragmentShader='varying vec4 vHinakoCornea;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
   vec3 reflected=reflect(-geometryViewDir,normalize(vHinakoCornea.xyz));
   vec3 opening=vec3(.237,.288,1.0);
   vec3 skyRadiance=vec3(0.0);
   #if NUM_HEMI_LIGHTS > 0
    skyRadiance=hemisphereLights[0].skyColor;
   #endif
   #if NUM_DIR_LIGHTS > 0
    opening+=.14*directionalLights[0].direction;
    skyRadiance+=.22*directionalLights[0].color;
   #endif
   vec2 delta=reflected.xy-normalize(opening).xy;
   vec2 footprint=fwidth(delta);
   float blur=clamp(max(footprint.x,footprint.y),.012,.55);
   // The sky opening reflects as a soft, broken area. The bright
   // centre, reflected frame and broad sky resolve at different scales.
   vec2 d=vec2(delta.x+.14*delta.y,delta.y-.08*delta.x);
   vec2 corner=max(abs(d)-vec2(.107,.060),vec2(0.0));
   float panel=1.0-smoothstep(-.006-.16*blur,.089+.38*blur,length(corner));
   float cloud=smoothstep(.012,.055+.17*blur,abs(d.y+.009+.14*d.x));
   panel*=.84+.16*cloud;
   float gap=(1.0-smoothstep(.002,.028+.19*blur,abs(d.x-.035-.29*d.y)))*(1.0-smoothstep(.018,.12,blur));
   float crest=1.0-smoothstep(.012,.066+.33*blur,length(d-vec2(-.056,-.031)));
   float satellite=1.0-smoothstep(.005,.069+.26*blur,length(d-vec2(.184,.036)));
   panel=clamp(.74*panel*(1.0-.44*gap)+.72*crest,0.0,1.0);
   // At glancing angles the main opening is hidden by the upper lid.
   // A dimmer side reflection becomes visible on the curved peripheral cap.
   float oblique=smoothstep(.12,.49,abs(vHinakoCornea.w));
   vec2 sideDelta=reflected.xy-vec2(sign(vHinakoCornea.w)*.583,.263);
   float sidelight=1.0-smoothstep(.047-blur*.19,.169+blur*.28,length(sideDelta*vec2(.89,1.12)));
   float reflectedSky=smoothstep(-.18,.31,reflected.y)*(1.0-smoothstep(.61,.97,reflected.y));
   float halo=(1.0-smoothstep(.10,.45,length(delta*vec2(.86,1.18))))*reflectedSky;
   float facing=smoothstep(.21,.75,reflected.z);
   float visibility=smoothstep(-.025,.075,vHinakoMargin.x)*smoothstep(-.01,.08,vHinakoMargin.y);
   float lightMask=clamp(panel+.56*satellite+.94*sidelight*oblique,0.0,1.0)*visibility*facing;
   lightMask*=smoothstep(.015,.70,skyRadiance.g)*(1.0-smoothstep(.22,.55,blur));
   outgoingLight=min(outgoingLight,vec3(3.0))+skyRadiance*vec3(.116,.145,.176)*(reflectedSky+.72*halo)*facing*visibility;
   outgoingLight=mix(outgoingLight,skyRadiance*vec3(4.31,4.85,5.61),lightMask);
   diffuseColor.a=mix(diffuseColor.a+.145*reflectedSky*facing*visibility,.95,lightMask);
   #include <opaque_fragment>`);
 };
 corneaMat.customProgramCacheKey=()=> 'hinako-cornea-v14';
 for(const m of[scleraMat,irisMat,pupilMat,corneaMat]){m.userData.hinakoIndependentEye=true;materials.push(m);}
 const fitCandidates=regions.map(r=>{const width=r.upper.at(-1)[0]-r.upper[0][0],cx=r.centre[0],cy=r.centre[1],furthest=Math.max(...r.upper.concat(r.lower).map(p=>Math.hypot(p[0]-cx,p[1]-cy)));return{width,cx,cy,radius:clamp(Math.max(width*.52,furthest*1.035),.0125,.0210)};});
 const sharedRadius=(fitCandidates[0].radius+fitCandidates[1].radius)*.5;
 for(let side=0;side<regions.length;side++){
  const region=regions[side],fit=fitCandidates[side],explicit=region.globe||{},radius=explicit.radius??Math.max(sharedRadius,fit.radius),irisRadius=explicit.irisRadius??clamp((fitCandidates[0].width+fitCandidates[1].width)*.108,radius*.32,radius*.45),pupilRadius=irisRadius*.425;
  const cx=explicit.centre?.[0]??fit.cx,cy=explicit.centre?.[1]??fit.cy,cover=.00035,envelope=radius+.00022;
  const candidates=region.upper.concat(region.lower).map(p=>{const d2=(p[0]-cx)**2+(p[1]-cy)**2;return d2<envelope*envelope?p[2]-Math.sqrt(envelope*envelope-d2)-cover:Infinity;}).filter(Number.isFinite);
  // Fit the globe just inside the moving lids. The old minimum came
  // from the most recessed scan sample, even at the tear duct.
  const centreZ=explicit.centre?.[2]??(Math.min(...candidates)+.00084),centre=V(cx,cy,centreZ);
  if(!Number.isFinite(centreZ))throw new Error('Independent eye has no valid orbital fit: '+region.name);
  const pivot=new T.Group();pivot.name='阳菜子 · '+region.name+' · 眼球转动中心';pivot.position.copy(centre);parent.add(pivot);
  const baseZ=Math.sqrt(radius*radius-irisRadius*irisRadius),pupilBase=baseZ-radius*.048,pupilRim=baseZ-radius*.031*(1-pupilRadius*pupilRadius/(irisRadius*irisRadius))+.00004;
  function shapes(detail){const high=detail==='high',segments=high?64:24;return{globe:globeGeometry(radius,irisRadius,detail),iris:colourIris(radialSurface(irisRadius,pupilRadius,high?10:4,r=>baseZ-radius*.031*(1-r*r/(irisRadius*irisRadius))+.00006,segments)),pupil:radialSurface(pupilRadius,0,high?4:2,r=>pupilBase+(pupilRim-pupilBase)*(r/pupilRadius)**2,segments),cornea:radialSurface(irisRadius*1.035,0,high?12:6,r=>Math.sqrt(Math.max(0,radius*radius-r*r))+.00018*(1-(r/(irisRadius*1.035))**2),segments)};}
  const lodGeometry={high:shapes('high'),low:shapes('low')},initial=lodGeometry[options.detail==='low'?'low':'high'],globeG=initial.globe,irisG=initial.iris,pupilG=initial.pupil,corneaG=initial.cornea;
  const upper=lidPolynomial(region,radius,'upper'),lower=lidPolynomial(region,radius,'lower');
  const lidFit=upper.map((y,i)=>new T.Vector2(y,lower[i]));
  const inner=cx<0?region.upper.at(-1)[0]:region.upper[0][0],scale=Math.sign(cx)/fit.width;
  for(const level of Object.values(lodGeometry))for(const g of [level.globe,level.iris,level.cornea]){
   const orbit=new T.BufferAttribute(new Float32Array(g.attributes.position.count*3),3);
   for(let i=0;i<orbit.count;i++)orbit.setXYZ(i,scale,(cx-inner)*scale,1/radius);
   g.setAttribute('hinakoOrbit',orbit);
  }
  function part(g,material,suffix){const mesh=new T.Mesh(g,material);mesh.name='阳菜子 · '+region.name+' · '+suffix;mesh.castShadow=suffix!=='角膜';mesh.receiveShadow=true;mesh.frustumCulled=false;mesh.userData.hinakoIndependentEye=true;mesh.userData.hinakoEyePart=suffix;pivot.add(mesh);report.triangles+=g.index.count/3;report.drawCalls++;return mesh;}
  const globe=part(globeG,scleraMat,'完整眼球'),iris=part(irisG,irisMat,'虹膜'),pupil=part(pupilG,pupilMat,'瞳孔'),cornea=part(corneaG,corneaMat,'角膜');cornea.renderOrder=2;
  const eye={r:region,region,lidFit,pivot,centre,radius,irisRadius,pupilRadius,envelopeRadius:envelope,mesh:globe,eye:globe,g:globeG,iris,pupil,cornea,lodGeometry,meshes:[globe,iris,pupil,cornea]};eyes.push(eye);
  report.eyes.push({name:region.name,centre:centre.toArray(),radius,irisRadius,pupilRadius,globeVertices:globeG.attributes.position.count,globeTriangles:globeG.index.count/3,parts:eye.meshes.map(m=>({name:m.userData.hinakoEyePart,vertices:m.geometry.attributes.position.count,triangles:m.geometry.index.count/3})),closedGlobe:true,faceAtlasUsed:false});
 }
 function envelopeDepth(region,x,y){const eye=eyes.find(e=>e.r===region||e.r.name===region.name);if(!eye)return -Infinity;const d2=(x-eye.centre.x)**2+(y-eye.centre.y)**2,r2=eye.envelopeRadius**2;return d2>=r2?-Infinity:eye.centre.z+Math.sqrt(r2-d2);}
 // Centre the resting optical axis between the measured lid margins.
 const neutralPitch=regions.reduce((sum,r)=>{
  const nearest=curve=>curve.reduce((a,b)=>Math.abs(a[0]-r.centre[0])<Math.abs(b[0]-r.centre[0])?a:b);
  return sum+(r.centre[1]-(nearest(r.upper)[1]+nearest(r.lower)[1])*.5)/sharedRadius;
 },0)/regions.length;
 // The optical axis through the pupil is pitched down slightly relative
 // to the visual axis. Calibrate the offset from the measured lid centres.
 const restPitch=neutralPitch*.88-.034;
 const midpoint=eyes[0].centre.clone().lerp(eyes[1].centre,.5);
 // A single fixation point gives both eyes the same subject. At infinity the
 // two axes are parallel. Close subjects have a bounded, symmetric vergence.
 function setGaze(x=0,y=0,focus=0){
  x=clamp(x,-.16,.16);y=clamp(y,-.10,.10);focus=clamp(focus,0,1/.72);
  const yaw=Math.tan(x),pitch=Math.tan(y);
  for(let i=0;i<eyes.length;i++){
   const eye=eyes[i],d=eye.centre,z=1+(midpoint.z-d.z)*focus;
   const dx=yaw+(midpoint.x-d.x)*focus;
   const dy=pitch*Math.hypot(1,yaw)+(midpoint.y-d.y)*focus;
   const horizontal=focus>0?Math.atan2(dx,z):x,vertical=focus>0?Math.atan2(dy,Math.hypot(dx,z)):y;
   eye.pivot.rotation.set(restPitch-vertical,horizontal,0,'YXZ');
   sockets[i].setFromMatrix4(rotation.makeRotationFromQuaternion(eye.pivot.quaternion));
  }
  report.gaze[0]=x;report.gaze[1]=y;
  report.vergence=eyes[0].pivot.rotation.y-eyes[1].pivot.rotation.y;
 }
 function setBlink(amount){blink.value=clamp(amount,0,1);}
 function setDetail(value){const lod=value==='low'?'low':'high';if(report.activeLod===lod)return;report.activeLod=lod;report.triangles=0;for(const eye of eyes){const geometry=eye.lodGeometry[lod];eye.mesh.geometry=geometry.globe;eye.g=geometry.globe;eye.iris.geometry=geometry.iris;eye.pupil.geometry=geometry.pupil;eye.cornea.geometry=geometry.cornea;for(const mesh of eye.meshes)report.triangles+=mesh.geometry.index.count/3;}}
 function dispose(){for(const eye of eyes)eye.pivot.removeFromParent();for(const g of geometries)g.dispose();for(const m of materials)m.dispose();}
 setGaze(0,0);setDetail(options.detail);return{eyes,metrics:report,envelopeDepth,midpoint,restPitch,setGaze,setBlink,setDetail,dispose};
};
})();
