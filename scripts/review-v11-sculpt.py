"""Neutral CPU Blender review of the exact input GLB, with material and clay views.

This renders the actual asset, not an image-generation concept or WebGL screenshot.
"""
import argparse
import json
import sys
from pathlib import Path
import bpy
from mathutils import Vector

parser=argparse.ArgumentParser()
parser.add_argument('--asset',required=True)
parser.add_argument('--out',required=True)
parser.add_argument('--samples',type=int,default=24)
parser.add_argument('--size',type=int,default=768)
parser.add_argument('--views',nargs='+',default=['front','threequarter','side'])
parser.add_argument('--modes',nargs='+',default=['material','clay'])
args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
out=Path(args.out);out.mkdir(parents=True,exist_ok=True)
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=str(Path(args.asset).resolve()))
objects=[o for o in bpy.context.scene.objects if o.type=='MESH']
for o in list(objects):
 if 'Low' in o.name:bpy.data.objects.remove(o,do_unlink=True)
objects=[o for o in bpy.context.scene.objects if o.type=='MESH']
points=[o.matrix_world@Vector(c) for o in objects for c in o.bound_box]
lo=Vector(tuple(min(p[i] for p in points) for i in range(3)))
hi=Vector(tuple(max(p[i] for p in points) for i in range(3)))
centre=(lo+hi)/2;extent=hi-lo;height=extent.z;unit=height/.36
scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=args.samples;scene.cycles.use_denoising=False
scene.render.resolution_x=args.size;scene.render.resolution_y=args.size;scene.render.resolution_percentage=100;scene.render.image_settings.file_format='PNG'
scene.world.use_nodes=True;scene.world.node_tree.nodes['Background'].inputs['Color'].default_value=(.72,.75,.78,1);scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value=.55
scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast';scene.view_settings.exposure=-1.2
def light(name,relative,power,size):
 data=bpy.data.lights.new(name,'AREA');data.energy=power*unit*unit;data.shape='DISK';data.size=size*unit
 obj=bpy.data.objects.new(name,data);scene.collection.objects.link(obj);obj.location=centre+Vector(relative)*unit;obj.rotation_euler=(centre-obj.location).to_track_quat('-Z','Y').to_euler()
light('Soft daylight',(-.6,-.8,.8),50,.65)
light('Gentle fill',(.6,-.3,.3),12,.6)
light('Rim',(.4,.5,.5),20,.5)
camera_data=bpy.data.cameras.new('Orthographic anatomy inspection');camera=bpy.data.objects.new('Orthographic anatomy inspection',camera_data);scene.collection.objects.link(camera);scene.camera=camera
camera_data.type='ORTHO';camera_data.ortho_scale=max(height,extent.x)*1.14;camera_data.clip_start=height*.001;camera_data.clip_end=height*100
clay=bpy.data.materials.new('Neutral clay without texture or normal map');clay.use_nodes=True;shader=clay.node_tree.nodes.get('Principled BSDF');shader.inputs['Base Color'].default_value=(.32,.32,.32,1);shader.inputs['Roughness'].default_value=.72
directions={'front':(0,-4,0),'threequarter':(2.5,-4,.05),'side':(4,0,0),'back':(0,4,0)}
for mode in args.modes:
 scene.view_layers[0].material_override=clay if mode=='clay' else None
 for view in args.views:
  camera.location=centre+Vector(directions[view])*height;camera.rotation_euler=(centre-camera.location).to_track_quat('-Z','Y').to_euler();scene.render.filepath=str(out/(mode+'-'+view+'.png'));bpy.ops.render.render(write_still=True);print('HEAD_ASSET_RENDERED',mode,view,flush=True)
(out/'render-source.json').write_text(json.dumps({'source':str(Path(args.asset).resolve()),'renderer':'Blender Cycles CPU; actual GLB mesh and material; clay disables all textures and normal maps','boundsBlenderZUp':{'min':list(lo),'max':list(hi)},'views':args.views,'modes':args.modes,'samples':args.samples},indent=2)+'\n')
