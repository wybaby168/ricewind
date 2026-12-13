/** Offline wig fitting and clearance bake; the browser loads the baked parts. */
import fs from 'node:fs';import path from 'node:path';import vm from 'node:vm';import crypto from 'node:crypto';
import {THREE as T,loadGLTF,root} from '../tests/character-runtime.mjs';
/** Conservative geometry finish for the existing independently generated wig.
 * Removes only tiny, thin disconnected shards; gives broad fringe sheets a
 * continuous sub-millimetre-to-millimetre groom relief. The full collision bake
 * below still runs against the supplied final head, including its root cap.
 */
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t);};
function groomRelief(x,y,z){
 const angle=Math.atan2(x,z+.025),front=smooth(.025,.065,z),height=smooth(.800,.835,y)*(1-smooth(.922,.952,y));
 const layer=.5+.5*Math.sin(angle*18+Math.sin((y-.80)*15)*.65);
 // The relief is outward only. It does not drag roots through the skull or
 // shorten the native asymmetric fringe and side-lock silhouette.
 return .00115*front*height*(.18+.82*layer);
}
function refineGeneratedWig(asset,fit){
 const sourceRoot=asset.scene;sourceRoot.updateWorldMatrix(true,true);const parts=[];sourceRoot.traverse(m=>{if(m.isMesh)parts.push(m);});
 const inverse=sourceRoot.matrixWorld.clone().invert(),bounds=new T.Box3(),point=new T.Vector3();
 for(const m of parts){const matrix=inverse.clone().multiply(m.matrixWorld);for(let i=0;i<m.geometry.attributes.position.count;i++)bounds.expandByPoint(point.fromBufferAttribute(m.geometry.attributes.position,i).applyMatrix4(matrix));}
 const centre=bounds.getCenter(new T.Vector3()),size=bounds.getSize(new T.Vector3()),scale=fit.scale??((fit.targetWidth??.245)/size.x),scales=Array.isArray(scale)?new T.Vector3(...scale):new T.Vector3(scale,scale,scale);
 const rotation=new T.Quaternion().setFromEuler(new T.Euler(...(fit.rotation||[0,0,0]))),translation=new T.Vector3(...(fit.position||[-centre.x*scales.x,(fit.targetTop??.959)-bounds.max.y*scales.y,-.026-centre.z*scales.z]));
 const sourceFit=fit.matrix?new T.Matrix4().fromArray(fit.matrix):new T.Matrix4().compose(translation,rotation,scales);
 const positions=[],indices=[];
 for(const m of parts){const matrix=sourceFit.clone().multiply(inverse).multiply(m.matrixWorld),g=m.geometry,p=g.attributes.position,base=positions.length/3;for(let i=0;i<p.count;i++){point.fromBufferAttribute(p,i).applyMatrix4(matrix);positions.push(...point.toArray());}for(let i=0;i<(g.index?.count||p.count);i++)indices.push(base+(g.index?g.index.getX(i):i));}
 const parent=Array.from({length:positions.length/3},(_,i)=>i),find=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;};
 for(let k=0;k<indices.length;k+=3){const a=find(indices[k]);parent[find(indices[k+1])]=a;parent[find(indices[k+2])]=a;}
 const components=new Map(),triangle=new T.Triangle();
 for(let k=0;k<indices.length;k+=3){const id=find(indices[k]);if(!components.has(id))components.set(id,{faces:[],vertices:new Set(),area:0});const c=components.get(id),ids=indices.slice(k,k+3);c.faces.push(k);for(const i of ids)c.vertices.add(i);triangle.set(...ids.map(i=>new T.Vector3().fromArray(positions,i*3)));c.area+=triangle.getArea();}
 const remove=new Set(),removed=[];
 for(const [id,c]of components){const b=new T.Box3();for(const i of c.vertices)b.expandByPoint(new T.Vector3().fromArray(positions,i*3));const extent=b.getSize(new T.Vector3()).length(),width=c.area/Math.max(extent,1e-9);if(c.area<.000024&&extent<.035&&width<.0011){for(const k of c.faces)remove.add(k);removed.push({component:id,triangles:c.faces.length,lengthCanonical:extent,areaCanonical:c.area,meanWidthCanonical:width});}}
 const clean=[];for(let k=0;k<indices.length;k+=3)if(!remove.has(k))clean.push(indices[k],indices[k+1],indices[k+2]);
 const used=[...new Set(clean)],remap=new Map(used.map((id,i)=>[id,i])),output=new Float32Array(used.length*3);let maximumRelief=0,reliefVertices=0;
 for(let k=0;k<used.length;k++){const i=used[k],x=positions[i*3],y=positions[i*3+1],z=positions[i*3+2],relief=groomRelief(x,y,z),direction=new T.Vector3(x,Math.max(0,y-.88)*.8,z+.025).normalize();maximumRelief=Math.max(maximumRelief,relief);if(relief>.00001)reliefVertices++;output.set([x+direction.x*relief,y+direction.y*relief,z+direction.z*relief],k*3);}
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.BufferAttribute(output,3));geometry.setIndex(clean.map(i=>remap.get(i)));geometry.computeVertexNormals();
 for(const m of parts)m.removeFromParent();const refined=new T.Mesh(geometry,parts[0].material);refined.name='Hinako_Independent_Bob_Refined';sourceRoot.add(refined);sourceRoot.position.set(0,0,0);sourceRoot.quaternion.identity();sourceRoot.scale.set(1,1,1);sourceRoot.updateMatrixWorld(true);
 return{sourceComponents:components.size,retainedComponents:components.size-removed.length,removedComponents:removed.length,removedTriangles:remove.size,removed,sourceTriangles:indices.length/3,retainedTriangles:clean.length/3,sourceFit:sourceFit.toArray(),maximumReliefCanonical:maximumRelief,reliefVertices,method:'remove tiny isolated shards, preserve native locks and add continuous outward groom relief to broad fringe'};
}
function finishBakedGroom(built){
 const reports=[],p=new T.Vector3(),n=new T.Vector3(),tangent=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),cross=new T.Vector3(),average=new T.Vector3(),flow=new T.Vector3();
 for(const mesh of built.meshes){const g=mesh.geometry,positions=g.attributes.position,normals=g.attributes.normal,fibre=g.attributes.hinakoHairData,isRoot=mesh.userData.hinakoHairModule==='roots';let adjusted=0,maxNormalAngle=0,windingCorrections=0;
  if(!isRoot)for(let i=0;i<positions.count;i++){p.fromBufferAttribute(positions,i);const angle=Math.atan2(p.x,p.z+.025),radius=Math.hypot(p.x,p.z+.025),window=smooth(.025,.065,p.z)*smooth(.800,.835,p.y)*(1-smooth(.922,.952,p.y));if(window<1e-5)continue;const derivative=.00115*.82*.5*18*Math.cos(angle*18+Math.sin((p.y-.80)*15)*.65)*window;n.fromBufferAttribute(normals,i);const old=n.clone();tangent.set(Math.cos(angle),0,-Math.sin(angle));n.addScaledVector(tangent,-derivative/Math.max(.045,radius)*.65).normalize();maxNormalAngle=Math.max(maxNormalAngle,old.angleTo(n));normals.setXYZ(i,n.x,n.y,n.z);flow.set(fibre.getY(i),fibre.getZ(i),fibre.getW(i)).addScaledVector(n,-n.dot(flow)).normalize();fibre.setY(i,flow.x);fibre.setZ(i,flow.y);fibre.setW(i,flow.z);adjusted++;}
  // A face and its authored normals must agree even though both sides use the
  // continuous groom normal field at render time. Leave the head untouched.
  for(let k=0;k<g.index.count;k+=3){const ia=g.index.getX(k),ib=g.index.getX(k+1),ic=g.index.getX(k+2);a.fromBufferAttribute(positions,ia);b.fromBufferAttribute(positions,ib);c.fromBufferAttribute(positions,ic);cross.crossVectors(b.sub(a),c.sub(a));average.fromBufferAttribute(normals,ia).add(n.fromBufferAttribute(normals,ib)).add(n.fromBufferAttribute(normals,ic));if(cross.dot(average)<0){g.index.setX(k+1,ic);g.index.setX(k+2,ib);windingCorrections++;}}
  reports.push({lod:mesh.userData.hinakoHeadLod,module:mesh.userData.hinakoHairModule,adjustedNormalVertices:adjusted,maximumNormalChangeDegrees:maxNormalAngle*180/Math.PI,windingCorrections});
 }
 return{method:'low-amplitude relief-aware volume normals; face winding agrees with normal field',modules:reports};
}

