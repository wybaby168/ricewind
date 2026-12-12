// Real-time production body sequence for V9 idle review. Excludes face/hair
// close-up judgement: those are reviewed separately with their own shaders.
import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';
import {THREE as T,createCharacter,root} from './character-runtime.mjs';
import {makeExporter} from './v7-export-utils.mjs';
import {getMaterialShaderSources} from './shader-source-r170.mjs';
const out=path.resolve(process.argv[2]||path.resolve(root,'../../idle-v9'));fs.mkdirSync(out,{recursive:true});
const r=await createCharacter();r.bike.visible=false;const exporter=makeExporter(out),fps=20,count=94,start=1;let time=0,layout=null,base=null;const frames=[];
for(let f=0;f<count;f++){
 const target=start+f/fps;while(time<target-1e-9){const dt=Math.min(1/60,target-time);time+=dt;r.updateWalk({speed:0,heading:0,windSpeed:0,cameraDistance:9,quality:'high'},dt,time);}
 const hidden=[];r.group.traverse(m=>{if(m.isMesh&&m!==r.parts.meshes[0]&&m.visible){hidden.push(m);m.visible=false;}});
 const data=await exporter.exportScene(r.group,{poseName:'idle',headFocus:[0,.645,.025]});for(const m of hidden)m.visible=true;
 // Body mesh alone contains the shoulders, both arms, skirt and actual shoes.
 // Only referenced vertices matter: its unused bind head vertices are not drawn.
 data.meshes=data.meshes.filter(m=>m.indices.some(i=>m.positions[i*3+1]<1.20));
 const chunks=[],shape=[];let offset=0;for(const mesh of data.meshes){const positions=new Float32Array(mesh.positions),normals=new Float32Array(mesh.normals);chunks.push(Buffer.from(positions.buffer),Buffer.from(normals.buffer));shape.push({name:mesh.name,position:offset,normal:offset+positions.length,count:positions.length});offset+=positions.length+normals.length;}
 if(!layout){layout=shape;const byName=new Map();r.group.traverseVisible(mesh=>{if(mesh.isMesh)for(const material of Array.isArray(mesh.material)?mesh.material:[mesh.material])byName.set(material.name,{material,mesh});});const used=new Set(data.meshes.flatMap(m=>m.materials)),remap=new Map(),materials=[];for(const i of used){remap.set(i,materials.length);const material=data.materials[i],source=byName.get(material.name);material.softwareShader=getMaterialShaderSources(source.material,{object:{geometry:source.mesh.geometry},name:material.name,toneMapping:T.AgXToneMapping,shadowMapEnabled:false,numDirLightShadows:0,fog:false,useFog:false});materials.push(material);}for(const mesh of data.meshes)mesh.materials=mesh.materials.map(i=>remap.get(i));data.materials=materials;base=data;fs.writeFileSync(path.join(out,'base.json'),JSON.stringify(data));}
 else if(JSON.stringify(shape)!==JSON.stringify(layout))throw new Error('Body mesh layout changed during idle');
 const file=String(f).padStart(3,'0')+'.bin';fs.writeFileSync(path.join(out,file),Buffer.concat(chunks));frames.push({file,time,bodyWeight:r.metrics.idleBodyWeight,breath:r.metrics.idleBreath,hip:r.parts.bones.hips.getWorldPosition(new T.Vector3()).toArray(),action:r.metrics.idleAction});
}
const sequence={name:'V9 idle body review',source:'Actual evaluated production body meshes and actual Three r170 material shader; fixed camera, no motion exaggeration',browserCapture:false,faceEvaluation:false,fps,duration:count/fps,layout,frames,sourceSHA256:crypto.createHash('sha256').update(fs.readFileSync(path.join(root,'src/meshy-character.js'))).digest('hex'),triangles:base.meshes.reduce((sum,m)=>sum+m.indices.length/3,0)};fs.writeFileSync(path.join(out,'sequence.json'),JSON.stringify(sequence,null,2));r.dispose();console.log(JSON.stringify({out,frames:count,duration:count/fps,triangles:sequence.triangles,meshes:base.meshes.map(m=>m.name)}));
