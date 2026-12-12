"""Blender CPU renders of Three.js evaluated pose exports; not browser screenshots."""
import argparse
import json
import math
import struct
import sys
from pathlib import Path
import bpy
from mathutils import Vector

parser=argparse.ArgumentParser()
parser.add_argument('--poses',required=True)
parser.add_argument('--textures')
parser.add_argument('--asset',default=str(Path(__file__).resolve().parents[1]/'src/assets/hinako-game.glb'))
parser.add_argument('--tone',default=str(Path(__file__).resolve().parents[1]/'src/assets/hinako-tone.jpg'))
parser.add_argument('--names',nargs='*')
parser.add_argument('--portrait',action='store_true')
parser.add_argument('--samples',type=int,default=32)
args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
folder=Path(args.poses)
if args.textures:
 textures=Path(args.textures);base_path=textures/'base-map-0.jpg';tone_path=textures/'n1-map-1.png';normal_path=textures/'base-map-2.png'
else:
 # Inspect the exact textures embedded in the release model, without repainting.
 raw=Path(args.asset).read_bytes();length=struct.unpack_from('<I',raw,12)[0];doc=json.loads(raw[20:20+length]);binary=raw[28+length:]
 textures=folder/'textures';textures.mkdir(exist_ok=True)
 def extract(info,name):
  im=doc['images'][doc['textures'][info['index']]['source']];view=doc['bufferViews'][im['bufferView']];start=view.get('byteOffset',0);p=textures/name;p.write_bytes(binary[start:start+view['byteLength']]);return p
 material=doc['materials'][0];base_path=extract(material['pbrMetallicRoughness']['baseColorTexture'],'clear-colour.jpg');normal_path=extract(material['normalTexture'],'normal.png');tone_path=Path(args.tone)
files=[folder/(name+'.json') for name in args.names] if args.names else sorted(folder.glob('*.json'))

def vector(p): return (p[0],-p[2],p[1])
def character_material():
 mat=bpy.data.materials.new('Hinako equivalent material');mat.use_nodes=True
 nodes=mat.node_tree.nodes;links=mat.node_tree.links;bs=nodes.get('Principled BSDF')
 bs.inputs['Roughness'].default_value=1;bs.inputs['Metallic'].default_value=0
 old=nodes.new('ShaderNodeTexImage');old.image=bpy.data.images.load(str(base_path),check_existing=True);old.image.colorspace_settings.name='sRGB'
 tone=nodes.new('ShaderNodeTexImage');tone.image=bpy.data.images.load(str(tone_path),check_existing=True);tone.image.colorspace_settings.name='sRGB'
 attr=nodes.new('ShaderNodeAttribute');attr.attribute_name='hinakoFaceBlend'
 mix=nodes.new('ShaderNodeMixRGB');links.new(attr.outputs['Fac'],mix.inputs[0]);links.new(old.outputs['Color'],mix.inputs[1]);links.new(tone.outputs['Color'],mix.inputs[2]);links.new(mix.outputs[0],bs.inputs['Base Color'])
 normal=nodes.new('ShaderNodeTexImage');normal.image=bpy.data.images.load(str(normal_path),check_existing=True);normal.image.colorspace_settings.name='Non-Color'
 normalmap=nodes.new('ShaderNodeNormalMap');normalmap.inputs['Strength'].default_value=.55;links.new(normal.outputs['Color'],normalmap.inputs['Color']);links.new(normalmap.outputs['Normal'],bs.inputs['Normal'])
 return mat

