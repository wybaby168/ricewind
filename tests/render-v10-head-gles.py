"""Controlled offscreen review using production Three r170 GLSL and evaluated meshes.
Mesa GLES software rendering, not a browser/WebGL game screenshot. Skinning has
already been evaluated by Three. Source UVs, maps, masks and PBR hooks are used.
"""
import argparse
import ctypes as C
import json
from pathlib import Path
import numpy as np
from PIL import Image

parser=argparse.ArgumentParser();parser.add_argument('--input',required=True);parser.add_argument('--out',required=True);parser.add_argument('--views',nargs='+',default=['front','back']);parser.add_argument('--before',action='store_true');parser.add_argument('--size',type=int,default=700);args=parser.parse_args()
file=Path(args.input);data=json.loads(file.read_text());out=Path(args.out);out.mkdir(parents=True,exist_ok=True);width=args.size;height=round(args.size*1.1)
E=C.CDLL('libEGL.so.1');G=C.CDLL('libGLESv2.so.2');I=C.c_int;P=C.c_void_p;U=C.c_uint;F=C.c_float
def fn(lib,name,result,types):
 f=getattr(lib,name);f.restype=result;f.argtypes=types;return f
def gl(name,result,types):return fn(G,name,result,types)
get=fn(E,'eglGetProcAddress',P,[C.c_char_p]);get_display=C.CFUNCTYPE(P,U,P,C.POINTER(I))(get(b'eglGetPlatformDisplayEXT'));display=get_display(0x31dd,None,None);major=I();minor=I()
if not fn(E,'eglInitialize',U,[P,C.POINTER(I),C.POINTER(I)])(display,C.byref(major),C.byref(minor)):raise RuntimeError('EGL unavailable')
fn(E,'eglBindAPI',U,[U])(0x30a0);config=P();count=I();ca=(I*13)(0x3040,0x40,0x3033,1,0x3024,8,0x3023,8,0x3022,8,0x3025,24,0x3038);fn(E,'eglChooseConfig',U,[P,C.POINTER(I),C.POINTER(P),I,C.POINTER(I)])(display,ca,C.byref(config),1,C.byref(count));context=fn(E,'eglCreateContext',P,[P,P,P,C.POINTER(I)])(display,config,None,(I*3)(0x3098,3,0x3038));surface=fn(E,'eglCreatePbufferSurface',P,[P,P,C.POINTER(I)])(display,config,(I*5)(0x3057,width,0x3056,height,0x3038))
if not fn(E,'eglMakeCurrent',U,[P,P,P,P])(display,surface,surface,context):raise RuntimeError('GLES unavailable')
create_shader=gl('glCreateShader',U,[U]);shader_source=gl('glShaderSource',None,[U,I,C.POINTER(C.c_char_p),C.POINTER(I)]);compile_shader=gl('glCompileShader',None,[U]);shader_param=gl('glGetShaderiv',None,[U,U,C.POINTER(I)]);shader_log=gl('glGetShaderInfoLog',None,[U,I,C.POINTER(I),P]);create_program=gl('glCreateProgram',U,[]);attach_shader=gl('glAttachShader',None,[U,U]);link_program=gl('glLinkProgram',None,[U]);program_param=gl('glGetProgramiv',None,[U,U,C.POINTER(I)]);program_log=gl('glGetProgramInfoLog',None,[U,I,C.POINTER(I),P]);use_program=gl('glUseProgram',None,[U]);location=gl('glGetUniformLocation',I,[U,C.c_char_p]);attribute=gl('glGetAttribLocation',I,[U,C.c_char_p]);uniform1f=gl('glUniform1f',None,[I,F]);uniform1i=gl('glUniform1i',None,[I,I]);uniform2f=gl('glUniform2f',None,[I,F,F]);uniform3f=gl('glUniform3f',None,[I,F,F,F]);uniform4f=gl('glUniform4f',None,[I,F,F,F,F]);uniform_mat4=gl('glUniformMatrix4fv',None,[I,I,U,C.POINTER(F)]);uniform_mat3=gl('glUniformMatrix3fv',None,[I,I,U,C.POINTER(F)]);gen_buffers=gl('glGenBuffers',None,[I,C.POINTER(U)]);bind_buffer=gl('glBindBuffer',None,[U,U]);buffer_data=gl('glBufferData',None,[U,C.c_ssize_t,P,U]);vertex_pointer=gl('glVertexAttribPointer',None,[U,I,U,U,I,P]);enable_vertex=gl('glEnableVertexAttribArray',None,[U]);gen_vaos=gl('glGenVertexArrays',None,[I,C.POINTER(U)]);bind_vao=gl('glBindVertexArray',None,[U]);draw=gl('glDrawElements',None,[U,I,U,P]);gen_textures=gl('glGenTextures',None,[I,C.POINTER(U)]);active_texture=gl('glActiveTexture',None,[U]);bind_texture=gl('glBindTexture',None,[U,U]);tex_image=gl('glTexImage2D',None,[U,I,I,I,I,I,U,U,P]);tex_parameter=gl('glTexParameteri',None,[U,U,I]);generate_mipmap=gl('glGenerateMipmap',None,[U]);pixel_store=gl('glPixelStorei',None,[U,I]);viewport=gl('glViewport',None,[I,I,I,I]);clear_color=gl('glClearColor',None,[F,F,F,F]);clear=gl('glClear',None,[U]);read_pixels=gl('glReadPixels',None,[I,I,I,I,U,U,P]);enable=gl('glEnable',None,[U]);depth_func=gl('glDepthFunc',None,[U]);get_string=gl('glGetString',C.c_char_p,[U]);disable=gl('glDisable',None,[U]);blend_func=gl('glBlendFunc',None,[U,U]);depth_mask=gl('glDepthMask',None,[U]);cull_face=gl('glCullFace',None,[U]);front_face=gl('glFrontFace',None,[U])
def compile_program(source):
 shaders=[]
 for stage,kind in [('vertex',0x8b31),('fragment',0x8b30)]:
  text=source[stage].encode();value=C.c_char_p(text);size=I(len(text));shader=create_shader(kind);shader_source(shader,1,C.byref(value),C.byref(size));compile_shader(shader);status=I();shader_param(shader,0x8b81,C.byref(status))
  if not status.value:
   log=C.create_string_buffer(65536);shader_log(shader,len(log),None,log);raise RuntimeError(stage+': '+log.value.decode())
  shaders.append(shader)
 program=create_program()
 for shader in shaders:attach_shader(program,shader)
 link_program(program);status=I();program_param(program,0x8b82,C.byref(status))
 if not status.value:
  log=C.create_string_buffer(65536);program_log(program,len(log),None,log);raise RuntimeError(log.value.decode())
 return program
