"""Bake the sculpted LOD0 MetaHuman into both Ricewind UV layouts in Blender.
Usage: blender -b --factory-startup --python-exit-code 1 -P authoring/metahuman/bake20.py -- PATH_TO_LOCAL_CREATOR_PROJECT
"""
from pathlib import Path
import sys, struct, hashlib, json
import numpy as np
from mathutils.bvhtree import BVHTree
from mathutils import Vector
here=Path(__file__).resolve().parent
game=here.parents[1]
art=game/'src/assets'
sha=lambda b:hashlib.sha256(b).hexdigest()
def soft(a,b,p):
    t=np.clip((p-a)/(b-a),0.,1.)
    return t*t*(3.-2.*t)
def norm(p):
    return p/np.maximum(1e-10,np.linalg.norm(p,axis=1)[:,None])
def face(p,f):
    i,j,k=f.T
    return np.cross(p[j]-p[i],p[k]-p[i])
def normals(p,f,inv):
    n=face(p,f)
    # Angle-like weighting on each welded position. UV splits share a normal.
    n=n/np.maximum(1.e-10,np.sqrt(np.linalg.norm(n,axis=1))[:,None])
    out=np.zeros_like(p)
    for i in f.T:np.add.at(out,inv[i],n)
    return norm(out)[inv]
def view(path):
    b=path.read_bytes();size=struct.unpack_from('<I',b,12)[0]
    return json.loads(b[20:20+size]),bytearray(b[28+size:])
def emit(name,doc,bin):
    b=json.dumps(doc,separators=(',',':'),ensure_ascii=False).encode()
    b+=b' '*(-len(b)%4)
    out=struct.pack('<4sIII4s',b'glTF',2,len(b)+len(bin)+28,len(b),b'JSON')+b+struct.pack('<I4s',len(bin),b'BIN\0')+bin
    (art/name).write_bytes(out)
    return sha(out)
def data(index,doc,binary):
    a=doc['accessors'][index];v=doc['bufferViews'][a['bufferView']]
    offset=v.get('byteOffset',0)+a.get('byteOffset',0)
    dtype={5126:'<f4',5125:'<u4',5123:'<u2'}[a['componentType']]
    return np.frombuffer(binary,dtype,count=a['count']*{'VEC3':3,'SCALAR':1}[a['type']],offset=offset).reshape(-1,3)
def dots(a,b):return np.einsum('ij,ij->i',a,b)
def seam_distance(points,tri,cut):
    # Distance from the actual intersection loop in canonical metres.
    distance=np.full(len(points),1.e4)
    faces=points[tri]
    for corners in faces[(faces[:,:,1].min(axis=1)<cut)&(faces[:,:,1].max(axis=1)>=cut)]:
        ends=[]
        for a,b in zip(corners,corners[[1,2,0]]):
            if (a[1]<cut)!=(b[1]<cut):ends.append(a+(cut-a[1])/(b[1]-a[1])*(b-a))
        axis=ends[1]-ends[0]
        t=np.clip(np.einsum('ij,j->i',points-ends[0],axis)/max(1.e-15,np.dot(axis,axis)),0.,1.)
        distance=np.minimum(distance,np.linalg.norm(points-ends[0]-t[:,None]*axis,axis=1))
    return distance
def angular(p,tri):
    norms=face(p,tri)
    mag=np.linalg.norm(norms,axis=1)
    sample=norm(norms)
    out=np.zeros_like(p)
    for j in range(3):
        a,b,c=np.roll(tri,j,axis=1).T
        angle=np.arctan2(mag,dots(p[b]-p[a],p[c]-p[a]))
        np.add.at(out,a,sample*angle[:,None])
    return norm(out)
