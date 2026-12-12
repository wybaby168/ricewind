"""Check neutral upper/lower overlap on the actual prepared oral triangles."""
import hashlib
import json
import struct
from pathlib import Path
import numpy as np

root=Path(__file__).resolve().parents[1]
asset=root/'src/assets/hinako-oral.glb';raw=asset.read_bytes()
jlen=struct.unpack_from('<I',raw,12)[0];doc=json.loads(raw[20:20+jlen]);data=raw[28+jlen:]
types={5123:np.uint16,5125:np.uint32,5126:np.float32};widths={'SCALAR':1,'VEC2':2,'VEC3':3}
def accessor(index):
    a=doc['accessors'][index];v=doc['bufferViews'][a['bufferView']]
    dtype=np.dtype(types[a['componentType']]);width=widths[a['type']]
    return np.ndarray((a['count'],width),dtype=dtype,buffer=data,
        offset=v.get('byteOffset',0)+a.get('byteOffset',0),
        strides=(v.get('byteStride',width*dtype.itemsize),dtype.itemsize)).copy()

size=256;bounds=[-.032,.032,.03,.097];buffers=[]
for mesh_index,mesh in enumerate(doc['meshes']):
    primitive=mesh['primitives'][0];p=accessor(primitive['attributes']['POSITION'])
    faces=accessor(primitive['indices']).reshape(-1,3)
    screen=np.column_stack(((p[:,0]-bounds[0])/(bounds[1]-bounds[0])*(size-1),
        (p[:,2]-bounds[2])/(bounds[3]-bounds[2])*(size-1)))
    buffer=np.full((size,size),np.inf if mesh_index==0 else -np.inf)
    for ids in faces:
        s=screen[ids];lo=np.maximum(np.floor(s.min(0)).astype(int),0)
        hi=np.minimum(np.ceil(s.max(0)).astype(int),size-1)
        if np.any(hi<lo):continue
        xx,zz=np.meshgrid(np.arange(lo[0],hi[0]+1),np.arange(lo[1],hi[1]+1))
        a,b,c=s;det=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1])
        if abs(det)<1e-12:continue
        wa=((b[1]-c[1])*(xx-c[0])+(c[0]-b[0])*(zz-c[1]))/det
        wb=((c[1]-a[1])*(xx-c[0])+(a[0]-c[0])*(zz-c[1]))/det;wc=1-wa-wb
        yy=wa*p[ids[0],1]+wb*p[ids[1],1]+wc*p[ids[2],1]
        previous=buffer[lo[1]:hi[1]+1,lo[0]:hi[0]+1]
        mask=(wa>=0)&(wb>=0)&(wc>=0)&((yy<previous) if mesh_index==0 else (yy>previous))
        previous[mask]=yy[mask]
    buffers.append(buffer)

valid=np.isfinite(buffers[0])&np.isfinite(buffers[1]);gap=buffers[0]-buffers[1]
location=np.unravel_index(np.argmin(np.where(valid,gap,np.inf)),gap.shape)
world=[bounds[0]+location[1]/(size-1)*(bounds[1]-bounds[0]),
    bounds[2]+location[0]/(size-1)*(bounds[3]-bounds[2])]
report={'source':str(asset),'sourceSHA256':hashlib.sha256(raw).hexdigest(),
    'method':'256x256 X/Z raster of native upper minimum Y and native lower maximum Y; all teeth and soft tissue included',
    'overlapSamples':int(valid.sum()),'minVerticalClearance':float(gap[valid].min()),
    'penetratingSamplesOver0_1mm':int((valid&(gap<-.0001)).sum()),
    'minimumAtXZ':world,'upperY':float(buffers[0][location]),'lowerY':float(buffers[1][location]),
    'limits':'Discrete geometric clearance check, not an aesthetic or anatomical-quality acceptance'}
(root/'validation-v7/oral-clearance.json').write_text(json.dumps(report,indent=2)+'\n')
assert report['penetratingSamplesOver0_1mm']==0,report
assert report['minVerticalClearance']>.0001,report
print(json.dumps(report,indent=2))
