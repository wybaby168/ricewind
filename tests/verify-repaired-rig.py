from pathlib import Path
import struct,json,numpy as np,hashlib,sys
ROOT=Path(__file__).resolve().parents[1]
path=Path(sys.argv[1])if len(sys.argv)>1 else ROOT/'src/assets/hinako-game.glb'
baseline=json.loads((ROOT/'validation-v5/source-audits/original-rig-geometry-hashes.json').read_text())
def load(path):
 b=path.read_bytes();n=struct.unpack_from('<I',b,12)[0];g=json.loads(b[20:20+n]);start=20+n+8
 def acc(i):
  a=g['accessors'][i];v=g['bufferViews'][a['bufferView']];width={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}[a['type']];typ={5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1'}[a['componentType']]
  return np.frombuffer(b,dtype=typ,count=a['count']*width,offset=start+v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,width)
 return g,acc
g,acc=load(path)
pr=g['meshes'][0]['primitives'][0]
pos=acc(pr['attributes']['POSITION']);ji=acc(pr['attributes']['JOINTS_0']);we=acc(pr['attributes']['WEIGHTS_0']);skin=g['skins'][0];ibm=acc(skin['inverseBindMatrices'])
parents={c:i for i,node in enumerate(g['nodes'])for c in node.get('children',[])}
def local(node):
 if 'matrix'in node:return np.array(node['matrix']).reshape((4,4),order='F')
 x,y,z,w=node.get('rotation',[0,0,0,1]);m=np.eye(4);m[:3,:3]=np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])@np.diag(node.get('scale',[1,1,1]));m[:3,3]=node.get('translation',[0,0,0]);return m
cache={}
def world(i):
 if i not in cache:cache[i]=(world(parents[i])if i in parents else np.eye(4))@local(g['nodes'][i])
 return cache[i]
names=[g['nodes'][n].get('name','')for n in skin['joints']];ids={name:i for i,name in enumerate(names)};height=float(np.ptp(pos[:,1]));k=height/1.9013543128967285
report={'file':str(path.relative_to(ROOT))if path.is_relative_to(ROOT)else path.name,'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'boneCount':len(names),'vertices':len(pos),'checks':{},'warnings':[]}
def check(name,ok,data=None):
 report['checks'][name]={'passed':bool(ok),'data':data}
check('finite_normalized_weights',np.isfinite(we).all()and np.min(we)>=-1e-7 and np.max(abs(we.sum(axis=1)-1))<2e-5,{'maxSumError':float(np.max(abs(we.sum(axis=1)-1))),'minimum':float(we.min())})
semantic={}
for side,s in [('Left',1),('Right',-1)]:
 chain=[f'mixamorig:{side}{suffix}'for suffix in ['UpLeg','Leg','Foot']]
 present=all(name in ids for name in chain);data={'names':chain}
 if present:
  nodes=[skin['joints'][ids[name]]for name in chain];points=np.array([world(n)[:3,3]for n in nodes]);correctParent=parents.get(nodes[1])==nodes[0]and parents.get(nodes[2])==nodes[1]
  data.update({'positions':points.tolist(),'segmentLengths':np.linalg.norm(np.diff(points,axis=0),axis=1).tolist(),'directParentChain':correctParent});semantic[side]=points
  present=correctParent and np.all(points[:,0]*s>0) and points[0,1]>points[1,1]>points[2,1] and np.all(np.linalg.norm(np.diff(points,axis=0),axis=1)>.25*k)and np.all(np.linalg.norm(np.diff(points,axis=0),axis=1)<.60*k)
 check(side.lower()+'_hip_knee_ankle_chain',present,data)
legSide={}
for side in ['Left','Right']:legSide[side]=[i for i,name in enumerate(names)if side in name and any(t in name for t in ['Leg','Foot','Toe'])]
for side,s,opposite in [('Left',1,'Right'),('Right',-1,'Left')]:
 mask=(pos[:,0]*s>.025*k)&(pos[:,1]<.65*k);wrong=np.sum(np.where(np.isin(ji,legSide[opposite]),we,0),axis=1);maximum=float(wrong[mask].max())
 check(side.lower()+'_lower_leg_has_no_opposite_influence',maximum<1e-6,{'vertices':int(mask.sum()),'maxOppositeWeight':maximum,'verticesAbove005':int(np.sum(wrong[mask]>.05))})
 foot=ids.get('mixamorig:'+side+'Foot');mask=(pos[:,0]*s>.025*k)&(pos[:,1]<=.12*k);fw=np.sum(np.where(ji==foot,we,0),axis=1);minimum=float(fw[mask].min())
 check(side.lower()+'_shoe_sole_is_foot_driven',minimum>.999,{'vertices':int(mask.sum()),'minimumOwnFootWeight':minimum})
footIds=[i for i,name in enumerate(names)if 'Foot'in name or 'Toe'in name];footMass=np.sum(np.where(np.isin(ji,footIds),we,0),axis=1);high=pos[:,1]>.29*k
check('no_foot_weight_above_ankle_region',float(footMass[high].max())<1e-6,{'maxWeight':float(footMass[high].max()),'weightSum':float(footMass[high].sum())})
anonymous=[i for i,name in enumerate(names)if name.startswith('Bone')];anonMass=np.sum(np.where(np.isin(ji,anonymous),we,0),axis=1)
check('no_weight_on_unanimated_duplicate_chains',float(anonMass.max())<1e-6,{'maximum':float(anonMass.max()),'sum':float(anonMass.sum())})
unchanged={}
for key in ['POSITION','NORMAL','TEXCOORD_0']:
 unchanged[key]=hashlib.sha256(np.ascontiguousarray(acc(pr['attributes'][key])).tobytes()).hexdigest()==baseline['attributesSHA256'][key]
unchanged['indices']=hashlib.sha256(np.ascontiguousarray(acc(pr['indices'])).tobytes()).hexdigest()==baseline['attributesSHA256']['indices']
check('shape_normals_uv_and_topology_preserved',all(unchanged.values()),unchanged)
matrices=np.array([world(n)@ibm[j].reshape((4,4),order='F')for j,n in enumerate(skin['joints'])]);ph=np.column_stack([pos,np.ones(len(pos))]);deformed=np.zeros((len(pos),4))
for column in range(4):deformed+=np.einsum('nij,nj->ni',matrices[ji[:,column]],ph)*we[:,column,None]
error=np.linalg.norm(deformed[:,:3]-pos,axis=1)
check('rest_skinning_preserves_shape',float(error.max())<5e-5,{'maxDistance':float(error.max()),'rmsDistance':float(np.sqrt(np.mean(error*error)))})
for j,name in enumerate(names):
 if 'Toe_End'in name and sum(we[ji==j])==0:
  node=skin['joints'][j];parent=parents.get(node)
  if parent is not None and np.linalg.norm(world(node)[:3,3]-world(parent)[:3,3])>.3*k:report['warnings'].append({'name':name,'note':'Unweighted long terminal node remains; it cannot move skin.'})
report['passed']=all(c['passed']for c in report['checks'].values());out=ROOT/'validation-v5/repaired-rig-independent-check.json';out.parent.mkdir(parents=True,exist_ok=True);out.write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2));sys.exit(0 if report['passed']else 1)
