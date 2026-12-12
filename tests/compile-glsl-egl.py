"""Offline GLES compile/link of real Three sources using Mesa surfaceless EGL.
This validates shader source, defines and interfaces; it is not a browser run.
Usage: python tests/compile-glsl-egl.py --input sources.json --out result.json
"""
import argparse
import ctypes as C
import json
from pathlib import Path

parser=argparse.ArgumentParser();parser.add_argument('--input',required=True);parser.add_argument('--out',required=True);args=parser.parse_args()
E=C.CDLL('libEGL.so.1');G=C.CDLL('libGLESv2.so.2');I=C.c_int;P=C.c_void_p;U=C.c_uint
def fn(lib,name,restype,types):
 f=getattr(lib,name);f.restype=restype;f.argtypes=types;return f
get=fn(E,'eglGetProcAddress',P,[C.c_char_p]);get_display=C.CFUNCTYPE(P,U,P,C.POINTER(I))(get(b'eglGetPlatformDisplayEXT'))
display=get_display(0x31dd,None,None);major=I();minor=I()
if not fn(E,'eglInitialize',U,[P,C.POINTER(I),C.POINTER(I)])(display,C.byref(major),C.byref(minor)):raise RuntimeError('surfaceless EGL initialization failed')
fn(E,'eglBindAPI',U,[U])(0x30a0);config=P();count=I();config_attributes=(I*9)(0x3040,0x40,0x3033,1,0x3024,8,0x3025,0,0x3038)
fn(E,'eglChooseConfig',U,[P,C.POINTER(I),C.POINTER(P),I,C.POINTER(I)])(display,config_attributes,C.byref(config),1,C.byref(count))
context=fn(E,'eglCreateContext',P,[P,P,P,C.POINTER(I)])(display,config,None,(I*3)(0x3098,3,0x3038));surface=fn(E,'eglCreatePbufferSurface',P,[P,P,C.POINTER(I)])(display,config,(I*5)(0x3057,1,0x3056,1,0x3038))
if not fn(E,'eglMakeCurrent',U,[P,P,P,P])(display,surface,surface,context):raise RuntimeError('GLES context creation failed')
get_string=fn(G,'glGetString',C.c_char_p,[U]);create_shader=fn(G,'glCreateShader',U,[U]);shader_source=fn(G,'glShaderSource',None,[U,I,C.POINTER(C.c_char_p),C.POINTER(I)]);compile_shader=fn(G,'glCompileShader',None,[U]);shader_param=fn(G,'glGetShaderiv',None,[U,U,C.POINTER(I)]);shader_log=fn(G,'glGetShaderInfoLog',None,[U,I,C.POINTER(I),P]);create_program=fn(G,'glCreateProgram',U,[]);attach_shader=fn(G,'glAttachShader',None,[U,U]);link_program=fn(G,'glLinkProgram',None,[U]);program_param=fn(G,'glGetProgramiv',None,[U,U,C.POINTER(I)]);program_log=fn(G,'glGetProgramInfoLog',None,[U,I,C.POINTER(I),P])
data=json.loads(Path(args.input).read_text());sources=data if isinstance(data,list) else data['sources'];results=[]
for item in sources:
 shaders=[];record={'name':item.get('name'),'features':item.get('features'),'stages':{}}
 for stage,shader_type in [('vertex',0x8b31),('fragment',0x8b30)]:
  text=item[stage].encode();shader=create_shader(shader_type);source=C.c_char_p(text);length=I(len(text));shader_source(shader,1,C.byref(source),C.byref(length));compile_shader(shader);status=I();shader_param(shader,0x8b81,C.byref(status));log=C.create_string_buffer(65536);shader_log(shader,len(log),None,log);record['stages'][stage]={'compiled':bool(status.value),'log':log.value.decode()};shaders.append(shader)
 program=create_program()
 for shader in shaders:attach_shader(program,shader)
 link_program(program);status=I();program_param(program,0x8b82,C.byref(status));log=C.create_string_buffer(65536);program_log(program,len(log),None,log);record['linked']=bool(status.value);record['linkLog']=log.value.decode();results.append(record)
 for shader in shaders:fn(G,'glDeleteShader',None,[U])(shader)
 fn(G,'glDeleteProgram',None,[U])(program)
report={'method':'Three r170 complete shaders compiled and linked in surfaceless GLES; not a browser render','egl':f'{major.value}.{minor.value}','renderer':get_string(0x1f01).decode(),'version':get_string(0x1f02).decode(),'passed':all(r['linked'] and all(s['compiled'] for s in r['stages'].values()) for r in results),'results':results};target=Path(args.out);target.parent.mkdir(parents=True,exist_ok=True);target.write_text(json.dumps(report,indent=2));print(json.dumps(report,ensure_ascii=False));raise SystemExit(0 if report['passed'] else 1)
