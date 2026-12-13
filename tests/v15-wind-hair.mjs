// Exercise the shipped geometry and the shared wind simulation, in mesh
// coordinates. Exact eye/skin separation is covered by v11-hair-motion.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
process.env.RICEWIND_ART_VERSION??='14';
const {createCharacter,THREE:T}=await import('./character-runtime.mjs');
const rider=await createCharacter();
const {secondary:motion,bones,headGraft:graft}=rider.parts;
const rest=bones.head.quaternion.clone(),up=new T.Vector3(0,1,0);
const clip=graft.hairModules.clip.geometry.attributes.position.array;
const clipRest=clip.slice(),results=[];
const round=x=>Number(x.toFixed(7));

function run(lod) {
 const low=lod==='low',cameraDistance=low?9:1;
 // The simplified nape and temple retain the lining and the main locks.
 const outerLayer=low?1:3;
 const records=motion.records.filter(r=>r.mesh.userData.hinakoIndependentWig&&r.mesh.userData.hinakoHeadLod===lod);
 assert.equal(records.length,5);
 const fringe=records.find(r=>r.mesh.userData.hinakoHairModule==='fringe');
 let maxRatio=0,lockedError=0,clock=0;
 function sample() {
  const group={fringe:[],temple:[],nape:[],inner:[],outer:[]};
  for(const {geometry,base,mesh} of records){
   const part=mesh.userData.hinakoHairModule;
   const {position,normal,uv,hinakoHairCollisionBudget:limit,hinakoHairTipWeight:weight}=geometry.attributes;
   const a=position.array,n=normal.array;
   for(let i=0;i<position.count;i++){
    const j=i*3,x=a[j]-base[j],y=a[j+1]-base[j+1],z=a[j+2]-base[j+2];
    const d=x*x+y*y+z*z,b=limit.getX(i);
    if(weight.getX(i)===0||b===0)lockedError=Math.max(lockedError,d);
    if(b>1e-5)maxRatio=Math.max(maxRatio,Math.sqrt(d)/b);
    if(!(d<=(b+2e-7)**2))throw Error(part+' exceeds its collision budget at vertex '+i);
    if(!(Math.abs(n[j]**2+n[j+1]**2+n[j+2]**2-1)<1e-4))throw Error(part+' has a non-unit normal');
    // Sample just the distal rows, well clear of the fixed roots.
    if(b<.0005||uv.getY(i)<.82)continue;
    const layer=Math.floor(uv.getX(i)*4);
    if(part==='fringe')group.fringe.push(x);
    else if(part==='rear'){
     group.nape.push(z);
     if(layer===0)group.inner.push(x);
     if(layer===outerLayer)group.outer.push(x);
    }else if(layer===outerLayer)group.temple.push(z);
   }
  }
  return Object.fromEntries(Object.entries(group).map(([key,values])=>{
   assert(values.length,key+' needs measured tips');
   return [key,values.reduce((a,b)=>a+b)/values.length];
  }));
 }
 function turn(yaw) {
  bones.head.quaternion.copy(rest);
  bones.head.rotateOnAxis(up,yaw);
  rider.character.updateMatrixWorld(true);
 }
 const still={mode:'walk',speed:0,heading:0,windSpeed:0,cameraDistance,quality:lod};
 function frames(n,options={},fps=60) {
  const state={...still,...options};
  for(let i=0;i<n;i++)motion.update(1/fps,clock+=1/fps,state);
  return sample();
 }
 function reset(){
  clock=0;turn(0);graft.setDetail(cameraDistance);motion.reset();
 }
 reset();
 assert.equal(frames(18).fringe,0,'still air should retain the authored silhouette');
 const from=fringe.updates;
 const right=frames(60,{windDirection:Math.PI/2,windSpeed:5});
 const updates=fringe.updates-from;
 assert.equal(updates,low?20:60,'close high detail and distant low detail retain separate update rates');
 // A zero-time LOD round trip reuses the same wind and oscillator state.
 graft.setDetail(low?1:9);motion.update(0,clock,still);
 assert.equal(fringe.updates-from,updates,'hidden guides receive no writes');
 graft.setDetail(cameraDistance);motion.update(0,clock,still);
 assert.deepEqual(sample(),right,'switching geometry must not reset the oscillators');
 const reverse={windDirection:-Math.PI/2,windSpeed:5};
 const start=frames(3,reverse);
 assert(right.fringe>.0001&&start.fringe>0,'a gust must not instantly reverse the fringe');
 let x=start.fringe,maxStep=0;
 for(let i=0;i<24;i++){
  const next=frames(1,reverse).fringe;
  maxStep=Math.max(maxStep,Math.abs(next-x));x=next;
 }
 assert(maxStep<(low?.0005:.00025),'the reversal should be continuous');
 const left=frames(33,reverse);
 assert(left.fringe<-.0001,'the fringe follows reversed wind');
 assert(Math.abs(right.outer-right.inner)>.0001,'the lining and outer locks should bend differently');
 const calm=frames(120);
 assert(Math.abs(calm.outer)<1e-6&&Math.abs(calm.fringe)<1e-6,'motion should settle in still air');
 reset();
 frames(6);
 for(let i=1;i<=12;i++){turn(.025*i);frames(1);}
 const lag=frames(3);
 assert(lag.fringe<-.00005&&lag.outer>0,'the front and back lag in opposite directions during a head turn');
 assert(Math.abs(frames(90).outer)<1e-6,'the head-turn impulse should decay');
 reset();
 const run=frames(60,{speed:3,runWeight:1});
 const ride=frames(60,{mode:'ride',speed:7.2});
 assert(run.nape<-.0005&&ride.nape<run.nape&&ride.temple<-.0005,'running and riding create headwind');
 const steady=frames(15,{mode:'ride',speed:7.2});
 assert(Math.abs(steady.temple-ride.temple)>1e-6,'ear wisps keep moving at constant speed');
 reset();
 frames(9,{},30);
 const slow=frames(30,{windDirection:Math.PI/2,windSpeed:5},30);
 assert(Math.abs(slow.fringe-right.fringe)<.00005,'30 and 60 Hz drives should agree');
 frames(60,{mode:'ride',speed:15,windSpeed:30,windDirection:2.4});
 assert.equal(lockedError,0,'no wind on the scalp or pinned roots');
 assert.deepEqual(clip,clipRest,'barrette stays rigid in mesh space');
 assert(maxRatio<=1.01&&maxRatio>.5);
 reset();
 assert(records.every(r=>r.geometry.attributes.position.array.every((v,i)=>v===r.base[i])),'reset restores every vertex');
 results.push({lod,updates,fringeX:[right.fringe,start.fringe,left.fringe].map(round),turnLagX:round(lag.fringe),
  napeZ:[run.nape,ride.nape].map(round),templeZ:round(ride.temple),maxBudgetRatio:round(maxRatio),
  maxFringeStep:round(maxStep),maxLockedDisplacement:Math.sqrt(lockedError)});
}
try{
 run('high');run('low');
 const report=JSON.stringify({passed:true,units:'mesh coordinates',results},null,2);
 if(process.argv[2]){
  fs.mkdirSync(path.dirname(process.argv[2]),{recursive:true});
  fs.writeFileSync(process.argv[2],report+'\n');
 }
 console.log(report);
}finally{rider.dispose();}