def register(points,tri,ref,final,faces,level,fade):
    key,idx,weld=np.unique(points,axis=0,return_index=True,return_inverse=True)
    weld=weld.ravel()
    p=points[idx]
    g=weld[tri]
    x,y,z=p.T;u=abs(x)
    # The neck ring, ears, mobile eyeball seat and dental seal are interfaces to
    # the surrounding rig. Remesh the rest of the visible face from LOD0.
    jaw=soft(4,21,y)*soft(28,65,z)
    temple=soft(27,57,y)*soft(9,40,z)
    # The posterior temple is a fixed attachment area under the groom cap.
    # Blend into it above the brow, keep the full span of both cheek bones.
    crown=soft(156.,134.,y)*soft(154.,130.,y+soft(34.,56.,u)*15.)
    weight=soft(73,61,u)*crown*np.maximum(jaw,temple)
    # Creator has a different cervical column. Leave the mobile submental
    # plane and the whole of the supplied neck on the rider skeleton.
    weight*=1.-soft(43,24,y)*soft(98,75,z)
    weight*=soft(15,27,y)*fade[idx]
    # Keep the inner lip roll mobile. Do not project the mouth across its air gap.
    mouth=soft(34,25.5,u)*soft(11.2,4.8,abs(y-61))
    socket=soft(20.5,15.4,abs(u-30))*soft(11.9,7.65,abs(y-116))
    nostril=soft(9,3,abs(u-10))*soft(6,2,abs(y-80))
    weight*=1.-np.maximum.reduce([mouth,socket,.76*nostril])
    n0=normals(points,tri,weld)[idx]
    active=np.where(weight>.00001)[0]
    surf=BVHTree.FromPolygons(ref.tolist(),faces.tolist(),all_triangles=True)
    # Elastic registration of the two discrete rest surfaces in head space.
    # Constrain movement along a smoothed surface direction to avoid collapsing
    # adjacent samples onto an edge or an internal nostril.
    i,j,k=g.T
    src=np.concatenate([i,j,k,j,k,i]);dst=np.concatenate([j,k,i,i,j,k])
    edge=np.linalg.norm(p[src]-p[dst],axis=1)
    weights=1./np.maximum(.52,edge)
    weights/=np.maximum(1e-8,np.bincount(src,weights=weights,minlength=len(p))[src])
    def smooth(a):
        out=np.zeros_like(a)
        np.add.at(out,src,weights[:,None]*a[dst])
        return out
    ray=n0.copy()
    for it in range(3):ray=norm(ray*.41+smooth(ray)*.59)
    guide=np.zeros_like(p)
    for a in active:
        loc,no,fid,dist=surf.find_nearest(p[a],13.)
        if fid is None or np.dot(no,ray[a])<.17:continue
        guide[a]=np.dot(np.array(loc)-p[a],ray[a])*ray[a]
    for it in range(5):guide=.40*guide+.60*smooth(guide)
    projected=p+guide
    delta=np.zeros_like(p);surface=np.zeros_like(p)
    ids=np.full(len(p),-1,int);samples=np.zeros_like(p)
    for a in active:
        loc,no,fid,dist=surf.find_nearest(projected[a],13.)
        if fid is None or np.dot(no,ray[a])<.06:continue
        ids[a]=fid;samples[a]=loc
    sel=np.where(ids>=0)[0];face_id=ids[sel]
    # Store barycentric correspondence once, then evaluate the actual sculpted
    # triangles. Surface tangents and normal relief survive the change of topology.
    a,b,c=ref[faces[face_id]].transpose(1,0,2)
    u0=b-a;v0=c-a;q=samples[sel]-a
    d00,d01,d11,d20,d21=dots(u0,u0),dots(u0,v0),dots(v0,v0),dots(q,u0),dots(q,v0)
    det=d00*d11-d01*d01
    u1=(d11*d20-d01*d21)/det;v1=(d00*d21-d01*d20)/det
    bc=np.clip(np.stack((1.-u1-v1,u1,v1),axis=1),0.,1.)
    bc/=bc.sum(axis=1,keepdims=True)
    native=np.einsum('ij,ijk->ik',bc,final[faces[face_id]])
    surface[sel]=native
    delta[sel]=native-p[sel]
    # Soften remote correspondences on the posterior edge, e.g. behind the ear.
    weight*=soft(8.,4.6,np.linalg.norm(delta,axis=1))
    # Fill occasional missing projections from their neighbours. Limit the
    # differential of problematic triangles, keeping the native samples elsewhere.
    for _ in range(8):delta[ids<0]=smooth(delta)[ids<0]
    d=delta*weight[:,None]
    original=face(p,g);ar=np.linalg.norm(original,axis=1)
    orig=norm(original)
    for iteration in range(56):
        moved=face(p+d,g)
        ratio=np.linalg.norm(moved,axis=1)/np.maximum(1.e-12,ar)
        cos=dots(norm(moved),orig)
        bad=(ar>1e-7)&((cos<.69)|(ratio<.43)|(ratio>2.22))
        if not bad.any():break
        corners=np.unique(g[bad])
        d[corners]=.34*d[corners]+.66*smooth(d)[corners]
        d[weight==0]=0
    # Preserve the differential of very thin triangles by transporting a
    # common displacement along their edges. Apply to UV-welded positions.
    for passes in range(32):
        moved=face(p+d,g)
        ratio=np.linalg.norm(moved,axis=1)/np.maximum(1.e-12,ar)
        cos=dots(norm(moved),orig)
        bad=(ar>1e-7)&((cos<.68)|(ratio<.36)|(ratio>2.50))
        if not bad.any():break
        if passes==0:print("Thin triangles",int(bad.sum()),"minimum",float(cos[ar>1e-7].min()),"inverted",int(sum(cos<0)))
        for ids3 in g[bad]:
            target=np.zeros(3) if np.min(weight[ids3])<=0 else d[ids3].mean(axis=0)
            d[ids3]+=.58*(target-d[ids3])
    assert cos[ar>1e-7].min()>.5

    result=p+d
    origN=angular(p,g)
    endN=angular(result,g)
    # Reconstruct the source normal field for the interior, avoiding flat spots
    # and seams due to the different near and far triangulations.
    fn=normals(final,faces,np.arange(len(final)))
    sampled=norm(np.einsum('ij,ijk->ik',bc,fn[faces[face_id]]))
    blend=np.exp(-np.sum((result[sel]-native)**2,axis=1)/.16)*weight[sel]*soft(.62,.98,dots(sampled,endN[sel]))
    endN[sel]=norm(endN[sel]+.68*blend[:,None]*(sampled-endN[sel]))
    used=sel[np.linalg.norm(result[sel]-native,axis=1)<1.e-4]
    moved=np.linalg.norm(d,axis=1)
    meta=dict(lod=level,triangles=len(tri),uniquePositions=len(p),transferred=int(sum(moved>.001)),
              exactSurfaceSamples=len(used),sourceTriangles=len(np.unique(ids[used])),
              displacedOver1mm=int(sum(moved>1.)),maximumMm=round(float(max(moved)),4),
              minNormalDot=round(float(cos[ar>1e-7].min()),4),reversals=int(np.sum(cos<0)))
    assert len(used)>400 and not meta['reversals']
    print(meta)
    return (d[weld],origN[weld],endN[weld],weight[weld],meta)
