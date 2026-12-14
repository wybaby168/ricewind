// Bundle the verified Epic runtime once. Both the hosted and the file:// build
// can start it in parallel with GLB decoding without a separate network fetch.
import {createHash} from 'node:crypto';
import {inspect} from './pack-character.mjs';
import {gzipSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
import path from 'node:path';
export function packFace(source='src'){
 const read=f=>readFileSync(path.join(source,'metahuman',f));
 const wasm=read('openriglogic.wasm'),dna=read('hinako.dna');
 if(wasm.readUInt32LE(0)!==0x6d736100||dna.subarray(0,3).toString()!=='DNA')throw Error('Invalid facial rig');
 const profile=JSON.parse(read('profile.json').toString());
 for(const [name,count,min,max] of [['browHeight',2,7,22],['cheekHeight',2,35,65],['alarWidth',1,19,42],['lipWidth',1,34,67]]){
  const values=profile[name];
  if(!Array.isArray(values)||values.length!==count||!values.every(v=>Number.isFinite(v)&&v>=min&&v<=max))throw Error('Invalid Creator dimension '+name);
 }
 const muscles=JSON.parse(read('muscles.json'));
 for(const key of ['brow','cheek','breath']){
  const {values,cols,rows,steps}=muscles[key];
  if(!Number.isInteger(steps)||steps<1||values.length!==cols*rows*3||!values.every(v=>Number.isInteger(v)&&Math.abs(v)<800))throw Error('Invalid muscle grid '+key);
 }
 const {doc,views}=inspect(readFileSync(path.join(source,'assets/hinako-head-v21.glb')));
 for(const n of doc.nodes){
  const a=doc.accessors[doc.meshes[n.mesh].primitives[0].attributes.POSITION];
  const meta=n.extras.hinakoSurface;
  const hash=createHash('sha256').update(views[a.bufferView]).digest('hex');
  if(meta.positions!==hash||meta.sha256!==muscles.surface||doc.extras.portrait20.sourceSHA256!==muscles.source)
   throw Error('MetaHuman geometry and expressions must come from the same sculpt');
 }
 return {profile,muscles,wasm:gzipSync(wasm,{level:9}).toString('base64'),dna:dna.toString('base64')};
}
