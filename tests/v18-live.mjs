// Start each device in a separate anonymous Chrome context. Compare the
// decoded response bodies with dist before testing in-game interactions.
import {chromium} from 'playwright-core';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const [url='http://127.0.0.1:4194/',out,commit]=process.argv.slice(2);
const version=JSON.parse(readFileSync('package.json')).version;
const sculpt=JSON.parse(readFileSync('validation-v24/surface.json'));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const report={url,commit,runs:[],passed:false};
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--enable-unsafe-swiftshader']});
try{
 for(const mobile of [true,false]){
  const page=await browser.newPage({isMobile:mobile,hasTouch:mobile,acceptDownloads:true,
   viewport:mobile?{width:412,height:804}:{width:1366,height:768},deviceScaleFactor:mobile?2:1});
  const result={profile:mobile?'mobile':'desktop',assets:[],errors:[]};
  report.runs.push(result);
  const capture=response=>{
   const address=response.url().split('?')[0];
   if(!address.startsWith(url))return;
   const name=address.slice(url.length)||'index.html';
   if(name!=='index.html'&&!/^assets\/[\w.-]+$/.test(name))return;
   requests.push(response.body().then(bytes=>{
    result.assets.push({name,status:response.status(),bytes:bytes.length,
      match:bytes.equals(readFileSync('dist/'+name))});
   }).catch(e=>result.errors.push(e.message)));
  };
  const requests=[];
  page.on('response',capture);
  page.on('pageerror',e=>result.errors.push(e.message));
  page.on('console',e=>{if(e.type()==='error')result.errors.push(e.text().slice(0,200))});
  await page.goto(url,{waitUntil:'domcontentloaded',timeout:90000});
  await page.waitForFunction(()=>window.Ricewind&&document.querySelector('#loading').style.display==='none',null,{timeout:90000});
  page.off('response',capture);await Promise.all(requests);
  result.assets.sort((a,b)=>a.name.localeCompare(b.name));
  const expected=await page.evaluate(()=>({version:Ricewind.version,profile:Ricewind.getState().assetProfile}));
  result.version=expected.version;
  assert.deepEqual(expected,{version,profile:result.profile});
  assert(result.assets.length===14&&result.assets.every(a=>a.match&&a.status===200),JSON.stringify(result));
  result.surface=await page.evaluate(()=>Ricewind.getState().face.surface);
  assert.equal(result.surface?.sha256,sculpt.surfaceSHA256);
  assert.deepEqual(result.surface.positions,sculpt.levels.map(v=>v.positionSHA256));
  assert.deepEqual(await page.evaluate(()=>Ricewind.getState().face.dna.nativeMuscles),['brow','cheek','breath']);
  const click=id=>mobile?page.tap('#'+id):page.click('#'+id);
  if(await page.getAttribute('#soundBtn','aria-pressed')==='false')await click('soundBtn');
  await click('startBtn');
  const cdp=await page.context().newCDPSession(page);
  async function hold(id,key){
   if(!mobile)return page.keyboard.down(key);
   const b=await page.locator('#'+id).boundingBox();
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:b.x+b.width/2,y:b.y+b.height/2}]});
  }
  const release=key=>mobile?cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}):page.keyboard.up(key);
  await hold('touchGas','w');
  await page.waitForFunction(()=>{const s=Ricewind.getState();return s.speed>2&&s.voice.breath.played>=2},null,{timeout:15000});
  result.ride=await page.evaluate(()=>{
   const s=Ricewind.getState();
   return {mode:s.mode,x:s.x,breaths:s.voice.breath.played,bpm:s.voice.breath.bpm,quality:s.quality,triangles:s.triangles,speed:s.speed};
  });
  result.moving=result.ride.mode==='ride'&&result.ride.speed>1&&result.ride.triangles>0;
  result.quality=result.ride.quality;
  assert(result.moving);
  await release('w');await hold('touchBrake','Space');
  await page.waitForFunction(()=>Math.abs(Ricewind.getState().speed)<.1);
  await release('Space');await page.waitForTimeout(250);
  if(mobile)await click('mountBtn');else await page.keyboard.press('f');
  await page.waitForFunction(()=>Ricewind.getState().mode==='walk'&&!document.querySelector('#greetBtn').disabled);
  const pose=()=>page.evaluate(()=>{
   const s=Ricewind.getState(),c=s.characterDiagnostics;
   return {audible:s.audioAudible,voice:s.voice.playing,seconds:s.voice.seconds,elapsed:s.gestureTime,
    gesture:s.gesture,shot:s.render.gestureCamera,mouth:s.face.mouthOpen,tongue:s.face.tongueDrive,
    dna:s.face.dna,wave:c.greetGestureWeight,contact:c.secondary.brush.weight};
  });
  if(mobile)await click('greetBtn');else await page.keyboard.press('g');
  await page.waitForFunction(()=>{const s=Ricewind.getState();return s.voice.playing&&s.face.mouthOpen>.45&&s.characterDiagnostics.greetGestureWeight>.6});
  result.wave=await pose();
  assert.equal(result.wave.dna.backend,'OpenRigLogic');assert.equal(result.wave.dna.creator,true);
  assert(result.wave.dna.solves>10 && result.wave.dna.cheekL>0);
  assert(result.wave.audible&&result.wave.gesture==='greet');
  await page.waitForFunction(()=>!Ricewind.getState().gesture&&!document.querySelector('#hairBtn').disabled);
  if(mobile)await click('hairBtn');else await page.keyboard.press('j');
  await page.waitForFunction(()=>Ricewind.getState().characterDiagnostics.secondary.brush.weight>.56);
  result.hair=await pose();assert.equal(result.hair.gesture,'hair');
  if(!mobile){
   await click('settingsBtn');
   const [file]=await Promise.all([page.waitForEvent('download',{timeout:90000}),click('downloadBtn')]);
   const bytes=readFileSync(await file.path());
   result.download={filename:file.suggestedFilename(),bytes:bytes.length,sha256:sha(bytes),match:bytes.equals(readFileSync('standalone/ricewind.html'))};
   assert(result.download.match);await file.delete();
  }
  assert.deepEqual(result.errors,[]);
  console.log(result.profile,result.version,result.assets.length,result.ride.speed,result.wave.mouth,result.hair.contact,result.download?.match);
  await page.close();
 }
 report.passed=true;
}finally{
 if(out)writeFileSync(out,JSON.stringify(report,null,2)+'\n');
 await browser.close();
}
