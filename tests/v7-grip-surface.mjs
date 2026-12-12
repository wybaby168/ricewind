/** Inspect actual evaluated hand surfaces against each physical leather cylinder. */
import fs from 'node:fs';
import path from 'node:path';
import {createCharacter,THREE as T,root} from './character-runtime.mjs';
const r=await createCharacter(),V=()=>new T.Vector3(),samples=[];
for(const l of r.parts.limbs)for(const mesh of r.parts.meshes){
 const relevant=new Set([l.hand,...l.fingers.map(f=>f.bone)].map(b=>mesh.skeleton.bones.indexOf(b))),j=mesh.geometry.attributes.skinIndex,w=mesh.geometry.attributes.skinWeight,selected=new Set(),p=mesh.geometry.attributes.position;
 if(!j||!w)continue;
 for(let i=0;i<p.count;i++){let total=0;for(let k=0;k<4;k++)if(relevant.has(j.getComponent(i,k)))total+=w.getComponent(i,k);if(total>.75)selected.add(i);}
 if(!selected.size)continue;
 const idx=mesh.geometry.index?.array||Array.from({length:p.count},(_,i)=>i),triangles=[];
 for(let i=0;i<idx.length;i+=3)if(selected.has(idx[i])&&selected.has(idx[i+1])&&selected.has(idx[i+2]))triangles.push([idx[i],idx[i+1],idx[i+2]]);
 samples.push({limb:l,mesh,vertices:[...selected],triangles});
}
const report={scope:'Actual skinned hand vertices, edge midpoints and triangle centroids versus actual grip cylinders',gpuValidation:false,maximumPenetration:0,maximumContactGap:0,cases:[]};
for(const yaw of [0,.7])for(const steer of [-.59,-.4,-.2,0,.2,.4,.59]){
 r.character.rotation.y=r.bike.rotation.y=yaw;r.update({speed:1,heading:yaw,steer,pedalAngle:1.2,windSpeed:0,quality:'low'},1,0);r.group.updateMatrixWorld(true);
 for(const s of samples){
  const anchor=r.parts.grips.find(g=>g.userData.side===s.limb.side),origin=anchor.getWorldPosition(V()),axis=new T.Vector3().fromArray(anchor.userData.axis).applyQuaternion(anchor.getWorldQuaternion(new T.Quaternion())).normalize(),positions=new Map();s.mesh.skeleton.update();
  for(const i of s.vertices)positions.set(i,s.mesh.getVertexPosition(i,V()).applyMatrix4(s.mesh.matrixWorld));
  let minimum=Infinity,count=0;
  function inspect(p){const d=p.clone().sub(origin),along=d.dot(axis);if(Math.abs(along)>anchor.userData.halfLength)return;const distance=d.addScaledVector(axis,-along).length()-anchor.userData.radius;minimum=Math.min(minimum,distance);count++;}
  for(const p of positions.values())inspect(p);
  for(const ids of s.triangles){const [a,b,c]=ids.map(i=>positions.get(i));inspect(a.clone().add(b).multiplyScalar(.5));inspect(b.clone().add(c).multiplyScalar(.5));inspect(c.clone().add(a).multiplyScalar(.5));inspect(a.clone().add(b).add(c).multiplyScalar(1/3));}
  report.maximumPenetration=Math.max(report.maximumPenetration,-minimum);report.maximumContactGap=Math.max(report.maximumContactGap,minimum);report.cases.push({yaw,steer,side:s.limb.side,samples:count,nearestSignedDistance:minimum});
 }
}
report.passed=report.maximumPenetration<.006&&report.maximumContactGap<.006;
fs.mkdirSync(path.join(root,'validation-v7'),{recursive:true});fs.writeFileSync(path.join(root,'validation-v7/grip-surface.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));r.dispose();if(!report.passed)process.exitCode=1;
