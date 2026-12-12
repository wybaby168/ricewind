# Production Three.js meshes, UVs, per-instance colours and matrices.
# Cycles CPU approximates live lighting; wind and custom WebGL micro-shading
# are not executed. These are scene-validation views, not browser screenshots.
import bpy,json,math,sys
import numpy as np
from pathlib import Path
from mathutils import Vector
root=Path(__file__).resolve().parent.parent
folder=root/'validation-v8/landscape-render'
spec=json.loads((folder/'scene.json').read_text())
view_name=sys.argv[sys.argv.index('--')+1] if '--' in sys.argv else 'cosmos-village'
view=next(v for v in spec['views'] if v['name']==view_name)
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.samples=40;scene.cycles.use_denoising=False
scene.render.resolution_x=1440;scene.render.resolution_y=900;scene.render.resolution_percentage=100
scene.cycles.max_bounces=4;scene.cycles.transparent_max_bounces=6
scene.world.use_nodes=True;scene.world.node_tree.nodes['Background'].inputs['Color'].default_value=(.56,.67,.74,1);scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value=.72
horizon=(.7084,.7454,.6172,1)
for ld in list(bpy.data.lights):bpy.data.lights.remove(ld)
ld=bpy.data.lights.new('Production sun direction approximation','SUN');light=bpy.data.objects.new('Daylight',ld);scene.collection.objects.link(light);ld.energy=2.3;ld.angle=.048;ld.color=(1,.948,.826);light.rotation_euler=Vector((-.5,-.4,-.7)).to_track_quat('-Z','Y').to_euler()
# Read source arrays once. Shared templates are expanded for CPU rendering;
# the browser continues using the fixed GPU instance pools.
types={'Float32Array':np.float32,'Float64Array':np.float64,'Uint32Array':np.uint32,'Uint16Array':np.uint16,'Uint8Array':np.uint8}
def read(a):return np.fromfile(folder/a['file'],dtype=types[a['type']])
geos={}
for g in spec['geometry']:
 a={k:read(v).reshape((-1,v['itemSize'])) for k,v in g['attrs'].items()};indices=read(g['index']).astype(np.int32).reshape((-1,3)) if g['index'] else np.arange(len(a['position']),dtype=np.int32).reshape((-1,3));geos[g['id']]=(g,a,indices)
