/* Native Meshy oral anatomy, aligned behind Hinako's continuous lips.
 * The asset retains the generated curved tooth arches, gingiva, palate and
 * tongue. No procedural tooth boxes or external mouth patches are created.
 */
(function(){
'use strict';
window.createHinakoOralParts=function(T,{asset,parent,landmarks,jawPivot}={}){
 const source=asset?.scene||asset;
 if(!source||!parent)return null;
 const upperSource=source.getObjectByName('Hinako_Meshy_UpperArch');
 const lowerSource=source.getObjectByName('Hinako_Meshy_LowerArchAndTongue');
 if(!upperSource?.isMesh||!lowerSource?.isMesh)throw new Error('The Meshy oral asset is missing its prepared upper/lower native arches.');
 const root=new T.Group();root.name='阳菜子 · Meshy 原生口腔';
 const ownedMaterials=[],ownedGeometry=[];
 const mouth=landmarks?.mouth||window.HINAKO_FACE_LANDMARKS?.mouth;
 if(!mouth?.length)throw new Error('The oral fit requires the new head\'s measured lip curve.');
 const midX=(mouth[0][0]+mouth.at(-1)[0])*.5;
 const central=mouth.filter(p=>Math.abs(p[0]-midX)<.011);
 const lipY=central.reduce((s,p)=>s+p[1],0)/central.length;
 const lipZ=Math.max(...central.map(p=>p[2]));
 // Keep the native curved arches wholly behind the measured lips. This
 // bounded affine fit replaces the previous head's chin deformation.
 const sourceAnchor=new T.Vector3(0,.733,.10106283);
 const targetAnchor=new T.Vector3(midX,lipY,lipZ-.0008);
 const scale=new T.Vector3(T.MathUtils.clamp((mouth.at(-1)[0]-mouth[0][0])/.062*.88,.78,1),.80,.90);
 const fit=new T.Matrix4().makeTranslation(...targetAnchor.toArray())
  .multiply(new T.Matrix4().makeScale(...scale.toArray()))
  .multiply(new T.Matrix4().makeTranslation(...sourceAnchor.clone().multiplyScalar(-1).toArray()));
 function material(original){
  if(Array.isArray(original))return original.map(material);
  const result=original.clone();result.name='阳菜子 · 原生牙齿与口腔材质';
  result.metalness=0;result.envMapIntensity=.32;result.transparent=false;result.opacity=1;
  result.depthTest=true;result.depthWrite=true;result.toneMapped=true;
  if(result.emissive)result.emissive.setRGB(0,0,0);
  ownedMaterials.push(result);return result;
 }
 function nativeMesh(original){
  const geometry=original.geometry.clone().applyMatrix4(fit);
  geometry.computeBoundingBox();geometry.computeBoundingSphere();ownedGeometry.push(geometry);
  const mesh=new T.Mesh(geometry,material(original.material));
  mesh.name=original.name;mesh.castShadow=true;mesh.receiveShadow=true;
  mesh.frustumCulled=false;mesh.userData.hinakoNativeOral=true;
  return mesh;
 }
 const upper=nativeMesh(upperSource),lowerMesh=nativeMesh(lowerSource);
 const lower=new T.Group();lower.name='阳菜子 · 下颌与舌体';
 const pivot=new T.Vector3(...(jawPivot||landmarks?.jawPivot||[0,.744,.025]));
 lower.position.copy(pivot);lowerMesh.position.copy(pivot).multiplyScalar(-1);
 lower.add(lowerMesh);root.add(upper,lower);parent.add(root);
 const count=mesh=>(mesh.geometry.index?.count||mesh.geometry.attributes.position.count)/3;
 const bounds=mesh=>{mesh.geometry.computeBoundingBox();return{min:mesh.geometry.boundingBox.min.toArray(),max:mesh.geometry.boundingBox.max.toArray()};};
 const metrics={version:10,source:'Meshy generated oral anatomy fitted to the new clean head',
  sourceTask:'01a263d1-4e7a-7043-b873-08ba0b7e9845',
  fit:{sourceAnchor:sourceAnchor.toArray(),targetAnchor:targetAnchor.toArray(),scale:scale.toArray(),legacyChinDeformationApplied:false},
  upperTriangles:count(upper),lowerTriangles:count(lowerMesh),triangles:count(upper)+count(lowerMesh),
  nativeUV:true,nativeCurvedArches:true,tongue:true,tongueInLowerMesh:true,
  drawCalls:2,upperDrawCalls:1,lowerDrawCalls:1,
  jawPivot:pivot.toArray(),maximumJawAngle:.065,open:0,updates:0,
  neutralUpperBounds:bounds(upper),neutralLowerBounds:bounds(lowerMesh),
  visualAcceptance:false};
 let disposed=false;
 function update(open=0){
  if(disposed)return;
  const value=Number.isFinite(open)?T.MathUtils.clamp(open,0,1):0;
  lower.rotation.set(.065*value,0,0);
  metrics.open=value;metrics.updates++;
 }
 update(0);
 return{root,upper,lower,lowerMesh,metrics,update,dispose(){
  if(disposed)return;disposed=true;root.removeFromParent();
  for(const m of ownedMaterials)m.dispose();for(const g of ownedGeometry)g.dispose();
 }};
};
})();
