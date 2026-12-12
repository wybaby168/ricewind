"""Reproduce the CPU equivalent appearance review.
Run: blender -b --python tests/render-appearance.py -- [source.glb]
This is an equivalent Blender material, not a WebGL shader validation.
"""
import bpy, math, json, sys, struct, tempfile
from pathlib import Path
from mathutils import Vector
import numpy as np
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'validation-v5';OUT.mkdir(parents=True,exist_ok=True)
argv=sys.argv[sys.argv.index('--')+1:]if '--'in sys.argv else []
SOURCE=Path(argv[0])if argv else ROOT/'src/assets/hinako-game.glb'
# Extract the actual packaged base/normal maps losslessly for the CPU material.
raw=SOURCE.read_bytes();json_size=struct.unpack_from('<I',raw,12)[0];gltf=json.loads(raw[20:20+json_size]);binary_start=28+json_size
_render_inputs=tempfile.TemporaryDirectory(prefix='hinako-appearance-');temporary=Path(_render_inputs.name)
def texture_file(texture_index,name):
 image=gltf['images'][gltf['textures'][texture_index]['source']];view=gltf['bufferViews'][image['bufferView']];extension='.jpg'if image['mimeType']=='image/jpeg'else'.png';target=temporary/(name+extension);begin=binary_start+view.get('byteOffset',0);target.write_bytes(raw[begin:begin+view['byteLength']]);return target
source_material=gltf['materials'][0];BASE=texture_file(source_material['pbrMetallicRoughness']['baseColorTexture']['index'],'base');NORMAL=texture_file(source_material['normalTexture']['index'],'normal')
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=str(SOURCE))
objects=[o for o in bpy.context.scene.objects if o.type=='MESH']
for o in list(bpy.context.scene.objects):
 if o.parent is None:o.location.z-=0.9506771564483643
bpy.context.view_layer.update()
pts=np.array([tuple(o.matrix_world@v.co)for o in objects for v in o.data.vertices]);lo=pts.min(axis=0);hi=pts.max(axis=0);center=(lo+hi)*.5;r=1.9013540744781494/(hi[2]-lo[2])
def smooth(a,b,x):
 t=max(0,min(1,(x-a)/(b-a)));return t*t*(3-2*t)
def gauss(x,y,cx,cy,sx,sy):return math.exp(-.5*(((x-cx)/sx)**2+((y-cy)/sy)**2))
def weight(x,y,z):
 front=smooth(.022,.071,z);side=1-smooth(.077,.103,abs(x));vertical=smooth(.680,.705,y)*(1-smooth(.773,.788,y))
 cheek=max(gauss(x,y,-.047,.751,.026,.024),gauss(x,y,.047,.751,.026,.024));lip=gauss(x,y,0,.726,.028,.010);lower=gauss(x,y,0,.713,.064,.027)
 eye=max(gauss(x,y,-.044,.802,.033,.018),gauss(x,y,.044,.802,.033,.018))
 return max(0,min(1,(.52*cheek+.66*lip+.17*lower)*front*side*vertical*(1-eye)))
def delta(x,y,z):
 front=smooth(.072,.105,z);band=smooth(.737,.750,y)*(1-smooth(.811,.823,y));side=1-smooth(.031,.045,abs(x))
 return -min(.003,.0026*gauss(x,y,0,.765,.016,.014)+.001*gauss(x,y,0,.791,.011,.018))*front*band*side