images={};materials={}
for m in spec['materials']:
 mat=bpy.data.materials.new(m['name'] or 'Source material '+str(m['id']));mat.use_nodes=True;nt=mat.node_tree;nt.nodes.clear();out=nt.nodes.new('ShaderNodeOutputMaterial');bs=nt.nodes.new('ShaderNodeBsdfPrincipled');bs.inputs['Roughness'].default_value=m['roughness'];bs.inputs['Metallic'].default_value=m['metalness'];
 base=nt.nodes.new('ShaderNodeRGB');base.outputs[0].default_value=(*m['color'],1)
 attr=nt.nodes.new('ShaderNodeVertexColor');attr.layer_name='colour';mul=nt.nodes.new('ShaderNodeMixRGB');mul.blend_type='MULTIPLY';mul.inputs[0].default_value=1;nt.links.new(base.outputs[0],mul.inputs[1]);nt.links.new(attr.outputs['Color'],mul.inputs[2]);colour=mul.outputs[0]
 pano=m['name']=='Satoyama generated forest panorama beyond the ridges'
 tex=None
 if m.get('map') and (m['map'].get('asset') or m['map'].get('file')):
  asset=m['map'].get('file') or str(Path(spec['assets'])/m['map']['asset']);tex=nt.nodes.new('ShaderNodeTexImage')
  if asset not in images:images[asset]=bpy.data.images.load(asset);images[asset].colorspace_settings.name='sRGB'
  tex.image=images[asset];tex.extension='REPEAT';uv=nt.nodes.new('ShaderNodeTexCoord');mapping=nt.nodes.new('ShaderNodeVectorMath');mapping.operation='MULTIPLY';mapping.inputs[1].default_value=(*m['map']['repeat'],1);nt.links.new(uv.outputs['UV'],mapping.inputs[0]);uvout=mapping.outputs['Vector']
  if pano or m['map']['wrapS']==1002:
   separate=nt.nodes.new('ShaderNodeSeparateXYZ');nt.links.new(uvout,separate.inputs[0]);ping=nt.nodes.new('ShaderNodeMath');ping.operation='PINGPONG';ping.inputs[1].default_value=1;nt.links.new(separate.outputs['X'],ping.inputs[0]);combine=nt.nodes.new('ShaderNodeCombineXYZ');nt.links.new(ping.outputs[0],combine.inputs['X']);pingy=nt.nodes.new('ShaderNodeMath');pingy.operation='PINGPONG';pingy.inputs[1].default_value=1;nt.links.new(separate.outputs['Y'],pingy.inputs[0]);nt.links.new(pingy.outputs[0] if not pano else separate.outputs['Y'],combine.inputs['Y']);uvout=combine.outputs[0]
  nt.links.new(uvout,tex.inputs['Vector']);mix=nt.nodes.new('ShaderNodeMixRGB');mix.blend_type='MULTIPLY';mix.inputs[0].default_value=1;nt.links.new(colour,mix.inputs[1]);nt.links.new(tex.outputs['Color'],mix.inputs[2]);
  if m.get('forestLuminanceDetail'):
   bw=nt.nodes.new('ShaderNodeRGBToBW');nt.links.new(tex.outputs['Color'],bw.inputs[0]);scale=nt.nodes.new('ShaderNodeMath');scale.operation='MULTIPLY_ADD';scale.inputs[1].default_value=5.5;scale.inputs[2].default_value=.54;nt.links.new(bw.outputs[0],scale.inputs[0]);nt.links.new(scale.outputs[0],mix.inputs[2]);bump=nt.nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.5;bump.inputs['Distance'].default_value=.13;nt.links.new(bw.outputs[0],bump.inputs['Height']);nt.links.new(bump.outputs[0],bs.inputs['Normal'])
  colour=mix.outputs[0]
 if m.get('canopyMap'):
  tex=nt.nodes.new('ShaderNodeTexImage');tex.image=bpy.data.images.load(m['canopyMap']['file']);tex.image.colorspace_settings.name='sRGB';tex.extension='MIRROR' if 'MIRROR' in [] else 'REPEAT';geom=nt.nodes.new('ShaderNodeNewGeometry');separate=nt.nodes.new('ShaderNodeSeparateXYZ');nt.links.new(geom.outputs['Position'],separate.inputs[0]);combine=nt.nodes.new('ShaderNodeCombineXYZ')
  for axis,div in [('X',160),('Y',-44)]:
   scale=nt.nodes.new('ShaderNodeMath');scale.operation='DIVIDE';scale.inputs[1].default_value=div;nt.links.new(separate.outputs[axis],scale.inputs[0]);ping=nt.nodes.new('ShaderNodeMath');ping.operation='PINGPONG';ping.inputs[1].default_value=1;nt.links.new(scale.outputs[0],ping.inputs[0]);nt.links.new(ping.outputs[0],combine.inputs[axis])
  nt.links.new(combine.outputs[0],tex.inputs['Vector']);xy=nt.nodes.new('ShaderNodeCombineXYZ');nt.links.new(separate.outputs['X'],xy.inputs['X']);nt.links.new(separate.outputs['Y'],xy.inputs['Y']);length=nt.nodes.new('ShaderNodeVectorMath');length.operation='LENGTH';nt.links.new(xy.outputs[0],length.inputs[0]);ramp=nt.nodes.new('ShaderNodeMapRange');ramp.clamp=True;ramp.inputs['From Min'].default_value=151;ramp.inputs['From Max'].default_value=192;nt.links.new(length.outputs['Value'],ramp.inputs['Value']);blend=nt.nodes.new('ShaderNodeMixRGB');nt.links.new(ramp.outputs[0],blend.inputs[0]);nt.links.new(colour,blend.inputs[1]);nt.links.new(tex.outputs['Color'],blend.inputs[2]);colour=blend.outputs[0]
 nt.links.new(colour,bs.inputs['Base Color']);shader=bs.outputs[0]
 if pano:
  haze=nt.nodes.new('ShaderNodeMixRGB');haze.inputs[0].default_value=.40;haze.inputs[2].default_value=horizon;nt.links.new(colour,haze.inputs[1]);em=nt.nodes.new('ShaderNodeEmission');em.inputs['Strength'].default_value=1;nt.links.new(haze.outputs[0],em.inputs['Color']);trans=nt.nodes.new('ShaderNodeBsdfTransparent');mix=nt.nodes.new('ShaderNodeMixShader');nt.links.new(tex.outputs['Alpha'],mix.inputs[0]);nt.links.new(trans.outputs[0],mix.inputs[1]);nt.links.new(em.outputs[0],mix.inputs[2]);shader=mix.outputs[0]
 elif m['name'].startswith('Satoyama slope'):
  noise=nt.nodes.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=.52;noise.inputs['Detail'].default_value=2;coords=nt.nodes.new('ShaderNodeTexCoord');nt.links.new(coords.outputs['Position'] if 'Position' in coords.outputs else coords.outputs['Generated'],noise.inputs['Vector']);bump=nt.nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.15;bump.inputs['Distance'].default_value=.5;nt.links.new(noise.outputs['Fac'],bump.inputs['Height']);nt.links.new(bump.outputs['Normal'],bs.inputs['Normal'])
 if not pano:
  # Three FogExp2 equivalent on camera rays, after source surface shading.
  lightpath=nt.nodes.new('ShaderNodeLightPath');sq=nt.nodes.new('ShaderNodeMath');sq.operation='MULTIPLY';nt.links.new(lightpath.outputs['Ray Length'],sq.inputs[0]);nt.links.new(lightpath.outputs['Ray Length'],sq.inputs[1]);neg=nt.nodes.new('ShaderNodeMath');neg.operation='MULTIPLY';neg.inputs[1].default_value=-(.00067**2);nt.links.new(sq.outputs[0],neg.inputs[0]);exp=nt.nodes.new('ShaderNodeMath');exp.operation='EXPONENT';nt.links.new(neg.outputs[0],exp.inputs[0]);one=nt.nodes.new('ShaderNodeMath');one.operation='SUBTRACT';one.inputs[0].default_value=1;nt.links.new(exp.outputs[0],one.inputs[1]);h=nt.nodes.new('ShaderNodeEmission');h.inputs['Color'].default_value=horizon;h.inputs['Strength'].default_value=1;fogmix=nt.nodes.new('ShaderNodeMixShader');nt.links.new(one.outputs[0],fogmix.inputs[0]);nt.links.new(shader,fogmix.inputs[1]);nt.links.new(h.outputs[0],fogmix.inputs[2]);shader=fogmix.outputs[0]
 nt.links.new(shader,out.inputs['Surface']);materials[m['id']]=mat
