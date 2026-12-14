"""Check all packed textures against the GLB buffer views, including both LOD studies.
blender -b art/hinako-v14.blend --python-exit-code 1 -P tests/verify-blender-v14.py
"""
from pathlib import Path
from hashlib import sha256
import json,struct,bpy,sys
edition=17 if '--v17' in sys.argv else 16 if '--v16' in sys.argv else 15 if '--v15' in sys.argv else 14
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
studies=[o for o in ms if o.data.shape_keys and o.name.startswith('Hinako_Head_')]
panels=[o for o in ms if o.data.shape_keys and o.name.startswith('Hair_')]
flyaways={o.name:len(o.data.splines) for o in sc.objects if o.type=='CURVE'}
assert len(flyaways)==4 and min(flyaways.values())>0
assert len(panels)==4 and all(set(o.data.shape_keys.key_blocks.keys())=={'Basis | Game','Sweep','Lift'} for o in panels)
assert all(not k.value for o in panels for k in o.data.shape_keys.key_blocks[1:])
assert len(ms)==20 and len(studies)==2
assert all(len(o.data.shape_keys.key_blocks)==(16 if edition==17 else 11 if edition==16 else 10) for o in studies)
assert sc['Assembly SHA256']==sha256((p/f'art/hinako-head-modules-v{edition}.glb').read_bytes()).hexdigest()
images=[im for im in bpy.data.images if im.source=='FILE']
actual=[sha256(im.packed_file.data).hexdigest() for im in images]
expected=hashes(f'src/assets/hinako-head-v{edition if edition>=16 else 13}.glb')+hashes(f'art/hinako-head-modules-v{edition}.glb')
ref=sc.objects['Front • Eyeline overlay']
assert ref.hide_render and ref.type=='EMPTY' and ref.data.packed_file
assert sc['Reference m per pixel']>0
expected.append(sha256((p/'src/references/hinako-head-reference-v7.png').read_bytes()).hexdigest())
if edition>=17:
    overlay=sc.objects['Front • V17 design overlay']
    assert overlay.hide_render and overlay.type=='EMPTY' and overlay.data.packed_file
    assert sc['V17 m per pixel']>0
    expected.append(sha256((p/'art/hinako-v17-design.png').read_bytes()).hexdigest())
assert sorted(actual)==sorted(expected)
assert all(im.size[0]>0 and im.size[1]>0 and im.filepath.startswith('//textures/') for im in images)
assert 'Bob • Chestnut fibres' in sc.objects['Hair_Fringe'].active_material.node_tree.nodes
data=dict(passed=True,version=bpy.app.version_string,sha256=sha256(Path(bpy.data.filepath).read_bytes()).hexdigest(),assemblySHA256=sc['Assembly SHA256'],parts=len(ms)-len(studies),editableGroom=len(panels),fineStrands=flyaways,studies=[dict(name=o.name,shapeKeys=[k.name for k in o.data.shape_keys.key_blocks])for o in studies],packedTextures=[dict(name=im.name,size=list(im.size),sha256=h)for im,h in zip(images,actual)],packedBytesMatchSources=True)
(p/f'validation-v{edition}/blender.json').write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
print('Validated',len(ms),'meshes and',len(actual),'packed originals')
