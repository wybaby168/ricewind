"""Attach solved shape keys to the portrait studio, preserving its strand groom."""
from pathlib import Path
import bpy, sys, json, math, hashlib, struct
import numpy as np
from mathutils.kdtree import KDTree
from mathutils import Vector
root=Path(__file__).resolve().parents[2]
out=Path(sys.argv[sys.argv.index('--')+1]).resolve()
scene=bpy.context.scene
assert scene.camera and scene.render.engine=='CYCLES'
collection=next(c for c in scene.collection.children if c.name.startswith('01'))
old={o.name:o for o in collection.objects if o.type=='MESH'}
assert len(old)==18
known=set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=str(out/'Hinako-poses.glb'),merge_vertices=False)
created=[o for o in bpy.data.objects if o not in known]
byname={o.name.split('.')[0]:o for o in created if o.type=='MESH'}
assert set(old)==set(byname)
manifest=json.loads((root/'art/hinako-head-modules-v24.json').read_text())
modules=manifest['modules']
expected={m['name']:(m['vertices'],m['triangles']) for m in modules}
keys={}
for name,ob in byname.items():
 src=old[name]
 # The new lid cut changes the number of cut faces. Verify the evaluated game
 # topology directly, including all 18 modules and the updated forelocks.
 assert (len(ob.data.vertices),len(ob.data.polygons))==expected[name],name
 if name.startswith('Hair_'):
  if name=='Hair_Fringe':
   assert len(src.data.vertices)==len(ob.data.vertices)
   tree=KDTree(len(src.data.vertices))
   for v in src.data.vertices:tree.insert(v.co,v.index)
   tree.balance()
   delta=[v.co-src.data.vertices[v.index].co for v in ob.data.vertices]
   strand=bpy.data.objects['Hair_Fringe • silhouette']
   for spline in strand.data.splines:
    for pt in list(spline.points)+list(spline.bezier_points):
     x=pt.co.xyz
     neighbours=tree.find_n(x,5)
     weights=[1./(dist*dist+1.e-6) for pos,i,dist in neighbours]
     offset=sum((delta[i]*w for (_,i,_),w in zip(neighbours,weights)),Vector())/sum(weights)
     pt.co.xyz=x+offset
   for v,d in zip(src.data.vertices,delta):v.co+=d
   src.data.update()
  continue
 assert ob.data.shape_keys and ob.data.shape_keys.animation_data.action
 assert all(abs(v)<1e-6 for row in src.matrix_world-ob.matrix_world for v in row)
 ob.data.materials.clear()
 for mat in src.data.materials:ob.data.materials.append(mat)
 keys[name]=[k.name for k in ob.data.shape_keys.key_blocks][1:]
 for c in list(ob.users_collection):c.objects.unlink(ob)
 collection.objects.link(ob)
 ob.parent=src.parent
 bpy.data.objects.remove(src,do_unlink=True)
 ob.name=name
# GLB exporter remaps indices into the same first-use order as the poses.
# Keep a common lid mesh so edits and blink keys share the tear boundary.
margins=byname['Eyelid_Inner_Margins']
assert len(manifest['lidGroups'])==19
for label,ids in manifest['lidGroups'].items():
 assert ids and min(ids)>=0 and max(ids)<len(margins.data.vertices)
 grp=margins.vertex_groups.new(name=label)
 grp.add(ids,1.,'REPLACE')
 assert all(grp.weight(i)>.99 for i in ids)
for o in created:
 if o.type!='MESH' or o.name.startswith('Hair_'):bpy.data.objects.remove(o,do_unlink=True)
for o in collection.objects:
 if o.type=='EMPTY' and 'STATIC_AUTHORING' in o.name:
  o.name='Hinako • V24'
  o['animated']=True
  o['liveRuntime']='Ricewind · OpenRigLogic 13.2.9 · WebGL 2'
# Keep V18's editable layer stack, add the actual V22 neutral transfer as a
# reversible shape key, then verify the sum against both shipped GLBs.
def raw(version,lod):
 b=(root/f'src/assets/hinako-head-v{version}.glb').read_bytes()
 n=struct.unpack_from('<I',b,12)[0]
 doc=json.loads(b[20:20+n])
 a=doc['accessors'][doc['meshes'][lod]['primitives'][0]['attributes']['POSITION']]
 view=doc['bufferViews'][a['bufferView']]
 p=np.frombuffer(b,dtype='<f4',offset=28+n+view.get('byteOffset',0)+a.get('byteOffset',0),count=a['count']*3)
 return p.reshape(-1,3)[:,[0,2,1]]*[1,-1,1]
