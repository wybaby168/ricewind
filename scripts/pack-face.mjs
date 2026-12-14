// Bundle the verified Epic runtime once. Both the hosted and the file:// build
// can start it in parallel with GLB decoding without a separate network fetch.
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
 return {profile,wasm:gzipSync(wasm,{level:9}).toString('base64'),dna:dna.toString('base64')};
}
