// Exercise the live skeleton, skinned shoe vertices, and gameplay movement.
// node tests/v13-run.mjs [work/run/measurements.json] [--baseline]
// HINAKO_SOURCE_DIR and RICEWIND_ART_VERSION select an older controller.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {createHash} from 'node:crypto';

process.env.RICEWIND_ART_VERSION ||= '13';
const {THREE:T,createCharacter,sourceRoot,artVersion}=await import('./character-runtime.mjs');
const args=process.argv.slice(2),baseline=args.includes('--baseline');
const out=path.resolve(args.find(a=>!a.startsWith('--'))||'work/run/measurements.json');
const read=file=>fs.readFileSync(path.join(sourceRoot,file));
vm.runInThisContext(read('gameplay.js').toString(),{filename:'gameplay.js'});
const r=await createCharacter(),actor=r.character,limbs=r.parts.limbs,bones=r.parts.bones;
const V=()=>new T.Vector3(),local=b=>actor.worldToLocal(b.getWorldPosition(V()));
const degrees=T.MathUtils.radToDeg,angle=(a,b,c)=>degrees(b.clone().sub(a).angleTo(c.clone().sub(b)));
const fixed=x=>Math.round(x*1000)/1000,mm=x=>fixed(1000*x);
const mean=a=>a.reduce((v,b)=>v+b,0)/a.length;
const range=a=>[fixed(Math.min(...a)),fixed(Math.max(...a))];
function correlation(a,b){
 const x=mean(a),y=mean(b),sum=f=>a.reduce((v,n,i)=>v+f(n-x,b[i]-y),0);
 return fixed(sum((x,y)=>x*y)/Math.sqrt(sum(x=>x*x)*sum((x,y)=>y*y)));
}
let t=0;
function pose(s,dt){
 t+=dt;
 actor.position.set(s.x,s.y,s.z);actor.rotation.set(0,s.heading,0);
 r.updateWalk({windSpeed:0,quality:'low',cameraDistance:3,...s},dt,t);
}
const report={artVersion,sourceSHA256:{},gaits:[],checks:[]};
for(const n of ['meshy-character.js','secondary-motion.js','gameplay.js','assets/hinako-game.glb'])report.sourceSHA256[n]=createHash('sha256').update(read(n)).digest('hex');
function check(name,passed){report.checks.push({name,passed:Boolean(passed)});}
const flat=()=>({surface:'road',height:0});
const slope=(x,z)=>({surface:'grass',height:z*.105-x*.022});
function gait(name,speed,hz,getWalkGround=flat){
 const dt=1/hz,yaw=.31,s={x:0,z:0,speed,heading:yaw,getWalkGround};
 const cadence=[],elbows=[],knees=[],head=[],lean=[],clearance=[],heel=[],hipHeight=[],steps=[],handZ=[[],[]],ankleZ=[[],[]],lateral=[];
 let previous,air=0,slip=0,skinMin=Infinity,skinMax=-Infinity,headRef,reach=0,maxHip=0;
 for(let i=-hz;i<hz*3.5;i++){
  s.x+=Math.sin(yaw)*speed*dt;s.z+=Math.cos(yaw)*speed*dt;
  Object.assign(s,{y:getWalkGround(s.x,s.z).height});
  pose(s,dt);
  if(i<0)continue;
  const contacts=r.metrics.footContacts,hip=local(bones.hips),neck=local(bones.head);
  const q=bones.head.getWorldQuaternion(new T.Quaternion());
  headRef??=q.clone();head.push(degrees(headRef.angleTo(q)));
  hipHeight.push(hip.y);
  lean.push(degrees(Math.atan2(neck.z-hip.z,neck.y-hip.y)));
  reach=Math.max(reach,r.metrics.reachCorrection||0);
  if(!contacts.some(c=>c.grounded))air++;
  if(previous)maxHip=Math.max(maxHip,Math.abs(hip.y-previous.hip));
  const feet=limbs.map((l,j)=>{
   const marker=l.foot.localToWorld(l.footContact.clone());
   const c=contacts[j],shoulder=local(l.arm),elbow=local(l.forearm),wrist=local(l.hand);
   const thigh=local(l.upper),knee=local(l.lower),ankle=local(l.foot);
   elbows.push(angle(shoulder,elbow,wrist));knees.push(angle(thigh,knee,ankle));
   handZ[j].push(wrist.z);ankleZ[j].push(ankle.z);clearance.push(c.height);
   lateral.push((wrist.x-hip.x)*l.side);heel.push(ankle.y);
   if(previous&&c.grounded){
    const last=previous.feet[j];
    if(last.grounded)slip=Math.max(slip,Math.hypot(marker.x-last.marker.x,marker.z-last.marker.z));
    else{steps.push(l.side);cadence.push(i*dt);}
   }
   if(i%3===0){
    let min=Infinity;
    for(const {mesh,index} of l.soleVertices){
      const p=mesh.getVertexPosition(index,V()).applyMatrix4(mesh.matrixWorld);
      min=Math.min(min,p.y-getWalkGround(p.x,p.z).height);
    }
    skinMin=Math.min(skinMin,min);
    if(c.grounded)skinMax=Math.max(skinMax,min);
   }
   return{marker,grounded:c.grounded};
  });
  previous={feet,hip:hip.y};
 }
 const result={name,speed,hz,stepsPerMinute:fixed(60*(cadence.length-1)/(cadence.at(-1)-cadence[0])),
   alternating:steps.every((s,i)=>!i||steps[i-1]!==s),stepCount:steps.length,
   legArmCorrelation:handZ.map((a,j)=>correlation(a,ankleZ[j])),flightFraction:fixed(air/hipHeight.length),
   elbowFlexDeg:range(elbows),kneeFlexDeg:range(knees),headFromPelvisDeg:range(lean),maxHeadRotationDeg:fixed(Math.max(...head)),
   wristTravelMm:handZ.map(z=>mm(Math.max(...z)-Math.min(...z))),minWristLateralMm:mm(Math.min(...lateral)),
   maxSoleLiftMm:mm(Math.max(...clearance)),maxAnkleYMm:mm(Math.max(...heel)),maxPlantedSlipMm:mm(slip),
   minSkinnedSoleMm:mm(skinMin),maxSkinnedSupportGapMm:mm(skinMax),peakHipStepMm:mm(maxHip),maxReachCorrectionMm:mm(reach)};
 report.gaits.push(result);
 check(name+' exchanges support',result.alternating&&result.stepCount>5);
 check(name+' has counter-swing',result.legArmCorrelation.every(v=>v<-.62));
 check(name+' plants actual shoes',skinMin>-.005&&skinMax<.008&&slip<.002);
 check(name+' stabilizes head',Math.max(...head)<5);
 return result;
}
const walk=gait('walk',1.55,60),run=gait('run',3.05,60),mud=gait('mud run',2.745,30);
gait('grass incline',1.4,60,slope);
check('Walking has continuous support',walk.flightFraction<.01&&walk.stepsPerMinute<180);
for(const g of [run,mud]){
 check(g.name+' keeps cadence and flight',g.stepsPerMinute>160&&g.stepsPerMinute<193&&g.flightFraction>.10&&g.flightFraction<.31);
 check(g.name+' folds trailing leg and extends before strike',g.kneeFlexDeg[1]>100&&g.kneeFlexDeg[1]<130&&g.kneeFlexDeg[0]<30&&g.maxSoleLiftMm>140);
 check(g.name+' bends arms and stays on own side',g.elbowFlexDeg[0]>65&&g.elbowFlexDeg[1]<113&&g.minWristLateralMm>70&&Math.min(...g.wristTravelMm)>280);
 check(g.name+' leans forward without reach pop',g.headFromPelvisDeg[0]>4&&g.maxReachCorrectionMm<1);
}
function crossing(sprint){
 const world={
   walkColliders:[{type:'box',minX:-2,maxX:2,minZ:7,maxZ:8}],
   getWalkGround(x,z){
    const step=z>2.5&&z<5.7,mat=z>3.6&&z<4.5;
    return{height:mat?.274:step?.26:0,surface:mat?'tatami':step?'wood':'stone',houseId:'test-room'};
   }
 };
 const game=window.createCountrysideGameplay(T,world,{state:{x:0,y:0,z:0,heading:0,speed:0}});
 if(!game.toggleMount().ok)throw Error('Test could not dismount');
 const dt=1/60,frames=sprint?265:400,surfaces=new Set();
 let previous,peakHip=0,peakAnkle=0,idleSlip=0,topSpeed=0,stoppedPhase;
 for(let i=-60;i<frames;i++){
   game.step(dt,{forward:i<0?0:1,cameraYaw:0,sprint});
   const s=game.actor;
   surfaces.add(s.surface);topSpeed=Math.max(topSpeed,s.speed);
   pose({...s,getWalkGround:world.getWalkGround},dt);
   const hip=bones.hips.getWorldPosition(V()),feet=limbs.map(l=>l.foot.getWorldPosition(V()));
   if(previous&&i>=0){
     peakHip=Math.max(peakHip,Math.abs(hip.y-previous.hip.y));
     feet.forEach((p,j)=>{
       peakAnkle=Math.max(peakAnkle,Math.abs(p.y-previous.feet[j].y));
       if(i>=frames-30)idleSlip=Math.max(idleSlip,p.distanceTo(previous.feet[j]));
     });
   }
   if(i===frames-30)stoppedPhase=r.metrics.walkPhase;
   previous={hip,feet};
 }
 const result={sprint,surfaces:[...surfaces],topSpeed:fixed(topSpeed),finalZ:fixed(game.actor.z),finalSpeed:fixed(game.actor.speed),peakHipStepMm:mm(peakHip),peakAnkleStepMm:mm(peakAnkle),idleSlipMm:mm(idleSlip)};
 check('Crosses the 26 cm threshold and tatami at '+topSpeed.toFixed(2),surfaces.size===3&&peakHip<.052&&peakAnkle<.12);
 check('Collision stops motion at '+topSpeed.toFixed(2),result.finalZ===6.77&&result.finalSpeed===0&&r.metrics.idlePlanted&&stoppedPhase===r.metrics.walkPhase&&idleSlip<.0005);
 return result;
}
report.crossings=[crossing(false),crossing(true)];
const rejected=[{height:.18,surface:'water'},{height:.17,walkable:false},{height:NaN},{height:.23,houseId:'neighbor'},{height:1}];
for(const g of rejected){
 for(let i=0;i<15;i++)pose({x:0,y:0,z:0,speed:0,heading:0,getWalkGround:()=>g},1/60);
 check('Ignores '+JSON.stringify(g),r.metrics.footContacts.every(c=>c.grounded&&Math.abs(c.ground??0)<.001));
}
r.dispose();
report.passed=report.checks.every(c=>c.passed);
fs.mkdirSync(path.dirname(out),{recursive:true});
fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({...report,checks:report.checks.filter(c=>!c.passed)},null,2));
if(!baseline&&!report.passed)process.exitCode=1;
