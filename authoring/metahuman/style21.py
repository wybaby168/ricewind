"""Sculpt the game mesh after MetaHuman transfer, in the same rest frame as the lid rig.
blender -b --factory-startup --python-exit-code 1 -P authoring/metahuman/style21.py
"""
from pathlib import Path
import sys, json
import numpy as np
sys.path.insert(0, str(Path(__file__).resolve().parent))
from bake20 import angular, art, game, data, dots, emit, face, norm, seam_distance, sha, soft, view

def bell(x, radius):
    return np.exp(-(x/radius)**2)

def sculpt(p):
    # All dimensions in the web rig's canonical millimetres. Preserve the
    # eyelid roots, lip aperture, head socket, ears, skull and hairline.
    x,y,z=p.T
    u=np.abs(x)
    out=np.zeros_like(p)
    side=np.sign(x)
    # Keep width in the cheeks, taper the mandibular body into a rounded
    # chin, and break up the straight edge under the ear in three-quarter view.
    cheek=bell(y-753,30)*bell(u-61,23)*soft(5,49,z)
    angle=bell(y-724,21)*soft(29,58,u)*soft(0,26,z)
    chin=bell(y-699,14)*soft(48,85,z)
    turn=bell(y-712,14)*bell(u-47,22)*soft(12,47,z)
    pad=bell(y-766,18)*bell(u-39,19)*soft(62,92,z)
    out[:,0]=side*(1.8*cheek-.63*angle-1.45*chin*soft(5,31,u)-.69*turn+.46*pad)
    out[:,1]=1.02*turn+1.15*angle+chin*(-.72+.45*soft(9,38,u))+.41*pad
    out[:,2]=1.67*cheek+1.52*pad-1.56*chin+1.38*turn
    # Lift the back edge of the mandible, leaving the mental pad full.
    hinge=soft(13,30,z)*soft(69,40,z)*soft(29,48,u)*bell(y-724,17)
    out[:,1]+=2.45*hinge
    out[:,0]-=side*.94*hinge
    out[:,2]+=1.1*hinge
    # Make the submental plane turn up toward the jaw hinge. The centre
    # of the chin and upper throat must not move with the lateral correction.
    plane=bell(y-707,16)*soft(19,39,z)*soft(87,63,z)
    out[:,1]+=1.43*plane
    out[:,2]-=.94*plane
    # Keep the nostrils and tip distinct. Soften the long bridge between
    # the eyes and blend into the profile above the upper lip.
    bridge=bell(y-789,18)*bell(u,12)*soft(99,112,z)
    tip=bell(y-768,12)*bell(u,14)*soft(104,119,z)
    out[:,2]-=2.26*bridge+1.83*tip
    out[:,1]-=1.22*tip
    out[:,0]-=x*.062*bell(y-764,10)*soft(103,112,z)*soft(19,13,u)
    # Hold the vertex ring around moving seams, including vertices hidden
    # behind the wet rim, so every expression uses the same binding.
    weight=soft(679,697,y)*soft(802,786,y)*soft(84,74,u)
    weight*=1-soft(35,27,u)*soft(15,7,np.abs(y-736))*soft(73,87,z)
    weight*=1-soft(24,20,np.abs(u-34))*soft(22,13,np.abs(y-804))
    return out*weight[:,None]

