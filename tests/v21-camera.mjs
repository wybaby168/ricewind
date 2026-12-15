// Fixed in-game portrait sequence for a local build or the deployed site.
// Use only the shipped page, DOM controls, keyboard, pointer and Ricewind.getState.
// Advance the browser animation clock at 60 Hz. This is not a frame rate measurement.
import {chromium} from 'playwright-core';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {join} from 'node:path';
const url=process.argv[2]||'http://127.0.0.1:4173/',dir=process.argv[3]||'work/scenes';
const mobile=process.argv.includes('--mobile'),study=process.argv.includes('--study');
fs.mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--enable-unsafe-swiftshader']});
const errors=[],summary={mobileEmulation:mobile,simulationHz:60,shots:[],errors};
async function sequence(){
 const page=await browser.newPage({viewport:mobile?{width:430,height:854}:study?{width:1720,height:1520}:{width:1032,height:912},deviceScaleFactor: mobile?2:1,hasTouch:mobile,isMobile:mobile});
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,480))});
 await page.addInitScript(()=>{
  const next=requestAnimationFrame.bind(window);
  window.requestAnimationFrame=fn=>{
   if(fn.name!=='frame')return next(fn);
   window.drawGame=fn;
   return -1;
  };
  window.advance=(steps,capture,study)=>{
   for(let j=0;j<steps;j++)window.drawGame(window.stamp+=1000/60);
   const s=Ricewind.getState(),c=s.characterDiagnostics,a=s.atmosphere;
   const sample={mode:s.mode,speed:s.speed,x:s.x,z:s.z,head:s.heading,run:c.runBlend||0,
    gesture:s.gesture,close:s.render.gestureCamera,greet:c.greetGestureWeight||0,hair:c.hairGestureWeight||0,
    brow:s.face.brow||0,contact:c.secondary.brush.weight,tongue:s.face.tongueDrive||0,windBase:a.windBase,heading:a.windDirection,open:s.face.mouthOpen,blink:s.face.blink,smile:s.face.smile,away:c.attention.away,
    phase:c.breath.phase,effort:c.breath.effort,bpm:c.breath.bpm,airSpeed:c.secondary.flow.speed,
    camera:s.render.cameraMode,focus:a.focus,wind:a.wind,shafts:a.shafts,day:a.daylight,
    mist:a.fogDensity,quality:s.quality,shadows:s.render.shadows,post:s.render.postProcessing,
    triangles:s.triangles,width:s.render.width,height:s.render.height,lost:s.render.contextLost};
   return {sample,img:capture?document.querySelector('#scene canvas').toDataURL('image/jpeg',study?.99:.96).split(',')[1]:null};
  };
 });
 try{
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.Ricewind&&window.drawGame,null,{timeout:85000});
  const id=await page.evaluate(()=>{
   window.stamp=performance.now();
   const byId=id=>document.getElementById(id);
   if(byId('soundBtn').getAttribute('aria-pressed')!=='false')byId('soundBtn').click();
   byId('autoTime').click();byId('autoWeather').click();
   advance(5,false);
   return {version:Ricewind.version,script:performance.getEntriesByType('resource').map(e=>new URL(e.name).pathname.split('/').pop()).find(n=>n.endsWith('.js'))};
  });
  assert(!summary.script||id.script===summary.script);
  Object.assign(summary,id);
  await page.waitForFunction(()=>document.getElementById('loading').style.display==='none');
  const hour=h=>page.evaluate(h=>{const input=document.getElementById('timeSlider');input.value=h;input.dispatchEvent(new Event('input'))},h);
  const press=k=>page.keyboard.press(k);
  const step=n=>page.evaluate(n=>advance(n,false).sample,n);
  const zoom=async amount=>page.evaluate(amount=>document.querySelector('#scene canvas').dispatchEvent(new WheelEvent('wheel',{deltaY:amount,cancelable:true})),amount);
  const drag=async(dx,dy=0)=>{
   const x=mobile?212:564,y=mobile?402:390;
   await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+dx,y+dy,{steps:4});await page.mouse.up();
  };

  await hour(15.5);
  await page.evaluate(()=>{document.getElementById('startBtn').click();window.stamp=performance.now()});
  await press('h');await press('f');await step(6);
  for(let j=0;j<3;j++)await press('c');
  const record=async (name,n)=>{
   const {sample,img}=await page.evaluate(([n,study])=>advance(n,true,study),[n,study]);
   assert(sample.camera===3&&sample.mode==='walk'&&!sample.lost);
   fs.writeFileSync(join(dir,name+'.jpg'),Buffer.from(img,'base64'));
   summary.shots.push({name,...sample});
  };
  await record('default',60);
  await drag(-22);
  await zoom(-545);await record('front',49);
  await drag(-118);await record('turn',50);
  if(study){
   // 0.006 radians per drag pixel. The near profile retains the far
   // lashes in frame. Also retain the usual full profile as a check.
   await drag(-92);await record('oblique',44);
   await drag(-38);await record('profile',39);
  }else{await drag(-130);await record('profile',47)}
  await drag(225);await step(50);
  await press('g');await record('greet',54);
  assert.deepEqual(errors,[]);
  console.log(id.version,id.script,summary.shots.map(v=>[v.name,v.blink,v.open,v.width,v.height]));
  fs.writeFileSync(join(dir,'shots.json'),JSON.stringify({...summary,url},null,2)+'\n');
 }finally{await page.close()}
}
try{await sequence()}finally{await browser.close()}
