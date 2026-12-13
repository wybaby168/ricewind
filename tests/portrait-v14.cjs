// Render the production meshes and shaders under a fixed neutral light rig.
// Every request stays in the local Playwright route, including model textures.
const path=require('node:path'), fs=require('node:fs'), {chromium}=require('playwright-core'), esbuild=require('esbuild');
const wd=path.resolve(process.argv[2]||'work/portraits'),source=path.resolve('src'),prefix='v14',face='hinako-head-v13.glb';
fs.mkdirSync(wd,{recursive:true});
const parts=['meshy-appearance.js','hair-material.js','hair-modules.js','meshy-head.js','facial-landmarks.js','meshy-mouth.js','eye-parts.js','facial-rig.js','secondary-motion.js','meshy-character.js','rider.js'];
const lib=esbuild.buildSync({stdin:{contents:'import * as THREE from "three";import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";window.THREE=THREE;window.GLTFLoader=GLTFLoader',resolveDir:process.cwd()},bundle:true,format:'iife',minify:true,write:false,target:['es2020']});
const fn=fs.readFileSync('src/main.js','utf8').match(/function buildStableReflections\(\)\{[\s\S]*?\n\}/)[0];
const js=lib.outputFiles[0].text+'\n'+parts.map(file=>fs.readFileSync(path.join(source,file),'utf8')).join('\n')+'\n'+fn;
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--enable-unsafe-swiftshader']});
 try{
 const p=await browser.newPage({viewport:{width:1000,height:1050}});
 const errors=[];p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',async r=>{const u=new URL(r.request().url());if(u.pathname==='/favicon.ico')return r.fulfill({status:204,body:''});if(u.hostname!=='local.game')return r.abort();if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<!DOCTYPE html><meta charset=utf-8><body style="margin:0"><script src="main.js"></script>'});if(u.pathname==='/main.js')return r.fulfill({contentType:'text/javascript',body:js});return r.fulfill({path:path.join(source,'assets',path.basename(u.pathname))});});
 await p.goto('http://local.game/'+(process.env.NOAA?'#noaa':''),{timeout:90000});
 console.log(await p.evaluate(async faceName=>{
 window.mobileGPU=false;window.T=THREE;
 window.renderer=new T.WebGLRenderer({antialias:!location.hash.includes('noaa'),preserveDrawingBuffer:true});renderer.setSize(1000,1050);renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.AgXToneMapping;renderer.toneMappingExposure=1.02;document.body.appendChild(renderer.domElement);
 const loader=new GLTFLoader(),[rig,head,hair,oral]=await Promise.all(['hinako-game.glb',faceName,'hinako-bob-v14.glb','hinako-oral.glb'].map(x=>loader.loadAsync(x)));
 const clip=name=>({animations:rig.animations.filter(c=>c.name===name||c.name.startsWith(name+'_'))});
 window.rider=createRider(T,{meshy:{rig,head,hair,oral,walk:clip('walk'),run:clip('run'),idle:clip('idle'),toneTexture:null}});
 window.scene=new T.Scene();scene.background=new T.Color(0x768182);scene.add(rider.bike,rider.character);
 window.camera=new T.PerspectiveCamera(19,1000/1050,.02,15);window.ambient=new T.HemisphereLight('#d8e8ef','#7c8963',.95);scene.add(ambient);window.sun=new T.DirectionalLight('#fff2dd',2.28);sun.position.set(-.4,.67,.64);window.fillLight=new T.DirectionalLight('#d0e3ee',.21);fillLight.position.set(.4,.5,-.64);scene.add(sun,fillLight);buildStableReflections();scene.environmentIntensity=.59;
 rider.setMode('walk');rider.updateWalk({x:0,y:0,z:0,speed:0,heading:0,windSpeed:0,cameraDistance:1},0,0);scene.updateMatrixWorld(true);
 window.face=rider.parts.face;
 window.renderPortrait=({angle=0,blink=0,gazeX=0,gazeY=0,zoom=false,low=false,dark=false})=>{
 const dist=low?9:1; rider.updateWalk({x:0,y:0,z:0,speed:0,heading:0,windSpeed:0,cameraDistance:dist},0,0);
 face.setExpression({blink,gazeX,gazeY});scene.updateMatrixWorld(true);const center=face.root.localToWorld(new T.Vector3(0,zoom?.804:.793,zoom?.098:.055)), q=face.root.getWorldQuaternion(new T.Quaternion()),toCam=new T.Vector3(Math.sin(angle),.02,Math.cos(angle)).applyQuaternion(q).normalize();
 camera.position.copy(center).addScaledVector(toCam,zoom?.47:1); camera.up.set(0,1,0).applyQuaternion(q);camera.lookAt(center); camera.updateProjectionMatrix();
 sun.intensity=dark?.22:2.28;ambient.intensity=dark?.48:.95;scene.environmentIntensity=dark?.10:.59; renderer.render(scene,camera); return renderer.domElement.toDataURL().split(',')[1];
 };
 return {GPU:renderer.getContext().getParameter(renderer.getContext().RENDERER),eye:face.eyes.map(e=>[e.centre.toArray(),e.radius,e.irisRadius]),skin:face.levels[0].mesh.material.roughness};
 },face));
 // Optional 8 s turntable rendered from the same meshes and material code.
 // No forced expression: the face controller consumes the moving camera.
 if(process.argv[3]==='motion'){
  const observations=[];
  await p.evaluate(()=>{
   renderer.setSize(960,1008);
   const eyeLine=new T.Vector3(),orientation=new T.Quaternion(),offset=new T.Vector3();
   const actor={x:0,y:0,z:0,speed:0,heading:0,windDirection:1.5,cameraDistance:.87};
   face.setExpression(null);
   window.turntable=(frame)=>{
    const t=frame/30,u=Math.max(0,t/8),phase=2*Math.PI*u;
    const yaw=1.06*Math.sin(phase)*Math.min(1,Math.sin(Math.PI*u)*2.25);
    const r=.89-.19*(1-Math.cos(phase));
    // Keep the camera level as the actor sways, with a modest rise over the temples.
    eyeLine.set(0,.799,.067+.030*(.89-r)/.38);
    face.root.localToWorld(eyeLine);
    face.root.getWorldQuaternion(orientation);
    offset.set(Math.sin(yaw),.027+.064*Math.sin(phase*2),Math.cos(yaw)).applyQuaternion(orientation).normalize();
    camera.position.copy(eyeLine).addScaledVector(offset,r);
    camera.up.set(0,1,0).applyQuaternion(orientation);
    camera.lookAt(eyeLine);
    actor.windSpeed=3.5+1.8*Math.sin(phase*2);
    actor.cameraDistance=r;
    actor.gazeTarget=camera.position;
    rider.updateWalk(actor,1/30,t);
    scene.updateMatrixWorld(true);
    if(frame<0)return;
    renderer.render(scene,camera);
    return {img:renderer.domElement.toDataURL('image/jpeg',.97).split(',')[1],
      blink:face.metrics.blink,gaze:[...face.metrics.gaze]};
   };
   for(let i=-12;i<0;i++)window.turntable(i);
  });
  for(let i=0;i<240;i++){
   const {img,...state}=await p.evaluate(k=>turntable(k),i);
   observations.push(state);
   fs.writeFileSync(path.join(wd,String(i).padStart(4,'0')+'.jpg'),Buffer.from(img,'base64'));
  }
  fs.writeFileSync(path.join(wd,'positions.json'),JSON.stringify(observations));
  if(!observations.some(x=>x.blink===1)||!observations.every(x=>x.gaze.every(Number.isFinite)))throw Error('Incomplete blink or invalid gaze in portrait');
  console.log('motion',observations.length);
 }
 const poses={behind:{angle:Math.PI},opposite:{angle:-1.22},canthus:{angle:.96,zoom:true},other:{angle:-.96,zoom:true},hair:{angle:-.51,zoom:true},front:{},eyes:{zoom:true},turn:{angle:.55},blink:{blink:1,zoom:true},half:{blink:.5,zoom:true,gazeX:.05},low:{low:true},sunset:{dark:true},side:{angle:1.22}};
 for(const [key,pose]of Object.entries(poses)){if(process.argv[3]&&!process.argv[3].split(',').includes(key))continue; const data=await p.evaluate(o=>window.renderPortrait(o),pose);fs.writeFileSync(path.join(wd,prefix+'-'+key+'.png'),Buffer.from(data,'base64'));console.log(key)}
 if(errors.length)throw Error(errors.join(' | '));
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exit(1)});
