"""Render evaluated production snapshots with their own material maps, not body UV substitutes."""
import argparse
import json
import sys
from pathlib import Path
import bpy
from mathutils import Vector

parser=argparse.ArgumentParser()
parser.add_argument('--input',required=True)
parser.add_argument('--out')
parser.add_argument('--views',nargs='+',default=['front','threequarter','side'])
parser.add_argument('--samples',type=int,default=24)
parser.add_argument('--size',type=int,default=760)
parser.add_argument('--portrait',action='store_true')
parser.add_argument('--clay',action='store_true')
args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
file=Path(args.input);folder=file.parent;data=json.loads(file.read_text());out=Path(args.out) if args.out else folder;out.mkdir(parents=True,exist_ok=True)
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
def vec(p):return(p[0],-p[2],p[1])
def mapped_uv(uv,texture):
 matrix=texture.get('matrix',[1,0,0,0,1,0,0,0,1]);u,v=uv;x=matrix[0]*u+matrix[3]*v+matrix[6];y=matrix[1]*u+matrix[4]*v+matrix[7]
 return(x,y if texture.get('flipY') else 1-y)
def make_material(source,index,mesh,item):
 mat=bpy.data.materials.new(source['name'] or 'material-'+str(index));mat.use_nodes=True;nodes=mat.node_tree.nodes;links=mat.node_tree.links;bs=nodes.get('Principled BSDF')
 bs.inputs['Base Color'].default_value=(*source['color'],1);bs.inputs['Roughness'].default_value=source['roughness'];bs.inputs['Metallic'].default_value=source['metalness']
 if 'Coat Weight' in bs.inputs:bs.inputs['Coat Weight'].default_value=source.get('clearcoat',0)
 if 'Coat Roughness' in bs.inputs:bs.inputs['Coat Roughness'].default_value=source.get('clearcoatRoughness',0)
 if 'Specular IOR Level' in bs.inputs:bs.inputs['Specular IOR Level'].default_value=source.get('specularIntensity',1)*.5
 def image_node(tex,label,color=True):
  uv_name='UV_'+str(index)+'_'+label;layer=mesh.uv_layers.new(name=uv_name);channel=tex.get('channel',0);coords=item['uvs'].get('uv' if channel==0 else 'uv'+str(channel)) or item['uvs'].get('uv')
  if label=='neckbody' and item.get('neckUV'):coords=item['neckUV']
  if coords:
   for loop in mesh.loops:layer.data[loop.index].uv=mapped_uv(coords[loop.vertex_index*2:loop.vertex_index*2+2],tex)
  image=nodes.new('ShaderNodeTexImage');image.image=bpy.data.images.load(str(folder/tex['file']),check_existing=True);image.image.colorspace_settings.name='sRGB' if color else 'Non-Color'
  uv=nodes.new('ShaderNodeUVMap');uv.uv_map=uv_name;links.new(uv.outputs['UV'],image.inputs['Vector']);return image
 maps=source['maps'];colour=None
 if maps.get('map'):colour=image_node(maps['map'],'colour').outputs['Color']
 if item.get('faceBlend') and data.get('toneMap') and colour:
  tone=image_node(data['toneMap'],'tone');attr=nodes.new('ShaderNodeAttribute');attr.attribute_name='hinakoFaceBlend';mix=nodes.new('ShaderNodeMixRGB');links.new(attr.outputs['Fac'],mix.inputs[0]);links.new(colour,mix.inputs[1]);links.new(tone.outputs['Color'],mix.inputs[2]);colour=mix.outputs[0]
 if colour:
  mul=nodes.new('ShaderNodeMixRGB');mul.blend_type='MULTIPLY';mul.inputs[0].default_value=1;mul.inputs[2].default_value=(*source['color'],1);links.new(colour,mul.inputs[1]);colour=mul.outputs[0]
 if source.get('vertexColors') and item.get('vertexColors'):
  attr=nodes.new('ShaderNodeAttribute');attr.attribute_name='vertexColour'
  if colour:
   mul=nodes.new('ShaderNodeMixRGB');mul.blend_type='MULTIPLY';mul.inputs[0].default_value=1;links.new(colour,mul.inputs[1]);links.new(attr.outputs['Color'],mul.inputs[2]);colour=mul.outputs[0]
  else:colour=attr.outputs['Color']
 if colour and maps.get('hinakoNeckBodyMap') and item.get('neckBlend'):
  neck=image_node(maps['hinakoNeckBodyMap'],'neckbody');attr=nodes.new('ShaderNodeAttribute');attr.attribute_name='hinakoNeckBlend';mix=nodes.new('ShaderNodeMixRGB');links.new(attr.outputs['Fac'],mix.inputs[0]);links.new(colour,mix.inputs[1]);links.new(neck.outputs['Color'],mix.inputs[2]);colour=mix.outputs[0]
 if colour and item.get('neckColor') and item.get('neckBlend'):
  neck=nodes.new('ShaderNodeAttribute');neck.attribute_name='hinakoNeckColor';attr=nodes.new('ShaderNodeAttribute');attr.attribute_name='hinakoNeckBlend';mix=nodes.new('ShaderNodeMixRGB');links.new(attr.outputs['Fac'],mix.inputs[0]);links.new(colour,mix.inputs[1]);links.new(neck.outputs['Color'],mix.inputs[2]);colour=mix.outputs[0]
 hair=source.get('hairFinish') if item.get('hairMask') else None
 hair_mask=None
 if hair:
  # Same production mask and linear-light colour equation. Cycles' Principled
  # anisotropic BRDF is an approximation of Three's; this is a CPU review only.
  attr=nodes.new('ShaderNodeAttribute');attr.attribute_name='hinakoHairMask';hair_mask=attr.outputs['Fac']
  def math_node(operation,*values):
   node=nodes.new('ShaderNodeMath');node.operation=operation
   for i,value in enumerate(values):
    if isinstance(value,(int,float)):node.inputs[i].default_value=value
    else:links.new(value,node.inputs[i])
   return node.outputs[0]
  def vector_node(operation,*values):
   node=nodes.new('ShaderNodeVectorMath');node.operation=operation
   for i,value in enumerate(values):
    if isinstance(value,(list,tuple)):node.inputs[i].default_value=value
    else:links.new(value,node.inputs[i])
   return node.outputs['Value'] if operation=='DOT_PRODUCT' else node.outputs['Vector']
  def blend(a,b):
   return math_node('ADD',math_node('MULTIPLY',a,math_node('SUBTRACT',1,hair_mask)),math_node('MULTIPLY',b,hair_mask))
  if colour and item.get('hairClip'):
   def smooth_node(a,b,value):
    t=math_node('MINIMUM',1,math_node('MAXIMUM',0,math_node('DIVIDE',math_node('SUBTRACT',value,a),b-a)))
    return math_node('MULTIPLY',math_node('MULTIPLY',t,t),math_node('SUBTRACT',3,math_node('MULTIPLY',2,t)))
   separate=nodes.new('ShaderNodeSeparateColor');links.new(colour,separate.inputs[0]);r,g,b=[separate.outputs[i] for i in range(3)];minimum=math_node('MINIMUM',r,math_node('MINIMUM',g,b));clip=nodes.new('ShaderNodeAttribute');clip.attribute_name='hinakoHairClip';texel=smooth_node(.075,.14,minimum);hair_mask=math_node('MULTIPLY',hair_mask,math_node('SUBTRACT',1,math_node('MULTIPLY',clip.outputs['Fac'],texel)))
  if colour:
   gained=vector_node('MULTIPLY',colour,[hair['gain']]*3);luma=vector_node('DOT_PRODUCT',gained,[.2126,.7152,.0722]);excess=math_node('MAXIMUM',math_node('SUBTRACT',luma,.065),0);shoulder=math_node('DIVIDE',math_node('ADD',.065,math_node('DIVIDE',excess,math_node('ADD',1,math_node('DIVIDE',excess,.09)))),math_node('MAXIMUM',luma,.065))
   scaled=nodes.new('ShaderNodeVectorMath');scaled.operation='SCALE';links.new(gained,scaled.inputs[0]);links.new(shoulder,scaled.inputs[3]);warm=vector_node('MULTIPLY',scaled.outputs['Vector'],[1,.985,.96]);mix=nodes.new('ShaderNodeMixRGB');links.new(hair_mask,mix.inputs[0]);links.new(colour,mix.inputs[1]);links.new(warm,mix.inputs[2]);colour=mix.outputs[0]
  links.new(blend(source['roughness'],hair['roughness']),bs.inputs['Roughness'])
  if 'Specular IOR Level' in bs.inputs:links.new(blend(source.get('specularIntensity',1)*.5,hair['specular'][0]/(.08*hair['specularF90'])),bs.inputs['Specular IOR Level'])
  if 'Specular Tint' in bs.inputs:
   mix=nodes.new('ShaderNodeMixRGB');links.new(hair_mask,mix.inputs[0]);mix.inputs[1].default_value=(1,1,1,1);mix.inputs[2].default_value=(*[v/hair['specular'][0] for v in hair['specular']],1);links.new(mix.outputs[0],bs.inputs['Specular Tint'])
  anisotropy_input='Anisotropic IOR Level' if 'Anisotropic IOR Level' in bs.inputs else 'Anisotropic'
  if anisotropy_input in bs.inputs:links.new(math_node('MULTIPLY',hair_mask,hair['anisotropy']),bs.inputs[anisotropy_input])
  if 'Tangent' in bs.inputs:
   flow=nodes.new('ShaderNodeAttribute');flow.attribute_name='hinakoHairFlow';links.new(flow.outputs['Vector'],bs.inputs['Tangent'])
 if colour:links.new(colour,bs.inputs['Base Color'])
 if maps.get('normalMap'):
  image=image_node(maps['normalMap'],'normal',False);normal=nodes.new('ShaderNodeNormalMap');normal.inputs['Strength'].default_value=abs(source.get('normalScale',[1,1])[0]);links.new(image.outputs['Color'],normal.inputs['Color']);links.new(normal.outputs['Normal'],bs.inputs['Normal'])
  if item.get('neckBlend'):
   attr=nodes.new('ShaderNodeAttribute');attr.attribute_name='hinakoNeckBlend';fade=nodes.new('ShaderNodeMath');fade.operation='SUBTRACT';fade.inputs[0].default_value=1;links.new(attr.outputs['Fac'],fade.inputs[1]);multiply=nodes.new('ShaderNodeMath');multiply.operation='MULTIPLY';multiply.inputs[1].default_value=abs(source.get('normalScale',[1,1])[0]);links.new(fade.outputs[0],multiply.inputs[0]);links.new(multiply.outputs[0],normal.inputs['Strength'])
  if hair_mask:links.new(math_node('MULTIPLY',abs(source.get('normalScale',[1,1])[0]),blend(1,hair['normalStrength'])),normal.inputs['Strength'])
 for name,channel,input_name,factor in[('roughnessMap','Green','Roughness',source['roughness']),('metalnessMap','Blue','Metallic',source['metalness'])]:
  if not maps.get(name):continue
  image=image_node(maps[name],name,False);separate=nodes.new('ShaderNodeSeparateColor');links.new(image.outputs['Color'],separate.inputs[0]);multiply=nodes.new('ShaderNodeMath');multiply.operation='MULTIPLY';multiply.inputs[1].default_value=factor;links.new(separate.outputs[channel],multiply.inputs[0]);links.new(multiply.outputs[0],bs.inputs[input_name])
 if hair_mask:
  # Principled fixes grazing reflectance at one; production hair lowers F90.
  # A Lambert/Principled mix matches that bound and the F0 above compensates.
  diffuse=nodes.new('ShaderNodeBsdfDiffuse');diffuse.inputs['Roughness'].default_value=0
  if colour:links.new(colour,diffuse.inputs['Color'])
  for link in list(bs.inputs['Normal'].links):links.new(link.from_socket,diffuse.inputs['Normal'])
  mix=nodes.new('ShaderNodeMixShader');links.new(math_node('MULTIPLY',hair_mask,1-hair['specularF90']),mix.inputs[0]);links.new(bs.outputs[0],mix.inputs[1]);links.new(diffuse.outputs[0],mix.inputs[2]);links.new(mix.outputs[0],nodes.get('Material Output').inputs['Surface'])
 return mat
