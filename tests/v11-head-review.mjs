// Production character export for direct Three r170 shader portrait review.
// Evaluated real meshes; renderer is offline Mesa GLES, not a browser capture.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {THREE as T,createCharacter,root,sourceRoot,headAssetPath,hairAssetPath} from './character-runtime.mjs';
import {makeExporter} from './v7-export-utils.mjs';
import {getMaterialShaderSources} from './shader-source-r170.mjs';
const out=path.resolve(process.argv[2]||path.join(root,'validation-v11/head-review'));
const requested=new Set((process.argv[3]||'neutral,blink,greeting,low').split(','));
fs.mkdirSync(out,{recursive:true});
const sourceHashes=Object.fromEntries(['facial-landmarks.js','hair-modules.js','hair-material.js','meshy-head.js','meshy-mouth.js','eye-parts.js','facial-rig.js','secondary-motion.js','meshy-character.js'].map(name=>[name,crypto.createHash('sha256').update(fs.readFileSync(path.join(sourceRoot,name))).digest('hex')]));
const assetHashes=Object.fromEntries([path.join(sourceRoot,'assets/hinako-game.glb'),headAssetPath,hairAssetPath,path.join(sourceRoot,'assets/hinako-oral.glb')].map(file=>[path.basename(file),crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')]));
const rider=await createCharacter();rider.bike.visible=false;
const materialMode=process.env.HINAKO_REVIEW_MATERIAL||'production';
if(!['production','clay','albedo'].includes(materialMode))throw new Error('Unknown review material mode');
if(materialMode!=='production')rider.group.traverse(mesh=>{if(!mesh.isMesh||!mesh.userData.hinakoSkinOnly)return;const original=mesh.material;const material=materialMode==='clay'?new T.MeshStandardMaterial({color:0xc1b8ac,roughness:.65,side:original.side}):new T.MeshBasicMaterial({map:original.map,color:original.color,side:original.side,toneMapped:false});material.name='Diagnostic '+materialMode+' '+original.name;mesh.material=material;});
const exporter=makeExporter(out);
const report={version:11,kind:'evaluated production head, hair, facial articulation and actual material shaders',materialMode,browserRender:false,toneMapping:'AgX, exposure 1.02; controlled inspection illumination',sourceHashes,assetHashes,proportions:rider.parts.headGraft.metrics.proportions,hair:rider.parts.headGraft.metrics.hair,poses:[]};
const shaders=new Map();
const poses=[{name:'bald',lod:'high',hair:false,expression:{blink:0,gazeX:0,gazeY:0,mouthOpen:0}},{name:'gaze-left',lod:'high',expression:{blink:0,gazeX:-.10,gazeY:0,mouthOpen:0}},{name:'gaze-right',lod:'high',expression:{blink:0,gazeX:.10,gazeY:0,mouthOpen:0}},{name:'half-blink',lod:'high',expression:{blink:.5,gazeX:0,gazeY:0,mouthOpen:0}},{name:'wind',lod:'high',wind:9,expression:{blink:0,gazeX:0,gazeY:0,mouthOpen:0}},{name:'neutral',lod:'high',expression:{blink:0,gazeX:0,gazeY:0,mouthOpen:0}},{name:'blink',lod:'high',expression:{blink:1,gazeX:0,gazeY:0,mouthOpen:0}},{name:'greeting',lod:'high',expression:{blink:0,gazeX:.02,gazeY:0,mouthOpen:.22}},{name:'oral-open',lod:'high',expression:{blink:0,gazeX:0,gazeY:0,mouthOpen:.65}},{name:'low',lod:'low',expression:{blink:0,gazeX:0,gazeY:0,mouthOpen:0}}];
let time=0;
for(const pose of poses){
 if(!requested.has(pose.name))continue;
 for(const name of rider.parts.headGraft.hairModules?.metrics.modules||[])rider.parts.headGraft.hairModules.setModuleVisible(name,pose.hair!==false);
 for(let i=0;i<44;i++){time+=1/60;rider.updateWalk({speed:0,heading:0,windSpeed:pose.wind||0,windDirection:.7,cameraDistance:pose.lod==='high'?2:9},1/60,time);}
 rider.parts.face?.setExpression?.(pose.expression);
 const directory=path.join(out,pose.name);fs.mkdirSync(directory,{recursive:true});
 const data=await exporter.exportScene(rider.group,{poseName:pose.name,materialMode,lod:pose.lod,expression:pose.expression,headFocus:rider.getHeadPosition(new T.Vector3()).add(new T.Vector3(0,.030,.012)).toArray()});
 const byName=new Map();rider.group.traverse(mesh=>{if(mesh.isMesh)for(const material of Array.isArray(mesh.material)?mesh.material:[mesh.material])byName.set(material.name,{material,mesh});});
 for(const material of data.materials){const source=byName.get(material.name);if(!source)throw new Error('Missing production material '+material.name);material.softwareShader=getMaterialShaderSources(source.material,{object:{geometry:source.mesh.geometry},name:material.name,shadowMapEnabled:false,numDirLightShadows:0,fog:false,useFog:false,toneMapping:T.AgXToneMapping});if(!shaders.has(material.name))shaders.set(material.name,getMaterialShaderSources(source.material,{object:source.mesh,name:material.name,toneMapping:T.AgXToneMapping}));}
 fs.writeFileSync(path.join(directory,'scene.json'),JSON.stringify(data,(key,value)=>key==='file'&&typeof value==='string'&&value.startsWith('textures/')?'../'+value:value));
 report.poses.push({pose:pose.name,lod:pose.lod,seam:rider.parts.headGraft.auditSeam(pose.lod),visibleMeshes:data.meshes.map(m=>({name:m.name,triangles:m.indices.length/3})),facial:{...rider.parts.face.metrics}});
 console.log('Exported '+pose.name);
}
fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
fs.writeFileSync(path.join(out,'shaders.json'),JSON.stringify([...shaders.values()]));
rider.dispose();console.log(JSON.stringify({output:out,poses:report.poses.length,shaders:shaders.size}));
