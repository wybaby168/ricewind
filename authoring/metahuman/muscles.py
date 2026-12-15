"""Compile a compact displacement field from the assembled character's own
joint hierarchy, neutral skin weights and RigLogic corrective shapes.
Run after sample-muscles, passing the local HinakoCreator project as argv[1].
"""
from pathlib import Path
import sys, json, hashlib
import numpy as np
from scipy.spatial.transform import Rotation
from scipy.spatial import cKDTree
here=Path(__file__).resolve().parent
pr=Path(sys.argv[1])
work=pr/'Work'
src=work/'Muscles'
fac=np.loadtxt(work/'rigRead/0.xyz')
base=np.loadtxt(work/'studio20-rest.xyz')
sculpt=np.loadtxt(work/'studio22.xyz')
skin=np.loadtxt(src/'weights.txt')
vtx,j=skin[:,:2].astype(int).T
w=skin[:,2]
assert abs(np.bincount(vtx,w)-1).max()<.001
bind=np.loadtxt(src/'bind.txt',usecols=range(10))
names=[line.split()[-1] for line in (src/'bind.txt').read_text().splitlines()]
def world(rest):
    n=len(rest)
    local=np.tile(np.eye(4),(n,1,1))
    local[:,:3,:3]=Rotation.from_euler('xyz',rest[:,3:6],degrees=True).as_matrix()*rest[:,None,6:]
    local[:,:3,3]=rest[:,:3]
    for i,parent in enumerate(bind[:,0].astype(int)):
        if i==parent:continue
        assert 0<=parent<i
        local[i]=np.einsum('ij,jk->ik',local[parent],local[i])
    return local
H=world(bind[:,1:])
pivot=H[names.index('FACIAL_L_Eye'),:3,3]
print('Left socket centre',pivot)
assert np.linalg.norm(pivot-[3.2122,146.8486,8.5692])<.03
inv=np.linalg.inv(H)
A=np.linalg.lstsq(np.c_[fac,np.ones(len(fac))],base,rcond=None)[0]
mat=np.array(json.loads((here/'head-space.json').read_text())).reshape(4,4)
M=mat[:3,:3];shift=mat[3,:3]*1000
R=np.linalg.inv(M)
def transform(x,m):return np.einsum('ij,jk->ik',x,m)
positions=transform(sculpt-shift,R)
def field(label):
    joints=np.loadtxt(src/(label+'.joints'))
    morph=np.loadtxt(src/(label+'.morph'))
    W=world(bind[:,1:]+joints)
    T=np.einsum('ijk,ikl->ijl',W,inv)[j]
    value=np.einsum('ijk,ik->ij',T[:,:3],np.c_[fac+morph,np.ones(len(fac))][vtx])
    result=np.zeros_like(fac)
    np.add.at(result,vtx,w[:,None]*value)
    result/=np.bincount(vtx,w)[:,None]
    return transform(transform(result-fac,A[:3]),R)
assert abs(field('reference')).max()<1.e-4
reports={}
out=dict(scale=100000,source=hashlib.sha256((pr/'Rig/MH_Hinako_Rig_Head.dna').read_bytes()).hexdigest())
for label,(x0,x1,y0,y1,step) in dict(cheek=(-66,66,750,790,2),brow=(-66,66,818,852,2),breath=(-20,20,752,772,1)).items():
    delta=field(label)
    x,y,z=positions.T
    front=(z>50)&(y>=y0-6)&(y<=y1+6)&(abs(x)<x1+6)
    samples=positions[front]
    xy=np.mgrid[y0:y1+step:step,x0:x1+step:step][::-1].reshape(2,-1).T
    dist,k=cKDTree(samples[:,:2]).query(xy,k=14)
    depth=samples[k,2]
    # Prefer the external surface to the inside of the brow and nose.
    alpha=np.exp(-dist**2/(1.55*step)**2-(depth-depth.max(axis=1)[:,None])**2/24)
    avg=np.einsum('ij,ijk->ik',alpha,delta[front][k])/alpha.sum(axis=1)[:,None]
    assert np.isfinite(avg).all()
    avg*=np.exp(-np.maximum(0.,dist[:,0]-2*step)**2/10)[:,None]
    data=np.rint(100*avg).astype(int)
    out[label]=dict(x=x0,y=y0,steps=step,cols=1+(x1-x0)//step,rows=1+(y1-y0)//step,values=data.ravel().tolist())
    reports[label]=dict(samples=len(data),peakMm=np.round(abs(avg).max(axis=0),4).tolist(),avgMm=np.round(np.mean(avg,axis=0),4).tolist())
    print(label, reports[label],np.round(avg[np.argmin(np.linalg.norm(xy-[{'cheek':36,'brow':35,'breath':12}[label],(y0+y1)//2],axis=1))],3))
out['surface']=hashlib.sha256((work/'studio22.xyz').read_bytes()).hexdigest()
file=here.parents[1]/'src/metahuman/muscles.json'
file.write_text(json.dumps(out,separators=(',',':'))+'\n')
(here.parents[1]/'validation-v22/muscles.json').write_text(json.dumps(dict(fields=reports,source=out['source'],surface=out['surface'],sha256=hashlib.sha256(file.read_bytes()).hexdigest()),indent=2)+'\n')
