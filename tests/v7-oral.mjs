import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {THREE as T,loadGLTF,root} from './character-runtime.mjs';

vm.runInThisContext(fs.readFileSync(path.join(root,'src/meshy-mouth.js'),'utf8'),{filename:'meshy-mouth.js'});
const asset=await loadGLTF(path.join(root,'src/assets/hinako-oral.glb'));
const parent=new T.Group();
const oral=window.createHinakoOralParts(T,{asset,parent});
assert(oral&&oral.upper.isMesh&&oral.lowerMesh.isMesh);
assert.equal(oral.metrics.triangles,11996,'All native generated oral triangles are retained');
const upperGeometry=oral.upper.geometry,lowerGeometry=oral.lowerMesh.geometry;
const upperBefore=Array.from(upperGeometry.attributes.position.array);
const lowerBefore=Array.from(lowerGeometry.attributes.position.array);
const tip=new T.Vector3(0,.731,.0925).sub(oral.lower.position);
const posed=[];
for(const open of [0,.2,.35,1]){
 oral.update(open);parent.updateMatrixWorld(true);
 const point=tip.clone().applyMatrix4(oral.lower.matrixWorld);
 posed.push({open,tip:point.toArray(),jawAngle:oral.lower.rotation.x});
 if(open>0){assert(point.y<.731);assert(point.z<.0925);}
 assert.equal(oral.upper.position.lengthSq(),0);
}
oral.update(0);parent.updateMatrixWorld(true);
assert(tip.clone().applyMatrix4(oral.lower.matrixWorld).distanceTo(new T.Vector3(0,.731,.0925))<1e-12);
assert.deepEqual(Array.from(upperGeometry.attributes.position.array),upperBefore);
assert.deepEqual(Array.from(lowerGeometry.attributes.position.array),lowerBefore);

// In zero-open pose the internal source meshes stay enabled: the native head,
// rather than a visibility switch, must conceal them from normal front views.
const highHead=process.argv[2]||'/workspace/scratch/2d14e02e29a1/meshy-v7/assets/meshy-high-head.glb';
let headOcclusion=null;
if(fs.existsSync(highHead)){
 const headAsset=await loadGLTF(highHead),head=headAsset.scene;
 const c=[.00008450448513031006,.00025847554206848145,.0026905015110969543],s=1.000087857246399;
 head.scale.setScalar(s);head.position.set(-c[0]*s,-c[1]*s,-c[2]*s);head.updateMatrixWorld(true);
 const headMeshes=[];head.traverse(o=>{if(o.isMesh)headMeshes.push(o);});
 const directions=[new T.Vector3(0,0,1),new T.Vector3(.42,0,.9075).normalize(),new T.Vector3(-.42,0,.9075).normalize()];
 const ray=new T.Raycaster(),checks=[];
 for(const mesh of [oral.upper,oral.lowerMesh]){
  const p=mesh.geometry.attributes.position,candidates=[];
  for(let i=0;i<p.count;i++){
   const v=new T.Vector3().fromBufferAttribute(p,i);
   if(v.z>.085&&Math.abs(v.x)<.022&&v.y>.722&&v.y<.744)candidates.push(v);
  }
  for(let i=0;i<16;i++){
   const point=candidates[Math.floor(i/16*candidates.length)];
   for(let d=0;d<directions.length;d++){
    const direction=directions[d];ray.set(point.clone().addScaledVector(direction,.35),direction.clone().negate());
    const hit=ray.intersectObjects(headMeshes,false)[0];
    const clearance=hit?.distance===undefined?null:.35-hit.distance;
    const pass=clearance!==null&&clearance>.001;
    checks.push({part:mesh.name,view:d,point:point.toArray(),clearance,pass});
   }
  }
 }
 headOcclusion={source:highHead,checks:checks.length,failures:checks.filter(c=>!c.pass),
  minimumClearance:Math.min(...checks.map(c=>c.clearance??-Infinity)),
  method:'Actual upper/lower front-tooth vertices ray-tested against the unchanged high-detail Meshy head from front and +/-25 degree views'};
 assert.equal(headOcclusion.failures.length,0,'Native closed lips must occlude internal teeth without hiding the oral group');
}
const material=oral.upper.material;let disposed=false;material.addEventListener('dispose',()=>{disposed=true;});
let geometryDisposed=false;upperGeometry.addEventListener('dispose',()=>{geometryDisposed=true;});
oral.dispose();assert(disposed);assert(!geometryDisposed);assert.equal(parent.children.length,0);
const report={status:'passed',sourceTask:oral.metrics.sourceTask,metrics:oral.metrics,poses:posed,
 headOcclusion,sourceGeometryUnchanged:true,sharedGeometryNotDisposed:true,
 limitations:['Geometry checks do not establish appearance quality. Final lip opening and shading require composed visual inspection.']};
fs.writeFileSync(path.join(root,'validation-v7/oral-runtime.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({status:report.status,triangles:report.metrics.triangles,poses:posed,headOcclusion},null,2));
