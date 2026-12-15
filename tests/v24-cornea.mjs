// Verify the new corneal section and the response of the *same* open lid
// to a change of gaze, including returning to the starting position.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
process.env.RICEWIND_ART_VERSION='24';
const {createCharacter,validationDir}=await import('./character-runtime.mjs');
const rider=await createCharacter(),face=rider.parts.face;
const {mesh,steps}=face.lidMargins,wet=mesh.geometry.attributes.position;
const checks=[];
const mm=x=>+(x*1000).toFixed(5);
const row=(h,low)=>Array.from({length:steps+1},(_,j)=>3*((h*2+low)*(steps+1)+j)+2);
const read=ids=>ids.map(i=>[wet.getX(i),wet.getY(i),wet.getZ(i)]);
try{
 assert.equal(face.metrics.lidSculpt,24);
 rider.setMode('walk');
 for(const [lod,cameraDistance] of [['high',1],['low',9]]){
  rider.updateWalk({speed:0,heading:0,windSpeed:0,cameraDistance},0,0);
  assert.equal(face.metrics.activeLod,lod);
  for(const [h,eye] of face.eyes.entries()){
   const [iris,pupil,cap]=[eye.iris,eye.pupil,eye.cornea].map(m=>m.geometry.attributes.position);
   const limbus=iris.getZ(iris.count-1);
   const step=mm(iris.getZ(0)-pupil.getZ(pupil.count-1));
   const sag=mm(cap.getZ(0)-limbus),clearance=mm(cap.getZ(0)-pupil.getZ(0));
   assert(Math.abs(step)<.001&&sag>2&&sag<3&&clearance>.2&&clearance<.5);
   assert(Math.abs(Math.hypot(iris.getX(iris.count-1),iris.getY(iris.count-1))-eye.irisRadius)<1e-7);
   const ids=[...row(h,0),...row(h,1)];
   // Voluntary gaze also lifts the upper lid via the expression solver.
   // Hold the blink coefficient fixed to isolate corneal contact here.
   const sample=(x,y)=>{
    face.eyeAssemblies.setGaze(x,y);
    face.lidMargins.update(.139);
    return read(ids);
   };
   const start=sample(0,0),end=sample(.15,.08),reset=sample(0,0);
   const travel=mm(Math.max(...start.map((p,i)=>Math.abs(p[2]-end[i][2]))));
   // The wet margin should move only in depth when held open.
   const slip=mm(Math.max(...start.map((p,i)=>Math.hypot(p[0]-end[i][0],p[1]-end[i][1]))));
   const residual=mm(Math.max(...start.map((p,i)=>Math.abs(p[2]-reset[i][2]))));
   const record={lod,side:eye.r.name,step,sag,clearance,travel,slip,residual};
   checks.push(record);
   assert(travel>.15&&travel<1.2&&slip<.005&&residual<.001,JSON.stringify(record));
  }
 }
}finally{rider.dispose()}
const out=join(validationDir,'eyes');mkdirSync(out,{recursive:true});
const files=['art/hinako-lids-v24.blend','authoring/eyes/sculpt.py','src/eye-parts.js','src/facial-rig.js','src/meshy-head.js'];
const sources=Object.fromEntries(files.map(f=>[f,createHash('sha256').update(readFileSync(f)).digest('hex')]));
const report={version:24,passed:true,sources,checks,unit:'canonical mm',
 method:'Pupil-to-iris join, cap apex above limbus and pupil centre. Maximum anterior travel, lateral/vertical slip and residual of the wet edge after a gaze change at fixed lid pose. Ranges are art regression checks for this model.'};
writeFileSync(join(out,'cornea.json'),JSON.stringify(report,null,2)+'\n');
console.log(checks);
