// Assemble full-size crops of the fixed-scale camera without retouching.
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {readFileSync,writeFileSync} from 'node:fs';
const ref=await loadImage('art/hinako-v18-design.png');
const photo=(name,v=24)=>loadImage('validation-v'+v+'/portrait/'+name+'.png');
const sheet=(w,h)=>{
 const c=createCanvas(w,h),g=c.getContext('2d');g.imageSmoothingQuality='high';
 g.fillStyle='#f6f4ee';g.fillRect(0,0,w,h);
 function text(str,x,y,size=17,color='#30493e'){
  g.font='600 '+size+'px "PingFang SC","Hiragino Sans GB","Noto Sans CJK SC",sans-serif';
  g.fillStyle=color;g.fillText(str,x,y);
 }
 function draw(img,x,y,w,h,sx,sy){
  g.drawImage(img,sx,sy,w,h,x,y,w,h);
 }
 const save=name=>writeFileSync('art/hinako-v24-'+name+'.jpg',c.toBuffer('image/jpeg',96));
 return {g,text,draw,save};
};
{
 const {text,draw,save}=sheet(1344,1194);
 text('阳菜子   /   表情与视线',22,44,26);text('RICEWIND      24     /     OPENRIGLOGIC',1010,42,16,'#63766c');
 const captions=['平视','看向远处','微笑','合眼','吸气','问候'];
 for(const [i,key] of ['neutral','aside','smile','rest','inhale','word'].entries()){
  const x=20+436*(i%3),y=70+554*Math.floor(i/3);
  draw(await photo(key),x,y,432,510,184,0);
  text('0'+(i+1),x+4,y+536,15,'#ae7747');text(captions[i],x+42,y+537,18);
 }
 save('expressions');
}
const labels=['圆脸三视图   /   设定','网页角色   /   V23','网页角色   /   V24'];
const angles=['front','turn','profile'];
{
 const {text,draw,save}=sheet(1400,1568);
 for(const [i,source] of labels.entries()){
  const y=522*i;
  text(source,20,y+37,21);
  ['正面','斜侧','侧面'].forEach((label,j)=>text(label,1236+j*56,y+35,16,'#63766c'));
  for(const [j,key] of angles.entries()){
   draw(i===0?ref:await photo(key,i+22),18+456*j,y+50,452,468,[174,112,36][j]+(i===0?724*j:0),38);
  }
 }
 save('angles');
}
{
 const {text,draw,save}=sheet(1400,540);
 for(const [i,title] of labels.entries()){
  const x=18+456*i;
  text(title,x+2,37,21);
  draw(i===0?ref:await photo('front',i+22),x,50,452,468,174,38);
 }
 save('front');
}
// Both versions use the exact same camera inputs and in-game time. Use the
// entire viewport width, with a single common vertical crop for every angle.
const frame=(i,key)=>loadImage('validation-v24/'+(i?'game':'prior')+'-mobile/'+key+'.jpg');
{
 const {text,draw,save}=sheet(1722,1544);
 for(const i of [0,1]){
  const y=i*760;
  text('游戏实景   /   V'+(23+i),20,y+40,24);
  text('竖屏    ·    15:30    /    人物特写',1450,y+38,18,'#63766c');
  for(const [j,key] of angles.entries())draw(await frame(i,key),18+564*j,y+55,558,700,0,38);
 }
 save('game');
}
{
 const {g,text,draw,save}=sheet(1722,773);
 for(const [i,title] of ['圆脸三视图   /   设定','网页游戏   /   V23','网页游戏   /   V24'].entries()){
  const x=18+564*i;
  text(title,x+2,40,23);
  if(!i)g.drawImage(ref,190,0,422,700*422/558,x,55,558,700);
  // Vertical crop only. Align eye height without scaling either game image.
  else draw(await frame(i-1,'front'),x,55,558,700,0,66);
 }
 save('game-front');
}
{
 const {g,text,save}=sheet(1160,872);
 const {results}=JSON.parse(readFileSync('validation-v24/eyes/registration.json','utf8'));
 g.imageSmoothingEnabled=false;
 const images=[ref,await photo('front',23),await photo('front',24)];
 for (const [i,source] of Object.values(results).entries()){
  const y=i*284;
  text(labels[i],36,y+45,24);
  text('虹膜宽度   '+source.diameter.toFixed(1)+' px',592,y+44,20,'#52685d');
  text('睫毛到虹膜下缘   '+source.darkSpan.toFixed(1)+' px',828,y+44,20,'#52685d');
  g.drawImage(images[i],264,253,272,54,36,y+63,1088,216);
 }
 save('eyes');
}
{
 const {draw,text,save}=sheet(1784,1390);
 text('V23    /    调整前',20,48,30);
 text('V24    /    眼角与角膜精修',900,48,30);
 for(const [i,[key,title]] of [['eye-turn','斜侧'],['eye-opposite','另一侧'],['eye-side','近侧面']].entries()){
  const y=98+429*i;
  const angle=JSON.parse(readFileSync('validation-v24/portrait/camera.json')).inspections.find(p=>p.name===key).angle;
  text(title+'    '+Math.round(Math.abs(angle*180/Math.PI))+'°',20,y-12,20,'#63766c');
  draw(await photo(key,23),20,y,864,384,0,0);
  draw(await photo(key,24),900,y,864,384,0,0);
 }
 save('canthus');
}
// In-game frames only. Both builds use the production renderer, camera 3
// at 15:30 and the same wheel, drag and keyboard events. The same crop is
// applied to both versions. Nothing is painted over the game.
const study=async (name,previous=false)=>{
 const dir='validation-v24/study'+(previous?'-before':'');
 const capture=JSON.parse(readFileSync(dir+'/shots.json'));
 const shot=capture.shots.find(s=>s.name===name);
 if(!shot||shot.camera!==3||shot.lost||shot.width!==1720||shot.height!==1520||
   capture.version!==(previous?'23.0.0':'24.0.0')||capture.errors.length)
  throw new Error('Unexpected frame: '+name);
 return loadImage(dir+'/'+name+'.jpg');
};
const views=[
 ['front','正面',319,566,436],
 ['turn','斜侧',66,323,435],
 ['oblique','近侧面',142,245,409],
 ['profile','侧面',229,217,409]
];
{
 const {g,text,save}=sheet(1660,858);
 for(const [j,i] of [0,2,3].entries()){
  const [name,title,full,eye,y]=views[i];
  const img=await study(name),x=16+548*j;
  text(title,x,45,25); if(j===2)text('稻风    /    V24    游戏实景',x+313,44,18,'#63766c');
  g.drawImage(img,full,0,1080,1160,x,64,532,571);
  g.drawImage(img,eye,y,595,219,x,646,532,196);
 }
 save('playable');
}
{
 const {g,text,save}=sheet(1560,653);
 for(const [i,[name,title,full,eye,y]] of views.entries()){
  const x=[116,708,1013,1285][i],w=[582,295,262,258][i];
  text(title,x,42,21);
  const left=[579,493,307,266][i],top=[464,458,441,439][i];
  for(const n of [0,1]){
   const oy=257+n*195;
   if(i===0)text(n?'V24':'V23',20,oy+98,25,n?'#215841':'#65756a');
   g.drawImage(await study(name,!n),left,top,w*.96,175,x,oy,w,182);
  }
 }
 text('设定',20,161,23,'#65756a');
 g.drawImage(ref,278,240,244,76,116,62,582,182);
 g.drawImage(ref,724+240,240,124,76,708,62,295,182);
 // The supplied sheet has one side view. Keep that panel spanning the two angles.
 g.drawImage(ref,1448+82,237,210,72,1013,62,530,182);
 save('in-game-eyes');
}
