"""Native ocular-cap occlusion on the final integrated, fully closed blink.

Samples all eligible native eye triangle centroids from front and +/-30 degrees.
This measures production geometry depth; it is not a browser screenshot or an
assessment of eyelid/texture aesthetics.
"""
import argparse
import hashlib
import json
from pathlib import Path
import numpy as np

parser=argparse.ArgumentParser()
parser.add_argument('--snapshot',required=True)
parser.add_argument('--output',required=True)
args=parser.parse_args()
source=Path(args.snapshot);raw=source.read_bytes();data=json.loads(raw)
assert data.get('expression',{}).get('blink')==1,'Requires an evaluated fully closed blink.'
original=[]
for item in data['meshes']:
    cap='Meshy 原生眼表面' in item['name']
    skin='皮肤与连续头颈' in item['name'] or 'Meshy 连续头颈' in item['name']
    if not(cap or skin):continue
    positions=np.asarray(item['positions']).reshape(-1,3)
    indices=np.asarray(item['indices']).reshape(-1,3)
    triangles=positions[indices]
    original.append({'name':item['name'],'triangles':triangles,'indices':indices,'kind':'cap' if cap else 'skin'})
assert sum(m['kind']=='cap' for m in original)==2
assert sum(m['kind']=='skin' for m in original)==1
results=[]
for degrees in [0,-30,30]:
    theta=np.deg2rad(degrees);co,si=np.cos(theta),np.sin(theta)
    rotation=np.array([[co,0,-si],[0,1,0],[si,0,co]])
    meshes=[]
    for item in original:
        tri=item['triangles']@rotation.T
        meshes.append({**item,'triangles':tri,'lo':tri[:,:,:2].min(1),'hi':tri[:,:,:2].max(1)})
    def depth_at(mesh,x,y):
        eligible=np.flatnonzero((mesh['lo'][:,0]<=x)&(mesh['hi'][:,0]>=x)&(mesh['lo'][:,1]<=y)&(mesh['hi'][:,1]>=y))
        best=None
        for tid in eligible:
            a,b,c=mesh['triangles'][tid]
            denominator=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1])
            if abs(denominator)<1e-15:continue
            u=((b[1]-c[1])*(x-c[0])+(c[0]-b[0])*(y-c[1]))/denominator
            v=((c[1]-a[1])*(x-c[0])+(a[0]-c[0])*(y-c[1]))/denominator;w=1-u-v
            if min(u,v,w)<-1e-7:continue
            depth=float(u*a[2]+v*b[2]+w*c[2])
            if best is None or depth>best:best=depth
        return best
    skin=next(m for m in meshes if m['kind']=='skin')
    for eye in [m for m in meshes if m['kind']=='cap']:
        triangles=eye['triangles'];centres=triangles.mean(1)
        minimum=triangles.reshape(-1,3).min(0);maximum=triangles.reshape(-1,3).max(0)
        relative=(centres-minimum)/np.maximum(maximum-minimum,1e-12)
        selected=np.flatnonzero((relative[:,0]>.12)&(relative[:,0]<.88)&(relative[:,1]>.16)&(relative[:,1]<.84))
        for tid in selected:
            p=centres[tid];surface=depth_at(skin,p[0],p[1]);ocular=depth_at(eye,p[0],p[1])
            margin=None if surface is None or ocular is None else surface-ocular
            results.append({'cameraYawDegrees':degrees,'eye':eye['name'],'capTriangle':int(tid),'skinAheadOfCap':margin,'passed':margin is not None and margin>=-.00001})
failures=[r for r in results if not r['passed']]
report={'version':9,'status':'passed' if not failures else 'failed','snapshot':str(source.resolve()),'snapshotSHA256':hashlib.sha256(raw).hexdigest(),'expression':data['expression'],
        'method':'Actual evaluated native eyelid and ocular triangle depth, front and +/-30 degree cameras, 10 micron tolerance','checks':len(results),'failureCount':len(failures),
        'minimumSkinAheadOfCap':min((r['skinAheadOfCap'] for r in results if r['skinAheadOfCap'] is not None),default=None),
        'results':results,'failures':failures,'limits':['Samples the inner 76% of ocular width and inner 68% of height, including the iris; not every boundary vertex.',
        'Depth test does not establish attractive material appearance, eyelashes, or temporal smoothness.']}
destination=Path(args.output);destination.parent.mkdir(parents=True,exist_ok=True);destination.write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps({k:report[k] for k in ['status','checks','failureCount','minimumSkinAheadOfCap']},indent=2))
if failures:print(json.dumps(failures[:12],indent=2))
assert not failures,'The fully closed native eyelid leaves sampled ocular surface visible.'
