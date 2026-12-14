// Real-time test of the shipped Web Audio graph. No virtual clock, microphone,
// mocked buffers or game control hooks. --film also records the WebGL canvas.
import {chromium} from 'playwright-core';
import {writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const url=process.argv[2]||'http://127.0.0.1:4173/',out=process.argv[3]||'work/audio';
const mobile=process.argv.includes('--mobile'),film=process.argv.includes('--film');
mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:mobile?{width:844,height:390}:{width:1280,height:720},isMobile:mobile,hasTouch:mobile});
const report={mobileEmulation:mobile,physicalDevice:false,film,checks:[],errors:[]};
const check=(name,pass)=>{report.checks.push({name,passed:!!pass});assert(pass,name);};
page.on('pageerror',e=>report.errors.push(e.message));
page.on('console',e=>{if(e.type()==='error')report.errors.push(e.text().slice(0,280));});
const round=x=>+x.toFixed(5),wait=t=>page.waitForTimeout(t);
const press=k=>page.keyboard.press(k),down=k=>page.keyboard.down(k),up=k=>page.keyboard.up(k);
const trigger=async id=>mobile?page.tap('#'+id):page.click('#'+id);
const marker=label=>page.evaluate(label=>window.label=label,label);
const zoom=amount=>page.evaluate(amount=>document.querySelector('#scene canvas').dispatchEvent(new WheelEvent('wheel',{deltaY:amount,cancelable:true})),amount);
const drag=async dx=>{
 const {width,height}=page.viewportSize();
 await page.mouse.move(width*.5,height*.5);await page.mouse.down();await page.mouse.move(width*.5+dx,height*.5+4,{steps:4});await page.mouse.up();
};
try{
 await page.addInitScript(()=>{
  const link=AudioNode.prototype.connect,start=AudioBufferSourceNode.prototype.start;
  window.samples=[];window.sources=[];window.label='intro';
  AudioNode.prototype.connect=function(dest,...args){
   if(dest===this.context.destination&&!window.monitor){
    const ctx=this.context,meter=ctx.createAnalyser(),bus=ctx.createMediaStreamDestination();
    meter.fftSize=2048;
    link.call(this,meter);link.call(this,bus);
    window.monitor={ctx,bus,meter};
   }
   return link.call(this,dest,...args);
  };
  AudioBufferSourceNode.prototype.start=function(when=0,offset=0,...args){
   if(this.buffer?.sampleRate===24000)window.sources.push({when,offset,duration:this.buffer.duration,label});
   return start.call(this,when,offset,...args);
  };
 });
 await page.goto(url,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.Ricewind&&document.getElementById('loading').style.display==='none',null,{timeout:80000});
 Object.assign(report,await page.evaluate(()=>{
  const el=document.getElementById('timeSlider');el.value=16.1;el.dispatchEvent(new Event('input'));
  return {version:Ricewind.version,profile:Ricewind.getState().assetProfile,script:performance.getEntriesByType('resource').map(e=>e.name.split('/').pop()).find(n=>n.endsWith('.js'))};
 }));
 await trigger('startBtn');
 await page.waitForFunction(()=>window.monitor?.ctx.state==='running'&&Ricewind.getState().voice,null,{timeout:5500});
 Object.assign(report,await page.evaluate(film=>{
  const {ctx,bus,meter}=monitor,data=new Float32Array(meter.fftSize);
  if(film){
   const stream=document.querySelector('#scene canvas').captureStream(30);
   stream.addTrack(bus.stream.getAudioTracks()[0]);
   const rec=window.rec=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8,opus',videoBitsPerSecond:11000000,audioBitsPerSecond:128000});
   const chunks=[];rec.ondataavailable=e=>chunks.push(e.data);
   window.bytes=new Promise(res=>rec.onstop=()=>{
    const f=new FileReader();f.onload=()=>res(f.result.split(',')[1]);f.readAsDataURL(new Blob(chunks));
   });
  }
  function sample(){
   const s=Ricewind.getState(),v=s.voice,b=v.breath;
   meter.getFloatTimeDomainData(data);let peak=0,sum=0;
   for(const val of data){peak=Math.max(peak,Math.abs(val));sum+=val*val;}
   samples.push({label,t:ctx.currentTime,rms:Math.sqrt(sum/data.length),peak,seconds:v.seconds,speaking:v.playing,
    gesture:s.gesture,elapsed:s.gestureTime,open:s.face.mouthOpen,purse:s.face.purse,active:b.active,
    inhales:b.inhales,exhales:b.exhales,effort:b.effort,bpm:b.bpm,speed:s.speed,mode:s.mode,paused:s.render.paused});
   if(!window.done)requestAnimationFrame(sample);
  }
  requestAnimationFrame(sample);
  return {sampleRate:ctx.sampleRate,clipSeconds:Ricewind.getState().voice.duration};
 },film));
 if(film)await press('h');
 await wait(450);
 await press('f');await press('c');await press('c');await press('c');
 await wait(1100);
 if(film)await page.evaluate(()=>rec.start());
 await wait(400);
 await marker('hello');
 if(mobile&&!film)await trigger('greetBtn');else await press('g');
 if(film){await wait(1140);await zoom(-550);}
 await page.waitForFunction(()=>!Ricewind.getState().gesture);
 await marker('rest');await wait(680);
 if(!film){
  await marker('interrupt');await press('g');
  await page.waitForFunction(()=>Ricewind.getState().voice.seconds>.15&&Ricewind.getState().voice.playing);
  if(mobile)await trigger('pauseBtn');else await press('p');await wait(260);await marker('paused');await wait(240);
  await marker('resume');await trigger('resumeBtn');await wait(500);
  await trigger('soundBtn');await wait(290);await marker('mute');await wait(230);
  await marker('unmute');await trigger('soundBtn');await wait(460);
  await marker('cancel');await down('w');await wait(320);await up('w');await wait(650);
 }
 await press('f');
 await page.waitForFunction(()=>Ricewind.getState().mode==='ride',null,{timeout:4000});
 await press('c');await wait(520);await marker('ride');await down('w');await wait(2100);
 await press('c');await press('c');await zoom(-440);await drag(-28);await wait(2300);
 await press('c');await drag(-90);await wait(2900);
 await up('w');await marker('brake');await down('Space');await page.waitForFunction(()=>Math.abs(Ricewind.getState().speed)<.08);
 await up('Space');await press('f');await wait(720);
 await marker('run');await down('Shift');await down('w');await wait(3100);
 await press('c');await press('c');await press('c');await zoom(-480);await wait(2750);
 await press('c');await zoom(160);await drag(33);await wait(1150);
 await marker('recover');await up('w');await up('Shift');await wait(3100);
 const {samples,sources}=await page.evaluate(film=>{window.done=true;if(film)rec.stop();return {samples,sources};},film);
 if(film)writeFileSync(join(out,'play.webm'),Buffer.from(await page.evaluate(()=>bytes),'base64'));
 report.sections={};
 const section=key=>samples.filter(x=>x.label===key);
 const max=(rows,k)=>Math.max(...rows.map(s=>s[k]));
 const min=(rows,k)=>Math.min(...rows.map(s=>s[k]));
 for(const k of new Set(samples.map(s=>s.label))){
  const rows=section(k),range=field=>[round(min(rows,field)),round(max(rows,field))];
  report.sections[k]={frames:rows.length,duration:round(rows.at(-1).t-rows[0].t),speed:range('speed'),effort:range('effort'),bpm:range('bpm'),peak:round(max(rows,'peak')),rms:range('rms'),inhales:max(rows,'inhales')-min(rows,'inhales'),exhales:max(rows,'exhales')-min(rows,'exhales')};
 }
 report.speech=sources.filter(s=>s.duration===report.clipSeconds);
 const line=report.speech[0],rows=section('hello').filter(x=>x.speaking);
 const clip=(a,b)=>rows.filter(x=>x.seconds>=a&&x.seconds<=b);
 check('single scheduled greeting with audible output',line?.offset===0&&rows.length>28&&max(rows,'rms')>.08);
 const skew=rows.map(x=>Math.abs(x.t-line.when-x.seconds));
 report.maxClockDifferenceMs=round(1000*Math.max(...skew));
 check('face time follows the sample clock within one rendered frame',report.maxClockDifferenceMs<80&&rows.every(x=>Math.abs(x.elapsed-.42-x.seconds)<.001));
 check('open vowel, inhalation, consonant and rounded vowel align with playback',max(clip(.24,.42),'open')>.8&&min(clip(.5,.67),'open')<.1&&min(clip(1.7,1.8),'open')<.28&&max(clip(2.34,2.53),'purse')>.82);
 check('recorded pause is quieter and no exertion sound doubles the voice',max(clip(.51,1.30),'rms')<max(clip(.05,.4),'rms')*.3&&!rows.some(x=>x.active));
 check('output has headroom',max(samples,'peak')<.998);
 if(!film){
  check('pause freezes mouth and silences output',max(section('paused'),'rms')<.0005&&section('paused').every(x=>x.paused&&x.elapsed===section('paused')[0].elapsed));
  check('mute advances the face silently',max(section('mute'),'rms')<.0005&&report.sections.mute.duration>.1);
  check('resume and unmute continue at the current offset',report.speech.length===4&&report.speech[2].offset>.05&&report.speech[3].offset>report.speech[2].offset+.60&&max(section('unmute'),'rms')>.03);
  check('walking cancels speech',!section('cancel').at(-1).speaking&&!section('cancel').at(-1).gesture);
 }
 for(const k of ['ride','run']){
  const x=report.sections[k];
  check(k+' triggers alternating exercise samples',x.inhales>=2&&x.exhales>=2&&x.effort[1]>.48&&section(k).some(s=>s.active&&s.rms>.002));
 }
 check('breathing settles after stopping',report.sections.recover.bpm[0]<report.sections.run.bpm[1]-5);
 check('no playback error',!report.errors.length);
 report.passed=true;
}finally{
 writeFileSync(join(out,'audio.json'),JSON.stringify(report,null,2)+'\n');
 console.log(report.profile,report.checks.length,report.errors,report.checks.filter(x=>!x.passed));
 await browser.close();
}
