// Export actual evaluated production meshes plus real r170 shaders for head review.
import fs from 'node:fs';
import path from 'node:path';
import {THREE as T,createCharacter,root} from './character-runtime.mjs';
import {makeExporter} from './v7-export-utils.mjs';
import {getMaterialShaderSources} from './shader-source-r170.mjs';
const out=path.resolve(process.argv[2]||path.join(root,'validation-v8/hair-review'));
const rider=await createCharacter();rider.bike.visible=false;rider.parts.face?.setExpression?.({blink:0,gazeX:0,gazeY:0,mouthOpen:0});
const report={kind:'Native near/far head material review',browserRender:false,levels:[],sourceMaterial:rider.parts.headGraft.metrics.hair},skinnedShaders=[];
for(const lod of ['high','low']){
 for(let i=0;i<42;i++)rider.updateWalk({speed:0,heading:0,windSpeed:0,windDirection:0,cameraDistance:lod==='high'?2:9},1/60,i/60);
 const directory=path.join(out,lod);fs.mkdirSync(directory,{recursive:true});const data=await makeExporter(directory).exportScene(rider.group,{lod,headFocus:rider.getHeadPosition(new T.Vector3()).add(new T.Vector3(0,.030,.012)).toArray(),hairFinish:rider.parts.headGraft.metrics.hair});
 const byName=new Map();rider.group.traverseVisible(mesh=>{if(mesh.isMesh)for(const material of Array.isArray(mesh.material)?mesh.material:[mesh.material])byName.set(material.name,{material,mesh});});
 for(const material of data.materials){const source=byName.get(material.name);if(!source)throw new Error('Missing evaluated material '+material.name);material.softwareShader=getMaterialShaderSources(source.material,{object:{geometry:source.mesh.geometry},name:material.name,shadowMapEnabled:false,fog:false,useFog:false});}
 fs.writeFileSync(path.join(directory,'standing.json'),JSON.stringify(data));
 const head=rider.parts.headGraft[lod==='high'?'root':'lowRoot'];skinnedShaders.push(getMaterialShaderSources(head.material,{object:head,name:'hinako-hair-'+lod}));report.levels.push({lod,seam:rider.parts.headGraft.auditSeam(lod),material:head.material.userData.hinakoHair,faceVisible:rider.parts.face.metrics.visible,vertices:head.geometry.attributes.position.count,triangles:head.geometry.index.count/3});
}
fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));fs.writeFileSync(path.join(out,'skinned-shaders.json'),JSON.stringify(skinnedShaders));console.log(JSON.stringify(report));rider.dispose();
