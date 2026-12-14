// Assemble full-size crops of the fixed-scale camera without retouching.
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {writeFileSync} from 'node:fs';
const ref=await loadImage('art/hinako-v18-design.png');
const photo=(name,v=19)=>loadImage('validation-v'+v+'/portrait/'+name+'.png');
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
 const save=name=>writeFileSync('art/hinako-v19-'+name+'.jpg',c.toBuffer('image/jpeg',96));
 return {g,text,draw,save};
};
{
 const {text,draw,save}=sheet(1344,1194);
 text('阳菜子   /   表情与视线',22,44,26);text('RICEWIND      19     /     OPENRIGLOGIC',1010,42,16,'#63766c');
 const captions=['平视','看向远处','微笑','合眼','吸气','问候'];
 for(const [i,key] of ['neutral','aside','smile','rest','inhale','word'].entries()){
  const x=20+436*(i%3),y=70+554*Math.floor(i/3);
  draw(await photo(key),x,y,432,510,184,0);
  text('0'+(i+1),x+4,y+536,15,'#ae7747');text(captions[i],x+42,y+537,18);
 }
 save('expressions');
}
{
 const {text,draw,save}=sheet(1400,1568);
 const sources=['圆脸设定','游戏   /   V18.5','游戏   /   V19'];
 for(let i=0;i<3;i++){
  const y=522*i;
  text(sources[i],20,y+37,21);
  text(['正面','斜侧','侧面'].join('          /          '),1112,y+35,16,'#63766c');
  for(const [j,key] of ['front','turn','profile'].entries()){
   draw(i===0?ref:await photo(key,i===1?18:19),18+456*j,y+50,452,468,[174,112,36][j]+(i===0?724*j:0),38);
  }
 }
 save('angles');
}
