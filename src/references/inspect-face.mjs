import fs from 'node:fs';
import * as T from '/workspace/sites/ricewind-20261118/.sites-checkout/node_modules/three/build/three.module.js';
globalThis.window=globalThis;await import('../hinako-head-data.js');
const d=HINAKO_HEAD_DATA.skin;const p=new Int16Array(Buffer.from(d.positions,'base64').buffer.slice(Buffer.from(d.positions,'base64').byteOffset));
const bytes=Buffer.from(d.positions,'base64'),a=new Int16Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/2),pos=new Float32Array(a.length);for(let i=0;i<a.length;i++)pos[i]=a[i]*d.positionScale+d.positionOrigin[i%3];
const ib=Buffer.from(d.indices,'base64');const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setIndex(new T.BufferAttribute(new Uint32Array(ib.buffer,ib.byteOffset,ib.byteLength/4),1));g.computeVertexNormals();const mesh=new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide})),r=new T.Raycaster();function z(x,y){r.set(new T.Vector3(x,y,.4),new T.Vector3(0,0,-1));return r.intersectObject(mesh)[0]?.point.z;}
for(let y=1.52;y<=1.69;y+=.003)console.log(y.toFixed(4),[0,.006,.012,.019,.027,.036,.045,.054].map(x=>z(x,y)?.toFixed(5)||'-').join(' '));
