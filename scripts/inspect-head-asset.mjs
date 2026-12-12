// Read-only GLB inspection for the Hinako head replacement pipeline.
// Bounds and coordinates below are measured from the actual mesh and node transforms.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {THREE as T,loadGLTF,root} from '../tests/character-runtime.mjs';

const source=path.resolve(process.argv[2]||path.join(root,'src/assets/hinako-game.glb'));
const output=process.argv[3]?path.resolve(process.argv[3]):null;
const bytes=fs.readFileSync(source),gltf=await loadGLTF(source),scene=gltf.scene;
scene.updateMatrixWorld(true);
let json=null;for(let offset=12;offset+8<=bytes.length;){const length=bytes.readUInt32LE(offset),type=bytes.readUInt32LE(offset+4);if(type===0x4e4f534a)json=JSON.parse(bytes.subarray(offset+8,offset+8+length).toString());offset+=length+8;}
const box=new T.Box3().setFromObject(scene),centre=box.getCenter(new T.Vector3()),size=box.getSize(new T.Vector3());
const canonicalScale=1.9013540744781494/size.y,canonical=v=>v.clone().sub(centre).multiplyScalar(canonicalScale);
const meshes=[],bones=[],nodes=[],allVertices=[],allTriangles=[];
function vector(a){return a.toArray().map(x=>Math.round(x*1e8)/1e8);}
const texture=t=>t?{name:t.name||'',width:t.image?.width??null,height:t.image?.height??null,flipY:t.flipY,colorSpace:t.colorSpace,channel:t.channel,offset:vector(t.offset),repeat:vector(t.repeat),rotation:t.rotation}:null;
scene.traverse(node=>{
 nodes.push({name:node.name,type:node.type,parent:node.parent?.name||null,position:vector(node.position),quaternion:vector(node.quaternion),scale:vector(node.scale),worldMatrix:node.matrixWorld.toArray()});
 if(node.isBone)bones.push({name:node.name,parent:node.parent?.name,world:vector(node.getWorldPosition(new T.Vector3())),canonical:vector(canonical(node.getWorldPosition(new T.Vector3())))});
 if(!node.isMesh)return;
 const geometry=node.geometry,positions=geometry.attributes.position,localBox=new T.Box3().setFromBufferAttribute(positions),worldBox=new T.Box3(),vertices=[];
 for(let i=0;i<positions.count;i++){const p=new T.Vector3().fromBufferAttribute(positions,i).applyMatrix4(node.matrixWorld);worldBox.expandByPoint(p);vertices.push(canonical(p));allVertices.push(vertices.at(-1));}
 const index=geometry.index,indices=index?Array.from(index.array):Array.from({length:positions.count},(_,i)=>i);
 for(let i=0;i<indices.length;i+=3)allTriangles.push(indices.slice(i,i+3).map(j=>vertices[j]));
 let nonfinite=0,degenerate=0;for(const p of vertices)if(!Number.isFinite(p.x+p.y+p.z))nonfinite++;
 for(let i=0;i<indices.length;i+=3){const [a,b,c]=indices.slice(i,i+3).map(j=>vertices[j]);if(b.clone().sub(a).cross(c.clone().sub(a)).lengthSq()<1e-18)degenerate++;}
 const materials=(Array.isArray(node.material)?node.material:[node.material]).map(m=>({name:m.name,type:m.type,color:m.color?vector(m.color):null,roughness:m.roughness,metalness:m.metalness,opacity:m.opacity,transparent:m.transparent,side:m.side,normalScale:m.normalScale?vector(m.normalScale):null,map:texture(m.map),normalMap:texture(m.normalMap),roughnessMap:texture(m.roughnessMap),metalnessMap:texture(m.metalnessMap)}));
 meshes.push({name:node.name,type:node.type,vertices:positions.count,triangles:indices.length/3,nonfinite,degenerate,localBounds:{min:vector(localBox.min),max:vector(localBox.max)},worldBounds:{min:vector(worldBox.min),max:vector(worldBox.max)},attributes:Object.fromEntries(Object.entries(geometry.attributes).map(([k,a])=>[k,{count:a.count,itemSize:a.itemSize,type:a.array.constructor.name}])),morphs:Object.fromEntries(Object.entries(geometry.morphAttributes).map(([k,a])=>[k,a.length])),groups:geometry.groups,materials,joints:node.skeleton?.bones.map(b=>b.name)||[]});
});
const slices=[];
for(let y=.55;y<.751;y+=.01){
 const cross=[];for(const t of allTriangles)for(let k=0;k<3;k++){const a=t[k],b=t[(k+1)%3];if((a.y<y&&b.y>=y)||(b.y<y&&a.y>=y))cross.push(a.clone().lerp(b,(y-a.y)/(b.y-a.y)));}
 const section=new T.Box3().setFromPoints(cross),central=cross.filter(p=>Math.abs(p.x)<.075),neck=new T.Box3().setFromPoints(central);
 slices.push({canonicalY:+y.toFixed(3),actorY:(y+size.y*canonicalScale/2)*1.585/1.9013540744781494,crossings:cross.length,bounds:cross.length?{min:vector(section.min),max:vector(section.max)}:null,centralBounds:central.length?{min:vector(neck.min),max:vector(neck.max)}:null});
}
const report={source,sha256:createHash('sha256').update(bytes).digest('hex'),bytes:bytes.length,coordinateSystem:'Loaded Three.js GLTF, Y-up; canonical = (world - boundsCentre) * 1.9013540744781494 / boundsHeight',bounds:{min:vector(box.min),max:vector(box.max),size:vector(size),centre:vector(centre),canonicalScale},totals:{meshes:meshes.length,vertices:meshes.reduce((s,m)=>s+m.vertices,0),triangles:meshes.reduce((s,m)=>s+m.triangles,0),bones:bones.length},meshes,bones,nodes,canonicalHorizontalSlices:slices,sourceMetadata:{asset:json?.asset,images:json?.images?.map(im=>({name:im.name,mimeType:im.mimeType,bytes:json.bufferViews?.[im.bufferView]?.byteLength})),animations:gltf.animations.map(c=>({name:c.name,duration:c.duration,tracks:c.tracks.length}))}};
if(output){fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');}
console.log(JSON.stringify(output?{output,source,sha256:report.sha256,bounds:report.bounds,totals:report.totals,bones:bones.filter(b=>/head|neck|spine|shoulder/i.test(b.name)),canonicalHorizontalSlices:slices}:report,null,2));
