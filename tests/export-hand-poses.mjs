// Export evaluated production skinned geometry for independent CPU pose inspection.
// This is not a screenshot of the WebGL renderer.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {THREE as T,createCharacter,root} from './character-runtime.mjs';

const out=process.argv[2]||path.join(root,'validation-v5/poses');
fs.mkdirSync(out,{recursive:true});
const sourceSHA=Object.fromEntries(['src/meshy-character.js','src/rider.js','src/secondary-motion.js','src/meshy-appearance.js','src/assets/hinako-game.glb','src/assets/hinako-tone.jpg'].map(name=>[name,createHash('sha256').update(fs.readFileSync(path.join(root,name))).digest('hex')]));
const cases=[{name:'left-hand',side:1,mode:'ride',phase:0,steer:0,view:'front'},{name:'right-hand',side:-1,mode:'ride',phase:0,steer:0,view:'front'}];
function exportMesh(mesh,index){
 const g=mesh.geometry,p=g.attributes.position,n=g.attributes.normal,uv=g.attributes.uv;
 const positions=new Float32Array(p.count*3),normals=new Float32Array(p.count*3),skin=new T.Matrix4(),bone=new T.Matrix4(),nm=new T.Matrix3();
 const v=new T.Vector3(),normal=new T.Vector3();
 if(mesh.isSkinnedMesh)mesh.skeleton.update();
 for(let i=0;i<p.count;i++){
  mesh.getVertexPosition(i,v);v.applyMatrix4(mesh.matrixWorld);v.toArray(positions,i*3);
  if(n){normal.fromBufferAttribute(n,i);if(mesh.isSkinnedMesh){skin.elements.fill(0);const ids=g.attributes.skinIndex,weights=g.attributes.skinWeight;for(let j=0;j<4;j++){const w=weights.getComponent(i,j);if(!w)continue;bone.fromArray(mesh.skeleton.boneMatrices,ids.getComponent(i,j)*16);for(let k=0;k<16;k++)skin.elements[k]+=bone.elements[k]*w;}skin.premultiply(mesh.bindMatrixInverse).multiply(mesh.bindMatrix);normal.applyMatrix3(nm.setFromMatrix4(skin));}normal.applyMatrix3(nm.getNormalMatrix(mesh.matrixWorld)).normalize();normal.toArray(normals,i*3);}
 }
 const material=Array.isArray(mesh.material)?mesh.material[0]:mesh.material;
 return{name:mesh.name||'mesh-'+index,character:!!mesh.isSkinnedMesh,positions:Array.from(positions),normals:Array.from(normals),uv:uv?Array.from(uv.array):null,indices:g.index?Array.from(g.index.array):Array.from({length:p.count},(_,i)=>i),blend:g.attributes.hinakoFaceBlend?Array.from(g.attributes.hinakoFaceBlend.array):null,material:{color:material.color?.toArray()||[.6,.6,.6],roughness:material.roughness??.7,metalness:material.metalness??0,opacity:material.opacity??1}};
}
for(const c of cases){
 const rider=await createCharacter();
 if(c.mode==='walk')rider.bike.visible=false;
 for(let f=0;f<120;f++){
  const dt=1/60,time=f*dt,state={speed:c.speed??4,pedalAngle:c.phase??0,wheelSpin:0,steer:c.steer??0,pedaling:c.mode==='ride',heading:0,windSpeed:c.windSpeed??2.4,windDirection:.8,quality:'high',gesture:c.gesture||''};
  if(c.mode==='ride')rider.update(state,dt,time);else{rider.character.position.z=(c.speed||0)*time;rider.updateWalk(state,dt,time);}
 }
 // Recenter only the presentation, after production animation has evaluated travel.
 const z=rider.character.position.z;rider.group.position.z=-z;rider.group.updateMatrixWorld(true);
 const meshes=[];rider.group.traverseVisible(m=>{if(m.isMesh)meshes.push(exportMesh(m,meshes.length));});
 const report={case:c,coordinateSystem:'Three.js Y up, +Z character front',source:'evaluated production meshes after skinning and secondary motion',sourceSHA,meshes,diagnostics:rider.getDiagnostics?.()};
 fs.writeFileSync(path.join(out,c.name+'.json'),JSON.stringify(report));
 console.log(JSON.stringify({pose:c.name,meshes:meshes.length,triangles:meshes.reduce((n,m)=>n+m.indices.length/3,0),diagnostics:report.diagnostics}));
 rider.dispose?.();
}
