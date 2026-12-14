// Re-render the production character in Chrome, then sample the exact same
// visible fragments in an ID pass and an unlit sRGB base-colour pass.
// Keep lighting differences out of the albedo comparison.
import fs from 'node:fs';
import path from 'node:path';
import {chromium} from 'playwright-core';
import {buildSync} from 'esbuild';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {packFace} from '../scripts/pack-face.mjs';
import {packModel} from '../scripts/pack-character.mjs';

process.env.RICEWIND_ART_VERSION??='21';
const {root,sourceRoot,validationDir,artVersion,headAssetPath,hairAssetPath}=await import('./character-runtime.mjs');
const profile=process.env.RICEWIND_SKIN_PROFILE||'mobile';
if(!['desktop','mobile'].includes(profile))throw new Error('Unknown asset profile '+profile);

const out=path.resolve(root,validationDir,'skin');
fs.mkdirSync(out,{recursive:true});
const files=['meshy-appearance','hair-material','hair-modules','meshy-head','facial-landmarks','meshy-mouth',
 'eye-parts','metahuman','facial-rig','secondary-motion','meshy-character','rider','summer-light'];
const three=buildSync({stdin:{contents:'import * as THREE from "three";import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";import {gunzipSync} from "three/addons/libs/fflate.module.js";Object.assign(window,{THREE,GLTFLoader,RICEWIND_LOADERS:{gunzipSync}});',resolveDir:root},
 bundle:true,format:'iife',write:false,minify:true,target:'es2020'}).outputFiles[0].text;
const code=name=>fs.readFileSync(path.join(sourceRoot,name+'.js'),'utf8');
const probe=code('main').match(/function buildStableReflections\(\)\{[\s\S]*?\n\}/)[0];
const bundle=[three,'window.RICEWIND_DNA='+JSON.stringify(packFace(sourceRoot))+';',...files.map(code),probe].join('\n');
const sources={rig:path.join(sourceRoot,'assets/hinako-game.glb'),head:headAssetPath,
 hair:hairAssetPath,oral:path.join(sourceRoot,'assets/hinako-oral.glb')};
