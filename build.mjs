import fs from 'node:fs';
import path from 'node:path';
import {Script} from 'node:vm';
import {build} from 'esbuild';
const root=process.cwd();
const source=process.env.RICEWIND_SOURCE_DIR||path.join(root,'src');
const three=await build({stdin:{contents:`import * as THREE from "three";
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
window.THREE=THREE;
window.RICEWIND_FX={EffectComposer,RenderPass,OutputPass};
window.RICEWIND_LOADERS={GLTFLoader};`,resolveDir:root},bundle:true,format:'iife',minify:true,write:false,target:['es2020'],legalComments:'inline'});
const parts=['vegetation.js','landscape.js','world.js','meshy-appearance.js','hair-material.js','hair-modules.js','meshy-head.js','facial-landmarks.js','meshy-mouth.js','eye-parts.js','facial-rig.js','secondary-motion.js','meshy-character.js','rider.js','physics.js','gameplay.js','soundscape.js','main.js'];
const assetNames=['bark','road','wood','roof','ground','fabric','hair','mountainPanorama'];
const assets=Object.fromEntries(assetNames.map(name=>[name,'data:image/webp;base64,'+fs.readFileSync(path.join(source,'assets',name+'.webp')).toString('base64')]));
assets.hinakoTone='data:image/jpeg;base64,'+fs.readFileSync(path.join(source,'assets','hinako-tone.jpg')).toString('base64');
const character=fs.readFileSync(path.join(source,'assets','hinako-game.glb')).toString('base64');
const head=fs.readFileSync(path.join(source,'assets','hinako-head-v11.glb')).toString('base64');
const hair=fs.readFileSync(path.join(source,'assets','hinako-bob-v11.glb')).toString('base64');
const oral=fs.readFileSync(path.join(source,'assets','hinako-oral.glb')).toString('base64');
const details='window.RICEWIND_HEAD_GLB='+JSON.stringify(head)+';\nwindow.RICEWIND_HAIR_GLB='+JSON.stringify(hair)+';\nwindow.RICEWIND_ORAL_GLB='+JSON.stringify(oral)+';\n';
const content=three.outputFiles[0].text+'\nwindow.RICEWIND_ASSET_DATA='+JSON.stringify(assets)+';\nwindow.RICEWIND_CHARACTER_GLB='+JSON.stringify(character)+';\n'+parts.map(p=>fs.readFileSync(path.join(source,p),'utf8')).join('\n');
const license=fs.readFileSync(path.join(root,'node_modules/three/LICENSE'),'utf8');
const ui=fs.readFileSync(path.join(source,'ui.html'),'utf8');
const safeScript=text=>text.replace(/<\/script/gi,'<\\/script');
const mainScript='<script>\n'+safeScript(content)+'\n</script>';
const detailsInline='<script id="hinako-details">\n'+safeScript(details)+'</script>\n';
const detailsExternal='<script id="hinako-details" src="./hinako-details.js"></script>\n';
const shell=detailsScript=>ui.replace('<!-- ENGINE_AND_GAME -->',()=>'<!--\nThree.js license:\n'+license+'\n-->\n'+detailsScript+mainScript);
const standalone= shell(detailsInline),html=shell(detailsExternal);
// The normal classic script blocks the following game script until its two
// model assignments are ready. The downloadable edition inlines those same bytes.
new Script(safeScript(details),{filename:'hinako-details.js'});
new Script(safeScript(content),{filename:'ricewind.html:inline-script'});
const hostedLimit=25*1024*1024;
for(const [name,data]of [['index.html',html],['ricewind.html',html],['hinako-details.js',details]]){
  if(Buffer.byteLength(data)>=hostedLimit)throw new Error(name+' exceeds the 25 MiB hosted-file limit.');
}
fs.mkdirSync('dist',{recursive:true});
fs.writeFileSync('dist/index.html',html);
fs.writeFileSync('dist/ricewind.html',html);
fs.writeFileSync('dist/hinako-details.js',details);
fs.copyFileSync('art/hinako-head-modules-v11.glb','dist/hinako-head-modules-v11.glb');
fs.mkdirSync('standalone',{recursive:true});
fs.writeFileSync('standalone/ricewind.html',standalone);
fs.mkdirSync('src',{recursive:true});
if(path.resolve(source)!==path.join(root,'src')){
  for(const p of [...parts,'ui.html','head-design.json'])fs.copyFileSync(path.join(source,p),path.join(root,'src',p));
  fs.cpSync(path.join(source,'assets'),path.join(root,'src','assets'),{recursive:true});
  if(fs.existsSync(path.join(source,'references')))fs.cpSync(path.join(source,'references'),path.join(root,'src','references'),{recursive:true,filter:p=>!/^audit-(head|map)-/.test(path.basename(p))&&!p.includes('__pycache__')});
}
console.log(JSON.stringify({hostedBytes:Buffer.byteLength(html),detailsBytes:Buffer.byteLength(details),standaloneBytes:Buffer.byteLength(standalone),standaloneSelfContained:true,embeddedTextures:Object.keys(assets).length,characterGLB:true,output:'dist/index.html',offlineOutput:'standalone/ricewind.html'}));