def uniform(program,name,value,integer=False):
 loc=location(program,name.encode())
 if loc<0:return
 if isinstance(value,(list,tuple,np.ndarray)):
  if len(value)==4:uniform4f(loc,*value)
  elif len(value)==3:uniform3f(loc,*value)
  elif len(value)==2:uniform2f(loc,*value)
 else:(uniform1i if integer else uniform1f)(loc,value)
def matrix(program,name,value,n):
 loc=location(program,name.encode())
 if loc>=0:
  a=np.asarray(value,dtype=np.float32);(uniform_mat4 if n==4 else uniform_mat3)(loc,1,0,a.ctypes.data_as(C.POINTER(F)))
textures={}
def texture(source):
 key=source['file']+'|'+source.get('colorSpace','')
 if key in textures:return textures[key]
 image=Image.open(file.parent/source['file']).convert('RGBA')
 if source.get('flipY'):image=image.transpose(Image.Transpose.FLIP_TOP_BOTTOM)
 pixels=np.asarray(image,dtype=np.uint8);tex=U();gen_textures(1,C.byref(tex));bind_texture(0x0de1,tex);pixel_store(0x0cf5,1);tex_image(0x0de1,0,0x8c43 if source.get('colorSpace')=='srgb' else 0x8058,image.width,image.height,0,0x1908,0x1401,pixels.ctypes.data_as(P));generate_mipmap(0x0de1);tex_parameter(0x0de1,0x2801,0x2703);tex_parameter(0x0de1,0x2800,0x2601);tex_parameter(0x0de1,0x2802,0x812f);tex_parameter(0x0de1,0x2803,0x812f);textures[key]=tex.value;return tex.value
