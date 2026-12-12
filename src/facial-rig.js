/* Hinako V12: independent complete eyes with fitted native eyelid and lip skin.
 * Both near and far heads have real apertures. A far LOD never restores painted
 * eyeballs; only the independent ocular geometry changes detail.
 */
(function(){
'use strict';
window.createHinakoFacialRig=function(T,options={}){
 const graft=options.headGraft,head=graft?.headMeshes?.[0],bones=options.bones,data=window.HINAKO_FACE_LANDMARKS;
 if(!head||!bones?.head||!data)return null;
 if(!window.createHinakoEyeParts)throw new Error('Load the independent ocular module before the facial rig.');
 const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),clamp=T.MathUtils.clamp;
 const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
 const report={version:12,method:'Independent complete ocular assemblies and conforming native eyelids at both LODs',eyeCount:2,completeIndependentEyes:true,articulatedLids:4,teethSource:'Meshy mouth-interior asset',sourceFaceTextureUsedByEyes:false,overlaidSkinPatches:0,skullPreserved:true,blink:0,mouthOpen:0,gaze:[0,0],quality:'high',poseUpdates:0,geometryUpdates:0,cutEyeTriangles:0,cutLipTriangles:0,triangles:0,drawCalls:0,visible:true,levels:[]};
 const root=new T.Group();root.name='阳菜子 · 独立眼球与面部动作';bones.head.add(root);root.matrixAutoUpdate=false;
 head.updateWorldMatrix(true,false);bones.head.updateWorldMatrix(true,false);
 root.matrix.copy(bones.head.matrixWorld).invert().multiply(head.matrixWorld).multiply(graft.canonicalToMesh);
 const eyeAssemblies=window.createHinakoEyeParts(T,{regions:data.eyes,parent:root}),eyeParts=eyeAssemblies.eyes;
 report.eyes=eyeAssemblies.metrics;
 const mouthCurve=data.mouth,mouthCentre=mouthCurve.reduce((p,q)=>p.add(V(...q)),V()).multiplyScalar(1/mouthCurve.length),mouthHalfWidth=(mouthCurve.at(-1)[0]-mouthCurve[0][0])*.5;
 const jawPivot=V(...(data.jawPivot||[mouthCentre.x,mouthCentre.y+.023,mouthCentre.z-.120]));report.jawPivot=jawPivot.toArray();
 function curveAt(curve,x){if(x<=curve[0][0])return curve[0].slice(1);if(x>=curve.at(-1)[0])return curve.at(-1).slice(1);for(let i=1;i<curve.length;i++)if(x<=curve[i][0]){const a=curve[i-1],b=curve[i],t=(x-a[0])/(b[0]-a[0]);return[a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];}}
 function jawWeightAt(x,y,lowerSide){const lip=curveAt(mouthCurve,x)[0],distance=Math.abs(x-mouthCentre.x),horizontal=1-smooth(mouthHalfWidth*1.6,mouthHalfWidth*2.8,distance),vertical=smooth(mouthCentre.y-.052,mouthCentre.y-.024,y)*(1-smooth(lip+.005,lip+.014,y)),width=clamp(distance/mouthHalfWidth,0,1),corner=width**3*.16,lower=lowerSide??(y<lip),lipBand=1-smooth(0,.009,Math.abs(y-lip));let weight=(lower?1:(1-smooth(lip,lip+.006,y))*.05)*horizontal*vertical;if(lower)weight*=1-.82*width**5*lipBand;else weight=Math.max(weight,corner*lipBand*horizontal);return weight;}
 function regionSpecs(){
  const regions=data.eyes.map(e=>({...e,kind:'eye',xmin:e.upper[0][0],xmax:e.upper.at(-1)[0],ymin:Math.min(...e.lower.map(p=>p[1])),ymax:Math.max(...e.upper.map(p=>p[1]))}));
  for(const r of regions){let numerator=0,denominator=0;for(let j=1;j<r.upper.length-1;j++){const u=(r.upper[j][0]-r.xmin)/(r.xmax-r.xmin),shape=4*u*(1-u),line=r.upper[0][1]*(1-u)+r.upper.at(-1)[1]*u,target=curveAt(r.lower,r.upper[j][0])[0]+.20*(r.upper[j][1]-curveAt(r.lower,r.upper[j][0])[0]);numerator+=shape*(line-target);denominator+=shape*shape;}r.closedSag=clamp(numerator/(denominator||1),.0004,.0024);r.upperBand=(r.xmax-r.xmin)*.34;r.lowerBand=(r.xmax-r.xmin)*.20;r.closedCurve=r.upper.map(p=>{const u=(p[0]-r.xmin)/(r.xmax-r.xmin),y=r.upper[0][1]*(1-u)+r.upper.at(-1)[1]*u-r.closedSag*4*u*(1-u),z=eyeAssemblies.envelopeDepth(r,p[0],y)+.00055;return[p[0],y,z];});}
  regions.push({kind:'mouth',name:'lips',upper:mouthCurve.map(p=>[p[0],p[1]+.000012,p[2]]),lower:mouthCurve.map(p=>[p[0],p[1]-.000012,p[2]]),xmin:mouthCurve[0][0],xmax:mouthCurve.at(-1)[0],ymin:Math.min(...mouthCurve.map(p=>p[1]))-.000012,ymax:Math.max(...mouthCurve.map(p=>p[1]))+.000012});
  for(const r of regions){r.zmin=Math.min(...r.upper.concat(r.lower).map(p=>p[2]))-.018;r.zmax=Math.max(...r.upper.concat(r.lower).map(p=>p[2]))+.022;r.slices=[];for(let i=0;i<r.upper.length-1;i++){const a=r.upper[i],b=r.upper[i+1],c=curveAt(r.lower,b[0]),d=curveAt(r.lower,a[0]);r.slices.push([[a[0],a[1]],[b[0],b[1]],[b[0],c[0]],[a[0],d[0]]]);}r.front=[];}
  return regions;
 }
 function closedLidAt(r,x){return curveAt(r.closedCurve,x)[0];}
 function prepareSkin(mesh,lod){
  const original=mesh.geometry,attributes=original.attributes,names=Object.keys(attributes),canonical=attributes.hinakoCanonical,ix=original.index,regions=regionSpecs();
  if(!canonical||!ix)throw new Error('An independent-eye head requires indexed canonical geometry: '+lod);
  const metrics={lod,cutEyeTriangles:0,cutLipTriangles:0,lidVertices:0,jawVertices:0,neutralLidFitMax:0,geometryUpdates:0};
  for(let j=0;j<ix.count;j+=3){const ids=[ix.getX(j),ix.getX(j+1),ix.getX(j+2)],p=ids.map(i=>[canonical.getX(i),canonical.getY(i),canonical.getZ(i)]);
   for(const r of regions){if(Math.max(...p.map(v=>v[0]))<r.xmin-.010||Math.min(...p.map(v=>v[0]))>r.xmax+.010||Math.max(...p.map(v=>v[1]))<r.ymin-.012||Math.min(...p.map(v=>v[1]))>r.ymax+.014||Math.max(...p.map(v=>v[2]))<r.zmin||Math.min(...p.map(v=>v[2]))>r.zmax)continue;const[a,b,c]=p,den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);if(Math.abs(den)>1e-13)r.front.push({p,den,loX:Math.min(a[0],b[0],c[0]),hiX:Math.max(a[0],b[0],c[0]),loY:Math.min(a[1],b[1],c[1]),hiY:Math.max(a[1],b[1],c[1])});}
  }
  function front(r,x,y){let best=-Infinity;for(const t of r.front){if(x<t.loX-1e-7||x>t.hiX+1e-7||y<t.loY-1e-7||y>t.hiY+1e-7)continue;const[a,b,c]=t.p,u=((b[1]-c[1])*(x-c[0])+(c[0]-b[0])*(y-c[1]))/t.den,v=((c[1]-a[1])*(x-c[0])+(a[0]-c[0])*(y-c[1]))/t.den,w=1-u-v;if(Math.min(u,v,w)<-1e-5)continue;const z=u*a[2]+v*b[2]+w*c[2];if(z>r.zmin&&z<r.zmax&&z>best)best=z;}return best;}
  const values=Object.fromEntries(names.map(k=>[k,Array.from(attributes[k].array)])),out=[];
  function vertex(i){return{id:i,c:[canonical.getX(i),canonical.getY(i),canonical.getZ(i)],a:Object.fromEntries(names.map(k=>[k,Array.from({length:attributes[k].itemSize},(_,j)=>attributes[k].getComponent(i,j))]))};}
  function mix(a,b,t){const v={id:-1,c:a.c.map((x,j)=>x+(b.c[j]-x)*t),a:{}};for(const k of names)v.a[k]=a.a[k].map((x,j)=>x+(b.a[k][j]-x)*t);if(v.a.normal){const len=Math.hypot(...v.a.normal)||1;v.a.normal=v.a.normal.map(x=>x/len);}if(v.a.skinIndex&&v.a.skinWeight){const weights=new Map();for(const[q,f]of[[a,1-t],[b,t]])for(let k=0;k<4;k++){const id=q.a.skinIndex[k];weights.set(id,(weights.get(id)||0)+q.a.skinWeight[k]*f);}const top=[...weights].sort((a,b)=>b[1]-a[1]).slice(0,4),sum=top.reduce((s,p)=>s+p[1],0)||1;v.a.skinIndex=[0,0,0,0];v.a.skinWeight=[0,0,0,0];top.forEach(([id,w],i)=>{v.a.skinIndex[i]=id;v.a.skinWeight[i]=w/sum;});}return v;}
  function subtract(poly,shape){let inside=poly;const outside=[];for(let k=0;k<shape.length&&inside.length;k++){const a=shape[k],b=shape[(k+1)%shape.length],dx=b[0]-a[0],dy=b[1]-a[1];if(Math.abs(dx)+Math.abs(dy)<1e-12)continue;const inc=[],exc=[];for(let j=0;j<inside.length;j++){const u=inside[j],v=inside[(j+1)%inside.length],du=-(dx*(u.c[1]-a[1])-dy*(u.c[0]-a[0])),dv=-(dx*(v.c[1]-a[1])-dy*(v.c[0]-a[0])),ui=du>=-1e-12,vi=dv>=-1e-12;(ui?inc:exc).push(u);if(ui!==vi){const q=mix(u,v,du/(du-dv));inc.push(q);exc.push(q);}}if(exc.length>=3)outside.push(exc);inside=inc;}return{outside,inside};}
  function addSkin(poly){if(poly.length<3)return;for(const v of poly)if(v.id<0){v.id=values.position.length/3;for(const k of names)values[k].push(...v.a[k]);}for(let i=1;i<poly.length-1;i++)out.push(poly[0].id,poly[i].id,poly[i+1].id);}
  for(let j=0;j<ix.count;j+=3){const ids=[ix.getX(j),ix.getX(j+1),ix.getX(j+2)],a=ids.map(i=>[canonical.getX(i),canonical.getY(i),canonical.getZ(i)]),xc=(a[0][0]+a[1][0]+a[2][0])/3,yc=(a[0][1]+a[1][1]+a[2][1])/3,zc=(a[0][2]+a[1][2]+a[2][2])/3;
   const candidates=regions.filter(r=>Math.max(...a.map(p=>p[0]))>=r.xmin&&Math.min(...a.map(p=>p[0]))<=r.xmax&&Math.max(...a.map(p=>p[1]))>=r.ymin&&Math.min(...a.map(p=>p[1]))<=r.ymax&&zc>r.zmin&&zc<r.zmax&&(r.kind==='eye'||Math.abs(zc-front(r,xc,yc))<.0025));
   if(!candidates.length){out.push(...ids);continue;}let polys=[ids.map(vertex)];
   for(const r of candidates)for(const shape of r.slices){if(Math.max(...a.map(p=>p[0]))<shape[0][0]||Math.min(...a.map(p=>p[0]))>shape[1][0])continue;const next=[];for(const poly of polys){const split=subtract(poly,shape);if(split.inside.length>=3)metrics[r.kind==='eye'?'cutEyeTriangles':'cutLipTriangles']++;next.push(...split.outside);}polys=next;}
   for(const poly of polys)addSkin(poly);
  }
  const geometry=original.clone();for(const k of names)geometry.setAttribute(k,new T.BufferAttribute(new attributes[k].array.constructor(values[k]),attributes[k].itemSize,attributes[k].normalized));geometry.setIndex(out);geometry.computeBoundingBox();geometry.computeBoundingSphere();mesh.geometry=geometry;
  const canon=geometry.attributes.hinakoCanonical,basePosition=new Float32Array(geometry.attributes.position.array),baseNormal=new Float32Array(geometry.attributes.normal.array),active=new Uint8Array(canon.count),records=[];
  for(let i=0;i<canon.count;i++){const x=canon.getX(i),y=canon.getY(i),z=canon.getZ(i);let found=false;
   for(const r of regions.filter(r=>r.kind==='eye')){if(x<r.xmin||x>r.xmax||z<r.zmin||z>r.zmax)continue;const up=curveAt(r.upper,x)[0],lo=curveAt(r.lower,x)[0],onAperture=Math.min(Math.abs(y-up),Math.abs(y-lo))<.000002;const surfaceZ=front(r,x,y);if(!Number.isFinite(surfaceZ)||Math.abs(z-surfaceZ)>.0025)continue;const above=y>=up-3e-7,below=y<=lo+3e-7;if(!above&&!below)continue;const edge=above?up:lo,band=above?r.upperBand:r.lowerBand,d=Math.abs(y-edge);if(d>band)continue;const w=1-smooth(0,band,d),envelope=eyeAssemblies.envelopeDepth(r,x,y),neutralZ=Number.isFinite(envelope)?Math.max(z,envelope+.00055):z;metrics.neutralLidFitMax=Math.max(metrics.neutralLidFitMax,neutralZ-z);records.push({i,kind:'lid',r,x,y,z:neutralZ,upper:above,up,lo,w,edge:onAperture});active[i]=1;found=true;break;}
   if(found)continue;
   const horizontalDistance=Math.abs(x-mouthCentre.x);
   if(y>mouthCentre.y-.052&&y<mouthCentre.y+.019&&horizontalDistance<mouthHalfWidth*2.8&&z>mouthCentre.z-.052&&z<mouthCentre.z+.028){const lip=curveAt(mouthCurve,x)[0],horizontal=1-smooth(mouthHalfWidth*1.6,mouthHalfWidth*2.8,horizontalDistance),vertical=smooth(mouthCentre.y-.052,mouthCentre.y-.024,y)*(1-smooth(lip+.005,lip+.014,y));if(horizontal*vertical>.00001){records.push({i,kind:'jaw',x,y,z,lip,horizontal,vertical});active[i]=1;}}
  }
  // Aperture cuts can also cross hidden inner head surfaces. Only the front
  // skin layer becomes an eyelid; pulling those inner cuts onto the eye would
  // create overlapping folds and spikes .024 canonical units from their source.
  // Preserve authored cheek/lip normals at neutral. Only changed eyelids need
  // local face averaging; geometric duplicates across UV seams share one sum.
  const normalToCanonical=new T.Matrix3().getNormalMatrix(graft.meshToCanonical),normalToMesh=new T.Matrix3().getNormalMatrix(graft.canonicalToMesh),jacobian=new T.Matrix3(),normalTransport=new T.Matrix3();
  for(const r of records)if(r.kind==='jaw'){const epsilon=.00002,lowerSide=r.y<curveAt(mouthCurve,r.x)[0];r.weight=jawWeightAt(r.x,r.y,lowerSide);r.weightDX=(jawWeightAt(r.x+epsilon,r.y,lowerSide)-jawWeightAt(r.x-epsilon,r.y,lowerSide))/(2*epsilon);r.weightDY=(jawWeightAt(r.x,r.y+epsilon,lowerSide)-jawWeightAt(r.x,r.y-epsilon,lowerSide))/(2*epsilon);r.sourceNormal=V(baseNormal[r.i*3],baseNormal[r.i*3+1],baseNormal[r.i*3+2]).applyMatrix3(normalToCanonical).normalize();}
  const groupByPosition=new Map(),weldId=new Int32Array(canon.count),groups=[];
  for(let i=0;i<canon.count;i++){const key=[canon.getX(i),canon.getY(i),canon.getZ(i)].map(v=>Math.round(v*1e7)).join('/');let candidates=groupByPosition.get(key);if(!candidates){candidates=[];groupByPosition.set(key,candidates);}let id=candidates.find(id=>{const j=groups[id][0];return baseNormal[i*3]*baseNormal[j*3]+baseNormal[i*3+1]*baseNormal[j*3+1]+baseNormal[i*3+2]*baseNormal[j*3+2]>.65;});if(id===undefined){id=groups.length;groups.push([]);candidates.push(id);}groups[id].push(i);weldId[i]=id;}
  // Polygon clipping can reach the same new boundary point through separate
  // triangle paths. Keep original authored normals; reconcile only generated
  // duplicates before transporting them, so a cut never creates a UV seam.
  for(const ids of groups){const added=ids.filter(i=>i>=attributes.position.count);if(!added.length||ids.length<2)continue;const originalId=ids.find(i=>i<attributes.position.count),sum=V();if(originalId!==undefined)sum.fromArray(baseNormal,originalId*3);else{for(const i of ids)sum.add(V().fromArray(baseNormal,i*3));sum.normalize();}for(const i of added){baseNormal[i*3]=sum.x;baseNormal[i*3+1]=sum.y;baseNormal[i*3+2]=sum.z;}}
  for(const r of records)if(r.kind==='jaw')r.sourceNormal.fromArray(baseNormal,r.i*3).applyMatrix3(normalToCanonical).normalize();
  const lidIds=new Set(records.filter(r=>r.kind==='lid').map(r=>r.i)),affectedGroups=new Set(),triangles=[];
  for(let j=0;j<geometry.index.count;j+=3){const ids=[geometry.index.getX(j),geometry.index.getX(j+1),geometry.index.getX(j+2)];if(ids.some(i=>lidIds.has(i)))ids.forEach(i=>affectedGroups.add(weldId[i]));}
  const affectedIds=[...affectedGroups].flatMap(id=>groups[id]),flag=new Uint8Array(canon.count);affectedIds.forEach(i=>flag[i]=1);for(let j=0;j<geometry.index.count;j+=3){const a=geometry.index.getX(j),b=geometry.index.getX(j+1),c=geometry.index.getX(j+2);if(flag[a]||flag[b]||flag[c])triangles.push(a,b,c);}
  const sums=new Float32Array(groups.length*3),a=V(),b=V(),c=V(),n=V(),point=V(),q=new T.Quaternion();
  function updateNormals(g,blink,open){const normals=g.attributes.normal,p=g.attributes.position;
   if(blink<1e-5&&metrics.neutralLidFitMax<1e-7){for(const i of affectedIds)normals.setXYZ(i,baseNormal[i*3],baseNormal[i*3+1],baseNormal[i*3+2]);}
   else{for(const id of affectedGroups)sums[id*3]=sums[id*3+1]=sums[id*3+2]=0;
    for(let j=0;j<triangles.length;j+=3){const i=triangles[j],k=triangles[j+1],l=triangles[j+2];a.fromBufferAttribute(p,i);b.fromBufferAttribute(p,k);c.fromBufferAttribute(p,l);n.crossVectors(b.sub(a),c.sub(a));for(const v of[i,k,l])if(flag[v]){const id=weldId[v];sums[id*3]+=n.x;sums[id*3+1]+=n.y;sums[id*3+2]+=n.z;}}
    for(const id of affectedGroups){n.fromArray(sums,id*3);if(n.lengthSq()>1e-15){n.normalize();for(const i of groups[id])normals.setXYZ(i,n.x,n.y,n.z);}}
   }
   // Transport smooth authored jaw normals by the exact local deformation
   // Jacobian. UV-island boundaries therefore never become hard shading edges.
   for(const r of records)if(r.kind==='jaw'){
    if(open<1e-5){normals.setXYZ(r.i,baseNormal[r.i*3],baseNormal[r.i*3+1],baseNormal[r.i*3+2]);continue;}
    const amount=.065*open,theta=amount*r.weight,co=Math.cos(theta),si=Math.sin(theta),y=r.y-jawPivot.y,z=r.z-jawPivot.z,uy=-si*y-co*z,uz=co*y-si*z,kx=amount*r.weightDX,ky=amount*r.weightDY;
    jacobian.set(1,0,0,uy*kx,co+uy*ky,-si,uz*kx,si+uz*ky,co);normalTransport.copy(jacobian).invert().transpose();n.copy(r.sourceNormal).applyMatrix3(normalTransport).applyMatrix3(normalToMesh).normalize();normals.setXYZ(r.i,n.x,n.y,n.z);
   }
   normals.needsUpdate=true;
  }
  let lastBlink=-1,lastOpen=-1;
  function deform(blink,open){if(Math.abs(blink-lastBlink)<1e-5&&Math.abs(open-lastOpen)<1e-5)return;const g=mesh.geometry,p=g.attributes.position;
   for(const r of records){point.set(r.x,r.y,r.z);
    if(r.kind==='lid'){const closed=closedLidAt(r.r,r.x);point.y+=(closed-(r.upper?r.up:r.lo))*blink*r.w;const envelope=eyeAssemblies.envelopeDepth(r.r,r.x,point.y);if(Number.isFinite(envelope)){const target=envelope+.00055;point.z=r.edge?r.z+(curveAt(r.r.closedCurve,r.x)[1]-r.z)*blink:Math.max(point.z,target);}}
    else{q.setFromAxisAngle(V(1,0,0),.065*open*r.weight);point.sub(jawPivot).applyQuaternion(q).add(jawPivot);}
    point.applyMatrix4(graft.canonicalToMesh);p.setXYZ(r.i,point.x,point.y,point.z);
   }
   p.needsUpdate=true;updateNormals(g,blink,open);lastBlink=blink;lastOpen=open;metrics.geometryUpdates++;report.geometryUpdates++;
  }
  metrics.lidVertices=records.filter(r=>r.kind==='lid').length;metrics.jawVertices=records.filter(r=>r.kind==='jaw').length;report.cutEyeTriangles+=metrics.cutEyeTriangles;report.cutLipTriangles+=metrics.cutLipTriangles;report.levels.push(metrics);
  return{mesh,lod,geometry,original,metrics,regions,records,deform,invalidate(){lastBlink=-1;lastOpen=-1;},dispose(){if(mesh.geometry===geometry)mesh.geometry=original;geometry.dispose();}};
 }
 const levels=[prepareSkin(head,'high')];for(const mesh of graft.lowMeshes||[])if(mesh!==head)levels.push(prepareSkin(mesh,'low'));
 // A native eyelid is not a zero-thickness sheet. The narrow inner margin
 // bridges its front skin to the globe-facing palpebral surface, including
 // the shared closed crease. This is actual moving geometry at the rim.
 function createLidMargins(){
  const regions=regionSpecs().filter(r=>r.kind==='eye'),steps=64;
  const positions=[],indices=[],samples=[],lining=[],lashes=[],colours=[];
  const rimTop=new T.Color(0x4a322a),rimBottom=new T.Color(0xbe8474);
  const lashBase=new T.Color(0x341f1a),lashTip=new T.Color(0x6e4b38);
  for(const r of regions)for(const upper of[true,false]){
   const offset=positions.length/3;
   for(let j=0;j<=steps;j++){
    const u=j/steps,x=r.xmin+(r.xmax-r.xmin)*u,[y,z]=curveAt(upper?r.upper:r.lower,x);
    const closed=curveAt(r.closedCurve,x),envelope=eyeAssemblies.envelopeDepth(r,x,y);
    const span=Math.sin(Math.PI*u)**.65,side=Math.sign(r.xmin);
    samples.push({x,y,z:Math.max(z,envelope+.00055),closedY:closed[0],closedZ:closed[1],upper,
     width:(upper?.00044:.00028)*span,side,outer:side<0?1-u:u});
    positions.push(x,y,z,x,y,z);
    for(let k=0;k<2;k++)(upper?rimTop:rimBottom).toArray(colours,colours.length);
   }
   for(let j=0;j<steps;j++){
    const a=offset+j*2,b=a+1,c=a+2,d=a+3;
    if(upper)indices.push(a,b,c,c,b,d);else indices.push(a,c,b,c,d,b);
   }
  }
  // Model the inner palpebral surface behind each moving lid. Its spherical
  // contour gives the native outer skin thickness, rather than relying on an
  // infinitely thin closing edge. At rest it is concealed behind the skin rim.
  const liningSteps=32,liningRows=6;
  for(const r of regions)for(const upper of[true,false]){const offset=positions.length/3;for(let j=0;j<=liningSteps;j++){const u=j/liningSteps,x=r.xmin+(r.xmax-r.xmin)*u,[y,z]=curveAt(upper?r.upper:r.lower,x),closed=curveAt(r.closedCurve,x);for(let k=0;k<=liningRows;k++){lining.push({index:positions.length/3,r,x,y,z,closedY:closed[0],u,t:k/liningRows,upper});positions.push(x,y,z);}}for(let j=0;j<liningSteps;j++)for(let k=0;k<liningRows;k++){const a=offset+j*(liningRows+1)+k,b=a+1,c=a+liningRows+1,d=c+1;if(upper)indices.push(a,b,c,c,b,d);else indices.push(a,c,b,c,d,b);}}
  for(const sample of lining)(sample.upper?rimTop:rimBottom).toArray(colours,colours.length);
  // Softly curled, tapered strips share the inner rim's material and buffers.
  // Their roots use the actual moving upper margin. No separate skin decals,
  // transparent cards or extra draw calls are required.
  const rimIndexCount=indices.length;
  for(let i=0;i<samples.length;i++){
   const s=samples[i];
   if(!s.upper||s.outer<.18||s.outer>.97||i%3===1)continue;
   const variation=.86+.14*Math.sin(2.31*i);
   const length=(.0016+.0029*Math.sin(Math.PI*(s.outer-.14)))*variation;
   const base=positions.length/3;
   lashes.push({base,root:i*2,length,dx:s.side*length*(s.outer*.66+.085*Math.cos(i*1.72)),width:.000112*variation});
   for(let j=0;j<5;j++){
    positions.push(s.x,s.y,s.z);
    (j===4?lashTip:lashBase).toArray(colours,colours.length);
   }
   indices.push(base,base+1,base+2,base+1,base+3,base+2,base+2,base+3,base+4);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colours,3));
  g.setIndex(indices);
  const material=new T.MeshStandardMaterial({name:'阳菜子 · 眼睑内缘与睫毛',vertexColors:true,roughness:.57,metalness:0,envMapIntensity:.22,side:T.DoubleSide});
  const mesh=new T.Mesh(g,material);mesh.name='阳菜子 · 立体眼睑内缘';
  mesh.frustumCulled=false;mesh.castShadow=mesh.receiveShadow=true;mesh.userData.hinakoEyelidMargin=true;root.add(mesh);
  report.upperLashes=lashes.length;
  function update(blink){
   eyeAssemblies.setBlink(blink);
   const p=g.attributes.position;
   for(let i=0;i<samples.length;i++){
    const r=samples[i],y=r.y+(r.closedY-r.y)*blink,z=r.z+(r.closedZ-r.z)*blink;
    const insideY=y+(r.upper?-1:1)*r.width;
    p.setXYZ(i*2,r.x,y,z);p.setXYZ(i*2+1,r.x,insideY,z-.00012);
   }
   for(const sample of lining){
    const s=Math.sin(Math.PI*sample.u)**.65,outward=sample.upper?1:-1;
    const currentY=sample.y+(sample.closedY-sample.y)*blink,outerY=sample.y+outward*.0052*s,innerY=currentY-outward*.00038*s;
    const y=outerY+(innerY-outerY)*sample.t,envelope=eyeAssemblies.envelopeDepth(sample.r,sample.x,y);
    const z=Number.isFinite(envelope)?envelope+.00018:sample.z-.00015;
    p.setXYZ(sample.index,sample.x,y,z);
   }
   for(const {base,root,length,dx,width} of lashes){
    const x=p.getX(root),y=p.getY(root),z=p.getZ(root)+.00006;
    const rise=length*(.32-.84*blink),reach=length*(1-.16*blink);
    const midX=x+dx*.48,midY=y+rise*.38-.00013,midZ=z+reach*.58;
    p.setXYZ(base,x-width,y,z);p.setXYZ(base+1,x+width,y,z);
    p.setXYZ(base+2,midX-width*.66,midY,midZ);p.setXYZ(base+3,midX+width*.66,midY,midZ);
    p.setXYZ(base+4,x+dx,y+rise,z+reach);
   }
   p.needsUpdate=true;g.computeVertexNormals();g.computeBoundingSphere();
  }
  function setDetail(lod){
   const count=lod==='low'?rimIndexCount:indices.length;
   if(g.drawRange.count!==count)g.setDrawRange(0,count);
  }
  update(0);return{mesh,get triangles(){return Math.min(g.drawRange.count,g.index.count)/3;},setDetail,update,dispose(){mesh.removeFromParent();g.dispose();material.dispose();}};
 }
 const lidMargins=createLidMargins();report.lidMarginTriangles=lidMargins.triangles;
 const oral=window.createHinakoOralParts&&options.oralAsset?window.createHinakoOralParts(T,{asset:options.oralAsset,parent:root,jawPivot:jawPivot.toArray(),landmarks:data}):null;
 if(oral){report.teeth=true;report.tongue=!!oral.metrics?.tongueInLowerMesh;report.oral=oral.metrics;}else{report.teeth=false;report.tongue=false;}
 report.drawCalls=eyeAssemblies.metrics.drawCalls+1+(oral?(oral.metrics?.drawCalls||2):0);report.nativeLidVertices=levels[0].metrics.lidVertices;report.nativeJawVertices=levels[0].metrics.jawVertices;
 let manual=null,quality='high',accumulator=1,disposed=false,lastBlink=-1,lastOpen=-1,lastGazeX=-9,lastGazeY=-9;
 function syncLod(){const lod=head.visible!==false?'high':'low';root.visible=levels.some(level=>level.mesh.visible!==false);eyeAssemblies.setDetail(lod);lidMargins.setDetail(lod);report.lidMarginTriangles=lidMargins.triangles;report.activeLod=lod;report.visible=root.visible;report.triangles=eyeAssemblies.metrics.triangles+lidMargins.triangles+(oral?.metrics?.triangles||0);return lod;}
 function expression(blink,open,gazeX,gazeY){blink=clamp(blink,0,1);open=clamp(open,0,1);const lod=syncLod();for(const level of levels)if(level.lod===lod||manual)level.deform(blink,open);if(Math.abs(blink-lastBlink)>1e-5)lidMargins.update(blink);if(Math.abs(gazeX-lastGazeX)>1e-5||Math.abs(gazeY-lastGazeY)>1e-5){eyeAssemblies.setGaze(gazeX,gazeY);lastGazeX=gazeX;lastGazeY=gazeY;}if(Math.abs(open-lastOpen)>1e-5)oral?.update(open);lastBlink=blink;lastOpen=open;report.blink=blink;report.mouthOpen=open;report.gaze=[gazeX,gazeY];report.poseUpdates++;}
 function blinkAt(t){const cycle=31.7,s=t%cycle;let value=0;for(const at of[3.9,9.4,15.8,21.2,21.58,28.4]){const p=(s-at)/.23;if(p>=0&&p<=1)value=Math.max(value,p<.35?smooth(0,.35,p):1-smooth(.35,1,p));}return value;}
 function update(dt=0,time=0,state={}){if(disposed)return;syncLod();if(!root.visible)return;accumulator+=Math.max(0,dt);const interval=quality==='low'?1/24:quality==='medium'?1/30:1/60;if(dt>0&&accumulator<interval&&!manual)return;accumulator=0;let blink=manual?.blink??blinkAt(time),open=manual?.mouthOpen??0;const moving=(state.speed||0)>.1;
  if(!manual&&state.gesture==='greet')open=.06+.24*Math.sin(time*7.3)**2;if(!manual&&state.gesture==='drink')open=.14;
  const gazeX=clamp(manual?.gazeX??(.033*Math.sin(time*.31)+.012*Math.sin(time*.83)+(state.idleGazeX||0)),-.11,.11),gazeY=clamp(manual?.gazeY??(.018*Math.sin(time*.43)+(moving?-.004:0)+(state.idleGazeY||0)),-.065,.065);expression(blink,open,gazeX,gazeY);
 }
 function setExpression(value){manual=value?{...value}:null;accumulator=1;if(manual)expression(manual.blink??0,manual.mouthOpen??0,clamp(manual.gazeX??0,-.11,.11),clamp(manual.gazeY??0,-.065,.065));}
 expression(0,0,0,0);
 return{root,eyes:eyeParts,eyeAssemblies,levels,lidMargins,mouth:head,oral,metrics:report,update,setExpression,bindGeometry(){for(const level of levels)level.invalidate();lastBlink=-1;lastOpen=-1;accumulator=1;},setQuality(value){quality=['high','medium','low'].includes(value)?value:'medium';report.quality=quality;},dispose(){if(disposed)return;root.removeFromParent();oral?.dispose?.();eyeAssemblies.dispose();lidMargins.dispose();for(const level of levels)level.dispose();disposed=true;}};
};
})();
