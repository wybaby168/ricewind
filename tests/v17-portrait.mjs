// Orthographic review of the actual game assembly. Only the camera and
// studio lighting are staged. The reference is not bound to any material.
import path from 'node:path';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright-core';
import {buildSync} from 'esbuild';
import assert from 'node:assert/strict';

const out=process.argv[2]||'validation-v17/portrait';
mkdirSync(out,{recursive:true});
const scripts=['meshy-appearance','hair-material','hair-modules','meshy-head','facial-landmarks','meshy-mouth',
 'eye-parts','facial-rig','secondary-motion','meshy-character','rider'];
const assets=['hinako-game','hinako-head-v17','hinako-bob-v17','hinako-oral'].map(n=>n+'.glb');
const read=f=>readFileSync(path.join('src',f),'utf8');
const lib=buildSync({stdin:{contents:'import * as T from "three";import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";window.THREE=T;window.GLTFLoader=GLTFLoader',
 resolveDir:process.cwd()},bundle:true,format:'iife',minify:true,write:false,target:['es2020']});
const reflections=read('main.js').match(/function buildStableReflections\(\)\{[\s\S]*?\n\}/)[0];
const js=[lib.outputFiles[0].text,...scripts.map(f=>read(f+'.js')),reflections].join('\n');
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--enable-unsafe-swiftshader']});
const report={sourceSHA256:{},poses:[],errors:[]};
for(const name of [...assets.map(n=>'src/assets/'+n),'art/hinako-v17-design.png',...scripts.map(f=>'src/'+f+'.js')]){
 report.sourceSHA256[name]=createHash('sha256').update(readFileSync(name)).digest('hex');
}
try{
 const page=await browser.newPage({viewport:{width:724,height:724}});
 page.on('pageerror',e=>report.errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text())});
 await page.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.hostname!=='local.game')return route.abort();
  const name=url.pathname.slice(1);
  if(!name)return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><body><script src="main.js"></script>'});
  if(name==='main.js')return route.fulfill({contentType:'text/javascript',body:js});
  if(assets.includes(name))return route.fulfill({path:path.join('src/assets',name)});
  return route.fulfill({status:204,body:''});
 });
 await page.goto('http://local.game/');
 await page.evaluate(async files=>{
  window.mobileGPU=false;
  window.T=THREE;
  window.renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  renderer.setSize(724,724);
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.AgXToneMapping;
  renderer.toneMappingExposure=1.28;
  document.body.appendChild(renderer.domElement);
  const loader=new GLTFLoader();
  const [rig,head,hair,oral]=await Promise.all(files.map(name=>loader.loadAsync(name)));
  const clip=name=>({animations:rig.animations.filter(c=>c.name===name||c.name.startsWith(name+'_'))});
  const rider=createRider(T,{meshy:{rig,head,hair,oral,walk:clip('walk'),run:clip('run'),idle:clip('idle'),toneTexture:null}});
  window.scene=new T.Scene();
  scene.background=new T.Color(0xc3b6b2);
  scene.add(rider.bike,rider.character);
  const ambient=new T.HemisphereLight('#fce9e4','#efcfc4',1.47);
  const sun=new T.DirectionalLight('#fff2dd',2.28),fill=new T.DirectionalLight('#d0e3ee',.21);
  sun.position.set(-.4,.67,.64);fill.position.set(.4,.5,-.64);
  scene.add(sun,fill,ambient);
  buildStableReflections();
  scene.environmentIntensity=.83;
  rider.setMode('walk');
  const actor={x:0,y:0,z:0,speed:0,heading:0,windSpeed:0,cameraDistance:1};
  rider.updateWalk(actor,0,0);
  scene.updateMatrixWorld(true);
  const face=rider.parts.face;
  face.setExpression({mouthOpen:0,smile:.45,blink:0,gazeX:0,gazeY:0});
  rider.updateWalk({...actor,windDirection:1.5,windSpeed:.5},0,0);
  scene.updateMatrixWorld(true);
  const point=face.root.localToWorld(new T.Vector3(0,.804,.098));
  const orientation=face.root.getWorldQuaternion(new T.Quaternion());
  orientation.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),.09));
  // One common scale, fitted to the front panel's 121 px eye separation.
  // Horizontal framing follows the face as it turns in the reference sheet.
  const span=face.root.getWorldScale(new T.Vector3()).x/1865;
  window.capture=({angle,shift})=>{
   const camera=new T.OrthographicCamera((shift-400.5)*span,(shift+323.5)*span,278*span,-446*span,.01,8);
   camera.position.copy(point).add(new T.Vector3(Math.sin(angle),0,Math.cos(angle)).applyQuaternion(orientation));
   camera.up.set(0,1,0).applyQuaternion(orientation);camera.lookAt(point);
   renderer.render(scene,camera);
   const project=v=>{
    const p=face.root.localToWorld(v.clone()).project(camera);
    return [(1+p.x)*362,(1-p.y)*362].map(x=>Math.round(x*100)/100);
   };
   return {image:renderer.domElement.toDataURL().split(',')[1],eyes:face.eyes.map(e=>project(e.centre))};
  };
 },assets);
 for(const pose of [{name:'front',angle:0,shift:0},{name:'turn',angle:.64,shift:135},{name:'profile',angle:Math.PI/2,shift:220}]){
  const {image,eyes}=await page.evaluate(p=>capture(p),pose);
  writeFileSync(path.join(out,pose.name+'.png'),Buffer.from(image,'base64'));
  report.poses.push({...pose,eyes});
 }
 const [a,b]=report.poses[0].eyes;
 report.frontEyeSeparation=Math.abs(a[0]-b[0]);
 assert(Math.abs(report.frontEyeSeparation-121)<1,'front camera registration');
 assert.deepEqual(report.errors,[]);
 report.passed=true;
 writeFileSync(path.join(out,'camera.json'),JSON.stringify(report,null,2)+'\n');
 console.log(report.poses,report.frontEyeSeparation);
}finally{await browser.close()}
