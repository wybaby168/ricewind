// Exercise the two live-game captures at each camera setting in the offline viewer.
import {chromium} from 'playwright-core';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome',headless:true});
try {
 for(const width of [360,1440]){
  const page=await browser.newPage({viewport:{width,height:860},hasTouch:width===360,isMobile:width===360});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(pathToFileURL(resolve(process.argv[2]||'validation-v23','review.html')).href);
  if(await page.locator('#cornerTabs').count()){
   const names=['eye-turn','eye-opposite','eye-side','eye-half','open','glance','closed'];
   for(const [i,key] of names.entries()){
    await page.locator('#cornerTabs button').nth(i).click();
    const saved=await page.evaluate(async()=>{
     const frames=[document.getElementById('oldEye'),document.getElementById('newEye')];
     await Promise.all(frames.map(f=>f.decode()));
     return frames.map(f=>[f.getAttribute('src'),f.closest('a').href===f.src,
       f.naturalWidth,f.naturalHeight,document.documentElement.scrollWidth<=innerWidth]);
    });
    assert.deepEqual(saved,['../validation-v22/',''].map(base=>[base+'portrait/'+key+'.png',true,
      ...(i<4?[864,384]:[1024,352]),true]));
   }
  }
  for(const [idx,suffix] of ['-mobile',''].entries()){
   await page.locator('#format button').nth(idx).click();
   for(const [i,key] of ['front','turn','profile','greet','default'].entries()){
    await page.locator('#pose button').nth(i).click();
    const saved=await page.evaluate(async()=>{
     const frames=[...document.querySelectorAll('.views img')];
     await Promise.all(frames.map(f=>f.decode()));
     return frames.map(f=>[f.getAttribute('src'),f.closest('a').href===f.src,
      f.naturalWidth,f.naturalHeight,document.documentElement.scrollWidth<=innerWidth]);
    });
    assert.deepEqual(saved,['prior','game'].map(folder=>[folder+suffix+'/'+key+'.jpg',true,
       ...(idx?[1032,912]:[558,1109]),true]));
   }
  }
  assert.deepEqual(errors,[]);
  await page.close();console.log('Verified all game frames at',width);
 }
}finally{await browser.close()}
