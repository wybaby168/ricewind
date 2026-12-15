/* Meshy head graft: true neck boundary correspondence and the existing body skeleton.
 * Both LODs of the sculpted MetaHuman use the fitted UV and neck layout.
 * This module does not invent facial parts and is not a visual acceptance gate.
 */
(function(){
'use strict';
window.graftHinakoMeshyHead=function(T,options){
 const {meshes,bones,normalizationRoot,character,headAsset}=options;
 const sourceRoot=headAsset?.scene||headAsset;
 if(!sourceRoot||!bones?.head||!meshes?.length)return null;
 const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),clamp=T.MathUtils.clamp,TAU=Math.PI*2;
 const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
 const fit=options.fit||headAsset?.userData?.hinakoFit||sourceRoot.userData?.hinakoFit||{};
 const cutY=fit.cutY??.680,blendHeight=fit.blendHeight??.035,skinHeight=fit.skinHeight??.040;
 const originalBody=meshes.find(m=>m.isSkinnedMesh);
 if(!originalBody)throw new Error('Meshy head graft needs the production body skeleton.');
 const sourceMeshes=[];sourceRoot.updateWorldMatrix(true,true);sourceRoot.traverse(o=>{if(o.isMesh&&o.geometry?.attributes.position)sourceMeshes.push(o);});
 const sourceHigh=sourceMeshes.find(m=>m.userData.hinakoSourceLOD==='high'||/Head_High/i.test(m.name));
 const sourceLow=sourceMeshes.find(m=>m.userData.hinakoSourceLOD==='low'||/Head_Low/i.test(m.name));
 if(!sourceHigh||!sourceLow)throw new Error('The clean head asset must contain the prepared high and low bald head meshes.');
 character.updateWorldMatrix(true,true);normalizationRoot.updateWorldMatrix(true,true);
 const frame=normalizationRoot,frameInverse=frame.matrixWorld.clone().invert(),bounds=new T.Box3(),p=V();
 const bodyEntries=meshes.map(mesh=>{const toFrame=frameInverse.clone().multiply(mesh.matrixWorld),a=mesh.geometry.attributes.position;for(let i=0;i<a.count;i++)bounds.expandByPoint(p.fromBufferAttribute(a,i).applyMatrix4(toFrame));return{mesh,toFrame};});
 const centre=bounds.getCenter(V()),canonicalScale=1.9013540744781494/bounds.getSize(V()).y;
 const canonicalFromFrame=new T.Matrix4().makeScale(canonicalScale,canonicalScale,canonicalScale).multiply(new T.Matrix4().makeTranslation(-centre.x,-centre.y,-centre.z));
 const canonicalToWorld=frame.matrixWorld.clone().multiply(new T.Matrix4().makeTranslation(centre.x,centre.y,centre.z)).multiply(new T.Matrix4().makeScale(1/canonicalScale,1/canonicalScale,1/canonicalScale));
 const canonicalToBody=originalBody.matrixWorld.clone().invert().multiply(canonicalToWorld),bodyNormal=new T.Matrix3().getNormalMatrix(canonicalToBody);
 const headIndex=originalBody.skeleton.bones.indexOf(bones.head);
 if(headIndex<0)throw new Error('The new head and the body must share the same Head joint.');
 const originals=[],allocated=[],materials=[],seamPairs=[];
 const report={version:11,source:'New Meshy clean bald head with native independent bob and complete eyes',sharedSkeleton:true,cutY,blendHeight,skinHeight,removedBodyTriangles:0,sourceTriangles:0,headTriangles:0,bodyBoundaryVertices:0,headBoundaryVertices:0,seamSamples:0,maxBindSeamError:0,maxAnimatedSeamError:0,fit:null,visualAccepted:false};
 report.sourceHeadLODs=[sourceHigh,sourceLow].map(m=>({name:m.name,lod:m.userData.hinakoSourceLOD,vertices:m.geometry.attributes.position.count,triangles:(m.geometry.index?.count||m.geometry.attributes.position.count)/3}));
 const surface=sourceHigh.userData.hinakoSurface;
 if(surface){
  const far=sourceLow.userData.hinakoSurface;
  if(!far||surface.sha256!==far.sha256||surface.sha256!==window.HinakoRig?.surface)
   throw Error('The face, far head and muscle fields must match');
  report.source='MH_Hinako_Rig / sculpted MetaHuman in Ricewind topology';
  report.version=surface.revision;
  report.surface={character:surface.character,revision:surface.revision,sha256:surface.sha256,
   high:surface.samples,low:far.samples,positions:[surface.positions,far.positions]};
 }
 const key=v=>[v.x,v.y,v.z].map(x=>Math.round(x*1e7)).join('/');
 function normalizedWeights(entries){const accum=new Map();for(const [id,w]of entries)if(w>1e-9)accum.set(id,(accum.get(id)||0)+w);const top=[...accum].sort((a,b)=>b[1]-a[1]).slice(0,4),sum=top.reduce((s,a)=>s+a[1],0)||1;return{ids:[0,0,0,0].map((_,i)=>top[i]?.[0]??0),weights:[0,0,0,0].map((_,i)=>(top[i]?.[1]??0)/sum)};}
 function interpolate(a,b,t){
  const c={p:a.p.clone().lerp(b.p,t),a:{},sourceIndex:-1};
  for(const name of Object.keys(a.a))c.a[name]=a.a[name].map((v,k)=>v+(b.a[name][k]-v)*t);
  if(a.a.skinIndex&&a.a.skinWeight){const w=normalizedWeights([...a.a.skinIndex.map((id,i)=>[id,a.a.skinWeight[i]*(1-t)]),...b.a.skinIndex.map((id,i)=>[id,b.a.skinWeight[i]*t])]);c.a.skinIndex=w.ids;c.a.skinWeight=w.weights;}
  if(c.a.normal){const len=Math.hypot(...c.a.normal)||1;c.a.normal=c.a.normal.map(x=>x/len);}return c;
 }
 function clip(poly,above){const out=[];for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],inside=above?a.p.y>=cutY-1e-10:a.p.y<=cutY+1e-10,other=above?b.p.y>=cutY-1e-10:b.p.y<=cutY+1e-10;if(inside)out.push(a);if(inside!==other){const q=interpolate(a,b,(cutY-a.p.y)/(b.p.y-a.p.y));q.p.y=cutY;q.boundary=true;out.push(q);}}return out;}
 function vertex(g,index,matrix){const a={};for(const [name,attr]of Object.entries(g.attributes))a[name]=Array.from({length:attr.itemSize},(_,j)=>attr.getComponent(index,j));return{p:V().fromBufferAttribute(g.attributes.position,index).applyMatrix4(matrix),a,sourceIndex:index};}
 const bodyBoundary=[];
 for(const entry of bodyEntries){
  const mesh=entry.mesh,g=mesh.geometry,toCanonical=canonicalFromFrame.clone().multiply(entry.toFrame),fromCanonical=toCanonical.clone().invert(),normalToCanonical=new T.Matrix3().getNormalMatrix(toCanonical);entry.toCanonical=toCanonical;entry.fromCanonical=fromCanonical;
  const names=Object.keys(g.attributes),values=Object.fromEntries(names.map(n=>[n,Array.from(g.attributes[n].array)])),indices=[],memo=new Map();
  const add=v=>{if(v.sourceIndex>=0)return v.sourceIndex;const vertexKey=key(v.p)+'|'+(v.a.uv||[]).map(x=>x.toFixed(7)).join('/');if(memo.has(vertexKey))return memo.get(vertexKey);const id=values.position.length/3;const local=v.p.clone().applyMatrix4(fromCanonical);v.a.position=local.toArray();for(const name of names)values[name].push(...v.a[name]);memo.set(vertexKey,id);return id;};
  const count=g.index?.count||g.attributes.position.count;
  for(let i=0;i<count;i+=3){const ids=[0,1,2].map(k=>g.index?g.index.getX(i+k):i+k),tri=ids.map(id=>vertex(g,id,toCanonical)),poly=clip(tri,false);if(poly.length!==3||poly.some((v,k)=>v.sourceIndex!==ids[k]))report.removedBodyTriangles++;if(poly.length<3)continue;
   const polyIds=poly.map(add);for(let j=1;j<poly.length-1;j++)indices.push(polyIds[0],polyIds[j],polyIds[j+1]);
   for(let k=0;k<poly.length;k++)if(Math.abs(poly[k].p.y-cutY)<1e-8){const v=poly[k];bodyBoundary.push({p:v.p.clone(),a:v.a,normal:V(...(v.a.normal||[0,0,1])).applyMatrix3(normalToCanonical).normalize(),mesh,index:polyIds[k]});}
  }
  const replacement=g.clone();for(const name of names){const a=g.attributes[name];replacement.setAttribute(name,new T.BufferAttribute(new a.array.constructor(values[name]),a.itemSize,a.normalized));}replacement.setIndex(indices);replacement.clearGroups();replacement.computeBoundingBox();replacement.computeBoundingSphere();originals.push({mesh,geometry:g});mesh.geometry=replacement;allocated.push(replacement);
 }
 const unique=new Map();for(const v of bodyBoundary)if(!unique.has(key(v.p)))unique.set(key(v.p),v);
 const ring=[...unique.values()];if(ring.length<8){for(const o of originals)o.mesh.geometry=o.geometry;for(const g of allocated)g.dispose();throw new Error('The neck cut did not produce a usable closed body boundary.');}
 const ringCentre=ring.reduce((a,b)=>a.add(b.p),V()).multiplyScalar(1/ring.length);
 const angle=(v,origin)=>((Math.atan2(v.z-origin.z,v.x-origin.x)%TAU)+TAU)%TAU;
 for(const v of ring)v.angle=angle(v.p,ringCentre);ring.sort((a,b)=>a.angle-b.angle);report.bodyBoundaryVertices=ring.length;
 const source=sourceHigh,sourceInverse=sourceRoot.matrixWorld.clone().invert(),sourceToRoot=sourceInverse.clone().multiply(source.matrixWorld),sourceBounds=new T.Box3();
 for(let i=0;i<source.geometry.attributes.position.count;i++)sourceBounds.expandByPoint(p.fromBufferAttribute(source.geometry.attributes.position,i).applyMatrix4(sourceToRoot));
 const sourceSize=sourceBounds.getSize(V()),sourceCentre=sourceBounds.getCenter(V()),sourceScale=fit.scale??((fit.targetWidth??.240)/sourceSize.x);
 const fitScale=Array.isArray(sourceScale)?V(...sourceScale):V(sourceScale,sourceScale,sourceScale),rotation=new T.Quaternion().setFromEuler(new T.Euler(...(fit.rotation||[0,0,0]))),fitPosition=V(...(fit.position||[-sourceCentre.x*fitScale.x,(fit.targetTop??.950677)-sourceBounds.max.y*fitScale.y,-.020-sourceCentre.z*fitScale.z]));
 const sourceFit=fit.matrix?new T.Matrix4().fromArray(fit.matrix):new T.Matrix4().compose(fitPosition,rotation,fitScale),sourceToCanonical=sourceFit.clone().multiply(sourceToRoot),sourceNormalToCanonical=new T.Matrix3().getNormalMatrix(sourceToCanonical);
 report.neckBlendMethod='3D distance from source neck seam; chin excluded from neck interpolation';
 report.fit={matrix:sourceFit.toArray(),sourceBounds:{min:sourceBounds.min.toArray(),max:sourceBounds.max.toArray()},sourceScale:fitScale.toArray(),position:fitPosition.toArray()};
 const sourceGeometry=source.geometry,sourceCount=sourceGeometry.index?.count||sourceGeometry.attributes.position.count,polygons=[],newBoundary=[],sourceVertices=new Array(sourceGeometry.attributes.position.count);
 const sourceVertex=index=>sourceVertices[index]||(sourceVertices[index]=vertex(sourceGeometry,index,sourceToCanonical));
 for(let i=0;i<sourceCount;i+=3){const tri=[0,1,2].map(k=>sourceVertex(sourceGeometry.index?sourceGeometry.index.getX(i+k):i+k)),poly=clip(tri,true);if(poly.length<3)continue;polygons.push(poly);for(const v of poly)if(Math.abs(v.p.y-cutY)<1e-8)newBoundary.push(v);}
 report.sourceTriangles=sourceCount/3;
 const distinctHead=new Map();for(const v of newBoundary)distinctHead.set(key(v.p),v);const headRing=[...distinctHead.values()];
 if(headRing.length<8){for(const o of originals)o.mesh.geometry=o.geometry;for(const g of allocated)g.dispose();throw new Error('The fitted new head does not cross the selected neck cut; inspect its scale and offset.');}
 const headCentre=headRing.reduce((a,b)=>a.add(b.p),V()).multiplyScalar(1/headRing.length);for(const v of headRing)v.angle=angle(v.p,headCentre);headRing.sort((a,b)=>a.angle-b.angle);
 function bracket(ring,a){let next=ring.findIndex(v=>v.angle>=a);if(next<0)next=0;const previous=(next+ring.length-1)%ring.length,u=ring[previous],v=ring[next],span=(v.angle-u.angle+TAU)%TAU,t=((a-u.angle+TAU)%TAU)/(span||1);return{u,v,t:clamp(t,0,1)};}
 function sampleBody(a){const {u,v,t}=bracket(ring,a),w=normalizedWeights([...u.a.skinIndex.map((id,i)=>[id,u.a.skinWeight[i]*(1-t)]),...v.a.skinIndex.map((id,i)=>[id,v.a.skinWeight[i]*t])]);return{p:u.p.clone().lerp(v.p,t),normal:u.normal.clone().lerp(v.normal,t).normalize(),ids:w.ids,weights:w.weights,uv:(u.a.uv||[0,0]).map((q,i)=>q+((v.a.uv||[0,0])[i]-q)*t),edge:[u,v],edgeT:t};}
 function sampleHead(a){const {u,v,t}=bracket(headRing,a);return u.p.clone().lerp(v.p,t);}
 const attrs={position:[],normal:[],uv:[],skinIndex:[],skinWeight:[],hinakoNeckUV:[],hinakoNeckColor:[],hinakoNeckBlend:[]},resultIndices=[],memo=new Map(),vertexMemo=new WeakMap(),canonicals=[],boundaryRecords=[];
 const sourceHasUV=!!sourceGeometry.attributes.uv;
 const bodyMaterial=Array.isArray(originalBody.material)?originalBody.material[0]:originalBody.material,bodyMap=bodyMaterial.map;
 let colourPixels=null,colourWidth=0,colourHeight=0;
 if(bodyMap?.image){const image=bodyMap.image,canvas=document.createElement('canvas');canvas.width=colourWidth=image.width;canvas.height=colourHeight=image.height;const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);colourPixels=ctx.getImageData(0,0,colourWidth,colourHeight).data;bodyMap.updateMatrix();}
 const sampleUV=new T.Vector2(),sampleColour=new T.Color();
 function bodyColour(uv){
  if(!colourPixels)return bodyMaterial.color.toArray();sampleUV.fromArray(uv);bodyMap.transformUv(sampleUV);const x=sampleUV.x*colourWidth-.5,y=sampleUV.y*colourHeight-.5,ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy,result=[0,0,0];
  for(let dy=0;dy<2;dy++)for(let dx=0;dx<2;dx++){const xx=clamp(ix+dx,0,colourWidth-1),yy=clamp(iy+dy,0,colourHeight-1),offset=(yy*colourWidth+xx)*4,w=(dx?fx:1-fx)*(dy?fy:1-fy);sampleColour.setRGB(colourPixels[offset]/255,colourPixels[offset+1]/255,colourPixels[offset+2]/255,T.SRGBColorSpace);result[0]+=sampleColour.r*w;result[1]+=sampleColour.g*w;result[2]+=sampleColour.b*w;}
  return result.map((v,i)=>v*bodyMaterial.color.toArray()[i]);
 }
 const neckTriangles=[],nearestPoint=V(),bary=V();
 for(const entry of bodyEntries){const g=originals.find(o=>o.mesh===entry.mesh).geometry,uv=g.attributes.uv;if(!uv)continue;const count=g.index?.count||g.attributes.position.count;
  for(let i=0;i<count;i+=3){const ids=[0,1,2].map(k=>g.index?g.index.getX(i+k):i+k),v=ids.map(id=>V().fromBufferAttribute(g.attributes.position,id).applyMatrix4(entry.toCanonical));if(Math.max(...v.map(p=>p.y))<cutY-.012||Math.min(...v.map(p=>p.y))>cutY+.032)continue;neckTriangles.push({triangle:new T.Triangle(...v),uv:ids.map(id=>[uv.getX(id),uv.getY(id)])});}
 }
 function oldNeckUV(point,fallback){let closest=Infinity,result=fallback||[0,0];for(const entry of neckTriangles){entry.triangle.closestPointToPoint(point,nearestPoint);const d=nearestPoint.distanceToSquared(point);if(d>=closest)continue;closest=d;entry.triangle.getBarycoord(nearestPoint,bary);result=[0,0];for(let i=0;i<3;i++){result[0]+=entry.uv[i][0]*bary.getComponent(i);result[1]+=entry.uv[i][1]*bary.getComponent(i);}}return result;}
 // Blend only inside the actual neck attachment neighbourhood. A vertical
 // band alone also captures the protruding chin at the same height, changing
 // its silhouette, normals and skin weights. Distance from the source seam
 // preserves that anatomy while the cut boundary remains exactly shared.
 function fitted(v,forcedBody=null){
  if(!forcedBody&&v.p.y-cutY>=Math.max(blendHeight,skinHeight))return{point:v.p.clone(),normal:V(...(v.a.normal||[0,0,1])).applyMatrix3(sourceNormalToCanonical).normalize(),skin:{ids:[headIndex,0,0,0],weights:[1,0,0,0]},uv:v.a.uv||[0,0],boundary:false,sample:null,neckDistance:Infinity};
  const a=angle(v.p,headCentre),sample=forcedBody?{p:forcedBody.p.clone(),normal:forcedBody.normal.clone(),ids:forcedBody.a.skinIndex,weights:forcedBody.a.skinWeight,uv:forcedBody.a.uv}:sampleBody(a),rise=Math.max(0,v.p.y-cutY),from=sampleHead(a),neckDistance=rise<1e-8?0:Math.max(rise,v.p.distanceTo(from)),weight=1-smooth(neckDistance/blendHeight),point=v.p.clone().addScaledVector(sample.p.clone().sub(from),weight);
  point.y=v.p.y;if(forcedBody)point.copy(forcedBody.p);
  const sourceNormal=V(...(v.a.normal||[0,0,1])).applyMatrix3(sourceNormalToCanonical).normalize(),normal=sourceNormal.lerp(sample.normal,weight).normalize(),headWeight=smooth(neckDistance/skinHeight),skin=normalizedWeights([...sample.ids.map((id,i)=>[id,sample.weights[i]*(1-headWeight)]),[headIndex,headWeight]]);
  return{point,normal,skin,uv:v.a.uv||[0,0],boundary:rise<1e-8,sample,neckDistance};
 }
 function addHead(v,forcedBody=null){
  if(!forcedBody&&vertexMemo.has(v))return vertexMemo.get(v);
  const f=fitted(v,forcedBody),vertexKey=key(f.point)+'|'+f.uv.map(x=>x.toFixed(7)).join('/');if(memo.has(vertexKey))return memo.get(vertexKey);
  const id=attrs.position.length/3,local=f.point.clone().applyMatrix4(canonicalToBody),normal=f.normal.clone().applyMatrix3(bodyNormal).normalize(),neckBlend=1-smooth(f.neckDistance/.022),neckUV=neckBlend>0?oldNeckUV(f.point,f.sample?.uv):[0,0];attrs.position.push(...local.toArray());attrs.normal.push(...normal.toArray());attrs.uv.push(...f.uv);attrs.skinIndex.push(...f.skin.ids);attrs.skinWeight.push(...f.skin.weights);attrs.hinakoNeckBlend.push(neckBlend);attrs.hinakoNeckUV.push(...neckUV);attrs.hinakoNeckColor.push(...(neckBlend>0?bodyColour(neckUV):[0,0,0]));canonicals.push(...f.point.toArray());memo.set(vertexKey,id);
  if(f.boundary)boundaryRecords.push({index:id,point:f.point.clone(),body:forcedBody||null,sample:f.sample});if(!forcedBody)vertexMemo.set(v,id);return id;
 }
 // Include every original body-ring vertex in the head edge. Matching positions alone,
 // with different boundary tessellations, would still leave T-junction cracks on rotation.
 for(const originalPoly of polygons){
  const poly=[];
  for(let i=0;i<originalPoly.length;i++){
   const a=originalPoly[i],b=originalPoly[(i+1)%originalPoly.length];poly.push({v:a,body:null});
   if(Math.abs(a.p.y-cutY)>1e-8||Math.abs(b.p.y-cutY)>1e-8)continue;
   const aa=angle(a.p,headCentre),ab=angle(b.p,headCentre),delta=Math.atan2(Math.sin(ab-aa),Math.cos(ab-aa));if(Math.abs(delta)<1e-9)continue;
   const inserts=[];for(const point of ring){const fraction=Math.atan2(Math.sin(point.angle-aa),Math.cos(point.angle-aa))/delta;if(fraction>1e-7&&fraction<1-1e-7)inserts.push({fraction,point});}inserts.sort((u,v)=>u.fraction-v.fraction);
   for(const insert of inserts)poly.push({v:interpolate(a,b,insert.fraction),body:insert.point});
  }
  const anchor=poly.findIndex(q=>q.v.p.y>cutY+1e-8),rotated=anchor>0?poly.slice(anchor).concat(poly.slice(0,anchor)):poly,ids=rotated.map(q=>addHead(q.v,q.body));
  for(let j=1;j<ids.length-1;j++){const a=V().fromArray(attrs.position,ids[0]*3),b=V().fromArray(attrs.position,ids[j]*3),c=V().fromArray(attrs.position,ids[j+1]*3);if(b.sub(a).cross(c.sub(a)).lengthSq()>1e-18)resultIndices.push(ids[0],ids[j],ids[j+1]);}
 }
 // Refine the body boundary as well. Every head-edge sample gets a matching body
 // vertex with identical skin data, so both sides remain coincident after LBS.
 for(const entry of bodyEntries){
  const body=entry.mesh,g=body.geometry,names=Object.keys(g.attributes),values=Object.fromEntries(names.map(n=>[n,Array.from(g.attributes[n].array)])),indices=[],memo=new Map(),spatialMemo=new Map();
  // Coincident positions may belong to different UV islands. Reusing only the
  // spatial index creates a thin triangle sampling across the whole atlas.
  const boundaryKey=(point,uv)=>key(point)+'|'+(uv||[]).map(x=>x.toFixed(7)).join('/');
  for(let i=0;i<g.attributes.position.count;i++){const q=V().fromBufferAttribute(g.attributes.position,i).applyMatrix4(entry.toCanonical);if(Math.abs(q.y-cutY)<1e-7){const uv=g.attributes.uv?[g.attributes.uv.getX(i),g.attributes.uv.getY(i)]:[];memo.set(boundaryKey(q,uv),i);spatialMemo.set(key(q),i);}}
  function addBoundary(record,a,b,t){
   const q=interpolate(a,b,t),k=boundaryKey(record.point,q.a.uv);if(memo.has(k))return memo.get(k);
   const id=values.position.length/3;q.a.position=record.point.clone().applyMatrix4(entry.fromCanonical).toArray();q.a.skinIndex=attrs.skinIndex.slice(record.index*4,record.index*4+4);q.a.skinWeight=attrs.skinWeight.slice(record.index*4,record.index*4+4);
   for(const name of names)values[name].push(...q.a[name]);memo.set(k,id);spatialMemo.set(key(record.point),id);return id;
  }
  for(let i=0;i<g.index.count;i+=3){
   const ids=[g.index.getX(i),g.index.getX(i+1),g.index.getX(i+2)],tri=ids.map(id=>vertex(g,id,entry.toCanonical)),poly=[];
   for(let j=0;j<3;j++){
    const a=tri[j],b=tri[(j+1)%3];poly.push({id:ids[j],p:a.p});
    if(Math.abs(a.p.y-cutY)>1e-7||Math.abs(b.p.y-cutY)>1e-7)continue;
    const ab=b.p.clone().sub(a.p),length=ab.lengthSq(),inside=[];if(length<1e-16)continue;
    for(const r of boundaryRecords){const t=r.point.clone().sub(a.p).dot(ab)/length;if(t<=1e-7||t>=1-1e-7)continue;const projected=a.p.clone().addScaledVector(ab,t);if(projected.distanceToSquared(r.point)<1e-14)inside.push({r,t});}
    inside.sort((u,v)=>u.t-v.t);let previous=-1;for(const hit of inside){const id=addBoundary(hit.r,a,b,hit.t);if(id!==previous){poly.push({id,p:hit.r.point});previous=id;}}
   }
   const anchor=poly.findIndex(q=>q.p.y<cutY-1e-7),rotated=anchor>0?poly.slice(anchor).concat(poly.slice(0,anchor)):poly;
   for(let j=1;j<rotated.length-1;j++){const a=rotated[0],b=rotated[j],c=rotated[j+1];if(b.p.clone().sub(a.p).cross(c.p.clone().sub(a.p)).lengthSq()>1e-18)indices.push(a.id,b.id,c.id);}
  }
  for(const name of names){const a=g.attributes[name];g.setAttribute(name,new T.BufferAttribute(new a.array.constructor(values[name]),a.itemSize,a.normalized));}g.setIndex(indices);g.computeBoundingBox();g.computeBoundingSphere();
  for(const record of boundaryRecords){const index=spatialMemo.get(key(record.point));if(index!==undefined)seamPairs.push({headIndex:record.index,bodyMesh:body,bodyIndex:index});}
 }
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(attrs.position,3));geometry.setAttribute('normal',new T.Float32BufferAttribute(attrs.normal,3));geometry.setAttribute('hinakoCanonical',new T.Float32BufferAttribute(canonicals,3));geometry.setAttribute('hinakoNeckUV',new T.Float32BufferAttribute(attrs.hinakoNeckUV,2));geometry.setAttribute('hinakoNeckColor',new T.Float32BufferAttribute(attrs.hinakoNeckColor,3));geometry.setAttribute('hinakoNeckBlend',new T.Float32BufferAttribute(attrs.hinakoNeckBlend,1));if(sourceHasUV)geometry.setAttribute('uv',new T.Float32BufferAttribute(attrs.uv,2));geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(attrs.skinIndex,4));geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(attrs.skinWeight,4));geometry.setIndex(resultIndices);geometry.computeBoundingBox();geometry.computeBoundingSphere();allocated.push(geometry);
 const sourceMaterial=Array.isArray(source.material)?source.material[0]:source.material,material=sourceMaterial.clone();material.name='阳菜子 · Meshy 头颈原生材质';material.roughness=Math.max(.68,material.roughness??1);material.metalness=0;material.envMapIntensity=.38;materials.push(material);
 // Broad albedo and roughness masks evaluated on the rest mesh keep the
 // smoothing around the orbital trough intact through blinks and LOD changes.
 // One mip-filtered detail tile is shared with the torso and both head LODs.
 {
  const previousCompile=material.onBeforeCompile,previousKey=material.customProgramCacheKey.bind(material);
  const neckTint=new T.Vector3(...(bodyMaterial.userData.hinakoNeckTint||[1,1,1]));
  material.userData.hinakoNeckVertexColour=!!bodyMaterial.map;
  material.userData.hinakoComplexion={version:18,neckTint:neckTint.toArray(),restSpace:true};
  material.onBeforeCompile=function(shader,renderer){
   previousCompile.call(this,shader,renderer);
   shader.uniforms.hinakoNeckTint={value:neckTint};
   shader.uniforms.hinakoSurface={value:window.HinakoAppearanceMath.skinSurface(T,bodyMaterial)};
   const varyings=`varying vec3 vHinakoNeckColor;
    varying float vHinakoNeckBlend;
    varying vec4 vHinakoComplexion;
    varying vec4 vHinakoSkinUV;
    varying vec4 vHinakoSheen;
    varying vec3 vHinakoSocket;\n    varying vec3 vHinakoTint;\n`;
   shader.vertexShader=varyings+window.HinakoAppearanceMath.jawVisibility+`attribute vec3 hinakoNeckColor;
    attribute float hinakoNeckBlend;
    attribute vec3 hinakoCanonical;
    uniform vec3 hinakoNeckTint;
    float hinakoRegion(vec2 delta, vec2 radius) {
     vec2 p=delta/radius;
     return exp2(-dot(p,p));
    }\n`+shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
    vHinakoNeckColor=hinakoNeckColor*hinakoNeckTint;
    vHinakoNeckBlend=hinakoNeckBlend;
    vec2 face=vec2(abs(hinakoCanonical.x),hinakoCanonical.y);
    float front=smoothstep(.039,.083,hinakoCanonical.z);
    float trough=hinakoRegion(face-vec2(.034,.7885),vec2(.023,.0085));
    float cheek=hinakoRegion(face-vec2(.048,.769),vec2(.026,.019));
    float lips=hinakoRegion(face-vec2(.0,.7358),vec2(.0264,.0078));
    // Use the depth behind the alar rims to shade the actual recesses.
    // Smooth the two lip margins in rest space so opening the mouth will
    // carry their contact tone with the moving skin.
    float inset=1.0-smoothstep(.108,.114,hinakoCanonical.z);
    float nostril=hinakoRegion(face-vec2(.0071,.7598),vec2(.00302,.0027))*inset;
    float smile=.73575+5.14*face.x*face.x;
    float crease=(1.0-smoothstep(.00015,.0019,abs(face.y-smile)))*(1.0-smoothstep(.0168,.02625,face.x));
    vHinakoComplexion=front*vec4(trough,cheek,lips,.42*nostril+.46*crease);
    // Vascular tint of the vermilion and a narrow contact shadow that
    // follows the moving corners, in the UV-independent facial rest frame.
    float border=face.y-smile;
    float vermilion=hinakoRegion(vec2(face.x,border+.00085),vec2(.020,.00525));
    float commissure=hinakoRegion(vec2(face.x-.025,border),vec2(.0043,.002));
    float sides=hinakoRegion(face-vec2(.014,.765),vec2(.0037,.007));
    vHinakoTint=front*vec3(vermilion,commissure,sides);
    float nasal=hinakoRegion(face-vec2(.002,.770),vec2(.012,.021));
    float orbit=hinakoRegion(face-vec2(.034,.801),vec2(.024,.0076));
    // Lower-lid roll follows the measured asymmetry of the original eyes.
    // Soften the bright rim and preserve the moving upper eyelid.
    float eyeX=face.x-.0344;
    float relativeY=face.y-.00085*step(0.0,hinakoCanonical.x);
    // Keep the orbital transition continuous between the coarse mobile
    // triangles. Rest coordinates bend with the skin during a blink.
    vHinakoSocket=vec3(eyeX,relativeY-.804,front);
    float eyeY=relativeY-(.79731+11.5*eyeX*eyeX);
    float roll=hinakoRegion(vec2(eyeX,eyeY+.0034),vec2(.016,.00272));
    float hollow=hinakoRegion(vec2(eyeX,eyeY+.0058),vec2(.0148,.00171));
    float upper=relativeY-.8150+19.9*eyeX*eyeX;
    float fold=hinakoRegion(vec2(eyeX,upper),vec2(.0167,.00153));
    vHinakoSheen=front*vec4(nasal,orbit,roll,.06*hollow+.73*fold);
    float ear=smoothstep(.062,.081,face.x)*(1.-smoothstep(.014,.042,hinakoCanonical.z))
      *hinakoRegion(face-vec2(.084,.777),vec2(.027,.043));
    float contour=smoothstep(.048,.082,face.x)*smoothstep(.704,.753,face.y);
    float chin=front*hinakoRegion(face-vec2(.007,.708),vec2(.023,.014));
    float contourLight=jawVisibility(hinakoCanonical)*(1.-.025*contour+.036*chin);
    // Mandibular arch. Use depth along the curved body of the jaw so the
    // occlusion falls on the actual undersurface, clear of the cheeks.
    float back=clamp((.078-hinakoCanonical.z)/.089,0.,1.);
    float arch=.692+.012*back+.040*back*back;
    float recess=arch-face.y;
    float angle=smoothstep(.017,.037,face.x)*(1.-smoothstep(.062,.074,face.x));
    float lateral=angle*smoothstep(-.024,.010,hinakoCanonical.z)*(1.-smoothstep(.050,.083,hinakoCanonical.z));
    float underside=(1.-smoothstep(.041,.080,face.x))*smoothstep(.027,.056,hinakoCanonical.z)*(1.-smoothstep(.070,.094,hinakoCanonical.z));
    float hinge=smoothstep(.680,.695,face.y);
    float bounce=smoothstep(-.005,.005,recess)*(1.-smoothstep(.004,.036,recess));
    float occluded=hinge*max(.32*lateral*bounce,.265*underside*smoothstep(-.009,.005,recess));
    // The chin turns into shade along the mandible. Anchor the transition
    // to the underside and the masseter instead of a screen-space outline.
    float taper=hinakoRegion(face-vec2(.060,.722),vec2(.018,.021));
    float under=1.-smoothstep(.027,.074,hinakoCanonical.z);
    contourLight*=1.-occluded-.12*taper*under;
    vHinakoSkinUV=vec4(uv*7.25,ear,contourLight);`);
   shader.fragmentShader=varyings+'uniform sampler2D hinakoSurface;\n'+shader.fragmentShader;
   shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
    float trough=vHinakoComplexion.x;
    float cheek=vHinakoComplexion.y;
    float lips=vHinakoComplexion.z;
    // Ease the yellow cast under the jaw, keep a pink cheek and a
    // slightly translucent-looking outer ear without changing the eye meshes.
    vec3 warmth=vec3(1.049,.954,1.042)+vec3(.208,-.055,-.058)*cheek;
    warmth+=vec3(.128,-.009,-.068)*vHinakoSheen.x;
    warmth+=vec3(.127,.092,.248)*vHinakoSkinUV.z;
    warmth+=vec3(.073,.065,.061)*trough+vec3(-.019,-.118,-.066)*lips;
    warmth+=vec3(.259,-.213,-.114)*vHinakoTint.x;
    warmth-=vec3(.383,.489,.52)*vHinakoTint.y+vec3(.074,.126,.117)*vHinakoTint.z;
    vec4 grain=texture2D(hinakoSurface,vHinakoSkinUV.xy)-.5;
    // Soft, diffuse fill over the mobile cheek and lower lid.
    // Tied to rest coordinates so it follows smiles and blinks.
    vec2 eye=vHinakoSocket.xy*1000.;
    float plane=max(trough,cheek);
    warmth+=vec3(.091,.079,.041)*plane;
    // Diffuse return off the cheek, clear of the vermilion.
    warmth+=vec3(.154,.133,.114)*vHinakoSocket.z
             *exp2(-.008*pow(abs(eye.x+6.),2.)-.014*pow(abs(eye.y+63.),2.))
             *(1.-lips);
    warmth+=grain.a*(.113+.044*vHinakoSheen.x+.067*cheek);
    warmth-=vec3(.013,.022,.019)*vHinakoSheen.y;
    warmth+=vec3(.018,.007,.009)*vHinakoSheen.z-vec3(.064,.079,.074)*vHinakoSheen.w;
    float radius=eye.x*eye.x;
    float margin=eye.y-(10.94-.0283*radius+.09*eye.x);
    float lid=vHinakoSocket.z*exp2(-radius*.00285);
    float crease=exp2(-1.63*margin*margin)*lid;
    float shelf=exp2(-.078*margin*margin)*lid;
    float roll=eye.y+8.89-.0139*radius-.077*eye.x;
    float meniscus=exp2(-.43*roll*roll)*lid;
    // Soft root shadow around the upper lash line and the outer junction.
    float outerLid=exp2(-.039*(eye.x-15.)*(eye.x-15.)-.085*(eye.y-1.)*(eye.y-1.))*vHinakoSocket.z;
    float lashRoot=exp2(-.38*(margin+2.95)*(margin+2.95))*lid;
    warmth-=vec3(.382,.423,.388)*outerLid+vec3(.337,.347,.345)*lashRoot;
    warmth-=vec3(.432,.493,.465)*crease+vec3(.031,.046,.042)*shelf;
    // Fade the inherited trough in the base colour, retaining the
    // fine moist edge and a gradual turn from the lid to the cheek.
    // Contrast is confined to existing brow hairs; leave forehead skin lit.
    float browZone=vHinakoSocket.z*exp2(-.0023*radius-.026*(eye.y-21.)*(eye.y-21.));
    float hairInk=1.-smoothstep(.105,.41,diffuseColor.g);
    warmth*=1.-.36*browZone*hairInk;
    float pocket=lid*exp2(-.11*(roll+3.1)*(roll+3.1));
    float cushion=lid*exp2(-.22*(roll-.6)*(roll-.6));
    warmth+=vec3(.075,.087,.085)*meniscus
           +vec3(.21,.274,.273)*pocket-vec3(.113,.13,.131)*cushion;
    warmth*=vec3(1.0)-vHinakoComplexion.w*vec3(.95,1.05,1.03);
    float seam=clamp(vHinakoNeckBlend,.0,1.0);
    diffuseColor.rgb=mix(diffuseColor.rgb*warmth,vHinakoNeckColor,seam);`);
   shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    float skinShine=.797-.081*lips-.094*vHinakoSheen.x-.077*cheek-.054*vHinakoSheen.y+.126*vHinakoSheen.z;
    roughnessFactor=mix(clamp(roughnessFactor*skinShine-grain.b*.143,.309,.88),.73-.10*grain.b,seam);`);
   shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',
     `vec3 hinakoNeckGeometricNormal=normal;
    #include <normal_fragment_maps>
    float softOrbit=clamp(.48*trough+.32*vHinakoSheen.y+.40*vHinakoSheen.z,0.,.84);
    normal=mix(normal,hinakoNeckGeometricNormal,max(seam,softOrbit));
    #ifdef USE_NORMALMAP_TANGENTSPACE
     float relief=mix(.115+.052*cheek+.079*vHinakoSheen.x,.12,seam);
     normal+=tbn*vec3(relief*grain.rg,0.);
    #endif
    normal=normalize(normal);`);
   // R of the existing linear roughness sample contains the short-range
   // visibility of the sculpt. Occlude diffuse bounce and broad reflections,
   // keeping direct light directional and the blended neck continuous.
   shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>',`#include <aomap_fragment>
    #ifdef USE_ROUGHNESSMAP
     float cavity=(1.-texelRoughness.r)*(1.-seam)*(1.-.46*plane);
     reflectedLight.indirectDiffuse*=1.-cavity*vec3(.81,.93,.97);
     reflectedLight.indirectSpecular*=1.-cavity*.86;
     reflectedLight.directDiffuse*=1.-cavity*vec3(.30,.41,.45);
    #endif`);
   shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    // Shallow warm scatter at the transition out of direct sunlight.
    // All colour is modulated by incident light. No unlit fill at night.
    #if NUM_DIR_LIGHTS > 0
     float wrap=dot(normal,directionalLights[0].direction);
     float penumbra=(1.0-smoothstep(.0,.66,abs(wrap-.035)))*(1.-seam);
     vec3 scatter=reflectedLight.indirectDiffuse*vec3(.219,.069,.037);
     outgoingLight+=penumbra*scatter*(.62+.42*cheek+.38*vHinakoSkinUV.z);
    #endif
    outgoingLight*=vHinakoSkinUV.w;
    #include <opaque_fragment>`);
  };
  material.customProgramCacheKey=()=>previousKey()+'|hinako-complexion-v22-surface';material.needsUpdate=true;
 }

 // Same wrapped diffuse on both sides of the skinned seam.
 window.HinakoAppearanceMath.addSkinDiffusion(T,material,'1.');
 material.addEventListener('dispose',()=>window.HinakoAppearanceMath.disposeSkinSurface(bodyMaterial));
 const mesh=new T.SkinnedMesh(geometry,material);mesh.name='阳菜子 · 连续头颈';mesh.position.copy(originalBody.position);mesh.quaternion.copy(originalBody.quaternion);mesh.scale.copy(originalBody.scale);mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false;originalBody.parent.add(mesh);mesh.bind(originalBody.skeleton,originalBody.bindMatrix.clone());mesh.bindMode=originalBody.bindMode;mesh.userData.hinakoMeshyHead=true;mesh.userData.hinakoCanonicalPositions=new Float32Array(canonicals);meshes.push(mesh);
 for(const entry of boundaryRecords)report.maxBindSeamError=Math.max(report.maxBindSeamError,entry.point.distanceTo(entry.body?.p||entry.sample.p));
 report.headBoundaryVertices=boundaryRecords.length;report.seamSamples=seamPairs.length;report.headTriangles=resultIndices.length/3;report.triangles=report.headTriangles;
 // Both levels now originate from the new clean bald head. The far head no
 // longer restores the original combined face/hair texture and silhouette.
 const lowSource=sourceLow.geometry,lowToCanonical=sourceFit.clone().multiply(sourceInverse.clone().multiply(sourceLow.matrixWorld));
 const lowNormalToCanonical=new T.Matrix3().getNormalMatrix(lowToCanonical);
 const lowValues={position:[],normal:[],uv:[],skinIndex:[],skinWeight:[],hinakoNeckUV:[],hinakoNeckColor:[],hinakoNeckBlend:[]};
 const lowCanonical=[],lowIndices=[],lowMemo=new Map(),lowVertexCache=new Array(lowSource.attributes.position.count),lowSeamPairs=[];
 const finalBoundaryMap=new Map();
 for(const s of seamPairs){const entry=bodyEntries.find(e=>e.mesh===s.bodyMesh),g=s.bodyMesh.geometry,v=vertex(g,s.bodyIndex,entry.toCanonical);v.bodyMesh=s.bodyMesh;v.bodyIndex=s.bodyIndex;v.normal=V(...v.a.normal).applyMatrix3(new T.Matrix3().getNormalMatrix(entry.toCanonical)).normalize();v.angle=angle(v.p,ringCentre);finalBoundaryMap.set(key(v.p),v);}
 const finalBoundary=[...finalBoundaryMap.values()].sort((a,b)=>a.angle-b.angle);
 function lowVertex(index){return lowVertexCache[index]||(lowVertexCache[index]=vertex(lowSource,index,lowToCanonical));}
 const lowPolygons=[],lowBoundaryMap=new Map(),lowCount=lowSource.index?.count||lowSource.attributes.position.count;
 for(let i=0;i<lowCount;i+=3){const poly=clip([0,1,2].map(k=>lowVertex(lowSource.index?lowSource.index.getX(i+k):i+k)),true);if(poly.length<3)continue;lowPolygons.push(poly);for(const v of poly)if(Math.abs(v.p.y-cutY)<1e-8)lowBoundaryMap.set(key(v.p),v);}
 const lowRawRing=[...lowBoundaryMap.values()];if(lowRawRing.length<8)throw new Error('The prepared far bald head must cross the shared neck seam.');
 const lowCentre=lowRawRing.reduce((a,b)=>a.add(b.p),V()).multiplyScalar(1/lowRawRing.length);for(const v of lowRawRing)v.angle=angle(v.p,lowCentre);lowRawRing.sort((a,b)=>a.angle-b.angle);
 function lowSampleHead(a){const {u,v,t}=bracket(lowRawRing,a);return u.p.clone().lerp(v.p,t);}
 function boundaryFor(v){if(Math.abs(v.p.y-cutY)>1e-8)return null;const a=angle(v.p,lowCentre);let best=null,d=Infinity;for(const b of finalBoundary){const delta=Math.abs(Math.atan2(Math.sin(b.angle-a),Math.cos(b.angle-a)));if(delta<d){d=delta;best=b;}}return best;}
 function addLow(v,forcedBody=null){
  const a=angle(v.p,lowCentre),rise=Math.max(0,v.p.y-cutY),sample=forcedBody?{p:forcedBody.p,normal:forcedBody.normal,ids:forcedBody.a.skinIndex,weights:forcedBody.a.skinWeight,uv:forcedBody.a.uv}:sampleBody(a),from=lowSampleHead(a),neckDistance=rise<1e-8?0:Math.max(rise,v.p.distanceTo(from)),weight=1-smooth(neckDistance/blendHeight);
  const point=forcedBody?forcedBody.p.clone():v.p.clone().addScaledVector(sample.p.clone().sub(from),weight);point.y=v.p.y;
  const uv=v.a.uv||[0,0],vertexKey=key(point)+'|'+uv.map(x=>x.toFixed(7)).join('/');if(lowMemo.has(vertexKey))return lowMemo.get(vertexKey);
  const id=lowValues.position.length/3,headWeight=smooth(neckDistance/skinHeight),skin=forcedBody?{ids:sample.ids,weights:sample.weights}:normalizedWeights([...sample.ids.map((joint,i)=>[joint,sample.weights[i]*(1-headWeight)]),[headIndex,headWeight]]);
  const normal=V(...(v.a.normal||[0,0,1])).applyMatrix3(lowNormalToCanonical).normalize().lerp(sample.normal,weight).normalize().applyMatrix3(bodyNormal).normalize();
  const neckBlend=1-smooth(neckDistance/.022),neckUV=neckBlend>0?oldNeckUV(point,sample.uv):[0,0];
  lowValues.position.push(...point.clone().applyMatrix4(canonicalToBody).toArray());lowValues.normal.push(...normal.toArray());lowValues.uv.push(...uv);lowValues.skinIndex.push(...skin.ids);lowValues.skinWeight.push(...skin.weights);lowValues.hinakoNeckUV.push(...neckUV);lowValues.hinakoNeckColor.push(...(neckBlend>0?bodyColour(neckUV):[0,0,0]));lowValues.hinakoNeckBlend.push(neckBlend);lowCanonical.push(...point.toArray());lowMemo.set(vertexKey,id);
  if(forcedBody)lowSeamPairs.push({headIndex:id,bodyMesh:forcedBody.bodyMesh,bodyIndex:forcedBody.bodyIndex});return id;
 }
 for(const originalPoly of lowPolygons){
  const poly=[];
  for(let j=0;j<originalPoly.length;j++){
   const a=originalPoly[j],b=originalPoly[(j+1)%originalPoly.length],ea=boundaryFor(a),eb=boundaryFor(b);poly.push({v:a,body:ea});if(!ea||!eb||ea===eb)continue;
   const delta=Math.atan2(Math.sin(eb.angle-ea.angle),Math.cos(eb.angle-ea.angle));if(Math.abs(delta)<1e-9)continue;const inserts=[];
   for(const point of finalBoundary){const fraction=Math.atan2(Math.sin(point.angle-ea.angle),Math.cos(point.angle-ea.angle))/delta;if(fraction>1e-7&&fraction<1-1e-7)inserts.push({fraction,point});}
   inserts.sort((u,v)=>u.fraction-v.fraction);for(const insert of inserts)poly.push({v:interpolate(a,b,insert.fraction),body:insert.point});
  }
  const anchor=poly.findIndex(q=>q.v.p.y>cutY+1e-8),rotated=anchor>0?poly.slice(anchor).concat(poly.slice(0,anchor)):poly,ids=rotated.map(q=>addLow(q.v,q.body));
  for(let j=1;j<ids.length-1;j++){const a=V().fromArray(lowValues.position,ids[0]*3),b=V().fromArray(lowValues.position,ids[j]*3),c=V().fromArray(lowValues.position,ids[j+1]*3);if(b.sub(a).cross(c.sub(a)).lengthSq()>1e-18)lowIndices.push(ids[0],ids[j],ids[j+1]);}
 }
 const lowGeometry=new T.BufferGeometry();for(const [name,values] of Object.entries(lowValues)){const size=name==='skinIndex'||name==='skinWeight'?4:name==='uv'||name==='hinakoNeckUV'?2:name==='hinakoNeckBlend'?1:3;lowGeometry.setAttribute(name,name==='skinIndex'?new T.Uint16BufferAttribute(values,size):new T.Float32BufferAttribute(values,size));}lowGeometry.setAttribute('hinakoCanonical',new T.Float32BufferAttribute(lowCanonical,3));lowGeometry.setIndex(lowIndices);lowGeometry.computeBoundingBox();lowGeometry.computeBoundingSphere();allocated.push(lowGeometry);
 const lowMaterial=material.clone();lowMaterial.name='阳菜子 · 新版完整光头远景';lowMaterial.onBeforeCompile=material.onBeforeCompile;lowMaterial.customProgramCacheKey=material.customProgramCacheKey.bind(material);materials.push(lowMaterial);
 const lowMesh=new T.SkinnedMesh(lowGeometry,lowMaterial);lowMesh.name='阳菜子 · 独立光头与头颈 · low';lowMesh.position.copy(originalBody.position);lowMesh.quaternion.copy(originalBody.quaternion);lowMesh.scale.copy(originalBody.scale);lowMesh.castShadow=lowMesh.receiveShadow=true;lowMesh.frustumCulled=false;originalBody.parent.add(lowMesh);lowMesh.bind(originalBody.skeleton,originalBody.bindMatrix.clone());lowMesh.bindMode=originalBody.bindMode;lowMesh.visible=false;lowMesh.userData.hinakoMeshyHead=true;lowMesh.userData.hinakoHeadLod='low';lowMesh.userData.hinakoSkinOnly=true;lowMesh.userData.hinakoCanonicalPositions=new Float32Array(lowCanonical);mesh.userData.hinakoHeadLod='high';mesh.userData.hinakoSkinOnly=true;meshes.push(lowMesh);
 lowPolygons.length=0;lowRawRing.length=0;lowBoundaryMap.clear();
 report.proportions={version:11,method:'Locally refined Meshy head, anatomical surfaces prepared offline',legacyDeformationApplied:false};
 if(!window.buildHinakoHairModules)throw new Error('The independent hairstyle module is missing.');
 const hairModules=window.buildHinakoHairModules(T,{meshes:[mesh,lowMesh],canonicalToMesh:canonicalToBody,hairAsset:options.hairAsset});
 if(!hairModules)throw new Error('The new independent hairstyle could not be fitted.');
 meshes.push(...hairModules.meshes);report.hair=hairModules.metrics;
 report.skinHeadTriangles=mesh.geometry.index.count/3;report.lowSkinHeadTriangles=lowMesh.geometry.index.count/3;
 const partTriangles=lod=>(hairModules?.meshes||[]).filter(m=>m.userData.hinakoHeadLod===lod).reduce((sum,m)=>sum+(m.geometry.index?.count||m.geometry.attributes.position.count)/3,0);
 report.headTriangles=report.skinHeadTriangles+partTriangles('high');report.lowHeadTriangles=report.lowSkinHeadTriangles+partTriangles('low');report.triangles=report.headTriangles;
 report.lowHeadVertices=lowGeometry.attributes.position.count;report.highHeadVertices=geometry.attributes.position.count;report.allocatedTriangles=report.headTriangles+report.lowHeadTriangles;report.activeLod='high';report.visibleTriangles=report.headTriangles;report.lodSwitches=0;report.detailDistance=null;report.detailQuality='high';
 const thresholds={high:{near:3.8,far:4.8},medium:{near:3.0,far:4.0},low:{near:2.0,far:2.8}};
 function setDetail(distance,quality='high'){
  if(!Number.isFinite(distance)||distance<0)return report.activeLod;const selected=thresholds[quality]?quality:'high',limits=thresholds[selected];report.detailDistance=distance;report.detailQuality=selected;let next=report.activeLod;
  if(next==='high'&&distance>limits.far)next='low';else if(next==='low'&&distance<limits.near)next='high';
  if(next!==report.activeLod){report.activeLod=next;report.lodSwitches++;mesh.visible=next==='high';lowMesh.visible=next==='low';}
  hairModules?.setDetail(next);
  const activeGeometry=(next==='high'?mesh:lowMesh).geometry;report.visibleTriangles=(activeGeometry.index?.count||activeGeometry.attributes.position.count)/3;
  if(hairModules)for(const part of hairModules.meshes)if(part.visible)report.visibleTriangles+=(part.geometry.index?.count||part.geometry.attributes.position.count)/3;
  return report.activeLod;
 }
 function auditSeam(lod='high'){character.updateWorldMatrix(true,false);character.updateMatrixWorld(true);const target=lod==='low'?lowMesh:mesh,pairs=lod==='low'?lowSeamPairs:seamPairs;target.skeleton.update();let max=0;for(const s of pairs){const a=target.getVertexPosition(s.headIndex,V()).applyMatrix4(target.matrixWorld),b=s.bodyMesh.getVertexPosition(s.bodyIndex,V()).applyMatrix4(s.bodyMesh.matrixWorld);max=Math.max(max,a.distanceTo(b));}if(lod==='low')report.lowMaxAnimatedSeamError=max;else report.maxAnimatedSeamError=max;return{samples:pairs.length,maxError:max};}
 const result={root:mesh,lowRoot:lowMesh,meshes:[mesh,lowMesh,...(hairModules?.meshes||[])],headMeshes:[mesh],lowMeshes:[lowMesh],hairModules,metrics:report,fit:report.fit,canonicalToMesh:canonicalToBody.clone(),meshToCanonical:canonicalToBody.clone().invert(),canonicalPositions:mesh.userData.hinakoCanonicalPositions,seamPairs,lowSeamPairs,auditSeam,setDetail,dispose(){for(const m of[mesh,lowMesh,...(hairModules?.meshes||[])]){const at=meshes.indexOf(m);if(at>=0)meshes.splice(at,1);m.removeFromParent();}hairModules?.dispose?.();for(const original of originals)original.mesh.geometry=original.geometry;for(const g of allocated)g.dispose();for(const m of materials)m.dispose();}};
 auditSeam();auditSeam('low');
 // Retain only GPU buffers, original body geometry for dispose, and seam indices.
 // The generation-time polygon objects and 4K sampling canvas are not frame data.
 colourPixels=null;sourceVertices.length=0;polygons.length=0;newBoundary.length=0;headRing.length=0;neckTriangles.length=0;ring.length=0;bodyBoundary.length=0;boundaryRecords.length=0;finalBoundary.length=0;bodyEntries.length=0;lowVertexCache.length=0;resultIndices.length=0;lowIndices.length=0;canonicals.length=0;lowCanonical.length=0;for(const name of Object.keys(attrs))attrs[name].length=0;for(const name of Object.keys(lowValues))lowValues[name].length=0;memo.clear();lowMemo.clear();unique.clear();distinctHead.clear();finalBoundaryMap.clear();
 return result;
};
})();
