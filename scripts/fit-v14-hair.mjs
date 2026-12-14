/** Bake the Blender groom onto the existing matching Meshy scalp. The
 * authoring GLB carries the full new surfaces. The web packer only needs the
 * two scalp meshes, the ordered module nodes and these same guide samples. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import os from 'node:os';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {THREE as T,loadGLTF,root} from '../tests/character-runtime.mjs';

const version=process.argv.includes('--v16')?16:process.argv.includes('--v17')?17:18;
const args=process.argv.slice(2).filter(x=>x!=='--v16'&&x!=='--v17'&&x!=='--v18');
const headPath=path.resolve(args[0]||path.join(root,`src/assets/hinako-head-v${version}.glb`));
const output=path.resolve(args[1]||path.join(root,`src/assets/hinako-bob-v${version}.glb`));
const reportPath=path.resolve(args[2]||path.join(root,`validation-v${version}/hair/hair-bake.json`));
const rawPath=path.join(root,'src/assets/hinako-bob-v13.glb');
const script=path.join(root,'scripts/groom-v14.py');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const [head,hair]=await Promise.all([loadGLTF(headPath),loadGLTF(rawPath)]);
const original=hair.userData.hinakoPreparedWig;
const headSHA256=sha(fs.readFileSync(headPath));
// Reuse the registered root cap only if every vertex outside the facial
// regions and pinnae is bit-identical. Recompute the clearance of all ten modules below.
const referencePath=path.join(root,'src/assets/hinako-head-v13.glb');
assert.equal(original.headSHA256,sha(fs.readFileSync(referencePath)));
const reference=await loadGLTF(referencePath);
// The mandibular angle lies outside the original frontal sculpt box.
// Independently reconstruct the same neck sections as the Blender study,
// then prove the contour cannot enter the skinning or colour transition.
function checkMandible(surface,fit){
 const {cutY,skinHeight,blendHeight}=fit;
 const radius=Math.max(skinHeight,blendHeight),segments=[];
 const {index,attributes:{position}}=surface.geometry;
 const face=[new T.Vector3(),new T.Vector3(),new T.Vector3()];
 for(let k=0;k<index.count;k+=3){
  face.forEach((p,j)=>p.fromBufferAttribute(position,index.getX(k+j)));
  const cross=[];
  for(let j=0;j<3;j++){
   const p=face[j],q=face[(j+1)%3];
   if((p.y<cutY)!==(q.y<cutY))cross.push(p.clone().lerp(q,(cutY-p.y)/(q.y-p.y)));
  }
  if(cross.length===2&&cross[0].distanceTo(cross[1])>1e-10)segments.push(new T.Line3(...cross));
 }
 assert.ok(segments.length>8&&radius>0,'Missing neck blend boundary');
 return (i,target)=>{
  const p=new T.Vector3().fromBufferAttribute(position,i),q=new T.Vector3().fromBufferAttribute(target,i);
  const delta=p.distanceTo(q);
  if(!delta)return false;
  const u=Math.abs(p.x);
  const chin=p.y>.689&&p.y<.756&&p.z>.007&&p.z<.100&&u<.069&&delta<.004;
  const arch=p.y>.682&&p.y<.759&&p.z>.005&&p.z<.110&&u<.076&&delta<.012;
  const cheek=p.y>.715&&p.y<.785&&p.z>.047&&p.z<.126&&u<.066&&delta<.00365;
  const pinna=p.y>.750&&p.y<.814&&p.z>-.037&&p.z<.007&&u>.075&&u<.099&&delta<.001;
  assert.ok(chin||(version>=18&&(arch||cheek||pinna)),`Out of bounds: ${p.toArray()} by ${delta}`);
  const near=new T.Vector3();
  for(const line of segments){
   line.closestPointToPoint(p,true,near);
   assert.ok(near.distanceTo(p)-delta>radius,'Neck blend changed');
  }
  return true;
 };
}
for (const lod of ['high','low']) {
 const surface=file=>{let out;file.scene.traverse(m=>{if(m.isMesh&&m.name.toLowerCase().endsWith('head_'+lod))out=m;});return out;};
 const prev=surface(reference),next=surface(head);
 assert.deepEqual(next.matrix.toArray(),prev.matrix.toArray());
 assert.deepEqual(next.geometry.index.array,prev.geometry.index.array);
 const a=prev.geometry.attributes.position,b=next.geometry.attributes.position;
 assert.equal(a.count,b.count);
 const contour=version>=17&&checkMandible(prev,head.scene.userData.hinakoFit);
 for(let i=0;i<a.count;i++){
  if(a.getY(i)<.770&&a.getZ(i)>.062&&Math.abs(a.getX(i))<.059)continue;
  // Sculta relief is strictly normal to the portrait plane. The nose
  // ends medial to both canthi and well above the mobile lip line.
  if(version>=18&&a.getY(i)>=.770&&a.getY(i)<.825&&a.getZ(i)>.080&&Math.abs(a.getX(i))<.017){
   // The base scan also includes V18's cheek fairing below 785 mm.
   const tolerance=a.getY(i)<.785?.00090:0;
   assert.ok(Math.abs(a.getX(i)-b.getX(i))<=tolerance);
   assert.ok(Math.abs(a.getY(i)-b.getY(i))<=tolerance);
   assert.ok(Math.abs(a.getZ(i)-b.getZ(i))<.0062,'Dorsum outside the measured profile');
   continue;
  }
  // The lateral Sculta loft reaches past the outer canthus. Only allow
  // forward displacement inside the support domain, capped by its largest
  // 4.35 mm station. The hairline and XY registration stay fixed.
  if(version>=18&&a.getY(i)>.780&&a.getY(i)<.824&&a.getZ(i)>.0772&&
     Math.abs(a.getX(i))>.026&&Math.abs(a.getX(i))<.067&&b.getZ(i)>a.getZ(i)&&
     (a.getY(i)>=.785||Math.abs(a.getX(i))<.048)){
   assert.equal(a.getX(i),b.getX(i));
   assert.equal(a.getY(i),b.getY(i));
   assert.ok(b.getZ(i)-a.getZ(i)<.00435,'Lateral orbital cushion exceeds the Sculta loft');
   continue;
  }
  // The medial lid has only the original fine relief.
  if(version>=18&&a.getY(i)>.780&&a.getY(i)<.824&&a.getZ(i)>.073&&
     Math.abs(a.getX(i))>.019&&Math.abs(a.getX(i))<.048){
   assert.equal(a.getX(i),b.getX(i));
   assert.equal(a.getY(i),b.getY(i));
   assert.ok(Math.abs(a.getZ(i)-b.getZ(i))<.00062,'Orbital relief outside design range');
   continue;
  }
  if(contour&&contour(i,b))continue;
  for(const axis of ['getX','getY','getZ'])assert.equal(a[axis](i),b[axis](i),'Scalp registration changed');
 }
}
const blender=process.env.BLENDER_BIN||process.env.BLENDER||
 (process.platform==='darwin'?'/Applications/Blender.app/Contents/MacOS/Blender':'blender');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'ricewind-groom-'));
const sampled=path.join(temp,'curves.json');
let guides;
try{
 const args=['-b','--factory-startup','--python-exit-code','1','--python',script,'--','--bake-guides',sampled];
 if(version>=18)args.push('--fit-v18');
 if(process.env.RICEWIND_GUIDE_BLEND)args.push('--save-guides',path.resolve(process.env.RICEWIND_GUIDE_BLEND));
 execFileSync(blender,args,{stdio:'inherit'});
 guides=JSON.parse(fs.readFileSync(sampled,'utf8'));
}finally{fs.rmSync(temp,{recursive:true,force:true});}
for(const name of ['hair-material.js','hair-modules.js']){
 vm.runInThisContext(fs.readFileSync(path.join(root,'src',name),'utf8'),{filename:name});
}
original.guides=guides;
const group=new T.Group(),joint=new T.Bone();joint.name='Head';group.add(joint);
const skeleton=new T.Skeleton([joint]),heads=[];
head.scene.updateMatrixWorld(true);
for(const lod of ['high','low']){
 let object;
 head.scene.traverse(m=>{if(m.isMesh&&m.name.toLowerCase().endsWith('head_'+lod))object=m;});
 assert.ok(object,'Expected head mesh for '+lod);
 const g=object.geometry.clone();
 g.applyMatrix4(object.matrixWorld);
 g.setAttribute('hinakoCanonical',g.attributes.position.clone());
 const ids=new Uint16Array(g.attributes.position.count*4),weights=new Float32Array(ids.length);
 for(let i=0;i<weights.length;i+=4)weights[i]=1;
 g.setAttribute('skinIndex',new T.BufferAttribute(ids,4));
 g.setAttribute('skinWeight',new T.BufferAttribute(weights,4));
 const m=new T.SkinnedMesh(g,object.material);m.userData.hinakoHeadLod=lod;
 group.add(m);m.bind(skeleton);heads.push(m);
}
const built=window.buildHinakoHairModules(T,{meshes:heads,hairAsset:hair,canonicalToMesh:new T.Matrix4()});
const fitChecks=[];
for(const level of built.levels){
 const collider=window.HinakoHairModules.createHeadCollider(T,[level.skin]);
 for(const mesh of level.modules){
  const g=mesh.geometry,p=g.attributes.hinakoCanonical,budget=g.attributes.hinakoHairCollisionBudget;
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),hit={};
  let rest=Infinity,wind=Infinity;
  for(let k=0;k<g.index.count;k+=3){
   const i=g.index.getX(k),j=g.index.getX(k+1),l=g.index.getX(k+2);
   a.fromBufferAttribute(p,i); b.fromBufferAttribute(p,j); c.fromBufferAttribute(p,l);
   collider.triangleDistance(a,b,c,hit);
   rest=Math.min(rest,hit.distance);
   wind=Math.min(wind,hit.distance-Math.max(budget.getX(i),budget.getX(j),budget.getX(l)));
  }
  assert.ok(rest>.001&&wind>=.00079,'Insufficient triangle clearance on '+mesh.name);
  fitChecks.push({lod:level.lod,module:mesh.userData.hinakoHairModule,rest,wind});
 }
}
const sourceSHA256=sha(fs.readFileSync(rawPath));
const metrics={...built.metrics,version:14,method:'Blender Bezier guides on the paired Meshy root cap',levels:built.metrics.finishedLevels};
metrics.clearanceCanonical=Math.min(...fitChecks.map(c=>c.rest));
metrics.minimumWindClearance=Math.min(...fitChecks.map(c=>c.wind));
metrics.groom.blenderGuides=metrics.modules.reduce((sum,name)=>sum+(guides[name]?.length??0),0);
delete metrics.groomRefinement;
const metadata={version:14,metrics,guides,rootsFinished:true,fit:original.fit,headSHA256,sourceSHA256,
 sourceTask:original.sourceTask,guideScriptSHA256:sha(fs.readFileSync(script))};
const doc={asset:{version:'2.0',generator:'Ricewind V14 Blender-guided bob'},scene:0,scenes:[{nodes:[]}],
 nodes:[],meshes:[],materials:[{name:'Hinako_Chestnut_Bob',doubleSided:true,pbrMetallicRoughness:{
 baseColorFactor:[.079,.052,.045,1],metallicFactor:0,roughnessFactor:.56}}],
 buffers:[],bufferViews:[],accessors:[],extras:{hinakoPreparedWig:metadata}};
const chunks=[];let bytes=0;
function addView(array,target=34962){const data=Buffer.from(array.buffer,array.byteOffset,array.byteLength),pad=(4-bytes%4)%4;if(pad){chunks.push(Buffer.alloc(pad));bytes+=pad;}const id=doc.bufferViews.length;doc.bufferViews.push({buffer:0,byteOffset:bytes,byteLength:data.length,target});chunks.push(data);bytes+=data.length;return id;}
function accessor(array,size,target=34962,bounds=false){const a={bufferView:addView(array,target),componentType:array instanceof Float32Array?5126:array instanceof Uint16Array?5123:5125,count:array.length/size,type:{1:'SCALAR',2:'VEC2',3:'VEC3',4:'VEC4'}[size]};if(bounds){a.min=Array(size).fill(Infinity);a.max=Array(size).fill(-Infinity);for(let i=0;i<array.length;i++){a.min[i%size]=Math.min(a.min[i%size],array[i]);a.max[i%size]=Math.max(a.max[i%size],array[i]);}}const id=doc.accessors.length;doc.accessors.push(a);return id;}
const aliases={position:'POSITION',color:'COLOR_0',normal:'NORMAL',uv:'TEXCOORD_0',hinakoCanonical:'_HINAKO_CANONICAL',hinakoHairRootWeight:'_HINAKO_HAIR_ROOT',hinakoHairTipWeight:'_HINAKO_HAIR_TIP',hinakoHairCollisionBudget:'_HINAKO_HAIR_BUDGET',hinakoHairRestClearance:'_HINAKO_HAIR_CLEARANCE',hinakoHairData:'_HINAKO_HAIR_DATA'},parts=[];
for(const mesh of built.meshes){const g=mesh.geometry,attributes={};for(const [from,to]of Object.entries(aliases)){const a=g.attributes[from];if(!a&&from==='color')continue;attributes[to]=accessor(new Float32Array(a.array),a.itemSize,34962,from==='position');}const indices=new(g.attributes.position.count<65536?Uint16Array:Uint32Array)(g.index.array),meshIndex=doc.meshes.length,lod=mesh.userData.hinakoHeadLod,part=mesh.userData.hinakoHairModule,name='Hair_'+lod+'_'+part;doc.meshes.push({name,primitives:[{attributes,indices:accessor(indices,1,34963),material:0}]});const node=doc.nodes.length;doc.nodes.push({name,mesh:meshIndex,extras:{hinakoHeadLod:lod,hinakoHairModule:part}});doc.scenes[0].nodes.push(node);parts.push({name,lod,part,vertices:g.attributes.position.count,triangles:g.index.count/3});}
const pad=(4-bytes%4)%4;if(pad){chunks.push(Buffer.alloc(pad));bytes+=pad;}doc.buffers.push({byteLength:bytes});let j=Buffer.from(JSON.stringify(doc));j=Buffer.concat([j,Buffer.alloc((4-j.length%4)%4,32)]);const bin=Buffer.concat(chunks),header=Buffer.alloc(28);header.writeUInt32LE(0x46546c67,0);header.writeUInt32LE(2,4);header.writeUInt32LE(28+j.length+bin.length,8);header.writeUInt32LE(j.length,12);header.writeUInt32LE(0x4e4f534a,16);header.writeUInt32LE(bin.length,20);header.writeUInt32LE(0x004e4942,24);const file=Buffer.concat([header.subarray(0,20),j,header.subarray(20),bin]);
const outDir=path.dirname(output);
fs.mkdirSync(outDir,{recursive:true});
fs.writeFileSync(output,file);
const parsed=await loadGLTF(output);
assert.equal(parsed.userData.hinakoPreparedWig.headSHA256,headSHA256);
assert.deepEqual(parsed.userData.hinakoPreparedWig.guides,guides);
let count=0;
parsed.scene.traverse(m=>{if(m.isMesh)count++;});
assert.equal(count,10);
const report={version:14,sourceHead:path.relative(root,headPath),headSHA256,sourceWig:path.relative(root,rawPath),
 sourceWigSHA256:sourceSHA256,file:path.relative(root,output),bytes:file.length,sha256:sha(file),parts,
 guideScriptSHA256:metadata.guideScriptSHA256,fitChecks,metrics,preprocessed:true,runtimeCollisionQueries:0,
 checks:[{name:'All ten near and far modules survive the GLB round trip',passed:count===10},
 {name:'All guide samples and the head dependency survive the GLB round trip',passed:true},
 {name:'Every triangle clears the paired scalp throughout its wind budget',passed:fitChecks.every(c=>c.rest>.001&&c.wind>=.00079)}]};
fs.mkdirSync(path.dirname(reportPath),{recursive:true});
fs.writeFileSync(reportPath,JSON.stringify(report,null,2)+'\n');
built.dispose();
console.log(JSON.stringify({passed:true,output,triangles:metrics.finishedLevels,bytes:file.length},null,2));
