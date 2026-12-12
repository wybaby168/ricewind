// Actual shared-skeleton seam verification; this is not a face-quality test.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {performance} from 'node:perf_hooks';
import {THREE as T,loadGLTF,root} from './character-runtime.mjs';
import {makeExporter} from './v7-export-utils.mjs';
const source=process.argv[2]||path.join(root,'src/assets/hinako-head.glb');
const out=process.argv[3]||path.join(root,'validation-v7/head-graft');fs.mkdirSync(out,{recursive:true});
const rig=await loadGLTF(path.join(root,'src/assets/hinako-game.glb')),head=await loadGLTF(source),raw=fs.readFileSync(source),sourceDoc=JSON.parse(raw.subarray(20,20+raw.readUInt32LE(12)).toString()),extraction=sourceDoc.extras.ricewind_head_extraction,metadata={canonical_scale:extraction.source_canonical_scale,source_centre:extraction.source_canonical_centre},character=new T.Group(),frame=new T.Group();character.add(frame);frame.add(rig.scene);character.updateMatrixWorld(true);
const b=new T.Box3().setFromObject(rig.scene),centre=b.getCenter(new T.Vector3()),scale=1.585/b.getSize(new T.Vector3()).y;frame.scale.setScalar(scale);frame.position.set(-centre.x*scale,-b.min.y*scale,-centre.z*scale);character.updateMatrixWorld(true);
const meshes=[],allBones=[];rig.scene.traverse(o=>{if(o.isSkinnedMesh)meshes.push(o);if(o.isBone)allBones.push(o);});
const bones={head:allBones.find(b=>b.name==='mixamorigHead'),neck:allBones.find(b=>b.name==='mixamorigNeck')};
vm.runInThisContext(fs.readFileSync(path.join(root,'src/meshy-head.js'),'utf8'));
const fit={scale:metadata.canonical_scale,position:metadata.source_centre.map(x=>-x*metadata.canonical_scale)},began=performance.now();
const graft=window.graftHinakoMeshyHead(T,{meshes,bones,normalizationRoot:frame,character,modelRoot:rig.scene,headAsset:head,fit});
const buildMs=performance.now()-began,rest=allBones.map(b=>[b,b.quaternion.clone()]),checks=[];
for(const c of[{name:'neutral',head:[0,0,0],neck:[0,0,0]},{name:'look-left',head:[.02,.3,0],neck:[0,.1,0]},{name:'look-right',head:[-.04,-.3,.02],neck:[.02,-.1,0]},{name:'look-down',head:[.3,0,0],neck:[.14,0,0]},{name:'ride-look',head:[-.30,.22,0],neck:[-.22,0,0]}]){
 for(const [bone,q]of rest)bone.quaternion.copy(q);for(const name of['head','neck'])bones[name].quaternion.multiply(new T.Quaternion().setFromEuler(new T.Euler(...c[name])));character.updateMatrixWorld(true);const seam=graft.auditSeam();checks.push({...c,...seam,pass:seam.samples>20&&seam.maxError<1e-6});
}
for(const [bone,q]of rest)bone.quaternion.copy(q);character.updateMatrixWorld(true);
if(process.argv.includes('--low'))graft.setDetail(6,'high');
const report={source,fit,buildMs,metrics:graft.metrics,checks,allPassed:checks.every(c=>c.pass),note:'Seam agreement only; does not establish anatomical or aesthetic acceptance.'};fs.writeFileSync(path.join(out,'seam-audit.json'),JSON.stringify(report,null,2)+'\n');
if(!process.argv.includes('--skip-export')){const snapshot=await makeExporter(out).exportScene(character,{name:'head-graft-neutral',kind:'character',headFocus:[0,1.45,.02],diagnostics:report});fs.writeFileSync(path.join(out,'head-graft-neutral.json'),JSON.stringify(snapshot));}
console.log(JSON.stringify(report,null,2));if(!report.allPassed)process.exitCode=1;
