// Export complete production snapshots with each mesh's own maps, including the V7 head.
import fs from 'node:fs';
import path from 'node:path';
import {createCharacter,root} from './character-runtime.mjs';
import {makeExporter} from './v7-export-utils.mjs';
const out=process.argv[2]||path.join(root,'validation-v7/arm-poses'),only=new Set(process.argv.slice(3)),cases=JSON.parse(fs.readFileSync(path.join(root,'tests/v7-arm-cases.json'),'utf8'));
for(const c of cases){
 if(only.size&&!only.has(c.name))continue;
 const rider=await createCharacter();if(c.mode==='walk')rider.bike.visible=false;
 for(let f=0;f<Math.ceil((c.duration??2)*60);f++){
  const dt=1/60,time=f*dt,state={speed:c.speed??3,pedalAngle:c.phase??0,wheelSpin:0,steer:c.steer??0,pedaling:c.mode==='ride',heading:0,windSpeed:0,quality:'high'};
  if(c.mode==='ride')rider.update(state,dt,time);else{rider.character.position.z=(c.speed||0)*time;rider.updateWalk(state,dt,time);}
 }
 rider.group.position.z=-rider.character.position.z;rider.group.updateMatrixWorld(true);
 const directory=path.join(out,c.name),exporter=makeExporter(directory),data=await exporter.exportScene(rider.group,{case:c,headFocus:c.mode==='ride'?[.23,1.18,.25]:rider.getHeadPosition().toArray(),diagnostics:rider.getDiagnostics()});
 fs.writeFileSync(path.join(directory,c.name+'.json'),JSON.stringify(data));rider.dispose();console.log(c.name);
}
