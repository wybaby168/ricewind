// Re-open the exported static GLB and inspect its standard glTF materials.
// This does not replace live-game or production shader review.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {THREE as T,loadGLTF,root} from './character-runtime.mjs';
import {makeExporter} from './v7-export-utils.mjs';
import {getMaterialShaderSources} from './shader-source-r170.mjs';
const input=path.join(root,'art/hinako-head-modules-v10.glb');
const out=path.resolve(process.argv[2]||path.join(root,'validation-v10/static-head'));
fs.mkdirSync(out,{recursive:true});
const loaded=await loadGLTF(input),group=loaded.scene,box=new T.Box3().setFromObject(group),focus=box.getCenter(new T.Vector3());
group.updateMatrixWorld(true);
const data=await makeExporter(out).exportScene(group,{poseName:'static-glb',headFocus:focus.toArray(),scope:'Reparsed static 17-module GLB and its standard glTF PBR materials; not browser or animated-game capture'});
const sources=new Map(),meshes=new Map();group.traverse(mesh=>{if(mesh.isMesh){sources.set(mesh.material.name,{mesh,material:mesh.material});meshes.set(mesh.name,mesh);}});
// The shared runtime exporter handles custom hair flow. A standard glTF
// anisotropic material instead consumes its authored TANGENT attribute.
for(const item of data.meshes){const tangent=meshes.get(item.name)?.geometry.attributes.tangent;if(tangent)item.extraAttributes.tangent={itemSize:4,values:Array.from(tangent.array)};}
for(const material of data.materials){const source=sources.get(material.name);material.softwareShader=getMaterialShaderSources(source.material,{object:{geometry:source.mesh.geometry},name:material.name,shadowMapEnabled:false,numDirLightShadows:0,fog:false,useFog:false,toneMapping:T.AgXToneMapping});}
data.sourceSHA256=crypto.createHash('sha256').update(fs.readFileSync(input)).digest('hex');
fs.writeFileSync(path.join(out,'scene.json'),JSON.stringify(data));
console.log(JSON.stringify({out,sourceSHA256:data.sourceSHA256,meshes:data.meshes.length,headFocus:focus.toArray()}));
