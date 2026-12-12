from pathlib import Path
import struct,json,sys,numpy as np
ROOT=Path(__file__).resolve().parents[1];p=Path(sys.argv[1])if len(sys.argv)>1 else ROOT/'src/assets/hinako-game.glb';b=p.read_bytes();n=struct.unpack_from('<I',b,12)[0];g=json.loads(b[20:20+n]);start=20+n+8
def acc(i):
 a=g['accessors'][i];v=g['bufferViews'][a['bufferView']];w={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}[a['type']];d={5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1'}[a['componentType']]
 return np.frombuffer(b,dtype=d,count=a['count']*w,offset=start+v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,w)
parents={c:i for i,node in enumerate(g['nodes'])for c in node.get('children',[])}
def local(node):
 if 'matrix'in node:return np.array(node['matrix']).reshape((4,4),order='F')
 x,y,z,w=node.get('rotation',[0,0,0,1]);m=np.eye(4)
 m[:3,:3]=np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])@np.diag(node.get('scale',[1,1,1]));m[:3,3]=node.get('translation',[0,0,0]);return m
cache={}
def world(i):
 if i not in cache:cache[i]=(world(parents[i])if i in parents else np.eye(4))@local(g['nodes'][i])
 return cache[i]
pr=g['meshes'][0]['primitives'][0];pos=acc(pr['attributes']['POSITION']);ji=acc(pr['attributes']['JOINTS_0']);we=acc(pr['attributes']['WEIGHTS_0']);skin=g['skins'][0];ibm=acc(skin['inverseBindMatrices']);records=[]
for j,node_id in enumerate(skin['joints']):
 node=g['nodes'][node_id];ww=np.sum(np.where(ji==j,we,0),axis=1);mask=ww>.1;q=pos[mask];W=world(node_id);I=ibm[j].reshape((4,4),order='F')
 r={'jointIndex':j,'nodeId':node_id,'name':node.get('name'),'parent':g['nodes'][parents[node_id]].get('name')if node_id in parents else None,'children':[g['nodes'][k].get('name')for k in node.get('children',[])],'position':W[:3,3].tolist(),'weightSum':float(ww.sum()),'weightedVertices':int(mask.sum()),'bindError':float(np.max(np.abs(W@I-np.eye(4))))}
 if mask.any():r.update({'supportMin':q.min(axis=0).tolist(),'supportMax':q.max(axis=0).tolist(),'weightCentroid':np.sum(pos*ww[:,None],axis=0).tolist()});r['weightCentroid']=(np.sum(pos*ww[:,None],axis=0)/ww.sum()).tolist()
 records.append(r)
out={'boneCount':len(records),'maxBindError':max(r['bindError']for r in records),'bones':records};(ROOT/'validation-v5/rig-bone-audit.json').write_text(json.dumps(out,indent=2))
for r in records:
 print(f"{r['jointIndex']:2d} {r['name']:<26} parent={r['parent']!s:<22} xyz={np.round(r['position'],4)} vertices={r['weightedVertices']:5d} support={np.round(r.get('supportMin',[0]*3),3)}..{np.round(r.get('supportMax',[0]*3),3)}")
print('MAX_BIND_ERROR',out['maxBindError'])
