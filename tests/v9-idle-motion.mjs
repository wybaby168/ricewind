/** V9 idle-body audit on actual production bones and skinned soles.
 * This checks continuity and planted feet, not browser frame rate or appearance.
 */
import fs from 'node:fs';import path from 'node:path';import vm from 'node:vm';import crypto from 'node:crypto';
import {THREE as T,loadGLTF,loadImage,root} from './character-runtime.mjs';
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),Q=()=>new T.Quaternion(),round=(x,n=5)=>+x.toFixed(n),mm=x=>round(x*1000,4);
for(const file of ['meshy-appearance.js','secondary-motion.js','meshy-character.js','rider.js'])vm.runInThisContext(fs.readFileSync(path.join(root,'src',file),'utf8'),{filename:file});
window.createHinakoFacialRig=undefined;window.graftHinakoMeshyHead=undefined;
async function make(){const rig=await loadGLTF(path.join(root,'src/assets/hinako-game.glb')),toneTexture=new T.Texture(await loadImage(path.join(root,'src/assets/hinako-tone.jpg')));toneTexture.colorSpace=T.SRGBColorSpace;toneTexture.flipY=false;const clip=n=>({animations:rig.animations.filter(a=>a.name===n||a.name.startsWith(n+'_'))});return window.createRider(T,{meshy:{rig,toneTexture,walk:clip('walk'),run:clip('run'),idle:clip('idle')}});}
const local=(r,b)=>r.character.worldToLocal(b.getWorldPosition(V()));
const report={version:9,sourceSHA256:crypto.createHash('sha256').update(fs.readFileSync(path.join(root,'src/meshy-character.js'))).digest('hex'),scope:'Production skeleton and skinned soles: idle body motion, foot contact, arm bounds, frame-rate consistency and interaction blending. Face and hair meshes do not determine these measurements.',browserOrFPSValidation:false,idle:[],transitions:null,checks:[]};
const range=(samples,key,axis)=>Math.max(...samples.map(s=>s[key][axis]))-Math.min(...samples.map(s=>s[key][axis]));
for(const fps of [30,60,120]){
 const r=await make(),samples=[],turns=[],actions=new Set(),quietArms=[],initialFeet=[];let previous=null,maxFootDrift=0,maxHipStep=0,maxShoulderStep=0,maxSolePenetration=0,maxRotationRate=0,previousHead=null,hairEntries=0,lastAction='';
 for(let f=0;f<=34*fps;f++){
  const t=f/fps;r.updateWalk({speed:0,heading:0,windSpeed:0,quality:'low'},1/fps,t);if(f<fps)continue;
  const hips=local(r,r.parts.bones.hips),chest=local(r,r.parts.bones.spine2),shoulders=r.parts.limbs.map(l=>local(r,l.arm)),head=r.parts.bones.head.getWorldQuaternion(Q()),feet=r.parts.limbs.map(l=>l.foot.localToWorld(l.footContact.clone()));
  if(!initialFeet.length)initialFeet.push(...feet.map(p=>p.clone()));feet.forEach((p,i)=>maxFootDrift=Math.max(maxFootDrift,p.distanceTo(initialFeet[i])));
  if(previous){maxHipStep=Math.max(maxHipStep,hips.distanceTo(previous.hips));shoulders.forEach((p,i)=>maxShoulderStep=Math.max(maxShoulderStep,p.distanceTo(previous.shoulders[i])));maxRotationRate=Math.max(maxRotationRate,T.MathUtils.radToDeg(head.angleTo(previousHead))*fps);}
  previous={hips,shoulders};previousHead=head;
  actions.add(r.metrics.idleAction);turns.push(r.metrics.headTurnDegrees);if(r.metrics.idleAction==='hair-tuck'&&lastAction!=='hair-tuck')hairEntries++;lastAction=r.metrics.idleAction;
  if(r.metrics.hairGestureWeight<.001){for(const l of r.parts.limbs){const a=local(r,l.arm),b=local(r,l.forearm),c=local(r,l.hand);quietArms.push({elbowOutward:(b.x-a.x)*l.side,wristOutward:(c.x-a.x)*l.side,elbowBend:T.MathUtils.radToDeg(b.clone().sub(a).angleTo(c.clone().sub(b)))});}}
  if(f%Math.round(fps/2)===0){
   const soleMins=r.parts.limbs.map(l=>Math.min(...l.soleVertices.map(({mesh,index})=>r.character.worldToLocal(mesh.getVertexPosition(index,V()).applyMatrix4(mesh.matrixWorld)).y)));maxSolePenetration=Math.max(maxSolePenetration,-Math.min(...soleMins));
   samples.push({t,hips:hips.toArray(),chestRelativeToHips:chest.clone().sub(hips).toArray(),shoulder:shoulders[0].toArray(),bodyWeight:r.metrics.idleBodyWeight,breath:r.metrics.idleBreath,headTurn:r.metrics.headTurnDegrees,action:r.metrics.idleAction,soleMins});
  }
 }
 const m={fps,sampledSeconds:34,maxFootDriftMm:mm(maxFootDrift),maxSolePenetrationMm:mm(maxSolePenetration),hipLateralRangeMm:mm(range(samples,'hips',0)),hipVerticalRangeMm:mm(range(samples,'hips',1)),chestRelativeForwardRangeMm:mm(range(samples,'chestRelativeToHips',2)),shoulderVerticalRangeMm:mm(range(samples,'shoulder',1)),maxHipFrameStepMm:mm(maxHipStep),maxShoulderFrameStepMm:mm(maxShoulderStep),maxHeadAngularSpeedDegSec:round(maxRotationRate),leftGlanceDegrees:round(Math.max(...turns)),rightGlanceDegrees:round(Math.min(...turns)),hairEntries,actions:[...actions],quietArms:{maxElbowOutwardMm:mm(Math.max(...quietArms.map(p=>p.elbowOutward))),maxWristOutwardMm:mm(Math.max(...quietArms.map(p=>p.wristOutward))),elbowBendDegrees:[round(Math.min(...quietArms.map(p=>p.elbowBend))),round(Math.max(...quietArms.map(p=>p.elbowBend)))]},samples};report.idle.push(m);r.dispose();
}
{
 const r=await make(),samples=[],fps=60;let lastWeight=0,maxWeightStep=0,maxHipStep=0,lastHip=null;
 const caseAt=t=>t<4?{name:'idle',speed:0}:t<5.5?{name:'wave',speed:0,gesture:'wave'}:t<7?{name:'drink',speed:0,gesture:'drink'}:t<9?{name:'idle-again',speed:0}:t<11?{name:'walking',speed:1.2}:t<13?{name:'stopped',speed:0}:{name:'riding',speed:3,ride:true};
 for(let f=0;f<=15*fps;f++){const t=f/fps,c=caseAt(t);if(c.ride)r.update({speed:3,steer:0,pedalAngle:t*3,pedaling:true,windSpeed:0,quality:'low'},1/fps,t);else r.updateWalk({...c,heading:0,windSpeed:0,quality:'low'},1/fps,t);const weight=r.metrics.idleBodyWeight,hip=local(r,r.parts.bones.hips);if(f>fps&&t<13){maxWeightStep=Math.max(maxWeightStep,Math.abs(weight-lastWeight));if(lastHip)maxHipStep=Math.max(maxHipStep,hip.distanceTo(lastHip));}lastWeight=weight;lastHip=hip;if(f%15===0)samples.push({t,mode:c.name,bodyWeight:weight,hip:hip.toArray(),transitioning:r.metrics.transitioning});}
 const settledWeight=mode=>samples.filter(s=>s.mode===mode).at(-1)?.bodyWeight??null;
 report.transitions={maxBodyWeightFrameStep:round(maxWeightStep),maxHipFrameStepMm:mm(maxHipStep),waveSettledWeight:round(settledWeight('wave')),drinkSettledWeight:round(settledWeight('drink')),walkSettledWeight:round(settledWeight('walking')),rideSettledWeight:round(settledWeight('riding')),recoveredIdleWeight:round(settledWeight('idle-again')),samples};r.dispose();
}
let maxMatchedHipDelta=0;const reference=report.idle.find(r=>r.fps===120);for(const r of report.idle.filter(r=>r.fps!==120)){for(const a of r.samples.filter(s=>s.t>=3)){const b=reference.samples.find(s=>s.t===a.t);if(b)maxMatchedHipDelta=Math.max(maxMatchedHipDelta,V(...a.hips).distanceTo(V(...b.hips)));}}
report.frameRateHipDifferenceMm=mm(maxMatchedHipDelta);
report.checks=[
 {name:'idle feet remain planted across 30/60/120 Hz',passed:report.idle.every(r=>r.maxFootDriftMm<.1&&r.maxSolePenetrationMm<.2)},
 {name:'standing body has a subtle 4–12 mm weight transfer',passed:report.idle.every(r=>r.hipLateralRangeMm>4&&r.hipLateralRangeMm<12&&r.hipVerticalRangeMm<2)},
 {name:'breathing moves the actual chest and shoulders',passed:report.idle.every(r=>r.chestRelativeForwardRangeMm>1&&r.chestRelativeForwardRangeMm<10&&r.shoulderVerticalRangeMm>1&&r.shoulderVerticalRangeMm<8)},
 {name:'standing motion is continuous',passed:report.idle.every(r=>r.maxHipFrameStepMm<.3&&r.maxShoulderFrameStepMm<.5)},
 {name:'arms stay relaxed beside the body',passed:report.idle.every(r=>r.quietArms.maxElbowOutwardMm<35&&r.quietArms.maxWristOutwardMm<65&&r.quietArms.elbowBendDegrees[0]>5&&r.quietArms.elbowBendDegrees[1]<30)},
 {name:'visible glances and occasional hair tuck are retained',passed:report.idle.every(r=>r.leftGlanceDegrees>=27&&r.rightGlanceDegrees<=-24&&r.hairEntries===1)},
 {name:'body layer fades out for interaction and locomotion',passed:['waveSettledWeight','drinkSettledWeight','walkSettledWeight','rideSettledWeight'].every(k=>report.transitions[k]<.01)&&report.transitions.recoveredIdleWeight>.99},
 {name:'continuous idle phase agrees at different frame rates',passed:report.frameRateHipDifferenceMm<.05}
];
report.passed=report.checks.every(c=>c.passed);const out=path.join(root,'validation-v9/idle-motion.json');fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({...report,idle:report.idle.map(({samples,...r})=>r),transitions:{...report.transitions,samples:undefined}},null,2));if(!report.passed)process.exitCode=1;