def model(doc,raw):
    fit=doc['scenes'][0]['extras']['hinakoFit']
    levels=[]
    for n in doc['nodes']:
        prim=doc['meshes'][n['mesh']]['primitives'][0]
        a=prim['attributes']
        read=lambda i:data(i,doc,raw)
        pos=read(a['POSITION'])
        normal=read(a['NORMAL'])
        idx=read(prim['indices']).astype(int)
        old=pos.astype(float)
        # Shared UV copies must travel together. Smooth only high curvature
        # changes and bound tiny slivers independently of the rest of the face.
        p,inv=np.unique(old,axis=0,return_inverse=True)
        inv=inv.ravel()
        tri=inv[idx]
        cut=max(fit['skinHeight'],fit['blendHeight'])
        protect=soft(cut+.001,cut+.013,seam_distance(p,tri,fit['cutY']))
        d=sculpt(p*1000)*.001*protect[:,None]
        base=face(p,tri)
        front=norm(base)
        mag=np.linalg.norm(base,axis=1)
        valid=mag>1.e-13
        for _ in range(32):
            final=(p+d).astype('<f4').astype(float)
            v=face(final,tri)
            cosine=dots(norm(v),front)
            ratio=np.linalg.norm(v,axis=1)/np.maximum(1.e-17,mag)
            bad=valid&((cosine<.70)|(ratio<.45)|(ratio>2.25))
            if not bad.any():break
            for t in tri[bad]:
                target=d[t].mean(axis=0) if protect[t].min()>.01 else np.zeros(3)
                d[t]=.5*(d[t]+target)
        assert cosine[valid].min()>.5
        assert np.array_equal(final[protect==0],p[protect==0])
        old_normal=angular(p,tri)
        new_normal=angular(final,tri)
        moved=np.linalg.norm(final-p,axis=1)
        use=soft(.0,.00055,moved)[inv,None]
        adjusted=norm(normal.astype(float)+(new_normal-old_normal)[inv])
        active=use[:,0]>0
        normal[active]=norm(normal+use*(.68*new_normal[inv]+.32*adjusted-normal))[active]
        pos[:]=final[inv]
        doc['accessors'][a['POSITION']].update(min=pos.min(axis=0).tolist(),max=pos.max(axis=0).tolist())
        h=sha(pos.tobytes())
        meta=n['extras']['hinakoSurface']
        levels.append(dict(lod=n['extras']['hinakoSourceLOD'],triangles=len(idx),positionSHA256=h,
                           basePositions=meta['positions'],verticesOver1mm=int(sum(moved>.001)),
                           maximumMm=round(float(moved.max())*1000,3),minNormalDot=round(float(cosine[valid].min()),4),
                           reversals=int(sum(cosine[valid]<0))))
        meta.update(revision=21,positions=h)
    return levels

def comb(guides):
    # The frontal design has a low centre, a broken arc on the left, and
    # a clean triangular part over the brow beside the enamel clasp.
    ends=[]
    for i,f in enumerate(guides['fringe'][:guides['undercoat']]):
        points=np.array(f[1:]).reshape(-1,3)*1000./guides['scale']
        x,y,z=points[-1]
        t=np.linspace(0,1,len(points))
        tip=soft(.46,1.,t)
        bend=np.sin(t*np.pi)**2
        if z>87 and y>783 and abs(x)<68:
            # Group the tips into unequal locks rather than one curtain.
            centre=soft(26,7,abs(x))
            arc=soft(44,62,abs(x))
            drop=-6.2-1.55*centre+1.22*arc+1.55*np.cos(.139*x)
            shear=3.35*centre+2.25*np.sin(x*.163)-.15
            points[:,0]+=shear*tip+(4.92+2.33*np.sin(x*.123))*bend
            # Open a thin window above the inner brow to reveal separate clumps.
            f[0]=round(f[0]*(.80 if x<-8 else .95),2)
            points[:,1]-=drop*tip
            points[:,2]+=(1.9+1.1*np.sin(x*.22))*tip+1.5*bend
        elif abs(x)>69 and z>15 and y<792:
            # Slender temple pieces cover the top of the ear and curl in
            # toward the jaw. Keep the clasp side tucked further back.
            fall=soft(.55,1.,t)
            w=.74 if f[0]<3 else .36
            points[:,1]-=fall*w*(15+5*np.sin(.35*z))
            points[:,0]+=np.sign(x)*w*(3*bend+1.9*fall)
            points[:,2]+=w*fall*(9+4*np.cos(.23*z))
        else:
            continue
        f[1:]=np.rint(points.ravel()*guides['scale']/1000.).astype(int).tolist()
        ends.append(np.round(points[-1]-[x,y,z],2).tolist())
    return ends

base=json.loads((game/'validation-v20/surface.json').read_text())
for part,key in [('head','head'),('bob','hair')]:
    assert sha((art/f'hinako-{part}-v20.glb').read_bytes())==base[key+'SHA256']
doc,raw=view(art/'hinako-head-v20.glb')
proof=dict(version=21,character=base['character'],sourceSHA256=base['sourceSHA256'],
           surfaceSHA256=base['surfaceSHA256'],parentHead=base['headSHA256'],
           method='Post-transfer web sculpt in canonical head space over the V20 MetaHuman surface')
proof['levels']=model(doc,raw)
doc['extras']['portrait21']=dict(parent=base['headSHA256'],levels=proof['levels'])
proof['headSHA256']=emit('hinako-head-v21.glb',doc,raw)
hair,raw=view(art/'hinako-bob-v20.glb')
wig=hair['extras']['hinakoPreparedWig']
wig['headSHA256']=proof['headSHA256']
proof['guideOffsetsMm']=comb(wig['guides'])
proof['hairSHA256']=emit('hinako-bob-v21.glb',hair,raw)
out=game/'validation-v21'
out.mkdir(exist_ok=True)
(out/'surface.json').write_text(json.dumps(proof,indent=2)+'\n')
print(proof['levels'],len(proof['guideOffsetsMm']),'combed guides')
