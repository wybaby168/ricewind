// Contact sheet of unretouched, camera-matched WebGL captures from the
// production rig. The only transformations are cropping and uniform scaling.
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {writeFileSync} from 'node:fs';
const capture=name=>loadImage('validation-v18/portrait/'+name+'.png');
const paper='#f6f4ed',ink='#243e36',sage='#335744',gold='#aa835a';
const W=1120;
function sheet(height){
 const c=createCanvas(W,height),g=c.getContext('2d');
 const rect=(x,y,w,h,color)=>{g.fillStyle=color;g.fillRect(x,y,w,h)};
 const text=(s,x,y,size,colour=ink,bold=true)=>{
  g.fillStyle=colour;g.font=(bold?'bold ':'')+size+'px "Hiragino Sans GB", "PingFang SC", "Noto Sans CJK SC", Arial, sans-serif';
  g.fillText(s,x,y);
 };
 rect(0,0,W,height,paper);
 g.imageSmoothingQuality='high';
 const photo=(p,x,y,w,h,box=[0,0,p.width,p.height])=>{
  const [sx,sy,sw,sh]=box;
  const scale=Math.max(w/sw,h/sh);
  g.drawImage(p,sx+(sw-w/scale)/2,sy+(sh-h/scale)/2,w/scale,h/scale,x,y,w,h);
 };
 const bar=(y,left,right,primary=false)=>{
  rect(10,y,W-20,34,primary?sage:'#fffdf7');
  text(left,22,y+23,16,primary?'white':ink);
  text(right,1096-g.measureText(right).width,y+23,16,primary?'#f5dfbe':gold);
 };
 const labels=(y,names)=>{
  const w=1108/names.length;
  names.forEach((s,j)=>{rect(8+j*w,y,w-4,34,'#fffdf7');text(s,20+j*w,y+23,16);});
 };
 return {text,rect,photo,bar,labels,save:key=>writeFileSync('art/hinako-v18-'+key+'.jpg',c.toBuffer('image/jpeg',96))};
}
{
 const {text,rect,photo,save}=sheet(829);
 for(const [col,suffix] of ['-18.4',''].entries()){
  const x=10+col*554;
  rect(x,10,546,46,col?sage:'#fffdf7');
  text(col?'调整后　V18.5':'调整前　V18.4',x+17,41,20,col?'#fffef9':ink);
  for(const [row,file] of ['open','eye-turn','eye-side'].entries()){
   const y=60+row*252;
   photo(await capture(file+suffix),x,y,546,244,row?undefined:[575,105,360,160]);
   rect(x+12,y+12,64,27,'#fffdf5');
   text(['正面','斜侧','侧面'][row],x+28,y+31,15);
  }
 }
 save('lid-contact');
}
{
 const {labels,photo,save}=sheet(502);
 for(const [i,key] of ['open','glance','blink','closed'].entries()){
  const x=10+i%2*554,y=10+Math.floor(i/2)*244;
  photo(await capture(key),x,y+34,546,204);
 }
 labels(10,['平视','转眼']);
 labels(254,['半闭眼','闭眼']);
 save('eyes');
}
const design=await loadImage('art/hinako-v18-design.png');
{
 const {bar,photo,save}=sheet(713);
 for(const [i,file] of ['design','open-18.4','open'].entries()){
  const ref=i===0,y=10+234*i;
  bar(y,['圆脸设定','调整前','调整后'][i],['REFERENCE','V18.4','V18.5'][i],i===2);
  photo(ref?design:await capture(file),10,y+34,1100,196,ref?[272.5,257,256,46]:[0,100,1024,184]);
 }
 save('round-eyes');
}
const names=['front','turn','profile'];
for(const [key,editions] of [['sculta',['design','18.4','18.5']],['comparison',['design','18.5']],['jaw',['design','18.2','18.5']]]){
 const {bar,photo,save}=sheet(12+394*editions.length);
 for(const [row,v] of editions.entries()){
  const ref=v==='design',last=v==='18.5',y=8+row*394;
  bar(y,ref?'圆脸设定':last?'游戏角色':'调整前',ref?'REFERENCE':'WEBGL   /   V'+v,last);
  for(const [j,name] of names.entries()){
   const p=ref?design:await capture(name+(last?'':'-'+v));
   const left=(ref?724*j:0)+[216,148,74][j];
   photo(p,8+369*j,y+35,366,355,[left,105,370,359]);
  }
 }
 save(key);
}
{
 const {labels,photo,save}=sheet(420);
 labels(9,['左侧光','法线方向','右侧光']);
 for(const [j,key] of ['clay-left','normals','clay-right'].entries())photo(await capture(key),8+369*j,44,366,366);
 save('surface');
}
{
 const {labels,photo,save}=sheet(436);
 labels(9,['圆脸设定','V18.1','V18.5']);
 for(const [j,key] of ['design','front-18.1','front'].entries())photo(j?await capture(key):design,8+369*j,44,366,383,[211,96,380,398]);
 save('proportions');
}
{
 const {photo,labels,save}=sheet(714);
 const names=['wave','smile','brush','tuck'];
 for(const [i,file] of names.entries()){
  const p=await loadImage('validation-v18/'+file+'.jpg');
  photo(p,9+(i%2)*554,43+Math.floor(i/2)*352,548,308);
 }
 labels(9,['挥手','微笑']);
 labels(361,['撩发','鬓发归位']);
 save('motion');
}
