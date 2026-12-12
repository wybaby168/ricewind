// A UI/state synchronization with dt=0 must never change an unchanged pose.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createCharacter,root} from './character-runtime.mjs';
const report={scope:'Repeated zero-time production adapter updates',gpuValidation:false,cases:[]};
for(const mode of ['ride','idle','walk','run']){
 const rider=await createCharacter(),speed=mode==='walk'?1.2:mode==='run'?2.65:mode==='ride'?3:0;
 const state={speed,heading:.93,steer:.4,pedalAngle:1.4,wheelSpin:2,pedaling:mode==='ride',windSpeed:2.4,windDirection:.8,quality:'high'};
 rider.character.rotation.y=rider.bike.rotation.y=state.heading;
 const update=(dt,time)=>mode==='ride'?rider.update(state,dt,time):rider.updateWalk(state,dt,time);
 for(let f=0;f<120;f++){if(mode!=='ride'){rider.character.position.x+=Math.sin(state.heading)*speed/60;rider.character.position.z+=Math.cos(state.heading)*speed/60;}update(1/60,f/60);}
 const bones=[];rider.character.traverse(o=>{if(o.isBone)bones.push(o);});rider.group.updateMatrixWorld(true);
 const before=bones.map(b=>b.matrixWorld.elements.slice()),head=rider.getHeadPosition().clone();
 let maximum=0,finite=true;
 for(let f=0;f<20;f++){
  update(0,119/60);rider.group.updateMatrixWorld(true);
  bones.forEach((b,i)=>b.matrixWorld.elements.forEach((v,j)=>{finite&&=Number.isFinite(v);maximum=Math.max(maximum,Math.abs(v-before[i][j]));}));
 }
 const headDisplacement=rider.getHeadPosition().distanceTo(head);report.cases.push({mode,repeats:20,bones:bones.length,maxMatrixDelta:maximum,headDisplacement,finite,passed:finite&&maximum<1e-7&&headDisplacement<1e-7});rider.dispose();
}
report.sourceSHA=Object.fromEntries(['src/meshy-character.js','src/secondary-motion.js','src/assets/hinako-game.glb'].map(name=>[name,createHash('sha256').update(fs.readFileSync(path.join(root,name))).digest('hex')]));
report.passed=report.cases.every(c=>c.passed);const output=path.join(root,'validation-v5/pose-repeatability.json');fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));if(!report.passed)process.exitCode=1;
