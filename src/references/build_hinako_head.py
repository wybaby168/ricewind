"""Build Hinako's anatomical head from CC0 MakeHuman mesh + age/phenotype targets.
The generated reference guides proportions and soft-tissue sculpt; no face photo is projected.
Run with Blender --background --python this-file. Coordinates are metres, +Y up, +Z face forward.
"""
import bpy,math,json,base64,struct
import numpy as np
from pathlib import Path
root=Path('/workspace/scratch/2d14e02e29a1/v4'); source=root/'references/makehuman'

def obj(path):
 v=[];uv=[];faces=[];group=''
 for l in path.read_text().splitlines():
  a=l.split()
  if not a:continue
  if a[0]=='v':v.append(list(map(float,a[1:4])))
  elif a[0]=='vt':uv.append(list(map(float,a[1:3])))
  elif a[0]=='g':group=' '.join(a[1:])
  elif a[0]=='f':faces.append((group,[(int(p.split('/')[0])-1,int(p.split('/')[1])-1 if '/' in p and p.split('/')[1] else 0)for p in a[1:]]))
 return np.array(v),uv,faces
v,uv,faces=obj(source/'base.obj')
for name,w in [('asian-female-child.target',.6),('asian-female-young.target',.4)]:
 for l in (source/name).read_text().splitlines():
  a=l.split()
  if len(a)==4 and not l.startswith('#'):v[int(a[0])]+=np.array(list(map(float,a[1:])))*w
np.save(source/'hinako-morphed.npy',v)
# Reference proportions: substantial posterior cranium, narrow lower face, natural neck insertion.
def map_point(q):
 x,y,z=map(float,q);n=max(0,min(1,(3.62-y)/(.69)));n=n*n*(3-2*n)
 X=x*.107;Y=1.525+(y-3.35475)*.130;Z=z*.120-.05095+.035*n
 return X,Y,Z

def build(name,vertices,uvs,polys,subdiv):
 ids=sorted(set(t[0]for f in polys for t in f));imap={v:i for i,v in enumerate(ids)}
 mesh=bpy.data.meshes.new(name);mesh.from_pydata([map_point(vertices[i])for i in ids],[],[[imap[t[0]]for t in f]for f in polys]);mesh.update()
 layer=mesh.uv_layers.new(name='UVMap')
 for p,orig in zip(mesh.polygons,polys):
  p.use_smooth=True
  for li,t in zip(p.loop_indices,orig):layer.data[li].uv=uvs[t[1]]if len(uvs)>t[1]else (0,0)
 ob=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(ob)
 mod=ob.modifiers.new('Surface refinement','SUBSURF');mod.subdivision_type='CATMULL_CLARK';mod.levels=subdiv;mod.render_levels=subdiv
 bpy.context.view_layer.objects.active=ob;ob.select_set(True);bpy.ops.object.modifier_apply(modifier=mod.name);ob.select_set(False)
 ob.data.calc_loop_triangles();ob.data.update()
 mesh=ob.data
 positions=np.array([p.co for p in mesh.vertices],dtype=np.float64);normals=np.array([p.normal for p in mesh.vertices],dtype=np.float64)
 # Small reference-guided softness on the cheeks and a barely raised mouth corner is applied in runtime sculpt.
 indices=np.array([i for f in mesh.loop_triangles for i in f.vertices],dtype=np.uint16 if len(positions)<65536 else np.uint32)
 pquant=np.round((positions-np.array([0,1.61,0]))/.000005).astype('<i2')
 nquant=np.round(normals*32767).astype('<i2')
 return {'name':name,'vertexCount':len(positions),'triangles':len(indices)//3,'positionScale':.000005,'positionOrigin':[0,1.61,0],'positions':base64.b64encode(pquant.tobytes()).decode(),'normals':base64.b64encode(nquant.tobytes()).decode(),'indexType':'u16'if indices.dtype==np.uint16 else'u32','indices':base64.b64encode(indices.tobytes()).decode()},positions
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
head_faces=[f for g,f in faces if g=='body'and all(v[t[0],1]>=2.93 for t in f)]
skin,p=build('Hinako anatomical skin',v,uv,head_faces,2)
ev,euv,ef=obj(source/'eyes-bound-morphed.obj');eyes=[]
for s,a,b in [(1,256,532),(-1,788,1064)]:
 face=[f for g,f in ef if all(a<=t[0]<b for t in f)]
 d,ep=build('Hinako left eye'if s==1 else'Hinako right eye',ev,euv,face,2);d['side']=s;d['center']=list(map_point([s*.263575,4.1399,.982875]));d['irisRadius']=.0062;eyes.append(d)
D={'version':4,'name':'Hinako anatomical head','sourceLicense':'CC0-1.0','reference':'hinako-three-view-v4.png','skin':skin,'eyes':eyes,'landmarks':{'headCenter':[0,1.625,-.005],'eyeCenterY':map_point([0,4.1399,0])[1],'headTop':float(p[:,1].max()),'skinBounds':[p.min(0).tolist(),p.max(0).tolist()]}}
(root/'hinako-head-data.js').write_text('/* Hinako head geometry derived from CC0 MakeHuman assets; see references/makehuman/ and README. */\nwindow.HINAKO_HEAD_DATA='+json.dumps(D,separators=(',',':'))+';\n')
(root/'references/hinako-head-statistics.json').write_text(json.dumps({k:v for k,v in D.items()if k not in ['skin','eyes']}|{'skinVertices':skin['vertexCount'],'skinTriangles':skin['triangles'],'eyeTriangles':sum(e['triangles']for e in eyes)},indent=2))
print(json.dumps({'skinVertices':skin['vertexCount'],'skinTriangles':skin['triangles'],'eyeTriangles':sum(e['triangles']for e in eyes),'bounds':D['landmarks']['skinBounds']}))
