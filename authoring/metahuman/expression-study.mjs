// Capture actual solved game vertices in a glTF expression study. These are
// the same vertices in the same order as the neutral modular export.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {strict as assert} from 'node:assert';
import {inspect} from '../../scripts/pack-character.mjs';
process.env.RICEWIND_ART_VERSION='21';
const {createCharacter,THREE:T,loadGLTF}=await import('../../tests/character-runtime.mjs');
const output=process.argv[2]||'work/creator';
mkdirSync(output,{recursive:true});
const neutral=readFileSync('art/hinako-head-modules-v21.glb'),{doc}=inspect(neutral);
const step=20+neutral.readUInt32LE(12)+8;
const binary=[neutral.subarray(step)];
let bytes=binary[0].length;
function buffer(a,type){
 const idx=doc.bufferViews.length,view=Buffer.from(a.buffer,a.byteOffset,a.byteLength);
 doc.bufferViews.push({buffer:0,byteOffset:bytes,byteLength:view.length});
 binary.push(view);bytes+=view.length;
 const count=type==='SCALAR'?a.length:a.length/3;
 const accessor={bufferView:idx,componentType:5126,count,type};
 const size=a.length/count;
 accessor.min=Array(size).fill(Infinity);accessor.max=Array(size).fill(-Infinity);
 for(let i=0;i<a.length;i++){const j=i%size;accessor.min[j]=Math.min(a[i],accessor.min[j]);accessor.max[j]=Math.max(a[i],accessor.max[j]);}
 return doc.accessors.push(accessor)-1;
}
function read(i){
 const a=doc.accessors[i],v=doc.bufferViews[a.bufferView];
 return new Float32Array(neutral.buffer,neutral.byteOffset+step+v.byteOffset,a.count*3);
}
const rider=await createCharacter(),face=rider.parts.face;
rider.bike.visible=false;
for(let i=0;i<48;i++)rider.updateWalk({speed:0,windSpeed:0,cameraDistance:.6,quality:'high'},1/60,(i+1)/60);
const poses={
 Neutral:{},BlinkHalf:{blink:.5},Blink:{blink:1},Smile:{smile:.95,brow:.14},BrowLift:{brow:.95},
 JawOpen:{mouthOpen:.88,tongue:.2},Greeting:{mouthOpen:.74,tongue:.75,smile:.60,brow:.69},
 Rounded:{mouthOpen:.4,purse:1,smile:.12,tongue:.36},Inhale:{mouthOpen:.48,breath:{effort:1,expansion:2.85}},
 LookUp:{gazeY:.065},LookDown:{gazeY:-.065},LookLeft:{gazeX:.11},LookRight:{gazeX:-.11}
};
const point=new T.Vector3(),head=rider.parts.bones.head;
face.setExpression({});rider.group.updateMatrixWorld(true);
const basis=new T.Matrix4().compose(head.getWorldPosition(new T.Vector3()),head.getWorldQuaternion(new T.Quaternion()),new T.Vector3(1,1,1)).invert();
const work=[];
rider.group.traverseVisible(mesh=>{
 if(!mesh.isMesh||mesh.userData.hinakoHairModule||mesh===rider.parts.meshes[0])return;
 const model=doc.meshes.find(m=>m.extras.sourceMesh===mesh.name);
 assert(model,mesh.name);
 const ix=mesh.geometry.index;
 const used=[...new Set(ix?ix.array:Array.from({length:mesh.geometry.attributes.position.count},(_,i)=>i))];
 const pr=model.primitives[0],base=read(pr.attributes.POSITION);
 assert.equal(base.length,used.length*3);
 work.push({mesh,model,pr,used,base,deltas:[]});
});
assert.equal(work.length,12);
const names=Object.keys(poses).slice(1),record=[];
for(const [name,pose] of Object.entries(poses)){
 face.setExpression(pose);rider.group.updateMatrixWorld(true);
 assert.equal(face.metrics.dna.backend,'OpenRigLogic');
 const peak={};
 for(const {mesh,model,used,base,deltas} of work){
  mesh.skeleton?.update();
  const delta=new Float32Array(base.length);let max=0;
  for(let i=0;i<used.length;i++){
   mesh.getVertexPosition(used[i],point);point.applyMatrix4(mesh.matrixWorld).applyMatrix4(basis);
   delta[3*i]=point.x-base[3*i];delta[3*i+1]=point.y-base[3*i+1];delta[3*i+2]=point.z-base[3*i+2];
   max=Math.max(max,Math.hypot(delta[3*i],delta[3*i+1],delta[3*i+2]));
  }
  if(name==='Neutral')assert(max<.0000001,model.name+' rest mismatch '+max);
  else deltas.push({delta,max});
  peak[model.name]=Math.round(max*1e6)/1e3;
 }
 record.push({name,pose,peakMm:peak});
}
const anim={name:'Hinako Study',samplers:[],channels:[]};
const timeline=[[0,'Neutral'],[.45,'Neutral'],[.63,'LookLeft'],[1,'LookLeft'],[1.08,'BlinkHalf'],[1.12,'Blink'],[1.18,'Blink'],[1.27,'BlinkHalf'],[1.34,'Neutral'],[1.92,'Smile'],[2.35,'Smile'],[2.69,'Greeting'],[2.94,'Smile'],[3.12,'Rounded'],[3.38,'Greeting'],[3.65,'Smile'],[4.05,'Smile'],[4.68,'Neutral'],[5.1,'Inhale'],[5.6,'Neutral'],[5.87,'LookDown'],[6.4,'Neutral']];
const times=buffer(Float32Array.from(timeline.map(x=>x[0])),'SCALAR');
for(const {model,pr,deltas} of work){
 const used=names.map((n,i)=>i).filter(i=>deltas[i].max>1e-7);
 if(!used.length)continue;
 model.extras.staticEvaluated=false;model.extras.targetNames=used.map(i=>names[i]);
 model.weights=used.map(()=>0);
 pr.targets=used.map(i=>({POSITION:buffer(deltas[i].delta,'VEC3')}));
 const node=doc.nodes.findIndex(n=>n.mesh===doc.meshes.indexOf(model));
 const weights=Float32Array.from(timeline.flatMap(([t,name])=>used.map(i=>Number(names[i]===name))));
 anim.channels.push({sampler:anim.samplers.length,target:{node,path:'weights'}});
 anim.samplers.push({input:times,output:buffer(weights,'SCALAR'),interpolation:'LINEAR'});
}
doc.scenes[0].name='Hinako · expression study';doc.nodes[0].name='Hinako_V21';doc.nodes[0].extras.animated=true;
doc.asset.extras.purpose='Editable expression study sampled from the game. Runtime solves continuously.';
doc.buffers[0].byteLength=bytes;doc.animations=[anim];
const json=Buffer.from(JSON.stringify(doc)),pad=Buffer.alloc((4-json.length%4)%4,32);
const glb=Buffer.concat([Buffer.from(new Uint32Array([0x46546c67,2,28+json.length+pad.length+bytes,json.length+pad.length,0x4e4f534a]).buffer),json,pad,Buffer.from(new Uint32Array([bytes,0x004e4942]).buffer),...binary]);
const file=join(output,'Hinako-poses.glb');
writeFileSync(file,glb);
const parsed=await loadGLTF(file);
assert.equal(parsed.animations.length,1);
assert(parsed.animations[0].tracks.length>=10);
const stats={frames:timeline,poses:record,channels:anim.channels.length,bytes:glb.length,solver:face.metrics.dna.backend};
writeFileSync(join(output,'poses.json'),JSON.stringify(stats,null,2)+'\n');
writeFileSync(join(output,'pivots.bin'),Float32Array.from([0,0,0,...face.metrics.jawPivot,...face.eyes[1].centre.toArray(),...face.eyes[0].centre.toArray()],n=>n*100));
console.log(stats.solver,record.length,stats.channels,glb.length);
rider.dispose();
