/** Real supplied Meshy rig/clip contact audit; no renderer or generated mock rig. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {createCharacter,THREE as T,root} from './character-runtime.mjs';

const rider=await createCharacter(),V=(...a)=>new T.Vector3(...a),round=n=>Math.round(n*1e6)/1e6;
const sourceSHA=Object.fromEntries(['src/meshy-character.js','src/rider.js','src/secondary-motion.js','src/assets/hinako-game.glb','src/assets/hinako-tone.jpg'].map(p=>[p,crypto.createHash('sha256').update(fs.readFileSync(path.join(root,p))).digest('hex')]));
const report={asset:'production packed GLB + original 4K + local N1 tone + secondary motion',sourceSHA,triangles:rider.metrics.triangles,bones:rider.metrics.boneCount,clipNames:rider.metrics.clipNames,gaitOffsets:rider.metrics.gaitOffsets,soleVertices:rider.parts.limbs.map(l=>({side:l.side,count:l.soleVertices.length})),ride:{samples:0,maxFootError:0,maxHandError:0,maxIKClamps:0,minKneeSide:Infinity,minFootSide:Infinity},walk:{samples:0,minSoleY:Infinity,maxSoleY:-Infinity,minFootSide:Infinity,maxShoePitch:0,idleDrift:0,nonfinite:0},poses:[]};
function actualContactErrors(){const foot=[],hand=[];for(const l of rider.parts.limbs){const pedal=rider.parts.pedals[l.side===-1?0:1],target=pedal.localToWorld(V(0,.0135,0));foot.push(l.foot.localToWorld(l.footContact.clone()).distanceTo(target));const palmLift=l.side>0?.048:.050+rider.parts.steering.rotation.y*.0085,grip=rider.parts.grips.find(g=>g.userData.side===l.side).localToWorld(V(0,palmLift,0));hand.push(l.hand.localToWorld(l.palmLocal.clone()).distanceTo(grip));}return{foot,hand};}
function actualSoleMinimum(){let min=Infinity;for(const l of rider.parts.limbs)for(const {mesh,index}of l.soleVertices){const p=V().fromBufferAttribute(mesh.geometry.attributes.position,index);mesh.applyBoneTransform(index,p);p.applyMatrix4(mesh.matrixWorld);rider.character.worldToLocal(p);min=Math.min(min,p.y);}return min;}
function recordPose(label){rider.group.updateMatrixWorld(true);const bones={};for(const [name,b]of Object.entries(rider.parts.bones))if(b)bones[name]=rider.character.worldToLocal(b.getWorldPosition(V())).toArray().map(round);report.poses.push({label,bones,metrics:structuredClone(rider.getDiagnostics())});}
let time=0;
for(const yaw of [0,.93,-2.2])for(const steer of [-.59,-.32,0,.32,.59])for(let i=0;i<32;i++){
 const a=i/32*Math.PI*2;time+=1/60;
 rider.character.position.set(3,.1,-7);rider.bike.position.copy(rider.character.position);
 rider.character.rotation.set(.035,yaw,-.075,'YXZ');rider.bike.rotation.copy(rider.character.rotation);
 rider.group.updateMatrixWorld(true);rider.update({speed:3.2,pedalAngle:a,wheelSpin:a*3,steer,pedaling:true,windSpeed:1.4,windDirection:.4,heading:yaw,quality:'high'},1/60,time);
 const errors=actualContactErrors();report.ride.samples++;report.ride.maxFootError=Math.max(report.ride.maxFootError,...errors.foot);if(Math.max(...errors.hand)>report.ride.maxHandError){report.ride.maxHandError=Math.max(...errors.hand);report.ride.worstHandCase={yaw,steer,phase:a};}report.ride.maxIKClamps=Math.max(report.ride.maxIKClamps,rider.metrics.ikClamps);
 for(const l of rider.parts.limbs){report.ride.minKneeSide=Math.min(report.ride.minKneeSide,rider.character.worldToLocal(l.lower.getWorldPosition(V())).x*l.side);report.ride.minFootSide=Math.min(report.ride.minFootSide,rider.character.worldToLocal(l.foot.getWorldPosition(V())).x*l.side);}
}
rider.character.position.set(0,0,0);rider.bike.position.set(0,0,0);rider.character.rotation.set(0,0,0);rider.bike.rotation.set(0,0,0);
for(const phase of [0,Math.PI*.5,Math.PI,Math.PI*1.5]){rider.update({speed:3,pedalAngle:phase,wheelSpin:0,steer:0,pedaling:true,windSpeed:0,windDirection:0,heading:0,quality:'high'},1/30,time+=1/30);recordPose('ride phase '+round(phase));}
const parked=rider.bike.matrix.clone();rider.setMode('walk');let idleAnchors=null;
for(let i=0;i<420;i++){
 const speed=i<60?0:i<240?1.25:i<360?3:0;time+=1/60;rider.character.position.z+=speed/60;rider.character.updateMatrixWorld(true);
 rider.updateWalk({speed,heading:0,windSpeed:0,windDirection:0,quality:'high'},1/60,time);
 if(i>30){const min=actualSoleMinimum();report.walk.minSoleY=Math.min(report.walk.minSoleY,min);report.walk.maxSoleY=Math.max(report.walk.maxSoleY,min);report.walk.samples++;for(const b of Object.values(rider.parts.bones))if(b&&!b.matrixWorld.elements.every(Number.isFinite))report.walk.nonfinite++;
 for(const l of rider.parts.limbs){const p=rider.character.worldToLocal(l.foot.getWorldPosition(V()));report.walk.minFootSide=Math.min(report.walk.minFootSide,p.x*l.side);const axis=l.foot.localToWorld(l.soleEnds[1].clone()).sub(l.foot.localToWorld(l.soleEnds[0].clone()));report.walk.maxShoePitch=Math.max(report.walk.maxShoePitch,Math.abs(Math.atan2(axis.y,Math.hypot(axis.x,axis.z))));}
 if(i>=405){const soles=rider.parts.limbs.map(l=>l.foot.localToWorld(l.footContact.clone()));if(!idleAnchors)idleAnchors=soles;else for(let j=0;j<soles.length;j++)report.walk.idleDrift=Math.max(report.walk.idleDrift,soles[j].distanceTo(idleAnchors[j]));}}
 if([59,120,210,300,419].includes(i))recordPose('walk frame '+i+' speed '+speed);
}
report.parkedBikeUnchanged=rider.bike.matrix.equals(parked);report.ride.maxFootError=round(report.ride.maxFootError);report.ride.maxHandError=round(report.ride.maxHandError);report.ride.minKneeSide=round(report.ride.minKneeSide);report.ride.minFootSide=round(report.ride.minFootSide);report.walk.minSoleY=round(report.walk.minSoleY);report.walk.maxSoleY=round(report.walk.maxSoleY);
report.pass=report.ride.maxFootError<.002&&report.ride.maxHandError<.003&&report.ride.maxIKClamps===0&&report.ride.minKneeSide>0&&report.ride.minFootSide>0&&report.walk.nonfinite===0&&report.walk.minSoleY>-.003&&report.walk.maxSoleY<.003&&report.walk.maxShoePitch<.31&&report.walk.idleDrift<.002&&report.parkedBikeUnchanged;
const output=process.argv[2]||path.join(root,'validation-v7/contact-audit.json');fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(report,null,2));console.log(JSON.stringify({...report,poses:report.poses.map(p=>({label:p.label,bones:{hips:p.bones.hips,head:p.bones.head,leftLeg:p.bones.leftLeg,rightLeg:p.bones.rightLeg},footErrors:p.metrics.footErrors,handErrors:p.metrics.handErrors}))},null,2));
if(!report.pass)process.exitCode=1;
