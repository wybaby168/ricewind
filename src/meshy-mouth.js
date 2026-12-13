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
  result.metalness=0;result.envMapIntensity=.09;result.transparent=false;result.opacity=1;
  result.vertexColors=true;
  result.depthTest=true;result.depthWrite=true;result.toneMapped=true;
  if(result.emissive)result.emissive.setRGB(0,0,0);
  ownedMaterials.push(result);return result;
 }
 // The generated arches have no buccal wall between them. Continue the
 // upper arch behind the incisors and around the two cheeks. The lining
 // shares its draw call, with light falling off into the oral cavity.
 let liningStart=0;
 function fitInterior(g,upper){
  const {position:p,uv,normal}=g.attributes,colors=[];
  let tip=0;
  for(let i=0;i<p.count;i++){
   const x=Math.abs(p.getX(i)-midX),z=p.getZ(i);
   if(z>p.getZ(tip))tip=i;
   const light=T.MathUtils.smoothstep(z,lipZ-.028,lipZ-.006)*(1-T.MathUtils.smoothstep(x,.006,.023));
   const tooth=(upper?.48:.22)*light;
   colors.push(.056+tooth,.012+tooth*.89,.012+tooth*.86);
  }
  if(upper){
   const pos=Array.from(p.array),normals=Array.from(normal.array),tex=Array.from(uv.array),indices=Array.from(g.index.array);
   const rows=6,columns=32;
   for(let j=0;j<=rows;j++)for(let i=0;i<=columns;i++){
    const u=2*i/columns-1,v=2*j/rows-1,k=pos.length/3;
    const depth=.024-.014*Math.sin(Math.PI*u)**2+.011*u**4;
    pos.push(midX+.035*u,lipY-.002+.013*v,lipZ-depth-.006*v*v);
    normals.push(0,0,1);
    tex.push(uv.getX(tip),uv.getY(tip));
    const tone=(1-.52*u*u)*(1-.74*Math.sin(v*4));
    colors.push(.126*tone,.028*tone,.034*tone);
    if(i&&j)indices.push(k-columns-2,k-columns-1,k,k,k-1,k-columns-2);
   }
   // The two soft margins continue inside and join the dark buccal wall.
   // This short return hides the reverse face skin at grazing angles.
   liningStart=pos.length/3;
   for(const side of [1,-1])for(let i=0;i<mouth.length;i++)for(let j=0;j<4;j++){
    const k=pos.length/3;
    pos.push(...mouth[i]);normals.push(0,-side*.38,.925);tex.push(uv.getX(tip),uv.getY(tip));
    const tone=[.46,.215,.115,.076][j];
    colors.push(tone,tone*.26,tone*.27);
    if(i&&j)indices.push(k-5,k-4,k,k,k-1,k-5);
   }
   g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
   g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
   g.setAttribute('uv',new T.Float32BufferAttribute(tex,2));
   g.setIndex(indices);
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 }
 function nativeMesh(original){
  const geometry=original.geometry.clone().applyMatrix4(fit);
  fitInterior(geometry,original===upperSource);
  geometry.computeBoundingBox();geometry.computeBoundingSphere();ownedGeometry.push(geometry);
  const mesh=new T.Mesh(geometry,material(original.material));
  mesh.name=original.name;mesh.castShadow=true;mesh.receiveShadow=true;
  mesh.frustumCulled=false;mesh.userData.hinakoNativeOral=true;
  return mesh;
 }
 const upper=nativeMesh(upperSource),lowerMesh=nativeMesh(lowerSource);
 function lineLips(rim){
  const p=upper.geometry.attributes.position;
  let k=liningStart;
  for(let row=0;row<2;row++)for(let i=0;i<mouth.length;i++){
   const s=row===0?1:-1,{x,y,z}=rim[row][i].point,other=rim[1-row][i].point,d=x-midX;
   const part=T.MathUtils.smoothstep(Math.abs(y-other.y),.0001,.0015);
   const depth=.00165-.00205*part+.020*(1-T.MathUtils.smoothstep(Math.abs(d),.004,.010));
   const yc=.5*(y+other.y),zc=.5*(z+other.z);
   // At rest the two folds compress behind the sealed lip seam. Moving
   // the inner row forward is only possible once the lip edges separate.
   const recess=.0024*(1-part)+.0026*T.MathUtils.smoothstep(Math.abs(d),.011,.017);
   p.setXYZ(k++,x,y+s*.0003,z-.00148-recess);
   p.setXYZ(k++,x,y-s*.00020,z-.00163+.00132*part-recess);
   p.setXYZ(k++,x,y*.68+yc*.32,zc-depth*.70-.00035-recess);
   p.setXYZ(k++,x,yc,zc-depth-recess);
  }
  p.clearUpdateRanges();p.addUpdateRange(3*liningStart,3*(k-liningStart));p.needsUpdate=true;
 }
 const lower=new T.Group();lower.name='阳菜子 · 下颌与舌体';
 const pivot=new T.Vector3(...(jawPivot||landmarks?.jawPivot||[0,.744,.025]));
 lower.position.copy(pivot);lowerMesh.position.copy(pivot).multiplyScalar(-1);
 lower.add(lowerMesh);root.add(upper,lower);parent.add(root);
 const count=mesh=>(mesh.geometry.index?.count||mesh.geometry.attributes.position.count)/3;
 const bounds=mesh=>{mesh.geometry.computeBoundingBox();return{min:mesh.geometry.boundingBox.min.toArray(),max:mesh.geometry.boundingBox.max.toArray()};};
 const metrics={version:15,source:'Meshy oral anatomy with fitted inner lip margins and buccal lining',
  sourceTask:'01a263d1-4e7a-7043-b873-08ba0b7e9845',
  fit:{sourceAnchor:sourceAnchor.toArray(),targetAnchor:targetAnchor.toArray(),scale:scale.toArray(),legacyChinDeformationApplied:false},
  upperTriangles:count(upper),lowerTriangles:count(lowerMesh),triangles:count(upper)+count(lowerMesh),
  liningTriangles:count(upper)-count(upperSource),
  nativeUV:true,nativeCurvedArches:true,tongue:true,tongueInLowerMesh:true,
  drawCalls:2,upperDrawCalls:1,lowerDrawCalls:1,
  jawPivot:pivot.toArray(),maximumJawAngle:.065,open:0,updates:0,
  neutralUpperBounds:bounds(upper),neutralLowerBounds:bounds(lowerMesh),
  visualAcceptance:false};
 let disposed=false;
 function update(open=0){
  if(disposed)return;
  const value=Number.isFinite(open)?T.MathUtils.clamp(open,0,1):0;
  const light=.29+.71*T.MathUtils.smoothstep(value,.03,.78);
  for(const m of ownedMaterials)m.color.setRGB(light,light,light);
  lower.rotation.set(.065*value,0,0);
  metrics.open=value;metrics.updates++;
 }
 update(0);
 return{root,upper,lower,lowerMesh,metrics,update,lineLips,dispose(){
  if(disposed)return;disposed=true;root.removeFromParent();
  for(const m of ownedMaterials)m.dispose();for(const g of ownedGeometry)g.dispose();
 }};
};
})();
