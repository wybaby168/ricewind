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
  result.metalness=0;result.roughness=.57;result.envMapIntensity=.16;result.transparent=false;result.opacity=1;
  result.vertexColors=true;
  result.depthTest=true;result.depthWrite=true;result.toneMapped=true;
  if(result.emissive)result.emissive.setRGB(0,0,0);
  ownedMaterials.push(result);return result;
 }
 // In the authored mesh the crowns are separate shells, while the tongue
 // and gingiva form one continuous surface. Weld UV seams for classification
 // only. Keep the original triangles, normals and texture coordinates.
 function softTissue(g){
  const p=g.attributes.position,ix=g.index.array,at=new Map();
  const parent=new Int32Array(p.count),size=new Int32Array(p.count);
  function rootOf(i){while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;}
  function join(a,b){a=rootOf(a);b=rootOf(b);if(a===b)return;if(size[a]<size[b])[a,b]=[b,a];parent[b]=a;size[a]+=size[b];}
  for(let i=0;i<p.count;i++){
   parent[i]=i;size[i]=1;
   const key=Math.round(p.getX(i)*1e6)+'/'+Math.round(p.getY(i)*1e6)+'/'+Math.round(p.getZ(i)*1e6);
   if(at.has(key))join(i,at.get(key));else at.set(key,i);
  }
  for(let k=0;k<ix.length;k+=3){join(ix[k],ix[k+1]);join(ix[k],ix[k+2]);}
  let tissue=0;
  for(let i=1;i<p.count;i++)if(size[i]>size[tissue])tissue=i;
  return i=>rootOf(i)===rootOf(tissue);
 }
 const smooth=T.MathUtils.smoothstep;
 const tongue=[],regions={upper:[],lower:[]};
 function tongueWeight(x,y,z){
  const side=1-smooth(Math.abs(x-midX),.006,.014);
  const tip=smooth(z,.050,.068)*(1-smooth(z,.077,.089));
  return side*tip*smooth(y,.722,.729)*(1+.38*(1-smooth(Math.abs(x-midX),.0001,.0045)));
 }
 // The generated arches have no buccal wall between them. Continue the
 // upper arch behind the incisors and around the two cheeks. The lining
 // shares its draw call, with light falling off into the oral cavity.
 let liningStart=0;
 function fitInterior(g,upper){
  const {position:p,uv,normal}=g.attributes,colors=[],soft=softTissue(g);
  const region=upper?regions.upper:regions.lower;
  let tip=0;
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),d=Math.abs(x-midX),y=p.getY(i),z=p.getZ(i);
   if(z>p.getZ(tip))tip=i;
   if(!soft(i)){
    const edge=upper?1-smooth(y,lipY-.001,lipY+.005):smooth(y,lipY-.006,lipY-.001);
    const enamel=(upper?.98:.62)*(.38+.62*edge)*smooth(z,lipZ-.030,lipZ-.007)*(1-smooth(d,.008,.025));
    colors.push(.054+enamel,.019+enamel*1.11,.018+enamel*1.28);
    region[i]='enamel';
   }else{
    const w=upper?0:tongueWeight(x,y,z);
    const glow=.086+Math.min(w,1)*(.20+.078*smooth(d,.0001,.003));
    colors.push(glow,.57*glow,.74*glow);
    region[i]=w>.05?'tongue':'gum';
    if(w>0){
     const e=.0001;
     tongue.push({i,x,y,z,w,nx:normal.getX(i),ny:normal.getY(i),nz:normal.getZ(i),
      wx:(tongueWeight(x+e,y,z)-tongueWeight(x-e,y,z))/(2*e),
      wy:(tongueWeight(x,y+e,z)-tongueWeight(x,y-e,z))/(2*e),
      wz:(tongueWeight(x,y,z+e)-tongueWeight(x,y,z-e))/(2*e)});
    }
   }
  }
  if(upper){
   const pos=Array.from(p.array),normals=Array.from(normal.array),tex=Array.from(uv.array),indices=Array.from(g.index.array);
   const rows=6,columns=32;
   for(let j=0;j<=rows;j++)for(let i=0;i<=columns;i++){
    const u=2*i/columns-1,v=2*j/rows-1,k=pos.length/3;
    // Leave the tongue room to lift through the gap between the incisors.
    const depth=.049-.033*smooth(Math.abs(u),.03,.48)+.045*smooth(Math.abs(u),.69,1);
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
    const tone=[.40,.16,.067,.055][j];
    colors.push(tone,tone*.26,tone*.27);
    if(i&&j){
     if(side>0)indices.push(k-5,k-4,k,k,k-1,k-5);
     else indices.push(k-5,k,k-4,k,k-5,k-1);
    }
   }
   // Inward-facing cheek folds close off shallow sightlines behind the
   // lip corners. Their outward surfaces are hidden by the native skin.
   for(let i=0;i<mouth.length;i++)for(let j=0;j<5;j++){
    const k=pos.length/3,side=Math.sign(mouth[i][0]-midX);
    pos.push(midX,lipY,lipZ-.009);
    normals.push(-side*.79,0,-.61);tex.push(uv.getX(tip),uv.getY(tip));
    const tone=[.32,.25,.18,.19,.26][j];
    colors.push(tone,tone*.32,tone*.35);
    if(i&&j)indices.push(k-6,k-5,k,k,k-1,k-6);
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
 upper.material.side=T.FrontSide;
 function lineLips(rim){
  const p=upper.geometry.attributes.position;
  let k=liningStart;
  for(let row=0;row<2;row++)for(let i=0;i<mouth.length;i++){
   const s=row===0?1:-1,{x,y,z}=rim[row][i].point,other=rim[1-row][i].point,d=x-midX;
   const part=T.MathUtils.smoothstep(Math.abs(y-other.y),.0001,.0015);
   const depth=.00165-.00122*part+.050*(1-smooth(Math.abs(d),.009,.019));
   const yc=.5*(y+other.y),zc=.5*(z+other.z);
   // At rest the two folds compress behind the sealed lip seam. Moving
   // the inner row forward is only possible once the lip edges separate.
   const recess=.0024*(1-part)+.0025*smooth(Math.abs(d),.011,.017);
   p.setXYZ(k++,x,y+s*.0003,z-.00148-recess);
   p.setXYZ(k++,x,y-s*.00020,z-.00163+.00074*part-recess);
   p.setXYZ(k++,x,y*.97+yc*.03,zc-depth*.42-.00046-recess);
   p.setXYZ(k++,x,yc,zc-depth-recess);
  }
  for(let i=0;i<mouth.length;i++){
   const top=rim[0][i].point,bot=rim[1][i].point;
   const sep=Math.max(0,top.y-bot.y),part=smooth(sep,.0003,.0025);
   const outer=smooth(Math.abs(top.x-midX),.012,.023);
   for(let j=0;j<=4;j++){
    const t=j*.25,bow=4*t*(1-t);
    // Keep the entire cheek return behind the moving lower lip, even
    // when the jaw rolls backwards during a fully open vowel.
    const retreat=.005*(1-part)+.003*outer+.00087+.00032*bow;
    p.setXYZ(k++,top.x,bot.y+sep*t+.00012*part*(2*t-1),bot.z+(top.z-bot.z)*t-retreat);
   }
  }
  p.clearUpdateRanges();p.addUpdateRange(3*liningStart,3*(k-liningStart));p.needsUpdate=true;
 }
 const lower=new T.Group();lower.name='阳菜子 · 下颌与舌体';
 const pivot=new T.Vector3(...(jawPivot||landmarks?.jawPivot||[0,.744,.025]));
 lower.position.copy(pivot);lowerMesh.position.copy(pivot).multiplyScalar(-1);
 lower.add(lowerMesh);root.add(upper,lower);parent.add(root);
 // Lift and advance the tongue relative to the mandible. Its root stays put.
 // Transport the original normals with the inverse transpose of the weighted
 // displacement and upload only the affected range in the existing mesh.
 const tipNormal=new T.Vector3();
 function moveTongue(lift){
  const {position:p,normal:n}=lowerMesh.geometry.attributes;
  const dy=.00275*lift,dz=.0061*lift;
  let first=p.count,last=-1;
  for(const v of tongue){
   const i=v.i;
   p.setXYZ(i,v.x,v.y+v.w*dy,v.z+v.w*dz);
   const scale=(dy*v.ny+dz*v.nz)/(1+dy*v.wy+dz*v.wz);
   tipNormal.set(v.nx-scale*v.wx,v.ny-scale*v.wy,v.nz-scale*v.wz).normalize();
   n.setXYZ(i,tipNormal.x,tipNormal.y,tipNormal.z);
   first=Math.min(first,i);last=Math.max(last,i);
  }
  if(last>=first)for(const a of [p,n]){
   a.clearUpdateRanges();a.addUpdateRange(first*3,(last-first+1)*3);a.needsUpdate=true;
  }
 }
 const count=mesh=>(mesh.geometry.index?.count||mesh.geometry.attributes.position.count)/3;
 const bounds=mesh=>{mesh.geometry.computeBoundingBox();return{min:mesh.geometry.boundingBox.min.toArray(),max:mesh.geometry.boundingBox.max.toArray()};};
 const metrics={version:16,source:'Meshy dental arches, articulated tongue and fitted inner lip margins',
  sourceTask:'01a263d1-4e7a-7043-b873-08ba0b7e9845',
  fit:{sourceAnchor:sourceAnchor.toArray(),targetAnchor:targetAnchor.toArray(),scale:scale.toArray(),legacyChinDeformationApplied:false},
  upperTriangles:count(upper),lowerTriangles:count(lowerMesh),triangles:count(upper)+count(lowerMesh),
  liningTriangles:count(upper)-count(upperSource),
  nativeUV:true,nativeCurvedArches:true,tongue:true,tongueInLowerMesh:true,
  drawCalls:2,upperDrawCalls:1,lowerDrawCalls:1,
  jawPivot:pivot.toArray(),maximumJawAngle:.078,open:0,updates:0,tongueLift:0,tongueVertices:tongue.length,
  neutralUpperBounds:bounds(upper),neutralLowerBounds:bounds(lowerMesh),
  visualAcceptance:false};
 let disposed=false;
 function angle(open){return open*(.042+.036*open);}
 function update(open=0,tongueLift=.42){
  if(disposed)return;
  const value=Number.isFinite(open)?T.MathUtils.clamp(open,0,1):0;
  const light=.32+.68*smooth(value,.015,.67);
  for(const m of ownedMaterials)m.color.setRGB(light,light,light);
  lower.rotation.set(angle(value),0,0);
  const lift=(.22+.78*T.MathUtils.clamp(tongueLift,0,1))*smooth(value,.06,.73);
  if(Math.abs(lift-metrics.tongueLift)>1e-5)moveTongue(lift);
  metrics.tongueLift=lift;
  metrics.open=value;metrics.updates++;
 }
 update(0);
 return{root,upper,lower,lowerMesh,metrics,angle,update,lineLips,
  tissueAt(mesh,i){return (mesh===upper?regions.upper:regions.lower)[i]||'lining';},
  dispose(){
  if(disposed)return;disposed=true;root.removeFromParent();
  for(const m of ownedMaterials)m.dispose();for(const g of ownedGeometry)g.dispose();
 }};
};
})();
