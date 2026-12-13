// Measure the production skin in metres. Freeze an actual standing pose to
// isolate the wind response, then check moving thighs against the cloth.
// RICEWIND_ART_VERSION=14 node tests/v15-wind-cloth.mjs [work/wind-cloth.json]
// To measure V14, set HINAKO_SOURCE_DIR to its src directory and add --baseline.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';

process.env.RICEWIND_ART_VERSION||='14';
const {THREE:T,createCharacter,sourceRoot,artVersion}=await import('./character-runtime.mjs');
const args=process.argv.slice(2),baseline=args.includes('--baseline');
const out=path.resolve(args.find(a=>!a.startsWith('--'))||'work/wind-cloth.json');
const rider=await createCharacter(),effect=rider.parts.secondary;
const {character:actor}=rider,{bones}=rider.parts;
const record=effect.records.find(r=>r.skirt.length>0);
if(!record)throw new Error('The character has no skirt geometry.');
const {mesh,geometry,canonical,weights,progress,skirt}=record,position=geometry.attributes.position;
const V=()=>new T.Vector3(),inverse=new T.Matrix4(),scratch=V();
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
const fixed=n=>Math.round(n*1000)/1000,mm=n=>fixed(n*1000);
const regions={hem:[],mid:[],waist:[],tie:[],knot:[],collar:[]};
for(const i of skirt){
 if(progress[i]>.95)regions.hem.push(i);
 if(progress[i]>.4&&progress[i]<.5)regions.mid.push(i);
 if(progress[i]<.035)regions.waist.push(i);
}
// Probe the actual tips and anchor independently of their authored weights.
for(let i=0;i<position.count;i++){
 const x=Math.abs(canonical[3*i]),y=canonical[3*i+1],z=canonical[3*i+2];
 if(x<.043&&z>.155&&y>.31&&y<.336)regions.tie.push(i);
 if(x<.020&&z>.111&&y>.478&&y<.50)regions.knot.push(i);
 if(weights[3*i+2]>.90&&y<.512)regions.collar.push(i);
}
for(const [key,ids] of Object.entries(regions))if(!ids.length)throw Error('Missing '+key);
const report={artVersion,sourceSHA256:{},checks:[],tieVertices:effect.metrics.tieVertices||0,
  probes:Object.fromEntries(Object.entries(regions).map(([k,ids])=>[k,ids.length])),scenarios:{},motion:[]};