const headPath=path.resolve(process.argv[2]||path.join(root,'src/assets/hinako-head-v13.glb'));
const output=path.resolve(process.argv[3]||path.join(root,'src/assets/hinako-bob-v13.glb'));
const rawPath=path.join(root,'src/assets/hinako-bob-clean-v10.glb');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
for(const name of ['hair-material.js','hair-modules.js'])vm.runInThisContext(fs.readFileSync(path.join(root,'src',name),'utf8'),{filename:name});
const [head,hair]=await Promise.all([loadGLTF(headPath),loadGLTF(rawPath)]),group=new T.Group(),joint=new T.Bone();joint.name='Head';group.add(joint);const skeleton=new T.Skeleton([joint]),heads=[];head.scene.updateMatrixWorld(true);
for(const lod of ['high','low']){const source=[];head.scene.traverse(m=>{if(m.isMesh&&m.name.toLowerCase().endsWith('head_'+lod))source.push(m);});if(source.length!==1)throw new Error('Expected Head_'+lod+' in canonical clean-head asset');const s=source[0],g=s.geometry.clone();g.applyMatrix4(s.matrixWorld);g.setAttribute('hinakoCanonical',g.attributes.position.clone());const ids=new Uint16Array(g.attributes.position.count*4),weights=new Float32Array(ids.length);for(let i=0;i<weights.length;i+=4)weights[i]=1;g.setAttribute('skinIndex',new T.BufferAttribute(ids,4));g.setAttribute('skinWeight',new T.BufferAttribute(weights,4));const m=new T.SkinnedMesh(g,s.material);m.userData.hinakoHeadLod=lod;group.add(m);m.bind(skeleton);heads.push(m);}
const defaultFit={targetWidth:.245,targetTop:.959,clearance:.0035,lowGrid:.0047,scalpCentre:[0,.837,-.025]},fitPath=path.join(root,'src/assets/hinako-bob-fit-v10.json'),fit=fs.existsSync(fitPath)?JSON.parse(fs.readFileSync(fitPath,'utf8')):defaultFit;
const grooming=refineGeneratedWig(hair,fit);
const built=window.buildHinakoHairModules(T,{meshes:heads,hairAsset:hair,hairFit:{...fit,matrix:new T.Matrix4().toArray()},canonicalToMesh:new T.Matrix4()});
const finish=finishBakedGroom(built);
built.metrics.version=13;built.metrics.groomRefinement={...grooming,finish};
for(const level of built.metrics.levels){const c=level.collision;for(const [label,part]of [['strands',c],['hair roots',c.rootCap]])if(part.restIntersectingTriangles!==0||part.minimumTriangleClearanceCanonical<.001||part.minimumVertexClearanceCanonical<.001)throw new Error(`${level.lod} ${label} failed measured clearance: ${JSON.stringify(part)}`);if(c.maximumCorrectionCanonical>.045)throw new Error(level.lod+' fitting moved a lock too far from its generated silhouette.');}
const doc={asset:{version:'2.0',generator:'Ricewind V13 refined independent Meshy bob'},scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],materials:[{name:'Hinako_Independent_Chestnut_Bob',doubleSided:true,pbrMetallicRoughness:{baseColorFactor:[.0356,.016,.009,1],metallicFactor:0,roughnessFactor:.64}}],buffers:[],bufferViews:[],accessors:[],extras:{hinakoPreparedWig:{version:13,metrics:built.metrics,fit,headSHA256:sha(fs.readFileSync(headPath)),sourceSHA256:sha(fs.readFileSync(rawPath)),sourceTask:'01a26899-5696-71b4-8e85-4cca5de67868',runtime:'Canonical geometry, root/tip weights and exact-head clearance were baked offline. Attach each module to the production Head joint.'}}};
const chunks=[];let bytes=0;
function addView(array,target=34962){const data=Buffer.from(array.buffer,array.byteOffset,array.byteLength),pad=(4-bytes%4)%4;if(pad){chunks.push(Buffer.alloc(pad));bytes+=pad;}const id=doc.bufferViews.length;doc.bufferViews.push({buffer:0,byteOffset:bytes,byteLength:data.length,target});chunks.push(data);bytes+=data.length;return id;}
function accessor(array,size,target=34962,bounds=false){const a={bufferView:addView(array,target),componentType:array instanceof Float32Array?5126:array instanceof Uint16Array?5123:5125,count:array.length/size,type:{1:'SCALAR',2:'VEC2',3:'VEC3',4:'VEC4'}[size]};if(bounds){a.min=Array(size).fill(Infinity);a.max=Array(size).fill(-Infinity);for(let i=0;i<array.length;i++){a.min[i%size]=Math.min(a.min[i%size],array[i]);a.max[i%size]=Math.max(a.max[i%size],array[i]);}}const id=doc.accessors.length;doc.accessors.push(a);return id;}
const aliases={position:'POSITION',normal:'NORMAL',uv:'TEXCOORD_0',hinakoCanonical:'_HINAKO_CANONICAL',hinakoHairRootWeight:'_HINAKO_HAIR_ROOT',hinakoHairTipWeight:'_HINAKO_HAIR_TIP',hinakoHairCollisionBudget:'_HINAKO_HAIR_BUDGET',hinakoHairRestClearance:'_HINAKO_HAIR_CLEARANCE',hinakoHairData:'_HINAKO_HAIR_DATA'},parts=[];
for(const mesh of built.meshes){const g=mesh.geometry,attributes={};for(const [from,to]of Object.entries(aliases)){const a=g.attributes[from];attributes[to]=accessor(new Float32Array(a.array),a.itemSize,34962,from==='position');}const indices=new(g.attributes.position.count<65536?Uint16Array:Uint32Array)(g.index.array),meshIndex=doc.meshes.length,lod=mesh.userData.hinakoHeadLod,part=mesh.userData.hinakoHairModule,name='Hair_'+lod+'_'+part;doc.meshes.push({name,primitives:[{attributes,indices:accessor(indices,1,34963),material:0}]});const node=doc.nodes.length;doc.nodes.push({name,mesh:meshIndex,extras:{hinakoHeadLod:lod,hinakoHairModule:part}});doc.scenes[0].nodes.push(node);parts.push({name,lod,part,vertices:g.attributes.position.count,triangles:g.index.count/3});}
const pad=(4-bytes%4)%4;if(pad){chunks.push(Buffer.alloc(pad));bytes+=pad;}doc.buffers.push({byteLength:bytes});let j=Buffer.from(JSON.stringify(doc));j=Buffer.concat([j,Buffer.alloc((4-j.length%4)%4,32)]);const bin=Buffer.concat(chunks),header=Buffer.alloc(28);header.writeUInt32LE(0x46546c67,0);header.writeUInt32LE(2,4);header.writeUInt32LE(28+j.length+bin.length,8);header.writeUInt32LE(j.length,12);header.writeUInt32LE(0x4e4f534a,16);header.writeUInt32LE(bin.length,20);header.writeUInt32LE(0x004e4942,24);const file=Buffer.concat([header.subarray(0,20),j,header.subarray(20),bin]);fs.writeFileSync(output,file);
const parsed=await loadGLTF(output);if(!parsed.userData.hinakoPreparedWig)throw new Error('GLB lost its preprocessed identity');let count=0;parsed.scene.traverse(m=>{if(m.isMesh)count++;});if(count!==10)throw new Error('Incomplete prepared wig modules');
const report={version:13,sourceHead:path.relative(root,headPath),headSHA256:sha(fs.readFileSync(headPath)),sourceWig:path.relative(root,rawPath),sourceWigSHA256:sha(fs.readFileSync(rawPath)),file:path.relative(root,output),bytes:file.length,sha256:sha(file),parts,grooming,finish,metrics:built.metrics,preprocessed:true,runtimeCollisionQueries:0,checks:[{name:'all ten separate near/far hair modules survive GLB round trip',passed:count===10},{name:'preprocessed identity and head dependency survive GLB round trip',passed:parsed.userData.hinakoPreparedWig.headSHA256===sha(fs.readFileSync(headPath))}]};fs.mkdirSync(path.join(root,'validation-v13/hair'),{recursive:true});fs.writeFileSync(path.join(root,'validation-v13/hair/hair-bake.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
