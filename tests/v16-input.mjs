// Drive real touch handlers and the built game in mobile Chrome emulation.
// Advance the game clock deterministically. Use mobile-timing for real rAF.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {join} from 'node:path';
import {chromium} from 'playwright-core';
const url=process.argv[2]||'http://127.0.0.1:4173/',out=process.argv[3]||'work/v16-input';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--enable-unsafe-swiftshader']});
fs.mkdirSync(out,{recursive:true});
const report={mobileEmulation:true,physicalDevice:false,checks:[],errors:[],samples:{}};
const page=await browser.newPage({viewport:{width:412,height:804},isMobile:true,hasTouch:true,deviceScaleFactor:2});
page.on('pageerror',e=>report.errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text().slice(0,400))});
const check=(ok,text)=>{assert(ok,text);report.checks.push(text);console.log(text)};
try{
 await page.addInitScript(()=>{
  const next=requestAnimationFrame.bind(window);
  window.requestAnimationFrame=fn=>{if(fn.name!=='frame')return next(fn);window.tick=fn;return -1;};
 });
 await page.goto(url,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.Ricewind&&window.tick,null,{timeout:80000});
 const advance=async (n=1,key)=>{
  const info=await page.evaluate(n=>{
   window.testTime??=performance.now();
   for(let i=0;i<n;i++)tick(window.testTime+=1000/30);
   const s=Ricewind.getState(),c=s.characterDiagnostics,a=s.atmosphere;
   return {mode:s.mode,camera:s.render.cameraMode,gesture:s.gesture,shot:s.render.gestureCamera,
    weight:c.greetGestureWeight||c.hairGestureWeight||0,t:s.gestureTime,line:document.getElementById('line').textContent,
    profile:s.assetProfile,paused:s.render.paused,speed:s.speed,open:s.face.mouthOpen,smile:s.face.smile,
    tongue:s.face.tongueDrive,brow:s.face.brow,brush:c.secondary.brush,zoom:s.render.zoom,
    wind:a.wind,base:a.windBase,vector:a.windVector,flow:c.secondary.lastWind,
    travel:a.windTravel,direction:a.windDirection,contextLost:s.render.contextLost};
  },n);
  if(info.contextLost)throw Error('context lost');
  if(key){report.samples[key]=info;await page.screenshot({path:join(out,key+'.jpg'),scale:'css',quality:95});}
  return info;
 };
 // The hand follows the temple and the padded tips contact different
 // strands as the wind changes. Measure the stroke over the same time
 // window in both entry paths, including frames with no contact.
 const stroke=async key=>{
  const weights=[];
  await advance(38);
  for(let i=40;i<=70;i+=2){
   const s=await advance(2);
   weights.push({t:s.t,weight:s.brush.weight,gap:s.brush.gapMetres});
  }
  const pose=await advance(0,key);
  pose.contact=weights;
  assert(weights.filter(s=>s.weight>.22).length>=4,'sustained hair contact during sweep');
  assert(weights.some(s=>s.gap!=null&&s.gap<.0085),'fingertips reach locks');
  return pose;
 };
 await advance(6);
 await page.waitForFunction(()=>document.getElementById('loading').style.display==='none');
 report.script=await page.evaluate(()=>performance.getEntriesByType('resource').map(e=>e.name.split('/').pop()).find(n=>n.endsWith('.js')));
 report.version=await page.evaluate(()=>Ricewind.version);
 report.profile=await page.evaluate(()=>Ricewind.getState().assetProfile);
 assert.equal(report.profile,url.startsWith('file:')?'offline':'mobile');
 assert.equal(await page.locator('#fatal').isVisible(),false);
 await page.tap('#soundBtn');await page.tap('#startBtn');
 const gated=()=>page.evaluate(()=>['greetBtn','hairBtn'].every(k=>document.getElementById(k).disabled));
 check(await gated(),'both actions gated on the bicycle');
 await page.tap('#mountBtn');await advance(40);
 check(!await gated(),'both actions available at rest');
 await page.tap('#greetBtn');const vowel=await advance(22),hi=await advance(13,'wave');
 check(hi.profile===report.profile&&hi.gesture==='greet'&&hi.shot==='greet'&&hi.weight>.98&&hi.line&&vowel.open>.88&&hi.open<.36,'tap to wave, look up and speak');
 check(await gated(),'a second tap cannot interrupt the gesture');
 await page.tap('#pauseBtn');const paused=await advance(16);
 check(paused.paused&&paused.t===hi.t,'pausing freezes the action');
 await page.tap('#resumeBtn');const back=await advance(91);
 check(!back.gesture&&!back.shot&&back.camera===0&&!back.line,'returns to the original view without a lingering caption');
 await page.tap('#hairBtn');const brush=await stroke('brush');
 check(brush.gesture==='hair'&&brush.shot==='hair'&&brush.contact.some(s=>s.weight>.55),'hair button moves the hand and displaces locks');
 const cdp=await page.context().newCDPSession(page);
 const touch=(action,points=[])=>cdp.send('Input.dispatchTouchEvent',{type:'touch'+action,touchPoints:points.map(([x,y],id)=>({x,y,id}))});
 const r=await page.locator('#touchGas').boundingBox();
 await touch('Start',[[r.x+r.width/2,r.y+r.height/2]]);
 const moving=await advance(25);await touch('End');
 check(moving.speed>.5&&!moving.gesture&&!moving.shot&&moving.weight<.03,'movement releases the pose and restores steering');
 await advance(43);
 for(let i=0;i<3;i++)await page.tap('#cameraBtn');
 await advance(27,'head');
 await page.touchscreen.tap(206,397);
 check(!(await advance(3)).gesture,'a tap on the face does not pick through to the back of the head');
 await touch('Start',[[175,267],[240,267]]);await touch('Move',[[160,267],[255,267]]);await touch('End');
 const zoomed=await advance(15,'zoom');
 check(!zoomed.gesture&&zoomed.zoom<.9,'pinch zoom does not start a gesture');
 await page.touchscreen.tap(206,227);
 const hit=await stroke('tap');
 check(hit.gesture==='hair'&&hit.contact.some(s=>s.weight>.55),'tapping the visible groom triggers a brush stroke');
 await page.tap('#cameraBtn');
 check(!(await advance(6)).shot,'manual camera switch takes precedence');
 await advance(75);
 await page.setViewportSize({width:844,height:390});await advance(16);
 await page.tap('#greetBtn');const wide=await advance(38,'landscape');
 check(wide.gesture==='greet'&&wide.shot==='greet','landscape controls still reach the gesture');
 await advance(90);
 await page.setViewportSize({width:412,height:804});await advance(6);
 await page.tap('#settingsBtn');await page.waitForTimeout(460);
 await page.tap('[data-wind="0"]');const still=await advance(100,'still');
 check(still.wind===0&&Math.hypot(still.flow.x,still.flow.z)<.01,'calm sets both weather and character airflow to zero');
 const held=await advance(10);
 check(held.travel.every((x,i)=>x===still.travel[i]),'cloud and vegetation drift stops at rest');
 await page.tap('[data-wind="6"]');const windy=await advance(76,'wind');
 await page.tap('#windTurn');const turned=await advance(64,'turn');
 check(windy.wind>4&&turned.direction-windy.direction>1.2&&turned.direction-windy.direction<1.94,'wind turns continuously by a quarter turn');
 check(Math.abs(Math.hypot(...turned.vector)-turned.wind)<1e-6&&Math.abs(Math.hypot(turned.flow.x,turned.flow.z)-turned.wind)<.7,'gust applied once');
 await page.tap('[data-wind="auto"]');await page.tap('[data-weather="rain"]');await page.tap('#closeSettings');
 const rain=await advance(142,'shower');
 check(rain.base>5.1&&rain.base<5.3,'automatic wind follows weather again');
 await cdp.detach();assert.deepEqual(report.errors,[]);report.passed=true;
}finally{
 fs.writeFileSync(join(out,'input.json'),JSON.stringify(report,null,2)+'\n');
 await browser.close();
}
