"""Extract a head component from a single static Meshy GLB, preserving its source maps.

No geometry is smoothed or decimated. Triangles crossing the provisional lower cut are
retained so the runtime graft can later clip an exact shared neck boundary.
"""
import argparse
import copy
import hashlib
import json
import struct
from pathlib import Path
import numpy as np

parser=argparse.ArgumentParser()
parser.add_argument('source')
parser.add_argument('output')
parser.add_argument('--cut',type=float,default=.660)
args=parser.parse_args()
source=Path(args.source);raw=source.read_bytes();jlen=struct.unpack_from('<I',raw,12)[0];doc=json.loads(raw[20:20+jlen]);data=raw[28+jlen:]
assert len(doc['meshes'])==1 and len(doc['meshes'][0]['primitives'])==1
assert len(doc.get('skins',[]))==0
node=next(n for n in doc['nodes'] if n.get('mesh')==0)
assert node.get('matrix',np.eye(4).reshape(-1).tolist())==np.eye(4).reshape(-1).tolist(), 'Inspect non-identity model transform before extracting.'
types={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}
widths={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def accessor(index):
 a=doc['accessors'][index];v=doc['bufferViews'][a['bufferView']];dtype=np.dtype(types[a['componentType']]);width=widths[a['type']];start=v.get('byteOffset',0)+a.get('byteOffset',0)
 stride=v.get('byteStride',width*dtype.itemsize)
 return np.ndarray((a['count'],width),dtype=dtype,buffer=data,offset=start,strides=(stride,dtype.itemsize)).copy()
primitive=doc['meshes'][0]['primitives'][0];positions=accessor(primitive['attributes']['POSITION']);indices=accessor(primitive['indices']).reshape(-1,3)
minimum=positions.min(0);maximum=positions.max(0);centre=(minimum+maximum)/2;scale=1.9013540744781494/(maximum[1]-minimum[1]);cut_source=centre[1]+args.cut/scale
selected=indices[np.max(positions[indices,1],axis=1)>=cut_source];used=np.unique(selected);mapping=np.full(len(positions),-1,dtype=np.int32);mapping[used]=np.arange(len(used));selected=mapping[selected].astype(np.uint32)
result=copy.deepcopy(doc);binary=bytearray();result['bufferViews']=[];result['accessors']=[]
def view(blob,target=None):
 binary.extend(b'\0'*(-len(binary)%4));index=len(result['bufferViews']);v={'buffer':0,'byteOffset':len(binary),'byteLength':len(blob)}
 if target:v['target']=target
 result['bufferViews'].append(v);binary.extend(blob);return index
def new_accessor(array,template,target):
 a=copy.deepcopy(template);a['bufferView']=view(array.tobytes(),target);a.pop('byteOffset',None);a['count']=len(array)
 if a['type']=='VEC3' and ('min' in a or 'max' in a):a['min']=array.min(0).tolist();a['max']=array.max(0).tolist()
 else:a.pop('min',None);a.pop('max',None)
 result['accessors'].append(a);return len(result['accessors'])-1
new_primitive=copy.deepcopy(primitive)
for key,index in primitive['attributes'].items():new_primitive['attributes'][key]=new_accessor(accessor(index)[used],doc['accessors'][index],34962)
new_primitive['indices']=new_accessor(selected.reshape(-1,1),{'componentType':5125,'type':'SCALAR'},34963)
result['meshes'][0]['primitives']=[new_primitive]
for i,im in enumerate(doc.get('images',[])):
 v=doc['bufferViews'][im['bufferView']];start=v.get('byteOffset',0);result['images'][i]['bufferView']=view(data[start:start+v['byteLength']])
result['buffers']=[{'byteLength':len(binary)}]
result.setdefault('extras',{})['ricewind_head_extraction']={'source_sha256':hashlib.sha256(raw).hexdigest(),'source_canonical_centre':centre.tolist(),'source_canonical_scale':float(scale),'provisional_cut':args.cut,'no_decimation':True,'retained_crossing_triangles':True}
encoded=json.dumps(result,separators=(',',':')).encode();encoded+=b' '*(-len(encoded)%4);binary.extend(b'\0'*(-len(binary)%4));output=struct.pack('<III',0x46546c67,2,28+len(encoded)+len(binary))+struct.pack('<II',len(encoded),0x4e4f534a)+encoded+struct.pack('<II',len(binary),0x004e4942)+binary
destination=Path(args.output);destination.parent.mkdir(parents=True,exist_ok=True);destination.write_bytes(output)
report={'source':str(source.resolve()),'output':str(destination.resolve()),'source_sha256':hashlib.sha256(raw).hexdigest(),'output_sha256':hashlib.sha256(output).hexdigest(),'source_vertices':len(positions),'source_triangles':len(indices),'vertices':len(used),'triangles':len(selected),'bytes':len(output),'source_bounds':{'min':minimum.tolist(),'max':maximum.tolist()},'source_centre':centre.tolist(),'canonical_scale':float(scale),'cut_source_y':float(cut_source),'head_bounds':{'min':positions[used].min(0).tolist(),'max':positions[used].max(0).tolist()},'no_decimation':True,'texture_images_preserved':len(result.get('images',[]))}
destination.with_suffix('.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report,indent=2))
