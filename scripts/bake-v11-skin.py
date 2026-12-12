"""Bake restrained physical skin data into the existing native UV layout.

This creates NEW technical roughness and tangent-space normal maps. It never
resamples, repaints or replaces the original N1 colour image. Canonical-space
signals are evaluated before UV rasterization so UV islands do not get unrelated
noise. These are subtle authored shader data, not a scanned skin/SSS claim.
"""
import argparse, hashlib, io, json, struct
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt

ROOT = Path(__file__).resolve().parents[1]
p = argparse.ArgumentParser()
p.add_argument('--input', required=True)
p.add_argument('--output', required=True)
p.add_argument('--size', type=int, default=2048)
p.add_argument('--report', default=str(ROOT/'validation-v11/skin/material-bake.json'))
args = p.parse_args()
source, output = Path(args.input), Path(args.output)
original = source.read_bytes()
jn = struct.unpack_from('<I', original, 12)[0]
g = json.loads(original[20:20+jn])
binary = bytearray(original[28+jn:])
types = {5126:np.float32,5125:np.uint32,5123:np.uint16,5121:np.uint8}
sizes = {'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
def array(index):
    a=g['accessors'][index];v=g['bufferViews'][a['bufferView']]
    dt=types[a['componentType']];size=sizes[a['type']]
    stride=v.get('byteStride',np.dtype(dt).itemsize*size)
    return np.ndarray((a['count'],size),dtype=dt,buffer=binary,
                      offset=v.get('byteOffset',0)+a.get('byteOffset',0),
                      strides=(stride,np.dtype(dt).itemsize)).copy()
hi = next(n for n in g['nodes'] if n.get('extras',{}).get('hinakoSourceLOD')=='high')
if any(k in hi for k in ['matrix','translation','rotation','scale']):
    raise RuntimeError('Skin bake expects the already baked canonical head coordinates.')
prim=g['meshes'][hi['mesh']]['primitives'][0]
xyz=array(prim['attributes']['POSITION']).astype(np.float64)
nrm=array(prim['attributes']['NORMAL']).astype(np.float64)
uv=array(prim['attributes']['TEXCOORD_0']).astype(np.float64)
idx=array(prim['indices']).ravel().astype(np.int64).reshape(-1,3)
N=args.size
rough=np.full((N,N),.69,dtype=np.float32)
normal=np.zeros((N,N,3),dtype=np.float32);normal[:,:,2]=1
covered=np.zeros((N,N),dtype=bool)
def smooth(a,b,x):
    t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def region(x,y,cx,cy,sx,sy):
    return np.exp(-.5*(((x-cx)/sx)**2+((y-cy)/sy)**2))
def signal(pos, norms, tangent, bitangent):
    x,y,z=pos.T;front=smooth(.038,.075,z)
    cheek=np.maximum(region(x,y,-.044,.766,.027,.027),region(x,y,.044,.766,.027,.027))*front
    nose=region(x,y,0,.780,.018,.021)*front
    forehead=region(x,y,0,.845,.052,.025)*front
    # A narrow curved lip field; corners have continuous falloff into skin.
    lip_centre=.7339+.0038*(np.clip(np.abs(x)/.030,0,1)**1.7)
    lips=np.exp(-.5*((y-lip_centre)/.0038)**2)*(1-smooth(.022,.033,np.abs(x)))*front
    face=smooth(.714,.739,y)*(1-smooth(.877,.904,y))*front
    r=.685-.032*cheek-.102*nose-.060*forehead-.202*lips
    r+=.007*np.sin(x*410+y*283+z*193)*face
    # Micrometre-scale relief. No macro wrinkle pattern is added to the sculpt.
    freq=np.array([[1.,.23,.37],[-.31,.91,.42],[.55,.38,-.83]])*5200.
    phase=pos@freq.T+np.array([.17,2.71,1.43])
    amplitude=2.1e-6*face*(1-.88*lips)
    gradient=(np.cos(phase)*np.array([1.,.63,.42]))@freq
    gradient*=amplitude[:,None]
    perturb=norms-gradient
    perturb/=np.linalg.norm(perturb,axis=1)[:,None]
    tn=np.stack([(perturb*tangent).sum(axis=1),(perturb*bitangent).sum(axis=1),(perturb*norms).sum(axis=1)],axis=1)
    tn/=np.linalg.norm(tn,axis=1)[:,None]
    return np.clip(r,.43,.72),tn

for tri in idx:
    q=uv[tri]*N-.5
    lo=np.maximum(np.floor(q.min(axis=0)).astype(int),0)
    high=np.minimum(np.ceil(q.max(axis=0)).astype(int),N-1)
    if np.any(high<lo):continue
    a,b,c=q;den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1])
    if abs(den)<1e-9:continue
    X,Y=np.meshgrid(np.arange(lo[0],high[0]+1),np.arange(lo[1],high[1]+1))
    wa=((b[1]-c[1])*(X-c[0])+(c[0]-b[0])*(Y-c[1]))/den
    wb=((c[1]-a[1])*(X-c[0])+(a[0]-c[0])*(Y-c[1]))/den
    wc=1-wa-wb;inside=(wa>=-1e-7)&(wb>=-1e-7)&(wc>=-1e-7)
    if not inside.any():continue
    weights=np.stack([wa[inside],wb[inside],wc[inside]],axis=1)
    pos=weights@xyz[tri];norms=weights@nrm[tri]
    norms/=np.maximum(np.linalg.norm(norms,axis=1)[:,None],1e-12)
    e1,e2=xyz[tri[1]]-xyz[tri[0]],xyz[tri[2]]-xyz[tri[0]]
    duv1,duv2=uv[tri[1]]-uv[tri[0]],uv[tri[2]]-uv[tri[0]]
    det=duv1[0]*duv2[1]-duv1[1]*duv2[0]
    if abs(det)<1e-12:continue
    rawt=(e1*duv2[1]-e2*duv1[1])/det
    rawb=(-e1*duv2[0]+e2*duv1[0])/det
    tangent=rawt[None,:]-norms*(norms@rawt)[:,None]
    tangent/=np.maximum(np.linalg.norm(tangent,axis=1)[:,None],1e-12)
    bitangent=np.cross(norms,tangent)
    bitangent*=np.where((bitangent@rawb)<0,-1,1)[:,None]
    rr,nn=signal(pos,norms,tangent,bitangent)
    xx,yy=X[inside],Y[inside];rough[yy,xx]=rr;normal[yy,xx]=nn;covered[yy,xx]=True