for(const f of ['secondary-motion.js','meshy-character.js','assets/hinako-game.glb']){
 report.sourceSHA256[f]=createHash('sha256').update(fs.readFileSync(path.join(sourceRoot,f))).digest('hex');
}
const check=(name,ok)=>report.checks.push({name,passed:!!ok});
const point=(i,out)=>mesh.getVertexPosition(i,out).applyMatrix4(mesh.matrixWorld).applyMatrix4(inverse);
const local=b=>b.getWorldPosition(V()).applyMatrix4(inverse);
let time=0;
function shiftPose(mode,quality,windSpeed,windDirection,speed){
 time+=1/60;
 const ride=mode==='ride',state={quality,speed,windDirection,windSpeed,heading:0,cameraDistance:quality==='low'?4:1.7,
   pedaling:ride,steer:ride?.14*Math.sin(time*1.3):0,pedalAngle:time*5.1,wheelSpin:time*12};
 actor.position.z+=speed/60;rider.bike.position.copy(actor.position);
 if(ride)rider.update(state,1/60,time);else rider.updateWalk(state,1/60,time);
 inverse.copy(actor.matrixWorld).invert();
}
function freeze(quality){
 for(let i=0;i<55;i++)shiftPose('walk',quality,0,0,0);
 effect.reset();
}
function scenario(label,quality,hz,heading=0){
 freeze(quality);
 const state={mode:'walk',rideBlend:0,speed:0,quality,heading,cameraDistance:quality==='low'?4:1.7};
 const dt=1/hz,base={},start=effect.metrics.updates;
 let now=0,anchorDrift=0,seamError=0;
 function step(speed,angle){
   state.windSpeed=speed;state.windDirection=angle;
   effect.update(dt,now+=dt,state);
 }
 for(let i=0;i<hz;i++)step(0,0);
 for(const [name,ids] of Object.entries(regions))base[name]=ids.map(i=>point(i,V()));
 function measure(name){
   const items=regions[name],sum=V();
   for(let j=0;j<items.length;j++){
     const delta=point(items[j],scratch).sub(base[name][j]);sum.add(delta);
     if(name==='waist'||name==='knot')anchorDrift=Math.max(anchorDrift,delta.length());
   }
   return sum.multiplyScalar(1/items.length);
 }
 const frames=[];
 function run(seconds,speed,angle){
   for(let i=0;i<Math.round(seconds*hz);i++){
     step(speed,angle);
     const hem=measure('hem'),mid=measure('mid'),tie=measure('tie'),collar=measure('collar');
     measure('waist');measure('knot');
     frames.push({t:fixed(now),hem:mm(hem.x),fore:mm(hem.z),mid:mm(mid.x),tie:mm(tie.x),collar:mm(collar.x)});
   }
 }
 // At a fixed world wind direction, a half turn must reverse the load.
 run(1.5,5.2,Math.PI/2);
 const right=frames.slice(-Math.floor(hz*.75)),switchAt=frames.length;
 const a=position.array;
 for(const ids of record.weld)for(const i of ids.slice(1)){
   const j=ids[0]*3,k=i*3;
   seamError=Math.max(seamError,Math.hypot(...[0,1,2].map(d=>(a[k+d]-record.base[k+d])-(a[j+d]-record.base[j+d]))));
 }
 const paused=a.slice(),pausedTime=effect.metrics.flow?.time;
 effect.update(0,now+100,state);
 check(label+' freezes at dt=0',a.every((v,i)=>v===paused[i])&&pausedTime===effect.metrics.flow?.time);
 run(1.5,5.2,-Math.PI/2);
 const left=frames.slice(-Math.floor(hz*.75)),sign=heading===0?1:-1;
 const response=key=>{
   const i=frames.slice(switchAt).findIndex(s=>s[key]*sign<0);
   return i<0?null:i*1000/hz;
 };
 run(1,5.2,0);const tailwind=frames.slice(-Math.floor(hz*.5));
 run(1,5.2,Math.PI);const headwind=frames.slice(-Math.floor(hz*.5));
 run(1.5,0,0);
 const last=frames.at(-1),summary=s=>Object.fromEntries(['hem','tie','collar'].map(key=>[key,fixed(mean(s.map(p=>p[key])))]));
 const result=report.scenarios[label]={quality,hz,heading,updates:effect.metrics.updates-start,rightMm:summary(right),leftMm:summary(left),
   tailwindMm:fixed(mean(tailwind.map(s=>s.fore))),headwindMm:fixed(mean(headwind.map(s=>s.fore))),
   reversalMs:{mid:fixed(response('mid')),hem:fixed(response('hem')),tie:response('tie')===null?null:fixed(response('tie'))},
   restMm:last,anchorDriftMm:mm(anchorDrift),seamErrorMm:mm(seamError),
   rippleMm:fixed(Math.max(...right.map(s=>s.tie))-Math.min(...right.map(s=>s.tie)))};
 if(label==='standing')report.sampledTrajectory=frames.filter((_,i)=>i%3===0);
 check(label+' wind follows world heading',result.rightMm.hem*sign>8&&result.leftMm.hem*sign< -8&&result.tailwindMm*sign>5&&result.headwindMm*sign< -5);
 check(label+' tie and collar respond on both sides',result.rightMm.tie*sign>7&&result.leftMm.tie*sign< -7&&result.rightMm.collar*sign>3&&result.leftMm.collar*sign< -3);
 check(label+' wave travels from waist to hem',response('hem')>response('mid')&&response('mid')>0&&response('hem')<640);
 check(label+' halts and settles',Math.max(...['hem','fore','tie','mid','collar'].map(k=>Math.abs(last[k])))<.55);
 check(label+' keeps anchors and seams attached',mm(anchorDrift)<.01&&mm(seamError)<.1);
 return result;
}
const standing=scenario('standing','high',60);
const low=scenario('low','low',30);
scenario('turned','medium',60,Math.PI);
check('Responds consistently at lower sample rates',Math.abs(standing.rightMm.hem-low.rightMm.hem)<1.5&&Math.abs(standing.rightMm.tie-low.rightMm.tie)<1.5);
check('Wind animation is present on the red tails',report.tieVertices>0&&standing.rippleMm>2);

