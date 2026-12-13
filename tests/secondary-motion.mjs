// Production Meshy GLB + real animation adapter; CPU garment and wind audit.
// This is a geometric check, not a WebGL screenshot or a frame-rate benchmark.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import {THREE as T,createCharacter,root} from './character-runtime.mjs';

const out=process.argv[2]||path.join(root,'validation-v5/secondary');
fs.mkdirSync(out,{recursive:true});
const rider=await createCharacter(),effect=rider.parts.secondary,V=()=>new T.Vector3();
const report={actualProductionAsset:true,actualGLTFLoader:true,actualAdapter:true,graphicsValidation:false,method:'bounded CPU garment drape and wind; shared colour/shadow geometry',poses:[],gaits:[],faceMaxDelta:0,crownMaxDelta:0,uvSeamMaxDelta:0,nonfinite:0,handVerticesMoved:0,maxWindMetres:0};
const inverse=new T.Matrix4(),p=V(),a=V(),b=V(),d=V();let time=0;
// Hair, face and props can share the skinning controller without containing
// any garment vertices. Never interpret them as an empty dress in the ray test.
const garmentRecords=effect.records.filter(record=>record.skirt.length>0);
assert(garmentRecords.length>0,'at least one simulated garment is required');
const cloth=garmentRecords.map(record=>{const indices=record.geometry.index.array,faces=[];for(let i=0;i<indices.length;i+=3)if([indices[i],indices[i+1],indices[i+2]].every(v=>record.regions[v]>.35))faces.push(indices[i],indices[i+1],indices[i+2]);return{record,faces,positions:new Float32Array(record.base.length)};});
const ray=new T.Ray(),ta=V(),tb=V(),tc=V(),hit=V();
function point(bone){return bone.getWorldPosition(V()).applyMatrix4(inverse);}
function checkPose(summary){
 inverse.copy(rider.character.matrixWorld).invert();
 const capsules=['left','right'].map(side=>({a:point(rider.parts.bones[side+'UpLeg']),b:point(rider.parts.bones[side+'Leg'])}));
 for(const record of effect.records){
  const position=record.geometry.attributes.position,values=position.array,normals=record.geometry.attributes.normal.array;
  for(let k=0;k<values.length;k++)if(!Number.isFinite(values[k])||!Number.isFinite(normals[k]))report.nonfinite++;
  for(const i of record.skirt){
   if(record.progress[i]<.58)continue;
   record.mesh.applyBoneTransform(i,p.fromBufferAttribute(position,i));p.applyMatrix4(record.mesh.matrixWorld).applyMatrix4(inverse);
   let penetration=0;
   for(const capsule of capsules){a.copy(capsule.a);d.copy(capsule.b).sub(a);const t=T.MathUtils.clamp(p.clone().sub(a).dot(d)/Math.max(1e-9,d.lengthSq()),0,1);a.addScaledVector(d,t);penetration=Math.max(penetration,(summary.radius??.119)-p.distanceTo(a));}
   summary.maxCapsulePenetration=Math.max(summary.maxCapsulePenetration,penetration);
   if(penetration>.003)summary.verticesInside3mm++;
   summary.verticesChecked++;
  }
 }
 summary.samples++;
}
function checkActualClothCoverage(summary){
 inverse.copy(rider.character.matrixWorld).invert();
 for(const entry of cloth){const {record,faces,positions}=entry,attribute=record.geometry.attributes.position;for(const i of record.skirt){record.mesh.applyBoneTransform(i,p.fromBufferAttribute(attribute,i));p.applyMatrix4(record.mesh.matrixWorld).applyMatrix4(inverse).toArray(positions,i*3);}
 const waist=record.waistGeometry.clone().applyMatrix4(record.hipsToActor);
 for(const side of ['left','right']){const upper=point(rider.parts.bones[side+'UpLeg']),lower=point(rider.parts.bones[side+'Leg']);for(const fraction of [.25,.40]){
  const center=upper.clone().lerp(lower,fraction);ray.origin.set(waist.x,center.y,waist.z);ray.direction.copy(center).sub(ray.origin);const distance=ray.direction.length();if(distance<1e-5)continue;ray.direction.divideScalar(distance);let farthest=0;
  for(let j=0;j<faces.length;j+=3){ta.fromArray(positions,faces[j]*3);tb.fromArray(positions,faces[j+1]*3);tc.fromArray(positions,faces[j+2]*3);if(center.y<Math.min(ta.y,tb.y,tc.y)||center.y>Math.max(ta.y,tb.y,tc.y))continue;if(ray.intersectTriangle(ta,tb,tc,false,hit))farthest=Math.max(farthest,hit.sub(ray.origin).dot(ray.direction));}
  const shortfall=distance+summary.radius-farthest;summary.coverageRays++;summary.maxCoverageShortfall=Math.max(summary.maxCoverageShortfall,shortfall);if(shortfall>.012){summary.coverageFailures++;if(summary.failures.length<12)summary.failures.push({phase:rider.metrics.walkPhase,side,fraction,required:distance+summary.radius,clothHit:farthest});}
 }}
 }
}
// Isolate secondary motion from the independent blink and speech rig.
// Observe protected skin on both sides of each wind update. Comparing
// against the bind pose would count an intentional blink as wind.
const snapshots=effect.records.map(r=>({
  record:r,
  ids:Array.from(r.protectedSet,(v,i)=>v?i:-1).filter(i=>i>=0),
  xyz:new Float32Array(r.base.length)
})).filter(s=>s.ids.length);
const simulate=effect.update;
report.protectedVertexCount=snapshots.reduce((n,s)=>n+s.ids.length,0);
report.windObservations=0;
assert(report.protectedVertexCount>0);
effect.update=function(...args){
 for(const s of snapshots)s.xyz.set(s.record.geometry.attributes.position.array);
 const result=simulate.apply(this,args);
 for(const {record,ids,xyz} of snapshots){
  const a=record.geometry.attributes.position.array;
  for(const i of ids){
   const j=i*3;
   report.faceMaxDelta=Math.max(report.faceMaxDelta,Math.hypot(a[j]-xyz[j],a[j+1]-xyz[j+1],a[j+2]-xyz[j+2]));
  }
 }
 report.windObservations++;
 return result;
};
function commonChecks(){
 for(const r of effect.records){const a=r.geometry.attributes.position.array;for(let i=0;i<a.length/3;i++){const j=i*3,delta=Math.hypot(a[j]-r.base[j],a[j+1]-r.base[j+1],a[j+2]-r.base[j+2]);if(r.canonical[j+1]>.93)report.crownMaxDelta=Math.max(report.crownMaxDelta,delta);}
 for(const ids of r.weld)for(const i of ids.slice(1)){const j=ids[0]*3,k=i*3;report.uvSeamMaxDelta=Math.max(report.uvSeamMaxDelta,Math.hypot((a[j]-r.base[j])-(a[k]-r.base[k]),(a[j+1]-r.base[j+1])-(a[k+1]-r.base[k+1]),(a[j+2]-r.base[j+2])-(a[k+2]-r.base[k+2])));}}
}
const begin=performance.now();
for(const [quality,phases] of [['high',32],['low',16]]){
 const summary={quality,samples:0,verticesChecked:0,verticesInside3mm:0,maxCapsulePenetration:0};
 for(const yaw of [0,.93,-2.2])for(const steer of [-.32,0,.32])for(let i=0;i<phases;i++){
  rider.character.position.set(3,.1,-7);rider.bike.position.copy(rider.character.position);rider.character.rotation.set(.035,yaw,-.075,'YXZ');rider.bike.rotation.copy(rider.character.rotation);rider.group.updateMatrixWorld(true);
  const phase=i/phases*Math.PI*2;time+=1/60;rider.update({speed:3.2,pedalAngle:phase,wheelSpin:phase*3,steer,pedaling:true,windSpeed:4.5,windDirection:.4,heading:yaw,quality},1/60,time);
  checkPose(summary);commonChecks();
 }
 report.poses.push(summary);
}
rider.character.position.set(0,0,0);rider.bike.position.set(0,0,0);rider.character.rotation.set(0,0,0);rider.bike.rotation.set(0,0,0);rider.group.updateMatrixWorld(true);
for(const [name,speed,radius] of [['walk',1.2,.108956],['run',2.65,.119]]){
 const summary={name,speed,radius,quality:'high',samples:0,verticesChecked:0,verticesInside3mm:0,maxCapsulePenetration:0,coverageRays:0,coverageFailures:0,maxCoverageShortfall:0,failures:[]};
 for(let i=0;i<180;i++){time+=1/60;rider.character.position.z+=speed/60;rider.updateWalk({speed,heading:0,windDirection:.8,windSpeed:3,quality:'high'},1/60,time);if(i>=60){checkPose(summary);checkActualClothCoverage(summary);commonChecks();}}
 report.gaits.push(summary);
}
for(let i=0;i<180;i++){time+=1/60;const speed=i<60?1.2:i<120?2.65:0;rider.character.position.z+=speed/60;rider.updateWalk({speed,heading:0,windDirection:.8,windSpeed:i<120?3:20,quality:'high'},1/60,time);commonChecks();}
report.cpuElapsedMs=performance.now()-begin;report.metrics=structuredClone(effect.metrics);report.maxWindMetres=effect.metrics.maxWindMetres;
for(const r of effect.records){const ids=r.originalGeometry.attributes.skinIndex,weights=r.originalGeometry.attributes.skinWeight;if(!ids||!weights)continue;const arm=new Set(r.mesh.skeleton.bones.map((bone,i)=>/arm|hand|finger|thumb|index|middle|ring|pinky/i.test(bone.name)?i:-1));for(let i=0;i<ids.count;i++){let weight=0;for(let k=0;k<4;k++)if(arm.has(ids.array[i*4+k]))weight+=weights.array[i*4+k];if(weight>.045&&r.canonical[i*3+1]<.3&&r.weights[i*3+1]>.001)report.handVerticesMoved++;}}
report.sourceSHA256=Object.fromEntries(['src/secondary-motion.js','src/meshy-character.js','src/assets/hinako-game.glb'].map(file=>[file,crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex')]));
report.pass=report.windObservations>0&&report.nonfinite===0&&report.faceMaxDelta<1e-6&&report.crownMaxDelta<1e-6&&report.uvSeamMaxDelta<.00008&&report.handVerticesMoved===0&&report.maxWindMetres<.032&&[...report.poses,...report.gaits].every(p=>p.verticesInside3mm===0&&p.maxCapsulePenetration<.003)&&report.gaits.every(g=>g.coverageFailures===0);
fs.writeFileSync(path.join(out,'secondary-motion-audit.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
rider.dispose();
assert(report.pass,'Secondary motion constraints failed; see the saved report.');
