// Orthographic review of the actual game assembly. Only the camera and
// studio lighting are staged. The reference is not bound to any material.
import {packFace} from '../scripts/pack-face.mjs';
import path from 'node:path';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright-core';
import {buildSync} from 'esbuild';
import assert from 'node:assert/strict';

const out=process.argv[2]||'validation-v24/portrait';
mkdirSync(out,{recursive:true});
const scripts=['meshy-appearance','hair-material','hair-modules','meshy-head','facial-landmarks','meshy-mouth',
 'eye-parts','metahuman','facial-rig','secondary-motion','meshy-character','rider'];
const assets=['hinako-game','hinako-head-v22','hinako-bob-v22','hinako-oral'].map(n=>n+'.glb');
const read=f=>readFileSync(path.join('src',f),'utf8');
const lib=buildSync({stdin:{contents:'import * as T from "three";import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";import {gunzipSync} from "three/addons/libs/fflate.module.js";window.RICEWIND_LOADERS={gunzipSync};window.THREE=T;window.GLTFLoader=GLTFLoader',
 resolveDir:process.cwd()},bundle:true,format:'iife',minify:true,write:false,target:['es2020']});
const reflections=read('main.js').match(/function buildStableReflections\(\)\{[\s\S]*?\n\}/)[0];
const js=[lib.outputFiles[0].text,'window.RICEWIND_DNA='+JSON.stringify(packFace())+';',...scripts.map(f=>read(f+'.js')),reflections].join('\n');
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--enable-unsafe-swiftshader']});
const report={sourceSHA256:{},poses:[],inspections:[],errors:[]};
for(const name of ['src/metahuman/muscles.json','src/metahuman/profile.json','src/metahuman/openriglogic.wasm','src/metahuman/hinako.dna',...assets.map(n=>'src/assets/'+n),'art/hinako-v18-design.png','art/hinako-v18-anatomy.png','src/main.js',...scripts.map(f=>'src/'+f+'.js')]){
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
  await window.HinakoRig.ready;
  if(window.HinakoRig.backend!=='OpenRigLogic')throw Error('Missing face solver');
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
  scene.background=new T.Color(0xe4e5ea);
  scene.add(rider.bike,rider.character);
  const ambient=new T.HemisphereLight('#fff5f6','#f3d8d0',.88);
  const sun=new T.DirectionalLight('#fff6f0',3.13),fill=new T.DirectionalLight('#e6efff',.59);
  sun.position.set(-.61,.59,.66);fill.position.set(.45,.26,-.72);
  scene.add(sun,fill,ambient);
  buildStableReflections();
  scene.environmentIntensity=.47;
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
  orientation.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),.044));
  // Freeze the ruler to the full head, excluding the changing hair silhouette.
  // The frontal sheet spans about 357 px across both ears. Do not use the
  // pupils or canthi in this fit, as they are the features under inspection.
  const rest=face.levels[0].mesh.geometry.getAttribute('hinakoCanonical');
  const bounds=new T.Box3().setFromBufferAttribute(rest);
  const headWidth=bounds.max.x-bounds.min.x, pxPerUnit=357/headWidth;
  const span=face.root.getWorldScale(new T.Vector3()).x/pxPerUnit;
  const outlines=window.HINAKO_FACE_LANDMARKS;
  const rounded=x=>Math.round(x*100)/100;
  const extent=path=>rounded((path.at(-1)[0]-path[0][0])*pxPerUnit);
  window.registered={ruler:'Full skin width across both ears, excluding hair',widthPx:357,
    widthMm:rounded(headWidth*1000),pxPerUnit:rounded(pxPerUnit),
    eyeWidthsPx:outlines.eyes.map(eye=>extent(eye.upper)),
    outerCanthiPx:rounded((outlines.eyes[1].upper.at(-1)[0]-outlines.eyes[0].upper[0][0])*pxPerUnit),
    irisDiametersPx:face.eyes.map(e=>rounded(e.irisRadius*2*pxPerUnit)),
    lipWidthPx:extent(outlines.mouth)};
  // Diagnostic passes share the production skinned geometry. Inspect the
  // deformed surface without the normal texture or baked complexion, then
  // examine the covered eyeball through the actual game eyelid materials.
  const surface=face.levels[0].mesh,skin=surface.material;
  const clay=new T.MeshStandardMaterial({color:0xb7b4b0,side:T.DoubleSide,roughness:.68});
  const normal=new T.MeshNormalMaterial({side:T.DoubleSide});
  window.capture=({inspectReturn=false,angle=0,shift=0,mode='beauty',blink=0,side=-1,gazeX=0,pose})=>{
   const detail=mode==='eye',study=mode==='clay'||mode==='normal';
   surface.material=study?(mode==='clay'?clay:normal):skin;
   if(mode==='beauty'){
    face.setExpression(pose||{blink,smile:.45,mouthOpen:0,gazeX,gazeY:0});
   }
   if(mode!=='beauty'){
    face.setExpression({blink,smile:.45,mouthOpen:0,gazeX,gazeY:0});
    scene.updateMatrixWorld(true);
    for(const l of rider.parts.headGraft.hairModules.levels)
     for(const m of l.modules)m.visible=false;
   }
   if(study){
    sun.position.set(.8*side,.35,.48);sun.intensity=3.1;sun.color.set(0xffffff);
    ambient.intensity=.44;fill.intensity=.06;scene.environmentIntensity=.24;
   }
   const camera=new T.OrthographicCamera((shift-400.5)*span,(shift+323.5)*span,282*span,-442*span,.01,8);
   if(detail||study){
    // Use a fixed framing for the oblique eye cameras. Never recenter
    // on the cornea, or its change of depth would disappear.
    const close=detail&&angle!==0;
    const cx=Math.sign(angle)*(60*Math.cos(angle)+4*Math.sin(Math.abs(angle)));
    const window=close?[cx-45,cx+45,22,-18]:detail?[-128,128,48,-40]:[-172,172,88,-256];
    [camera.left,camera.right,camera.top,camera.bottom]=window.map(x=>x*span);
    camera.updateProjectionMatrix();
    renderer.setSize(close?864:detail?1024:724,close?384:detail?352:724);
   }
   camera.position.copy(point).add(new T.Vector3(Math.sin(angle),0,Math.cos(angle)).applyQuaternion(orientation));
   camera.up.set(0,1,0).applyQuaternion(orientation);camera.lookAt(point);
   if(inspectReturn){
    // Tag only the inward-facing safety surface. Normal depth testing and
    // antialiasing remain active. No changes to the delivered beauty frames.
    const g=surface.geometry,groups=g.groups.slice();
    const count=3*face.levels[0].metrics.lidReturnTriangles;
    const stop=g.index.count-count;
    const tag=new T.MeshBasicMaterial({color:0x00ff00,toneMapped:false,side:skin.side});
    try{
     g.clearGroups();g.addGroup(0,stop,0);g.addGroup(stop,count,1);
     surface.material=[skin,tag];
     renderer.render(scene,camera);
     const gl=renderer.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
     const pixels=new Uint8Array(w*h*4);
     gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
     let solid=0,edge=0;const locations=[];
     for(let k=0;k<pixels.length;k+=4){
      const excess=pixels[k+1]-Math.max(pixels[k],pixels[k+2]);
      if(excess>30)locations.push([k/4%w,h-1-Math.floor(k/(4*w)),excess]);if(excess>240)solid++;else if(excess>30)edge++;
     }
     return {width:w,height:h,solid,edge,locations,taggedTriangles:count/3};
    }finally{
     g.groups=groups;surface.material=skin;tag.dispose();
    }
   }
   renderer.render(scene,camera);
   const project=v=>{
    const p=face.root.localToWorld(v.clone()).project(camera);
    return [(1+p.x)*362,(1-p.y)*362].map(x=>Math.round(x*100)/100);
   };
   return {image:renderer.domElement.toDataURL().split(',')[1],eyes:face.eyes.map(e=>project(e.centre))};
  };
  // Reuse the production input/gesture path after all static tests. The
  // camera eases around the head and trails vertical motion by a few frames.
  window.filmFrame=(frame)=>{
   const time=frame/30,t=time+1.6;
   if(frame===-45){
    for(const l of rider.parts.headGraft.hairModules.levels)for(const m of l.modules)m.visible=true;
    surface.material=skin;
    sun.position.set(-.61,.59,.66);sun.intensity=3.13;sun.color.set('#fff6f0');
    ambient.intensity=.88;fill.intensity=.59;scene.environmentIntensity=.47;
    renderer.setSize(1080,1080);
    rider.bike.visible=false;face.setExpression(null);
    window.orbit=new T.OrthographicCamera(-396*span,396*span,308*span,-484*span,.01,8);
   }
   const ease=x=>{x=T.MathUtils.clamp(x,0,1);return x*x*(3-2*x)};
   const greet=time>=.5&&time<4.3,hair=time>=4.9&&time<8.8;
   const a=.31*(1-ease((time+.6)/1.67))-.11*ease((time-1)/3.85)-.58*ease((time-4.72)/3.53);
   const angle=new T.Vector3(Math.sin(a),.008,Math.cos(a)).applyQuaternion(orientation);
   const focus=face.root.localToWorld(new T.Vector3(0,.804,.098));
   const gazeTarget=focus.clone().addScaledVector(angle,1.28);
   rider.updateWalk({...actor,gazeTarget,quality:'high',gesture:greet?'greet':hair?'hair':'',gestureTime:greet?time-.5:hair?time-4.9:0,
    windSpeed:1.15+.65*Math.sin(t*1.51),windDirection:1.35},1/30,t);
   scene.updateMatrixWorld(true);
   point.lerp(focus,.18);
   if(frame<0)return null;
   orbit.position.copy(point).add(angle);orbit.up.set(0,1,0).applyQuaternion(orientation);orbit.lookAt(point);
   orbit.zoom=.94+.24*ease((time-1.1)/3.55);orbit.updateProjectionMatrix();
   renderer.render(scene,orbit);
   return {image:renderer.domElement.toDataURL('image/jpeg',.975).split(',')[1],
    jaw:face.metrics.mouthOpen,blink:face.metrics.blink,solves:face.metrics.dna.solves};
  };
 },assets);
 for(const pose of [{name:'front',angle:0,shift:0},{name:'turn',angle:.674,shift:126},{name:'profile',angle:Math.PI/2,shift:212}]){
  const {image,eyes}=await page.evaluate(p=>capture(p),pose);
  writeFileSync(path.join(out,pose.name+'.png'),Buffer.from(image,'base64'));
  report.poses.push({...pose,eyes});
 }
 for(const [name,pose] of Object.entries({
  neutral:{},smile:{smile:.94,brow:.17},word:{mouthOpen:.8,tongue:.36,smile:.47,brow:.75,purse:.19},
  rest:{blink:1,smile:.12},inhale:{mouthOpen:.52,breath:{effort:1,expansion:2.85}},
  aside:{gazeX:.109,gazeY:.059,smile:.22,brow:.12}
 })){
  const {image}=await page.evaluate(p=>capture(p),{pose});
  writeFileSync(path.join(out,name+'.png'),Buffer.from(image,'base64'));
 }
 for(const pose of [{name:'open',mode:'eye'},{name:'glance',mode:'eye',gazeX:.105},
  {name:'eye-turn',mode:'eye',angle:.87},{name:'eye-side',mode:'eye',angle:1.39},
  {name:'eye-opposite',mode:'eye',angle:-1.13},{name:'eye-half',mode:'eye',angle:1.15,blink:.62},
  {name:'blink',mode:'eye',blink:.52},{name:'closed',mode:'eye',blink:1},
  {name:'clay-left',mode:'clay',side:-1},{name:'clay-right',mode:'clay',side:1},
  {name:'normals',mode:'normal'}]){
  const {image}=await page.evaluate(p=>capture(p),pose);
  const bytes=Buffer.from(image,'base64');
  writeFileSync(path.join(out,pose.name+'.png'),bytes);
  report.inspections.push({...pose,sha256:createHash('sha256').update(bytes).digest('hex')});
 }
 assert.equal(new Set(report.inspections.map(s=>s.sha256)).size,report.inspections.length);
 report.proportions=await page.evaluate(()=>registered);
 const [a,b]=report.poses[0].eyes;
 report.frontEyeSeparation=Math.abs(a[0]-b[0]);
 // The head scale above is fixed before checking the independently drawn features.
 assert(Math.abs(report.frontEyeSeparation-121)<1,'eye spacing relative to head width');
 const {eyeWidthsPx,outerCanthiPx,irisDiametersPx,lipWidthPx}=report.proportions;
 assert(eyeWidthsPx.every(w=>w>=62&&w<=67),'eye opening relative to head width');
 assert(Math.abs(outerCanthiPx-192)<4,'outer canthi relative to head width');
 assert(irisDiametersPx.every(w=>w>24&&w<28),'iris diameter relative to head width');
 assert(Math.abs(lipWidthPx-112)<4,'mouth width relative to head width');
 assert.deepEqual(report.errors,[]);
 report.passed=true;
 writeFileSync(path.join(out,'camera.json'),JSON.stringify(report,null,2)+'\n');
 console.log(report.poses,report.frontEyeSeparation);
 if(process.argv.includes('--audit-return')){
  const checks=[];
  for(const pose of report.inspections.filter(p=>p.mode==='eye')){
   const {name,angle=0,blink=0,gazeX=0}=pose;
   const result=await page.evaluate(p=>capture({...p,inspectReturn:true}),pose);
   checks.push({name,angle,blink,gazeX,...result});
  }
  const data={checks,source:report.inspections.filter(p=>p.mode==='eye').map(p=>p.sha256),
   method:'First visible WebGL fragment, normal draw order and depth test. Green ID for the clipped skin return only. Solid and partial pixels use G - max(R,B) above 240 and above 30 respectively.',
   passed:checks.length===8&&checks.every(c=>c.taggedTriangles>0&&c.solid===0&&c.edge===0)};
  writeFileSync(path.join(out,'return-visibility.json'),JSON.stringify(data,null,2)+'\n');
  assert(data.passed,'exposed inward-facing safety surface');
 }
 if(process.argv.includes('--motion')){
  const dir=path.join(out,'frames');mkdirSync(dir,{recursive:true});
  const samples=[];
  for(let n=-45;n<282;n++){
   const frame=await page.evaluate(n=>filmFrame(n),n);
   if(n<0)continue;
   const {image,...s}=frame;samples.push(s);
   writeFileSync(path.join(dir,String(n).padStart(4,'0')+'.jpg'),Buffer.from(image,'base64'));
  }
  assert(samples.at(-1).solves-samples[0].solves>=samples.length-1);
  assert(Math.max(...samples.map(s=>s.jaw))>.8&&Math.max(...samples.map(s=>s.blink))>.97);
  assert.deepEqual(report.errors,[]);
  writeFileSync(path.join(out,'motion.json'),JSON.stringify({fps:30,lead:.92,samples})+'\n');
 }
}finally{await browser.close()}
