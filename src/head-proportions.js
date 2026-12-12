/* Hinako IX · a bounded correction to the native Meshy lower face.
 * The jaw is shortened in canonical head space, with a pinned neck ring and
 * unchanged lips, eyelids, ears and cranium. This is a mesh deformation, not a
 * camera correction or a replacement face texture. Native UVs/weights survive.
 */
(function(){
'use strict';
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};

function correctedPoint(x,y,z,strength=1){
 const ax=Math.abs(x),front=smooth(.026,.059,z),jawSide=1-smooth(.070,.096,ax);
 const neckPin=smooth(.682,.688,y),lipDistance=Math.max(0,.729-y);
 // A nearly uniform lower-face compression avoids a narrow mid-jaw band with
 // sharply tilted normals. The quadratic onset keeps the lip transition C1.
 const belowLip=Math.min(1,.37*lipDistance*lipDistance/(lipDistance+.006)/.0134);
 const chin=neckPin*belowLip*front*jawSide;
 // The 13.4 mm maximum is in the original 1.901 m canonical body frame;
 // production character normalization scales it with the rest of the head.
 const dy=.0134*chin*strength;
 const roundJaw=-x*.028*chin*(1-smooth(.040,.070,ax))*strength;
 const cheekBand=smooth(.746,.758,y)*(1-smooth(.774,.791,y));
 const cheekSide=smooth(.027,.048,ax)*(1-smooth(.076,.094,ax));
 const cheek=cheekBand*cheekSide*front*strength;
 return[x+roundJaw+Math.sign(x)*.00045*cheek,y+dy,z-.0028*chin*(1-smooth(.030,.065,ax))+.00025*cheek];
}

window.applyHinakoHeadProportions=function(T,{meshes=[],canonicalToMesh,strength=1,retainBaseline=window.HINAKO_HEAD_PROPORTION_AUDIT===true}={}){
 const amount=clamp(strength,0,1),toMesh=canonicalToMesh||new T.Matrix4(),toCanonical=toMesh.clone().invert();
 const normalToCanonical=new T.Matrix3().getNormalMatrix(toCanonical),normalToMesh=new T.Matrix3().getNormalMatrix(toMesh);
 const point=new T.Vector3(),normal=new T.Vector3(),jacobian=new T.Matrix3(),normalCorrection=new T.Matrix3(),eps=.00001;
 const metrics={version:9,method:'native lower-face volume correction; fixed lips, eyes and neck seam',maximumCanonicalChinLift:.0134*amount,levels:[],sourceUVUnchanged:true,sourceSkinWeightsUnchanged:true,lipAndEyeLandmarksUnchanged:true};
 for(const mesh of meshes){
  if(!mesh?.geometry||mesh.userData.hinakoHeadProportions)continue;
  const g=mesh.geometry,c=g.attributes.hinakoCanonical,p=g.attributes.position,n=g.attributes.normal;
  if(!c||!p||!n)continue;
  let modified=0,maxDisplacement=0,minimumJacobian=1,maxPinnedNeckChange=0,maxLipEyeChange=0;
  const before=retainBaseline?new Float32Array(c.array):null,after=new Float32Array(c.array.length);
  for(let i=0;i<c.count;i++){
   const x=c.getX(i),y=c.getY(i),z=c.getZ(i),q=correctedPoint(x,y,z,amount),distance=Math.hypot(q[0]-x,q[1]-y,q[2]-z);
   after.set(q,i*3);if(y<=.682)maxPinnedNeckChange=Math.max(maxPinnedNeckChange,distance);
   if(z>.060&&Math.abs(x)<.060&&((y>=.729&&y<=.744)||(y>=.791&&y<=.821)))maxLipEyeChange=Math.max(maxLipEyeChange,distance);
   if(distance<1e-12)continue;
   modified++;maxDisplacement=Math.max(maxDisplacement,distance);
   c.setXYZ(i,...q);point.fromArray(q).applyMatrix4(toMesh);p.setXYZ(i,point.x,point.y,point.z);
   // Transport the original smooth normals through the deformation gradient.
   // Recomputing normals per UV island would introduce visible atlas seams.
   const px=correctedPoint(x+eps,y,z,amount),nx=correctedPoint(x-eps,y,z,amount),py=correctedPoint(x,y+eps,z,amount),ny=correctedPoint(x,y-eps,z,amount),pz=correctedPoint(x,y,z+eps,amount),nz=correctedPoint(x,y,z-eps,amount),divisor=1/(2*eps);
   jacobian.set((px[0]-nx[0])*divisor,(py[0]-ny[0])*divisor,(pz[0]-nz[0])*divisor,(px[1]-nx[1])*divisor,(py[1]-ny[1])*divisor,(pz[1]-nz[1])*divisor,(px[2]-nx[2])*divisor,(py[2]-ny[2])*divisor,(pz[2]-nz[2])*divisor);
   minimumJacobian=Math.min(minimumJacobian,jacobian.determinant());
   normalCorrection.copy(jacobian).invert().transpose();normal.fromBufferAttribute(n,i).applyMatrix3(normalToCanonical).applyMatrix3(normalCorrection).applyMatrix3(normalToMesh).normalize();n.setXYZ(i,normal.x,normal.y,normal.z);
  }
  p.needsUpdate=c.needsUpdate=n.needsUpdate=true;g.computeBoundingBox();g.computeBoundingSphere();
  mesh.userData.hinakoCanonicalPositions=after;
  mesh.userData.hinakoHeadProportions={version:9,strength:amount};
  const level={lod:mesh.userData.hinakoHeadLod||'high',vertices:c.count,modifiedVertices:modified,maximumDisplacement:maxDisplacement,minimumJacobian,maxPinnedNeckChange,maxLipEyeChange};metrics.levels.push(level);
  // Tests can retain source coordinates; the game keeps no extra baseline copy.
  if(before)mesh.userData.hinakoHeadProportionBaseline=before;
 }
 return{metrics,mapPoint:(x,y,z)=>correctedPoint(x,y,z,amount)};
};
function deformCanonicalGeometry(T,source,strength=1){
 const geometry=source.clone(),p=geometry.attributes.position,n=geometry.attributes.normal,eps=.00001,normal=new T.Vector3(),jacobian=new T.Matrix3();
 let changedVertices=0,maximumDisplacement=0;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i),q=correctedPoint(x,y,z,strength),d=Math.hypot(q[0]-x,q[1]-y,q[2]-z);if(d<1e-12)continue;
  changedVertices++;maximumDisplacement=Math.max(maximumDisplacement,d);p.setXYZ(i,...q);
  if(n){const px=correctedPoint(x+eps,y,z,strength),nx=correctedPoint(x-eps,y,z,strength),py=correctedPoint(x,y+eps,z,strength),ny=correctedPoint(x,y-eps,z,strength),pz=correctedPoint(x,y,z+eps,strength),nz=correctedPoint(x,y,z-eps,strength),k=1/(2*eps);
   jacobian.set((px[0]-nx[0])*k,(py[0]-ny[0])*k,(pz[0]-nz[0])*k,(px[1]-nx[1])*k,(py[1]-ny[1])*k,(pz[1]-nz[1])*k,(px[2]-nx[2])*k,(py[2]-ny[2])*k,(pz[2]-nz[2])*k).invert().transpose();normal.fromBufferAttribute(n,i).applyMatrix3(jacobian).normalize();n.setXYZ(i,normal.x,normal.y,normal.z);
  }
 }
 p.needsUpdate=true;if(n)n.needsUpdate=true;geometry.computeBoundingBox();geometry.computeBoundingSphere();return{geometry,metrics:{version:9,changedVertices,maximumDisplacement}};
}
window.HinakoHeadProportions={mapPoint:correctedPoint,deformCanonicalGeometry};
})();
