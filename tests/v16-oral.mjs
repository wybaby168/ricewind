// Project the evaluated, skinned mouth and the two live dental meshes. Only
// the closest visible tissue contributes, including at the lower head LOD.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
process.env.RICEWIND_ART_VERSION??='17';
const {THREE:T,createCharacter,root,sourceRoot,headAssetPath,artVersion,validationDir}=await import('./character-runtime.mjs');
const rider=await createCharacter(),face=rider.parts.face,oral=face.oral;
const checks=[],views=[],actions=[];
const check=(name,pass,detail={})=>checks.push({name,passed:!!pass,...detail});
const vec=(...v)=>new T.Vector3(...v);
const tissues=['empty','skin','upper','lower','tongue','gum','lining','rear'];
const width=320,height=112,step=.0002,distance=.255;
const round=x=>+x.toFixed(5);
function capture(){
 rider.group.updateWorldMatrix(true,true);
 const inverse=face.root.matrixWorld.clone().invert(),skin=face.levels.find(l=>l.lod===face.metrics.activeLod).mesh;
 return [skin,oral.upper,oral.lowerMesh].map(mesh=>{
  const g=mesh.geometry,n=g.attributes.position.count,matrix=inverse.clone().multiply(mesh.matrixWorld);
  const xyz=new Float64Array(n*3),labels=new Uint8Array(n),v=vec();
  for(let i=0;i<n;i++){
   mesh.getVertexPosition(i,v).applyMatrix4(matrix).toArray(xyz,i*3);
   if(mesh===skin){labels[i]=v.z<.049?7:1;continue;}
   const type=oral.tissueAt(mesh,i);
   labels[i]=type==='enamel'?(mesh===oral.upper?2:3):tissues.indexOf(type);
  }
  return {xyz,labels,indices:g.index.array,side:mesh.material.side};
 });
}
function project(meshes,yaw,pitch){
 const a=T.MathUtils.degToRad(yaw),b=T.MathUtils.degToRad(pitch);
 const f=vec(Math.sin(a)*Math.cos(b),Math.sin(b),Math.cos(a)*Math.cos(b)),r=vec(Math.cos(a),0,-Math.sin(a)),u=vec().crossVectors(f,r);
 const camera=vec(.002,.732,.101).addScaledVector(f,distance);
 const z=new Float64Array(width*height),hit=new Uint8Array(z.length);
 for(const {xyz,indices,labels,side} of meshes){
  const screen=new Float64Array(xyz.length),v=vec();
  for(let k=0;k<xyz.length;k+=3){
   v.fromArray(xyz,k).sub(camera);
   const q=-distance/v.dot(f);
   screen[k]=width/2+v.dot(r)*q/step;screen[k+1]=height/2+v.dot(u)*q/step;screen[k+2]=q;
  }
  for(let k=0;k<indices.length;k+=3){
   const i=3*indices[k],j=3*indices[k+1],l=3*indices[k+2];
   const ax=screen[i],ay=screen[i+1],bx=screen[j],by=screen[j+1],cx=screen[l],cy=screen[l+1];
   const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),x1=Math.min(width-1,Math.floor(Math.max(ax,bx,cx)));
   const y0=Math.max(0,Math.ceil(Math.min(ay,by,cy))),y1=Math.min(height-1,Math.floor(Math.max(ay,by,cy)));
   if(x0>x1||y0>y1)continue;
   const det=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
   if(Math.abs(det)<1e-10||(side===T.FrontSide&&det<0)||(side===T.BackSide&&det>0))continue;
   for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const s=((x-ax)*(cy-ay)-(y-ay)*(cx-ax))/det;
    const t=((y-ay)*(bx-ax)-(x-ax)*(by-ay))/det;
    if(s<0||t<0||s+t>1)continue;
    const q=screen[i+2]*(1-s-t)+screen[j+2]*s+screen[l+2]*t,idx=y*width+x;
    if(q>z[idx]){
     z[idx]=q;hit[idx]=labels[(s>t&&s>1-s-t?j:t>1-s-t?l:i)/3];
    }
   }
  }
 }
 // At an oblique angle the face silhouette crosses the frame. Remove
 // only the uninterrupted outside runs at the left and right edges.
 const counts=tissues.map(()=>0);
 let exterior=0;
 for(let y=0;y<height;y++){
  let a=y*width,b=a+width-1;
  while(a<=b&&!hit[a]){a++;exterior++;}
  while(b>=a&&!hit[b]){b--;exterior++;}
  for(let i=a;i<=b;i++)counts[hit[i]]++;
 }
 return {...Object.fromEntries(tissues.map((name,i)=>[name,counts[i]])),exterior};
}
function record(label,angles){
 const meshes=capture();
 for(const [yaw,pitch=0] of angles){
  const result={label,lod:face.metrics.activeLod,yaw,pitch,...project(meshes,yaw,pitch)};
  views.push(result);
 }
}
const front=[[0],[-25],[25],[0,-8],[0,8]],sides=[[-52],[52]];
let time=0;
function advance(gesture,t,dist,dt=1/30){
 const target=face.root.localToWorld(face.eyeAssemblies.midpoint.clone().add(vec(.07,.009,.9)));
 time+=dt;
 rider.updateWalk({heading:0,speed:0,windSpeed:0,cameraDistance:dist,gesture,gestureTime:t,gazeTarget:target},dt,time);
}
try{
 check('Original dental meshes and tongue weighting retained',oral.metrics.drawCalls===2&&oral.metrics.tongueVertices>50&&oral.upper.geometry.attributes.uv&&oral.lowerMesh.geometry.attributes.uv);
 for(const [quality,dist] of [['high',1],['low',9]]){
  rider.setQuality(quality);
  for(let i=0;i<18;i++)advance('',0,dist);
  check('LOD '+quality,face.metrics.activeLod===quality);
  for(const smile of [0,.9]){
   face.setExpression({mouthOpen:0,smile});
   record(smile?'sealed smile':'sealed',front.concat(sides));
  }
  face.setExpression(null);
  const poses=[];
  for(let i=0;i<=114;i++){
   advance('greet',i/30,dist);
   const {mouthOpen,smile,brow,blink,tongueLift,gazeFocus}=face.metrics;
   poses.push({t:round(i/30),mouthOpen:round(mouthOpen),smile:round(smile),brow:round(brow),blink:round(blink),tongueLift:round(tongueLift),focus:round(gazeFocus.weight)});
   // Frame 22 is the open vowel in 呀. Also inspect f and rounded u.
   if([17,22,35,58,65,70,87,90,92].includes(i))record('greet-'+i,[22,87].includes(i)?front.concat(sides):[[0]]);
  }
  actions.push({quality,poses});
  const after=poses.at(-1);
  check(quality+' opens, smiles, lifts the brow and settles',poses.some(p=>p.mouthOpen>.9)&&poses.some(p=>p.brow>.79)&&poses.some(p=>p.smile>.85)&&after.mouthOpen<.02&&after.smile<.04);
  check(quality+' reacts during hair tuck',(()=>{advance('hair',1.8,dist,0);return face.metrics.smile>.25&&face.metrics.blink>.16;})());
  const tongue=[];
  for(const lift of [0,1,0]){
   face.setExpression({mouthOpen:.9,tongue:lift});
   const g=oral.lowerMesh.geometry.attributes.position,top=vec();let highest=-Infinity;
   for(let i=0;i<g.count;i++)if(oral.tissueAt(oral.lowerMesh,i)==='tongue'&&g.getY(i)>highest){
    top.fromBufferAttribute(g,i);highest=top.y;
   }
   tongue.push(top);
  }
  const excursion=tongue[1].y-tongue[0].y;
  check(quality+' tongue lifts and returns at fixed jaw angle',excursion>.001&&tongue[0].distanceTo(tongue[2])<1e-7,{excursionMm:round(excursion*1000)});
  face.setExpression(null);
 }
 const closed=views.filter(v=>v.label.startsWith('sealed')),wide=views.filter(v=>v.label==='greet-22'&&Math.abs(v.yaw)<=25);
 check('Both closed lip poses cover all internal geometry',closed.every(v=>!v.upper&&!v.lower&&!v.tongue&&!v.gum&&!v.lining));
 check('No exposed background or rear skin within the face silhouette',views.every(v=>!v.empty&&!v.rear&&v.skin>10000));
 check('Visible upper and lower teeth at peak greeting on both LODs',wide.length>0&&wide.every(v=>v.upper>80&&v.lower>15));
 check('Tongue is visible between the arches at peak greeting',wide.every(v=>v.tongue>30));
}finally{rider.dispose();}
const hashes=Object.fromEntries([headAssetPath,...['facial-rig.js','meshy-mouth.js','meshy-character.js','assets/hinako-oral.glb'].map(f=>path.join(sourceRoot,f))].map(f=>[path.basename(f),createHash('sha256').update(fs.readFileSync(f)).digest('hex')]));
const report={version:artVersion,artVersion,passed:checks.every(c=>c.passed),checks,hashes,views,actions,
 method:'Perspective first hits on the evaluated lip surface and native oral assembly. Samples use a 0.2 mm grid at the canonical lip plane. Peripheral windows can include exterior background. Appearance and lighting require WebGL review.'};
const output=path.resolve(process.argv[2]||path.join(root,validationDir,'oral.json'));
fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({output,passed:report.passed,checks:checks.length,failed:checks.filter(c=>!c.passed),views:views.length},null,2));
if(!report.passed)process.exitCode=1;
