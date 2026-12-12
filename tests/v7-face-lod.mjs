// One integration check: current production face, shared-neck LOD and live updates.
// CPU elapsed times are workload observations, not browser frame-rate measurements.
import fs from 'node:fs';
import path from 'node:path';
import {performance} from 'node:perf_hooks';
import {createCharacter,root,THREE as T} from './character-runtime.mjs';

const started=performance.now(),rider=await createCharacter(),initializationMs=performance.now()-started;
const {headGraft:graft,face,secondary}=rider.parts,checks=[];
const check=(name,pass,detail={})=>checks.push({name,pass,...detail});
function inheritedVisible(object){for(let p=object;p;p=p.parent)if(p.visible===false)return false;return true;}
function finiteScene(){let bad=0,vertices=0;rider.character.updateMatrixWorld(true);rider.character.traverse(o=>{if(o.isMesh){for(const name of ['position','normal']){const a=o.geometry.attributes[name]?.array;if(a){if(name==='position')vertices+=a.length/3;for(const x of a)if(!Number.isFinite(x))bad++;}}}for(const x of o.matrixWorld.elements)if(!Number.isFinite(x))bad++;});return{bad,vertices};}
function stage(name,distance){rider.updateWalk({speed:0,heading:0,windSpeed:0,windDirection:0,cameraDistance:distance,quality:'high'},0,0);const wanted=distance<3?'high':'low',eyes=face.eyes.map(e=>inheritedVisible(e.mesh)),oral=inheritedVisible(face.oral.root),rootVisible=inheritedVisible(face.root);check(name+' visibility',graft.metrics.activeLod===wanted&&graft.root.visible===(wanted==='high')&&graft.lowRoot.visible===(wanted==='low')&&rootVisible===(wanted==='high')&&eyes.every(v=>v===(wanted==='high'))&&oral===(wanted==='high'),{lod:graft.metrics.activeLod,face:rootVisible,eyes,oral});const seam=graft.auditSeam(wanted);check(name+' closed-neutral neck',seam.samples>300&&seam.maxError<1e-6,seam);const finite=finiteScene();check(name+' finite geometry',finite.bad===0,finite);}
check('production face and oral asset initialized',!!face&&!!face.oral&&face.eyes.length===2&&face.metrics.overlaidSkinPatches===0,{eyeCount:face.eyes.length,oral:!!face.oral,skinPatches:face.metrics.overlaidSkinPatches});
// Refining a shared geometric neck must retain separate native atlas islands.
const bodyGeometry=rider.parts.meshes[0].geometry,bodyUV=bodyGeometry.attributes.uv,bodyPosition=bodyGeometry.attributes.position,point=new T.Vector3();let badNeckUV=0,neckTriangles=0,maxNeckUVSpan=0;
for(let i=0;i<bodyGeometry.index.count;i+=3){const ids=[bodyGeometry.index.getX(i),bodyGeometry.index.getX(i+1),bodyGeometry.index.getX(i+2)],ys=ids.map(id=>point.fromBufferAttribute(bodyPosition,id).applyMatrix4(graft.meshToCanonical).y);if(Math.min(...ys)<.610||Math.max(...ys)>.680001)continue;neckTriangles++;const span=Math.max(Math.max(...ids.map(id=>bodyUV.getX(id)))-Math.min(...ids.map(id=>bodyUV.getX(id))),Math.max(...ids.map(id=>bodyUV.getY(id)))-Math.min(...ids.map(id=>bodyUV.getY(id))));maxNeckUVSpan=Math.max(maxNeckUVSpan,span);if(span>.3)badNeckUV++;}
check('refined body neck retains native UV islands',badNeckUV===0&&neckTriangles>300,{badNeckUV,neckTriangles,maxNeckUVSpan});
rider.setMode('walk');face.setExpression({blink:0,mouthOpen:0,gazeX:0,gazeY:0});
stage('initial near',.7);stage('far',6);stage('returned near',.7);
face.setExpression(null);
let time=3.75;
function timing(distance){const elapsed=[];for(let i=0;i<42;i++){time+=1/60;const t=performance.now();rider.updateWalk({speed:0,heading:0,windSpeed:3.5,windDirection:.6,cameraDistance:distance,quality:'high'},1/60,time);const ms=performance.now()-t;if(i>=6)elapsed.push(ms);}elapsed.sort((a,b)=>a-b);return{frames:elapsed.length,meanMs:elapsed.reduce((a,b)=>a+b,0)/elapsed.length,medianMs:elapsed[Math.floor(elapsed.length*.5)],p95Ms:elapsed[Math.floor(elapsed.length*.95)],maxMs:elapsed.at(-1),activeLod:graft.metrics.activeLod,visibleTriangles:graft.metrics.visibleTriangles,visibleWindVertices:secondary.metrics.visibleActiveVertices};}
const high=timing(.7),highFinite=finiteScene();check('automatic near update remains finite',highFinite.bad===0&&Number.isFinite(face.metrics.blink)&&face.metrics.gaze.every(Number.isFinite)&&Number.isFinite(face.metrics.mouthOpen),highFinite);
const low=timing(6),lowFinite=finiteScene();check('automatic far update remains finite',lowFinite.bad===0&&!inheritedVisible(face.root),lowFinite);
rider.updateWalk({speed:0,heading:0,windSpeed:3.5,windDirection:.6,cameraDistance:.7,quality:'high'},0,time+.5);const returnedFinite=finiteScene();check('automatic return reactivates finite face',returnedFinite.bad===0&&inheritedVisible(face.root)&&face.eyes.every(e=>inheritedVisible(e.mesh))&&secondary.metrics.reactivatedRecords===1,{...returnedFinite,reactivatedRecords:secondary.metrics.reactivatedRecords});
face.setExpression({blink:0,mouthOpen:0,gazeX:0,gazeY:0});const seam=graft.auditSeam('high');check('final closed-neutral neck remains continuous',seam.maxError<1e-6,seam);
const report={allPassed:checks.every(c=>c.pass),checks,initializationMs,cpuUpdateTiming:{high,low},face:{...face.metrics},note:'Single current-production integration run; CPU timing includes pose, secondary and face updates. It is not a browser FPS or visual acceptance claim.'};
const output=path.join(root,'validation-v7/face-lod.json');fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({output,allPassed:report.allPassed,checks:checks.length,failed:checks.filter(c=>!c.pass),initializationMs,cpuUpdateTiming:report.cpuUpdateTiming},null,2));rider.dispose();if(!report.allPassed)process.exitCode=1;
