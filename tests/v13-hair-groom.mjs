// Exercise the game assembly without a GPU. The roots and enamel clasp
// stay separate from the four strand groups sharing a single alpha texture.
import assert from 'node:assert/strict';
process.env.RICEWIND_ART_VERSION ??= '14';
const {THREE:T,createCharacter}=await import('./character-runtime.mjs');
const rider=await createCharacter();
const hair=rider.parts.headGraft.hairModules;
const textures=new Set(),levels=[];
let released=0;
try {
 for(const level of hair.levels){
  const locks=level.modules.filter(m=>m.userData.hinakoHairModule!=='roots');
  assert.equal(locks.length,4);
  const roots=level.modules.find(m=>m.userData.hinakoHairModule==='roots');
  assert(roots.material.transparent&&roots.material.depthWrite&&roots.material.forceSinglePass);
  assert(locks.every(m=>m.renderOrder>roots.renderOrder),'roots must cover skin before flyaways');
  let guides=0;
  for(const mesh of locks){
   const {geometry:g,material:m}=mesh,tex=m.hinakoFibreMap;
   textures.add(tex);
   assert.ok(tex?.isDataTexture&&m.vertexColors&&m.depthWrite&&m.transparent&&m.forceSinglePass&&!m.alphaToCoverage);
   assert.equal(tex.colorSpace,T.SRGBColorSpace);
   assert.equal(tex.flipY,false,'glTF and the game use the same row order');
   assert.equal(mesh.customDepthMaterial.map,tex,'shadows respect the strand cutouts');
   assert.ok(mesh.customDepthMaterial.alphaTest>0);
   assert.ok(g.userData.guides>0);
   guides+=g.userData.guides;
   const {position,uv,color,normal,hinakoHairData:flow}=g.attributes;
   for(const a of [uv,color,normal,flow])assert.equal(a.count,position.count);
   assert.ok(color.array.every(c=>c>=0&&c<=1),'glTF COLOR_0 stays normalized');
   assert.ok(uv.array.every(c=>c>0&&c<1),'coordinates lie inside the atlas');
   const n=new T.Vector3(),f=new T.Vector3();
   for(let i=0;i<position.count;i++){
    n.fromBufferAttribute(normal,i);
    f.set(flow.getY(i),flow.getZ(i),flow.getW(i));
    assert.ok(Math.abs(n.lengthSq()-1)<1e-4&&Math.abs(f.lengthSq()-1)<1e-4);
    // Secondary motion perturbs the normals. The tangent still has to be
    // projectable onto the updated surface in both shaders and glTF.
    assert.ok(Math.abs(n.dot(f))<.1);
   }
   const stripe=i=>Math.floor(uv.getX(g.index.getX(i))*8);
   for(let k=0;k<g.index.count;k+=3){
    assert.ok(stripe(k)===stripe(k+1)&&stripe(k)===stripe(k+2),'triangles must not span two patterns');
   }
  }
  levels.push({lod:level.lod,triangles:level.hairTriangles,guides});
 }
 assert.equal(textures.size,1,'both detail levels must reuse a single texture');
 const [atlas]=textures,{width,height,data}=atlas.image;
 assert.equal(data.length,width*height*4);
 assert.ok(data.byteLength<=512*1024);
 assert.ok(!data.some((byte,i)=>i%4===3&&i>=(height-1)*width*4&&byte!==0),'tips fade out at the lower atlas edge');
 assert.ok(data.some((byte,i)=>i%4===3&&byte===255),'dense locks remain opaque');
 assert.ok(data.some((byte,i)=>i%4===3&&byte>0&&byte<255),'subpixel strand edges carry coverage');
 // Catch reintroduced binary cutouts, tiles bleeding into neighbours or
 // collapsed ends independently of the three.js camera and browser.
 const coverage=(layer,first,last)=>{
  let sum=0,n=0,soft=0;
  for(let y=first;y<last;y++)for(let x=width*layer/4;x<width*(layer+1)/4;x++){
   const alpha=data[(y*width+x)*4+3]/255;
   sum+=alpha;n++;if(alpha>.03&&alpha<.97)soft++;
  }
  return {density:sum/n,soft:soft/n};
 };
 let previous=1;
 for(let i=0;i<4;i++){
  const mid=coverage(i,12,79),tip=coverage(i,height*7/8,height);
  assert(mid.density<previous&&mid.density>tip.density,'taper and distinct layer density');
  assert(tip.soft>.023,'continuous alpha needed in all four tip layers');
  previous=mid.density;
 }
 const high=levels.find(l=>l.lod==='high'),low=levels.find(l=>l.lod==='low');
 assert.ok(low.triangles<high.triangles&&low.guides<high.guides);
 assert.equal(hair.metrics.addedDrawCalls,6);
 atlas.addEventListener('dispose',()=>released++);
}finally{rider.dispose();}
assert.equal(released,1,'shared fibre texture is disposed once');
console.log(JSON.stringify({passed:true,levels,sharedTextures:textures.size},null,2));
