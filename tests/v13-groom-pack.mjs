// Prove equivalence at the point where guide curves become real GPU buffers.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {packModel} from '../scripts/pack-character.mjs';
process.env.RICEWIND_ART_VERSION??='13';
const {createCharacter,sourceRoot,validationDir,hairAssetPath}=await import('./character-runtime.mjs');
const sha=b=>createHash('sha256').update(b).digest('hex');
const source=fs.readFileSync(hairAssetPath);
const packed=await packModel('hair',source,'mobile');
const compact=gunzipSync(packed);
const glb=await new GLTFLoader().parseAsync(compact.buffer.slice(compact.byteOffset,compact.byteOffset+compact.length),'');
const baseline=await createCharacter();
const create=window.createRider;
// Reuse the same production preparation for the release blob and the
// source. Only the representation of the authoring envelopes changes.
const details=rig=>rig.parts.headGraft.hairModules.levels.flatMap(level=>level.modules.map(mesh=>{
 const g=mesh.geometry;
 const attrs=[g.index,...Object.keys(g.attributes).sort().map(key=>g.attributes[key])];
 const hash=createHash('sha256');
 for(const a of attrs)hash.update(Buffer.from(a.array.buffer,a.array.byteOffset,a.array.byteLength));
 return {level:level.lod,part:mesh.userData.hinakoHairModule,vertices:g.attributes.position.count,triangles:g.index.count/3,sha256:hash.digest('hex')};
}));
const reference=details(baseline);
baseline.dispose();
const {loadGLTF,headAssetPath}=await import('./character-runtime.mjs');
const [rig,head,oral]=await Promise.all(['hinako-game.glb',headAssetPath,'hinako-oral.glb'].map(f=>loadGLTF(path.resolve(sourceRoot,'assets',f))));
const clip=name=>({animations:rig.animations.filter(c=>c.name===name||c.name.startsWith(name+'_'))});
const result=create(window.THREE,{meshy:{rig,head,hair:glb,oral,walk:clip('walk'),run:clip('run'),idle:clip('idle'),toneTexture:null}});
const actual=details(result);
assert.equal(actual.length,10);
assert.deepEqual(actual,reference);
const report={passed:true,rawBytes:source.length,packedBytes:packed.length,packedSHA256:sha(packed),sourceSHA256:sha(source),gpuBufferMatches:actual};
fs.mkdirSync(validationDir,{recursive:true});
fs.writeFileSync(path.join(validationDir,'groom-pack.json'),JSON.stringify(report,null,2)+'\n');
result.dispose();
console.log({packed:packed.length,matches:actual.length});