sculpt={}
for i,lod in enumerate(('High','Low')):
 obj=bpy.data.objects['Hinako_Head_'+lod+'_Sculpt']
 oldpos=raw(18,i);prior=raw(21,i);newpos=raw(22,i)
 blocks=obj.data.shape_keys.key_blocks
 def points(block):
  data=np.zeros(oldpos.size,dtype='f4')
  block.data.foreach_get('co',data)
  return data.reshape(-1,3).astype(float)
 def evaluate():
  return points(blocks[0])+sum((k.value*(points(k)-points(k.relative_key)) for k in blocks[1:] if not k.mute),np.zeros_like(oldpos))
 assert abs(evaluate()-oldpos).max()<1.e-6
 key=obj.shape_key_add(name='V21 • MetaHuman face',from_mix=False)
 key.data.foreach_set('co',(points(blocks[0])+prior-oldpos).astype('f4').ravel())
 key.value=1.
 assert abs(evaluate()-prior).max()<1.e-6
 key=obj.shape_key_add(name='V22 • Eyelids and cheek support',from_mix=False)
 key.data.foreach_set('co',(points(blocks[0])+newpos-prior).astype('f4').ravel())
 key.value=1.
 error=float(abs(evaluate()-newpos).max())
 assert error<1.e-6
 sculpt[lod]=dict(vertices=len(oldpos),maxErrorM=error)
scene.frame_start=0;scene.frame_end=154
scene.timeline_markers.clear()
for name,frame in [('平视',0),('转眼',16),('眨眼',27),('微笑',50),('招呼',65),('圆唇',75),('回望',94),('吸气',122),('低头看',143)]:
 scene.timeline_markers.new(name,frame=frame)
for frame,obj,key,minimum in [(27,'Eyelid_Inner_Margins','Blink',.99),(27,'Skin_And_Neck','Blink',.99),
 (50,'Skin_And_Neck','Smile',.99),(65,'Oral_LowerArch_And_Tongue','Greeting',.90),
 (16,'Eye_Left_Iris','LookLeft',.99),(122,'Skin_And_Neck','Inhale',.9)]:
 scene.frame_set(frame)
 assert bpy.data.objects[obj].data.shape_keys.key_blocks[key].value>minimum,(frame,obj,key)
# Cycles materials. Local cavity occlusion under the moving eyelid gives the
# sclera a shaded edge even when the key and fill cover the entire sky.
def bsdf(name):
 return bpy.data.objects[name].active_material.node_tree.nodes['Principled BSDF']
def multiply(bsdf, colour, weight=1.0):
 tree=bsdf.id_data
 base=bsdf.inputs['Base Color']
 m=tree.nodes.new('ShaderNodeMixRGB')
 m.blend_type='MULTIPLY'
 m.inputs[0].default_value=weight
 m.location=bsdf.location-Vector((275,0))
 if base.is_linked:tree.links.new(base.links[0].from_socket,m.inputs[1])
 else:m.inputs[1].default_value=base.default_value
 if isinstance(colour,tuple):m.inputs[2].default_value=colour
 else:tree.links.new(colour,m.inputs[2])
 tree.links.new(m.outputs[0],base)
def local_shadow(name,distance,colour,weight):
 mat=bsdf(name);tree=mat.id_data
 ao=tree.nodes.new('ShaderNodeAmbientOcclusion');ao.inputs['Distance'].default_value=distance
 ao.samples=10;ao.location=mat.location-Vector((810,285))
 ramp=tree.nodes.new('ShaderNodeValToRGB');ramp.location=mat.location-Vector((550,282))
 r=ramp.color_ramp;r.interpolation='EASE'
 r.elements[0].position=.08;r.elements[0].color=colour
 r.elements[1].position=.88
 tree.links.new(ao.outputs['AO'],ramp.inputs[0])
 multiply(mat,ramp.outputs[0],weight)
