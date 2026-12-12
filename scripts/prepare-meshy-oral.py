"""Split the generated Meshy oral kit into its existing upper/lower components.

The source is an exploded anatomy display. Fit the two arches from their native
incisor edges and sampled occlusal planes, not by pasting its bounding box into
the face. All triangles and UVs are retained. Only rigid placement, uniform
scale and a loss-limited JPEG encoding of the original colour map are applied.
"""
import argparse
import copy
import hashlib
import io
import json
import math
import struct
from pathlib import Path
import numpy as np
from PIL import Image

parser=argparse.ArgumentParser()
parser.add_argument('source')
parser.add_argument('output')
parser.add_argument('--report',required=True)
args=parser.parse_args()
source=Path(args.source);raw=source.read_bytes();jlen=struct.unpack_from('<I',raw,12)[0]
doc=json.loads(raw[20:20+jlen]);data=raw[28+jlen:]
types={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}
widths={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
def accessor(index):
    a=doc['accessors'][index];v=doc['bufferViews'][a['bufferView']];dtype=np.dtype(types[a['componentType']]);width=widths[a['type']]
    return np.ndarray((a['count'],width),dtype=dtype,buffer=data,
        offset=v.get('byteOffset',0)+a.get('byteOffset',0),
        strides=(v.get('byteStride',width*dtype.itemsize),dtype.itemsize)).copy()
assert len(doc['meshes'])==1 and len(doc['meshes'][0]['primitives'])==1
assert not doc.get('skins')
node=next(n for n in doc['nodes'] if n.get('mesh')==0)
assert not any(k in node for k in ['matrix','translation','rotation','scale'])
primitive=doc['meshes'][0]['primitives'][0]
arrays={name:accessor(index) for name,index in primitive['attributes'].items()}
pos=arrays['POSITION'];faces=accessor(primitive['indices']).reshape(-1,3)

# UV seams duplicate vertices; weld only for connected-component identification.
# Export still uses each untouched original UV vertex.
unique,inverse=np.unique(np.round(pos,6),axis=0,return_inverse=True)
parents=np.arange(len(unique))
def find(value):
    while parents[value]!=value:
        parents[value]=parents[parents[value]];value=parents[value]
    return value
for triangle in inverse[faces]:
    root=find(triangle[0])
    for vertex in triangle[1:]:parents[find(vertex)]=root
labels=np.array([find(i) for i in range(len(unique))])[inverse]
face_labels=labels[faces[:,0]]
components=[]
for label,count in sorted(zip(*np.unique(face_labels,return_counts=True)),key=lambda x:-x[1]):
    ids=np.flatnonzero(face_labels==label);vertices=np.unique(faces[ids]);points=pos[vertices]
    side='upper' if points[:,1].mean()>.06 else 'lower'
    assert np.all(points[:,1]>.06) if side=='upper' else np.all(points[:,1]<.06)
    components.append({'label':int(label),'faces':ids,'vertices':vertices,'side':side,
        'min':points.min(0),'max':points.max(0),'mean':points.mean(0)})

result={
    'asset':{'version':'2.0','generator':'Ricewind: retained Meshy oral kit, native components + anatomical placement'},
    'scene':0,'scenes':[{'nodes':[0,1]}],'nodes':[],'meshes':[],
    'materials':copy.deepcopy(doc['materials']),'textures':copy.deepcopy(doc['textures']),
    'images':copy.deepcopy(doc['images']),'samplers':copy.deepcopy(doc.get('samplers',[])),
    'accessors':[],'bufferViews':[],
}
binary=bytearray()
def add_view(blob,target=None):
    binary.extend(b'\0'*(-len(binary)%4));index=len(result['bufferViews'])
    v={'buffer':0,'byteOffset':len(binary),'byteLength':len(blob)}
    if target:v['target']=target
    result['bufferViews'].append(v);binary.extend(blob);return index
def add_accessor(array,type_name,component_type,target):
    q={'bufferView':add_view(array.tobytes(),target),'componentType':component_type,'count':len(array),'type':type_name}
    if type_name=='VEC3':q['min']=array.min(0).tolist();q['max']=array.max(0).tolist()
    result['accessors'].append(q);return len(result['accessors'])-1

reports={}
for side in ['upper','lower']:
    group=[c for c in components if c['side']==side]
    # Largest native component is gingiva/palate (upper) or gingiva/tongue (lower).
    soft_tissue=group[0]
    tooth_components=group[1:]
    teeth_ids=np.unique(np.concatenate([c['vertices'] for c in tooth_components]))
    teeth=pos[teeth_ids]
    occlusal=[]
    for zc in np.arange(-.15,.401,.05):
        vv=teeth[np.abs(teeth[:,2]-zc)<.025]
        if len(vv)<50:continue
        y=float(np.quantile(vv[:,1],.08 if side=='upper' else .92))
        occlusal.append([float(zc),y,len(vv)])
    samples=np.array(occlusal)
    # Incisal surface in this generated kit is visible from the front; its
    # source presentation has upper/lower pitches of roughly +13/-27 degrees.
    slope,intercept=np.polyfit(samples[:,0],samples[:,1],1)
    theta=float(np.arctan(slope));c,s=math.cos(theta),math.sin(theta)
    rotation=np.array([[1,0,0],[0,c,-s],[0,s,c]])
    selected_faces=np.concatenate([g['faces'] for g in group]);used=np.unique(faces[selected_faces])
    points=pos[used];rotated=points@rotation.T
    xcentre=float((points[:,0].min()+points[:,0].max())/2)
    target_width=.062 if side=='upper' else .059
    scale=target_width/float(points[:,0].max()-points[:,0].min())
    central=[co for co in tooth_components if abs(co['mean'][0])<.13 and co['mean'][2]>.25]
    central_ids=np.unique(np.concatenate([co['vertices'] for co in central]))
    central_rotated=pos[central_ids]@rotation.T
    anchor_y=float(np.quantile(central_rotated[:,1],.015 if side=='upper' else .985))
    tooth_rotated=teeth@rotation.T
    anchor_z=float(tooth_rotated[:,2].max())
    target_edge_y=.7315 if side=='upper' else .7310
    target_front_z=.094 if side=='upper' else .0925
    translation=np.array([-xcentre*scale,target_edge_y-anchor_y*scale,target_front_z-anchor_z*scale])
    canonical=(rotated*scale+translation).astype(np.float32)
    attributes={}
    for attr,values in arrays.items():
        content=values[used].copy()
        if attr=='POSITION':content=canonical
        elif attr=='NORMAL':content=(content@rotation.T).astype(np.float32)
        original=doc['accessors'][primitive['attributes'][attr]]
        attributes[attr]=add_accessor(content,original['type'],original['componentType'],34962)
    remap=np.full(len(pos),-1,dtype=np.int32);remap[used]=np.arange(len(used))
    local_faces=remap[faces[selected_faces]].astype(np.uint32)
    indices=add_accessor(local_faces.reshape(-1,1),'SCALAR',5125,34963)
    name='Hinako_Meshy_UpperArch' if side=='upper' else 'Hinako_Meshy_LowerArchAndTongue'
    result['nodes'].append({'name':name,'mesh':len(result['meshes'])})
    result['meshes'].append({'name':name,'primitives':[{'attributes':attributes,'indices':indices,'material':0,'mode':4}]})
    tooth_canonical=tooth_rotated*scale+translation
    central_canonical=central_rotated*scale+translation
    reports[side]={
        'name':name,'triangles':len(selected_faces),'vertices':len(used),
        'nativeConnectedComponents':len(group),'nativeSoftTissueComponentFaces':len(soft_tissue['faces']),
        'nativeToothComponents':len(tooth_components),
        'sourceBounds':{'min':points.min(0).tolist(),'max':points.max(0).tolist()},
        'fittedOcclusalSamplesZYCount':occlusal,'occlusalSlope':float(slope),
        'sourceToCanonicalRotationX':theta,'sourceToCanonicalUniformScale':scale,'sourceToCanonicalTranslation':translation.tolist(),
        'anchor':'Native central incisor edge percentile plus most anterior enamel surface; width uses complete arch',
        'targetWidth':target_width,'targetIncisorEdgeY':target_edge_y,'targetMostAnteriorEnamelZ':target_front_z,
        'boundsCanonical':{'min':canonical.min(0).tolist(),'max':canonical.max(0).tolist()},
        'teethBoundsCanonical':{'min':tooth_canonical.min(0).tolist(),'max':tooth_canonical.max(0).tolist()},
        'centralIncisorsBoundsCanonical':{'min':central_canonical.min(0).tolist(),'max':central_canonical.max(0).tolist()},
        'sourceComponentIds':[co['label'] for co in group],
    }

texture_report=[]
for i,im in enumerate(doc['images']):
    v=doc['bufferViews'][im['bufferView']];offset=v.get('byteOffset',0)
    image_bytes=data[offset:offset+v['byteLength']]
    image=Image.open(io.BytesIO(image_bytes)).convert('RGB')
    buffer=io.BytesIO();image.save(buffer,format='JPEG',quality=94,subsampling=0,optimize=True)
    compressed=buffer.getvalue();result['images'][i]={'bufferView':add_view(compressed),'mimeType':'image/jpeg','name':'Original Meshy N1 colour map'}
    texture_report.append({'width':image.width,'height':image.height,'sourceBytes':len(image_bytes),'outputBytes':len(compressed),'encoding':'JPEG quality94 4:4:4, unchanged UV and colour design'})
result['buffers']=[{'byteLength':len(binary)}]
meta={'task_id':'01a263d1-4e7a-7043-b873-08ba0b7e9845','source_sha256':hashlib.sha256(raw).hexdigest(),
    'canonical_frame':'same centred full-body frame as retained Meshy head; Y up, +Z front',
    'source_triangles':len(faces),'retained_triangles':sum(r['triangles'] for r in reports.values()),
    'native_parts_preserved':True,'no_remesh':True,'placement':reports,
    'jaw_pivot':[0,.755,-.025],'jaw_max_rotation_x':.065}
result['extras']={'ricewindOralKit':meta}
encoded=json.dumps(result,separators=(',',':')).encode();encoded+=b' '*(-len(encoded)%4);binary.extend(b'\0'*(-len(binary)%4))
output=struct.pack('<III',0x46546c67,2,28+len(encoded)+len(binary))+struct.pack('<II',len(encoded),0x4e4f534a)+encoded+struct.pack('<II',len(binary),0x004e4942)+binary
destination=Path(args.output);destination.parent.mkdir(parents=True,exist_ok=True);destination.write_bytes(output)
report={'source':str(source.resolve()),'output':str(destination.resolve()),**meta,
    'output_sha256':hashlib.sha256(output).hexdigest(),'source_bytes':len(raw),'output_bytes':len(output),'textures':texture_report,
    'limitations':['AI-generated tooth forms are not a dental scan. Fit is conservative for small speech openings.',
        'Tongue is part of the native lower soft-tissue component and is retained with the lower arch.',
        'Head occlusion and lip-to-tooth alignment must be checked in the composed model.']}
report_path=Path(args.report);report_path.parent.mkdir(parents=True,exist_ok=True);report_path.write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps({'output':str(destination),'bytes':len(output),'triangles':meta['retained_triangles'],
    'placement':{side:{k:r[k] for k in ['sourceToCanonicalRotationX','boundsCanonical','centralIncisorsBoundsCanonical']} for side,r in reports.items()}},indent=2))
