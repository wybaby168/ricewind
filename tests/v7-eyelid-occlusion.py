"""Trace native ocular-cap/eyelid depth in an evaluated production snapshot.

Matches render-v7-head-poses.py's frontal orthographic camera. Designed to catch
the small cap-through-lid triangles found by independent visual review. This is
not a substitute for examining the half-blink or three-quarter render.
"""
import argparse
import hashlib
import json
from pathlib import Path
import numpy as np

parser=argparse.ArgumentParser()
parser.add_argument('--snapshot',required=True)
parser.add_argument('--output',required=True)
parser.add_argument('--width',type=int,default=760)
parser.add_argument('--height',type=int,default=836)
args=parser.parse_args()
source=Path(args.snapshot);raw=source.read_bytes();data=json.loads(raw)
meshes=[]
for item in data['meshes']:
    if not ('Meshy 原生眼表面' in item['name'] or 'Meshy 连续头颈' in item['name']):continue
    positions=np.array(item['positions']).reshape(-1,3);indices=np.array(item['indices']).reshape(-1,3)
    triangles=positions[indices]
    meshes.append({'name':item['name'],'triangles':triangles,'indices':indices,
        'lo':triangles[:,:,:2].min(1),'hi':triangles[:,:,:2].max(1),
        'kind':'cap' if '眼表面' in item['name'] else 'skin'})
def hits_at(x,y):
    hits=[]
    for mesh in meshes:
        matches=np.flatnonzero((mesh['lo'][:,0]<=x)&(mesh['hi'][:,0]>=x)&
            (mesh['lo'][:,1]<=y)&(mesh['hi'][:,1]>=y))
        for tid in matches:
            a,b,c=mesh['triangles'][tid]
            denominator=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1])
            if abs(denominator)<1e-15:continue
            u=((b[1]-c[1])*(x-c[0])+(c[0]-b[0])*(y-c[1]))/denominator
            v=((c[1]-a[1])*(x-c[0])+(a[0]-c[0])*(y-c[1]))/denominator;w=1-u-v
            if min(u,v,w)<-1e-7:continue
            hits.append({'z':float(u*a[2]+v*b[2]+w*c[2]),'name':mesh['name'],
                'kind':mesh['kind'],'triangle':int(tid),'vertices':mesh['indices'][tid].astype(int).tolist()})
    return sorted(hits,key=lambda hit:-hit['z'])
def check(x,y,where):
    hits=hits_at(x,y);skin=next((h for h in hits if h['kind']=='skin'),None)
    cap=next((h for h in hits if h['kind']=='cap'),None)
    margin=None if skin is None or cap is None else skin['z']-cap['z']
    return {'where':where,'worldXY':[float(x),float(y)],'skin':skin,'cap':cap,
        'skinAheadOfCap':margin,'pass':margin is not None and margin>=-.00001}

pixel_scale=.36/args.height;focus=data['headFocus'];checks=[]
for px,py in [(441,382),(447,382),(444,382),(451,383),(443,384),(445,389),(442,392)]:
    x=focus[0]+(px+.5-args.width/2)*pixel_scale
    y=focus[1]+(args.height/2-py-.5)*pixel_scale
    checks.append(check(x,y,{'pixel':[px,py],'purpose':'Observed prior black-fragment region'}))
for mesh in [m for m in meshes if m['kind']=='cap']:
    centres=mesh['triangles'].mean(1)
    minimum=mesh['triangles'].reshape(-1,3).min(0);maximum=mesh['triangles'].reshape(-1,3).max(0)
    relative=(centres-minimum)/(maximum-minimum)
    eligible=np.flatnonzero((relative[:,0]>.12)&(relative[:,0]<.88)&
        (relative[:,1]>.16)&(relative[:,1]<.84))
    selected=np.unique(eligible[np.linspace(0,len(eligible)-1,min(32,len(eligible))).astype(int)])
    for tid in selected:
        p=centres[tid];checks.append(check(p[0],p[1],{'cap':mesh['name'],'capTriangleCentroid':int(tid)}))
failures=[item for item in checks if not item['pass']]
report={'status':'passed' if not failures else 'failed','snapshot':str(source.resolve()),
    'snapshotSHA256':hashlib.sha256(raw).hexdigest(),'expression':data.get('diagnostics',{}).get('face'),
    'method':'Actual evaluated triangle intersections: skin frontmost Z must cover native ocular cap frontmost Z; front orthographic camera, 10 micron tolerance',
    'camera':{'width':args.width,'height':args.height,'orthoScale':.36,'focus':focus},
    'checks':len(checks),'failureCount':len(failures),
    'minimumSkinAheadOfCap':min((c['skinAheadOfCap'] for c in checks if c['skinAheadOfCap'] is not None),default=None),
    'results':checks,'failures':failures,
    'limits':['Sampled frontal occlusion only, not full multi-view exhaustive coverage.',
        'Does not establish attractive eyelid shape, correct material appearance, or temporal smoothness.']}
destination=Path(args.output);destination.parent.mkdir(parents=True,exist_ok=True)
destination.write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps({k:report[k] for k in ['status','checks','failureCount','minimumSkinAheadOfCap','failures']},indent=2))
assert not failures,'Native eye surface protrudes through the fully closed eyelid at the reported samples.'
