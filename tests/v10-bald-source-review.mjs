// Actual source head GLB, one LOD at a time, FrontSide/culling review.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {THREE as T,loadGLTF,root} from './character-runtime.mjs';
import {makeExporter} from './v7-export-utils.mjs';
import {getMaterialShaderSources} from './shader-source-r170.mjs';
const out=path.resolve(process.argv[2]||path.join(root,'validation-v10/bald-head/source-gles'));
fs.mkdirSync(out,{recursive:true});
const file=path.join(root,'src/assets/hinako-head-v10.glb');
const loaded=await loadGLTF(file),group=loaded.scene;
group.traverse(mesh=>{if(!mesh.isMesh)return;mesh.visible=mesh.userData.hinakoSourceLOD==='high';mesh.material=mesh.material.clone();mesh.material.side=T.FrontSide;});
group.updateMatrixWorld(true);
const exporter=makeExporter(out),data=await exporter.exportScene(group,{poseName:'bald-source',headFocus:[0,.786,.010],scope:'Single high source mesh; FrontSide, culling on; no hair, facial rig or cast shadows'});
const mats=new Map();group.traverse(mesh=>{if(mesh.isMesh)mats.set(mesh.material.name,{mesh,material:mesh.material});});
for(const material of data.materials){const {mesh,material:source}=mats.get(material.name);material.softwareShader=getMaterialShaderSources(source,{object:{geometry:mesh.geometry},name:material.name,shadowMapEnabled:false,numDirLightShadows:0,fog:false,useFog:false,toneMapping:T.AgXToneMapping});}
data.sourceSHA256=crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
fs.writeFileSync(path.join(out,'scene.json'),JSON.stringify(data));
console.log(JSON.stringify({out,sourceSHA256:data.sourceSHA256,visibleMeshes:data.meshes.length,side:data.materials.map(m=>m.side)}));
