// Reproject the existing model material into continuous local-face UVs for articulated patches.
// This is a texture-coordinate conversion from the actual 3D surface, not a repaint of the heroine.
import fs from 'node:fs';
import vm from 'node:vm';
import {THREE as T,loadGLTF,root,createCanvas,loadImage} from './character-runtime.mjs';
const rig=await loadGLTF(root+'/src/assets/hinako-game.glb');
vm.runInThisContext(fs.readFileSync(root+'/src/meshy-appearance.js','utf8'));
const toneImg=await loadImage(root+'/src/assets/hinako-tone.jpg'),tone=new T.Texture(toneImg);
window.applyHinakoAppearance(T,{root:rig.scene,toneTexture:tone});rig.scene.updateMatrixWorld(true);
const bounds=new T.Box3().setFromObject(rig.scene),center=bounds.getCenter(new T.Vector3());let mesh;rig.scene.traverse(m=>{if(m.isSkinnedMesh)mesh=m});
function pixels(img){const c=createCanvas(img.width,img.height),x=c.getContext('2d');x.drawImage(img,0,0);return {w:img.width,h:img.height,p:x.getImageData(0,0,img.width,img.height).data};}
const base=pixels(mesh.material.map.image),tonePixels=pixels(toneImg),W=768,H=768,ext={minX:-.082,maxX:.082,minY:.695,maxY:.839},depth=new Float32Array(W*H).fill(-1),col=new Uint8ClampedArray(W*H*4),g=mesh.geometry,p=g.attributes.position,uv=g.attributes.uv,index=g.index,blend=g.attributes.hinakoFaceBlend;
const points=Array.from({length:p.count},(_,i)=>new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld).sub(center));
function sample(img,u,v,k){const x=Math.max(0,Math.min(img.w-1,u*img.w-.5)),y=Math.max(0,Math.min(img.h-1,v*img.h-.5)),x0=Math.floor(x),y0=Math.floor(y),x1=Math.min(img.w-1,x0+1),y1=Math.min(img.h-1,y0+1),a=x-x0,b=y-y0;return ((img.p[(y0*img.w+x0)*4+k]*(1-a)+img.p[(y0*img.w+x1)*4+k]*a)*(1-b)+(img.p[(y1*img.w+x0)*4+k]*(1-a)+img.p[(y1*img.w+x1)*4+k]*a)*b)/255;}
const linear=x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4,srgb=x=>255*(x<=.0031308?x*12.92:1.055*x**(1/2.4)-.055);
for(let j=0;j<index.count;j+=3){const I=[index.getX(j),index.getX(j+1),index.getX(j+2)],a=points[I[0]],b=points[I[1]],c=points[I[2]];if(Math.min(a.z,b.z,c.z)>.108||Math.max(a.z,b.z,c.z)<.04||Math.max(a.y,b.y,c.y)<ext.minY||Math.min(a.y,b.y,c.y)>ext.maxY)continue;
 const v=[a,b,c].map(q=>[(q.x-ext.minX)/(ext.maxX-ext.minX)*(W-1),(ext.maxY-q.y)/(ext.maxY-ext.minY)*(H-1),q.z]),den=(v[1][1]-v[2][1])*(v[0][0]-v[2][0])+(v[2][0]-v[1][0])*(v[0][1]-v[2][1]);if(Math.abs(den)<1e-10)continue;
 const minx=Math.max(0,Math.floor(Math.min(...v.map(q=>q[0])))),maxx=Math.min(W-1,Math.ceil(Math.max(...v.map(q=>q[0])))),miny=Math.max(0,Math.floor(Math.min(...v.map(q=>q[1])))),maxy=Math.min(H-1,Math.ceil(Math.max(...v.map(q=>q[1]))));
 for(let y=miny;y<=maxy;y++)for(let x=minx;x<=maxx;x++){const l0=((v[1][1]-v[2][1])*(x-v[2][0])+(v[2][0]-v[1][0])*(y-v[2][1]))/den,l1=((v[2][1]-v[0][1])*(x-v[2][0])+(v[0][0]-v[2][0])*(y-v[2][1]))/den,l2=1-l0-l1;if(Math.min(l0,l1,l2)<-.00001)continue;const z=l0*a.z+l1*b.z+l2*c.z,i=y*W+x;if(z<=depth[i]||z>.108||z<.04)continue;depth[i]=z;
 const u=l0*uv.getX(I[0])+l1*uv.getX(I[1])+l2*uv.getX(I[2]),vv=l0*uv.getY(I[0])+l1*uv.getY(I[1])+l2*uv.getY(I[2]),mix=l0*blend.getX(I[0])+l1*blend.getX(I[1])+l2*blend.getX(I[2]);for(let k=0;k<3;k++)col[i*4+k]=srgb(linear(sample(base,u,vv,k))*(1-mix)+linear(sample(tonePixels,u,vv,k))*mix);col[i*4+3]=255;
 }
}
// Outside the used patches, use nearby valid pixels only to prevent mip-edge black bleeding.
for(let pass=0;pass<5;pass++){const next=col.slice();for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const i=y*W+x;if(col[i*4+3])continue;for(const q of[i-1,i+1,i-W,i+W])if(col[q*4+3]){for(let k=0;k<4;k++)next[i*4+k]=col[q*4+k];break;}}col.set(next);}
const out=createCanvas(W,H),ctx=out.getContext('2d'),data=ctx.createImageData(W,H);data.data.set(col);ctx.putImageData(data,0,0);const bytes=out.toBuffer('image/webp',93);fs.writeFileSync(root+'/src/assets/faceSkin.webp',bytes);fs.mkdirSync(root+'/validation-v6',{recursive:true});fs.writeFileSync(root+'/validation-v6/facial-texture.json',JSON.stringify({source:'Exact shipped GLB base map plus existing N1 lower-face mix',method:'Orthographic surface UV reprojection; original skull and original texture unchanged',dimensions:[W,H],bounds:ext,bytes:bytes.length},null,2));console.log(JSON.stringify({bytes:bytes.length,bounds:ext}));
