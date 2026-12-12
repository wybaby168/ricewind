/** Arm-specific QA on the production body and rig. This does not judge faces. */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {THREE as T,loadGLTF,loadImage,root} from './character-runtime.mjs';
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),Q=()=>new T.Quaternion();
const sourceArg=process.argv.indexOf('--character'),characterPath=sourceArg>=0?process.argv[sourceArg+1]:path.join(root,'src/meshy-character.js');
const outputArg=process.argv.indexOf('--output'),output=outputArg>=0?process.argv[outputArg+1]:path.join(root,'validation-v7/arm-posture.json');
const onlyArg=process.argv.indexOf('--only'),only=onlyArg>=0?process.argv[onlyArg+1]:null;
async function makeCharacter(){
 for(const name of ['meshy-appearance.js','secondary-motion.js','rider.js'])vm.runInThisContext(fs.readFileSync(path.join(root,'src',name),'utf8'),{filename:name});
 vm.runInThisContext(fs.readFileSync(characterPath,'utf8'),{filename:characterPath});
 // No facial components participate in shoulder/elbow/wrist measurements.
 window.createHinakoFacialRig=undefined;
 const rig=await loadGLTF(path.join(root,'src/assets/hinako-game.glb'));
 const toneTexture=new T.Texture(await loadImage(path.join(root,'src/assets/hinako-tone.jpg')));toneTexture.colorSpace=T.SRGBColorSpace;toneTexture.flipY=false;
 const clip=name=>({animations:rig.animations.filter(c=>c.name===name||c.name.startsWith(name+'_'))});
 return window.createRider(T,{meshy:{rig,walk:clip('walk'),run:clip('run'),idle:clip('idle'),toneTexture}});
}
const local=(r,b)=>r.character.worldToLocal(b.getWorldPosition(V()));
function radius(points,axis){
 const centre=points.reduce((s,p)=>s.add(p),V()).multiplyScalar(1/points.length);
 return Math.sqrt(points.reduce((sum,p)=>{const d=p.clone().sub(centre);return sum+d.lengthSq()-d.dot(axis)**2;},0)/points.length);
}
function rings(r){
 const samples=[];
 for(const mesh of r.parts.meshes){
  const p=mesh.geometry.attributes.position,weights=mesh.geometry.attributes.skinWeight,ids=mesh.geometry.attributes.skinIndex;
  for(const limb of r.parts.limbs){
   const armBones=[limb.arm,limb.forearm,limb.hand],indices=armBones.map(b=>mesh.skeleton.bones.indexOf(b));
   const origin=V().setFromMatrixPosition(mesh.skeleton.boneInverses[indices[1]].clone().invert()).applyMatrix4(mesh.matrixWorld);
   const end=V().setFromMatrixPosition(mesh.skeleton.boneInverses[indices[2]].clone().invert()).applyMatrix4(mesh.matrixWorld),axis=end.clone().sub(origin),length=axis.length();axis.normalize();
   for(const fraction of [.3,.65,.9]){
    const selected=[],bind=[];
    for(let i=0;i<p.count;i++){
     let w=0;for(let j=0;j<4;j++)if(indices.includes(ids.getComponent(i,j)))w+=weights.getComponent(i,j);
     if(w<.75)continue;
     const point=V().fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld),d=point.clone().sub(origin),along=d.dot(axis);
     if(Math.abs(along-fraction*length)<.012&&d.clone().addScaledVector(axis,-along).length()<.055){selected.push(i);bind.push(point);}
    }
    if(selected.length>=6)samples.push({mesh,limb,fraction,indices:selected,restRadius:radius(bind,axis)});
   }
  }
 }
 return samples;
}
function surfaceRatio(r,samples){
 let minimum=Infinity,maximum=0;
 for(const s of samples){
  const axis=s.limb.hand.getWorldPosition(V()).sub(s.limb.forearm.getWorldPosition(V())).normalize();
  const points=s.indices.map(i=>s.mesh.getVertexPosition(i,V()).applyMatrix4(s.mesh.matrixWorld));
  const ratio=radius(points,axis)/s.restRadius;minimum=Math.min(minimum,ratio);maximum=Math.max(maximum,ratio);
 }
 return{minimum,maximum};
}
const report={scope:'Production Meshy arms: posture, motion continuity, forearm cross-sections and handlebar contact',gpuValidation:false,faceValidation:false,cases:[]};
const cases=[
 {name:'standing',speed:0,seconds:4,yaw:0},
 {name:'walking',speed:1.2,seconds:4,yaw:.83},
 {name:'slow-walking',speed:.5,seconds:4,yaw:-1.1},
 {name:'running',speed:2.65,seconds:4,yaw:-.73},
 {name:'hair-tuck',speed:0,seconds:23,yaw:.2},
 {name:'riding',speed:3,seconds:8,yaw:.52,ride:true}
];
for(const c of cases){
 if(only&&c.name!==only)continue;
 const r=await makeCharacter(),samples=rings(r),previous=new Map(),entry={...c,samples:0,crossSections:samples.length,maxElbowOutward:0,maxWristOutward:0,minElbowFlexion:180,maxElbowFlexion:0,maxWristBend:0,maxFrameRotation:0,minSurfaceRadiusRatio:Infinity,maxSurfaceRadiusRatio:0,maxHandContactError:0,finite:true};
 r.character.rotation.y=r.bike.rotation.y=c.yaw;
 for(let f=0;f<Math.ceil(c.seconds*60);f++){
  const time=f/60,state={speed:c.speed,heading:c.yaw,steer:c.ride?.59*Math.sin(time*.9):0,pedalAngle:time*3,wheelSpin:time*8,pedaling:!!c.ride,windSpeed:0,quality:'low'};
  if(!c.ride){r.character.position.x+=Math.sin(c.yaw)*c.speed/60;r.character.position.z+=Math.cos(c.yaw)*c.speed/60;r.updateWalk(state,1/60,time);}else r.update(state,1/60,time);
  if(f<60)continue;
  entry.samples++;
  for(const l of r.parts.limbs){
   const shoulder=local(r,l.arm),elbow=local(r,l.forearm),wrist=local(r,l.hand),upper=elbow.clone().sub(shoulder),fore=wrist.clone().sub(elbow);
   const flexion=T.MathUtils.radToDeg(upper.angleTo(fore)),fingers=l.handForwardLocal.clone().applyQuaternion(r.character.getWorldQuaternion(Q()).invert().multiply(l.hand.getWorldQuaternion(Q())));
   entry.maxElbowOutward=Math.max(entry.maxElbowOutward,(elbow.x-shoulder.x)*l.side);entry.maxWristOutward=Math.max(entry.maxWristOutward,(wrist.x-shoulder.x)*l.side);
   entry.minElbowFlexion=Math.min(entry.minElbowFlexion,flexion);entry.maxElbowFlexion=Math.max(entry.maxElbowFlexion,flexion);entry.maxWristBend=Math.max(entry.maxWristBend,T.MathUtils.radToDeg(fingers.angleTo(fore)));
   for(const b of [l.arm,l.forearm,l.hand]){const q=b.getWorldQuaternion(Q());if(previous.has(b)){const change=T.MathUtils.radToDeg(previous.get(b).angleTo(q));if(change>entry.maxFrameRotation){entry.maxFrameRotation=change;entry.maxRotationAt={time,bone:b.name};}}previous.set(b,q);entry.finite&&=q.toArray().every(Number.isFinite)&&b.getWorldPosition(V()).toArray().every(Number.isFinite);}
  }
  if(f%6===0){const ratio=surfaceRatio(r,samples);entry.minSurfaceRadiusRatio=Math.min(entry.minSurfaceRadiusRatio,ratio.minimum);entry.maxSurfaceRadiusRatio=Math.max(entry.maxSurfaceRadiusRatio,ratio.maximum);}
  for(const contact of r.metrics.handErrors)entry.maxHandContactError=Math.max(entry.maxHandContactError,contact.error);
 }
 const quiet=c.name==='standing',ordinary=c.name.includes('walking')||quiet;
 entry.passed=entry.finite&&entry.maxFrameRotation<12&&entry.minSurfaceRadiusRatio>.65&&entry.maxSurfaceRadiusRatio<1.5&&entry.maxWristBend<42&&(!ordinary||(entry.maxElbowOutward<.035&&entry.maxWristOutward<.065&&entry.minElbowFlexion>5&&entry.maxElbowFlexion<30&&entry.maxWristBend<35))&&(c.name!=='hair-tuck'||entry.maxElbowFlexion<150)&&(!c.ride||entry.maxHandContactError<.002);
 report.cases.push(entry);r.dispose();
}
report.sourceSHA256=createHash('sha256').update(fs.readFileSync(characterPath)).digest('hex');report.passed=report.cases.every(c=>c.passed);
fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));if(!report.passed)process.exitCode=1;
