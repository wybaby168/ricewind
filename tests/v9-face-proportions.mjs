// Native head geometry acceptance for the shortened jaw. Uses the shipped rig.
import fs from 'node:fs';
import path from 'node:path';
import {createCharacter,THREE as T,root} from './character-runtime.mjs';
const out=path.resolve(process.argv[2]||path.join(root,'validation-v9/face-proportions.json'));
window.HINAKO_HEAD_PROPORTION_AUDIT=true;
const rider=await createCharacter(),graft=rider.parts.headGraft,checks=[],levels=[];
const assert=(name,ok,detail)=>{checks.push({name,passed:!!ok,detail});};
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
const point=(a,i)=>[a[i*3],a[i*3+1],a[i*3+2]];
for(const mesh of [graft.root,graft.lowRoot]){
 const g=mesh.geometry,old=mesh.userData.hinakoHeadProportionBaseline,current=g.attributes.hinakoCanonical.array,lod=mesh.userData.hinakoHeadLod;
 assert(lod+' uses the lower-face correction',!!old&&mesh.userData.hinakoHeadProportions?.version===9);
 if(!old)continue;
 let oldChin=Infinity,newChin=Infinity,mouthChange=0,eyeChange=0,neckChange=0,affected=0,finite=true;
 for(let i=0;i<old.length/3;i++){
  const a=point(old,i),b=point(current,i),d=distance(a,b);finite=finite&&b.every(Number.isFinite);if(d>1e-6)affected++;
  if(Math.abs(a[0])<.012&&a[2]>.055&&a[1]<.720){oldChin=Math.min(oldChin,a[1]);newChin=Math.min(newChin,b[1]);}
  if(Math.abs(a[0])<.040&&a[2]>.06&&a[1]>=.729&&a[1]<=.744)mouthChange=Math.max(mouthChange,d);
  if(Math.abs(a[0])<.065&&a[2]>.06&&a[1]>=.791&&a[1]<=.821)eyeChange=Math.max(eyeChange,d);
  if(a[1]<=.682)neckChange=Math.max(neckChange,d);
 }
 const v=[new T.Vector3(),new T.Vector3(),new T.Vector3()],w=v.map(p=>p.clone()),na=new T.Vector3(),nb=new T.Vector3();
 let minimumNormalDot=1,reversedTriangles=0,degenerateNew=0,maxEdgeStretch=1,minEdgeStretch=1;
 for(let j=0;j<g.index.count;j+=3){const ids=[g.index.getX(j),g.index.getX(j+1),g.index.getX(j+2)];if(ids.some(i=>i*3>=old.length))continue;
  ids.forEach((id,k)=>{v[k].fromArray(old,id*3);w[k].fromArray(current,id*3);});
  na.crossVectors(v[1].clone().sub(v[0]),v[2].clone().sub(v[0]));nb.crossVectors(w[1].clone().sub(w[0]),w[2].clone().sub(w[0]));
  if(na.lengthSq()<1e-20)continue;if(nb.lengthSq()<1e-20)degenerateNew++;
  const dot=na.normalize().dot(nb.normalize());minimumNormalDot=Math.min(minimumNormalDot,dot);if(dot<0)reversedTriangles++;
  for(let k=0;k<3;k++){const before=v[k].distanceTo(v[(k+1)%3]),after=w[k].distanceTo(w[(k+1)%3]);if(before>1e-6){maxEdgeStretch=Math.max(maxEdgeStretch,after/before);minEdgeStretch=Math.min(minEdgeStretch,after/before);}}
 }
 const result={lod,oldChinY:oldChin,newChinY:newChin,canonicalChinLift:newChin-oldChin,mouthChange,eyeChange,neckChange,affected,finite,minimumNormalDot,reversedTriangles,degenerateNew,maxEdgeStretch,minEdgeStretch};levels.push(result);
 assert(lod+' chin is geometrically shorter by at least 10 mm',newChin-oldChin>.010,result.canonicalChinLift);
 assert(lod+' native lips and eyelids stay fixed',Math.max(mouthChange,eyeChange)<1e-7,{mouthChange,eyeChange});
 assert(lod+' neck seam stays fixed',neckChange<1e-7,neckChange);
 assert(lod+' correction creates no reversed or collapsed triangles',reversedTriangles===0&&degenerateNew===0,{reversedTriangles,degenerateNew,minimumNormalDot});
 assert(lod+' deformed coordinates are finite',finite);
}
let maxSeam=0,maxLowSeam=0;
for(const state of [{speed:0,time:0},{speed:0,time:7.9},{speed:0,time:14.8},{speed:0,time:21.9},{speed:1.2,time:1},{speed:2.65,time:1}]){
 for(let i=0;i<45;i++)rider.updateWalk({speed:state.speed,heading:0,windSpeed:0,cameraDistance:2},1/60,state.time+i/60);
 for(const expression of [{blink:0,mouthOpen:0},{blink:1,mouthOpen:0},{blink:0,mouthOpen:1}]){
  rider.parts.face.setExpression(expression);maxSeam=Math.max(maxSeam,graft.auditSeam('high').maxError);maxLowSeam=Math.max(maxLowSeam,graft.auditSeam('low').maxError);
 }
}
assert('head/neck seam remains closed during standing, turns, walk, run, blink and jaw movement',Math.max(maxSeam,maxLowSeam)<1e-6,{maxSeam,maxLowSeam});
assert('native eye and oral submeshes remain articulated',rider.parts.face.eyes.length===2&&rider.parts.face.metrics.teeth&&rider.parts.face.metrics.tongue);
// Probe the actual oral shell from profile and below the chin. This detects the
// exposed gum/tongue strip that a fixed lip-landmark test alone cannot detect.
const oralClearance=[];
for(const open of [0,1]){
 rider.parts.face.setExpression({blink:0,mouthOpen:open,gazeX:0,gazeY:0});rider.group.updateMatrixWorld(true);graft.root.skeleton.update();
 const head=graft.root,g=head.geometry,c=g.attributes.hinakoCanonical,points=new Float32Array(g.attributes.position.count*3),indices=[],v=new T.Vector3();
 for(let i=0;i<g.attributes.position.count;i++)head.getVertexPosition(i,v).applyMatrix4(head.matrixWorld).toArray(points,i*3);
 for(let j=0;j<g.index.count;j+=3){const ids=[g.index.getX(j),g.index.getX(j+1),g.index.getX(j+2)];if(ids.some(i=>c.getY(i)<.790&&c.getZ(i)>.006))indices.push(...ids);}
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.BufferAttribute(points,3));geometry.setIndex(indices);geometry.computeBoundingSphere();
 const surface=new T.Mesh(geometry,new T.MeshBasicMaterial({side:T.DoubleSide})),ray=new T.Raycaster(),axis=new T.Vector3(),origin=new T.Vector3(),target=new T.Vector3();surface.updateMatrixWorld(true);
 for(const direction of [[1,0,0],[-1,0,0],[0,-1,0],[0,-.5,.866],[0,0,1]]){
  axis.fromArray(direction).normalize();let tested=0,visible=0,minimumCover=Infinity;
  for(const oral of [rider.parts.face.oral.upper,rider.parts.face.oral.lowerMesh]){const p=oral.geometry.attributes.position;
   for(let i=0;i<p.count;i+=19){target.fromBufferAttribute(p,i).applyMatrix4(oral.matrixWorld);origin.copy(target).addScaledVector(axis,1);ray.set(origin,axis.clone().negate());const hit=ray.intersectObject(surface,false)[0];tested++;if(!hit||hit.distance>1-.00001)visible++;else minimumCover=Math.min(minimumCover,1-hit.distance);}
  }
  oralClearance.push({mouthOpen:open,direction,tested,visible,minimumCover:Number.isFinite(minimumCover)?minimumCover:null});
 }
 geometry.dispose();surface.material.dispose();
}
// An oblique ray from below/front may legitimately enter the opened lips.
// A direct downward ray cannot, and isolates the previously exposed underside.
const neutral=oralClearance.filter(v=>v.mouthOpen===0),underside=oralClearance.filter(v=>v.direction[1]===-1);
assert('closed lips conceal the original oral geometry in front/profile/under-chin probes',neutral.every(v=>v.visible===0),neutral);
assert('opening the mouth does not expose oral geometry beneath the mandible',underside.every(v=>v.visible===0),underside);
const report={version:9,scope:'Production native face correction; geometry/rig assertions, not a browser screenshot',sourceCommit:'1766561030cc80e198f4319900b938b2bfac111d',levels,oralClearance,checks,passed:checks.every(c=>c.passed)};
fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));rider.dispose();if(!report.passed)process.exitCode=1;
