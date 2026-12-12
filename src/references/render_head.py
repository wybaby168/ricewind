import bpy,json,math,sys,numpy as np
from pathlib import Path
from mathutils import Vector
root=Path('/workspace/scratch/2d14e02e29a1/v4');mode=sys.argv[sys.argv.index('--')+1]if '--'in sys.argv else'normal';desc=json.loads((root/f'references/audit-head-{mode}.json').read_text());data=(root/f'references/audit-head-{mode}.bin').read_bytes()
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
def vec(q):return Vector((q[0],-q[2],q[1]))
for i,d in enumerate(desc['meshes']):
 def arr(k,w=3):
  a=d[k];return np.frombuffer(data,np.float32,count=a['length']//4,offset=a['offset']).reshape(-1,w).copy()
 p=arr('p');n=arr('n');c=arr('c');uv=arr('uv',2);p=p[:,[0,2,1]];p[:,1]*=-1;n=n[:,[0,2,1]];n[:,1]*=-1
 mesh=bpy.data.meshes.new(d['name']);mesh.vertices.add(len(p));mesh.vertices.foreach_set('co',p.ravel());mesh.loops.add(len(p));mesh.loops.foreach_set('vertex_index',np.arange(len(p),dtype=np.int32));mesh.polygons.add(len(p)//3);mesh.polygons.foreach_set('loop_start',np.arange(0,len(p),3,dtype=np.int32));mesh.polygons.foreach_set('loop_total',np.full(len(p)//3,3,dtype=np.int32));mesh.polygons.foreach_set('use_smooth',np.ones(len(p)//3,dtype=bool));mesh.update();mesh.normals_split_custom_set_from_vertices(n.tolist());layer=mesh.uv_layers.new(name='UV');layer.data.foreach_set('uv',uv.ravel());colors=mesh.color_attributes.new(name='Color',type='FLOAT_COLOR',domain='POINT');rgba=np.ones((len(p),4),np.float32);rgba[:,:3]=c;colors.data.foreach_set('color',rgba.ravel());mat=bpy.data.materials.new(d['name']);mat.use_nodes=True;ns=mat.node_tree.nodes;lk=mat.node_tree.links;bsdf=ns.get('Principled BSDF');vc=ns.new('ShaderNodeVertexColor');vc.layer_name='Color';lk.new(vc.outputs['Color'],bsdf.inputs['Base Color']);bsdf.inputs['Roughness'].default_value=d['roughness'];bsdf.inputs['Metallic'].default_value=d['metalness'];bsdf.inputs['Specular IOR Level'].default_value=.3
 if d.get('map'):
  tex=ns.new('ShaderNodeTexImage');tex.image=bpy.data.images.load(d['map'],check_existing=True);tex.extension='REPEAT';tc=ns.new('ShaderNodeTexCoord');sc=ns.new('ShaderNodeVectorMath');sc.operation='MULTIPLY';sc.inputs[1].default_value=(*d['repeat'],1);lk.new(tc.outputs['UV'],sc.inputs[0]);lk.new(sc.outputs['Vector'],tex.inputs['Vector']);mul=ns.new('ShaderNodeMixRGB');mul.blend_type='MULTIPLY';mul.inputs[0].default_value=1;lk.new(tex.outputs['Color'],mul.inputs[1]);lk.new(vc.outputs['Color'],mul.inputs[2]);lk.new(mul.outputs['Color'],bsdf.inputs['Base Color'])
 mesh.materials.append(mat);ob=bpy.data.objects.new(d['name'],mesh);bpy.context.collection.objects.link(ob)
scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=48;scene.cycles.use_denoising=False;scene.cycles.max_bounces=6;scene.world.use_nodes=True;scene.world.node_tree.nodes['Background'].inputs['Color'].default_value=(.73,.77,.80,1);scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value=.25
for name,pos,power,size in [('Key',[-.45,1.95,.65],12,.65),('Fill',[.45,1.67,.25],5,.50),('Rim',[.15,1.95,-.4],8,.40)]:
 l=bpy.data.lights.new(name,'AREA');l.energy=power;l.shape='DISK';l.size=size;ob=bpy.data.objects.new(name,l);bpy.context.collection.objects.link(ob);ob.location=vec(pos);ob.rotation_euler=(vec([0,1.64,0])-ob.location).to_track_quat('-Z','Y').to_euler()
scene.render.image_settings.file_format='PNG';scene.render.resolution_x=800;scene.render.resolution_y=900;scene.render.resolution_percentage=100;scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast';scene.view_settings.exposure=0;scene.view_settings.gamma=1
cam=bpy.data.cameras.new('Camera');co=bpy.data.objects.new('Camera',cam);bpy.context.collection.objects.link(co);scene.camera=co;cam.type='ORTHO';cam.ortho_scale=.34
views=[('front',[0,1.625,.8]),('side',[.8,1.625,0]),('threequarter',[.55,1.65,.7])];target=[0,1.625,0]
if mode=='blink':views=[('front',[0,1.625,.8])]
if mode=='bust':views=[('threequarter',[.45,1.53,.8])];target=[0,1.505,0];cam.ortho_scale=.60
for name,pos in views:
 co.location=vec(pos);co.rotation_euler=(vec(target)-co.location).to_track_quat('-Z','Y').to_euler();scene.render.filepath=str(root/f'audit-v4-{mode}-{name}.png');bpy.ops.render.render(write_still=True)