for file in files:
 bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
 data=json.loads(file.read_text());c=data['case'];skin=character_material()
 for j,item in enumerate(data['meshes']):
  p=item['positions'];vertices=[vector(p[i:i+3]) for i in range(0,len(p),3)];ids=item['indices'];faces=[ids[i:i+3] for i in range(0,len(ids),3)]
  mesh=bpy.data.meshes.new(item['name']);mesh.from_pydata(vertices,[],faces);mesh.update();obj=bpy.data.objects.new(item['name'],mesh);bpy.context.collection.objects.link(obj)
  for poly in mesh.polygons:poly.use_smooth=True
  n=item['normals']
  if n:mesh.normals_split_custom_set_from_vertices([vector(n[i:i+3]) for i in range(0,len(n),3)])
  if item['uv']:
   uv=mesh.uv_layers.new(name='UVMap');a=item['uv']
   for loop in mesh.loops:uv.data[loop.index].uv=(a[loop.vertex_index*2],1-a[loop.vertex_index*2+1])
  if item.get('faceTexture'):
   m=bpy.data.materials.new('Continuous original face UV');m.use_nodes=True;b=m.node_tree.nodes.get('Principled BSDF');b.inputs['Roughness'].default_value=.9
   tex=m.node_tree.nodes.new('ShaderNodeTexImage');tex.image=bpy.data.images.load(str(Path(__file__).resolve().parents[1]/'src/assets/faceSkin.webp'),check_existing=True);m.node_tree.links.new(tex.outputs['Color'],b.inputs['Base Color']);mesh.materials.append(m)
  elif item['character']:
   a=mesh.color_attributes.new(name='hinakoFaceBlend',type='FLOAT_COLOR',domain='POINT')
   for i,w in enumerate(item['blend'] or [0]*len(vertices)):a.data[i].color=(w,w,w,1)
   mesh.materials.append(skin)
  else:
   m=bpy.data.materials.new('Bicycle '+str(j));m.use_nodes=True;b=m.node_tree.nodes.get('Principled BSDF');b.inputs['Base Color'].default_value=(*item['material']['color'],1);b.inputs['Metallic'].default_value=item['material']['metalness'];b.inputs['Roughness'].default_value=item['material']['roughness'];mesh.materials.append(m)
   if item.get('vertexColors'):
    a=mesh.color_attributes.new(name='trueVertexColour',type='FLOAT_COLOR',domain='POINT');col=item['vertexColors']
    for i in range(len(vertices)):a.data[i].color=(*col[i*3:i*3+3],1)
    attr=m.node_tree.nodes.new('ShaderNodeAttribute');attr.attribute_name='trueVertexColour';m.node_tree.links.new(attr.outputs['Color'],b.inputs['Base Color'])
   if 'Coat Weight' in b.inputs:b.inputs['Coat Weight'].default_value=item['material'].get('clearcoat',0)
   if 'Specular IOR Level' in b.inputs:b.inputs['Specular IOR Level'].default_value=item['material'].get('specularIntensity',1)*.5
   if item['material'].get('side')==1:
    # Three BackSide only: keep the mouth cavity's rear surface visible from the aperture.
    nodes=m.node_tree.nodes;links=m.node_tree.links;geo=nodes.new('ShaderNodeNewGeometry');trans=nodes.new('ShaderNodeBsdfTransparent');mix=nodes.new('ShaderNodeMixShader');out=nodes.get('Material Output');links.new(geo.outputs['Backfacing'],mix.inputs[0]);links.new(trans.outputs[0],mix.inputs[1]);links.new(b.outputs[0],mix.inputs[2]);links.new(mix.outputs[0],out.inputs['Surface'])
 bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.001));floor=bpy.context.object;mat=bpy.data.materials.new('Quiet ground');mat.diffuse_color=(.33,.37,.31,1);floor.data.materials.append(mat)
 scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.samples=args.samples;scene.cycles.use_denoising=False;scene.render.resolution_x=700;scene.render.resolution_y=800;scene.render.resolution_percentage=100;scene.render.image_settings.file_format='PNG'
 scene.world.use_nodes=True;scene.world.node_tree.nodes['Background'].inputs['Color'].default_value=(.54,.60,.68,1);scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value=.45
 scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast';scene.view_settings.exposure=-.2
 aim=Vector((0,0,.92))
 def light(name,pos,power,size):
  d=bpy.data.lights.new(name,'AREA');d.energy=power;d.shape='DISK';d.size=size;o=bpy.data.objects.new(name,d);scene.collection.objects.link(o);o.location=pos;o.rotation_euler=(aim-o.location).to_track_quat('-Z','Y').to_euler()
 light('Key',(-3,-4,5),450,4);light('Fill',(3,-2,2.5),170,3);light('Rim',(2,3,4),300,3)
 d=bpy.data.cameras.new('Camera');cam=bpy.data.objects.new('Camera',d);scene.collection.objects.link(cam);scene.camera=cam;d.type='ORTHO';d.ortho_scale=2.45 if c['mode']=='ride' else 1.94
 positions={'front':(0,-5,1.4),'side':(5,0,1.5),'threequarter':(3.7,-5,2.1),'back':(0,5,1.45)}
 cam.location=positions[c['view']]
 if args.portrait:
  aim=Vector(vector(data.get('faceFocus',[0,1.47,.03])));d.ortho_scale=.345;scene.render.resolution_x=760;scene.render.resolution_y=840
  direction=Vector({'front':(0,-4,.06),'side':(3.5,-1,.10),'threequarter':(1.7,-4,.10),'back':(0,4,.1)}[c['view']]);cam.location=aim+direction
 cam.rotation_euler=(aim-cam.location).to_track_quat('-Z','Y').to_euler();scene.render.filepath=str(file.with_suffix('.png'));bpy.ops.render.render(write_still=True)
 print('POSE_RENDERED',c['name'],flush=True)