globe=bsdf('Eye_Left_Globe');globe.inputs['Base Color'].default_value=(.412,.358,.351,1)
globe.inputs['Roughness'].default_value=.36
globe.inputs['Specular IOR Level'].default_value=.25
local_shadow('Eye_Left_Globe',.0085,(.26,.16,.14,1),.85)
local_shadow('Eye_Left_Iris',.005,(.52,.43,.36,1),.48)
local_shadow('Eyelid_Inner_Margins',.0035,(.43,.32,.29,1),.54)
local_shadow('Skin_And_Neck',.005,(.55,.406,.38,1),.44)
skin=bsdf('Skin_And_Neck');tree=skin.id_data
skin.inputs['Subsurface Weight'].default_value=.158
skin.inputs['Subsurface Scale'].default_value=.00132
skin.inputs['Specular IOR Level'].default_value=.31
tree.nodes['Normal Map'].inputs['Strength'].default_value=.30
noise=tree.nodes.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=543
noise.inputs['Detail'].default_value=2.3;noise.inputs['Roughness'].default_value=.63
noise.location=skin.location-Vector((620,765))
bump=tree.nodes.new('ShaderNodeBump');bump.inputs['Distance'].default_value=.000055
bump.inputs['Strength'].default_value=.27;bump.location=skin.location-Vector((248,735))
tree.links.new(noise.outputs[0],bump.inputs['Height'])
tree.links.new(tree.nodes['Normal Map'].outputs['Normal'],bump.inputs['Normal'])
tree.links.new(bump.outputs[0],skin.inputs['Normal'])
# Two small catchlights beside the broad window simulate the break between
# panes. Keep the larger panel as soft key light on the cheeks.
cornea=bpy.data.objects['Eye_Left_Cornea'].active_material.node_tree
cornea.nodes['Glossy BSDF'].inputs['Roughness'].default_value=.026
cornea.nodes['Mix Shader'].inputs[0].default_value=.058
bpy.data.objects['Window'].data.energy=4.84
bpy.data.objects['Window'].data.size=.318
bpy.data.objects['Sky bounce'].data.energy=1.42
bpy.data.objects['Sunset rim'].data.energy=4.73
for name,watts,width,height in [('Eye light',.48,.027,.035),('Window • transom',.21,.018,.025)]:
 light=bpy.data.objects[name].data
 light.energy=watts;light.size=width;light.size_y=height
bpy.data.objects['Eye light'].location.x+=.011
scene.cycles.samples=64
scene.cycles.use_denoising=True

scene.frame_set(50)
scene['FaceSolver']='Epic OpenRigLogic 13.2.9 · custom behaviour'
scene['DNA_SHA256']=hashlib.sha256((root/'src/metahuman/hinako.dna').read_bytes()).hexdigest()
scene['Version']='24.0.0'
scene['Surface_SHA256']=json.loads((root/'validation-v24/surface.json').read_text())['surfaceSHA256']
scene['Source']='Hinako • web portrait / eyelid study 24'
scene['LidSculpt_SHA256']=hashlib.sha256((root/'art/hinako-lids-v24.blend').read_bytes()).hexdigest()
note=bpy.data.texts.new('V24 · 眼角与表情校准')
note.write('阳菜子　/　网页人物眼周与表情检查\n\n时间线上从第 0 帧开始播放。第 27 帧闭眼，第 50 帧微笑，第 65 帧开口，第 122 帧吸气。\n')
note.write('Eyelid_Inner_Margins 保留左右眼共 19 个顶点组。Caruncle 为泪阜，Plica 为半月皱襞，Lacrimal_lake 为内眦区，Punctum 为泪点，Meniscus 为泪河。L 和 R 延用游戏模块的屏幕左右命名。\n')
note.write('眼睑雕刻源文件为同目录的 hinako-lids-v24.blend，三个图层分别调整眼睑弧线、内眼角深度、半月皱襞。生成脚本见 authoring/eyes/sculpt.py。\n')
note.write('第二组的高低模分别保留 V21 基础脸型和 V22 眼睑、颧颊支撑两个独立形态键。\n')
note.write('第一组包含从游戏中采样的表情形态键。眼球和下颌在游戏里由关节连续旋转，样片用顶点插值记录关键姿态。\n编辑单个形态前先静音对应的动作轨道。第二组是保留的中性雕刻模型。\n')
bpy.ops.object.select_all(action='DESELECT')
target=bpy.data.objects['Skin_And_Neck']
target.select_set(True);bpy.context.view_layer.objects.active=target
bpy.ops.outliner.orphans_purge(do_recursive=True)
bpy.ops.file.pack_all()
scene.render.use_stamp_filename=False
scene.render.filepath='//Hinako.png'
scene.render.image_settings.file_format='PNG'
scene.render.resolution_percentage=100
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(out/'Hinako.blend'),compress=True,relative_remap=False)
(out/'blender.json').write_text(json.dumps(dict(version=bpy.app.version_string,sculpt=sculpt,animatedMeshes=keys,lidGroups={k:len(v) for k,v in manifest["lidGroups"].items()},frames=154,poseChecks=6,dna=scene['DNA_SHA256']),indent=2)+'\n')
scene.render.resolution_percentage=100
scene.cycles.samples=48
scene.render.filepath=str(out/'Blender.png')
bpy.ops.render.render(write_still=True)
