import bpy,json,base64,math
import numpy as np
from pathlib import Path
from mathutils import Vector
root=Path('/workspace/scratch/2d14e02e29a1/v4');raw=(root/'hinako-head-data.js').read_text();D=json.loads(raw[raw.index('window.HINAKO_HEAD_DATA=')+len('window.HINAKO_HEAD_DATA='):].strip().rstrip(';'))
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
def vec(q):return Vector((q[0],-q[2],q[1]))
def material(name,color,rough=.6):
 m=bpy.data.materials.new(name);m.use_nodes=True;p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*color,1);p.inputs['Roughness'].default_value=rough;return m
skinMat=material('Soft untextured skin',(.22,.22,.22),.75);eyeMat=material('Opaque eye',(.72,.69,.62),.38);irisMat=material('Brown iris',(.14,.071,.029),.40);pupilMat=material('Pupil',(.008,.005,.003),.40)
for item in [D['skin'],*D['eyes']]:
 p=np.frombuffer(base64.b64decode(item['positions']),dtype='<i2').reshape((-1,3)).astype(float)*item['positionScale']+np.array(item['positionOrigin']);ix=np.frombuffer(base64.b64decode(item['indices']),dtype='<u2'if item['indexType']=='u16'else'<u4').reshape((-1,3));
 mesh=bpy.data.meshes.new(item['name']);mesh.from_pydata([vec(a)for a in p],[],ix.tolist());mesh.update();ob=bpy.data.objects.new(item['name'],mesh);bpy.context.collection.objects.link(ob)
 for f in mesh.polygons:f.use_smooth=True
 if item is D['skin']:mesh.materials.append(skinMat)
 else:
  mesh.materials.append(eyeMat);mesh.materials.append(irisMat);mesh.materials.append(pupilMat);c=np.array(item['center']);
  for f in mesh.polygons:
   center=p[list(f.vertices)].mean(0);r=math.hypot(center[0]-c[0],center[1]-c[1]);f.material_index=2 if r<.0025 and center[2]>c[2]+.008 else 1 if r<.0062 and center[2]>c[2]+.008 else 0
scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=32;scene.cycles.use_denoising=False;scene.cycles.max_bounces=6;scene.world.use_nodes=True;scene.world.node_tree.nodes['Background'].inputs['Color'].default_value=(.75,.79,.83,1);scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value=.24
for name,pos,power,size in [('Soft key',[-.45,1.95,.65],8,.65),('Soft fill',[.45,1.67,.25],3,.50),('Rim',[.15,1.95,-.4],5,.40)]:
 l=bpy.data.lights.new(name,'AREA');l.energy=power;l.shape='DISK';l.size=size;ob=bpy.data.objects.new(name,l);bpy.context.collection.objects.link(ob);ob.location=vec(pos);ob.rotation_euler=(vec([0,1.64,0])-ob.location).to_track_quat('-Z','Y').to_euler()
scene.render.image_settings.file_format='PNG';scene.render.resolution_x=800;scene.render.resolution_y=900;scene.render.resolution_percentage=100;scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast';scene.view_settings.exposure=0;scene.view_settings.gamma=1
cam=bpy.data.cameras.new('Camera');co=bpy.data.objects.new('Camera',cam);bpy.context.collection.objects.link(co);scene.camera=co;cam.type='ORTHO';cam.ortho_scale=.32
for name,pos in [('front',[0,1.625,.8]),('side',[.8,1.625,0]),('threequarter',[.55,1.65,.7])]:
 co.location=vec(pos);target=vec([0,1.625,0]);co.rotation_euler=(target-co.location).to_track_quat('-Z','Y').to_euler();scene.render.filepath=str(root/('audit-v4-neutral-'+name+'.png'));bpy.ops.render.render(write_still=True)
