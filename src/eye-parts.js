/* Hinako V18 — complete independent ocular assemblies.
 * Each side owns a closed scleral globe, a curved iris, a pupil
 * and a thin corneal cap. Gaze rotates the complete assembly about its centre.
 * Dimensions are fitted from the supplied eyelid landmarks, not a face atlas.
 */
(function(){
'use strict';
// Sculta bake: eyeSections
const eyeSections={
 sclera:[[0,16.801663],[2.4096,16.928639],[4.0662,17.163247],[5.8734,17.556079],[7.53,18.041663],[8.679185,17.517826],[9.714007,16.965865],[10.876858,16.24489],[12.140276,15.323714],[13.468414,14.170544],[14.815822,12.755153],[16.126516,11.051606],[17.423104,8.867804],[18.552649,6.164552],[19.356544,2.743483],[19.503205,-1.351852],[18.681423,-5.762545],[16.674986,-10.20526],[13.490966,-14.149076],[9.400082,-17.14179],[4.677324,-18.982232],[0,-19.55]],
 iris:[[2.95,18.876148],[3.23,18.856328],[3.62,18.821926],[3.98,18.796588],[4.22,18.731109],[4.8,18.591583],[5.46,18.472078],[6.1,18.353974],[6.68,18.239353],[7.2,18.130877],[7.53,18.041663]],
 pupil:[[0,19.02],[1.5,18.96937],[2.46,18.90161],[2.95,18.876148]],
 cornea:[[0,19.738],[0.935226,19.71291],[1.792517,19.645704],[2.649807,19.535857],[3.507097,19.382786],[4.364388,19.185659],[5.221679,18.943367],[6.078969,18.654488],[6.93626,18.317236],[7.79355,17.929391]]
};
// End Sculta bake
window.createHinakoEyeParts=function(T,options={}){
 const parent=options.parent,regions=options.regions||[];
 if(!parent||regions.length!==2)throw new Error('Independent eyes require two measured eyelid apertures.');
 const clamp=T.MathUtils.clamp,V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),TAU=Math.PI*2;
 const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};
 const geometries=[],materials=[],eyes=[];
 const report={version:18,gaze:[0,0],method:'Closed independent globe, refracted iris profile, entrance pupil and corneal cap; rigid ocular pivots',eyeCount:2,completeGlobes:2,sourceFaceTextureUsed:false,triangles:0,drawCalls:0,eyes:[]};
 function geometry(p,uv,indices){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();geometries.push(g);return g;}
 // Reconstruct the Sculta meridians in the measured socket. One column
 // of vertices defines a complete lathe. Close the sclera at both poles,
 // splitting only the angular UV seam of the visible iris stroma.
 // Sag in the optical frame. A continuous limbal transition avoids a
 // vertical edge when the cornea is viewed nearly tangent to the face.
 function sag(distance2,irisRadius){
  return .00041-.00102*Math.min(1,distance2/(irisRadius*irisRadius));
 }
 function optic(name,radius,irisRadius,high){
  const source=eyeSections[name],globe=name==='sclera',split=name==='iris';
  const segments=high?56:24,cols=segments+Number(split);
  const maxR=eyeSections.iris.at(-1)[0],baseR=-eyeSections.sclera.at(-1)[1];
  const baseZ=Math.sqrt(baseR*baseR-maxR*maxR),seat=Math.sqrt(radius*radius-irisRadius*irisRadius);
  const p=[],uv=[],indices=[];
  let prev=-1,pole=false;
  for(let i=0;i<source.length;i++){
   const [x,z]=source[i];
   // Spend angular resolution around the silhouette and corneal margin.
   if(!high&&i<source.length-1){
    if(globe? (i%2===1&&i!==5&&i!==7) : i%2===1)continue;
   }
   let r=x*irisRadius/maxR,depth=seat+(z-baseZ)*radius/baseR;
   if(globe&&(z<0||x>maxR)){
    const arc=Math.atan2(x,z),start=Math.asin(maxR/baseR),end=Math.asin(irisRadius/radius);
    const phi=end+(arc-start)*(Math.PI-end)/(Math.PI-start);
    r=radius*Math.sin(phi);depth=radius*Math.cos(phi);
   }else if(!globe){
    const bulge=z-Math.sqrt(baseR*baseR-x*x);
    depth=Math.sqrt(radius*radius-r*r)+bulge*radius/baseR;
    // Apparent depth through the convex cornea. Keep the pupil and
    // stroma continuous at their seam and taper to zero at the limbus.
    if(name!=='cornea')depth+=.000396*Math.max(0,1-(r/irisRadius)**2);
   }
   if(depth>0)depth+=sag(r*r,irisRadius)*smooth(.005,.014,depth);
   const start=p.length/3;
   for(let j=0;j<(x?cols:1);j++){
    const a=TAU*j/segments;
    p.push(x?r*Math.cos(a):0,x?r*Math.sin(a):0,depth);
    uv.push(j/segments,globe?Math.atan2(r,depth)/Math.PI:r/irisRadius);
   }
   if(prev>=0)for(let j=0;j<segments;j++){
    const k=(j+1)%cols;
    if(pole)indices.push(prev,start+j,start+k);
    else if(!x)indices.push(prev+j,start,prev+k);
    else indices.push(prev+j,start+j,start+k,prev+j,start+k,prev+k);
   }
   prev=start;pole=!x;
  }
  const g=geometry(p,uv,indices);
  if(split){
   const normal=g.attributes.normal,left=V(),right=V();
   for(let j=0;j<normal.count;j+=cols){
    left.fromBufferAttribute(normal,j).add(right.fromBufferAttribute(normal,j+segments)).normalize();
    for(const k of [j,j+segments])normal.setXYZ(k,left.x,left.y,left.z);
   }
  }
  return g;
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
   if(options.shadowMargin)return (options.shadowMargin(region,x,curve==='upper',u)-region.centre[1])/radius;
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
   varying vec3 vHinakoPolar;\n`+shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
   vec3 inSocket=(hinakoOrbit.x<0.0?hinakoLeftSocket:hinakoRightSocket)*position;
   float along=clamp(inSocket.x*hinakoOrbit.x+hinakoOrbit.y,0.0,1.0);
   float q=along*4.0;
   vec2 lids=hinakoLidFit[0]+q*(hinakoLidFit[1]+(q-1.0)*(hinakoLidFit[2]
            +(q-2.0)*(hinakoLidFit[3]+(q-3.0)*hinakoLidFit[4])));
   lids=mix(lids,vec2(mix(lids.y,lids.x,.16)),hinakoBlink);
   vHinakoMargin=vec3(lids.x-inSocket.y*hinakoOrbit.z,inSocket.y*hinakoOrbit.z-lids.y,along);
   vHinakoPolar=vec3(uv,sign(hinakoOrbit.x));`);
  shader.fragmentShader='varying vec3 vHinakoMargin;\nvarying vec3 vHinakoPolar;\n'+shader.fragmentShader;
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
    float a=vHinakoPolar.x*6.28318530718+.71*vHinakoPolar.z;
    // Stroma fibers bend through the collarette. Break their radial
    // regularity without a texture fetch, then filter by screen footprint.
    float r=clamp(vHinakoPolar.y,0.0,1.0);
    float arc=fwidth(a);
    a+=.024*sin(5.0*a+7.0*r)+.016*sin(14.0*a-11.0*r);
    float fibres=sin(a*37.0+r*5.0+1.2*sin(9.0*a))*.084*(1.0-smoothstep(.023,.11,arc))
                +sin(a*82.0-r*7.0+sin(17.0*a))*.105*(1.0-smoothstep(.012,.047,arc));
    float crypt=.5+.5*sin(a*13.0-1.65*sin(r*23.0)+.5*sin(a*22.0));
    fibres+=.25*(crypt-.5)*smoothstep(.32,.58,r)*(1.0-smoothstep(.68,.90,r))*(1.0-smoothstep(.09,.34,arc));
    float collarette=r-.54+.033*sin(12.0*a)+.014*sin(21.0*a);
    float glintRing=(1.0-smoothstep(.00,.078,abs(collarette)))*(1.0-smoothstep(.12,.45,arc));
    float outer=1.-smoothstep(.75,.968,r);
    float inner=smoothstep(.345,.458,r);
    diffuseColor.rgb*=1.0+.56*fibres+glintRing*vec3(.29,.17,.05);
    diffuseColor.rgb*=mix(.78,1.,outer)*mix(.74,1.,inner);`);
   shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    float top=vHinakoMargin.x,bottom=vHinakoMargin.y;
    float horizontal=vHinakoMargin.z;
    float lidShadow=mix(.19,1.0,smoothstep(-.08,.427,top))*mix(.68,1.0,smoothstep(-.035,.131,bottom));
    ${iris?
      'outgoingLight=(totalDiffuse+.057*totalSpecular)*lidShadow*mix(vec3(1.03,1.04,1.03),vec3(1.43,1.47,1.50),smoothstep(.17,.596,top));':
      `float along=horizontal;
       float canthus=1.0-smoothstep(.065,.365,along);
       float temple=smoothstep(.638,.96,along);
       float corner=max(.86*canthus,temple);
       vec3 vascular=mix(vec3(1.0),vec3(.969,.757,.744),corner);
       float edge=smoothstep(hinakoLimbus-.009,hinakoLimbus+.038,vHinakoPolar.y);
       // A thin peach transition into the tarsal surfaces, with deeper
       // occlusion where the upper lid overhangs the eye white.
       float upperFold=1.0-smoothstep(-.018,.159,top);
       float wetRim=1.0-smoothstep(-.034,.105,bottom);
       vec3 fold=mix(vec3(1.0),vec3(.39,.285,.275),upperFold);
       fold*=mix(vec3(1.0),vec3(.782,.587,.573),wetRim);
       outgoingLight=(totalDiffuse*vascular+.20*totalSpecular)*fold*mix(lidShadow,max(lidShadow,.41),corner)*mix(.43,.742,edge);`}
    #include <opaque_fragment>`);
  };
  m.customProgramCacheKey=()=>iris?'hinako-iris-v24':'hinako-sclera-v24';
  return m;
 }
 function colourIris(g){
  const uv=g.attributes.uv,colours=new Float32Array(uv.count*3);
  // Linear reflectance. A warm pupillary zone, an umber collarette and a
  // narrow dark limbus are preserved as vertex colours in the editable GLB.
  const core=[.026,.014,.012],stroma=[.071,.037,.025],limbus=[.038,.021,.017];
  for(let i=0;i<uv.count;i++){
   const a=uv.getX(i)*TAU,r=uv.getY(i);
   const fibre=.105*Math.sin(17*a+Math.sin(10*r))+.087*Math.sin(9*a-8*r)+.068*Math.sin(5*a+11*r);
   const scatter=smooth(.385,.541,r)*(1-.33*Math.sin(a)),rim=smooth(.816,.977,r);
   for(let c=0;c<3;c++){
    const brown=core[c]+(stroma[c]-core[c])*scatter*(1+.68*fibre);
    colours[i*3+c]=brown*(1-rim)+limbus[c]*rim;
   }
  }
  g.setAttribute('color',new T.BufferAttribute(colours,3));return g;
 }
 const scleraMat=shadeEye(new T.MeshStandardMaterial({name:'阳菜子 · 完整巩膜球',color:0xcabdc2,roughness:.43,metalness:0,envMapIntensity:.33}));
 const irisMat=shadeEye(new T.MeshStandardMaterial({name:'阳菜子 · 独立虹膜纤维',color:0xffffff,vertexColors:true,roughness:.59,metalness:0,envMapIntensity:.43}),true);
 const pupilMat=new T.MeshStandardMaterial({name:'阳菜子 · 独立瞳孔',color:0x211b19,roughness:.89,metalness:0,envMapIntensity:.09});
 // The pupil shares the dynamic upper-lid shadow with the iris. Keep
 // the dark aperture visible through the reflected sky on the cornea.
 pupilMat.onBeforeCompile=shader=>{
  socketShader(shader);
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
   float shade=mix(.38,1.,smoothstep(-.022,.412,vHinakoMargin.x));
   outgoingLight=(totalDiffuse+.047*totalSpecular)*shade;
   #include <opaque_fragment>`);
 };
 pupilMat.customProgramCacheKey=()=> 'hinako-pupil-v18';
 const corneaMat=new T.MeshPhysicalMaterial({name:'阳菜子 · 独立角膜',color:0x000000,transparent:true,opacity:.095,roughness:.115,metalness:0,clearcoat:1,clearcoatRoughness:.09,ior:1.376,specularIntensity:.65,envMapIntensity:.38,depthWrite:false});
 // The stable game probe has no bright texels. Approximate an area reflection
 // of that sky using the corneal normal and the scene lights. The reflected
 // image moves with gaze and the viewer, and fades behind the upper lid.
 corneaMat.onBeforeCompile=shader=>{
  socketShader(shader);
  shader.vertexShader='varying vec4 vHinakoCornea;\n'+shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
   vec3 capNormal=position;
   capNormal.z-=.602*length(position);
   vHinakoCornea=vec4(normalMatrix*capNormal,normalize(normalMatrix[2]).x);`);
  shader.fragmentShader='varying vec4 vHinakoCornea;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
   vec3 reflected=reflect(-geometryViewDir,normalize(vHinakoCornea.xyz));
   vec3 opening=vec3(.254,.343,1.);
   vec3 skyRadiance=vec3(0.);
   #if NUM_HEMI_LIGHTS > 0
    skyRadiance=hemisphereLights[0].skyColor;
   #endif
   #if NUM_DIR_LIGHTS > 0
    opening+=.126*directionalLights[0].direction;
    skyRadiance+=.20*directionalLights[0].color;
   #endif
   // A narrow break in the sky and its softer neighbour are reflected
   // by the same corneal normal. Filter both against the pixel footprint.
   vec2 delta=reflected.xy-normalize(opening).xy;
   vec2 footprint=fwidth(delta);
   float blur=clamp(max(footprint.x,footprint.y),.012,.55);
   vec2 d=vec2(delta.x+.10*delta.y,delta.y-.084*delta.x);
   float glint=1.-smoothstep(.052-.10*blur,.149+.324*blur,length((d+vec2(.146,-.043))*vec2(.92,1.14)));
   float echo=1.-smoothstep(.039-.08*blur,.115+.257*blur,length((d-vec2(.164,-.031))*vec2(.832,1.11)));
   float oblique=smoothstep(.21,.57,abs(vHinakoCornea.w));
   vec2 perimeter=reflected.xy-vec2(sign(vHinakoCornea.w)*.575,.26);
   float sideGlow=1.-smoothstep(.020-.11*blur,.139+.33*blur,length(perimeter));
   float horizon=smoothstep(.035,.37,reflected.y)*(1.-smoothstep(.48,.93,reflected.y));
   float halo=1.-smoothstep(.079,.475,length(d*vec2(.74,1.17)));
   float facing=smoothstep(.23,.79,reflected.z);
   float visible=smoothstep(-.035,.085,vHinakoMargin.x)*smoothstep(-.015,.10,vHinakoMargin.y);
   float energy=clamp(glint+.82*echo+.70*sideGlow*oblique,0.,1.)*visible*facing;
   energy*=smoothstep(.01,.67,skyRadiance.g)*(1.-smoothstep(.22,.55,blur));
   outgoingLight=min(outgoingLight,vec3(1.25))+skyRadiance*vec3(.21,.245,.31)*(horizon+halo*1.26)*facing*visible;
   outgoingLight=mix(outgoingLight,skyRadiance*vec3(3.62,4.28,5.12),energy);
   diffuseColor.a=mix(.043+.121*(horizon+.51*halo)*facing*visible,.995,energy);
   // At a grazing angle the cornea catches a vertical strip of the sky.
   // Couple the Fresnel term to the same cap normal and eyelid shadow.
   vec3 cap=normalize(vHinakoCornea.xyz);
   float graze=(1.-smoothstep(.02,.60,abs(cap.z)))*smoothstep(.75,.96,abs(vHinakoCornea.w));
   float flank=graze*visible*exp2(-81.*(cap.y-.223)*(cap.y-.223));
   outgoingLight+=skyRadiance*vec3(1.23,1.47,1.64)*flank;
   diffuseColor.a+=flank*(1.-diffuseColor.a)*.83;
   #include <opaque_fragment>`);
 };
 corneaMat.customProgramCacheKey=()=> 'hinako-cornea-v24';
 for(const m of[scleraMat,irisMat,pupilMat,corneaMat]){m.userData.hinakoIndependentEye=true;materials.push(m);}
 // Estimate the projection of the globe from the two lid arcs around
 // the iris. The canthi turn into the nose and temple and cannot determine
 // the depth of the optical axis. Fit the bilateral pair together to keep
 // the small anatomical asymmetry without amplifying one bad scan sample.
 const sharedRadius=-eyeSections.sclera.at(-1)[1]*.001;
 function fitOrbit(r){
  const {centre=r.centre,radius=sharedRadius,irisRadius=eyeSections.iris.at(-1)[0]*.001}=r.globe||{};
  const [cx,cy]=centre,width=r.upper.at(-1)[0]-r.upper[0][0];
  let total=0,mass=0;
  for(const [x,y,z] of [...r.upper,...r.lower]){
   const dx=x-cx,d2=dx*dx+(y-cy)**2;
   if(Math.abs(dx)>1.4*irisRadius||d2>=radius*radius)continue;
   const w=Math.exp(-(dx*dx)/(.85*irisRadius)**2);
   total+=w*(z+radius-Math.sqrt(radius*radius-d2));mass+=w;
  }
  if(!mass)throw Error('No central lid samples for '+r.name);
  return {width,cx,cy,radius,irisRadius,apex:total/mass};
 }
 const fits=regions.map(fitOrbit),meanApex=(fits[0].apex+fits[1].apex)*.5;
 for(let side=0;side<regions.length;side++){
  const region=regions[side],fit=fits[side],{cx,cy,radius,irisRadius}=fit;
  const pupilRadius=irisRadius*eyeSections.pupil.at(-1)[0]/eyeSections.iris.at(-1)[0];
  const lidRadius=radius+.00022,envelope=lidRadius+sag(0,irisRadius);
  // Tissue thickness is measured to the skin, before the tear film.
  const centreZ=region.globe?.centre?.[2]??(.75*meanApex+.25*fit.apex-.0007-radius);
  const centre=V(cx,cy,centreZ);
  if(!Number.isFinite(centreZ))throw new Error('Independent eye has no valid orbital fit: '+region.name);
  const pivot=new T.Group();pivot.name='阳菜子 · '+region.name+' · 眼球转动中心';pivot.position.copy(centre);parent.add(pivot);
  function shapes(detail){
   const part=name=>optic(name,radius,irisRadius,detail==='high');
   return {globe:part('sclera'),iris:colourIris(part('iris')),pupil:part('pupil'),cornea:part('cornea')};
  }
  const lodGeometry={high:shapes('high'),low:shapes('low')},initial=lodGeometry[options.detail==='low'?'low':'high'],globeG=initial.globe,irisG=initial.iris,pupilG=initial.pupil,corneaG=initial.cornea;
  const upper=lidPolynomial(region,radius,'upper'),lower=lidPolynomial(region,radius,'lower');
  const lidFit=upper.map((y,i)=>new T.Vector2(y,lower[i]));
  const inner=cx<0?region.upper.at(-1)[0]:region.upper[0][0],scale=Math.sign(cx)/fit.width;
  for(const level of Object.values(lodGeometry))for(const g of [level.globe,level.iris,level.pupil,level.cornea]){
   const orbit=new T.BufferAttribute(new Float32Array(g.attributes.position.count*3),3);
   for(let i=0;i<orbit.count;i++)orbit.setXYZ(i,scale,(cx-inner)*scale,1/radius);
   g.setAttribute('hinakoOrbit',orbit);
  }
  function part(g,material,suffix){const mesh=new T.Mesh(g,material);mesh.name='阳菜子 · '+region.name+' · '+suffix;mesh.castShadow=suffix!=='角膜';mesh.receiveShadow=true;mesh.frustumCulled=false;mesh.userData.hinakoIndependentEye=true;mesh.userData.hinakoEyePart=suffix;pivot.add(mesh);report.triangles+=g.index.count/3;report.drawCalls++;return mesh;}
  const globe=part(globeG,scleraMat,'完整眼球'),iris=part(irisG,irisMat,'虹膜'),pupil=part(pupilG,pupilMat,'瞳孔'),cornea=part(corneaG,corneaMat,'角膜');cornea.renderOrder=2;
  const eye={r:region,region,orientation:sockets[side],lidFit,pivot,centre,radius,irisRadius,pupilRadius,lidRadius,envelopeRadius:envelope,mesh:globe,eye:globe,g:globeG,iris,pupil,cornea,lodGeometry,meshes:[globe,iris,pupil,cornea]};eyes.push(eye);
  report.eyes.push({name:region.name,centre:centre.toArray(),radius,irisRadius,pupilRadius,globeVertices:globeG.attributes.position.count,globeTriangles:globeG.index.count/3,parts:eye.meshes.map(m=>({name:m.userData.hinakoEyePart,vertices:m.geometry.attributes.position.count,triangles:m.geometry.index.count/3})),closedGlobe:true,faceAtlasUsed:false});
 }
 function envelopeDepth(region,x,y){const eye=eyes.find(e=>e.r===region||e.r.name===region.name);if(!eye)return -Infinity;const d2=(x-eye.centre.x)**2+(y-eye.centre.y)**2,r2=eye.lidRadius**2;return d2>=r2?-Infinity:eye.centre.z+Math.sqrt(r2-d2);}
 // Project the stationary eyelid section into the current eye frame.
 // Offset the wet line with the changing convexity, independent of the
 // skinning and the normal cache. Projection needs only the optical axis.
 function wetDepth(eye,x,y,z){
  const dx=x-eye.centre.x,dy=y-eye.centre.y,dz=z-eye.centre.z;
  const axis=eye.orientation.elements;
  const axial=dx*axis[6]+dy*axis[7]+dz*axis[8];
  const radial=Math.max(0,dx*dx+dy*dy+dz*dz-axial*axial);
  return z+sag(radial,eye.irisRadius)*smooth(.005,.014,axial);
 }
 // Centre the resting optical axis between the measured lid margins.
 const neutralPitch=regions.reduce((sum,r)=>{
  const nearest=curve=>curve.reduce((a,b)=>Math.abs(a[0]-r.centre[0])<Math.abs(b[0]-r.centre[0])?a:b);
  return sum+(r.centre[1]-(nearest(r.upper)[1]+nearest(r.lower)[1])*.5)/sharedRadius;
 },0)/regions.length;
 // The optical axis through the pupil is pitched down slightly relative
 // to the visual axis. Calibrate the offset from the measured lid centres.
 const restPitch=neutralPitch*.88-.035;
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
   eye.pivot.quaternion.normalize();
   sockets[i].setFromMatrix4(rotation.makeRotationFromQuaternion(eye.pivot.quaternion));
  }
  report.gaze[0]=x;report.gaze[1]=y;
  report.vergence=eyes[0].pivot.rotation.y-eyes[1].pivot.rotation.y;
 }
 function setBlink(amount){blink.value=clamp(amount,0,1);}
 function setDetail(value){const lod=value==='low'?'low':'high';if(report.activeLod===lod)return;report.activeLod=lod;report.triangles=0;for(const eye of eyes){const geometry=eye.lodGeometry[lod];eye.mesh.geometry=geometry.globe;eye.g=geometry.globe;eye.iris.geometry=geometry.iris;eye.pupil.geometry=geometry.pupil;eye.cornea.geometry=geometry.cornea;for(const mesh of eye.meshes)report.triangles+=mesh.geometry.index.count/3;}}
 function dispose(){for(const eye of eyes)eye.pivot.removeFromParent();for(const g of geometries)g.dispose();for(const m of materials)m.dispose();}
 setGaze(0,0);setDetail(options.detail);return{eyes,metrics:report,wetDepth,envelopeDepth,midpoint,restPitch,setGaze,setBlink,setDetail,dispose};
};
})();
