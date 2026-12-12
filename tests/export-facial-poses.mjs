// Actual evaluated geometry for front/three-quarter facial expression review, not a browser screenshot.
import fs from 'node:fs';
import path from 'node:path';
import {THREE as T,createCharacter,root} from './character-runtime.mjs';
const out=process.argv[2]||path.join(root,'validation-v6/face-poses');fs.mkdirSync(out,{recursive:true});
const cases=[
 {name:'face-neutral',view:'front',expression:{blink:0,gazeX:0,gazeY:0,mouthOpen:0,smile:.15}},
 {name:'face-blink',view:'threequarter',expression:{blink:1,gazeX:0,gazeY:0,mouthOpen:0,smile:.15}},
 {name:'face-greeting',view:'front',expression:{blink:0,gazeX:.12,gazeY:.03,mouthOpen:.60,smile:.5}},
 {name:'face-profile',view:'side',expression:{blink:0,gazeX:0,gazeY:0,mouthOpen:.18,smile:.1}}
];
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
 return{name:mesh.name||'mesh-'+index,character:!!material.map,faceTexture:!!material.userData.hinakoFacialTexture,vertexColors:g.attributes.color?Array.from(g.attributes.color.array):null,positions:Array.from(positions),normals:Array.from(normals),uv:uv?Array.from(uv.array):null,indices:g.index?Array.from(g.index.array):Array.from({length:p.count},(_,i)=>i),blend:g.attributes.hinakoFaceBlend?Array.from(g.attributes.hinakoFaceBlend.array):null,material:{color:material.color?.toArray()||[.6,.6,.6],roughness:material.roughness??.7,metalness:material.metalness??0,side:material.side,clearcoat:material.clearcoat??0,specularIntensity:material.specularIntensity??1,opacity:material.opacity??1}};
}
for(const c of cases){
 const rider=await createCharacter();rider.bike.visible=false;rider.parts.face.setExpression(c.expression);
 for(let i=0;i<100;i++)rider.updateWalk({speed:0,heading:0,windSpeed:0,windDirection:0},1/60,i/60);
 rider.group.updateMatrixWorld(true);const meshes=[];rider.group.traverseVisible(m=>{if(m.isMesh)meshes.push(exportMesh(m,meshes.length));});
 const focus=rider.parts.face.root.localToWorld(new T.Vector3(0,.785,.025));
 fs.writeFileSync(path.join(out,c.name+'.json'),JSON.stringify({case:{...c,mode:'walk'},faceFocus:focus.toArray(),source:'Production geometry and materials, after animation and articulation',meshes,diagnostics:rider.getDiagnostics()}));console.log(JSON.stringify({name:c.name,face:rider.parts.face.metrics,focus:focus.toArray()}));rider.dispose();
}
