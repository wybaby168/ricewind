"""Convert the four original Meshy 7.5 GLBs into a compact metric fitting study.

Usage: python3 scripts/sample-v18-meshy.py /path/to/ricewind-v18.3-meshy
Only NumPy is required. The game loads neither these sources nor the fitting study.
"""
from pathlib import Path
import numpy as np
import hashlib, json, struct, sys

ART = Path(__file__).resolve().parents[1]/'art'
SOURCES = ('anatomy','design','face','ear')

def load(path):
    with path.open('rb') as f:
        header,version,length,size,tag=struct.unpack('<4sIII4s',f.read(20))
        assert header==b'glTF' and version==2 and length==path.stat().st_size and tag==b'JSON'
        doc=json.loads(f.read(size))
    def data(i):
        a=doc['accessors'][i]
        view=doc['bufferViews'][a['bufferView']]
        assert 'byteStride' not in view
        offset=28+size+view.get('byteOffset',0)+a.get('byteOffset',0)
        dtype={5126:'<f4',5125:'<u4',5123:'<u2'}[a['componentType']]
        return np.memmap(path,mode='r',dtype=dtype,offset=offset,
                         shape=(a['count'],3 if a['type']=='VEC3' else 1))
    prim=doc['meshes'][0]['primitives'][0]
    return data(prim['attributes']['POSITION']),data(prim['attributes']['NORMAL']),data(prim['indices']).reshape(-1,3)

def samples(p,n,mask,pitch):
    pts=p[mask]
    bins=np.rint((pts-pts.min(0))/pitch).astype(np.int64)
    cell=np.ravel_multi_index(bins.T,bins.max(axis=0)+1)
    _,inv=np.unique(cell,return_inverse=True)
    mass=np.bincount(inv)
    out=np.stack([np.bincount(inv,weights=x)/mass for x in np.c_[pts,n[mask]].T],axis=1)
    out[:,3:]/=np.maximum(1.e-9,np.linalg.norm(out[:,3:],axis=1)[:,None])
    return out.astype('<f4')

def extract(name,p,n):
    if name=='design':
        # Radial shell around the local axis through the crown. Keep asymmetry.
        x,y,z=p.T*np.array([155.,196.,188.])[:,None]+np.array([0,770,16])[:,None]
        a=np.rint(np.arctan2(x,z)*36/np.pi).astype(int)%72
        h=np.rint((y-685)/5).astype(int)
        m=(h>=0)&(h<56)
        outer=np.zeros((56,72))
        np.maximum.at(outer,(h[m],a[m]),np.hypot(x[m],z[m]))
        # The last few bands can fall above the high-poly crown.
        for col in outer.T:
            obs=np.flatnonzero(col)
            col[:]=np.interp(np.arange(len(col)),obs,col[obs])
        for axis in [1,1,0]:
            pad=np.pad(outer,1,mode='wrap' if axis else 'edge')
            outer=(2*outer+(np.roll(pad,1,axis)+np.roll(pad,-1,axis))[1:-1,1:-1])/4
        return 'bob',outer.astype('<f4')
    if name=='ear':
        # Side view faces left. Project only the helix/concha onto the
        # oblique plane between the existing tragus and the upper rim.
        mat=np.array([[20.,8.,68.],[0,71.,0],[-62.,0,0]])
        xyz=p@mat.T+[45.,784.,-6.]
        direction=n@np.linalg.inv(mat)
        x,y,z=p.T
        keep=(x>-.17)&(x<.48)&(y>-.46)&(y<.46)&(z>.48)&(n[:,2]>-.1)
        return 'pinna',samples(xyz,direction,keep,.75)
    # Scale from the tip of the nose, menton and bizygomatic width.
    jaw=name=='anatomy'
    scale,loc=([196.,196.,186.],[0,768,-6]) if jaw else ([159.,162.,164.],[0,797,-8])
    xyz=p*scale+loc
    direction=n/np.array(scale)
    direction[:,0]*=np.sign(xyz[:,0])
    xyz[:,0]=abs(xyz[:,0])
    u,y,z=xyz.T
    if jaw:
        keep=(u<80)&(y>680)&(y<775)&(z>2)&(z<117)&(direction[:,1]*196<.22)
        return 'jaw',samples(xyz,direction,keep,1.42)
    keep=(u<76)&(y>707)&(y<808)&(z>36)&(n[:,2]>0)
    return 'face',samples(xyz,direction,keep,1.05)

def main(src):
    study={}
    info={'model':'meshy-7.5','units':'mm','texture':False,'remesh':False,'parts':{}}
    for name in SOURCES:
        path=src/(name+'.glb')
        p,n,t=load(path)
        key,arr=extract(name,p,n)
        study[key]=arr
        with path.open('rb') as f:
            sha=hashlib.file_digest(f,'sha256').hexdigest()
        info['parts'][name]=dict(input='multi-image' if key in ['jaw','bob'] else 'image-4k',
            vertices=len(p),triangles=len(t),sha256=sha,field=key,dimensions=list(arr.shape),
            fieldSHA256=hashlib.sha256(arr.tobytes()).hexdigest())
        print(name,len(p),len(t),key,arr.shape)
    np.savez_compressed(ART/'hinako-v18-fit.npz',**study)
    (ART/'hinako-v18-meshy.json').write_text(json.dumps(info,indent=2)+'\n')

if __name__=='__main__':
    main(Path(sys.argv[1]))