// Only the body contains the skirt. Head and hair LODs have no skirt faces.
const triangleIndices=[],idx=geometry.index.array;
for(let i=0;i<idx.length;i+=3){
 if(record.regions[idx[i]]>.35&&record.regions[idx[i+1]]>.35&&record.regions[idx[i+2]]>.35)triangleIndices.push(idx[i],idx[i+1],idx[i+2]);
}
const vertices=new Float32Array(position.count*3);
const ray=new T.Ray(),a=V(),b=V(),c=V(),hit=V(),closest=V();
for(const [mode,speed,radius] of [['walk',1.55,.119],['run',3.05,.119],['ride',7.5,.119]]){
 const result={mode,speed,vertices:0,rays:0,coverageFailures:0,maxPenetrationMm:0,peakWindMm:0};
 const timings=[];
 for(let i=0;i<165;i++){
   const t=performance.now();
   shiftPose(mode,'high',i>112?18:5.2,i<70?Math.PI/2:Math.PI,speed);
   if(i<45)continue;
   timings.push(performance.now()-t);
   result.peakWindMm=Math.max(result.peakWindMm,mm(effect.metrics.currentClothWindMetres?.skirt??effect.metrics.maxWindByRegionMetres.skirt));
   if(i%3!==0)continue;
   const legs=['left','right'].map(side=>new T.Line3(local(bones[side+'UpLeg']),local(bones[side+'Leg'])));
   for(const i of skirt){
     const p=point(i,scratch);p.toArray(vertices,i*3);
     if(progress[i]<.58)continue;
     for(const segment of legs){
       segment.closestPointToPoint(p,true,closest);
       result.maxPenetrationMm=Math.max(result.maxPenetrationMm,mm(radius-p.distanceTo(closest)));
     }
     result.vertices++;
   }
   if(mode==='ride')continue;
   const waist=record.waistGeometry.clone().applyMatrix4(record.hipsToActor);
   for(const leg of legs)for(const depth of [.25,.4]){
     const centre=leg.at(depth,V());
     ray.origin.set(waist.x,centre.y,waist.z);ray.direction.copy(centre).sub(ray.origin);
     const length=ray.direction.length();if(length<1e-6)continue;
     ray.direction.divideScalar(length);
     let farthest=0;
     for(let j=0;j<triangleIndices.length;j+=3){
       a.fromArray(vertices,triangleIndices[j]*3);b.fromArray(vertices,triangleIndices[j+1]*3);c.fromArray(vertices,triangleIndices[j+2]*3);
       if(centre.y<Math.min(a.y,b.y,c.y)||centre.y>Math.max(a.y,b.y,c.y))continue;
       if(ray.intersectTriangle(a,b,c,false,hit))farthest=Math.max(farthest,hit.sub(ray.origin).dot(ray.direction));
     }
     result.rays++;
     if(length+radius-farthest>.012)result.coverageFailures++;
   }
 }
 result.medianCpuPoseMs=fixed(timings.sort((a,b)=>a-b)[Math.floor(timings.length/2)]);
 report.motion.push(result);
 check(mode+' thigh contact and coverage',result.maxPenetrationMm<3&&result.coverageFailures===0);
}
report.maxWindMm=Object.fromEntries(Object.entries(effect.metrics.maxWindByRegionMetres).map(([k,v])=>[k,mm(v)]));
check('Wind does not displace the hem beyond 30 mm',report.maxWindMm.skirt<=30);
report.passed=report.checks.every(c=>c.passed);
rider.dispose();
fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({...report,sampledTrajectory:undefined,checks:report.checks.filter(c=>!c.passed)},null,2));
if(!baseline&&!report.passed)process.exitCode=1;
