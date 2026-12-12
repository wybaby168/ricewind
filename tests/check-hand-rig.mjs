/** Independent Three / GLTF check for the repaired five-finger right hand.
 * node tests/check-hand-rig.mjs [model.glb]
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {THREE as T,loadGLTF,root} from './character-runtime.mjs';
const file=path.resolve(process.argv[2]||path.join(root,'src/assets/hinako-game.glb'));
const model=await loadGLTF(file),V=(...a)=>new T.Vector3(...a),report={file:path.relative(root,file),sha256:crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'),gpuValidation:false,checks:[],fingers:[],clips:[]};
const check=(name,passed,data)=>report.checks.push({name,passed:Boolean(passed),data});
const names=new Map(),meshes=[];model.scene.traverse(o=>{if(o.isBone)names.set(o.name.replace(/^mixamorig[:_]?/,''),o);if(o.isSkinnedMesh)meshes.push(o);});
model.scene.updateMatrixWorld(true);for(const m of meshes)m.skeleton.update();
const wrist=names.get('RightHand'),rest=new Map();for(const b of names.values())rest.set(b,{position:b.position.clone(),quaternion:b.quaternion.clone(),scale:b.scale.clone()});
function reset(){for(const[b,r]of rest){b.position.copy(r.position);b.quaternion.copy(r.quaternion);b.scale.copy(r.scale);}model.scene.updateMatrixWorld(true);for(const m of meshes)m.skeleton.update();}
function skinPoint(mesh,i){return mesh.applyBoneTransform(i,V().fromBufferAttribute(mesh.geometry.attributes.position,i)).applyMatrix4(mesh.matrixWorld);}
for(const finger of ['Thumb','Index','Middle','Ring','Pinky']){
 const chain=[1,2,3,4].map(i=>names.get('RightHand'+finger+i));
 if(chain.some(b=>!b)){check('complete_'+finger+'_chain',false);continue;}
 const correctParents=chain.every((b,i)=>b.parent===(i?chain[i-1]:wrist));let mirrorError=0,weight=0;
 for(let i=0;i<4;i++){const p=names.get('LeftHand'+finger+(i+1)).getWorldPosition(V());p.x*=-1;mirrorError=Math.max(mirrorError,p.distanceTo(chain[i].getWorldPosition(V())));}
 for(const mesh of meshes){const slots=chain.map(b=>mesh.skeleton.bones.indexOf(b)),a=mesh.geometry.attributes;for(let i=0;i<a.skinIndex.count;i++)for(let k=0;k<4;k++)if(slots.includes(a.skinIndex.array[i*4+k]))weight+=a.skinWeight.array[i*4+k];}
 report.fingers.push({finger,correctParents,mirrorError,totalSkinWeight:weight});check('complete_weighted_'+finger+'_chain',correctParents&&mirrorError<1e-5&&weight>10,report.fingers.at(-1));
}
let maxRestDrift=0;for(const mesh of meshes)for(let i=0;i<mesh.geometry.attributes.position.count;i++)maxRestDrift=Math.max(maxRestDrift,skinPoint(mesh,i).distanceTo(V().fromBufferAttribute(mesh.geometry.attributes.position,i).applyMatrix4(mesh.matrixWorld)));
check('rest_skinning_preserves_surface',maxRestDrift<5e-5,{maxRestDrift});
const mixer=new T.AnimationMixer(model.scene);
for(const clip of model.animations){
 mixer.stopAllAction();reset();const action=mixer.clipAction(clip).play();let finite=true,maxHandRadius=0,maxSegmentDrift=0;
 for(const phase of [0,.23,.5,.77,.999]){
  mixer.setTime(clip.duration*phase);model.scene.updateMatrixWorld(true);for(const mesh of meshes)mesh.skeleton.update();
  const hand=wrist.getWorldPosition(V());
  for(const finger of ['Thumb','Index','Middle','Ring','Pinky'])for(let i=1;i<=4;i++){
   const bone=names.get('RightHand'+finger+i);if(!bone){finite=false;continue;}finite&&=bone.matrixWorld.elements.every(Number.isFinite);maxSegmentDrift=Math.max(maxSegmentDrift,Math.abs(bone.position.length()-rest.get(bone).position.length()));
  }
  for(const mesh of meshes){const a=mesh.geometry.attributes,slots=mesh.skeleton.bones.map((b,i)=>b.name.includes('RightHand')?i:-1).filter(i=>i>=0);for(let i=0;i<a.position.count;i++){let mass=0;for(let k=0;k<4;k++)if(slots.includes(a.skinIndex.array[i*4+k]))mass+=a.skinWeight.array[i*4+k];if(mass>.9)maxHandRadius=Math.max(maxHandRadius,skinPoint(mesh,i).distanceTo(hand));}}
 }
 const result={name:clip.name,samples:5,finite,maxHandRadius,maxSegmentDrift};report.clips.push(result);check('animated_'+clip.name+'_hand_integrity',finite&&maxHandRadius<.25&&maxSegmentDrift<.001,result);action.stop();
}
mixer.stopAllAction();reset();
// A local index curl must move weighted right-index vertices, leaving the body
// and opposite hand still. This exercises actual Three CPU skinning.
const index=names.get('RightHandIndex1');
if(index){
 const before=meshes.map(m=>Array.from({length:m.geometry.attributes.position.count},(_,i)=>skinPoint(m,i)));
 index.quaternion.multiply(new T.Quaternion().setFromAxisAngle(V(1,0,0),.65));model.scene.updateMatrixWorld(true);for(const m of meshes)m.skeleton.update();let moved=0,maxOutsideDelta=0;
 for(let n=0;n<meshes.length;n++){const mesh=meshes[n],a=mesh.geometry.attributes;for(let i=0;i<a.position.count;i++){const d=skinPoint(mesh,i).distanceTo(before[n][i]);if(d>1e-5)moved++;const p=V().fromBufferAttribute(a.position,i);if(p.x>=-.30||p.y<.83||p.y>=1.047||p.z<=-.032||p.z>=.083)maxOutsideDelta=Math.max(maxOutsideDelta,d);}}
 check('right_index_curl_is_local_and_drives_skin',moved>20&&maxOutsideDelta<1e-5,{movedVertices:moved,maxOutsideDelta});
}
report.passed=report.checks.every(c=>c.passed);const output=path.join(root,'validation-v5/hand-independent-check.json');fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));if(!report.passed)process.exitCode=1;
