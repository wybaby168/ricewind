// Verify what is actually on disk. Rebuilding in this check would conceal stale output.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import path from 'node:path';
import {gunzipSync} from 'node:zlib';
import {Script} from 'node:vm';
import {inspect} from '../scripts/pack-character.mjs';
import {loadImage} from '@napi-rs/canvas';

const version=JSON.parse(fs.readFileSync('package.json')).version;
const sha=data=>crypto.createHash('sha256').update(data).digest('hex');
const read=file=>fs.readFileSync(file);
const load=file=>read(file).toString();
const host=load('dist/index.html'),offline=load('dist/ricewind.html');
const payload=html=>JSON.parse(html.match(/<script id="ricewind-assets" type="application\/json">([^<]+)<\/script>/)[1]);
const web=payload(host),self=payload(offline);
assert.equal(web.version,version);assert.equal(self.version,version);
assert.equal(offline,load('standalone/ricewind.html'));
assert(!/<script\b[^>]*\bsrc=|<(?:img|iframe|link|video|audio|source)\b[^>]*\b(?:src|href)="(?!data:)/i.test(offline));
const artifacts={};
function get(url) {
  assert(/^\.\/assets\/[\w-]+-[0-9a-f]{12}\.(bin|webp|js)$/.test(url),url);
  const bytes=read(path.join('dist',url));
  const hash=sha(bytes);assert(url.includes(hash.slice(0,12)));
  artifacts[url]={bytes:bytes.length,sha256:hash};
  return bytes;
}
const scriptURL=host.match(/<script src="([^"]+)"/)[1],game=get(scriptURL).toString();
new Script(game);
const solver=JSON.parse(game.match(/window\.RICEWIND_DNA=(\{[^;]+\});/)[1]);
assert.deepEqual(solver.muscles,JSON.parse(load('src/metahuman/muscles.json')));
assert.deepEqual(solver.profile,JSON.parse(load('src/metahuman/profile.json')));
assert(gunzipSync(Buffer.from(solver.wasm,'base64')).equals(read('src/metahuman/openriglogic.wasm')));
assert(Buffer.from(solver.dna,'base64').equals(read('src/metahuman/hinako.dna')));
assert(game.includes(load('third_party/OpenRigLogic-LICENSE.txt')));
assert(offline.includes(game.replace(/<\/script/gi,'<\\/script')));
const pcm=JSON.parse(game.match(/window\.RICEWIND_PCM=(\{[^;]+\});/)[1]),audio={};
for(const name of ['greeting','breath']){
  const wav=read('src/assets/hinako-'+name+'.wav'),data=Buffer.from(pcm[name],'base64');
  assert(wav.subarray(44).equals(data));
  assert.equal(wav.readUInt32LE(24),24000);
  audio[name]={sha256:sha(wav),duration:data.length/48000};
}
const build=load('build.mjs');
const parts=JSON.parse(build.match(/const parts=(\[[^;]+\]);/)[1].replaceAll("'",'"'));
assert(game.endsWith(parts.map(p=>load('src/'+p)).join('\n')));
const [before,after]=load('src/ui.html').replace('</head>','<link rel="icon" href="data:,">\n</head>').split('<!-- ENGINE_AND_GAME -->');
for(const html of [host,offline])assert(html.startsWith(before)&&html.endsWith(after));
assert.equal(Object.keys(web.textures).length,8);
for(const [key,url] of Object.entries(web.textures)){
  const bytes=get(url);
  assert(bytes.equals(read('src/assets/'+key+'.webp')));
  assert.equal('data:image/webp;base64,'+bytes.toString('base64'),self.textures[key]);
}
const modelFiles={rig:'hinako-game.glb',head:'hinako-head-v21.glb',hair:'hinako-bob-v21.glb',oral:'hinako-oral.glb'};
const profiles={};
for(const profile of ['desktop','mobile']){
  const files=[scriptURL,...Object.values(web.textures),...Object.values(web[profile])];
  const details=profiles[profile]={bytes:Buffer.byteLength(host)+files.reduce((n,f)=>n+get(f).length,0),models:{}};
  for(const [key,name] of Object.entries(modelFiles)){
    const compressed=get(web[profile][key]);
    if(profile==='desktop')assert(compressed.equals(Buffer.from(self.embedded[key],'base64')));
    const original=read('src/assets/'+name),{doc:src,views:base}=inspect(original);
    const {doc,views}=inspect(gunzipSync(compressed));
    if(key==='hair') {
      assert.equal(doc.meshes.length,2);
      assert.equal(doc.nodes.length,src.nodes.length);
      assert.deepEqual(doc.extras,src.extras);
      assert.equal(doc.extras.hinakoPreparedWig.version,14);
      const wig=doc.extras.hinakoPreparedWig;
      assert.equal(wig.guideScriptSHA256,sha(read('scripts/groom-v14.py')));
      assert.equal(wig.sourceSHA256,sha(read('src/assets/hinako-bob-v13.glb')));
      assert(['fringe','side-left','side-right','rear'].every(part=>wig.guides[part].length>0));
      const guideCount=['fringe','side-left','side-right','rear'].reduce((n,p)=>n+wig.guides[p].length,0);
      let preservedViews=0;
      for(const [i,n] of doc.nodes.entries()){
        const source=src.nodes[i],prim=src.meshes[source.mesh].primitives[0];
        assert.equal(n.name,source.name);
        if(source.extras.hinakoHairModule!=='roots'){
          assert.equal(n.mesh,undefined);
          const {min,max}=src.accessors[prim.attributes.POSITION];
          assert.deepEqual(n.extras,{...source.extras,hinakoGuideBounds:{min,max}});
          continue;
        }
        assert.deepEqual(n.extras,source.extras);
        const target=doc.meshes[n.mesh].primitives[0];
        const reference={...prim.attributes,indices:prim.indices};
        for(const [attribute,index] of Object.entries({...target.attributes,indices:target.indices})){
          const a=doc.accessors[index],b=src.accessors[reference[attribute]];
          assert.deepEqual({...a,bufferView:b.bufferView},b);
          assert(views[a.bufferView].equals(base[b.bufferView]));
          preservedViews++;
        }
      }
      assert.equal(preservedViews,views.length);
      assert.equal(preservedViews,20);
      details.models[key]={sourceSHA256:sha(original),preservedViews,guideBounds:8,guideCount};
      continue;
    }
    for(const property of ['accessors','nodes','meshes','animations','skins'])assert.deepEqual(doc[property],src[property]);
    assert(!doc.buffers[0].uri);
    const imgs=new Set((doc.images||[]).map(i=>i.bufferView));
    const sizes=[];
    for(const image of doc.images||[]){
      assert(!image.uri);
      const bitmap=await loadImage(views[image.bufferView]);
      assert(bitmap.width>0&&bitmap.height>0);
      sizes.push([bitmap.width,bitmap.height]);
    }
    assert.equal(views.length,base.length);
    views.forEach((v,i)=>{if(!imgs.has(i))assert(v.equals(base[i]),'changed geometry, animation or binding in '+name);});
    details.models[key]={sourceSHA256:sha(original),imageSizes:sizes,preservedViews:views.length-imgs.size};
  }
}
const edition=Number(version.split('.')[0]);
const staticHead=JSON.parse(load('art/hinako-head-modules-v'+edition+'.json'));
assert.equal(staticHead.version,edition);
assert(staticHead.passed&&staticHead.modules.length===18);
assert.equal(sha(read('art/'+staticHead.file)),staticHead.sha256);
for(const [file,expected] of Object.entries(staticHead.sourceHashes))assert.equal(sha(read(file)),expected,file);
assert.equal(inspect(read('src/assets/'+modelFiles.hair)).doc.extras.hinakoPreparedWig.headSHA256,profiles.desktop.models.head.sourceSHA256);
assert.deepEqual(fs.readdirSync('dist/assets').sort(),Object.keys(artifacts).map(f=>path.basename(f)).sort());
assert.deepEqual(fs.readdirSync('dist').filter(n=>n!=='.DS_Store').sort(),['.nojekyll','assets','index.html','ricewind.html']);
const summary={version,passed:true,hostBytes:Buffer.byteLength(host),indexSHA256:sha(host),profiles,
  offline:{bytes:Buffer.byteLength(offline),sha256:sha(offline)},sourceModules:parts.length,audio,artifacts};
const output='validation-v'+edition;
fs.mkdirSync(output,{recursive:true});
fs.writeFileSync(output+'/package.json',JSON.stringify(summary,null,2)+'\n');
console.log({passed:true,version,desktop:profiles.desktop.bytes,mobile:profiles.mobile.bytes,offline:summary.offline.bytes});
