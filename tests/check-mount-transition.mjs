import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';
import {createCharacter,THREE as T,root} from './character-runtime.mjs';
const r=await createCharacter(),V=()=>new T.Vector3(),Q=()=>new T.Quaternion(),rows=[];
let time=0;
function snapshot(){r.group.updateMatrixWorld(true);return{head:r.getHeadPosition(V()),root:r.parts.visualRoot.getWorldPosition(V()),orientation:r.parts.visualRoot.getWorldQuaternion(Q()),finite:Object.values(r.parts.bones).every(b=>!b||b.matrixWorld.elements.every(Number.isFinite))};}
for(const heading of [0,.9,-2.2]){
 r.setMode('ride');r.character.position.set(3,.18,-4);r.bike.position.copy(r.character.position);r.character.rotation.set(.035,heading,-.06,'YXZ');r.bike.rotation.copy(r.character.rotation);
 const bikeState={speed:0,pedalAngle:.6,wheelSpin:3.7,steer:.21,heading,windSpeed:2.4,windDirection:.8,quality:'high'};
 for(let i=0;i<45;i++)r.update(bikeState,1/60,time+=1/60);
 for(const next of ['walk','ride']){
  const before=snapshot();r.setMode(next);
  if(next==='walk'){r.character.position.set(3-Math.cos(heading)*.86,.18,-4+Math.sin(heading)*.86);r.character.rotation.set(0,heading+.6,0,'YXZ');r.bike.rotation.set(.035,heading,0,'YXZ');}
  else{r.character.position.copy(r.bike.position);r.character.rotation.set(.035,heading,-.06,'YXZ');r.bike.rotation.copy(r.character.rotation);}
  const update=dt=>{time+=dt;if(next==='walk'){r.updateBike(bikeState);r.updateWalk({...bikeState,heading:heading+.6},dt,time);}else r.update(bikeState,dt,time);};
  update(0);const instant=snapshot(),record={heading,mode:next,actualActorTranslation:.86,dt0HeadJump:instant.head.distanceTo(before.head),dt0OriginJump:instant.root.distanceTo(before.root),dt0OrientationJump:instant.orientation.angleTo(before.orientation),maxHeadStep:0,finite:instant.finite,frames:[]};let previous=instant;
  for(let i=0;i<32;i++){update(1/60);const p=snapshot();record.maxHeadStep=Math.max(record.maxHeadStep,p.head.distanceTo(previous.head));record.finite&&=p.finite;if([0,6,12,18,24,31].includes(i))record.frames.push({frame:i+1,visualOrigin:p.root.toArray(),head:p.head.toArray(),transitioning:r.transitioning,rideBlend:r.metrics.rideBlend});previous=p;}
  record.completed=!r.transitioning&&r.parts.visualRoot.position.length()<1e-9&&r.parts.visualRoot.quaternion.angleTo(Q())<1e-8;rows.push(record);
 }
}
r.setMode('walk');r.character.rotation.set(0,0,0);for(let i=0;i<90;i++)r.updateWalk({speed:1.25,heading:0},1/60,time+=1/60);
const frozen=Object.values(r.parts.bones).filter(Boolean).map(b=>({bone:b,quaternion:b.quaternion.clone(),position:b.position.clone()}));r.updateWalk({speed:1.25,heading:0},0,time);
const sameTimestamp={maxBoneAngle:Math.max(...frozen.map(p=>p.quaternion.clone().normalize().angleTo(p.bone.quaternion.clone().normalize()))),maxBonePosition:Math.max(...frozen.map(p=>p.position.distanceTo(p.bone.position)))};
const report={sourceSHA:crypto.createHash('sha256').update(fs.readFileSync(path.join(root,'src/meshy-character.js'))).digest('hex'),contract:'main.syncAvatar ordering: setMode; actor/root transform change; update(0); 60 Hz updates',transitionSeconds:.42,sameTimestamp,cases:rows,pass:sameTimestamp.maxBoneAngle<1e-5&&sameTimestamp.maxBonePosition<1e-5&&rows.every(r=>r.finite&&r.completed&&r.dt0HeadJump<1e-5&&r.dt0OriginJump<1e-5&&r.dt0OrientationJump<1e-5&&r.maxHeadStep<.10)};
fs.writeFileSync(path.join(root,'validation-v5/mount-transition-audit.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));if(!report.pass)process.exitCode=1;