# Standard padding through eight texels keeps trilinear/mip filtering off seams.
dist,nearest=distance_transform_edt(~covered,return_indices=True)
padding=(~covered)&(dist<=8)
rough[padding]=rough[nearest[0][padding],nearest[1][padding]]
normal[padding]=normal[nearest[0][padding],nearest[1][padding]]
mr=np.zeros((N,N,3),np.uint8);mr[:,:,0]=255;mr[:,:,1]=np.rint(rough*255).astype(np.uint8)
nm=np.rint(np.clip(normal*.5+.5,0,1)*255).astype(np.uint8)
reportdir=Path(args.report).parent;reportdir.mkdir(parents=True,exist_ok=True)
def png(a):
    stream=io.BytesIO();Image.fromarray(a).save(stream,format='PNG',compress_level=9);return stream.getvalue()
encoded=[png(mr),png(nm)]
maps=[]
g.setdefault('samplers',[]);sampler=len(g['samplers'])
g['samplers'].append({'magFilter':9729,'minFilter':9987,'wrapS':33071,'wrapT':33071})
g.setdefault('images',[]);g.setdefault('textures',[])
for label,data in zip(['Regional_Roughness_Linear','Fine_Skin_Normal_Linear'],encoded):
    binary.extend(bytes((-len(binary))%4));bv=len(g['bufferViews'])
    g['bufferViews'].append({'buffer':0,'byteOffset':len(binary),'byteLength':len(data)})
    binary.extend(data);im=len(g['images'])
    g['images'].append({'name':'Hinako_V11_'+label,'bufferView':bv,'mimeType':'image/png'})
    ti=len(g['textures']);g['textures'].append({'sampler':sampler,'source':im})
    maps.append({'texture':ti,'image':im,'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest()})
mat=g['materials'][prim['material']]
mat['name']='Hinako_V11_Refined_Skin_PBR'
mat['pbrMetallicRoughness']['roughnessFactor']=1.
mat['pbrMetallicRoughness']['metallicFactor']=0.
mat['pbrMetallicRoughness']['metallicRoughnessTexture']={'index':maps[0]['texture']}
mat['normalTexture']={'index':maps[1]['texture'],'scale':.42}
mat.setdefault('extras',{})['hinakoSurface']={'version':11,'albedo':'Original N1 encoded bytes and UVs preserved','dataMaps':'New deterministic canonical-space regional roughness and micrometre detail normal','normalScale':.42,'sss':False}
binary.extend(bytes((-len(binary))%4));g['buffers'][0]['byteLength']=len(binary)
j=json.dumps(g,separators=(',',':'),ensure_ascii=False).encode();j+=b' '*((-len(j))%4)
result=struct.pack('<III',0x46546c67,2,28+len(j)+len(binary))+struct.pack('<II',len(j),0x4e4f534a)+j+struct.pack('<II',len(binary),0x004e4942)+binary
output.parent.mkdir(parents=True,exist_ok=True);output.write_bytes(result)
report={'version':11,'input':str(source),'output':str(output),'sourceSHA256':hashlib.sha256(original).hexdigest(),'outputSHA256':hashlib.sha256(result).hexdigest(),'bytes':len(result),'mapSize':[N,N],'coveredPixels':int(covered.sum()),'paddingTexels':8,'dataMaps':maps,'roughnessRange':[float(rough[covered].min()),float(rough[covered].max())],'baseColorEncodedBytesPreserved':True,'meshBuffersUnchanged':True,'uvsUnchanged':True,'normalScale':.42,'detailHeightAmplitudeCanonical':2.1e-6,'claims':'Authored procedural PBR maps; not scanned skin, not subsurface scattering.'}
Path(args.report).write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps(report,indent=2))
