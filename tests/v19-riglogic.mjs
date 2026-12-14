import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {packFace} from '../scripts/pack-face.mjs';
import {gunzipSync} from 'node:zlib';
import vm from 'node:vm';
const hash=b=>createHash('sha256').update(b).digest('hex');
const dna='src/metahuman/hinako.dna',wasm='src/metahuman/openriglogic.wasm';
const module=new WebAssembly.Module(readFileSync(wasm));
assert.deepEqual(WebAssembly.Module.imports(module),[]);
const window={RICEWIND_DNA:packFace(),RICEWIND_LOADERS:{gunzipSync}};
const run=()=>vm.runInNewContext(readFileSync('src/metahuman.js','utf8'),{window,WebAssembly,atob,Uint8Array,Float32Array,console});
run();await window.HinakoRig.ready;
const rig=window.HinakoRig;
assert.equal(rig.backend,'OpenRigLogic');
assert.deepEqual(rig.profile,JSON.parse(readFileSync('validation-v19/creator.json')).profileMm);
const names=readFileSync(dna).toString('latin1').match(/CTRL_expressions\.[a-zA-Z]+/g);
assert.equal(new Set(names).size,20);
assert(names.includes('CTRL_expressions.tongueUp'));
const size=1024,x=new Float32Array(20*size),y=new Float32Array(64*size);
const pairs=[[2,4],[3,5],[2,10],[3,10],[0,15],[1,15],[10,11],[10,18]];
let seed=91821,maximum=0;
for(let f=0;f<size;f++){
 const channels=x.subarray(20*f,20*(f+1));
 for(let i=0;i<20;i++)channels[i]=f<2?0:f<42?Number(Math.floor(f/2)-1===i):(seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296;
 const result=rig.solve(channels,f%2);
 const expected=new Float32Array(64);
 expected.set(channels);
 pairs.forEach(([a,b],i)=>expected[20+i]=channels[a]*channels[b]);
 expected[40]=5*channels[10];
 expected[49]=expected[58]=5.729578*(channels[15]-channels[14]);
 expected[50]=expected[59]=9.167325*(channels[16]-channels[17]);
 y.set(result,f*64);
 for(let j=0;j<64;j++)maximum=Math.max(maximum,Math.abs(result[j]-expected[j]));
}
assert(maximum<2e-6);
const report={backend:rig.backend,version:rig.version,samples:size,lods:2,raw:names,correctiveTerms:pairs,joints:4,geometryInDNA:false,
 dna:hash(readFileSync(dna)),wasm:hash(readFileSync(wasm)),outputs:hash(y),maximumError:maximum};
if(process.argv[2]){
 const dir=mkdtempSync(path.join(tmpdir(),'ricewind-')),a=path.join(dir,'in.bin'),b=path.join(dir,'out.bin');
 try{
  writeFileSync(a,x);execFileSync(process.argv[2],[dna,a,b]);
  const bytes=readFileSync(b),native=new Float32Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/4);
  assert.equal(native.length,y.length);
  let error=0;for(let i=0;i<y.length;i++)error=Math.max(error,Math.abs(y[i]-native[i]));
  assert(error<2e-6);report.nativeMaximumError=error;
 }finally{rmSync(dir,{recursive:true});}
}
// An offline browser can intentionally disable WASM. It must still have
// access to the stitched procedural face without trying another download.
const fallback={RICEWIND_DNA:packFace(),RICEWIND_LOADERS:{gunzipSync}};
vm.runInNewContext(readFileSync('src/metahuman.js','utf8'),{window:fallback,WebAssembly:undefined,atob,Uint8Array,Float32Array,console:{warn(){}}});
await fallback.HinakoRig.ready;
assert.equal(fallback.HinakoRig.backend,'procedural');
assert.equal(fallback.createHinakoChannels().solve(0,0,0,0,0),null);
assert(!('RICEWIND_DNA' in fallback));
const clean=JSON.stringify(report,null,2)+'\n';
if(process.argv[2])writeFileSync('validation-v19/riglogic.json',clean);
else for(const key of ['dna','wasm','outputs'])assert.equal(JSON.parse(readFileSync('validation-v19/riglogic.json'))[key],report[key]);
console.log({backend:report.backend,samples:size,maximum,native:report.nativeMaximumError});