const assets={},hash=b=>createHash('sha256').update(b).digest('hex');
const sha256={appearance:hash(code('meshy-appearance')),graft:hash(code('meshy-head'))};
for(const [name,file] of Object.entries(sources)){
 const data=fs.readFileSync(file);
 sha256[name]=hash(data);
 assets['/'+name+'.glb']=gunzipSync(await packModel(name,data,profile));
}
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',args:['--enable-gpu','--enable-unsafe-swiftshader']});
const errors=[];
try {
 const page=await browser.newPage({viewport:{width:880,height:950}});
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 await page.route('**/*',r=>{
   const {hostname,pathname}=new URL(r.request().url());
   if(hostname==='skin.test'){
     if(pathname==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><body><script src="/game.js"></script>'});
     if(pathname==='/game.js')return r.fulfill({contentType:'text/javascript',body:bundle});
     if(assets[pathname])return r.fulfill({contentType:'model/gltf-binary',body:assets[pathname]});
     if(pathname==='/favicon.ico')return r.fulfill({status:204,body:''});
   }
   return r.abort();
 });
 await page.goto('http://skin.test/');
 const info=await page.evaluate(async mobile=>{
   await window.HinakoRig.ready;
   if(window.HinakoRig.backend!=='OpenRigLogic')throw Error('Missing face solver');
   const T=window.T=THREE,loader=new GLTFLoader(),[rig,head,hair,oral]=await Promise.all(
     ['rig','head','hair','oral'].map(name=>loader.loadAsync('/'+name+'.glb')));
   const clip=name=>({animations:rig.animations.filter(c=>c.name===name||c.name.startsWith(name+'_'))});
   const rider=createRider(T,{meshy:{rig,head,hair,oral,walk:clip('walk'),run:clip('run'),idle:clip('idle')}});
   window.mobileGPU=mobile;
   const renderer=window.renderer=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});
   renderer.setSize(880,950);renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.AgXToneMapping;
   const scene=window.scene=new T.Scene(),camera=new T.PerspectiveCamera(22,880/950,.02,1600);
   const ambient=new T.HemisphereLight(),sun=new T.DirectionalLight(),fill=new T.DirectionalLight();
   scene.add(ambient,sun,sun.target,fill,fill.target,rider.character,rider.bike);
   scene.background=new T.Color('#808787');scene.fog=new T.FogExp2();
   const env={sunDirection:new T.Vector3(),horizonColor:new T.Color(),windTravel:new T.Vector2()};
   const summer=createSummerLight(T,{mobile,env,world:{group:new T.Group()},scene,renderer,sun,ambient});
   summer.sky.visible=false;buildStableReflections();
   const {face,meshes,headGraft}=rider.parts;
   const pass={value:0},labels=['','cheek','jaw','aboveJoin','belowJoin','throat','arm','hand','knee','shirt','tie','collar','nose','ear'];
   function measure(mesh,isHead){
     const m=mesh.material,hook=m.onBeforeCompile;
     m.onBeforeCompile=function(s,r){
       hook.call(this,s,r);
       s.uniforms.auditPass=pass;
       s.vertexShader='varying vec3 auditRest;\n'+s.vertexShader.replace('#include <uv_vertex>',
         '#include <uv_vertex>\nauditRest='+(isHead?'hinakoCanonical':'(hinakoBodyFrame*vec4(position,1.)).xyz')+';');
       const zones=isHead?`
         if(z>.073 && x>.033 && x<.060 && y>.756 && y<.780) zone=1.;
         if(z>.069 && x>.024 && x<.047 && y>.711 && y<.731) zone=2.;
         if(z>-.01 && x<.036 && y<.686) zone=3.;
         if(z>.105 && x<.009 && y>.765 && y<.775) zone=12.;
         if(z<.020 && x>.076 && y>.745 && y<.8) zone=13.;`:`
         bool flesh=raw.r>.39 && raw.r-raw.g>.12 && raw.g-raw.b>.035;
         if(flesh){
           if(z>-.01 && x<.036 && y>.674) zone=4.;
           if(x<.043 && y>.603 && y<.656) zone=5.;
           if(x>.207 && y>.10 && y<.29) zone=6.;
           if(x>.28 && y<.02) zone=7.;
           if(y<-.285 && y>-.526) zone=8.;
         }
         if(y>.30 && y<.60 && x<.276) {
           if(raw.r>.62 && abs(raw.r-raw.g)<.032) zone=9.;
           if(x<.052 && raw.r>.14 && raw.g<raw.r*.28) zone=10.;
           if(raw.b>raw.r && raw.b<.1) zone=11.;
         }`;
       s.fragmentShader='varying vec3 auditRest;uniform int auditPass;\n'+s.fragmentShader
        .replace('#include <map_fragment>','#include <map_fragment>\nvec3 raw=diffuseColor.rgb;')
        .replace('#include <dithering_fragment>',`#include <dithering_fragment>
          if(auditPass==1){
            float zone=0., x=abs(auditRest.x),y=auditRest.y,z=auditRest.z;
            ${zones}
            gl_FragColor=vec4(zone,13.,213.,255.)/255.;
          }
          if(auditPass==2)gl_FragColor=sRGBTransferOETF(vec4(diffuseColor.rgb,1.));
          if(auditPass==3)gl_FragColor=sRGBTransferOETF(vec4(raw,1.));`);
     };
   }
   measure(meshes[0],false);measure(headGraft.root,true);measure(headGraft.lowRoot,true);
   const gl=renderer.getContext(),{width,height}=renderer.domElement;
   function pixels(index){
     pass.value=index;renderer.render(scene,camera);
     const rgba=new Uint8Array(width*height*4);
     gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,rgba);return rgba;
   }
   window.sample=({hours,cloud,dist,y,speed=0,greet=false,ride=false,angle=0})=>{
     const close=dist<2,actor={x:0,y:0,z:0,speed,heading:0,windSpeed:.4,cameraDistance:dist,
       gesture:greet?'greet':'',pedaling:ride,windDirection:.5,quality:mobile?'low':'high'};
     rider.setMode(ride?'ride':'walk');rider.bike.visible=ride;
     for(let i=0;i<=44;i++){
       const t=i/30;actor.gestureTime=t;actor.pedalAngle=t*5;actor.wheelSpin=t*8;
       if(ride)rider.update(actor,1/30,t);else rider.updateWalk(actor,1/30,t);
     }
     scene.updateMatrixWorld(true);
     const center=close?face.root.localToWorld(new T.Vector3(0,y,.026)):new T.Vector3(0,y,0);
     const offset=new T.Vector3(Math.sin(angle),.02,Math.cos(angle));
     if(close)offset.applyQuaternion(face.root.getWorldQuaternion(new T.Quaternion()));
     camera.position.copy(center).addScaledVector(offset,dist);camera.lookAt(center);camera.updateMatrixWorld(true);
     summer.update(hours,1,1/30,cloud,0);
     const dir=env.sunDirection.clone();
     sun.position.copy(dir).multiplyScalar(160);if(close){sun.intensity*=.81;ambient.intensity*=.79;scene.environmentIntensity*=.81;}
     fill.color.set('#fff2e5').lerp(new T.Color('#becce2'),env.night);
     fill.intensity=.08+env.daylight*.19+(close?.28+env.daylight*1.25:0);
     fill.target.position.set(0,1,0);
     fill.position.set(-dir.x,.5,-dir.z);
     if(close){
       fill.position.setFromMatrixColumn(camera.matrixWorld,2).addScaledVector(new T.Vector3().setFromMatrixColumn(camera.matrixWorld,0),-1.07);
       fill.position.y+=.73;
     }
     fill.position.normalize().multiplyScalar(60).add(fill.target.position);
     const lit=pixels(0),picture=renderer.domElement.toDataURL('image/jpeg',.95).split(',')[1];
     const ids=pixels(1),albedo=pixels(2),raw=pixels(3),stats={};
     for(let i=0;i<ids.length;i+=4){
       const zone=labels[ids[i]];
       if(!zone||ids[i+1]!==13||ids[i+2]!==213)continue;
       const s=stats[zone]??={n:0,raw:[0,0,0],albedo:[0,0,0],lit:[0,0,0],maxChange:0};
       s.n++;
       for(let c=0;c<3;c++){
         s.lit[c]+=lit[i+c];s.albedo[c]+=albedo[i+c];s.raw[c]+=raw[i+c];
         s.maxChange=Math.max(s.maxChange,Math.abs(albedo[i+c]-raw[i+c]));
       }
     }
     for(const s of Object.values(stats))for(const key of ['raw','albedo','lit'])s[key]=s[key].map(v=>Math.round(v/s.n));
     const lod=headGraft.metrics.activeLod;
     return {picture,stats,lod,seam:headGraft.auditSeam(lod)};
   };
   return {gl:gl.getParameter(gl.VERSION),three:T.REVISION,material:meshes[0].material.userData.hinakoNeckTint};
 },profile==='mobile');
 const scenes=[
   {name:'wave',hours:12,cloud:.25,dist:1.49,y:.668,greet:true},
   {name:'standing',hours:14,cloud:.80,dist:4.65,y:.82},
   {name:'run',hours:9,cloud:.28,dist:4.65,y:.82,speed:3.9,angle:-.32},
   {name:'ride',hours:17.2,cloud:.44,dist:4.90,y:.91,speed:5.8,ride:true,angle:.80}
 ];
 const report={artVersion,profile,sha256,info,method:'Chrome WebGL 2. Production avatar and packed assets under the game summer-light rig. Mean visible sRGB bytes from unlit atlas, corrected diffuse and AgX framebuffer. No scenery, shadows, postprocessing or device performance measurements.',scenes:[],errors};
 const failures=[];
 const check=(test,reason)=>{if(!test)failures.push(reason)};
 const rg=rgb=>rgb[0]-rgb[1];
 const gap=(a,b)=>Math.max(...a.map((v,i)=>Math.abs(v-b[i])));
 for(const opts of scenes){
   const {picture,stats,lod,seam}=await page.evaluate(o=>window.sample(o),opts);
   fs.writeFileSync(path.join(out,opts.name+'.jpg'),Buffer.from(picture,'base64'));
   const name=opts.name;
   const scene={...opts,lod,seam,stats};
   report.scenes.push(scene);
   const limbs=['throat','arm','hand'];
   if(!opts.greet)limbs.push('knee');
   const cloth=['shirt','tie','collar'];
   const zones=['cheek','jaw','aboveJoin','belowJoin',...limbs,...cloth];
   const absent=zones.filter(k=>!(stats[k]?.n>=20));
   check(!absent.length,name+' missing visible samples: '+absent);
   if(absent.length)continue;
   // Compare chroma rather than absolute brightness, which varies with surface
   // orientation and the time of day. Report both raw and corrected values.
   const change=limbs.map(k=>Math.abs(rg(stats[k].lit)-rg(stats.cheek.lit)));
   const join=gap(stats.aboveJoin.lit,stats.belowJoin.lit);
   const fabric=Math.max(...cloth.map(k=>stats[k].maxChange));
   scene.metrics={maxCheekBodyRedGreenGap:Math.max(...change),maxNeckChannelGap:join,maxFabricShift:fabric};
   console.log(name,lod,'max cheek/body R-G gap',Math.max(...change),'join',join,'clothing shift',fabric);
   check(seam.samples>0 && seam.maxError<1e-5,name+' positional neck separation');
   check(fabric===0,name+' fabric tint');
   check(join<=9,name+' visible discontinuity at neck');
   check(rg(stats.cheek.albedo)>46,name+' lost cheek warmth');
   if(opts.greet){
     for(const k of ['nose','ear'])check(stats[k]?.n>=20 && rg(stats[k].lit)>=22,name+' missing or cold '+k);
   }
   for(const k of limbs){
     check(gap(stats.jaw.albedo,stats[k].albedo)<=20,name+' unmatched '+k+' base colour');
     check(Math.abs(rg(stats[k].lit)-rg(stats.cheek.lit))<=15,name+' unmatched '+k+' lighting');
   }
 }
 check(new Set(report.scenes.map(s=>s.lod)).size===2,'both head detail levels should be covered');
 report.failures=failures;
 report.passed=!errors.length&&!failures.length;
 fs.writeFileSync(path.join(out,'measurements.json'),JSON.stringify(report,null,2)+'\n');
 if(!report.passed)throw new Error([...errors,...failures].join(' | ').slice(0,1800));
} finally {await browser.close()}