stats={'vertices':0,'tintedVertices':0,'noseVertices':0,'maxNoseShift':0,'eyeRegionMaxBlend':0}
for o in objects:
 m=o.data;world=o.matrix_world;inv=world.inverted();nm=world.to_3x3().inverted().transposed();im=inv.to_3x3().inverted().transposed();smooth_normals=[x.vector.copy()for x in m.corner_normals]
 canonical=[];jac=[];color=m.color_attributes.new(name='hinakoFaceBlend',type='FLOAT_COLOR',domain='POINT')
 for i,v in enumerate(m.vertices):
  p=world@v.co;x=(p.x-center[0])*r;y=(p.z-center[2])*r;z=-(p.y-center[1])*r;canonical.append((x,y,z));w=weight(x,y,z);color.data[i].color=(w,w,w,1);stats['vertices']+=1;stats['tintedVertices']+=w>.001
  if y>=.788 and y<=.830 and z>.060:stats['eyeRegionMaxBlend']=max(stats['eyeRegionMaxBlend'],w)
  d=delta(x,y,z);e=.0001
  if abs(d)>1e-8:
   p.y-=d/r;v.co=inv@p;stats['noseVertices']+=1;stats['maxNoseShift']=max(stats['maxNoseShift'],abs(d))
   jac.append(((delta(x+e,y,z)-delta(x-e,y,z))/(2*e),(delta(x,y+e,z)-delta(x,y-e,z))/(2*e),(delta(x,y,z+e)-delta(x,y,z-e))/(2*e)))
  else:jac.append((0,0,0))
 new_normals=[]
 for loop,n in zip(m.loops,smooth_normals):
  dx,dy,dz=jac[loop.vertex_index];nw=nm@n;nw.normalize();nc=Vector((nw.x,nw.z,-nw.y));nz=nc.z/(1+dz);nc=Vector((nc.x-dx*nz,nc.y-dy*nz,nz));nw=Vector((nc.x,-nc.z,nc.y));nl=im@nw;nl.normalize();new_normals.append(tuple(nl))
 m.normals_split_custom_set(new_normals)
 mat=bpy.data.materials.new('Final equivalent Three material');mat.use_nodes=True;nodes=mat.node_tree.nodes;links=mat.node_tree.links;bs=nodes.get('Principled BSDF');bs.inputs['Roughness'].default_value=1;bs.inputs['Metallic'].default_value=0
 old=nodes.new('ShaderNodeTexImage');old.image=bpy.data.images.load(str(BASE));old.image.colorspace_settings.name='sRGB'
 tone=nodes.new('ShaderNodeTexImage');tone.image=bpy.data.images.load(str(ROOT/'src/assets/hinako-tone.jpg'));tone.image.colorspace_settings.name='sRGB'
 attr=nodes.new('ShaderNodeAttribute');attr.attribute_name='hinakoFaceBlend'
 mix=nodes.new('ShaderNodeMixRGB');mix.blend_type='MIX';links.new(attr.outputs['Fac'],mix.inputs[0]);links.new(old.outputs['Color'],mix.inputs[1]);links.new(tone.outputs['Color'],mix.inputs[2]);links.new(mix.outputs[0],bs.inputs['Base Color'])
 normal=nodes.new('ShaderNodeTexImage');normal.image=bpy.data.images.load(str(NORMAL));normal.image.colorspace_settings.name='Non-Color';norm=nodes.new('ShaderNodeNormalMap');norm.inputs['Strength'].default_value=.55;links.new(normal.outputs['Color'],norm.inputs['Color']);links.new(norm.outputs['Normal'],bs.inputs['Normal'])
 m.materials.clear();m.materials.append(mat)
scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.samples=40;scene.cycles.use_denoising=False;scene.render.resolution_x=900;scene.render.resolution_y=1000;scene.render.resolution_percentage=100;scene.render.image_settings.file_format='PNG'
scene.world.use_nodes=True;scene.world.node_tree.nodes['Background'].inputs['Color'].default_value=(.32,.35,.39,1);scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value=.45
scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast';scene.view_settings.exposure=-.2
def area(name,pos,energy,size):
 d=bpy.data.lights.new(name,'AREA');d.energy=energy;d.shape='DISK';d.size=size;o=bpy.data.objects.new(name,d);scene.collection.objects.link(o);o.location=pos;o.rotation_euler=(Vector((0,0,float(hi[2]-.22)))-o.location).to_track_quat('-Z','Y').to_euler()
area('Key',(-2,-3,3),210,3);area('Fill',(2,-1,1.4),80,3);area('Rim',(1,2,2.6),150,2)
d=bpy.data.cameras.new('Camera');cam=bpy.data.objects.new('Camera',d);scene.collection.objects.link(cam);scene.camera=cam;d.type='ORTHO';d.ortho_scale=.43;z=float(hi[2]-.16);cam.location=(1.25,-3,z);cam.rotation_euler=(Vector((0,0,z))-cam.location).to_track_quat('-Z','Y').to_euler();scene.render.filepath=str(OUT/'appearance-render.png');bpy.ops.render.render(write_still=True)
(OUT/'appearance-render.json').write_text(json.dumps(stats,indent=2,default=float));print('FINISHED_APPEARANCE',json.dumps(stats,default=float))
