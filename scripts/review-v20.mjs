// Assemble full-size crops of the fixed-scale camera without retouching.
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {writeFileSync} from 'node:fs';
const ref=await loadImage('art/hinako-v18-design.png');
const photo=(name,v=20)=>loadImage('validation-v'+v+'/portrait/'+name+'.png');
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
 const save=name=>writeFileSync('art/hinako-v20-'+name+'.jpg',c.toBuffer('image/jpeg',96));
 return {g,text,draw,save};
};
{
 const {text,draw,save}=sheet(1344,1194);
 text('阳菜子   /   表情与视线',22,44,26);text('RICEWIND      20     /     OPENRIGLOGIC',1010,42,16,'#63766c');
 const captions=['平视','看向远处','微笑','合眼','吸气','问候'];
 for(const [i,key] of ['neutral','aside','smile','rest','inhale','word'].entries()){
  const x=20+436*(i%3),y=70+554*Math.floor(i/3);
  draw(await photo(key),x,y,432,510,184,0);
  text('0'+(i+1),x+4,y+536,15,'#ae7747');text(captions[i],x+42,y+537,18);
 }
 save('expressions');
}
{
 const {g,text,draw,save}=sheet(1400,1568);
 const sources=['圆脸三视图   /   设定','MetaHuman   /   UE 5.9 关卡实拍','网页游戏   /   V20 角色近景'];
 for(let i=0;i<3;i++){
  const y=522*i;
  text(sources[i],20,y+37,21);
  ['正面','斜侧','侧面'].forEach((label,j)=>text(label,1236+j*56,y+35,16,'#63766c'));
  for(const [j,key] of ['front','turn','profile'].entries()){
   if(i===1){
    // The native studio uses perspective. Crop at the same eye height.
    const im=await loadImage('validation-v20/studio/'+key+'.jpg'),k=im.width/1080;
    const srcX=[540,460,401][j],scale=1.77;
    const sx=srcX-226*scale,sy=515-244*scale;
    g.drawImage(im,sx*k,sy*k,452*scale*k,468*scale*k,18+456*j,y+50,452,468);
   }else draw(i===0?ref:await photo(key),18+456*j,y+50,452,468,[174,112,36][j]+(i===0?724*j:0),38);
  }
 }
 save('angles');
}

{
 const {g,text,draw,save}=sheet(1400,576);
 const before=await loadImage('validation-v20/studio/before.jpg');
 const after=await loadImage('validation-v20/studio/front.jpg');
 const game=await photo('front');
 for(const [i,title] of ['UE 关卡   /   V19','UE 关卡   /   V20','网页游戏   /   V20'].entries()){
  const x=18+456*i;
  text(title,x+2,37,21);
  if(i<2)g.drawImage(i?after:before,124,62,832,920,x,50,452,500);
  else draw(game,x,50,452,500,174,2);
 }
 save('before-after');
}

{
 const {text,draw,save}=sheet(1400,540);
 for(const [i,title] of ['圆脸三视图   /   设定','网页游戏   /   V19','网页游戏   /   V20'].entries()){
  const x=18+456*i;
  text(title,x+2,37,21);
  draw(i===0?ref:await photo('front',i===1?19:20),x,50,452,468,174,38);
 }
 save('front');
}
