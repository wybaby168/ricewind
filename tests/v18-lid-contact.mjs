// A closed socket can still look hollow. Measure the moving wet edge against
// the actual front-most optical triangles along the head's anterior axis.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,join,dirname} from 'node:path';
process.env.RICEWIND_ART_VERSION??='21';
const {createCharacter,THREE:T,headAssetPath,sourceRoot,validationDir}=await import('./character-runtime.mjs');
const rider=await createCharacter(),face=rider.parts.face;
const out=resolve(process.argv[2]||join(validationDir,'eyes','lid-contact.json'));
const rounded=n=>+n.toFixed(4),mm=n=>rounded(n*1000);
const sha=file=>createHash('sha256').update(readFileSync(file)).digest('hex');
const rows=[],rest=[];
const start=new T.Vector3(),axis=new T.Vector3(),local=new T.Vector3();
const ray=new T.Raycaster(),hits=[];
const {steps,mesh}=face.lidMargins;
const triads=mesh.geometry.attributes.position;
try{
 rider.setMode('walk');
 for(const [lod,cameraDistance] of [['high',1],['low',9]]){
  rider.updateWalk({speed:0,heading:0,windSpeed:0,cameraDistance},0,0);
  for(const blink of [0,.25,.5,.75,1])for(const [gazeX,gazeY] of [[0,0],[.16,.10],[-.16,-.10],[.16,-.10],[-.16,.10]]){
   face.setExpression({blink,gazeX,gazeY,mouthOpen:0,smile:0});
   rider.group.updateWorldMatrix(true,true);
   assert.equal(face.metrics.activeLod,lod);
   const inverse=face.root.matrixWorld.clone().invert();
   axis.set(0,0,-1).transformDirection(face.root.matrixWorld);
   for(const [h,eye] of face.eyes.entries()){
    const centre=eye.centre;
    if(!blink&&!gazeX&&!gazeY&&lod==='high'){
     const apex=m=>local.fromBufferAttribute(m.geometry.attributes.position,0).applyMatrix4(m.matrixWorld).applyMatrix4(inverse).z;
     rest.push({eye:eye.r.name,corneaZmm:mm(apex(eye.cornea)),pupilZmm:mm(apex(eye.pupil))});
    }
    for(const side of [0,1]){
     const samples=[];
     for(let j=0;j<=steps;j++){
      // Three vertices per station. The third is shared with the wet return.
      const index=((2*h+side)*(steps+1)+j)*3+2;
      start.fromBufferAttribute(triads,index);
      if(Math.abs(start.x-centre.x)>eye.irisRadius)continue;
      const rim=start.z;
      start.z=centre.z+2*eye.radius;
      ray.set(start.applyMatrix4(face.root.matrixWorld),axis);
      hits.length=0;
      ray.intersectObjects(eye.meshes,false,hits);
      assert(hits.length,'Missing anterior surface');
      const front=local.copy(hits[0].point).applyMatrix4(inverse);
      samples.push((rim-front.z)*1000);
     }
     assert(samples.length>=20);
     const row={lod,eye:eye.r.name,lid:side?'lower':'upper',blink,gazeX,gazeY,count:samples.length,
      minMM:rounded(Math.min(...samples)),meanMM:rounded(samples.reduce((a,b)=>a+b)/samples.length),maxMM:rounded(Math.max(...samples))};
     rows.push(row);
    }
   }
  }
 }
}finally{rider.dispose()}
const neutral=rows.filter(r=>r.lod==='high'&&!r.blink&&!r.gazeX&&!r.gazeY);
const report={
 method:'Axial separation in canonical mm from the moving wet rim to the nearest surface of the evaluated cornea, sclera, iris or pupil. Central band extends one iris radius on both sides of the optical centre. The tear duct and temporal corners are evaluated separately by the socket tests.',
 sources:{head:sha(headAssetPath),...Object.fromEntries(['eye-parts.js','facial-rig.js','facial-landmarks.js'].map(f=>[f,sha(join(sourceRoot,f))]))},
 rest,neutral,samples:rows.reduce((sum,r)=>sum+r.count,0),
 minimumMM:Math.min(...rows.map(r=>r.minMM)),maximumMM:Math.max(...rows.map(r=>r.maxMM)),
 largestMeanMM:Math.max(...rows.map(r=>r.meanMM)),rows
};
report.passed=rows.length===200&&report.minimumMM>0&&report.maximumMM<1&&report.largestMeanMM<.65&&Math.abs(rest[0].corneaZmm-rest[1].corneaZmm)<.5;
mkdirSync(dirname(out),{recursive:true});
writeFileSync(out,JSON.stringify(report,null,2)+'\n');
console.log(report.passed,report.samples,report.minimumMM,report.maximumMM,report.largestMeanMM,rest,neutral.map(r=>r.meanMM));
assert(report.passed,'The central lid has detached from or crossed the optical surface.');
