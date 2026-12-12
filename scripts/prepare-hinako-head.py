"""Package the user's original Meshy high-detail head without changing its geometry.

Keep its native colour/UVs and fine geometry. Re-encode the existing JPEG colour
for delivery, and use a stable non-metallic material rather than the generated
metallic/roughness map. The source normal map is not needed on this dense mesh.
"""
import argparse, copy, hashlib, io, json, struct
from pathlib import Path
from PIL import Image

p=argparse.ArgumentParser();p.add_argument('source');p.add_argument('output');a=p.parse_args()
raw=Path(a.source).read_bytes();length=struct.unpack_from('<I',raw,12)[0]
doc=json.loads(raw[20:20+length]);binary=raw[28+length:];result=copy.deepcopy(doc)
material=result['materials'][0];texindex=material['pbrMetallicRoughness']['baseColorTexture']['index']
imindex=result['textures'][texindex]['source'];im=result['images'][imindex];view=result['bufferViews'][im['bufferView']]
image=Image.open(io.BytesIO(binary[view.get('byteOffset',0):view.get('byteOffset',0)+view['byteLength']])).convert('RGB')
out=io.BytesIO();image.save(out,format='JPEG',quality=94,subsampling=0,optimize=True);colour=out.getvalue()
material['pbrMetallicRoughness']={'baseColorTexture':{'index':0},'baseColorFactor':[1,1,1,1],'metallicFactor':0,'roughnessFactor':.86}
material.pop('normalTexture',None);material.pop('occlusionTexture',None);material.pop('emissiveTexture',None)
material['doubleSided']=True;material['emissiveFactor']=[0,0,0]
result['textures']=[{'source':0,'sampler':0}];result['samplers']=[{'magFilter':9729,'minFilter':9987,'wrapS':10497,'wrapT':10497}]
used={x['bufferView'] for x in result['accessors'] if 'bufferView' in x};packed=bytearray();views=[];mapping={}
for index in sorted(used):
    old=result['bufferViews'][index];packed.extend(b'\0'*(-len(packed)%4));mapping[index]=len(views)
    new=copy.deepcopy(old);new['buffer']=0;new['byteOffset']=len(packed);views.append(new)
    start=old.get('byteOffset',0);packed.extend(binary[start:start+old['byteLength']])
for accessor in result['accessors']:
    if 'bufferView' in accessor:accessor['bufferView']=mapping[accessor['bufferView']]
packed.extend(b'\0'*(-len(packed)%4));views.append({'buffer':0,'byteOffset':len(packed),'byteLength':len(colour)});packed.extend(colour)
result['images']=[{'name':'Original Meshy high-detail head colour','mimeType':'image/jpeg','bufferView':len(views)-1}]
result['bufferViews']=views;result['buffers']=[{'byteLength':len(packed)}]
result.setdefault('extras',{})['ricewind_head_delivery']={'source_task':'8e85b4c1-b43b-4e0d-aa0a-5bbaa101e0b7','source_sha256':hashlib.sha256(raw).hexdigest(),'geometry_unchanged':True,'original_colour_dimensions':list(image.size),'colour_encoding':'JPEG 94, original 4K UV, no repainting','normal_map':'omitted; native high-detail geometry supplies surface normals'}
encoded=json.dumps(result,ensure_ascii=False,separators=(',',':')).encode();encoded+=b' '*(-len(encoded)%4);packed.extend(b'\0'*(-len(packed)%4))
glb=struct.pack('<III',0x46546c67,2,28+len(encoded)+len(packed))+struct.pack('<II',len(encoded),0x4e4f534a)+encoded+struct.pack('<II',len(packed),0x004e4942)+packed
destination=Path(a.output);destination.parent.mkdir(parents=True,exist_ok=True);destination.write_bytes(glb)
report={'source':str(Path(a.source).resolve()),'output':str(destination.resolve()),'geometry_unchanged':True,'source_bytes':len(raw),'bytes':len(glb),'base_colour_bytes':len(colour),'base_colour_dimensions':list(image.size),'sha256':hashlib.sha256(glb).hexdigest()}
destination.with_suffix('.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report))
