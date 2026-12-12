"""Verify geometric/UV invariants of the refined asset, including both LODs."""
import json, struct, hashlib
from pathlib import Path
import numpy as np
R=Path(__file__).resolve().parents[1]
def glb(path):
 raw=path.read_bytes();n=struct.unpack_from('<I',raw,12)[0];d=json.loads(raw[20:20+n]);bb=raw[28+n:]
 def a(i):
  q=d['accessors'][i];v=d['bufferViews'][q['bufferView']];dt=np.dtype({5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1'}[q['componentType']]);k={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[q['type']]
  return np.ndarray((q['count'],k),dtype=dt,buffer=bb,offset=v.get('byteOffset',0)+q.get('byteOffset',0),strides=(v.get('byteStride',k*dt.itemsize),dt.itemsize)).copy()
 def image_bytes(i):
  v=d['bufferViews'][d['images'][i]['bufferView']];o=v.get('byteOffset',0);return bb[o:o+v['byteLength']]
 return d,a,image_bytes,hashlib.sha256(raw).hexdigest()
source=R/'src/assets/hinako-head-v10.glb';target=R/'src/assets/hinako-head-v11.glb';before,bacc,bimage,bsha=glb(source);after,aacc,aimage,asha=glb(target)
checks=[];meshes=[]
def check(name,passed,detail=None):checks.append({'name':name,'passed':bool(passed),'detail':detail})
for bm,am in zip(before['meshes'],after['meshes']):
 b,a=bm['primitives'][0],am['primitives'][0];bp=bacc(b['attributes']['POSITION']).astype(float);ap=aacc(a['attributes']['POSITION']).astype(float);bn=bacc(b['attributes']['NORMAL']).astype(float);an=aacc(a['attributes']['NORMAL']).astype(float);bi=bacc(b['indices']).reshape(-1,3);ai=aacc(a['indices']).reshape(-1,3)
 name=am['name'];check(name+' exact authored triangle order',np.array_equal(bi,ai));check(name+' original UV coordinates',np.array_equal(bacc(b['attributes']['TEXCOORD_0']),aacc(a['attributes']['TEXCOORD_0'])));check(name+' finite positions and unit normals',np.isfinite(ap).all() and np.isfinite(an).all() and np.max(abs(np.linalg.norm(an,axis=1)-1))<2e-6)
 protected=(bp[:,1]<.720)&(bp[:,2]<.073);check(name+' unchanged neck attachment positions',np.array_equal(bp[protected],ap[protected]))
 _,inverse=np.unique(np.round(bp,7),axis=0,return_inverse=True);mins=np.full((inverse.max()+1,3),np.inf);maxs=-mins.copy();np.minimum.at(mins,inverse,ap);np.maximum.at(maxs,inverse,ap);duplicate_error=np.max(np.linalg.norm(maxs-mins,axis=1));check(name+' UV split positions stay welded',duplicate_error<2e-7,float(duplicate_error))
 f0=np.cross(bp[bi[:,1]]-bp[bi[:,0]],bp[bi[:,2]]-bp[bi[:,0]]);f1=np.cross(ap[ai[:,1]]-ap[ai[:,0]],ap[ai[:,2]]-ap[ai[:,0]]);area0=np.linalg.norm(f0,axis=1);area1=np.linalg.norm(f1,axis=1);meaningful=(area0>1e-12)&(area1>1e-12);reversed_count=int((np.sum(f0[meaningful]*f1[meaningful],axis=1)<0).sum());check(name+' no reversed nondegenerate faces',reversed_count==0,reversed_count)
 tex0=before['textures'][before['materials'][b['material']]['pbrMetallicRoughness']['baseColorTexture']['index']]['source'];tex1=after['textures'][after['materials'][a['material']]['pbrMetallicRoughness']['baseColorTexture']['index']]['source'];check(name+' exact original base colour image',bimage(tex0)==aimage(tex1))
 meshes.append({'name':name,'vertices':len(ap),'triangles':len(ai),'protectedNeckVertices':int(protected.sum()),'maximumDisplacementCanonical':float(np.linalg.norm(ap-bp,axis=1).max()),'degenerateTrianglesBeforeAtArea2Below1e-12':int((area0<=1e-12).sum()),'degenerateTrianglesAfterAtArea2Below1e-12':int((area1<=1e-12).sum()),'reversedNondegenerateFaces':reversed_count})
report={'sourceSHA256':bsha,'targetSHA256':asha,'target':str(target),'stage':'Geometry and authored data invariants; target may additionally include root PBR maps','checks':checks,'meshes':meshes,'passed':all(c['passed'] for c in checks),'limits':'Consistent winding and matching positions are structural checks. They do not certify artist-authored quad topology, every possible self-intersection, or an AAA art quality label.'}
(R/'validation-v11/sculpt/geometry-invariants.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report,indent=2))
if not report['passed']:raise SystemExit(1)
