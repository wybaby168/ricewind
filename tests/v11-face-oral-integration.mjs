// Actual transformed head, eyelids and oral parts: seam and containment check.
import {artVersion, validationDir} from './character-runtime.mjs';
import fs from 'node:fs';import path from 'node:path';
import {createCharacter,THREE as T,root} from './character-runtime.mjs';
const rider=await createCharacter(),graft=rider.parts.headGraft,checks=[];
const assert=(name,passed,detail={})=>checks.push({name,passed,detail});
const out=path.join(root,validationDir+'/face-oral-integration.json');
let maxSeam=0,maxLowSeam=0;
for(const state of [{speed:0,time:0},{speed:0,time:7.9},{speed:0,time:14.8},{speed:0,time:21.9},{speed:1.2,time:1},{speed:2.65,time:1}]){
 for(let i=0;i<45;i++)rider.updateWalk({speed:state.speed,heading:0,windSpeed:0,cameraDistance:2},1/60,state.time+i/60);
 for(const expression of [{blink:0,mouthOpen:0},{blink:1,mouthOpen:0},{blink:0,mouthOpen:1}]){
  rider.parts.face.setExpression(expression);maxSeam=Math.max(maxSeam,graft.auditSeam('high').maxError);maxLowSeam=Math.max(maxLowSeam,graft.auditSeam('low').maxError);
 }
}
assert('head/neck seam remains closed during standing, turns, walk, run, blink and jaw movement',Math.max(maxSeam,maxLowSeam)<1e-6,{maxSeam,maxLowSeam});
assert('native eye and oral submeshes remain articulated',rider.parts.face.eyes.length===2&&rider.parts.face.metrics.teeth&&rider.parts.face.metrics.tongue);
// Probe the actual oral shell from profile and below the chin. This detects the
// exposed gum/tongue strip that a fixed lip-landmark test alone cannot detect.
const oralClearance=[];
for(const open of [0,1]){
 rider.parts.face.setExpression({blink:0,mouthOpen:open,gazeX:0,gazeY:0});rider.group.updateMatrixWorld(true);graft.root.skeleton.update();
 const head=graft.root,g=head.geometry,c=g.attributes.hinakoCanonical,points=new Float32Array(g.attributes.position.count*3),indices=[],v=new T.Vector3();
 for(let i=0;i<g.attributes.position.count;i++)head.getVertexPosition(i,v).applyMatrix4(head.matrixWorld).toArray(points,i*3);
 for(let j=0;j<g.index.count;j+=3){const ids=[g.index.getX(j),g.index.getX(j+1),g.index.getX(j+2)];if(ids.some(i=>c.getY(i)<.790&&c.getZ(i)>.006))indices.push(...ids);}
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.BufferAttribute(points,3));geometry.setIndex(indices);geometry.computeBoundingSphere();
 const surface=new T.Mesh(geometry,new T.MeshBasicMaterial({side:T.DoubleSide})),ray=new T.Raycaster(),axis=new T.Vector3(),origin=new T.Vector3(),target=new T.Vector3();surface.updateMatrixWorld(true);
 // The inside of each lip should stay in contact when seen from below,
 // even between coarse samples at the corner of the mouth.
 const dense=artVersion>=17&&open===0;
 const directions=[[1,0,0],[-1,0,0],[0,-1,0],[0,-.5,.866],[0,0,1]];
 if(dense)directions.push([0,-.3,.95],[0,-.45,.9],[0,-.6,.8]);
 for(const direction of directions){
  axis.fromArray(direction).normalize();let tested=0,visible=0,minimumCover=Infinity;
  for(const oral of [rider.parts.face.oral.upper,rider.parts.face.oral.lowerMesh]){const p=oral.geometry.attributes.position;
   for(let i=0;i<p.count;i+=dense&&direction[2]>0?2:19){target.fromBufferAttribute(p,i).applyMatrix4(oral.matrixWorld);origin.copy(target).addScaledVector(axis,1);ray.set(origin,axis.clone().negate());const hit=ray.intersectObject(surface,false)[0];tested++;if(!hit||hit.distance>1-.00001)visible++;else minimumCover=Math.min(minimumCover,1-hit.distance);}
  }
  oralClearance.push({mouthOpen:open,direction,tested,visible,minimumCover:Number.isFinite(minimumCover)?minimumCover:null});
 }
 geometry.dispose();surface.material.dispose();
}
// An oblique ray from below/front may legitimately enter the opened lips.
// A direct downward ray cannot, and isolates the previously exposed underside.
const neutral=oralClearance.filter(v=>v.mouthOpen===0),underside=oralClearance.filter(v=>v.direction[1]===-1);
assert('closed lips conceal the original oral geometry in front/profile/under-chin probes',neutral.every(v=>v.visible===0),neutral);
assert('opening the mouth does not expose oral geometry beneath the mandible',underside.every(v=>v.visible===0),underside);
const report={version:artVersion,scope:'Actual evaluated independent head and oral fit; sampled geometric containment, not visual acceptance',oralFit:rider.parts.face.oral.metrics,oralClearance,checks,passed:checks.every(c=>c.passed)};
fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));rider.dispose();if(!report.passed)process.exitCode=1;
