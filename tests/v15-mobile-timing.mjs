// Stock wall clock and genuine rAF. Chrome draws the phone assets on the host
// GPU. The results describe this touch viewport, never a physical phone.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
const url=process.argv[2]||'http://127.0.0.1:4173/',out=process.argv[3]||'work/mobile-timing.json';
const viewport={width:412,height:804},deviceScaleFactor=3;
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--enable-unsafe-swiftshader']});
const report={mobileEmulation:true,physicalDevice:false,viewport,deviceScaleFactor,
 browser:'Chrome '+browser.version(),clock:'real-time rAF',presets:{},errors:[]};
async function exercise(quality){
 const page=await browser.newPage({viewport,isMobile:true,hasTouch:true,deviceScaleFactor});
 try{
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('console',e=>{if(e.type()==='error')report.errors.push(e.text().slice(0,220))});
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.Ricewind&&document.getElementById('loading').style.display==='none',null,{timeout:90000});
  const result=report.presets[quality]=await page.evaluate(()=>{
    const gl=document.querySelector('#scene canvas').getContext('webgl2'),ext=gl.getExtension('WEBGL_debug_renderer_info');
    return {gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'unavailable',version:Ricewind.version,
     script:performance.getEntriesByType('resource').map(e=>e.name.split('/').pop()).find(n=>n.endsWith('.js')),samples:{}};
  });
  const cdp=await page.context().newCDPSession(page);
  const touch=(action,points=[])=>cdp.send('Input.dispatchTouchEvent',{type:'touch'+action,touchPoints:points.map(([x,y],id)=>({x,y,id}))});
  const key=async id=>{const b=await page.locator('#'+id).boundingBox();return [b.x+b.width*.5,b.y+b.height*.5]};
  const wait=t=>page.waitForTimeout(t);
  const hold=async(id,ms)=>{await touch('Start',[await key(id)]);await wait(ms)};
  async function test(label,ms){
   const sample=await page.evaluate(async ms=>{
    const first=await new Promise(requestAnimationFrame),initial=Ricewind.getState(),dnaStart=initial.face.dna.solves,breaths=initial.voice?.breath.played||0;
    let last=first,frames=initial.render.frame,changed=0,worst=0,hidden=false;
    const times=[],triangles=[],speeds=[],lips=[],smiles=[],brush=[],wave=[];
    while(last-first<ms){
     const t=await new Promise(requestAnimationFrame),s=Ricewind.getState();
     if(frames!==s.render.frame)changed++;
     frames=s.render.frame;
     hidden||=document.hidden||s.render.contextLost||s.render.paused;
     times.push(t-last);worst=Math.max(worst,t-last);last=t;
     brush.push(s.characterDiagnostics.secondary.brush?.weight||0);
     wave.push(s.characterDiagnostics.greetGestureWeight||0);
     triangles.push(s.triangles);speeds.push(s.speed);lips.push(s.face.mouthOpen);smiles.push(s.face.smile);
    }
    times.sort((a,b)=>a-b);
    const s=Ricewind.getState(),r=s.render,seconds=(last-first)/1000,f=v=>+v.toFixed(3),range=a=>[f(Math.min(...a)),f(Math.max(...a))];
    return {surface:s.face.surface.sha256,lod:s.face.activeLod,dna:s.face.dna,solves:s.face.dna.solves-dnaStart,audio:s.audioAudible,breaths:(s.voice?.breath.played||0)-breaths,greetings:s.voice?.starts,mode:s.mode,camera:r.cameraMode,preset:s.quality,mobile:r.mobile,post:r.postProcessing,profile:s.assetProfile,
     buffer:[r.width,r.height],scale:r.resolutionScale,seconds:f(seconds),callbacks:times.length,changed,hidden,
     renderedFPS:f(changed/seconds),p95IntervalMs:f(times[Math.ceil(times.length*.95)-1]),worstIntervalMs:f(worst),
     intervalsOver50ms:times.filter(x=>x>50.1).length,meanTriangles:Math.round(triangles.reduce((a,b)=>a+b,0)/triangles.length),
     wave:range(wave),brush:range(brush),speed:range(speeds),lips:range(lips),smiles:range(smiles),distance:f(Math.hypot(s.x-initial.x,s.z-initial.z))};
   },ms);
   result.samples[label]=sample;
   console.log(quality,label,sample.renderedFPS,sample.p95IntervalMs,sample.intervalsOver50ms,sample.speed,sample.lips,sample.smiles);
   assert.equal(sample.dna.backend,'OpenRigLogic');assert.equal(sample.dna.creator,true);
   assert.equal(sample.surface,JSON.parse(fs.readFileSync('validation-v23/surface.json')).surfaceSHA256);
   assert(sample.solves>0);
   assert(sample.audio&&sample.preset===quality&&sample.profile==='mobile'&&sample.mobile&&!sample.post&&!sample.hidden&&sample.changed>20);
   if(label==='ride'||label==='run'){
    assert(sample.mode===(label==='ride'?'ride':'walk')&&sample.breaths>=2&&sample.distance>4&&sample.lips[1]>.25);
   }else assert(sample.camera===3&&sample.speed[1]<.05);
  }
  if(await page.locator('#soundBtn').getAttribute('aria-pressed')==='false')await page.tap('#soundBtn');
  await page.tap('#startBtn');await wait(900);
  if(await page.evaluate(()=>Ricewind.getState().quality)!==quality){
   await page.tap('#settingsBtn');await wait(480);
   await page.tap('[data-quality="'+quality+'"]');await wait(450);await page.tap('#closeSettings');await wait(1100);
  }
  await hold('touchGas',1500);await test('ride',4300);await touch('End');
  await hold('touchBrake',600);await page.waitForFunction(()=>Math.abs(Ricewind.getState().speed)<.1);await touch('End');
  await wait(260);await page.tap('#mountBtn');await wait(1150);
  const [x,y]=await key('touchGas');
  await touch('Start',[[x,y]]);await wait(360);await touch('Move',[[x,y-62]]);
  await page.waitForFunction(()=>Ricewind.getState().sprinting&&Ricewind.getState().speed>2);
  await wait(500);await test('run',4300);await touch('End');
  await page.waitForFunction(()=>Ricewind.getState().speed<.05);
  for(let i=0;i<3;i++){await page.tap('#cameraBtn');await wait(200)}
  await wait(900);await test('portrait',4900);
  await touch('Start',[[150,320],[260,320]]);await wait(110);
  await touch('Move',[[92,320],[318,320]]);await wait(110);await touch('End');await wait(450);
  assert(await page.evaluate(()=>Ricewind.getState().render.zoom<.84));
  await test('close',4700);
  assert(result.samples.close.smiles[1]>.6||result.samples.portrait.smiles[1]>.6);
  if(await page.locator('#hairBtn').count()){
   await page.tap('#greetBtn');await test('wave',3200);
   assert(result.samples.wave.greetings===1&&result.samples.wave.wave[1]>.93&&result.samples.wave.lips[1]>.7);
   await page.waitForFunction(()=>!document.getElementById('hairBtn').disabled);
   await page.tap('#hairBtn');await test('hair',3300);
   assert(result.samples.hair.brush[1]>.45);
  }
  await cdp.detach();
 }finally{await page.close()}
}
try{
 for(const preset of ['medium','low'])await exercise(preset);
 assert.deepEqual(report.errors,[]);report.passed=true;
}finally{
 await browser.close();
 fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');
}
