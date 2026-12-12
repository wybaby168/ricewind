// Exercise real production head meshes: distance hysteresis, shared-neck skinning,
// and the absence of high-detail wind work while that mesh is hidden.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {THREE as T,loadGLTF,root} from './character-runtime.mjs';
const out=process.argv[2]||path.join(root,'validation-v7/head-lod.json');
const rig=await loadGLTF(path.join(root,'src/assets/hinako-game.glb')),headPath=path.join(root,'src/assets/hinako-head.glb'),head=await loadGLTF(headPath),raw=fs.readFileSync(headPath),doc=JSON.parse(raw.subarray(20,20+raw.readUInt32LE(12)).toString()),origin=doc.extras.ricewind_head_extraction;
const character=new T.Group(),frame=new T.Group();character.add(frame);frame.add(rig.scene);character.updateMatrixWorld(true);const bounds=new T.Box3().setFromObject(rig.scene),centre=bounds.getCenter(new T.Vector3()),scale=1.585/bounds.getSize(new T.Vector3()).y;frame.scale.setScalar(scale);frame.position.set(-centre.x*scale,-bounds.min.y*scale,-centre.z*scale);character.updateMatrixWorld(true);
const meshes=[],allBones=[];rig.scene.traverse(o=>{if(o.isSkinnedMesh)meshes.push(o);if(o.isBone)allBones.push(o);});const find=name=>allBones.find(b=>b.name==='mixamorig'+name),bones={head:find('Head'),neck:find('Neck'),hips:find('Hips'),spine2:find('Spine2'),leftUpLeg:find('LeftUpLeg'),leftLeg:find('LeftLeg'),rightUpLeg:find('RightUpLeg'),rightLeg:find('RightLeg')};
for(const file of['meshy-head.js','secondary-motion.js'])vm.runInThisContext(fs.readFileSync(path.join(root,'src',file),'utf8'),{filename:file});
const graft=window.graftHinakoMeshyHead(T,{meshes,bones,normalizationRoot:frame,character,modelRoot:rig.scene,headAsset:head,fit:{scale:origin.source_canonical_scale,position:origin.source_canonical_centre.map(x=>-x*origin.source_canonical_scale)}}),checks=[];
const check=(name,pass,detail={})=>checks.push({name,pass,...detail});
check('default remains high without a camera distance',graft.metrics.activeLod==='high'&&graft.root.visible&&!graft.lowRoot.visible);
for(const c of[{distance:4.6,quality:'high',expected:'high'},{distance:5,quality:'high',expected:'low'},{distance:4.1,quality:'high',expected:'low'},{distance:3.7,quality:'high',expected:'high'},{distance:3,quality:'low',expected:'low'},{distance:2.5,quality:'low',expected:'low'},{distance:1.9,quality:'low',expected:'high'}]){
 const result=graft.setDetail(c.distance,c.quality);check('distance '+c.distance+' / '+c.quality,result===c.expected&&graft.root.visible!==graft.lowRoot.visible,{...c,actual:result});
}
const before=graft.metrics.activeLod;graft.setDetail(NaN,'low');check('invalid distance does not switch',graft.metrics.activeLod===before);
check('existing low head materially reduces submitted geometry',graft.metrics.lowHeadTriangles<10000&&graft.metrics.lowHeadTriangles<graft.metrics.headTriangles*.08,{highTriangles:graft.metrics.headTriangles,lowTriangles:graft.metrics.lowHeadTriangles});
const restHead=bones.head.quaternion.clone(),restNeck=bones.neck.quaternion.clone();
for(const pose of[{name:'neutral',head:[0,0,0],neck:[0,0,0]},{name:'left',head:[.02,.3,0],neck:[0,.1,0]},{name:'down',head:[.3,0,0],neck:[.14,0,0]},{name:'riding',head:[-.3,.22,0],neck:[-.22,0,0]}]){
 bones.head.quaternion.copy(restHead).multiply(new T.Quaternion().setFromEuler(new T.Euler(...pose.head)));bones.neck.quaternion.copy(restNeck).multiply(new T.Quaternion().setFromEuler(new T.Euler(...pose.neck)));for(const lod of['high','low']){const result=graft.auditSeam(lod);check(lod+' neck / '+pose.name,result.samples>300&&result.maxError<1e-6,result);}
}
bones.head.quaternion.copy(restHead);bones.neck.quaternion.copy(restNeck);character.updateMatrixWorld(true);graft.setDetail(1,'high');
const secondary=window.createHinakoSecondaryMotion(T,{root:rig.scene,actorRoot:character,normalizationRoot:frame,meshes,bones,height:1.585,normalizeScale:scale}),high=secondary.records.find(r=>r.mesh===graft.root),low=secondary.records.find(r=>r.mesh===graft.lowRoot),state={mode:'walk',speed:0,windSpeed:7,windDirection:.8,heading:0,quality:'high'};
for(let i=0;i<12;i++)secondary.update(1/60,i/60,state);
const highUpdates=high.updates,highVersion=high.geometry.attributes.position.version,highNormalVersion=high.geometry.attributes.normal.version,highPositions=high.geometry.attributes.position.array.slice();graft.setDetail(6,'high');
for(let i=12;i<42;i++)secondary.update(1/60,i/60,state);
check('hidden high geometry receives no wind writes',high.updates===highUpdates&&high.geometry.attributes.position.version===highVersion&&high.geometry.attributes.normal.version===highNormalVersion&&highPositions.every((v,i)=>v===high.geometry.attributes.position.array[i]),{beforeUpdates:highUpdates,afterUpdates:high.updates});
check('far view updates the low head instead',low.updates>0&&secondary.metrics.skippedHiddenRecords===1,{lowUpdates:low.updates,visibleActiveVertices:secondary.metrics.visibleActiveVertices});
const farSeam=graft.auditSeam('low');check('low neck remains closed under wind',farSeam.maxError<1e-6,farSeam);
const lowUpdates=low.updates;graft.setDetail(.7,'high');secondary.update(0,2,{...state,windDirection:1.1});
check('near reactivation immediately refreshes at current time',high.updates===highUpdates+1&&secondary.metrics.reactivatedRecords===1&&high.geometry.attributes.position.version>highVersion,{highUpdates:high.updates,reactivatedRecords:secondary.metrics.reactivatedRecords});
check('hidden low head is not updated during near reactivation',low.updates===lowUpdates);
const nearSeam=graft.auditSeam('high');check('high neck remains closed after wind reactivation',nearSeam.maxError<1e-6,nearSeam);
const metrics={...graft.metrics},wind={...secondary.metrics,highActiveVertices:high.active.length,lowActiveVertices:low.active.length};secondary.dispose();graft.dispose();check('dispose restores original mesh list',meshes.length===1);
const report={allPassed:checks.every(c=>c.pass),checks,metrics,wind,note:'Actual mesh/state checks; no WebGL FPS claim or aesthetic acceptance.'};fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));if(!report.allPassed)process.exitCode=1;
