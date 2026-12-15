"""Sample the two assembled eyelid changes onto a head-space displacement grid.
Pass the local Creator project. The web project needs only this reduced grid.
"""
from pathlib import Path
import sys,json,hashlib
import numpy as np
from scipy.spatial import cKDTree
here=Path(__file__).resolve().parent
project=Path(sys.argv[1])
work=project/'Work'
proof=json.loads((project/'Review/Sculpt22.json').read_text())
parent=json.loads((here.parents[1]/'validation-v21/surface.json').read_text())
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
assert parent['sourceSHA256']==proof['sourceSHA256']==sha(project/'Rig/MH_Hinako_Rig_Head.dna')
assert sha(work/'studio20.xyz')==proof['base']==parent['surfaceSHA256']
assert sha(work/'studio22.xyz')==proof['surfaceSHA256']
before,after=[np.loadtxt(work/f'studio{n}.xyz') for n in (20,22)]
assert before.shape==after.shape==(24049,3) and np.isfinite(after).all()
mat=np.array(json.loads((here/'head-space.json').read_text())).reshape(4,4)
R=np.linalg.inv(mat[:3,:3])
base=np.einsum('ij,jk->ik',before-mat[3,:3]*1000,R)
delta=np.einsum('ij,jk->ik',after-before,R)
# Interpolate neighbours near the anterior skin. Do not snap individual
# vertices to different layers of the same eyelid.
u,y,z=base.T
a=(z>65)&(abs(y-804)<33)&(abs(u)<72)
skin=base[a]
data=dict(source=proof,unit='0.001 mm',sides=[])
for side in (-1,1):
    xx=np.arange(8,69,2)*side
    yy=np.arange(778,831,2)
    pts=np.stack(np.meshgrid(xx,yy),axis=-1).reshape(-1,2)
    dist,i=cKDTree(skin[:,:2]).query(pts,k=26)
    depth=skin[i,2]
    w=np.exp(-dist**2/11.-(depth-depth.max(axis=1)[:,None])**2/13.)
    disp=np.einsum('ij,ijk->ik',w,delta[a][i])/w.sum(axis=1)[:,None]
    assert np.isfinite(disp).all() and abs(disp).max()<2.
    data['sides'].append(dict(side=side,x=int(abs(xx[0])),y=int(yy[0]),step=2,width=len(xx),height=len(yy),
                              xyz=np.rint(disp*1000).astype(int).ravel().tolist()))
    print(side,disp.min(axis=0),disp.max(axis=0))
(here/'orbit22.json').write_text(json.dumps(data,separators=(',',':'))+'\n')
