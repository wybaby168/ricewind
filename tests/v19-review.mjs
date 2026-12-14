import {chromium} from 'playwright-core';
import {pathToFileURL,fileURLToPath} from 'node:url';
import path from 'node:path';
import {accessSync} from 'node:fs';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 for(const width of [360,1440]){
  const errors=[];
  const p=await browser.newPage({viewport:{width,height:880},isMobile:width===360,hasTouch:width===360});
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto(pathToFileURL(path.resolve(process.argv[2]||'validation-v19','review.html')).href);
  const files=await p.$$eval('a',aa=>aa.map(a=>a.href.split('#')[0]).filter(x=>x.startsWith('file:')));
  for(const address of files)accessSync(fileURLToPath(address));
  await p.evaluate(async()=>{await Promise.all([...document.images].map(img=>{img.loading='eager';return img.decode()}))});
  const over=await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
  assert(!over,'page overflow');
  for(const group of ['source','angles','pick']){
   const buttons=await p.$$('#'+group+' button');
   for(const b of buttons){
    await b.click();assert.equal(await b.getAttribute('aria-pressed'),'true');
    await p.evaluate(()=>Promise.all(['face','left','right'].map(id=>document.getElementById(id).decode())));
   }
   await buttons[0].click();
  }
  await p.locator('#angles button').nth(2).click();
  await p.locator('#range').press('End');
  assert.equal(await p.locator('#range').inputValue(),'100');
  assert.equal(await p.locator('#stage').evaluate(s=>s.style.getPropertyValue('--cut')),'100%');
  await p.locator('#range').press('Home');
  await p.locator('#range').press('PageUp');
  assert.equal(await p.locator('#range').inputValue(),'10');
  await p.locator('#seek button').nth(1).click();
  await p.waitForFunction(()=>document.getElementById('film').currentTime>2.85);
  await p.evaluate(()=>document.getElementById('film').pause());
  const videos=await p.$$eval('video',vs=>vs.map(v=>[v.videoWidth,v.videoHeight,v.duration]));
  assert(videos[0][0]===1080&&videos[1][0]===1280);
  assert.deepEqual(errors,[]);
  console.log(width,files.length,videos,'OK');
  await p.close();
 }
}finally{await browser.close()}
