"""Verify winding of both production head LODs and unchanged Meshy source faces."""
import json, struct, hashlib
from pathlib import Path
import numpy as np
from scipy.spatial import cKDTree

root=Path(__file__).resolve().parents[1]
source=root/'src/assets/hinako-bald-raw-v10.glb'
output=root/'src/assets/hinako-head-v10.glb'
def load(file,name=None):
    raw=file.read_bytes();length=struct.unpack_from('<I',raw,12)[0]
    document=json.loads(raw[20:20+length]);binary=raw[28+length:]
    def attribute(index):
        a=document['accessors'][index];v=document['bufferViews'][a['bufferView']]
        dtype={5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1'}[a['componentType']]
        size={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
        return np.ndarray((a['count'],size),dtype=dtype,buffer=binary,
            offset=v.get('byteOffset',0)+a.get('byteOffset',0),
            strides=(v.get('byteStride',size*np.dtype(dtype).itemsize),np.dtype(dtype).itemsize)).copy()
    mesh=next(m for m in document['meshes'] if name is None or m['name'].startswith(name))
    primitive=mesh['primitives'][0]
    return attribute(primitive['attributes']['POSITION']),attribute(primitive['indices']).reshape(-1,3)
def welded_ids(positions):
    keys={}
    return np.array([keys.setdefault(tuple(np.round(p,7)),len(keys)) for p in positions])
def topology(positions,triangles):
    edges={};ids=welded_ids(positions)
    for face in ids[triangles]:
        for a,b in zip(face,np.roll(face,-1)):
            edges.setdefault(tuple(sorted([a,b])),[]).append((int(a),int(b)))
    return {'verticesWithUVSplits':len(positions),'triangles':len(triangles),
        'boundaryEdges':sum(len(e)==1 for e in edges.values()),
        'nonManifoldEdgesWithMoreThanTwoFaces':sum(len(e)>2 for e in edges.values()),
        'inconsistentSharedEdges':sum(len(e)==2 and e[0]==e[1] for e in edges.values())}
raw,raw_triangles=load(source);raw=raw*.375+np.array([0,.7619297528266906,.007])
high,high_triangles=load(output,'Hinako_Head_High');low,low_triangles=load(output,'Hinako_Head_Low')
raw_ids=welded_ids(raw);distance,nearest=cKDTree(raw).query(high)
table={tuple(sorted(ids)):i for i,ids in enumerate(raw_ids[raw_triangles])}
matched=0;reversed_faces=0
for face,ids in zip(high_triangles,raw_ids[nearest[high_triangles]]):
    original=table.get(tuple(sorted(ids)))
    if original is None or distance[face].max()>1e-6:continue
    raw_face=raw_triangles[original]
    before=np.cross(raw[raw_face[1]]-raw[raw_face[0]],raw[raw_face[2]]-raw[raw_face[0]])
    after=np.cross(high[face[1]]-high[face[0]],high[face[2]]-high[face[0]])
    matched+=1;reversed_faces+=int(np.dot(before,after)<0)
report={'sourceSHA256':hashlib.sha256(source.read_bytes()).hexdigest(),
    'headSHA256':hashlib.sha256(output.read_bytes()).hexdigest(),
    'high':topology(high,high_triangles),'low':topology(low,low_triangles),
    'unchangedSourceFacesCompared':matched,'unchangedSourceFacesReversed':reversed_faces,
    'scope':'Winding/topology only. FrontSide rendered portraits are separately inspected.'}
report['passed']=reversed_faces==0 and all(report[lod]['inconsistentSharedEdges']==0 and report[lod]['nonManifoldEdgesWithMoreThanTwoFaces']==0 for lod in ['high','low'])
(root/'validation-v10/bald-head/winding-audit.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps(report,indent=2))
if not report['passed']:raise SystemExit(1)
