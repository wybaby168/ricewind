// Verify the native surface and pose fields in the actual rig on both meshes.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
process.env.RICEWIND_ART_VERSION='20';
const {createCharacter,headAssetPath,hairAssetPath}=await import('./character-runtime.mjs');
const sha=file=>createHash('sha256').update(readFileSync(file)).digest('hex');
const surface=JSON.parse(readFileSync('validation-v20/surface.json'));
const muscles=JSON.parse(readFileSync('validation-v20/muscles.json'));
assert.equal(sha(headAssetPath),surface.headSHA256);
assert.equal(sha(hairAssetPath),surface.hairSHA256);
assert.equal(sha('src/metahuman/muscles.json'),muscles.sha256);
assert.equal(muscles.source,surface.sourceSHA256);
assert.equal(muscles.surface,window.HinakoRig.surface);
assert.equal(muscles.surface,surface.surfaceSHA256);
const motion=window.HinakoRig.motion;
const poses={neutral:{},cheek:{smile:1},brow:{brow:1},breath:{breath:{effort:1,expansion:1}}};
async function sample(silence){
 // Use an identical second skin with only the baked displacement vectors zeroed.
 if(silence)window.HinakoRig.motion=(field,x,y,out)=>out.set(0,0,0);
 let rider;
 try{
  rider=await createCharacter();
  const face=rider.parts.face,results={};
  for(const [kind,pose] of Object.entries(poses)){
   face.setExpression(pose);
   results[kind]=Object.fromEntries(face.levels.map(({lod,mesh})=>[lod,mesh.geometry.attributes.position.array.slice()]));
  }
  return results;
 }finally{window.HinakoRig.motion=motion;rider?.dispose()}
}
const normal=await sample(false),silent=await sample(true);
const report={surface:muscles.surface,fields:muscles.sha256,changedPositions:{},passed:false};
for(const kind of Object.keys(poses)){
 const result=report.changedPositions[kind]={};
 for(const lod of ['high','low']){
  const a=normal[kind][lod],b=silent[kind][lod];
  assert.equal(a.length,b.length);
  let count=0;
  for(let i=0;i<a.length;i+=3){
   const distance=Math.hypot(a[i]-b[i],a[i+1]-b[i+1],a[i+2]-b[i+2]);
   assert(Number.isFinite(distance));
   if(distance>1e-7)count++;
  }
  result[lod]=count;
  assert(kind==='neutral'?count===0:count>0,kind+' / '+lod+' changed '+count+' vertices');
 }
}
report.passed=true;
console.log(report);
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(report,null,2)+'\n');