# Coordinate transform Three (x,y,z) -> Blender (x,-z,y).
axis=np.array([[1,0,0],[0,0,-1],[0,1,0]],dtype=np.float32)
for mi,item in enumerate(view['meshes']):
 g,a,indices=geos[item['geometry']];p=a['position'];n=a.get('normal');matrices=np.array(item['matrices'],dtype=np.float32).reshape((-1,4,4)).transpose(0,2,1);count=len(matrices);pc=len(p)
 world=np.einsum('nij,vj->nvi',matrices[:,:3,:3],p)+matrices[:,:3,3][:,None,:];verts=(world@axis.T).reshape((-1,3));faces=(indices[None,:,:]+np.arange(count)[:,None,None]*pc).reshape((-1,3));mesh=bpy.data.meshes.new(item['name'] or 'Production batch '+str(mi));mesh.vertices.add(len(verts));mesh.vertices.foreach_set('co',verts.ravel());mesh.loops.add(faces.size);mesh.loops.foreach_set('vertex_index',faces.ravel());mesh.polygons.add(len(faces));mesh.polygons.foreach_set('loop_start',np.arange(0,faces.size,3,dtype=np.int32));mesh.polygons.foreach_set('loop_total',np.full(len(faces),3,dtype=np.int32));mesh.update();mesh.polygons.foreach_set('use_smooth',np.ones(len(faces),dtype=np.bool_))
 if n is not None:
  normalmat=np.linalg.inv(matrices[:,:3,:3]).transpose(0,2,1);normals=(np.einsum('nij,vj->nvi',normalmat,n)@axis.T).reshape((-1,3));normals/=np.maximum(np.linalg.norm(normals,axis=1,keepdims=True),1e-8);mesh.normals_split_custom_set_from_vertices(normals.tolist())
 vc=a.get('color',np.ones_like(p));ic=np.array(item['colors'],dtype=np.float32).reshape((-1,1,3));ca=mesh.color_attributes.new(name='colour',type='FLOAT_COLOR',domain='POINT');values=np.ones((count*pc,4),dtype=np.float32);values[:,:3]=(vc[None,:,:]*ic).reshape((-1,3));ca.data.foreach_set('color',values.ravel())
 if 'uv' in a:
  uv=mesh.uv_layers.new(name='UVMap');uvcoords=np.tile(a['uv'],(count,1))[faces.ravel()];uv.data.foreach_set('uv',uvcoords.ravel())
 mesh.materials.append(materials[item['material']]);ob=bpy.data.objects.new(item['name'] or 'Production batch '+str(mi),mesh);scene.collection.objects.link(ob)
 if mi%10==0:print('SOURCE MESH',mi,len(view['meshes']),len(verts),flush=True)
cd=bpy.data.cameras.new('Gameplay perspective');cam=bpy.data.objects.new('Gameplay perspective',cd);scene.collection.objects.link(cam);scene.camera=cam;cam.location=Vector(view['pos'])@__import__('mathutils').Matrix(axis.tolist()).transposed();target=Vector(view['target'])@__import__('mathutils').Matrix(axis.tolist()).transposed();cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler();cd.type='PERSP';cd.lens=36/(2*math.tan(math.radians(view['fov'])/2)*view['aspect']);cd.sensor_width=36;cd.clip_end=1500
scene.view_settings.view_transform='AgX';scene.render.image_settings.file_format='PNG';scene.render.filepath=str(folder/(view_name+'.png'));bpy.ops.render.render(write_still=True)