def bind_textures(program,material):
 sources={**material['maps']}
 if data.get('toneMap'):sources['hinakoToneMap']=data['toneMap']
 unit=0
 for name,source in sources.items():
  loc=location(program,name.encode())
  if loc<0:continue
  active_texture(0x84c0+unit);bind_texture(0x0de1,texture(source));uniform1i(loc,unit);matrix(program,name+'Transform',source['matrix'],3);unit+=1
def make_vao(program,item):
 vao=U();gen_vaos(1,C.byref(vao));bind_vao(vao)
 attributes={'position':(item['positions'],3),'normal':(item['normals'],3)}
 for name,values in item['uvs'].items():attributes[name]=(values,2)
 for name,attribute_data in item.get('extraAttributes',{}).items():attributes[name]=(attribute_data['values'],attribute_data['itemSize'])
 for name,key,size in [('hinakoFaceBlend','faceBlend',1),('hinakoNeckBlend','neckBlend',1),('hinakoNeckColor','neckColor',3),('hinakoHairClip','hairClip',1)]:
  if item.get(key):attributes[name]=(item[key],size)
 if item.get('hairMask'):
  mask=np.array(item['hairMask'],dtype=np.float32);mask*=0 if args.before else 1;flow=np.array(item['hairFlow'],dtype=np.float32).reshape(-1,3);attributes['hinakoHairData']=(np.column_stack((mask,flow)).flatten(),4)
 if item.get('vertexColors'):attributes['color']=(item['vertexColors']['values'],item['vertexColors']['itemSize'])
 for name,(values,size) in attributes.items():
  loc=attribute(program,name.encode())
  if loc<0 or values is None:continue
  buf=U();gen_buffers(1,C.byref(buf));bind_buffer(0x8892,buf);values=np.array(values,dtype=np.float32);buffer_data(0x8892,values.nbytes,values.ctypes.data_as(P),0x88e4);vertex_pointer(loc,size,0x1406,0,0,None);enable_vertex(loc)
 indices=np.array(item['indices'],dtype=np.uint32);buf=U();gen_buffers(1,C.byref(buf));bind_buffer(0x8893,buf);buffer_data(0x8893,indices.nbytes,indices.ctypes.data_as(P),0x88e4);return vao.value
programs=[compile_program(m['softwareShader']) for m in data['materials']];draws=[]
for item in data['meshes']:
 for group in item['groups']:
  material_id=item['materials'][group['materialIndex']];program=programs[material_id];draws.append((program,make_vao(program,item),data['materials'][material_id],group,np.asarray(item['positions'],dtype=np.float32).reshape(-1,3).mean(axis=0),item.get('frontFaceCW',False)))
