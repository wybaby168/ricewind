// Render actual GLB poses or the live character controller using the same camera and light.
// node tests/v13-run-preview.mjs work/run [run,walk,transition,clip-run,clip-walk,idle] [src]
// FRAMES=120 exports a numbered 60 Hz sequence for each requested motion.
// FRAMES=360 RICEWIND_ART_VERSION=14 node tests/v13-run-preview.mjs work/video follow src
// "follow" exports idle, walk, run and stop in one 480 × 720 camera view.
// Optional SUPERSAMPLE=2 renders at twice the width and height before resolving each frame.
import fs from 'node:fs';
import path from 'node:path';
import {chromium} from 'playwright-core';
import {build} from 'esbuild';
const [out='work/run', selection='run,walk,transition',source='src']=process.argv.slice(2);
const dir=path.resolve(out),root=path.resolve(source);
const follow=selection==='follow',samples=Number(process.env.SUPERSAMPLE||1);
if(![1,2,3].includes(samples))throw Error('Invalid SUPERSAMPLE');
const count=Number(process.env.FRAMES||(follow?360:0));
if(!Number.isInteger(count)||count<0||(follow&&!count))throw Error('Invalid FRAMES');
const parts=['meshy-appearance.js','hair-material.js','hair-modules.js','meshy-head.js','facial-landmarks.js','meshy-mouth.js','eye-parts.js','facial-rig.js','secondary-motion.js','meshy-character.js','rider.js'];
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const lib=await build({stdin:{contents:'import * as T from "three";import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";window.T=T;window.GLTFLoader=GLTFLoader;',resolveDir:process.cwd()},bundle:true,format:'iife',minify:true,write:false,target:['es2020']});
const script=lib.outputFiles[0].text+'\n'+parts.map(read).join('\n')+'\n'+read('main.js').match(/function buildStableReflections\(\)\{[\s\S]*?\n\}/)[0];
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--enable-unsafe-swiftshader']});
const errors=[];
try{
 const page=await browser.newPage();
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 await page.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.hostname!=='preview.invalid')return route.abort();
  if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><script src="scene.js"></script>'});
  if(u.pathname==='/scene.js')return route.fulfill({contentType:'text/javascript',body:script});
  return route.fulfill({path:path.join(root,'assets',path.basename(u.pathname))});
 });
 await page.goto('http://preview.invalid/');
 await page.evaluate(async ({count,art,follow,samples})=>{
  window.mobileGPU=false;
  const loader=new GLTFLoader();
  const [rig,head,hair,oral,raw]=await Promise.all(['hinako-game.glb','hinako-head-v'+(Number(art)===14?13:art)+'.glb','hinako-bob-v'+art+'.glb','hinako-oral.glb','hinako-game.glb'].map(file=>loader.loadAsync(file)));
  const clip=name=>({animations:rig.animations.filter(c=>c.name===name||c.name.startsWith(name+'_'))});
  const actor=createRider(T,{meshy:{rig,head,hair,oral,walk:clip('walk'),run:clip('run'),idle:clip('idle')}});
  const rawGroup=new T.Group(),bounds=new T.Box3().setFromObject(raw.scene),scale=1.585/bounds.getSize(new T.Vector3()).y;
  rawGroup.add(raw.scene);rawGroup.scale.setScalar(scale);rawGroup.position.y=-bounds.min.y*scale;
  rawGroup.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.frustumCulled=false;}});
  const mixer=new T.AnimationMixer(raw.scene);
  const renderer=window.renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  const scene=window.scene=new T.Scene();
  const w=follow?480:count?600:238,h=follow?720:count?840:330,columns=count?1:8;
  renderer.setPixelRatio(samples);renderer.setSize(w,h);renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.AgXToneMapping;renderer.toneMappingExposure=1.16;
  const sun=new T.DirectionalLight('#fff2dd',2.7),fill=new T.DirectionalLight('#e8efff',.68);
  sun.castShadow=true;sun.position.set(-2,4,2);sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{left:-1.6,right:1.6,top:1.6,bottom:-1.6,near:.5,far:10});sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias=.002;sun.shadow.bias=-.00002;fill.position.set(2,1,3);
  const floor=new T.Mesh(new T.PlaneGeometry(60,60),new T.MeshStandardMaterial({color:'#c2cdc6',roughness:.98}));
  floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;
  scene.background=new T.Color('#c6d3d1');scene.add(actor.character,rawGroup,floor,sun,fill,new T.HemisphereLight('#d8e8ef','#a4a189',1.74));
  buildStableReflections();scene.environmentIntensity=.78;
  if(follow){
    // The floor stays fixed in world space so the heel strike is visible.
    const ticks=new T.Group();
    const marker=new T.PlaneGeometry(.20,.015),paint=new T.MeshStandardMaterial({color:'#e6eeeb',roughness:1});
    for(let z=-10;z<30;z+=.5){
      const m=new T.Mesh(marker,paint);
      m.position.set(-.36,.0004,z);m.rotation.x=-Math.PI/2;ticks.add(m);
    }
    scene.add(ticks);
  }
  const half=follow?1:.94;
  const cam=new T.OrthographicCamera(-half*w/h,half*w/h,half,-half,.02,32);
  const sheet=document.createElement('canvas');sheet.width=w*columns;sheet.height=follow?h:h*2;const ctx=sheet.getContext('2d');ctx.imageSmoothingQuality='high';
  let t=0,z=0,action=null,period=1;
  function step(speed,dt){
   t+=dt;z+=speed*dt;actor.character.position.z=z;
   actor.updateWalk({speed,heading:0,sprinting:speed>2.05,windSpeed:1,windDirection:.8,cameraDistance:2.5,quality:'high'},dt,t);
  }
  window.setup=(name)=>{
   const native=name.startsWith('clip-'),key=name.replace('clip-','');
   actor.character.visible=!native;rawGroup.visible=native;
   t=z=0;actor.character.position.set(0,0,0);actor.setMode('walk');
   if(native){
    mixer.stopAllAction();action=mixer.clipAction(raw.animations.find(c=>c.name===key));action.play();
    period=action.getClip().duration;
   }else{
    const v=key==='run'?3.05:key==='walk'?1.55:0;
    for(let i=0;i<100;i++)step(v,1/60);
    period=v?(v>2?actor.metrics.runStride:actor.metrics.walkStride)/v:1;
    if(v){
     const contact=actor.metrics.footContacts[0];
     const start=((1-contact.phase)%1)*period;
     for(let i=0;i<48;i++)step(v,start/48);
    }
   }
   return period;
  };
  window.preview=(name,index)=>{
   const native=name.startsWith('clip-');
   const dt=count?1/60:name==='transition'?2.4/7:period/columns;
   if(native){action.time=(index*dt)%period;mixer.update(0);}
   else if(index>0){
    const n=count?1:Math.ceil(dt*120);
    for(let i=0;i<n;i++){
      const elapsed=(index-1+(i+1)/n)*dt;
      const transition=Math.min(3.05,Math.max(0,elapsed-.08)*8,Math.max(0,1.82-elapsed)*11);
      const walking=Math.max(0,Math.min(1.55,(elapsed-.48)*8,(5.22-elapsed)*11));
      const sprint=Math.max(0,Math.min(1.5,(elapsed-1.58)*8,(4.72-elapsed)*11));
      step(follow?walking+sprint:name==='transition'?transition:name==='run'?3.05:name==='walk'?1.55:0,dt/n);
    }
   }
   for(const [i,angle] of (follow?[-1.06]:[-Math.PI/2,.26]).entries()){
    const forward=native?0:z;
    cam.position.set(Math.sin(angle)*6,follow?1.44:1.15,forward+Math.cos(angle)*6);cam.lookAt(0,.82,forward+(follow?.04:0));
    sun.position.z=forward+2;sun.target.position.z=forward;sun.target.updateMatrixWorld();fill.position.z=forward+3;fill.target.position.z=forward;fill.target.updateMatrixWorld();
    renderer.render(scene,cam);
    ctx.drawImage(renderer.domElement,(index%columns)*w,i*h,w,h);
   }
   if(count||index===columns-1)return sheet.toDataURL('image/png').split(',')[1];
  };
 },{count,follow,samples,art:process.env.RICEWIND_ART_VERSION||'14'});
 for(const key of selection.split(',')){
  if(!follow&&!/^(clip-)?(walk|run|idle)$|^transition$/.test(key))throw Error('Unknown gait '+key);
  const period=await page.evaluate(name=>window.setup(name),key);
  const target=count?path.join(dir,key):dir;
  fs.mkdirSync(target,{recursive:true});
  for(let i=0;i<(count||8);i++){
   const data=await page.evaluate(([name,i])=>window.preview(name,i),[key,i]);
   if(data)fs.writeFileSync(path.join(target,(count?String(i).padStart(4,'0'):key)+'.png'),Buffer.from(data,'base64'));
  }
  console.log({key,period,frames:count||8});
 }
 if(errors.length)throw Error(errors.join('\n'));
}finally{await browser.close()}
