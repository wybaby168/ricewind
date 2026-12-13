// Derive runtime textures from the full authoring models, without re-exporting
// any vertex data, animation tracks, bone weights, or custom wind attributes.
import {createCanvas, loadImage} from '@napi-rs/canvas';
import {gzipSync} from 'node:zlib';
import assert from 'node:assert/strict';

const profiles = {
  desktop: {
    rig: [[1024,'png'], [2048,'jpeg',95]],
    oral: [[512,'jpeg',94]]
  },
  mobile: {
    rig: [[768,'png'], [1536,'jpeg',94]],
    head: [[1536,'jpeg',97], [1024,'png'], [1024,'png']],
    oral: [[512,'jpeg',94]]
  }
};
export function inspect(data) {
  assert.equal(data.toString('ascii',0,4),'glTF');
  assert.equal(data.readUInt32LE(4),2);
  assert.equal(data.readUInt32LE(8),data.length);
  const end=20+data.readUInt32LE(12);
  const doc=JSON.parse(data.subarray(20,end));
  assert.equal(data.readUInt32LE(end+4),0x004e4942);
  assert.equal(doc.buffers.length,1);
  const binary=data.subarray(end+8);
  const views=doc.bufferViews.map(v=>{
    const offset=v.byteOffset||0;
    assert(offset+v.byteLength<=binary.length);
    return binary.subarray(offset,offset+v.byteLength);
  });
  return {doc,views};
}
function assemble(doc, views) {
  const chunks=[];
  let size=0;
  function append(b) {
    chunks.push(b);
    size+=b.length;
    const pad=(4-size%4)%4;
    if(pad){chunks.push(Buffer.alloc(pad));size+=pad;}
  }
  for(const [i,bytes] of views.entries()){
    Object.assign(doc.bufferViews[i],{byteOffset:size,byteLength:bytes.length});
    append(bytes);
  }
  doc.buffers[0].byteLength=size;
  let json=Buffer.from(JSON.stringify(doc));
  json=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)]);
  const head=Buffer.alloc(20),bin=Buffer.alloc(8);
  head.write('glTF');head.writeUInt32LE(2,4);head.writeUInt32LE(28+size+json.length,8);
  head.writeUInt32LE(json.length,12);head.write('JSON',16);
  bin.writeUInt32LE(size);bin.write('BIN',4);
  return Buffer.concat([head,json,bin,...chunks]);
}
// The fitted shells are authoring geometry. At runtime, rebuild the strands
// from their bounds and the V14 Blender guide curves in extras. Keep both
// full root meshes and the original ordering of the module nodes.
// Never discard the source from art/ or the authoring GLBs.
function packGroom(source) {
  const {doc,views}=inspect(source);
  const wig=doc.extras.hinakoPreparedWig;
  assert([13,14].includes(wig.version));
  if(wig.version===14)assert(wig.guides,'missing Blender guide curves');
  assert.equal(doc.nodes.length,10);
  const meshes=[],accessors=[],bufferViews=[],payload=[];
  const keep=index=>{
    const a=doc.accessors[index],v=a.bufferView;
    const bufferView=bufferViews.push(doc.bufferViews[v])-1;
    payload.push(views[v]);
    return accessors.push({...a,bufferView})-1;
  };
  for(const node of doc.nodes) {
    const mesh=doc.meshes[node.mesh],p=mesh.primitives[0];
    assert.equal(mesh.primitives.length,1);
    if(node.extras.hinakoHairModule==='roots') {
      const attributes=Object.fromEntries(Object.entries(p.attributes).map(([k,i])=>[k,keep(i)]));
      const indices=keep(p.indices);
      node.mesh=meshes.push({...mesh,primitives:[{...p,attributes,indices}]})-1;
    }else{
      const {min,max}=doc.accessors[p.attributes.POSITION];
      assert(min.length===3&&max.length===3&&[...min,...max].every(Number.isFinite));
      node.extras.hinakoGuideBounds={min,max};
      delete node.mesh;
    }
  }
  assert.equal(meshes.length,2);
  Object.assign(doc,{meshes,accessors,bufferViews});
  return gzipSync(assemble(doc,payload),{level:9});
}
export async function packModel(name,source,profile) {
  if(name==='hair')return packGroom(source);
  const rules=profiles[profile][name];
  if(!rules) return gzipSync(source,{level:9});
  const {doc,views}=inspect(source);
  assert.equal(rules.length,doc.images.length);
  for(const [i,image] of doc.images.entries()) {
    const [limit,encoding,quality]=rules[i];
    const original=await loadImage(views[image.bufferView]);
    const scale=Math.min(1,limit/Math.max(original.width,original.height));
    const canvas=createCanvas(Math.round(original.width*scale),Math.round(original.height*scale));
    const ctx=canvas.getContext('2d');
    ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    ctx.drawImage(original,0,0,canvas.width,canvas.height);
    views[image.bufferView]=await canvas.encode(encoding,quality);
    image.mimeType='image/'+encoding;
    canvas.width=canvas.height=1;
  }
  if(doc.materials[0]?.extras?.hinakoSurface){
    doc.materials[0].extras.hinakoSurface.albedo='Mobile texture derived from the canonical 2K UV atlas';
  }
  return gzipSync(assemble(doc,views),{level:9});
}