enable(0x0b71);depth_func(0x0203);viewport(0,0,width,height);focus=np.array(data['headFocus']);projection=np.array([[2/.36,0,0,0],[0,2/(.36*height/width),0,0],[0,0,-2/(10-.01),-(10+.01)/(10-.01)],[0,0,0,1]],dtype=np.float32);identity=np.eye(4,dtype=np.float32)
for view in args.views:
 direction=np.array({'front':[0,0,3],'back':[0,0,-3],'threequarter':[1.6,0,3],'side':[3,0,0],'leftside':[-3,0,0],'leftquarter':[-1.6,0,3],'under':[0,-1.2,3],'above':[0,1.5,3]}[view],dtype=float);eye=focus+direction;z=direction/np.linalg.norm(direction);x=np.cross([0,1,0],z);x/=np.linalg.norm(x);y=np.cross(z,x);view_matrix=np.eye(4);view_matrix[:3,:3]=[x,y,z];view_matrix[:3,3]=-view_matrix[:3,:3]@eye;rotation=view_matrix[:3,:3];key_world=z*.72-x*.42+np.array([0,.85,0]);key_world/=np.linalg.norm(key_world);light=rotation@key_world;hemi=rotation@np.array([0,1,0]);clear_color(.33,.37,.37,1);depth_mask(1);clear(0x4000|0x0100)
 ordered=sorted(draws,key=lambda d:(bool(d[2].get('transparent')),float(np.dot(d[4]-eye,z)) if d[2].get('transparent') else 0))
 for program,vao,material,group,centre,clockwise in ordered:
  if material.get('transparent'):
   enable(0x0be2);blend_func(0x0302,0x0303)
  else:disable(0x0be2)
  depth_mask(1 if material.get('depthWrite',True) else 0)
  if material.get('side',0)==2:disable(0x0b44)
  else:enable(0x0b44);cull_face(0x0404 if material.get('side',0)==1 else 0x0405)
  front_face(0x0900 if clockwise else 0x0901)
  use_program(program);bind_vao(vao);matrix(program,'modelMatrix',identity.T.flatten(),4);matrix(program,'modelViewMatrix',view_matrix.T.flatten(),4);matrix(program,'viewMatrix',view_matrix.T.flatten(),4);matrix(program,'projectionMatrix',projection.T.flatten(),4);matrix(program,'normalMatrix',rotation.T.flatten(),3)
  uniform(program,'cameraPosition',eye);uniform(program,'isOrthographic',1,True);uniform(program,'diffuse',material['color']);uniform(program,'opacity',material['opacity']);uniform(program,'roughness',material['roughness']);uniform(program,'metalness',material['metalness']);uniform(program,'emissive',np.array(material['emissive'])*material['emissiveIntensity']);uniform(program,'toneMappingExposure',1.02);uniform(program,'ior',material.get('ior',1.5));uniform(program,'clearcoat',material.get('clearcoat',0));uniform(program,'clearcoatRoughness',material.get('clearcoatRoughness',0));uniform(program,'specularIntensity',material.get('specularIntensity',1));uniform(program,'specularColor',material.get('specularColor',[1,1,1]));uniform(program,'anisotropyVector',[material.get('anisotropy',0)*np.cos(material.get('anisotropyRotation',0)),material.get('anisotropy',0)*np.sin(material.get('anisotropyRotation',0))]);uniform(program,'normalScale',material['normalScale']);uniform(program,'receiveShadow',0,True);uniform(program,'ambientLightColor',[.07,.075,.075]);uniform(program,'directionalLights[0].direction',light);uniform(program,'directionalLights[0].color',[3.0,2.9,2.75]);uniform(program,'hemisphereLights[0].direction',hemi);uniform(program,'hemisphereLights[0].skyColor',[1.1,1.17,1.2]);uniform(program,'hemisphereLights[0].groundColor',[.40,.36,.31])
  for name,value in material['softwareShader'].get('customUniforms',{}).items():uniform(program,name,value,isinstance(value,bool))
  hair=material.get('hairFinish')
  if hair:
   for name,key in [('hinakoHairGain','gain'),('hinakoHairRoughness','roughness'),('hinakoHairNormalStrength','normalStrength'),('hinakoHairSpecular','specular'),('hinakoHairF90','specularF90')]:
    if key in hair:uniform(program,name,hair[key])
   if 'anisotropy' in hair:uniform(program,'anisotropyVector',[hair['anisotropy'],0])
  bind_textures(program,material);draw(0x0004,group['count'],0x1405,P(group['start']*4))
 gl('glFinish',None,[])();pixels=np.empty((height,width,4),dtype=np.uint8);read_pixels(0,0,width,height,0x1908,0x1401,pixels.ctypes.data_as(P));image=Image.fromarray(pixels[::-1]);target=out/((data.get('poseName') or data.get('lod') or 'head')+('-before' if args.before else '-after')+'-'+view+'.png');image.save(target);print(str(target),flush=True)
report={'source':'Actual evaluated production geometry, original textures and production Three r170 material shaders','render':'Surfaceless Mesa GLES software under controlled portrait lighting; not browser/WebGL game capture','renderer':get_string(0x1f01).decode(),'size':[width,height],'transparentPass':'sorted, source-alpha blending, per-material depthWrite and clearcoat uniforms','backfaceCulling':'per-material side and baked transform handedness','beforeHairTreatment':args.before,'views':args.views};(out/('render-method-'+(data.get('poseName') or data.get('lod') or 'head')+('-before' if args.before else '-after')+'.json')).write_text(json.dumps(report,indent=2))
