// Production independent-eye geometry, rigid articulation and LOD contract.
// This is not visual acceptance; the separate head renders and ray checks cover fitting.
import {artVersion, validationDir} from './character-runtime.mjs';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import vm from 'node:vm';
import {THREE as T,createCharacter,root,sourceRoot,headAssetPath,hairAssetPath} from './character-runtime.mjs';
vm.runInThisContext(fs.readFileSync(path.join(root,'src/eye-parts.js'),'utf8'),{filename:'eye-parts.js'});
const rider=await createCharacter(),face=rider.parts.face,checks=[];
function check(name,passed,detail={}){checks.push({name,passed,...detail});if(!passed)throw new Error(name+' '+JSON.stringify(detail));}
function closed(g){const p=g.attributes.position,ix=g.index,vertexKey=new Map(),ids=[];for(let i=0;i<p.count;i++){const key=[p.getX(i),p.getY(i),p.getZ(i)].map(v=>Math.round(v*1e8)).join('/');if(!vertexKey.has(key))vertexKey.set(key,vertexKey.size);ids.push(vertexKey.get(key));}const edges=new Map();let collapsed=0;for(let i=0;i<ix.count;i+=3){const q=[ids[ix.getX(i)],ids[ix.getX(i+1)],ids[ix.getX(i+2)]];if(new Set(q).size!==3)collapsed++;for(let j=0;j<3;j++){const a=q[j],b=q[(j+1)%3],key=Math.min(a,b)+'/'+Math.max(a,b);edges.set(key,(edges.get(key)||0)+1);}}return{boundaryEdges:[...edges.values()].filter(n=>n===1).length,nonManifoldEdges:[...edges.values()].filter(n=>n>2).length,collapsed};}
function testEyeLevel(lod){
 face.eyeAssemblies.setDetail(lod);
 for(const eye of face.eyes){const g=eye.mesh.geometry,topology=closed(g);check(lod+' '+eye.r.name+' globe is a closed mesh',topology.boundaryEdges===0&&topology.nonManifoldEdges===0&&topology.collapsed===0,topology);
  const b=new T.Box3().setFromBufferAttribute(g.attributes.position),size=b.getSize(new T.Vector3());check(lod+' '+eye.r.name+' includes full posterior globe',b.min.z<-.99*eye.radius&&size.z/size.x>.85,{minZ:b.min.z,depthWidth:size.z/size.x});
  let invalid=0,maximumRadius=0;for(const mesh of eye.meshes){const p=mesh.geometry.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i);if(![x,y,z].every(Number.isFinite))invalid++;maximumRadius=Math.max(maximumRadius,Math.hypot(x,y,z));}}
  check(lod+' '+eye.r.name+' parts stay within the eyelid clearance envelope',invalid===0&&maximumRadius<=eye.envelopeRadius+1e-7,{invalid,maximumRadius,envelope:eye.envelopeRadius});
 }
}
check('two independent ocular pivots with four real parts each',face.eyes.length===2&&face.eyes.every(e=>e.pivot.isGroup&&e.meshes.length===4));
check('each eye owns distinct geometry buffers',face.eyes[0].meshes.every((m,i)=>m.geometry.attributes.position.array!==face.eyes[1].meshes[i].geometry.attributes.position.array));
check('eye materials never read the skin atlas',face.eyes.every(e=>e.meshes.every(m=>!m.material.map&&!m.material.emissiveMap&&m.material.emissive.getHex()===0)));
testEyeLevel('high');testEyeLevel('low');
const highTriangles=face.eyes.reduce((sum,e)=>sum+Object.values(e.lodGeometry.high).reduce((s,g)=>s+g.index.count/3,0),0),lowTriangles=face.eyes.reduce((sum,e)=>sum+Object.values(e.lodGeometry.low).reduce((s,g)=>s+g.index.count/3,0),0);
check('far geometry budget drops while retaining all ocular parts',lowTriangles<highTriangles*.30,{highTriangles,lowTriangles});
face.setExpression({blink:0,mouthOpen:0,gazeX:0,gazeY:0});
const arrays=face.eyes.map(e=>e.meshes.map(m=>new Float32Array(m.geometry.attributes.position.array)));
face.setExpression({blink:0,mouthOpen:0,gazeX:.11,gazeY:-.065});
check('gaze rotates both whole assemblies conjugately',face.eyes[0].pivot.quaternion.angleTo(new T.Quaternion())>.08&&face.eyes[0].pivot.quaternion.angleTo(face.eyes[1].pivot.quaternion)<1e-8);
check('gaze does not deform or shear eyeball vertex buffers',face.eyes.every((e,i)=>e.meshes.every((m,j)=>m.geometry.attributes.position.array.length===arrays[i][j].length&&m.geometry.attributes.position.array.every((v,k)=>v===arrays[i][j][k]))));
face.setExpression({blink:0,mouthOpen:0,gazeX:0,gazeY:0});
let neutralJawNormalChange=0;
for(const level of face.levels){const g=level.mesh.geometry,original=level.original,a=original.attributes.normal,b=g.attributes.normal,c=original.attributes.hinakoCanonical;for(let i=0;i<a.count;i++){if(c.getY(i)>.780)continue;neutralJawNormalChange=Math.max(neutralJawNormalChange,Math.hypot(a.getX(i)-b.getX(i),a.getY(i)-b.getY(i),a.getZ(i)-b.getZ(i)));}}
check('neutral cheeks and jaw retain authored smooth normals',neutralJawNormalChange<1e-7,{neutralJawNormalChange});
face.setExpression({blink:.5,mouthOpen:.35,gazeX:.1,gazeY:0});
let maximumUVSeamNormalDegrees=0,groupsTested=0;
for(const level of face.levels){const g=level.mesh.geometry,c=g.attributes.hinakoCanonical,n=g.attributes.normal,groups=new Map();for(let i=0;i<c.count;i++){if(c.getY(i)<.70||c.getY(i)>.775||c.getZ(i)<.07)continue;const key=[c.getX(i),c.getY(i),c.getZ(i)].map(v=>Math.round(v*1e7)).join('/');if(!groups.has(key))groups.set(key,[]);groups.get(key).push(i);}for(const ids of groups.values()){if(ids.length<2)continue;const a=new T.Vector3().fromBufferAttribute(n,ids[0]).normalize();for(const i of ids.slice(1)){const b=new T.Vector3().fromBufferAttribute(n,i).normalize();maximumUVSeamNormalDegrees=Math.max(maximumUVSeamNormalDegrees,Math.acos(T.MathUtils.clamp(a.dot(b),-1,1))*180/Math.PI);}groupsTested++;}}
check('articulated jaw preserves normal continuity across UV seams',groupsTested>100&&maximumUVSeamNormalDegrees<.05,{groupsTested,maximumUVSeamNormalDegrees});
const levels=[];
for(const distance of[1,9,1]){rider.updateWalk({speed:0,heading:0,windSpeed:0,cameraDistance:distance},0,0);face.setExpression({blink:1,mouthOpen:0,gazeX:0,gazeY:0});const lod=rider.parts.headGraft.metrics.activeLod;levels.push({lod,visible:face.root.visible,eyeLod:face.eyeAssemblies.metrics.activeLod,skinLids:face.levels.find(r=>r.lod===lod)?.metrics.lidVertices});}
check('near/far switching keeps independent eyes and articulated lids',levels.every(l=>l.visible&&l.eyeLod===l.lod&&l.skinLids>20),{levels});
const report={version:artVersion,passed:checks.every(c=>c.passed),headAssetHash:crypto.createHash('sha256').update(fs.readFileSync(headAssetPath)).digest('hex'),hairAssetHash:crypto.createHash('sha256').update(fs.readFileSync(hairAssetPath)).digest('hex'),sourceHashes:Object.fromEntries(['eye-parts.js','facial-rig.js','facial-landmarks.js'].map(name=>[name,crypto.createHash('sha256').update(fs.readFileSync(path.join(sourceRoot,name))).digest('hex')])),checks,eyes:face.eyeAssemblies.metrics,face:face.metrics,limits:['Geometry and rig structure checks do not establish attractive appearance or complete eyelid occlusion. Those require the separately exported final head, eye and blink review.']};
const out=path.resolve(process.argv[2]||path.join(root,validationDir+'/eyes/eyes-structure.json'));fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');rider.dispose();console.log(JSON.stringify({output:out,passed:report.passed,checks:checks.length,highTriangles,lowTriangles}));
