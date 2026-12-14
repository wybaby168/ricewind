"""Neutral static input for Mesh to MetaHuman. Run in the V19 Blender study.
Use centimeters in the FBX, Z up. Keep opaque, visible sclera and separate
dark irises. Eyelash cards, shiny caps, teeth and the hair must not obscure
the landmark tracking around the aperture."""
import bpy, json, sys
from pathlib import Path
from mathutils import Vector
from hashlib import sha256
out=Path(sys.argv[-1]).resolve()
out.mkdir(parents=True,exist_ok=True)
s=bpy.context.scene
s.frame_set(0)
targets=['Skin_And_Neck','Eyelid_Inner_Margins']+['Eye_'+i+'_'+m for i in ['Left','Right'] for m in ['Globe','Iris','Pupil']]
dg=bpy.context.evaluated_depsgraph_get()
bpy.ops.object.select_all(action='DESELECT')
results={}
for name in targets:
 src=bpy.data.objects[name]
 assert all(abs(k.value)<1e-5 for k in list(src.data.shape_keys.key_blocks)[1:])
 ev=src.evaluated_get(dg)
 mesh=bpy.data.meshes.new_from_object(ev,preserve_all_data_layers=True,depsgraph=dg)
 mesh.transform(src.matrix_world)
 mesh.materials.clear()
 target=bpy.data.objects.new('Target_'+name,mesh)
 s.collection.objects.link(target)
 target.select_set(True)
 mat=bpy.data.materials.new(name)
 rgba=(.58,.33,.245,1) if name=='Skin_And_Neck' else ((.83,.77,.73,1) if name.endswith('Globe') else (.052,.025,.017,1))
 mat.diffuse_color=rgba
 mesh.materials.append(mat)
 results[name]={'vertices':len(mesh.vertices),'triangles':len(mesh.loop_triangles)}
 if name.endswith('Globe'):
  pos=[v.co for v in mesh.vertices]
  results[name]['center_mm']=[round(500*(min(v[i] for v in pos)+max(v[i] for v in pos)),3) for i in range(3)]
bpy.context.view_layer.objects.active=bpy.data.objects['Target_Skin_And_Neck']
fbx=out/'HinakoNeutral.fbx'
bpy.ops.export_scene.fbx(filepath=str(fbx),use_selection=True,object_types={'MESH'},use_mesh_modifiers=True,global_scale=1.0,apply_unit_scale=True,apply_scale_options='FBX_SCALE_UNITS',axis_forward='-Y',axis_up='Z',mesh_smooth_type='FACE',bake_anim=False,path_mode='STRIP',use_triangles=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=str(fbx),use_anim=False)
imported=[o for o in bpy.context.scene.objects if o.type=='MESH']
assert len(imported)==len(targets)
for o in imported:
 name=o.name.removeprefix('Target_')
 assert results[name]['triangles']==len(o.data.polygons)
 if name=='Skin_And_Neck':
  size=[round(float(x)*1000,3) for x in o.dimensions]
  assert 150<size[0]<185 and 200<size[2]<245,size
report={'source':'V19 neutral game head, custom topology','unit':'mm','bounds':size,'parts':results,'FBX_SHA256':sha256(fbx.read_bytes()).hexdigest(),'roundtrip':True}
(out/'HinakoNeutral.json').write_text(json.dumps(report,indent=2)+'\n')
print('Verified FBX',size,'mm',len(imported),'pieces')
