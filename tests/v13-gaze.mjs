// Exercise the real face in world space, including a rotated and translated head.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
process.env.RICEWIND_ART_VERSION??='13';
const {createCharacter,THREE:T,root,artVersion,validationDir}=await import('./character-runtime.mjs');
const rider=await createCharacter(),face=rider.parts.face,eyes=face.eyeAssemblies;
const metrics=face.metrics,focus=metrics.gazeFocus;
const results=[];
function check(name,condition,data){
  results.push({name,passed:!!condition,...data});
}
function pose(distance){
  rider.updateWalk({x:-2.2,y:0,z:1.7,speed:0,heading:.53,windSpeed:0,cameraDistance:distance},0,0);
  rider.group.updateWorldMatrix(true,true);
}
function subject(x,y,z){
  return face.root.localToWorld(eyes.midpoint.clone().add(new T.Vector3(x,y,z)));
}
function settle(target,options={}){
  const state={gazeTarget:target,speed:0,cameraDistance:1,...options};
  for(let i=0;i<60;i++)face.update(1/60,i/60,state);
}
try{
  rider.setMode('walk');pose(1);face.setExpression(null);
  const near=subject(.125,.022,1.1),copy=near.clone();
  settle(near);
  const local=face.root.worldToLocal(near.clone());
  // The optical axis follows the pupil. The calibrated visual axis is the
  // ray that must reach the subject, independently for each eye.
  const offsets=face.eyes.map(eye=>{
    const ray=new T.Vector3(0,Math.sin(eyes.restPitch),Math.cos(eyes.restPitch)).applyQuaternion(eye.pivot.quaternion);
    return ray.angleTo(local.clone().sub(eye.centre));
  });
  check('shared fixation point',Math.max(...offsets)<.00025&&focus.weight>.999&&near.equals(copy),{axisErrorsRadians:offsets});
  const nearAngle=focus.vergence;
  settle(subject(0,0,1.7),{cameraDistance:1.7});
  const farAngle=focus.vergence;
  settle(subject(0,0,.22),{cameraDistance:.22});
  const limitAngle=focus.vergence;
  check('distance dependent convergence',limitAngle>nearAngle&&nearAngle>farAngle&&farAngle>0&&limitAngle<.10,{limitAngle,nearAngle,farAngle});
  const target=subject(-.145,-.06,1);
  let step=0;
  for(let i=0;i<45;i++){
    const prior=metrics.gaze[0];
    face.update(1/60,i/60,{gazeTarget:target,speed:0,cameraDistance:1});
    step=Math.max(step,Math.abs(prior-metrics.gaze[0]));
  }
  check('smooth pursuit',step<.04&&metrics.gaze[0]<-.14&&metrics.gaze[1]<-.055,{largestStep:step,angles:metrics.gaze.slice()});
  for(const [name,point,state] of [
    ['behind',subject(0,0,-1),{}],['peripheral',subject(.8,0,1),{}],
    ['distant',subject(0,0,4),{cameraDistance:4}],['riding',near,{speed:4.2}],['indoor',near,{indoorId:'room'}]
  ]){
    settle(near);settle(point,state);
    check(name,focus.weight<.001&&Math.abs(focus.vergence)<.0001&&Math.abs(metrics.gaze[0])<.001,{...focus});
  }
  settle(near);
  face.setExpression({blink:.5,gazeX:.08,gazeY:-.03});
  face.update(1/60,.5,{gazeTarget:near});
  // The joint rotation crosses the DNA/WASM float32 boundary in degrees.
  check('manual pose stays conjugate',metrics.blink===.5&&Math.abs(metrics.gaze[0]-.08)<1e-8&&Math.abs(metrics.gaze[1]+.03)<1e-8&&Math.abs(eyes.metrics.vergence)<1e-8,{angles:metrics.gaze.slice()});
  const high=metrics.lidMarginTriangles,drawCalls=metrics.drawCalls;
  pose(9);
  const low=metrics.lidMarginTriangles,removedLashes=metrics.upperLashes+metrics.lowerLashes;
  check('distance removes only lash triangles from margins',metrics.activeLod==='low'&&high-low===removedLashes*3&&drawCalls===metrics.drawCalls&&eyes.metrics.drawCalls===8,{high,low,removedLashes,drawCalls});
  pose(1);
  for(const [quality,fps] of [['high',60],['medium',30],['low',24],['low',60]]){
    face.setExpression(null);face.setQuality(quality);
    let max=0,finite=true,intermediate=false;
    for(let i=0;i<=Math.ceil(.55*fps);i++){
      face.update(1/fps,3.78+i/fps,{speed:0,gazeTarget:near,cameraDistance:1});
      max=Math.max(max,metrics.blink);intermediate||=metrics.blink>.05&&metrics.blink<.95;
      finite&&=face.lidMargins.mesh.geometry.attributes.position.array.every(Number.isFinite);
    }
    check('complete blink and reopen',max===1&&metrics.blink===0&&intermediate&&finite,{quality,fps,max,finite,intermediate});
  }
}finally{rider.dispose();}
const report={version:artVersion,passed:results.every(r=>r.passed),results};
const output=path.resolve(process.argv[2]||path.join(root,validationDir,'eyes','gaze.json'));
fs.mkdirSync(path.dirname(output),{recursive:true});
fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({output,passed:report.passed,checks:results.length,failed:results.filter(r=>!r.passed)},null,2));
assert.ok(report.passed,'Gaze checks failed');
