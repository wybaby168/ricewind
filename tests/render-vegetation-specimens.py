# Actual production geometry, Cycles CPU, without the live WebGL wind shader.
import bpy, json, sys, math
from mathutils import Vector
from pathlib import Path
root=Path(__file__).resolve().parent.parent
items=json.loads((root/'validation-v6/vegetation-specimens.json').read_text())
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.samples=48;scene.cycles.use_denoising=False
scene.render.resolution_x=1200;scene.render.resolution_y=760;scene.render.resolution_percentage=100
scene.world.use_nodes=True;scene.world.node_tree.nodes['Background'].inputs['Color'].default_value=(.65,.71,.78,1);scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value=.5
material=bpy.data.materials.new('Production vertex colour, rough leaf surface');material.use_nodes=True
nt=material.node_tree;bsdf=nt.nodes.get('Principled BSDF');bsdf.inputs['Roughness'].default_value=.88;attr=nt.nodes.new('ShaderNodeVertexColor');attr.layer_name='colour';nt.links.new(attr.outputs['Color'],bsdf.inputs['Base Color'])
for i,item in enumerate(items[:3]):
 p=item['positions'];n=item['normals'];c=item['colors'];verts=[(p[j],-p[j+2],p[j+1]) for j in range(0,len(p),3)];faces=[(j,j+1,j+2)for j in range(0,len(verts),3)]
 g=bpy.data.meshes.new(item['name']);g.from_pydata(verts,[],faces);g.update();g.normals_split_custom_set_from_vertices([(n[j],-n[j+2],n[j+1]) for j in range(0,len(n),3)])
 ca=g.color_attributes.new(name='colour',type='FLOAT_COLOR',domain='POINT')
 for j,v in enumerate(ca.data):v.color=(c[j*3],c[j*3+1],c[j*3+2],1)
 g.materials.append(material)
 positions=[(-1.4,0,0),(-.15,0,.05),(1.15,.1,0)]
 o=bpy.data.objects.new(item['name'],g);scene.collection.objects.link(o);o.location=positions[i]
 if i==0:
  for j,(x,y,sz)in enumerate([(-.14,.18,.8),(.13,.22,.9),(.22,-.04,.75),(-.26,-.08,.7)]):
   oo=bpy.data.objects.new('Shared grass geometry '+str(j),g);scene.collection.objects.link(oo);oo.location=(-1.4+x,y,0);oo.scale=(sz,sz,sz);oo.rotation_euler.z=j*2.399
 if i==1:o.rotation_euler.z=-.2
floor=bpy.data.materials.new('Neutral matte soil');floor.diffuse_color=(.135,.12,.087,1);floor.use_nodes=True;floor.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.135,.12,.087,1);floor.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=.95
bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.015));bpy.context.object.data.materials.append(floor)
ld=bpy.data.lights.new('Large warm sky key','AREA');light=bpy.data.objects.new('Large warm sky key',ld);scene.collection.objects.link(light);light.location=(-2,-3,5);ld.energy=550;ld.size=5;ld.color=(1,.93,.79);light.rotation_euler=(Vector((0,0,.3))-light.location).to_track_quat('-Z','Y').to_euler()
cd=bpy.data.cameras.new('Geometry inspection');cam=bpy.data.objects.new('Geometry inspection',cd);scene.collection.objects.link(cam);scene.camera=cam;cam.location=(2,-5.4,2.7);target=Vector((-.15,0,.38));cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler();cd.type='ORTHO';cd.ortho_scale=3.95
scene.view_settings.view_transform='AgX';scene.render.image_settings.file_format='PNG';scene.render.filepath=str(root/'validation-v6/vegetation-specimens.png');bpy.ops.render.render(write_still=True)
