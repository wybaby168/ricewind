import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {Script} from 'node:vm';
import {build} from 'esbuild';
import {packFace} from './scripts/pack-face.mjs';
import {packModel} from './scripts/pack-character.mjs';

const root=process.cwd();
const source=process.env.RICEWIND_SOURCE_DIR||path.join(root,'src');
const dist=path.join(root,'dist');
const version=JSON.parse(fs.readFileSync('package.json')).version;
const sha=data=>crypto.createHash('sha256').update(data).digest('hex');
const read=file=>fs.readFileSync(path.join(source,file));
const parts=['vegetation.js','landscape.js','world.js','meshy-appearance.js','hair-material.js','hair-modules.js','meshy-head.js','facial-landmarks.js','metahuman.js','meshy-mouth.js','eye-parts.js','facial-rig.js','secondary-motion.js','meshy-character.js','rider.js','physics.js','gameplay.js','soundscape.js','hinako-breath.js','hinako-voice.js','summer-light.js','main.js'];
const assetNames=['bark','road','wood','roof','ground','fabric','hair','mountainPanorama'];
const models={rig:'hinako-game.glb',head:'hinako-head-v18.glb',hair:'hinako-bob-v18.glb',oral:'hinako-oral.glb'};
const engine=await build({stdin:{contents:`import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {gunzipSync} from 'three/addons/libs/fflate.module.js';
window.THREE=THREE;
window.RICEWIND_FX={EffectComposer,RenderPass,OutputPass};
window.RICEWIND_LOADERS={GLTFLoader,gunzipSync};`,resolveDir:root},bundle:true,format:'iife',minify:true,write:false,target:['es2020'],legalComments:'inline'});
// Canonical WAV files are packed as PCM, so the first syllable is ready
// even on a slow connection or a file:// launch.
function pcm(name){
  const wav=read('assets/hinako-'+name+'.wav');
  if(wav.toString('ascii',0,4)!=='RIFF'||wav.toString('ascii',8,16)!=='WAVEfmt '||
     wav.readUInt32LE(16)!==16||wav.readUInt16LE(20)!==1||wav.readUInt16LE(22)!==1||
     wav.readUInt32LE(24)!==24000||wav.readUInt16LE(34)!==16||
     wav.toString('ascii',36,40)!=='data'||wav.readUInt32LE(40)!==wav.length-44||wav.length%2)
    throw Error('Expected 24 kHz mono 16-bit PCM WAV for '+name);
  return wav.subarray(44).toString('base64');
}
const bank={greeting:pcm('greeting'),breath:pcm('breath')};
const epic='/*! '+fs.readFileSync('third_party/OpenRigLogic-LICENSE.txt','utf8')+' */';
const main=engine.outputFiles[0].text+'\n'+epic+'\nwindow.RICEWIND_DNA='+JSON.stringify(packFace(source))+';'+'\nwindow.RICEWIND_PCM='+JSON.stringify(bank)+';'+'\n'+parts.map(p=>read(p).toString()).join('\n');
new Script(main,{filename:'ricewind.js'});
const files=new Map();
function resource(key,extension,bytes) {
  const name='assets/'+key+'-'+sha(bytes).slice(0,12)+'.'+extension;
  files.set(name,bytes);
  return './'+name;
}
const textures={},embeddedTextures={},desktop={},mobile={},embedded={};
for(const key of assetNames){
  const bytes=read('assets/'+key+'.webp');
  textures[key]=resource(key,'webp',bytes);
  embeddedTextures[key]='data:image/webp;base64,'+bytes.toString('base64');
}
for(const [key,file] of Object.entries(models)){
  const raw=read('assets/'+file);
  const full=await packModel(key,raw,'desktop');
  const light=['rig','head'].includes(key)?await packModel(key,raw,'mobile'):full;
  desktop[key]=resource(key,'bin',full);
  mobile[key]=resource(key,'bin',light);
  embedded[key]=full.toString('base64');
}
const game=resource('ricewind','js',Buffer.from(main));
const safe=s=>s.replace(/<\/script/gi,'<\\/script');
const license=fs.readFileSync('node_modules/three/LICENSE','utf8');
const ui=read('ui.html').toString().replace('</head>','<link rel="icon" href="data:,">\n</head>');
function shell(manifest,script) {
  const data='<script id="ricewind-assets" type="application/json">'+safe(JSON.stringify({version,...manifest}))+'</script>';
  return Buffer.from(ui.replace('<!-- ENGINE_AND_GAME -->',()=>'<!--\nThree.js license:\n'+license+'\n-->\n'+data+'\n'+script));
}
const hosted=shell({textures,desktop,mobile},
  `<script>if(location.protocol==='file:')location.replace('./ricewind.html');</script>
<script src="${game}" defer onerror="document.getElementById('loading').style.display='none';document.getElementById('fatal').style.display='flex';document.getElementById('fatalDetail').textContent='游戏程序未能下载，请检查网络后重试。'"></script>`);
const offline=shell({textures:embeddedTextures,embedded},'<script>\n'+safe(main)+'\n</script>');
if(offline.length>=25*1024*1024)throw Error('Offline build exceeds 25 MiB');
fs.mkdirSync(path.join(dist,'assets'),{recursive:true});
fs.mkdirSync('standalone',{recursive:true});
for(const [filename,data] of files)fs.writeFileSync(path.join(dist,filename),data);
fs.writeFileSync(path.join(dist,'ricewind.html'),offline);
fs.writeFileSync('standalone/ricewind.html',offline);
fs.writeFileSync(path.join(dist,'index.html'),hosted);
// Only prune content-addressed files created by this build.
for(const file of fs.readdirSync(path.join(dist,'assets'))){
  if(/^[A-Za-z]+-[a-f0-9]{12}\.(bin|webp|js)$/.test(file)&&!files.has('assets/'+file))fs.unlinkSync(path.join(dist,'assets',file));
}
function bytesFor(profile) {
  return [game,...Object.values(textures),...Object.values(profile)].reduce((n,file)=>n+files.get(file.slice(2)).length,hosted.length);
}
console.log({version,shell:hosted.length,desktop:bytesFor(desktop),mobile:bytesFor(mobile),offline:offline.length});