mat=np.array(json.loads((here/'head-space.json').read_text())).reshape(4,4)
M=mat[:3,:3];move=mat[3,:3]*1000
R=np.linalg.inv(M)
def transform(x,m):return np.einsum('ij,jk->ik',x,m)
if __name__=='__main__':
    project=Path(sys.argv[sys.argv.index('--')+1])
    work=project/'Work'
    sculpt=json.loads((project/'Review/Sculpt.json').read_text())
    assert sha((work/'studio20.xyz').read_bytes())==sculpt['surfaceSHA256']
    assert sha((project/'Rig'/sculpt['source']).read_bytes())==sculpt['sourceSHA256']
    ref=np.loadtxt(work/'studio20-rest.xyz');final=np.loadtxt(work/'studio20.xyz')
    faces=np.loadtxt(work/'rigRead/0.tri',dtype=np.int32)
    assert final.shape==ref.shape==(24049,3) and faces.shape==(48004,3)
    doc,binary=view(art/'hinako-head-v18.glb')
    proof=dict(character='MH_Hinako_Rig',version=20,method='MetaHuman LOD0 sculpt, barycentric retopology to two UV and skinning layouts',**sculpt,levels=[])
    for i,n in enumerate(doc['nodes']):
        prim=doc['meshes'][n['mesh']]['primitives'][0]
        a=prim['attributes'];pos=data(a['POSITION'],doc,binary);normal=data(a['NORMAL'],doc,binary);idx=data(prim['indices'],doc,binary).astype(int)
        point=transform(pos.astype(float)*1000,M)+move
        fit=doc['scenes'][0]['extras']['hinakoFit']
        radius=max(fit['skinHeight'],fit['blendHeight'])
        fade=soft(radius+.001,radius+.014,seam_distance(pos.astype(float),idx,fit['cutY']))
        d,orig,endN,w,info=register(point,idx,ref,final,faces,n['extras']['hinakoSourceLOD'],fade)
        new=pos+transform(d,R)*.001
        # Preserve reflections across the seam and the untouched scalp.
        light=norm(transform(normal,M))
        adjusted=norm(light+(endN-orig))
        amount=w[:,None]
        adj=norm(adjusted+amount*.82*(endN-adjusted))
        # Bound the tangent rotation through the return of the helix and nostrils.
        facing=dots(light,adj)
        use=soft(.25,.75,facing)
        adj=norm(light+(adj-light)*use[:,None])
        # Check the final quantized mesh, including tiny triangles turning back
        # into the lip commissure. Both UV copies share the angle-weighted normal.
        q,rev=np.unique(new.astype('<f4').astype(float),axis=0,return_inverse=True)
        rev=rev.ravel()
        geometric=angular(q,rev[idx])[rev]
        authored=norm(transform(adj,R))
        aligned=dots(geometric,authored)
        blend=soft(.37,.03,aligned)*fade
        normal[w>0]=norm(authored+(geometric-authored)*blend[:,None])[w>0]
        pos[:]=new
        assert np.all(np.isfinite(pos)) and np.all(np.isfinite(normal))
        doc['accessors'][a['POSITION']].update(min=pos.min(axis=0).tolist(),max=pos.max(axis=0).tolist())
        info['positionSHA256']=sha(pos.tobytes())
        proof['levels'].append(info)
        n['extras']['hinakoSurface']=dict(character=proof['character'],revision=20,sha256=proof['surfaceSHA256'],samples=info['exactSurfaceSamples'],positions=info['positionSHA256'])
        n['name']='Hinako_MetaHuman_Head_'+info['lod'].title()
    doc['extras']['portrait20']=proof
    proof['headSHA256']=emit('hinako-head-v20.glb',doc,binary)
    hair,payload=view(art/'hinako-bob-v18.glb')
    wig=hair['extras']['hinakoPreparedWig']
    wig['headSHA256']=proof['headSHA256']
    guides=wig['guides']
    ends=[]
    for i,f in enumerate(guides['fringe'][:guides['undercoat']]):
        points=np.array(f[1:]).reshape(-1,3)*1000./guides['scale']
        x,y,z=points[-1]
        if abs(x)>65 or y<790 or z<88:continue
        t=np.linspace(0,1,len(points))
        tip=soft(.34,1.,t)
        depth=(3.+1.7*np.cos(x*.18))*(.79 if abs(x)>38 else 1.)
        points[:,1]-=depth*tip
        points[:,0]-=(2.05*np.sin(t*np.pi)+1.3*tip)*soft(51,9,abs(x))
        points[:,2]+=(.9+np.sin(t*3.5))*tip
        f[1:]=np.rint(points.ravel()*guides['scale']/1000.).astype(int).tolist()
        ends.append(round(float(depth),2))
    wig['portrait20']=dict(guides=len(ends),tipExtensionCanonicalMm=ends)
    proof['hairSHA256']=emit('hinako-bob-v20.glb',hair,payload)
    proof['fringe']=wig['portrait20']
    (game/'validation-v20/surface.json').write_text(json.dumps(proof,indent=2)+'\n')
