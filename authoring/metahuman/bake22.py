"""Transfer the V22 upper and lower orbital corrections to both V21 LODs.
blender -b --factory-startup --python-exit-code 1 -P authoring/metahuman/bake22.py
"""
from pathlib import Path
import sys,json
import numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parent))
from bake20 import here,art,game,view,data,emit,angular,face,norm,dots,sha,soft
grid=json.loads((here/'orbit22.json').read_text())
source=grid['source']
def sample(p):
    x,y,z=p.T
    out=np.zeros_like(p)
    for region in grid['sides']:
        w,h=region['width'],region['height']
        f=np.array(region['xyz']).reshape(h,w,3)*.001
        u=(x*region['side']-region['x'])/region['step']
        v=(y-region['y'])/region['step']
        inside=(u>0)&(u<w-1)&(v>0)&(v<h-1)&(z>65)
        u,v=u[inside],v[inside]
        i,j=u.astype(int),v.astype(int)
        a=(u-i)[:,None];b=(v-j)[:,None]
        d=(f[j,i]*(1-a)+f[j,i+1]*a)*(1-b)+(f[j+1,i]*(1-a)+f[j+1,i+1]*a)*b
        out[inside]=d*(soft(0,3,u)*soft(w-1,w-4,u)*soft(0,3,v)*soft(h-1,h-4,v))[:,None]
    # The articulated wet line is fitted separately. Use the displacement
    # field to carry the adjacent skin, crease and lower lid pad.
    mask=soft(65.,86.,z)*(.42+.52*soft(4.,12.,np.abs(y-804.)))
    # Keep the eyelid attachments on the original web skull. It is
    # narrower than the live Creator mesh at the temporal canthus.
    u=np.abs(x)
    mask*=soft(47.,38.,u)*soft(16.,25.,u)
    d=out*mask[:,None]
    # Blend the lower margin into the malar pad rather than letting a
    # second ridge form when the lid rises. Leave mouth & jaw pivots alone.
    def pad(cx,cy,rx,ry):
        return np.exp(-((u-cx)/rx)**2-((y-cy)/ry)**2)
    front=soft(52.,86.,z)*soft(797.,787.,y)*soft(739.,760.,y)
    lower=front*pad(34.,787.,17.,7.)
    cheek=front*pad(43.,769.,24.,17.)
    d[:,2]+=.80*lower+1.15*cheek
    d[:,1]+=.73*cheek
    d[:,0]+=np.sign(x)*.42*cheek
    return d
def bake():
    base=json.loads((game/'validation-v21/surface.json').read_text())
    assert base['surfaceSHA256']==source['base'] and base['sourceSHA256']==source['sourceSHA256']
    for k,part in [('head','head'),('hair','bob')]:
        assert sha((art/f'hinako-{part}-v21.glb').read_bytes())==base[k+'SHA256']
    doc,buf=view(art/'hinako-head-v21.glb')
    levels=[]
    for n in doc['nodes']:
        prim=doc['meshes'][n['mesh']]['primitives'][0];att=prim['attributes']
        pos=data(att['POSITION'],doc,buf)
        normals=data(att['NORMAL'],doc,buf)
        p,inv=np.unique(pos.astype(float),axis=0,return_inverse=True);inv=inv.ravel()
        tri=inv[data(prim['indices'],doc,buf).astype(int)]
        d=sample(1000*p)*.001
        q=(p+d).astype('<f4').astype(float)
        old=face(p,tri);new=face(q,tri)
        valid=np.linalg.norm(old,axis=1)>1.e-13
        cos=dots(norm(old),norm(new))[valid]
        assert cos.min()>.8 and np.isfinite(q).all()
        active=np.linalg.norm(d[inv],axis=1)>0
        corr=(angular(q,tri)-angular(p,tri))[inv]
        normals[active]=norm(normals+corr)[active]
        pos[:]=q[inv]
        meta=n['extras']['hinakoSurface']
        h=sha(pos.tobytes())
        moved=np.linalg.norm(q-p,axis=1)*1000
        levels.append(dict(lod=n['extras']['hinakoSourceLOD'],triangles=len(tri),positionSHA256=h,basePositions=meta['positions'],
                           movedPoints=int(sum(moved>.001)),maximumMm=round(float(moved.max()),4),
                           minNormalDot=round(float(cos.min()),4),reversals=int(sum(cos<0))))
        meta.update(positions=h,revision=22,sha256=source['surfaceSHA256'])
    doc['extras']['portrait22']=dict(sourceSHA256=source['sourceSHA256'],parent=base['headSHA256'],levels=levels)
    head=emit('hinako-head-v22.glb',doc,buf)
    wig,buf=view(art/'hinako-bob-v21.glb')
    wig['extras']['hinakoPreparedWig']['headSHA256']=head
    hair=emit('hinako-bob-v22.glb',wig,buf)
    proof=dict(version=22,character=base['character'],sourceSHA256=source['sourceSHA256'],surfaceSHA256=source['surfaceSHA256'],
               parentHead=base['headSHA256'],headSHA256=head,hairSHA256=hair,levels=levels,assembly=source,
               method='Open eye orbital delta from two blink-aware MetaHuman layers onto V21 web meshes with cheek support and anchored canthi. The wet line is cut at runtime.')
    out=game/'validation-v22'
    out.mkdir(exist_ok=True)
    (out/'surface.json').write_text(json.dumps(proof,indent=2)+'\n')
    print(levels)
if __name__=='__main__':bake()
