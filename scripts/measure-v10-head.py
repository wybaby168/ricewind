"""Rasterize native fitted geometry/UVs for reproducible landmark measurement."""
import struct,json,io
from pathlib import Path
import numpy as np
from PIL import Image
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt

root=Path(__file__).resolve().parents[1];out=root/'validation-v10/bald-head'
raw=(root/'src/assets/hinako-head-v10.glb').read_bytes();n=struct.unpack_from('<I',raw,12)[0];d=json.loads(raw[20:20+n]);bb=raw[28+n:]
def acc(i):
 a=d['accessors'][i];v=d['bufferViews'][a['bufferView']];dt={5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1'}[a['componentType']];k={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
 if v.get('byteStride'):
  return np.ndarray((a['count'],k),dtype=dt,buffer=bb,offset=v.get('byteOffset',0)+a.get('byteOffset',0),strides=(v['byteStride'],np.dtype(dt).itemsize)).copy()
 return np.frombuffer(bb,dt,count=a['count']*k,offset=v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,k).copy()
m=next(m for m in d['meshes'] if 'High' in m['name']);p=m['primitives'][0]
pos=acc(p['attributes']['POSITION']);uv=acc(p['attributes']['TEXCOORD_0']);idx=acc(p['indices']).reshape(-1,3)
im=d['images'][d['textures'][d['materials'][p['material']]['pbrMetallicRoughness']['baseColorTexture']['index']]['source']];bv=d['bufferViews'][im['bufferView']]
atlas=np.asarray(Image.open(io.BytesIO(bb[bv.get('byteOffset',0):bv.get('byteOffset',0)+bv['byteLength']])).convert('RGB'))
xmin,xmax,ymin,ymax=-.12,.12,.68,.95;w=1200;h=1350
screen=np.stack(((pos[:,0]-xmin)/(xmax-xmin)*w,(ymax-pos[:,1])/(ymax-ymin)*h),axis=1)
rgb=np.full((h,w,3),190,np.uint8);depth=np.full((h,w),-np.inf,np.float32);hit=np.full((h,w),-1,np.int32)
for face,ids in enumerate(idx):
 a,b,c=screen[ids];lo=np.floor(np.min([a,b,c],axis=0)).astype(int);hi=np.ceil(np.max([a,b,c],axis=0)).astype(int)
 lo=np.maximum(lo,0);hi=np.minimum(hi,[w-1,h-1])
 if np.any(hi<lo):continue
 den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1])
 if abs(den)<1e-10:continue
 xx,yy=np.meshgrid(np.arange(lo[0],hi[0]+1)+.5,np.arange(lo[1],hi[1]+1)+.5)
 wa=((b[1]-c[1])*(xx-c[0])+(c[0]-b[0])*(yy-c[1]))/den
 wb=((c[1]-a[1])*(xx-c[0])+(a[0]-c[0])*(yy-c[1]))/den;wc=1-wa-wb
 z=wa*pos[ids[0],2]+wb*pos[ids[1],2]+wc*pos[ids[2],2]
 patch=depth[lo[1]:hi[1]+1,lo[0]:hi[0]+1];mask=(wa>=-1e-7)&(wb>=-1e-7)&(wc>=-1e-7)&(z>patch)
 if not np.any(mask):continue
 u=wa*uv[ids[0],0]+wb*uv[ids[1],0]+wc*uv[ids[2],0];v=wa*uv[ids[0],1]+wb*uv[ids[1],1]+wc*uv[ids[2],1]
 tx=np.clip((u*atlas.shape[1]).astype(int),0,atlas.shape[1]-1);ty=np.clip((v*atlas.shape[0]).astype(int),0,atlas.shape[0]-1)
 patch[mask]=z[mask];rgb[lo[1]:hi[1]+1,lo[0]:hi[0]+1][mask]=atlas[ty[mask],tx[mask]];hit[lo[1]:hi[1]+1,lo[0]:hi[0]+1][mask]=face
Image.fromarray(rgb).save(out/'fitted-front-unlit.png')
np.savez_compressed(out/'fitted-measurement.npz',position=pos,uv=uv,indices=idx,depth=depth,face=hit,extent=[xmin,xmax,ymin,ymax])
for label,extent in [('face',(-.075,.075,.690,.850)),('eyes',(-.065,.065,.785,.823)),('mouth',(-.045,.045,.721,.748))]:
 fig,ax=plt.subplots(figsize=(13,7));ax.imshow(rgb,extent=(xmin,xmax,ymin,ymax));ax.set_xlim(extent[:2]);ax.set_ylim(extent[2:]);ax.set_xticks(np.arange(extent[0],extent[1]+.0001,.005));ax.set_yticks(np.arange(extent[2],extent[3]+.0001,.002 if label!='face' else .010));ax.grid(alpha=.45,lw=.5);ax.tick_params(axis='x',rotation=90);ax.set_title('Actual V10 Meshy fitted geometry / original UV texture — canonical coordinates');fig.tight_layout();fig.savefig(out/('measured-'+label+'.png'),dpi=130);plt.close(fig)
print(json.dumps({'rendered':True,'geometryVertices':len(pos),'triangles':len(idx),'extent':[xmin,xmax,ymin,ymax]}))
