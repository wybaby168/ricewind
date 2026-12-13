// Actual evaluated skinned eyelids against complete independent eye geometry.
// Orthographic front and +/-30 degree inspection, both LODs and allowed gaze extremes.
import {artVersion, validationDir} from './character-runtime.mjs';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {THREE as T,createCharacter,root,sourceRoot,headAssetPath,hairAssetPath} from './character-runtime.mjs';
const rider=await createCharacter(),face=rider.parts.face,results=[],failures=[];
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),tmp=V(),a=V(),b=V(),c=V(),normal=V();
function skinProjection(mesh,basis){
 const g=mesh.geometry,p=g.attributes.position,points=new Float64Array(p.count*3),cell=.003,tiles=new Map(),triangles=[];
 mesh.skeleton?.update();
 for(let i=0;i<p.count;i++){mesh.getVertexPosition(i,tmp).applyMatrix4(mesh.matrixWorld);points[i*3]=tmp.dot(basis.right);points[i*3+1]=tmp.dot(basis.up);points[i*3+2]=tmp.dot(basis.forward);}
 const idx=g.index;for(let i=0;i<idx.count;i+=3){const ids=[idx.getX(i),idx.getX(i+1),idx.getX(i+2)],q=ids.map(i=>[points[i*3],points[i*3+1],points[i*3+2]]),den=(q[1][1]-q[2][1])*(q[0][0]-q[2][0])+(q[2][0]-q[1][0])*(q[0][1]-q[2][1]);if(Math.abs(den)<1e-15)continue;const t={q,den},id=triangles.length;triangles.push(t);const minX=Math.floor(Math.min(...q.map(p=>p[0]))/cell),maxX=Math.floor(Math.max(...q.map(p=>p[0]))/cell),minY=Math.floor(Math.min(...q.map(p=>p[1]))/cell),maxY=Math.floor(Math.max(...q.map(p=>p[1]))/cell);for(let x=minX;x<=maxX;x++)for(let y=minY;y<=maxY;y++){const k=x+','+y;if(!tiles.has(k))tiles.set(k,[]);tiles.get(k).push(id);}}
 return(x,y)=>{let best=-Infinity;for(const id of tiles.get(Math.floor(x/cell)+','+Math.floor(y/cell))||[]){const{q:[a,b,c],den}=triangles[id],u=((b[1]-c[1])*(x-c[0])+(c[0]-b[0])*(y-c[1]))/den,v=((c[1]-a[1])*(x-c[0])+(a[0]-c[0])*(y-c[1]))/den,w=1-u-v;if(Math.min(u,v,w)<-1e-7)continue;best=Math.max(best,u*a[2]+v*b[2]+w*c[2]);}return best;};
}
function basisFor(yaw){const q=face.root.getWorldQuaternion(new T.Quaternion()),forward=V(Math.sin(yaw),0,Math.cos(yaw)).applyQuaternion(q).normalize(),up=V(0,1,0).applyQuaternion(q).normalize(),right=V().crossVectors(up,forward).normalize();return{right,up,forward};}
const near=process.argv.includes('--near');
const gazes=near?[[0,0],[-.16,0],[.16,0],[0,-.10],[0,.10],[-.16,.10],[.16,-.10],[.16,.10],[-.16,-.10]]:[[0,0],[-.11,0],[.11,0],[0,-.065],[0,.065],[-.11,.065],[.11,-.065]];
for(const distance of[1,9]){
 rider.updateWalk({speed:0,heading:0,windSpeed:0,cameraDistance:distance},0,0);const lod=rider.parts.headGraft.metrics.activeLod,skin=face.levels.find(l=>l.lod===lod).mesh;
 face.setExpression({blink:1,mouthOpen:0,gazeX:0,gazeY:0});rider.group.updateWorldMatrix(true,true);
 for(const degrees of[0,-30,30]){
  const basis=basisFor(degrees*Math.PI/180),skinDepth=skinProjection(skin,basis),rimDepth=skinProjection(face.lidMargins.mesh,basis),depth=(x,y)=>Math.max(skinDepth(x,y),rimDepth(x,y));
  for(const[gazeX,gazeY]of gazes){face.setExpression({blink:1,mouthOpen:0,gazeX,gazeY});if(near)face.eyeAssemblies.setGaze(gazeX,gazeY,1/.72);rider.group.updateWorldMatrix(true,true);
   for(const eye of face.eyes){let count=0,failed=0,minMargin=Infinity;
    for(const mesh of eye.meshes){const g=mesh.geometry,p=g.attributes.position,ix=g.index,stride=mesh===eye.mesh?3:1;for(let j=0;j<ix.count;j+=3*stride){a.fromBufferAttribute(p,ix.getX(j)).applyMatrix4(mesh.matrixWorld);b.fromBufferAttribute(p,ix.getX(j+1)).applyMatrix4(mesh.matrixWorld);c.fromBufferAttribute(p,ix.getX(j+2)).applyMatrix4(mesh.matrixWorld);normal.crossVectors(b.clone().sub(a),c.clone().sub(a));if(normal.dot(basis.forward)<=0)continue;tmp.copy(a).add(b).add(c).multiplyScalar(1/3);const x=tmp.dot(basis.right),y=tmp.dot(basis.up),z=tmp.dot(basis.forward),cover=depth(x,y),margin=cover-z;count++;minMargin=Math.min(minMargin,margin);if(margin<-.00001){failed++;if(failures.length<80)failures.push({lod,degrees,gazeX,gazeY,eye:eye.r.name,part:mesh.userData.hinakoEyePart,triangle:j/3,margin,point:tmp.toArray()});}}}
    results.push({lod,degrees,gazeX,gazeY,eye:eye.r.name,count,failed,minimumCover:Number.isFinite(minMargin)?minMargin:null});
   }
  }
 }
 face.setExpression({blink:0,mouthOpen:0,gazeX:0,gazeY:0});rider.group.updateWorldMatrix(true,true);
 const basis=basisFor(0),skinDepthAt=skinProjection(skin,basis),rimDepthAt=skinProjection(face.lidMargins.mesh,basis),depth=(x,y)=>Math.max(skinDepthAt(x,y),rimDepthAt(x,y));
 for(const eye of face.eyes){const g=eye.pupil.geometry,p=g.attributes.position;tmp.fromBufferAttribute(p,0).applyMatrix4(eye.pupil.matrixWorld);const skinDepth=depth(tmp.dot(basis.right),tmp.dot(basis.up)),pupilDepth=tmp.dot(basis.forward),visible=skinDepth<pupilDepth-.00001;results.push({lod,openPupil:eye.r.name,visible,skinDepth,pupilDepth});if(!visible)failures.push({lod,openPupil:eye.r.name,visible,skinDepth,pupilDepth});}
}
const report={version:artVersion,passed:failures.length===0,method:'Evaluated production skin and ocular triangles projected from front and ±30°; both LODs and '+(near?'nine converged near-focus':'seven bounded')+' gaze poses. Complete globe sampled every third triangle; iris, pupil and cornea sampled at every front-facing triangle centroid.',headAssetHash:crypto.createHash('sha256').update(fs.readFileSync(headAssetPath)).digest('hex'),hairAssetHash:crypto.createHash('sha256').update(fs.readFileSync(hairAssetPath)).digest('hex'),sourceHashes:Object.fromEntries(['eye-parts.js','facial-rig.js','facial-landmarks.js'].map(n=>[n,crypto.createHash('sha256').update(fs.readFileSync(path.join(sourceRoot,n))).digest('hex')])),results,failures,limits:['Ten-micron depth tolerance; finite triangle-centroid sampling is not a proof about every pixel or every intermediate animation time.','Appearance and temporal quality require the separate actual-material portrait review; no browser GPU performance is inferred.']};
const output=path.resolve(process.argv.slice(2).find(a=>!a.startsWith('--'))||path.join(root,validationDir+'/eyes/'+(near?'eye-occlusion-near':'eye-occlusion')+'.json'));fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');rider.dispose();console.log(JSON.stringify({output,passed:report.passed,samples:results.reduce((s,r)=>s+(r.count||0),0),failures:results.reduce((s,r)=>s+(r.failed||0),0),recordedFailures:failures.length,minimumCover:Math.min(...results.filter(r=>r.minimumCover!==undefined).map(r=>r.minimumCover)),firstFailures:failures.slice(0,8)},null,2));if(!report.passed)process.exitCode=1;
