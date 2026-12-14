// Run after npm run build and npm run preview. Pass --film for the full JPEG sequence.
// Use only the shipped page, DOM controls, keyboard, pointer and Ricewind.getState.
// Advance the browser animation clock at 60 Hz. This is not a frame rate measurement.
import {chromium} from 'playwright-core';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {join} from 'node:path';
const url=process.argv[2]||'http://127.0.0.1:4173/',dir=process.argv[3]||'work/scenes';
const film=process.argv.includes('--film'),mobile=process.argv.includes('--mobile');
fs.mkdirSync(join(dir,'frames'),{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--enable-unsafe-swiftshader']});
const errors=[],summary={mobileEmulation:mobile,simulationHz:60,outputHz:30,film,shots:[],errors};
const round=v=>Math.round(v*10000)/10000;
let total=0;
async function sequence(name){
 const page=await browser.newPage({viewport:mobile?{width:896,height:414}:{width:1280,height:720},hasTouch:mobile,isMobile:mobile});
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,480))});
 await page.addInitScript(()=>{
  const next=requestAnimationFrame.bind(window);
  window.requestAnimationFrame=fn=>{
   if(fn.name!=='frame')return next(fn);
   window.drawGame=fn;
   return -1;
  };
  window.advance=(steps,capture)=>{
   for(let j=0;j<steps;j++)window.drawGame(window.stamp+=1000/60);
   const s=Ricewind.getState(),c=s.characterDiagnostics,a=s.atmosphere;
   const sample={mode:s.mode,speed:s.speed,x:s.x,z:s.z,head:s.heading,run:c.runBlend||0,
    gesture:s.gesture,close:s.render.gestureCamera,greet:c.greetGestureWeight||0,hair:c.hairGestureWeight||0,
    brow:s.face.brow||0,contact:c.secondary.brush.weight,tongue:s.face.tongueDrive||0,windBase:a.windBase,heading:a.windDirection,open:s.face.mouthOpen,blink:s.face.blink,smile:s.face.smile,away:c.attention.away,
    phase:c.breath.phase,effort:c.breath.effort,bpm:c.breath.bpm,airSpeed:c.secondary.flow.speed,
    camera:s.render.cameraMode,focus:a.focus,wind:a.wind,shafts:a.shafts,day:a.daylight,
    mist:a.fogDensity,quality:s.quality,shadows:s.render.shadows,post:s.render.postProcessing,
    triangles:s.triangles,width:s.render.width,height:s.render.height,lost:s.render.contextLost};
   return {sample,img:capture?document.querySelector('#scene canvas').toDataURL('image/jpeg',.96).split(',')[1]:null};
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
  const weather=w=>page.evaluate(w=>document.querySelector('[data-weather="'+w+'"]').click(),w);
  const press=k=>page.keyboard.press(k),down=k=>page.keyboard.down(k),up=k=>page.keyboard.up(k);
  const step=n=>page.evaluate(n=>advance(n,false).sample,n);
  const zoom=async amount=>page.evaluate(amount=>document.querySelector('#scene canvas').dispatchEvent(new WheelEvent('wheel',{deltaY:amount,cancelable:true})),amount);
  const drag=async(dx,dy=0)=>{
   const x=mobile?450:640,y=mobile?235:360;
   await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+dx,y+dy,{steps:4});await page.mouse.up();
  };
  async function sample(label,frames,stills=[],include=true){
   const series=[],start=total;
   for(let i=0;i<frames;i++){
    const key=stills.includes(i),capture=film&&include;
    const {sample:s,img}=await page.evaluate(t=>advance(2,t),capture||key);
    if(s.lost||errors.length)throw Error(errors.join(' / ')||'context lost');
    series.push(s);
    if(key||capture){
     const bytes=Buffer.from(img,'base64');
     if(key)fs.writeFileSync(join(dir,label+'-'+i+'.jpg'),bytes);
     if(capture)fs.writeFileSync(join(dir,'frames',String(total).padStart(4,'0')+'.jpg'),bytes);
    }
    if(include)total++;
   }
   const range=k=>[Math.min(...series.map(s=>s[k])),Math.max(...series.map(s=>s[k]))].map(round);
   const shot={label,from:include?start:null,frames,camera:series[0].camera,mode:series[0].mode,post:series[0].post};
   for(const k of ['speed','head','open','blink','smile','away','effort','bpm','airSpeed','focus','day','wind','windBase','heading','hair','greet','contact','brow','tongue','mist','shafts','triangles'])shot[k]=range(k);
   console.log(label,shot.speed,shot.open,shot.smile,shot.focus);
   assert(series.every(s=>s.post===!mobile&&s.width===series[0].width&&s.height===series[0].height));
   summary.shots.push(shot);
   fs.writeFileSync(join(dir,label+'.json'),JSON.stringify(series,null,2));
  }
  await hour(name==='bike'?17.48:name==='walk'?16.15:12.5);
  await page.evaluate(()=>{document.getElementById('startBtn').click();window.stamp=performance.now()});
  await press('h');
  if(name==='acting'){
   await press('f');await step(73);
   await press('g');await sample('greet',113,[0,12,24,33,34,42,54,65,75,85,96,107]);
   await step(25);
   await press('j');await sample('hair',115,[0,15,28,38,46,56,66,72,84,99,109]);
   await step(30);
   for(let j=0;j<3;j++)await press('c');
   await step(35);
   await press('g');await zoom(-789);await step(28);
   await sample('hello',85,[0,7,9,15,21,27,35,44,55,64,74,80]);
   await step(47);
   await page.evaluate(()=>document.querySelector('[data-wind="6"]').click());
   await press('j');await drag(-62,8);await zoom(-232);await step(22);
   await sample('tuck',91,[0,12,21,28,35,45,55,65,78,90]);
  }else if(name==='bike'){
   await step(75);await down('w');await sample('evening',64,[0,30,55]);
   await press('c');await press('c');await drag(-24);await zoom(-490);await step(56);
   await sample('pedal',65,[0,28,53]);
   await press('c');await drag(-100,14);await zoom(-270);await step(42);
   await sample('riding',98,[0,15,30,45,60,75,90]);
   await up('w');await down('Space');await step(130);await up('Space');
  }else if(name==='walk'){
   await press('f');for(let i=0;i<3;i++)await press('c');
   await drag(-53,6);await zoom(-385);await step(42);
   await sample('idle',202,[0,16,32,53,74,97,119,138,162,183,201]);
   await press('c');await press('c');await press('c');
   await drag(-32,0);await zoom(-490);await step(71);
   await down('Shift');await down('w');await step(27);
   await sample('stride',66,[0,30,60]);
   await press('c');await zoom(66);await drag(80,5);await step(40);
   await sample('sprint',100,[0,15,30,45,60,75,90]);
   await up('w');await up('Shift');await step(24);
   await sample('recover',79,[0,35,55,78]);
  }else{
   await step(73);
   const wind=mode=>page.evaluate(mode=>document.querySelector('[data-wind="'+mode+'"]').click(),mode);
   await wind(0);await step(185);
   await press('c');await press('c');await drag(-90,3);await zoom(-450);await step(60);
   await sample('calm',15,[10]);
   await wind(6);await sample('gust',92,[12,31,62,80]);
   await page.evaluate(()=>document.getElementById('windTurn').click());
   await sample('turn',80,[15,40,64]);
   await wind('auto');await press('c');await press('c');await step(190);await sample('noon',2,[1],false);
   await hour(6.4);await step(20);await sample('morning',2,[1],false);
   await hour(22);await step(20);await sample('night',2,[1],false);
   await hour(15);await weather('rain');await step(222);await sample('rain',2,[1],false);
   await weather('fog');await step(224);await sample('fog',2,[1],false);
  }
 }finally{await page.close()}
}
try{
 if(process.argv.includes('--preview')){
  await sequence('acting');
 }else{
 for(const name of ['bike','acting','walk','weather'])await sequence(name);
 const shot=name=>summary.shots.find(s=>s.label===name);
 for(const name of ['riding','sprint']){
  const s=shot(name);
  assert(s.speed[0]>1&&s.open[1]>.3&&s.open[1]-s.open[0]>.12);
  assert(s.head[1]-s.head[0]<.25,'camera must not rotate the moving actor');
  assert(s.focus[0]>.51&&s.focus[1]-s.focus[0]<.15,'portrait must stay outside the face');
 }
 assert(shot('idle').smile[1]>.78&&shot('idle').away[1]>.88&&shot('idle').open[1]>.06);
 assert(shot('recover').effort[1]>shot('recover').effort[0]+.18);
 assert(shot('noon').day[0]===1&&shot('night').day[1]===0);
 assert(shot('rain').windBase[0]>4.8&&shot('fog').mist[0]>shot('rain').mist[0]);
 assert(mobile||shot('evening').shafts[1]>.35);
 assert(shot('calm').wind[1]===0&&shot('gust').wind[1]>5&&shot('turn').heading[1]-shot('turn').heading[0]>1.15);
 assert(shot('hair').contact[1]>.55&&shot('tuck').contact[1]>.55&&shot('hello').brow[1]>.5);
 assert(shot('greet').greet[1]>.95&&shot('hair').hair[1]>.95&&shot('tuck').windBase[1]>5.8);
 assert(shot('hello').open[1]>.48&&shot('hello').tongue[1]-shot('hello').tongue[0]>.15);
 }
 assert.deepEqual(errors,[]);
 summary.passed=true;
}finally{
 summary.sequenceFrames=total;
 fs.writeFileSync(join(dir,'scenes.json'),JSON.stringify(summary,null,2)+'\n');
 await browser.close();
}
