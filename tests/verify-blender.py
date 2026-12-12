"""Check all packed textures against the GLB buffer views, including both LOD studies.
blender -b art/hinako-v12.blend --python-exit-code 1 -P tests/verify-blender.py
"""
from pathlib import Path
from hashlib import sha256
import json,struct,bpy
p=Path(__file__).resolve().parents[1]
def hashes(file):
 blob=(p/file).read_bytes()
 n=struct.unpack_from('<I',blob,12)[0]
 doc=json.loads(blob[20:20+n])
 imgs=[]
 for im in doc['images']:
  v=doc['bufferViews'][im['bufferView']]
  start=28+n+v.get('byteOffset',0)
  imgs.append(sha256(blob[start:start+v['byteLength']]).hexdigest())
 return imgs
sc=bpy.context.scene
ms=[o for o in sc.objects if o.type=='MESH']
studies=[o for o in ms if o.data.shape_keys]
assert len(ms)==20 and len(studies)==2
assert all(len(o.data.shape_keys.key_blocks)==6 for o in studies)
assert sc['Assembly SHA256']==sha256((p/'art/hinako-head-modules-v12.glb').read_bytes()).hexdigest()
images=[im for im in bpy.data.images if im.source=='FILE']
actual=[sha256(im.packed_file.data).hexdigest() for im in images]
expected=hashes('src/assets/hinako-head-v12.glb')+hashes('art/hinako-head-modules-v12.glb')
assert sorted(actual)==sorted(expected)
assert all(im.size[0]>0 and im.size[1]>0 and im.filepath.startswith('//textures/') for im in images)
assert 'Bob • Chestnut fibres' in sc.objects['Hair_Fringe'].active_material.node_tree.nodes
data=dict(passed=True,version=bpy.app.version_string,sha256=sha256(Path(bpy.data.filepath).read_bytes()).hexdigest(),assemblySHA256=sc['Assembly SHA256'],parts=len(ms)-len(studies),studies=[dict(name=o.name,shapeKeys=[k.name for k in o.data.shape_keys.key_blocks])for o in studies],packedTextures=[dict(name=im.name,size=list(im.size),sha256=h)for im,h in zip(images,actual)],packedBytesMatchSources=True)
(p/'validation-v12/blender.json').write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
print('Validated',len(ms),'meshes and',len(actual),'packed originals')
