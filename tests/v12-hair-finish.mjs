// Run the production assembly with its actual skeleton, without a renderer.
import assert from 'node:assert/strict';
process.env.RICEWIND_ART_VERSION??='12';
const {THREE:T,createCharacter}=await import('./character-runtime.mjs');
const rider=await createCharacter();
const {headGraft:graft,bones}=rider.parts,hair=graft.hairModules,{clip}=hair;
try {
 assert.ok(clip.isSkinnedMesh&&clip.skeleton===graft.root.skeleton);
 const g=clip.geometry,{position,skinWeight,skinIndex,hinakoCanonical:p}=g.attributes;
 const joint=clip.skeleton.bones.indexOf(bones.head);
 assert.ok(joint>=0);
 const box=new T.Box3().setFromBufferAttribute(p);
 assert.ok(box.min.x>0&&box.min.y>.81&&box.min.z>0,'clasp belongs above the positive-X temple');
 for(let i=0;i<position.count;i++){
  assert.equal(skinIndex.getX(i),joint);
  assert.equal(skinWeight.getX(i),1);
 }
 // A closed, manifold loop has Euler characteristic zero. This catches both
 // a filled centre and an accidental slit along the longitudinal profile.
 const edges=new Map();
 for(let i=0;i<g.index.count;i+=3)for(let j=0;j<3;j++){
  const a=g.index.getX(i+j),b=g.index.getX(i+(j+1)%3);
  const key=Math.min(a,b)+'/'+Math.max(a,b);
  edges.set(key,(edges.get(key)||0)+1);
 }
 assert.ok([...edges.values()].every(n=>n===2));
 assert.equal(position.count-edges.size+g.index.count/3,0);
 const results=[];
 for(const level of hair.levels){
  hair.setDetail(level.lod);
  assert.ok(clip.visible);
  hair.setModuleVisible('side-right',false);
  assert.ok(!clip.visible);
  hair.setModuleVisible('side-right',true);
  assert.ok(clip.visible);
  assert.equal(hair.meshes.filter(m=>m.visible).length,5);
  const roots=level.modules.find(m=>m.userData.hinakoHairModule==='roots');
  const crown=new T.Box3().setFromBufferAttribute(roots.geometry.attributes.hinakoCanonical);
  const skull=new T.Box3().setFromBufferAttribute(level.skin.geometry.attributes.hinakoCanonical);
  assert.ok(crown.max.y>skull.max.y+.010,'root volume reaches the upper bob');
  const collider=window.HinakoHairModules.createHeadCollider(T,[level.skin]);
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),hit={};
  let clearance=Infinity;
  for(let i=0;i<g.index.count;i+=3){
   a.fromBufferAttribute(p,g.index.getX(i));
   b.fromBufferAttribute(p,g.index.getX(i+1));
   c.fromBufferAttribute(p,g.index.getX(i+2));
   collider.triangleDistance(a,b,c,hit);
   clearance=Math.min(clearance,hit.distance);
  }
  assert.ok(clearance>.001,'the rigid clip clears the temple');
  results.push({lod:level.lod,triangles:level.hairTriangles,claspClearance:clearance,crownHeight:crown.max.y});
 }
 console.log(JSON.stringify({passed:true,claspTriangles:g.index.count/3,results},null,2));
}finally{rider.dispose();}
assert.equal(clip.parent,null,'clasp released with hair assembly');
