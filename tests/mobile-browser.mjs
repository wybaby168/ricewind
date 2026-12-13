// Real browser, emulated touch viewport. GPU timings here do not measure a phone.
// npm run preview, then node tests/mobile-browser.mjs [url] [output-directory]
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {chromium} from 'playwright-core';

const url=process.argv[2]||'http://127.0.0.1:4173/';
const out=path.resolve(process.argv[3]||'work/mobile-browser');
fs.mkdirSync(out,{recursive:true});
const sizes=[[320,568],[375,667],[390,844],[568,320],[640,300],[844,390],[1024,768],[412,804]];
const report={mobileEmulation:true,physicalDevice:false,errors:[],warnings:[],checks:[],layouts:[]};
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:412,height:804},isMobile:true,hasTouch:true,deviceScaleFactor:3.5});
 page.on('pageerror',e=>report.errors.push(e.message));
 page.on('console',m=>{
  if(m.type()==='error')report.errors.push(m.text().slice(0,400));
  if(m.type()==='warning')report.warnings.push(m.text().slice(0,400));
 });
 const check=(condition,label)=>{assert(condition,label);report.checks.push(label);};
 const wait=ms=>page.waitForTimeout(ms);
 const shot=name=>page.screenshot({path:path.join(out,name+'.jpg'),quality:95,scale:'css'});
 const state=()=>page.evaluate(()=>{
  const s=Ricewind.getState();
  return {version:Ricewind.version,profile:s.assetProfile,quality:s.quality,mode:s.mode,
   steer:s.steer,distance:s.distance,sprinting:s.sprinting,speed:s.speed,render:s.render};
 });
 const started=performance.now();
 await page.goto(url,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.Ricewind&&getComputedStyle(document.getElementById('loading')).display==='none',null,{timeout:90000});
 report.readyMs=Math.round(performance.now()-started);
 report.initial=await state();
 const {profile,quality,render}=report.initial;
 check(render.mobile&&['mobile','offline'].includes(profile),'touch viewport selects the mobile renderer');
 check(!render.postProcessing&&render.width*render.height<=620000,'mobile drawing buffer stays within budget');
 check(['medium','low'].includes(quality),'balanced or low initial preset');
 await shot('intro');
 await page.tap('#startBtn');
 await wait(900);
 const cdp=await page.context().newCDPSession(page);
 const touch=(action,points=[])=>cdp.send('Input.dispatchTouchEvent',{
  type:'touch'+action,touchPoints:points.map(([x,y],id)=>({x,y,id}))
 });
 const center=async selector=>{
  const {x,y,width,height}=await page.locator(selector).boundingBox();
  return [x+width/2,y+height/2];
 };
 const gas=await center('#touchGas'),right=await center('#touchRight');
 await touch('Start',[gas,right]);await wait(260);
 await touch('Move',[[gas[0],gas[1]-50],right]);
 await page.waitForFunction(()=>{const s=Ricewind.getState();return s.sprinting&&s.steer<-.1&&s.distance>.25;});
 report.ride=await state();
 // A right turn has negative steering in the game's +Z-forward frame.
 check(report.ride.sprinting&&report.ride.steer<0&&report.ride.distance>0,'two fingers can turn right and slide up to sprint');
 await touch('Cancel');
 await page.waitForFunction(()=>!Ricewind.getState().sprinting);
 check(await page.locator('.touchbtn.held').count()===0,'touch cancellation releases all controls');
 await touch('Start',[await center('#touchBrake')]);
 await page.waitForFunction(()=>Math.abs(Ricewind.getState().speed)<.1);
 await touch('End');
 await page.tap('#mountBtn');
 await page.waitForFunction(()=>Ricewind.getState().mode==='walk');
 check((await state()).mode==='walk','brake and dismount');
 await wait(900);
 const foot=await center('#touchGas');
 await touch('Start',[foot]);await wait(330);
 await touch('Move',[[foot[0],foot[1]-57]]);
 await page.waitForFunction(()=>{const s=Ricewind.getState();return s.mode==='walk'&&s.sprinting&&s.speed>2.;});
 await wait(510);
 report.jog=await state();
 check(report.jog.mode==='walk'&&report.jog.speed>2.0,'upward swipe triggers a real run on foot');
 await shot('run');
 await touch('End');
 await page.waitForFunction(()=>Ricewind.getState().speed<.02);
 check(!(await state()).sprinting,'releasing the sprint settles into an idle pose');
 await wait(350);
 for(let n=0;n<3;n++)await page.tap('#cameraBtn');
 await wait(1350);
 check((await state()).render.cameraMode===3,'portrait camera available on narrow screens');
 await shot('portrait');
 await touch('Start',[[150,325],[250,325]]);
 await touch('Move',[[125,325],[275,325]]);
 await touch('End');
 check((await state()).render.zoom<.9,'two-finger zoom');
 await page.tap('#cameraBtn');
 for(const [open,close,label] of [['#pauseBtn','#resumeBtn','pause'],['#bookBtn','#closeMemory','diary']]){
  await page.tap(open);await wait(260);
  const frame=(await state()).render.frame;await wait(250);
  check((await state()).render.frame===frame,label+' freezes rendering');
  await page.tap(close);
  await page.waitForFunction(f=>Ricewind.getState().render.frame>f,frame);
  check((await state()).render.frame>frame,label+' resumes rendering');
 }
 for(const [width,height] of sizes){
  await page.setViewportSize({width,height});await wait(300);
  const issues=await page.evaluate(()=>{
   const controls=[...document.querySelectorAll('#actionDock button,.touchbtn,#top button,#ridehud,#mapwrap')].filter(e=>e.offsetWidth&&e.offsetHeight);
   const issues=[];
   for(const [i,e] of controls.entries()){
    const a=e.getBoundingClientRect();
    if(a.x<0||a.y<0||a.bottom>innerHeight||a.right>innerWidth||e.scrollWidth>e.clientWidth+1)issues.push([e.id,'bounds']);
    for(const f of controls.slice(i+1)){
     const b=f.getBoundingClientRect();
     if(a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top)issues.push([e.id,f.id,'overlap']);
    }
   }
   return issues;
  });
  report.layouts.push({width,height,issues});
  if(width===568||width===320||width===844)await shot('walk-'+width+'x'+height);
 }
 check(report.layouts.every(l=>!l.issues.length),'eight landscape and portrait layouts fit without overlapping controls');
 await page.tap('#settingsBtn');await wait(460);
 await touch('Start',[[218,642]]);await wait(80);
 await touch('Move',[[218,268]]);await wait(100);await touch('End');await wait(230);
 check(await page.locator('#settings').evaluate(e=>e.scrollTop>0),'settings can be scrolled by touch');
 await page.tap('#closeSettings');await wait(400);
 const extension=await page.evaluateHandle(()=>document.querySelector('#scene canvas').getContext('webgl2').getExtension('WEBGL_lose_context'));
 await extension.evaluate(e=>e.loseContext());
 await page.waitForFunction(()=>Ricewind.getState().render.contextLost);await wait(400);
 await extension.evaluate(e=>e.restoreContext());
 await page.waitForFunction(()=>!Ricewind.getState().render.contextLost);
 check((await state()).quality==='low'&&(await state()).render.paused,'WebGL recovery pauses safely at low quality');
 await page.tap('#resumeBtn');
 await wait(800);
 report.restored=await state();
 check(!report.restored.render.paused&&report.restored.render.triangles>0&&report.restored.mode==='walk','restored scene still renders in walking mode');
 await shot('restored');
 check(!report.errors.length,'no browser errors');
 report.passed=true;
 console.log(JSON.stringify({passed:true,checks:report.checks.length,layouts:report.layouts.length,quality,profile,triangles:report.ride.render.triangles,warnings:report.warnings.length}));
}catch(error){
 report.passed=false;
 report.failure=error.message;
 throw error;
}finally{
 await browser.close();
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
}