visible_points=[]
for item in data['meshes']:
 p=item['positions'];vertices=[vec(p[i:i+3]) for i in range(0,len(p),3)];indices=item['indices'];faces=[indices[i:i+3] for i in range(0,len(indices),3)];mesh=bpy.data.meshes.new(item['name']);mesh.from_pydata(vertices,[],faces);mesh.update();obj=bpy.data.objects.new(item['name'],mesh);bpy.context.collection.objects.link(obj)
 for poly in mesh.polygons:poly.use_smooth=True
 if item['normals']:mesh.normals_split_custom_set_from_vertices([vec(item['normals'][i:i+3]) for i in range(0,len(item['normals']),3)])
 if item.get('faceBlend'):
  attr=mesh.color_attributes.new(name='hinakoFaceBlend',type='FLOAT_COLOR',domain='POINT')
  for i,w in enumerate(item['faceBlend']):attr.data[i].color=(w,w,w,1)
 if item.get('neckBlend'):
  attr=mesh.color_attributes.new(name='hinakoNeckBlend',type='FLOAT_COLOR',domain='POINT')
  for i,w in enumerate(item['neckBlend']):attr.data[i].color=(w,w,w,1)
 if item.get('neckColor'):
  attr=mesh.color_attributes.new(name='hinakoNeckColor',type='FLOAT_COLOR',domain='POINT');col=item['neckColor']
  for i in range(len(vertices)):attr.data[i].color=(*col[i*3:i*3+3],1)
 if item.get('hairMask'):
  attr=mesh.color_attributes.new(name='hinakoHairMask',type='FLOAT_COLOR',domain='POINT')
  for i,w in enumerate(item['hairMask']):attr.data[i].color=(w,w,w,1)
 if item.get('hairFlow'):
  attr=mesh.attributes.new(name='hinakoHairFlow',type='FLOAT_VECTOR',domain='POINT');flow=item['hairFlow']
  for i in range(len(vertices)):attr.data[i].vector=vec(flow[i*3:i*3+3])
 if item.get('hairClip'):
  attr=mesh.color_attributes.new(name='hinakoHairClip',type='FLOAT_COLOR',domain='POINT')
  for i,w in enumerate(item['hairClip']):attr.data[i].color=(w,w,w,1)
 if item.get('vertexColors'):
  attr=mesh.color_attributes.new(name='vertexColour',type='FLOAT_COLOR',domain='POINT');col=item['vertexColors']['values'];n=item['vertexColors']['itemSize']
  for i in range(len(vertices)):attr.data[i].color=(*col[i*n:i*n+3],col[i*n+3] if n>3 else 1)
 for i,material_id in enumerate(item['materials']):mesh.materials.append(make_material(data['materials'][material_id],material_id,mesh,item))
 for group in item['groups']:
  for i in range(group['start']//3,(group['start']+group['count'])//3):mesh.polygons[i].material_index=group['materialIndex']
 visible_points.extend(Vector(vertices[i]) for i in set(indices))
lo=Vector(tuple(min(p[i] for p in visible_points) for i in range(3)));hi=Vector(tuple(max(p[i] for p in visible_points) for i in range(3)));centre=(lo+hi)/2;height=hi.z-lo.z
scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.samples=args.samples;scene.cycles.use_denoising=False;scene.render.resolution_x=args.size;scene.render.resolution_y=round(args.size*1.1);scene.render.resolution_percentage=100;scene.render.image_settings.file_format='PNG'
scene.world.use_nodes=True;scene.world.node_tree.nodes['Background'].inputs['Color'].default_value=(.62,.66,.7,1);scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value=.45;scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast';scene.view_settings.exposure=-.25
aim=Vector(vec(data.get('headFocus',[0,1.45,.02]))) if args.portrait else centre
def light(name,pos,power,size):
 d=bpy.data.lights.new(name,'AREA');d.energy=power;d.shape='DISK';d.size=size;o=bpy.data.objects.new(name,d);scene.collection.objects.link(o);o.location=pos;o.rotation_euler=(aim-o.location).to_track_quat('-Z','Y').to_euler()
light('Daylight key',(-2,-3,4),260,3);light('Fill',(2,-1,2),90,2.5);light('Rim',(2,2,4),180,2)
d=bpy.data.cameras.new('Inspection camera');cam=bpy.data.objects.new('Inspection camera',d);scene.collection.objects.link(cam);scene.camera=cam;d.type='ORTHO';d.ortho_scale=.36 if args.portrait else height*1.12
clay=bpy.data.materials.new('Neutral clay');clay.use_nodes=True;bs=clay.node_tree.nodes.get('Principled BSDF');bs.inputs['Base Color'].default_value=(.38,.36,.34,1);bs.inputs['Roughness'].default_value=.72
if args.clay:scene.view_layers[0].material_override=clay
for view in args.views:
 direction=Vector({'front':(0,-4,0),'threequarter':(2.3,-4,0),'side':(4,0,0),'back':(0,4,0)}[view]);cam.location=aim+direction;cam.rotation_euler=(aim-cam.location).to_track_quat('-Z','Y').to_euler();scene.render.filepath=str(out/(file.stem+('-portrait' if args.portrait else '')+('-clay' if args.clay else '')+'-'+view+'.png'));bpy.ops.render.render(write_still=True);print('PRODUCTION_POSE_RENDERED',view,flush=True)
