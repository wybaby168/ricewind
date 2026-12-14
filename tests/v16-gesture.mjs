// Evaluate the same skinned vertices used by the renderer. The pad-to-card
// distances here are independent of the cheaper runtime contact samples.
import assert from 'node:assert/strict';
process.env.RICEWIND_ART_VERSION??='16';
const {createCharacter,THREE:T}=await import('./character-runtime.mjs');
const r=await createCharacter();
const {limbs,meshes,bones,headGraft:graft,secondary}=r.parts;
const body=meshes[0],arm=limbs.find(l=>l.side>0),base=body.geometry;
const position=o=>o.getWorldPosition(new T.Vector3());
const round=x=>Number(x.toFixed(4));
const mm=x=>round(1000*x);
const frame=(gesture,t,options={})=>r.updateWalk({speed:0,heading:0,windSpeed:0,cameraDistance:1,
 quality:'high',gesture,gestureTime:t,...options},1/30,t+1);
const report={passed:false,hair:[]};

function handSurface() {
 const selected=new Set(),used=new Set(),indices=[],{skinIndex,skinWeight}=base.attributes;
 for(let i=0;i<skinIndex.count;i++)for(let k=0;k<4;k++){
  const joint=body.skeleton.bones[skinIndex.getComponent(i,k)];
  if(joint.name.includes('LeftHand')&&skinWeight.getComponent(i,k)>.3)selected.add(i);
 }
 for(let k=0;k<base.index.count;k+=3){
  const tri=[0,1,2].map(i=>base.index.getX(k+i));
  if(tri.some(i=>selected.has(i))){indices.push(...tri);tri.forEach(i=>used.add(i));}
 }
 assert(indices.length>0);
 const mesh=new T.Mesh(),point=new T.Vector3();
 const p=new T.BufferAttribute(new Float32Array(skinIndex.count*3),3);
 mesh.geometry.setAttribute('hinakoCanonical',p);mesh.geometry.setIndex(indices);
 return ()=>{
  for(const i of used){
   body.getVertexPosition(i,point).applyMatrix4(body.matrixWorld);
   p.setXYZ(i,point.x,point.y,point.z);
  }
  return window.HinakoHairModules.createHeadCollider(T,[mesh]);
 };
}
const handCollider=handSurface();
function distance(mesh,collider){
 const {index,attributes}=mesh.geometry,points=[],hit={};
 for(let i=0;i<attributes.position.count;i++)
  points.push(mesh.getVertexPosition(i,new T.Vector3()).applyMatrix4(mesh.matrixWorld));
 // Upper bound suffices for triangles well outside the hand.
 let d=.020;
 const [minX,,minZ]=collider.bounds.min;
 for(let i=0;i<index.count;i+=3){
  const a=points[index.getX(i)],b=points[index.getX(i+1)],c=points[index.getX(i+2)];
  if(Math.max(a.x,b.x,c.x)<minX-d||Math.max(a.z,b.z,c.z)<minZ-d)continue;
  collider.triangleDistance(a,b,c,hit);
  d=Math.min(d,hit.distance);
 }
 return d;
}
function wave(){
 const x=[],y=[],palms=[],spread=[],pitch=[];
 const tip=name=>arm.fingers.find(f=>f.joint===3&&f.finger===name).bone;
 const restY=position(arm.hand).y;
 for(let i=0;i<=114;i++){
  const t=i/30;
  frame('greet',t);
  if(t<1||t>2.7)continue;
  x.push(position(tip('Middle')).x);y.push(position(arm.hand).y-position(bones.head).y);
  spread.push(position(tip('Index')).distanceTo(position(tip('Pinky'))));
  const frameQ=arm.hand.getWorldQuaternion(new T.Quaternion()).multiply(arm.handBasis);
  palms.push(new T.Vector3(0,0,-1).applyQuaternion(frameQ).z);
  pitch.push(new T.Vector3(0,0,1).transformDirection(bones.head.matrixWorld).y);
 }
 const total=values=>Math.max(...values)-Math.min(...values);
 const result=report.greet={tipExcursionMm:mm(total(x)),wristAboveHeadJointMm:mm(Math.min(...y)),
  minPalmFacing:round(Math.min(...palms)),openWidthMm:mm(Math.min(...spread)),
  nodRange:round(total(pitch)),returnErrorMm:mm(Math.abs(position(arm.hand).y-restY))};
 assert(result.tipExcursionMm>75&&result.wristAboveHeadJointMm>30);
 assert(result.minPalmFacing>.9&&result.openWidthMm>55&&result.nodRange>.045);
 assert(result.returnErrorMm<6);
}
function hair(lod){
 const low=lod==='low',options={quality:lod,cameraDistance:low?9:1};
 const level=graft.hairModules.levels.find(o=>o.lod===lod);
 const records=secondary.records.filter(o=>level.modules.includes(o.mesh));
 let hairGap=.02,skinGap=.02,clipGap=.02,loads=0,peak=0,rebound=0,tests=0;
 secondary.reset();
 for(let i=0;i<=117;i++){
  frame('hair',i/30,options);
  const {weight}=secondary.metrics.brush;
  if(weight>.4)loads++;
  if(i>81)rebound=Math.min(rebound,weight);
  if(i>=33&&i<=87&&i%3===0){
   const c=handCollider();
   for(const mesh of level.modules)hairGap=Math.min(hairGap,distance(mesh,c));
   skinGap=Math.min(skinGap,distance(level.skin,c));
   clipGap=Math.min(clipGap,distance(graft.hairModules.clip,c));
   tests++;
  }
  for(const {geometry,base,mesh} of records){
   const {position,hinakoHairCollisionBudget:limit}=geometry.attributes;
   for(let k=0;k<position.count;k++){
    const j=3*k,x=position.getX(k)-base[j],y=position.getY(k)-base[j+1],z=position.getZ(k)-base[j+2];
    const d=x*x+y*y+z*z,budget=limit.getX(k);
    if(!(d<=(budget+2e-7)**2))throw Error('Excess displacement on '+mesh.name);
    if(!budget&&d>0)throw Error('A fixed root moved');
    if(weight>.4&&mesh.userData.hinakoHairModule==='side-right')peak=Math.max(peak,d);
   }
  }
 }
 const result={lod,tests,hairGapMm:mm(hairGap),skinGapMm:mm(skinGap),clipGapMm:mm(clipGap),
  loadedFrames:loads,rebound:round(rebound),maxLockShiftMeshUnits:round(Math.sqrt(peak))};
 report.hair.push(result);
 assert(hairGap>0&&hairGap<.003&&skinGap>.003&&clipGap>0,JSON.stringify(result));
 assert(loads>28&&rebound<-.005&&peak>.003**2,JSON.stringify(result));
 assert(Math.abs(secondary.metrics.brush.weight)<.002,'brush must settle');
}
try{
 r.setMode('walk');
 for(let i=0;i<30;i++)frame('',i/30);
 wave();hair('high');hair('low');
 // Let the automatic idle gesture reach the temple, then interrupt it by
 // greeting the camera. This must not send the hand to the thigh first.
 let idleLoad=0;
 for(let i=1;i<=224;i++){
  r.updateWalk({speed:0,heading:0,windSpeed:0,cameraDistance:1},.1,4+i/10);
  idleLoad=Math.max(idleLoad,secondary.metrics.brush.weight);
 }
 assert(idleLoad>.4&&r.metrics.idleAction==='hair-tuck','automatic tuck must also make contact');
 let previous=position(arm.hand),handoff=0;
 for(let i=0;i<=114;i++){
  frame('greet',i/30);
  const current=position(arm.hand);
  handoff=Math.max(handoff,previous.distanceTo(current));previous=current;
 }
 report.autoToGreetingMaxStepMm=mm(handoff);
 assert(handoff<.075,'an idle tuck can flow directly into a wave');
 // A movement command releases the pose instead of teleporting the wrist.
 for(let i=0;i<=45;i++)frame('hair',i/30);
 let last=position(arm.hand),maxDelta=0;
 for(let i=1;i<=25;i++){
  frame('',1.5+i/30,{speed:1.35});
  const next=position(arm.hand);
  maxDelta=Math.max(maxDelta,last.distanceTo(next));last=next;
 }
 report.interruptionMaxStepMm=mm(maxDelta);
 assert(maxDelta<.09&&r.metrics.hairGestureWeight===0);
 for(let i=0;i<36;i++)frame('',i/30,{windDirection:Math.PI/2,windSpeed:4,windGust:1.4});
 report.sharedWind=round(secondary.metrics.flow.x);
 assert(Math.abs(report.sharedWind-4)<.002,'gust multiplier must not be applied twice');
 report.passed=true;console.log(JSON.stringify(report,null,2));
}finally{r.dispose();}
