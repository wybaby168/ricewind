// Compare the cached strand phase against a captured, pre-optimization module.
// Usage: node tests/v7-wind-cache.mjs /absolute/path/to/secondary-before-hair-cache.js
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {createCharacter,root,THREE as T} from './character-runtime.mjs';
const baselineFile=process.argv[2];if(!baselineFile)throw new Error('Pass the captured pre-optimization secondary module.');
const rider=await createCharacter(),cached=rider.parts.secondary,graft=rider.parts.headGraft,character=rider.character;
rider.setMode('walk');rider.parts.face.setExpression({blink:0,mouthOpen:0,gazeX:0,gazeY:0});rider.updateWalk({speed:0,cameraDistance:.7,windSpeed:0},0,0);
const baselineMeshes=cached.records.map(record=>{const source=record.mesh,mesh=new T.SkinnedMesh(record.originalGeometry,source.material);mesh.name=source.name+' · baseline';mesh.position.copy(source.position);mesh.quaternion.copy(source.quaternion);mesh.scale.copy(source.scale);mesh.userData={...source.userData};source.parent.add(mesh);mesh.bind(source.skeleton,source.bindMatrix.clone());mesh.bindMode=source.bindMode;mesh.visible=source.visible;return mesh;});
character.updateMatrixWorld(true);
const code=fs.readFileSync(baselineFile,'utf8');vm.runInThisContext(code,{filename:'secondary-before-hair-cache.js'});
const baseline=window.createHinakoSecondaryMotion(T,{root:rider.parts.body,actorRoot:character,normalizationRoot:rider.parts.normalizationRoot,meshes:baselineMeshes,bones:rider.parts.bones,height:1.585,normalizeScale:rider.parts.normalizationRoot.scale.x});
cached.reset();baseline.reset();
let maxPositionMetres=0,maxNormalDifference=0,comparedVertices=0;
function compare(){for(let k=0;k<cached.records.length;k++){const a=cached.records[k],b=baseline.records[k],p=a.geometry.attributes.position.array,q=b.geometry.attributes.position.array,n=a.geometry.attributes.normal.array,m=b.geometry.attributes.normal.array,scale=a.mesh.matrixWorld.getMaxScaleOnAxis();for(let i=0;i<p.length;i+=3){const error=Math.hypot(p[i]-q[i],p[i+1]-q[i+1],p[i+2]-q[i+2])*scale;maxPositionMetres=Math.max(maxPositionMetres,error);maxNormalDifference=Math.max(maxNormalDifference,Math.hypot(n[i]-m[i],n[i+1]-m[i+1],n[i+2]-m[i+2]));comparedVertices++;}}}
const state={mode:'walk',speed:0,windSpeed:5.5,windDirection:.9,heading:0,quality:'high',rideBlend:0},timings={baseline:[],cached:[]},windTimings={baseline:[],cached:[]};let time=1.8;
for(let f=0;f<96;f++){time+=1/60;const pair=f%2?[[cached,'cached'],[baseline,'baseline']]:[[baseline,'baseline'],[cached,'cached']];for(const [part,key]of pair){const before=part.metrics.updates,t=performance.now();part.update(1/60,time,state);const ms=performance.now()-t;if(f>=24){timings[key].push(ms);if(part.metrics.updates!==before)windTimings[key].push(ms);}}if(f%17===0||f===95)compare();}
graft.setDetail(6,'high');baselineMeshes[1].visible=false;baselineMeshes[2].visible=true;
for(let f=0;f<18;f++){time+=1/60;cached.update(1/60,time,state);baseline.update(1/60,time,state);}compare();
graft.setDetail(.7,'high');baselineMeshes[1].visible=true;baselineMeshes[2].visible=false;time+=.37;cached.update(0,time,state);baseline.update(0,time,state);compare();
const summary=values=>({frames:values.length,meanMs:values.reduce((s,x)=>s+x,0)/values.length,maxMs:Math.max(...values)}),high={baseline:summary(timings.baseline),cached:summary(timings.cached),windFrames:{baseline:summary(windTimings.baseline),cached:summary(windTimings.cached)}};
const improvement=1-high.cached.meanMs/high.baseline.meanMs,cacheBytes=cached.records.reduce((s,r)=>s+(r.hairPhase?.byteLength||0),0),highSeam=graft.auditSeam('high'),lowSeam=graft.auditSeam('low');
const checks=[{name:'actual vertex displacement agrees with original formula',pass:maxPositionMetres<1e-7,maxPositionMetres},{name:'actual recomputed normals agree',pass:maxNormalDifference<1e-4,maxNormalDifference},{name:'neck remains continuous in both LODs',pass:highSeam.maxError<1e-6&&lowSeam.maxError<1e-6,highSeam,lowSeam},{name:'phase cache applies only to separate heads',pass:!cached.records[0].hairPhase&&!!cached.records[1].hairPhase&&!!cached.records[2].hairPhase}];
const report={allPassed:checks.every(c=>c.pass),checks,high,relativeMeanReduction:improvement,cacheBytes,comparedVertices,sourceHashes:{baseline:createHash('sha256').update(code).digest('hex'),cached:createHash('sha256').update(fs.readFileSync(path.join(root,'src/secondary-motion.js'))).digest('hex')},note:'Paired alternating-order CPU secondary updates of identical actual meshes and shared skeleton. Initial 24 frames excluded. Main pose/face and rendering are outside this measurement; it is not FPS.'};
const output=path.join(root,'validation-v7/wind-cache.json');fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));baseline.dispose();for(const mesh of baselineMeshes)mesh.removeFromParent();rider.dispose();if(!report.allPassed)process.exitCode=1;
