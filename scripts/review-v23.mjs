// Assemble full-size crops of the fixed-scale camera without retouching.
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {readFileSync,writeFileSync} from 'node:fs';
const ref=await loadImage('art/hinako-v18-design.png');
const photo=(name,v=23)=>loadImage('validation-v'+v+'/portrait/'+name+'.png');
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
 const save=name=>writeFileSync('art/hinako-v23-'+name+'.jpg',c.toBuffer('image/jpeg',96));
 return {g,text,draw,save};
};
{
 const {text,draw,save}=sheet(1344,1194);
 text('阳菜子   /   表情与视线',22,44,26);text('RICEWIND      23     /     OPENRIGLOGIC',1010,42,16,'#63766c');
 const captions=['平视','看向远处','微笑','合眼','吸气','问候'];
 for(const [i,key] of ['neutral','aside','smile','rest','inhale','word'].entries()){
  const x=20+436*(i%3),y=70+554*Math.floor(i/3);
  draw(await photo(key),x,y,432,510,184,0);
  text('0'+(i+1),x+4,y+536,15,'#ae7747');text(captions[i],x+42,y+537,18);
 }
 save('expressions');
}
const labels=['圆脸三视图   /   设定','网页角色   /   V22','网页角色   /   V23'];
const angles=['front','turn','profile'];
{
 const {text,draw,save}=sheet(1400,1568);
 for(const [i,source] of labels.entries()){
  const y=522*i;
  text(source,20,y+37,21);
  ['正面','斜侧','侧面'].forEach((label,j)=>text(label,1236+j*56,y+35,16,'#63766c'));
  for(const [j,key] of angles.entries()){
   draw(i===0?ref:await photo(key,i+21),18+456*j,y+50,452,468,[174,112,36][j]+(i===0?724*j:0),38);
  }
 }
 save('angles');
}
{
 const {text,draw,save}=sheet(1400,540);
 for(const [i,title] of labels.entries()){
  const x=18+456*i;
  text(title,x+2,37,21);
  draw(i===0?ref:await photo('front',i+21),x,50,452,468,174,38);
 }
 save('front');
}
// Both versions use the exact same camera inputs and in-game time. Use the
// entire viewport width, with a single common vertical crop for every angle.
const frame=(i,key)=>loadImage('validation-v23/'+(i?'game':'prior')+'-mobile/'+key+'.jpg');
{
 const {text,draw,save}=sheet(1722,1544);
 for(const i of [0,1]){
  const y=i*760;
  text('游戏实景   /   V'+(22+i),20,y+40,24);
  text('竖屏    ·    15:30    /    人物特写',1450,y+38,18,'#63766c');
  for(const [j,key] of angles.entries())draw(await frame(i,key),18+564*j,y+55,558,700,0,38);
 }
 save('game');
}
{
 const {g,text,draw,save}=sheet(1722,773);
 for(const [i,title] of ['圆脸三视图   /   设定','网页游戏   /   V22','网页游戏   /   V23'].entries()){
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
 const {results}=JSON.parse(readFileSync('validation-v23/eyes/registration.json','utf8'));
 g.imageSmoothingEnabled=false;
 const images=[ref,await photo('front',22),await photo('front',23)];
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
 text('V22    /    原睑缘与内衬',20,48,30);
 text('V23    /    立体内眦与睑缘',900,48,30);
 for(const [i,[key,title]] of [['eye-turn','斜侧'],['eye-opposite','另一侧'],['eye-side','近侧面']].entries()){
  const y=98+429*i;
  const angle=JSON.parse(readFileSync('validation-v23/portrait/camera.json')).inspections.find(p=>p.name===key).angle;
  text(title+'    '+Math.round(Math.abs(angle*180/Math.PI))+'°',20,y-12,20,'#63766c');
  draw(await photo(key,22),20,y,864,384,0,0);
  draw(await photo(key,23),900,y,864,384,0,0);
 }
 save('canthus');
}
