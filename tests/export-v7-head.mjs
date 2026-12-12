// Usage: node tests/export-v7-head.mjs --asset src/assets/hinako-head.glb --out validation-v7/head-raw
//        node tests/export-v7-head.mjs --character --pose standing --out validation-v7/head-integrated
//        node tests/export-v7-head.mjs --character --pose hair-tuck --duration 20.65 --out ...
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {THREE as T,loadGLTF,createCharacter,root} from './character-runtime.mjs';
import {makeExporter} from './v7-export-utils.mjs';
const argv=process.argv.slice(2),value=(key,fallback)=>{const i=argv.indexOf(key);return i<0?fallback:argv[i+1];};
const character=argv.includes('--character'),out=path.resolve(value('--out',path.join(root,'validation-v7/head-export'))),pose=value('--pose','standing'),duration=Number(value('--duration',pose==='hair-tuck'?20.65:2));
fs.mkdirSync(out,{recursive:true});let scene,rider,asset=path.resolve(value('--asset',path.join(root,'src/assets/hinako-head.glb')));
if(character){
 rider=await createCharacter();scene=rider.group;rider.bike.visible=pose.startsWith('ride');const expression=value('--expression',null);if(expression&&rider.parts.face?.setExpression)rider.parts.face.setExpression(JSON.parse(expression));
 const speed=pose.startsWith('walk')?1.2:pose.startsWith('run')?2.65:pose.startsWith('ride')?4:0;
 for(let f=0;f<Math.ceil(duration*60);f++){const dt=1/60,time=f*dt,state={speed,heading:0,pedalAngle:Number(value('--phase','.35')),wheelSpin:0,steer:Number(value('--steer','0')),pedaling:pose.startsWith('ride'),windSpeed:0,windDirection:0,gesture:pose==='greeting'?'greet':pose==='drink'?'drink':''};if(pose.startsWith('ride'))rider.update(state,dt,time);else{rider.character.position.z=speed*time;rider.updateWalk(state,dt,time);}}
 rider.group.position.z=-rider.character.position.z;scene.updateMatrixWorld(true);asset=path.join(root,'src/assets/hinako-game.glb');
}else{scene=(await loadGLTF(asset)).scene;scene.updateMatrixWorld(true);}
const box=new T.Box3(),point=new T.Vector3();scene.traverseVisible(m=>{if(!m.isMesh)return;const g=m.geometry,ids=g.index?new Set(g.index.array):Array.from({length:g.attributes.position.count},(_,i)=>i);if(m.isSkinnedMesh)m.skeleton.update();for(const id of ids){m.getVertexPosition(id,point);box.expandByPoint(point.applyMatrix4(m.matrixWorld));}});const headFocus=character?rider.getHeadPosition(new T.Vector3()).add(new T.Vector3(0,.030,.012)):box.getCenter(new T.Vector3());
const report=await makeExporter(out).exportScene(scene,{name:pose,kind:character?'character':'head-asset',asset,assetSHA256:createHash('sha256').update(fs.readFileSync(asset)).digest('hex'),bounds:{min:box.min.toArray(),max:box.max.toArray()},headFocus:headFocus.toArray(),diagnostics:rider?.getDiagnostics()});
const target=path.join(out,pose+'.json');fs.writeFileSync(target,JSON.stringify(report));console.log(JSON.stringify({output:target,kind:report.kind,meshes:report.meshes.length,materials:report.materials.length,triangles:report.meshes.reduce((s,m)=>s+m.indices.length/3,0),bounds:report.bounds,headFocus:report.headFocus}));rider?.dispose();
