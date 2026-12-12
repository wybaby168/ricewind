// Real production module, skin binding, LOD and detachable-style checks.
import fs from 'node:fs';
import path from 'node:path';
import {THREE as T,createCharacter,root} from './character-runtime.mjs';
import {makeExporter} from './v7-export-utils.mjs';
import {getMaterialShaderSources} from './shader-source-r170.mjs';
const out=path.resolve(process.argv[2]||'/workspace/scratch/2d14e02e29a1/hair-v9/final');fs.mkdirSync(out,{recursive:true});
const rider=await createCharacter();rider.bike.visible=false;const graft=rider.parts.headGraft,modules=graft.hairModules,checks=[];
function check(name,condition,evidence){checks.push({name,pass:!!condition,evidence});if(!condition)throw Error(name);}
check('Production graft owns independent hair modules',!!modules,modules?.metrics.method);
const skinnedShaders=[];
for(const level of modules.levels){
 check(level.lod+' skin and hair keep original triangle partition',level.skinTriangles+level.hairTriangles===level.sourceTriangles,{skin:level.skinTriangles,hair:level.hairTriangles,original:level.sourceTriangles});
 check(level.lod+' skin retains native atlas and isotropic material',!!level.skin.material.map&&!level.skin.material.anisotropy,{map:!!level.skin.material.map,anisotropy:level.skin.material.anisotropy||0});
 for(const mesh of level.modules){
  const name=level.lod+' '+mesh.userData.hinakoHairModule,part=mesh.userData.hinakoHairModule,g=mesh.geometry;
  check(name+' independent geometry and shared skeleton',g!==level.skin.geometry&&mesh.skeleton===level.skin.skeleton,{vertices:g.attributes.position.count,triangles:g.index.count/3});
  if(part!=='clip'&&part!=='scalp'){
   check(name+' hair cannot read face atlas',mesh.material.map===null&&mesh.material.userData.hinakoHair.faceAtlasUsed===false,{uv:'independent strand coordinates',sourceAtlasUsed:false});
   let minSum=1,maxSum=1,wrong=0,pinned=0;const ids=g.attributes.skinIndex,w=g.attributes.skinWeight,tip=g.attributes.hinakoHairTipWeight,head=mesh.skeleton.bones.findIndex(b=>/head$/i.test(b.name));
   for(let i=0;i<ids.count;i++){const sum=w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i);minSum=Math.min(minSum,sum);maxSum=Math.max(maxSum,sum);if(ids.getX(i)!==head||Math.abs(w.getX(i)-1)>1e-7)wrong++;if(tip.getX(i)===0)pinned++;}
   check(name+' follows Head joint and roots stay pinned',wrong===0&&pinned>0&&minSum===1&&maxSum===1,{wrongJointVertices:wrong,pinnedRootVertices:pinned,weightSum:[minSum,maxSum]});
  }
  if(part==='clip'&&level.lod==='high'){
   const c=g.attributes.hinakoCanonical,vertexCount=c.count,lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
   for(let i=0;i<vertexCount;i++)for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],c.getComponent(i,k));hi[k]=Math.max(hi[k],c.getComponent(i,k));}
   check('Near barrette excludes disconnected ear and forelock skin islands',lo[1]>.829&&hi[2]<.040&&vertexCount>=300,{vertices:vertexCount,min:lo,max:hi});
  }
  skinnedShaders.push(getMaterialShaderSources(mesh.material,{object:mesh,name:'v9-'+name}));
 }
}
for(const lod of ['high','low']){
 for(let i=0;i<42;i++)rider.updateWalk({speed:0,heading:0,windSpeed:0,windDirection:0,cameraDistance:lod==='high'?2:9},1/60,i/60);
 rider.parts.face?.setExpression?.({blink:0,gazeX:0,gazeY:0,mouthOpen:0});
 check(lod+' only one complete hair LOD visible',modules.levels.every(l=>l.modules.every(m=>m.visible===(l.lod===lod))),{active:graft.metrics.activeLod});
 check(lod+' head/neck boundary stays closed',graft.auditSeam(lod).maxError<1e-7,graft.auditSeam(lod));
 const directory=path.join(out,lod),data=await makeExporter(directory).exportScene(rider.group,{lod,headFocus:rider.getHeadPosition(new T.Vector3()).add(new T.Vector3(0,.030,.012)).toArray(),hairFinish:modules.metrics});
 const byName=new Map();rider.group.traverseVisible(m=>{if(m.isMesh)for(const mat of Array.isArray(m.material)?m.material:[m.material])byName.set(mat.name,{material:mat,mesh:m});});
 for(const mat of data.materials){const src=byName.get(mat.name);mat.softwareShader=getMaterialShaderSources(src.material,{object:{geometry:src.mesh.geometry},name:mat.name,shadowMapEnabled:false,fog:false,useFog:false});}
 fs.writeFileSync(path.join(directory,'standing.json'),JSON.stringify(data));
}
for(let i=0;i<42;i++)rider.updateWalk({speed:0,heading:0,windSpeed:0,cameraDistance:2},1/60,i/60);rider.parts.face?.setExpression?.({blink:0,gazeX:0,gazeY:0,mouthOpen:0});graft.setDetail(2,'high');rider.parts.face?.setDetail?.(2,'high');for(const part of modules.metrics.modules)if(part!=='scalp')modules.setModuleVisible(part,false);
check('Hair modules detach without hiding face or scalp',modules.meshes.every(m=>m.visible===(m.userData.hinakoHeadLod==='high'&&m.userData.hinakoHairModule==='scalp'))&&graft.root.visible,{visibleModules:modules.meshes.filter(m=>m.visible).map(m=>m.name)});
const baldDir=path.join(out,'under-scalp'),bald=await makeExporter(baldDir).exportScene(rider.group,{lod:'under-scalp',headFocus:rider.getHeadPosition(new T.Vector3()).add(new T.Vector3(0,.030,.012)).toArray()});const bm=new Map();rider.group.traverseVisible(m=>{if(m.isMesh)for(const mat of Array.isArray(m.material)?m.material:[m.material])bm.set(mat.name,{material:mat,mesh:m});});for(const mat of bald.materials){const src=bm.get(mat.name);mat.softwareShader=getMaterialShaderSources(src.material,{object:{geometry:src.mesh.geometry},name:mat.name,shadowMapEnabled:false,fog:false,useFog:false});}fs.writeFileSync(path.join(baldDir,'standing.json'),JSON.stringify(bald));
const report={kind:'Production independent hairstyle and scalp checks; visual inspection still required',checks,metrics:modules.metrics};fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));fs.writeFileSync(path.join(out,'skinned-shaders.json'),JSON.stringify(skinnedShaders));console.log(JSON.stringify({passed:checks.length,metrics:modules.metrics}));rider.dispose();
