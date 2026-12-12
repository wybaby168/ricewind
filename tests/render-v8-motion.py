"""CPU renders of the exact frame meshes. Camera height is fixed, not recentered per pose."""
import argparse,json,sys,math
from pathlib import Path
import bpy,numpy as np
from mathutils import Vector
parser=argparse.ArgumentParser();parser.add_argument('--sequence',required=True);parser.add_argument('--samples',type=int,default=8);parser.add_argument('--size',type=int,default=420);parser.add_argument('--view',default='threequarter');parser.add_argument('--limit',type=int,default=0)
args=parser.parse_args(sys.argv[sys.argv.index('--')+1:]);folder=Path(args.sequence).parent;data=json.loads((folder/'base.json').read_text());sequence=json.loads(Path(args.sequence).read_text());out=folder/'renders';out.mkdir(exist_ok=True)
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
# Reuse material/UV import from the existing actual-model review renderer.
source=(Path(__file__).parent/'render-v7-head-poses.py').read_text();exec(source[source.index('def vec('):source.index('lo=Vector(')])
objects=[bpy.data.objects[item['name']] for item in data['meshes']]
scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.samples=args.samples;scene.cycles.use_denoising=False;scene.cycles.use_adaptive_sampling=False;scene.render.resolution_x=args.size;scene.render.resolution_y=round(args.size*1.25);scene.render.resolution_percentage=100;scene.render.image_settings.file_format='PNG';scene.render.film_transparent=False
scene.world.use_nodes=True;scene.world.node_tree.nodes['Background'].inputs['Color'].default_value=(.56,.63,.61,1);scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value=.55;scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast';scene.view_settings.exposure=-.15
bpy.ops.mesh.primitive_plane_add(size=100,location=(0,0,-.002));floor=bpy.context.object;floor.name='Moving world ground';material=bpy.data.materials.new('Ground with distance reference');material.use_nodes=True;nodes=material.node_tree.nodes;links=material.node_tree.links;bs=nodes.get('Principled BSDF');bs.inputs['Roughness'].default_value=.95
tex=nodes.new('ShaderNodeTexCoord');sep=nodes.new('ShaderNodeSeparateXYZ');links.new(tex.outputs['Object'],sep.inputs[0]);scale=nodes.new('ShaderNodeMath');scale.operation='MULTIPLY';scale.inputs[1].default_value=math.tau/(sequence['period']*sequence['speed']/2 if sequence['speed'] else .48);links.new(sep.outputs['Y'],scale.inputs[0]);sine=nodes.new('ShaderNodeMath');sine.operation='SINE';links.new(scale.outputs[0],sine.inputs[0]);line=nodes.new('ShaderNodeMath');line.operation='GREATER_THAN';line.inputs[1].default_value=.988;links.new(sine.outputs[0],line.inputs[0]);mix=nodes.new('ShaderNodeMixRGB');mix.inputs[1].default_value=(.30,.37,.31,1);mix.inputs[2].default_value=(.47,.54,.47,1);links.new(line.outputs[0],mix.inputs[0]);links.new(mix.outputs[0],bs.inputs['Base Color']);floor.data.materials.append(material)
aim=Vector((0,0,.81))
def light(name,pos,power,size):
 d=bpy.data.lights.new(name,'AREA');d.energy=power;d.shape='DISK';d.size=size;o=bpy.data.objects.new(name,d);scene.collection.objects.link(o);o.location=pos;o.rotation_euler=(aim-o.location).to_track_quat('-Z','Y').to_euler()
light('Daylight key',(-2,-3,4),300,3);light('Soft fill',(2,-1,2),110,2.5);light('Rim',(2,2,4),130,2)
d=bpy.data.cameras.new('Fixed follow camera');cam=bpy.data.objects.new('Fixed follow camera',d);scene.collection.objects.link(cam);scene.camera=cam;d.type='ORTHO';d.ortho_scale=1.86;direction={'front':(0,-4,.12),'threequarter':(2,-4,.12),'side':(4,-.15,.12)}[args.view];cam.location=aim+Vector(direction);cam.rotation_euler=(aim-cam.location).to_track_quat('-Z','Y').to_euler()
for i,frame in enumerate(sequence['frames']):
 if args.limit and i>=args.limit:break
 raw=np.fromfile(folder/frame['file'],dtype='<f4')
 for obj,layout in zip(objects,sequence['layout']):
  p=raw[layout['position']:layout['position']+layout['count']].reshape(-1,3);coords=np.ascontiguousarray(p[:,[0,2,1]]);coords[:,1]*=-1;obj.data.vertices.foreach_set('co',coords.ravel());obj.data.update()
  n=raw[layout['normal']:layout['normal']+layout['count']].reshape(-1,3);normals=np.ascontiguousarray(n[:,[0,2,1]]);normals[:,1]*=-1;obj.data.normals_split_custom_set_from_vertices(normals)
 # Grid follows world travel while the exact character remains camera centred.
 floor.location.y=frame['worldDistance'];scene.render.filepath=str(out/(str(i).zfill(3)+'.png'));bpy.ops.render.render(write_still=True);print('MOTION_FRAME',sequence['name'],i,flush=True)
