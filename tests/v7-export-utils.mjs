// Export evaluated Three meshes and each material's own image maps for CPU review.
// The output deliberately does not claim to be a WebGL screenshot.
import fs from 'node:fs';
import path from 'node:path';
import {THREE as T,createCanvas,loadImage,root} from './character-runtime.mjs';

export function makeExporter(directory){
 fs.mkdirSync(path.join(directory,'textures'),{recursive:true});
 const textureFiles=new Map(),materialIds=new Map(),materials=[];
 function exportTexture(texture){
  if(!texture?.image)return null;
  if(!textureFiles.has(texture.uuid)){
   const source=texture.image,width=source.width,height=source.height;
   if(!width||!height)throw new Error('Texture has no readable dimensions: '+texture.name);
   const canvas=createCanvas(width,height),ctx=canvas.getContext('2d');
   if(source.data){
    const frame=ctx.createImageData(width,height),channels=source.data.length/(width*height),float=source.data instanceof Float32Array;
    for(let p=0;p<width*height;p++)for(let c=0;c<4;c++)frame.data[p*4+c]=c<channels?Math.max(0,Math.min(255,source.data[p*channels+c]*(float?255:1))):c===3?255:0;
    ctx.putImageData(frame,0,0);
   }else ctx.drawImage(source,0,0);
   const name='textures/map-'+textureFiles.size+'.png';fs.writeFileSync(path.join(directory,name),canvas.toBuffer('image/png'));textureFiles.set(texture.uuid,name);
  }
  texture.updateMatrix();
  return{file:textureFiles.get(texture.uuid),width:texture.image.width,height:texture.image.height,colorSpace:texture.colorSpace,flipY:texture.flipY,channel:texture.channel,matrix:texture.matrix.toArray(),wrapS:texture.wrapS,wrapT:texture.wrapT};
 }
 function exportMaterial(m){
  if(materialIds.has(m.uuid))return materialIds.get(m.uuid);
  const id=materials.length;materialIds.set(m.uuid,id);
  const maps={};for(const name of['map','normalMap','roughnessMap','metalnessMap','emissiveMap','alphaMap','aoMap'])if(m[name])maps[name]=exportTexture(m[name]);if(m.userData.hinakoNeckBodyMap)maps.hinakoNeckBodyMap=exportTexture(m.userData.hinakoNeckBodyMap);
  materials.push({name:m.name,type:m.type,color:m.color?.toArray()||[1,1,1],emissive:m.emissive?.toArray()||[0,0,0],emissiveIntensity:m.emissiveIntensity??1,roughness:m.roughness??.7,metalness:m.metalness??0,side:m.side,opacity:m.opacity??1,transparent:m.transparent,depthWrite:m.depthWrite!==false,alphaTest:m.alphaTest||0,clearcoat:m.clearcoat||0,clearcoatRoughness:m.clearcoatRoughness||0,ior:m.ior||1.5,specularIntensity:m.specularIntensity??1,specularColor:m.specularColor?.toArray()||[1,1,1],anisotropy:m.anisotropy||0,anisotropyRotation:m.anisotropyRotation||0,vertexColors:m.vertexColors,normalScale:m.normalScale?.toArray()||[1,1],hairFinish:m.userData.hinakoHair||null,maps});
  return id;
 }
 function exportMesh(mesh){
  const g=mesh.geometry,p=g.attributes.position,n=g.attributes.normal,positions=new Float32Array(p.count*3),normals=n?new Float32Array(p.count*3):null,hair=g.attributes.hinakoHairData,hairMask=hair?new Float32Array(p.count):null,hairFlow=hair?new Float32Array(p.count*3):null;
  const skin=new T.Matrix4(),bone=new T.Matrix4(),nm=new T.Matrix3(),worldNormal=new T.Matrix3().getNormalMatrix(mesh.matrixWorld),v=new T.Vector3(),normal=new T.Vector3(),morphNormal=new T.Vector3();
  if(mesh.isSkinnedMesh)mesh.skeleton.update();
  for(let i=0;i<p.count;i++){
   mesh.getVertexPosition(i,v);v.applyMatrix4(mesh.matrixWorld);v.toArray(positions,i*3);
   if(!n)continue;normal.fromBufferAttribute(n,i);
   if(g.morphAttributes.normal&&mesh.morphTargetInfluences)for(let k=0;k<mesh.morphTargetInfluences.length;k++){const w=mesh.morphTargetInfluences[k];if(!w)continue;morphNormal.fromBufferAttribute(g.morphAttributes.normal[k],i);if(!g.morphTargetsRelative)morphNormal.sub(new T.Vector3().fromBufferAttribute(n,i));normal.addScaledVector(morphNormal,w);}
   if(mesh.isSkinnedMesh){skin.elements.fill(0);const ids=g.attributes.skinIndex,weights=g.attributes.skinWeight;for(let j=0;j<4;j++){const w=weights.getComponent(i,j);if(!w)continue;bone.fromArray(mesh.skeleton.boneMatrices,ids.getComponent(i,j)*16);for(let k=0;k<16;k++)skin.elements[k]+=bone.elements[k]*w;}skin.premultiply(mesh.bindMatrixInverse).multiply(mesh.bindMatrix);normal.applyMatrix3(nm.setFromMatrix4(skin));}
   normal.applyMatrix3(worldNormal).normalize().toArray(normals,i*3);
   if(hair){hairMask[i]=hair.getX(i);v.set(hair.getY(i),hair.getZ(i),hair.getW(i));if(mesh.isSkinnedMesh)v.applyMatrix3(nm.setFromMatrix4(skin));v.transformDirection(mesh.matrixWorld).toArray(hairFlow,i*3);}
  }
  const mats=Array.isArray(mesh.material)?mesh.material:[mesh.material],uvs={},extraAttributes={};for(const name of['uv','uv1','uv2','uv3'])if(g.attributes[name])uvs[name]=Array.from(g.attributes[name].array);
  for(const[name,attribute]of Object.entries(g.attributes))if(/^hinako/.test(name)&&!['hinakoHairData','hinakoNeckColor','hinakoNeckBlend','hinakoNeckUV','hinakoFaceBlend','hinakoHairClip'].includes(name))extraAttributes[name]={itemSize:attribute.itemSize,values:Array.from(attribute.array)};
  return{name:mesh.name,type:mesh.type,frontFaceCW:mesh.matrixWorld.determinant()<0,positions:Array.from(positions),normals:normals?Array.from(normals):null,uvs,extraAttributes,indices:g.index?Array.from(g.index.array):Array.from({length:p.count},(_,i)=>i),groups:g.groups.length?g.groups.map(v=>({...v})):[{start:0,count:g.index?.count||p.count,materialIndex:0}],materials:mats.map(exportMaterial),vertexColors:g.attributes.color?{itemSize:g.attributes.color.itemSize,values:Array.from(g.attributes.color.array)}:null,faceBlend:g.attributes.hinakoFaceBlend?Array.from(g.attributes.hinakoFaceBlend.array):null,neckBlend:g.attributes.hinakoNeckBlend?Array.from(g.attributes.hinakoNeckBlend.array):null,neckUV:g.attributes.hinakoNeckUV?Array.from(g.attributes.hinakoNeckUV.array):null,neckColor:g.attributes.hinakoNeckColor?Array.from(g.attributes.hinakoNeckColor.array):null,hairMask:hairMask?Array.from(hairMask):null,hairFlow:hairFlow?Array.from(hairFlow):null,hairClip:g.attributes.hinakoHairClip?Array.from(g.attributes.hinakoHairClip.array):null,visible:mesh.visible};
 }
 async function exportScene(scene,meta={}){
  scene.updateWorldMatrix(true,true);const meshes=[];scene.traverseVisible(m=>{if(m.isMesh)meshes.push(exportMesh(m));});
  let toneMap=null;
  if(meshes.some(m=>m.faceBlend)){const tone=new T.Texture(await loadImage(path.join(root,'src/assets/hinako-tone.jpg')));tone.flipY=false;tone.colorSpace=T.SRGBColorSpace;toneMap=exportTexture(tone);tone.dispose();}
  return{source:'Actual evaluated production geometry with original per-material texture images; Blender CPU review, not WebGL capture',coordinateSystem:'Three Y up, +Z forward',...meta,meshes,materials,toneMap};
 }
 return{exportScene};
}
