/** Motion acceptance on the production Meshy rig, with actual foot contacts. */
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createCharacter,THREE as T,root} from './character-runtime.mjs';
const V=()=>new T.Vector3(),report={gpuValidation:false,scope:'Quiet standing, infrequent hair tuck, restrained stride and surface-contact events',idle:{seconds:27,footDrift:0,gestureEntries:0,maxHairWeight:0,actions:[],hairWristMaximumY:0,headTurn:0},gaits:[]};
const position=(r,o)=>r.character.worldToLocal(o.getWorldPosition(V()));
{
 const r=await createCharacter(),states=new Set();let anchors=null,lastAction='',baseHead=null;
 for(let frame=0;frame<810;frame++){
  const time=frame/30;r.updateWalk({speed:0,heading:0,windSpeed:0,quality:'low'},1/30,time);
  if(frame<32)continue;
  const m=r.metrics,feet=r.parts.limbs.map(l=>l.foot.localToWorld(l.footContact.clone()));
  if(!anchors)anchors=feet.map(p=>p.clone());
  for(let i=0;i<feet.length;i++)report.idle.footDrift=Math.max(report.idle.footDrift,feet[i].distanceTo(anchors[i]));
  if(!baseHead)baseHead=r.parts.bones.head.getWorldQuaternion(new T.Quaternion());
  report.idle.headTurn=Math.max(report.idle.headTurn,r.parts.bones.head.getWorldQuaternion(new T.Quaternion()).angleTo(baseHead));
  if(m.idleAction==='hair-tuck'&&lastAction!=='hair-tuck')report.idle.gestureEntries++;
  if(m.hairGestureWeight>.8)report.idle.hairWristMaximumY=Math.max(report.idle.hairWristMaximumY,position(r,r.parts.bones.leftHand).y);
  report.idle.maxHairWeight=Math.max(report.idle.maxHairWeight,m.hairGestureWeight);states.add(m.idleAction);lastAction=m.idleAction;
 }
 report.idle.actions=[...states];report.idle.passed=report.idle.footDrift<.001&&report.idle.gestureEntries===1&&report.idle.maxHairWeight>.95&&report.idle.headTurn<.19&&report.idle.actions.includes('looking');r.dispose();
}
for(const [name,speed,clearanceLimit,armSpanLimit]of [['walk',1.2,.047,.17],['run',2.65,.115,.30]]){
 const r=await createCharacter(),yaw=.47,s={name,speed,seconds:8,footsteps:0,maxClearance:0,minSide:Infinity,minFeetSeparation:Infinity,maxArmSpan:0,footContactsFinite:true};
 r.character.rotation.y=yaw;r.bike.rotation.y=yaw;const armMin={left:Infinity,right:Infinity},armMax={left:-Infinity,right:-Infinity};
 for(let frame=0;frame<480;frame++){
  const dt=1/60;r.character.position.x+=Math.sin(yaw)*speed*dt;r.character.position.z+=Math.cos(yaw)*speed*dt;r.updateWalk({speed,heading:yaw,windSpeed:0,quality:'low'},dt,frame*dt);
  if(frame<45)continue;
  const feet=r.parts.limbs.map(l=>position(r,l.foot));s.minFeetSeparation=Math.min(s.minFeetSeparation,Math.abs(feet[0].x-feet[1].x));
  for(const l of r.parts.limbs){const foot=position(r,l.foot),wrist=position(r,l.hand),hip=position(r,r.parts.bones.hips);s.minSide=Math.min(s.minSide,foot.x*l.side);armMin[l.sideName]=Math.min(armMin[l.sideName],wrist.z-hip.z);armMax[l.sideName]=Math.max(armMax[l.sideName],wrist.z-hip.z);}
  for(const contact of r.metrics.footContacts){s.maxClearance=Math.max(s.maxClearance,contact.height);s.footContactsFinite&&=Number.isFinite(contact.height)&&contact.height>-.003;}
 }
 s.footsteps=r.metrics.footstepSerial;s.maxArmSpan=Math.max(...['left','right'].map(side=>armMax[side]-armMin[side]));s.passed=s.footContactsFinite&&s.maxClearance<clearanceLimit&&s.minSide>.045&&s.minFeetSeparation>.09&&s.maxArmSpan<armSpanLimit&&s.footsteps>=16&&s.footsteps<=35;report.gaits.push(s);r.dispose();
}
report.sourceSHA256=createHash('sha256').update(fs.readFileSync(path.join(root,'src/meshy-character.js'))).digest('hex');report.passed=report.idle.passed&&report.gaits.every(g=>g.passed);
const out=path.join(root,'validation-v6/natural-motion.json');fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));if(!report.passed)process.exitCode=1;
