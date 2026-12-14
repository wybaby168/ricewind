// Sample the production controller and evaluated skin, not hand-posed keyframes.
// RICEWIND_ART_VERSION=14 node tests/v15-expression.mjs [output.json]
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
process.env.RICEWIND_ART_VERSION??='14';
const {createCharacter,THREE:T,sourceRoot,artVersion}=await import('./character-runtime.mjs');
const rider=await createCharacter(),{face,bones,limbs}=rider.parts;
const checks=[],samples=[],measurements={};
const check=(name,passed,details={})=>checks.push({name,passed:Boolean(passed),...details});
const vec=()=>new T.Vector3(),mm=x=>Math.round(1e6*x)/1000;
const max=(a,k)=>Math.max(...a.map(s=>s[k])),min=(a,k)=>Math.min(...a.map(s=>s[k]));
const bins=face.levels.map(level=>{
 const rim=level.records.filter(r=>r.kind==='jaw'&&Math.abs(Math.abs(r.y-r.lip)-.000012)<1e-6&&r.z>.08);
 const closest=(x,side)=>rim.filter(r=>(r.y-r.lip)*side>0).sort((a,b)=>Math.abs(a.x-x)-Math.abs(b.x-x))[0].i;
 return {level,ids:[closest(0,1),closest(0,-1),closest(-.024,1),closest(.028,1)]};
});
let time=0,pedalAngle=0;
const frame=1/30;
function take(name,seconds,state,ride=false){
 const data=[];
 for(let i=1;i<=Math.round(seconds/frame);i++){
  time+=frame;
  if(state.pedaling)pedalAngle+=frame*state.speed/.7875;
  const gazeTarget=face.root.localToWorld(face.eyeAssemblies.midpoint.clone().add(new T.Vector3(-.05,.005,.95)));
  const input={heading:0,cameraDistance:1,windSpeed:0,steer:0,pedalAngle,gazeTarget,...state};
  if(ride)rider.update(input,frame,time);else rider.updateWalk(input,frame,time);
  rider.group.updateWorldMatrix(true,true);
  const {level,ids}=bins.find(b=>b.level.lod===face.metrics.activeLod),mesh=level.mesh;
  const local=face.root.matrixWorld.clone().invert().multiply(mesh.matrixWorld);
  const [up,lo,left,right]=ids.map(id=>mesh.getVertexPosition(id,vec()).applyMatrix4(local));
  const hip=bones.hips.getWorldPosition(vec()),chest=bones.spine2.getWorldPosition(vec()).sub(hip);
  const shoulder=limbs.reduce((sum,l)=>sum+l.arm.getWorldPosition(vec()).y-hip.y,0)/2;
  const direction=new T.Vector3(0,0,1).transformDirection(face.root.matrixWorld);
  const {mouthOpen,smile,gaze,gazeFocus,blink}=face.metrics;
  const s={t:i*frame,open:mouthOpen,smile,blink,look:gaze[0],focus:gazeFocus.weight,
   pitch:T.MathUtils.radToDeg(Math.asin(direction.y)),aperture:mm(up.y-lo.y),
   corners:mm((left.y+right.y)/2),chest:mm(chest.z),shoulder:mm(shoulder),
   jaw:face.oral.lower.rotation.x,phase:rider.metrics.breath.phase,effort:rider.metrics.breath.effort,idle:rider.metrics.idleElapsed,
   contact:mm(Math.max(0,...rider.metrics.handErrors.concat(rider.metrics.footErrors).map(e=>e.error)))};
  data.push(s);
  if(i%6===0)samples.push({name,...s});
 }
 return data;
}
function idleCycle(name,frames){
 const at=t=>frames.find(s=>s.idle>=t);
 const early=at(1.42),close=at(2.52),far=at(3.05),happy=at(5.15),end=at(7.86);
 check(name+' parts and closes lips before smiling',early?.aperture>.95&&close?.aperture<.13&&happy?.corners-close.corners>1.5&&end?.smile<.05,
  {atPhase:early?.phase,aperture:early?.aperture});
 check(name+' eyes lead head and release the camera',far?.look>.06&&far.focus<.10&&happy?.pitch-far.pitch>2.1&&happy.smile>.75&&end?.smile<.08);
}
try{
 const opening=take('opening',8,{speed:0,gazeTarget:null},true);
 idleCycle('Title view',opening);
 check('Both hands and feet stay in place on stationary bicycle',max(opening,'contact')<1);
 const idle=take('standing',11.5,{speed:0});
 const at=t=>idle[Math.round(t/frame)-1];
 const neutral=at(.9),draw=at(1.4),closed=at(2.45),look=at(2.93),lift=at(3.77),smile=at(5.1),relax=at(8.8);
 check('Standing lips part and reseal',draw.aperture>.8&&draw.aperture<2.3&&closed.aperture<.12,{draw:draw.aperture,closed:closed.aperture});
 check('Eyes release close observer before the chin rises',neutral.focus>.85&&look.focus<.08&&look.look>.07&&lift.pitch-look.pitch>2.5&&lift.smile<.5&&at(11.48).focus>.8);
 check('Both lip corners lift after gaze and settle',smile.corners-closed.corners>1.5&&Math.abs(relax.corners-closed.corners)<.15&&smile.aperture<.15);
 check('Full blink can occur during the smile',[...opening,...idle].some(s=>s.blink===1&&s.smile>.35));
 check('Shoulders and chest follow respiration',max(idle,'shoulder')-min(idle,'shoulder')>1&&max(idle,'chest')-min(idle,'chest')>1);
 const greet=take('greeting',.7,{speed:0,gesture:'greet'}),drink=take('drink',.5,{speed:0,gesture:'drink'});
 check('Greet and drink retain their own jaw poses',max(greet,'open')>.27&&drink.every(s=>Math.abs(s.open-.14)<1e-8));
 for(const [name,speed,pedaling,ride] of [['pedal',5,true,true],['coast',5,false,true],['run',3.05,false,false]]){
  const sequence=take(name,10,{speed,pedaling},ride),a=sequence.slice(120);
  const peaks=a.filter((s,i)=>i&&s.phase>=.32&&a[i-1].phase<.32);
  const m=measurements[name]={maxAperture:max(a,'aperture'),minAperture:min(a,'aperture'),period:peaks.length>=2?(peaks.at(-1).t-peaks[0].t)/(peaks.length-1):null,
   maxContactError:max(a,'contact'),maxCameraWeight:max(a,'focus'),maxJawAngle:max(a,'jaw')};
  check(name+' articulates real lips and mandible while looking ahead',m.maxAperture-m.minAperture>1.2&&m.maxJawAngle>.013&&m.maxCameraWeight<.001&&m.period>1);
  if(ride)check(name+' retains grip and pedal contact',m.maxContactError<1);
 }
 const {pedal,coast,run}=measurements;
 check('Intensity and frequency follow exertion',run.maxAperture>pedal.maxAperture+.4&&pedal.maxAperture>coast.maxAperture+.6&&run.period<pedal.period&&pedal.period<coast.period);
 const stop=take('recovery',13,{speed:0});
 check('Stopping permits several diminishing breaths',max(stop.slice(0,60),'aperture')>2&&stop[0].effort>.9&&stop[150].effort<.25&&stop.at(-1).effort<.06&&stop.at(-1).open<.01);
 idleCycle('Standing after running',stop);
 take('ride again',4.4,{speed:5,pedaling:true},true);
 const parked=take('parked',12.2,{speed:0},true);
 idleCycle('Seated after pedalling',parked);
 check('Cyclist recovers before resting without lifting hands',parked.find(s=>s.idle>0)?.t>2&&max(parked,'contact')<1&&max(parked.slice(0,70),'open')>.3);
 idleCycle('Dismount at another respiratory phase',take('dismount',8.5,{speed:0}));
 const part=take('remount',1.47,{speed:0},true);
 const roll=take('roll away',.55,{speed:4,pedaling:true},true);
 check('Moving off eases interrupted lip motion',part.at(-1).open>.18&&Math.abs(roll[0].open-part.at(-1).open)<.075&&roll.at(-1).idle===0);
 rider.setQuality('low');
 const low=take('distant run',5,{speed:3.05,cameraDistance:9,quality:'low'});
 check('Distant skin follows breathing at mobile cadence',face.metrics.activeLod==='low'&&max(low,'aperture')>3.0);
 check('All sampled measurements finite',samples.every(({name,...s})=>Object.values(s).every(Number.isFinite)));
}finally{rider.dispose();}
const sourceHashes=Object.fromEntries(['meshy-character.js','facial-rig.js','meshy-mouth.js'].map(f=>[f,createHash('sha256').update(fs.readFileSync(path.join(sourceRoot,f))).digest('hex')]));
const report={version:15,artVersion,passed:checks.every(c=>c.passed),checks,measurements,sourceHashes,samples,units:'Millimetres (canonical for lip measures), seconds, degrees for pitch, radians for jaw. Evaluated 30 Hz, logged 5 Hz.'};
const out=path.resolve(process.argv[2]||'validation-v15/expression.json');
fs.mkdirSync(path.dirname(out),{recursive:true});
fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({out,passed:report.passed,checks:checks.length,failed:checks.filter(c=>!c.passed),measurements},null,2));
if(!report.passed)process.exitCode=1;
