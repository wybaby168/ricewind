import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
const require=createRequire(import.meta.url);
// Resolve the pinned project dependency on ordinary developer machines.
// Retain the managed-runtime fallback for earlier audit environments.
let canvasModule;
try { canvasModule=require('@napi-rs/canvas'); }
catch(error) {
  const runtimeModules=process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES;
  if(!runtimeModules) throw new Error('Missing @napi-rs/canvas. Run npm ci in the project root.',{cause:error});
  canvasModule=require(path.join(runtimeModules,'@napi-rs/canvas'));
}
const {createCanvas,loadImage}=canvasModule;
export const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
globalThis.self=globalThis;
globalThis.window={THREE};
globalThis.document={createElement:name=>{if(name==='canvas')return createCanvas(1,1);throw new Error('Unsupported audit element '+name);}};
globalThis.createImageBitmap=async blob=>loadImage(Buffer.from(await blob.arrayBuffer()));
globalThis.ProgressEvent=class ProgressEvent{constructor(type,values={}){this.type=type;Object.assign(this,values);}};
export {THREE,createCanvas,loadImage};
export async function loadGLTF(file){const data=fs.readFileSync(file);return new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'');}
export const sourceRoot=path.resolve(process.env.HINAKO_SOURCE_DIR||path.join(root,'src'));
export const artVersion=({12:12,13:13,14:14,16:16,17:17,18:18,20:20,21:21,22:22,23:23,24:24})[process.env.RICEWIND_ART_VERSION]||11;
export const validationDir=process.env.RICEWIND_VALIDATION_DIR||'validation-v'+artVersion;
// V14 keeps the V13 facial topology and the paired V13 eyelid anchors.
// V24 builds both eyelids and canthi dynamically on the registered V22 head.
export const headVersion=artVersion===14?13:artVersion>=23?22:artVersion;
export const headAssetPath=path.resolve(process.env.HINAKO_HEAD_ASSET||path.join(sourceRoot,'assets/hinako-head-v'+headVersion+'.glb'));
export const hairAssetPath=path.resolve(process.env.HINAKO_HAIR_ASSET||path.join(sourceRoot,'assets/hinako-bob-v'+(artVersion>=23?22:artVersion)+'.glb'));
if(artVersion>=18 && fs.existsSync(path.join(sourceRoot,'metahuman.js'))){
 const {packFace}=await import('../scripts/pack-face.mjs');
 window.RICEWIND_DNA=packFace(sourceRoot);
 window.RICEWIND_LOADERS=await import('three/addons/libs/fflate.module.js');
 vm.runInThisContext(fs.readFileSync(path.join(sourceRoot,'metahuman.js'),'utf8'),{filename:'metahuman.js'});
 await window.HinakoRig.ready;
 if(window.HinakoRig.backend!=='OpenRigLogic')throw Error('Unable to evaluate DNA');
}
export async function createCharacter(file=path.join(sourceRoot,'assets/hinako-game.glb')){
 for(const name of ['meshy-appearance.js','hair-material.js','hair-modules.js','meshy-head.js','facial-landmarks.js','meshy-mouth.js','eye-parts.js','facial-rig.js','secondary-motion.js','meshy-character.js','rider.js']){const modulePath=path.join(sourceRoot,name);if(fs.existsSync(modulePath))vm.runInThisContext(fs.readFileSync(modulePath,'utf8'),{filename:name});}
 const rig=await loadGLTF(file),toneTexture=artVersion>=12?null:new THREE.Texture(await loadImage(path.join(sourceRoot,'assets/hinako-tone.jpg')));if(toneTexture){toneTexture.colorSpace=THREE.SRGBColorSpace;toneTexture.flipY=false;toneTexture.needsUpdate=true;}
 const clip=name=>({animations:rig.animations.filter(c=>c.name===name||c.name.startsWith(name+'_'))});
 const headPath=headAssetPath,head=fs.existsSync(headPath)?await loadGLTF(headPath):null;
 const hairPath=hairAssetPath,hair=fs.existsSync(hairPath)?await loadGLTF(hairPath):null;
 const oralPath=path.join(sourceRoot,'assets/hinako-oral.glb'),oral=fs.existsSync(oralPath)?await loadGLTF(oralPath):null;
 return window.createRider(THREE,{meshy:{rig,head,hair,oral,walk:clip('walk'),run:clip('run'),idle:clip('idle'),toneTexture}});
}
