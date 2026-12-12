// V11 production assembly checks: independent hair, shared skinning, LOD and wind.
// Geometry diagnostics are not a claim about browser FPS or subjective likeness.
import {artVersion, validationDir} from './character-runtime.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {createCharacter,root,THREE as T} from './character-runtime.mjs';
const rider=await createCharacter(),{headGraft:graft,face,secondary,meshes,bones}=rider.parts;
const checks=[],check=(name,passed,detail={})=>checks.push({name,passed,...detail});
const modules=graft.hairModules;
check('head and hair are real independent meshes',!!modules&&modules.meshes.length>=10,{modules:modules?.metrics.modules,meshCount:modules?.meshes.length});
if(artVersion===12){
 const clip=modules.clip;
 check('temple barrette has its own mesh and stays attached to the head skeleton',
    clip?.isSkinnedMesh&&clip.geometry.index.count>=60&&clip.skeleton===graft.root.skeleton&&clip.bindMatrix.equals(graft.root.bindMatrix));
 for(const d of [8,1]){graft.setDetail(d);check('single barrette is visible at '+d+'m',clip.visible&&!!clip.parent);}
}
const hair=modules.meshes.filter(m=>m.userData.hinakoHairMaterial),skins=[graft.root,graft.lowRoot,...modules.meshes.filter(m=>m.userData.hinakoSkinOnly)];
check('hair does not read the facial texture atlas',hair.every(m=>m.material.map===null&&m.material.userData.hinakoHair.faceAtlasUsed===false));
check('skin keeps its original independent material',skins.every(m=>!m.material.isMeshPhysicalMaterial&&m.userData.hinakoSkinOnly));
check('parts share the production skeleton and bind matrix',modules.meshes.every(m=>m.isSkinnedMesh&&m.skeleton===graft.root.skeleton&&m.bindMatrix.equals(graft.root.bindMatrix)));
check('head and hairstyle use separate newly generated assets',modules.metrics.independentSourceAsset===true&&modules.metrics.faceAtlasUsedByHair===false, {sourceTask:modules.metrics.sourceTask,source:modules.metrics.source});
check('high and low bald head have distinct geometry',graft.root.geometry!==graft.lowRoot.geometry&&graft.lowRoot.geometry.index.count<graft.root.geometry.index.count,{high:graft.root.geometry.index.count/3,low:graft.lowRoot.geometry.index.count/3});
check('both eyes have complete independent assemblies',face.metrics.completeIndependentEyes&&face.eyeAssemblies.eyes.length===2&&face.eyeAssemblies.eyes.every(e=>e.meshes.length===4));
let invalid=0;
for(const mesh of meshes){for(const name of ['position','normal','skinWeight'])for(const value of mesh.geometry.attributes[name]?.array||[])if(!Number.isFinite(value))invalid++;const w=mesh.geometry.attributes.skinWeight;if(w)for(let i=0;i<w.count;i++)if(Math.abs(w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i)-1)>1e-4)invalid++;}
check('all skinning and vertex buffers are finite and normalized',invalid===0,{invalid});
const chinRegions=[graft.root,graft.lowRoot].map(mesh=>{
 const g=mesh.geometry,c=g.attributes.hinakoCanonical,w=g.attributes.skinWeight,si=g.attributes.skinIndex,nb=g.attributes.hinakoNeckBlend,headJoint=mesh.skeleton.bones.indexOf(bones.head);let samples=0,maxNeckColour=0,minHeadWeight=1;
 for(const i of new Set(g.index.array)){if(c.getY(i)<.690||c.getY(i)>.714||c.getZ(i)<.090||Math.abs(c.getX(i))>.050)continue;samples++;maxNeckColour=Math.max(maxNeckColour,nb.getX(i));let hw=0;for(let k=0;k<4;k++)if(si.getComponent(i,k)===headJoint)hw+=w.getComponent(i,k);minHeadWeight=Math.min(minHeadWeight,hw);}
 return{lod:mesh.userData.hinakoHeadLod,samples,maxNeckColour,minHeadWeight};
});
check('anterior chin retains head attachment and is not painted as neck',chinRegions.every(r=>r.samples>5&&r.maxNeckColour<1e-7&&r.minHeadWeight>1-1e-6),{regions:chinRegions});
const visible=o=>{for(let n=o;n;n=n.parent)if(!n.visible)return false;return true;};
for(const [distance,lod]of[[1,'high'],[8,'low'],[4.2,'low'],[1,'high']]){
 rider.updateWalk({speed:0,heading:0,cameraDistance:distance,windSpeed:0,quality:'high'},1/60,0);
 check('LOD '+distance+'m keeps head and all attached parts together',graft.metrics.activeLod===lod&&modules.meshes.every(m=>visible(m)===(m.userData.hinakoHeadLod===lod))&&visible(face.root)&&face.eyeAssemblies.metrics.activeLod===lod);
}
modules.setModuleVisible('fringe',false);graft.setDetail(8);graft.setDetail(1);
check('module hiding survives LOD changes',modules.meshes.filter(m=>m.userData.hinakoHairModule==='fringe').every(m=>!m.visible));
modules.setModuleVisible('fringe',true);
const restHead=bones.head.quaternion.clone(),restNeck=bones.neck.quaternion.clone(),seams=[];
for(const turn of[-.45,0,.45])for(const pitch of[-.20,0,.20]){bones.head.quaternion.copy(restHead).multiply(new T.Quaternion().setFromEuler(new T.Euler(pitch,turn,0)));bones.neck.quaternion.copy(restNeck).multiply(new T.Quaternion().setFromEuler(new T.Euler(pitch*.25,turn*.3,0)));for(const lod of['high','low'])seams.push({lod,turn,pitch,...graft.auditSeam(lod)});}
const neckCoverage=[['high',graft.root,graft.seamPairs],['low',graft.lowRoot,graft.lowSeamPairs]].map(([lod,mesh,pairs])=>{const c=mesh.geometry.attributes.hinakoCanonical,used=new Set(mesh.geometry.index.array),expected=[...used].filter(i=>Math.abs(c.getY(i)-graft.metrics.cutY)<1e-6),covered=new Set(pairs.map(p=>p.headIndex));return{lod,boundaryVertices:expected.length,seamPairs:pairs.length,uncovered:expected.filter(i=>!covered.has(i)).length};});
check('near and far necks stay closed through head turns',neckCoverage.every(c=>c.boundaryVertices>0&&c.uncovered===0)&&seams.every(s=>s.samples>0&&s.maxError<1e-6),{samples:seams.length,coverage:neckCoverage,maximumError:Math.max(...seams.map(s=>s.maxError))});
bones.head.quaternion.copy(restHead);bones.neck.quaternion.copy(restNeck);rider.character.updateMatrixWorld(true);
face.setExpression({blink:0,mouthOpen:0,gazeX:0,gazeY:0});graft.setDetail(1);secondary.reset();
const bases=new Map(secondary.records.map(r=>[r.mesh,new Float32Array(r.mesh.geometry.attributes.position.array)]));
for(let i=0;i<100;i++)secondary.update(1/60,i/60,{mode:'walk',speed:0,heading:0,windSpeed:7,windDirection:.6,quality:'high'});
let skinChange=0,rootChange=0,tipChange=0,maximumHairChange=0;
for(const record of secondary.records){const mesh=record.mesh;if(!visible(mesh))continue;const p=mesh.geometry.attributes.position,base=bases.get(mesh),tip=mesh.geometry.attributes.hinakoHairTipWeight;for(let i=0;i<p.count;i++){const d=Math.hypot(p.getX(i)-base[i*3],p.getY(i)-base[i*3+1],p.getZ(i)-base[i*3+2]);if(mesh.userData.hinakoSkinOnly)skinChange=Math.max(skinChange,d);if(tip){if(tip.getX(i)===0)rootChange=Math.max(rootChange,d);if(tip.getX(i)>.2)tipChange=Math.max(tipChange,d);maximumHairChange=Math.max(maximumHairChange,d);}}}
check('wind leaves facial skin, scalp and authored roots fixed',skinChange<1e-7&&rootChange<1e-7,{skinChange,rootChange});
check('wind moves independent strand tips within a bounded range',tipChange>1e-5&&maximumHairChange<.03,{tipChange,maximumHairChange,worldMotion:secondary.metrics.maxWindByRegionMetres});
const seamGroups=new Map();
for(const mesh of hair.filter(visible)){const c=mesh.geometry.attributes.hinakoCanonical;for(let i=0;i<c.count;i++){const key=[c.getX(i),c.getY(i),c.getZ(i)].map(v=>Math.round(v*1e6)).join('/');if(!seamGroups.has(key))seamGroups.set(key,[]);seamGroups.get(key).push({mesh,i});}}
let moduleSeams=0,maxModuleGap=0,maxNormalAngle=0;const a=new T.Vector3(),b=new T.Vector3();
for(const group of seamGroups.values()){if(new Set(group.map(e=>e.mesh.uuid)).size<2)continue;moduleSeams++;const first=group[0];for(const entry of group.slice(1)){a.fromBufferAttribute(first.mesh.geometry.attributes.position,first.i);b.fromBufferAttribute(entry.mesh.geometry.attributes.position,entry.i);maxModuleGap=Math.max(maxModuleGap,a.distanceTo(b));a.fromBufferAttribute(first.mesh.geometry.attributes.normal,first.i);b.fromBufferAttribute(entry.mesh.geometry.attributes.normal,entry.i);if(a.lengthSq()&&b.lengthSq())maxNormalAngle=Math.max(maxNormalAngle,a.angleTo(b));}}
check('independent hair sections retain position and smooth lighting under wind',maxModuleGap<2e-6&&maxNormalAngle<.001,{sharedBoundaryVertices:moduleSeams,maximumGap:maxModuleGap,maximumNormalAngleDegrees:T.MathUtils.radToDeg(maxNormalAngle)});
face.setExpression({blink:1,mouthOpen:.2,gazeX:0,gazeY:0});const expressionNormal=new Float32Array(graft.root.geometry.attributes.normal.array);
for(let i=0;i<10;i++)secondary.update(1/30,3+i/30,{mode:'walk',windSpeed:7,windDirection:.6});
check('wind preserves the authored eyelid and jaw expression normals',expressionNormal.every((v,i)=>v===graft.root.geometry.attributes.normal.array[i]));
const hiddenRecord=secondary.records.find(r=>r.mesh===hair.find(m=>m.userData.hinakoHeadLod==='high'));const before=hiddenRecord.updates;graft.setDetail(8);for(let i=0;i<20;i++)secondary.update(1/60,2+i/60,{mode:'walk',windSpeed:7});
check('hidden near hair receives no wind updates',hiddenRecord.updates===before);
const report={version:artVersion,passed:checks.every(c=>c.passed),checks,note:'Actual production meshes, skeleton and motion; not browser frame-rate or visual acceptance.'};
fs.mkdirSync(path.join(root,validationDir),{recursive:true});fs.writeFileSync(path.join(root,validationDir+'/assembly.json'),JSON.stringify(report,null,2));
rider.dispose();check('dispose restores original body mesh list',meshes.length===1,{remaining:meshes.length});report.passed=checks.every(c=>c.passed);fs.writeFileSync(path.join(root,validationDir+'/assembly.json'),JSON.stringify(report,null,2));
console.log(JSON.stringify({passed:report.passed,checks:checks.length,failed:checks.filter(c=>!c.passed),wind:{skinChange,rootChange,tipChange,maxModuleGap,maxNormalAngle:T.MathUtils.radToDeg(maxNormalAngle)}},null,2));if(!report.passed)process.exitCode=1;
