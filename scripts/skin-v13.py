"""Project the character sheet onto the sculpt's facial UV islands in Blender.

This is an offline pass. The live skin still uses one base colour sampler and
two PBR maps. The eye, eyelid aperture, mouth opening, bangs and neck are
excluded from the transfer. The lip seam is anchored to the articulated mesh.
"""
import bpy
import numpy as np
from pathlib import Path
from tempfile import TemporaryDirectory
from hashlib import sha256

def ramp(a,b,x):
    v=np.clip((x-a)/(b-a),0,1)
    return v*v*(3-2*v)

def surface_samples(p,uv,t,w,h):
    """Sample surface position at each texel centre, allowing a 4px island margin.

    Prefer an inside sample to any gutter sample. This keeps features registered
    at UV splits through the normal mip levels of the portrait view.
    """
    uv=uv*np.array([w,h])-.5
    triangles=uv[t]
    sides=triangles[:,1:]-triangles[:,:1]
    limits=np.array([w,h])
    lo=np.maximum(0,np.ceil(triangles.min(1)-4).astype(int))
    hi=np.minimum(limits,np.floor(triangles.max(1)+4).astype(int)+1)
    active=(p[t][:,:,2].max(1)>.042)&(p[t][:,:,1].min(1)<.843)&(p[t][:,:,1].max(1)>.682)
    index=np.flatnonzero(active & (abs(np.linalg.det(sides))>1e-6))
    cost=np.full((h,w),np.inf,dtype=np.float32)
    xyz=np.zeros((h,w,3),np.float32)
    # Each face is small in the atlas. Batch several hundred faces and
    # resolve contenders as a stable depth buffer in UV space.
    for block in range(0,len(index),512):
        j=index[block:block+512]
        ext=hi[j]-lo[j]
        sizes=ext.prod(1)
        k=np.repeat(np.arange(len(j)),sizes)
        cells=np.arange(sizes.sum())-np.repeat(sizes.cumsum()-sizes,sizes)
        a=j[k]
        xy=lo[a]+np.column_stack((cells%ext[k,0],cells//ext[k,0]))
        q=xy-triangles[a,0]
        v=np.einsum('ni,nij->nj',q,np.linalg.inv(sides[j])[k])
        weights=np.column_stack((1-v.sum(1),v)).clip(0,1)
        weights/=weights.sum(1)[:,None]
        dd=xy-np.einsum('ij,ijk->ik',weights,triangles[a])
        d=np.sum(dd**2,axis=1)
        x,y=xy.T
        use=(d<cost[y,x])&(d<=16)
        m=np.flatnonzero(use)
        # Last assignment wins, so the nearest triangle is written last.
        ids=m[np.argsort(-d[m],kind='stable')]
        cost[y[ids],x[ids]]=d[ids]
        xyz[y[ids],x[ids]]=np.einsum('ij,ijk->ik',weights[ids],p[t[a[ids]]])
    rows,cols=np.nonzero(cost<=16)
    return rows,cols,xyz[rows,cols]

def rgb(image):
    # Sample sRGB albedo values directly; dependent normal and ORM maps are
    # left as binary payloads, never processed as colour.
    image.colorspace_settings.name='Non-Color'
    w,h=image.size[:]
    data=np.empty(w*h*4,np.float32)
    image.pixels.foreach_get(data)
    return data.reshape(h,w,4)[::-1,:,:3].copy()

def sample(source,x,y):
    x=x.clip(1,source.shape[1]-2)
    y=y.clip(1,source.shape[0]-2)
    u,v=x.astype(int),y.astype(int)
    tx,ty=(x-u)[:,None],(y-v)[:,None]
    return (source[v,u]*(1-tx)+source[v,u+1]*tx)*(1-ty)+(source[v+1,u]*(1-tx)+source[v+1,u+1]*tx)*ty

def complexion(world,original,ref,land,version=13,design=None):
    # Rigid landmarks in sculpt space in millimetres. Reference units are
    # pixels in the supplied 1086 x 1448 design, at the centre of each feature.
    x,y,z=world.T*1000
    u=np.abs(x)
    def gauss(cx,cy,wx,wy):
        return np.exp(-((u-cx)/wx)**2-((y-cy)/wy)**2)
    # The eye lines are asymmetric. Register each upper/lower rim independently
    # and mask the exposed globe rather than baking a second, immobile iris.
    sign=np.where(x<0,-1.,1.)
    mid=np.where(x<0,802.25,803.95)
    eye_w=ramp(6,18,u)*(1-ramp(48,65,u))*ramp(775,791,y)
    refx=569.5+x*4.02
    refy=np.interp(y,[680,690,700,712,722,733.7,744,754,758,765,780,791,803,811,820,839],
                       [1060,1023,985,936,892,848,806,772,755,724,662,616,572,542,508,431])
    refy+=(mid-803)*3.95*eye_w
    mouth=np.array(land['mouth'])
    smile=np.interp(x,mouth[:,0]*1000,mouth[:,1]*1000)
    target_lip=np.interp(u,[0,10,20,25,30,34],[848,846,841,835,827,819])
    refy+=gauss(0,734,35,10)*(target_lip+(y-smile)*(-4.25)-refy)
    rim=np.zeros_like(y)
    upper=np.zeros_like(y)
    lower=np.zeros_like(y)
    for side,eye in zip([-1,1],land['eyes']):
        valid=sign==side
        for curve,target in [('upper',upper),('lower',lower)]:
            path=np.array(eye[curve])*1000
            target[valid]=np.interp(x[valid],path[:,0],path[:,1])
    d=np.maximum(y-upper,lower-y)
    rim=ramp(0.0,2.1,d)
    corner=ramp(45,54,u)+1-ramp(13,20,u)
    rim=np.maximum(rim,corner)
    # Constrain the orbital sample to external tissue above and below the
    # outlined eye; exposed sclera, pupil and corneal highlights stay 3D.
    lid_x=[15,18,21,24,28,32,36,40,44,47,50,54]
    high=np.interp(u,lid_x,[593,591,579,567,557,551,550,551,556,565,575,582])
    low=np.interp(u,lid_x,[601,601,597,596,596,596,595,593,590,586,582,580])
    closest=np.where(y>(upper+lower)*.5,
        np.minimum(refy,high-3.-(y-upper)*2.6),
        np.maximum(refy,low+3.+(lower-y)*2.6))
    refy+=(closest-refy)*eye_w*ramp(13,20,u)*(1-ramp(48,54,u))*(1-ramp(4,10,d))
    # Only the screen-right upper lid is unobstructed on the character sheet.
    # Sample it on both sides just above the eye. This avoids the long bang
    # shadows remaining attached to the skin as the actual groom moves.
    reflected=(1-ramp(555,581,refy))*ramp(-.5,4,y-upper)*(1-ramp(-4,0,x))
    def project(dx,dy):
        right=sample(ref,1139.-refx-dx,refy+dy)
        left=sample(ref,refx+dx,refy+dy)
        return left+(right-left)*reflected[:,None]
    albedo=project(0,0)
    # Separate fine detail from the wide studio lighting. The original diffuse
    # provides the low-frequency skin tone and back of the head. Bound the
    # colour residual in raking areas of the projection.
    blur=(project(-2.3,0)+project(2.3,0)+project(0,-2.3)+project(0,2.3))*.25
    rolloff=gauss(0,790,25,35)*.028+gauss(27,776,52,47)*.017
    detail=np.clip(albedo-blur,-.078,.078)
    light=albedo*np.array([1.003,1.01,1.022])[None,:] - rolloff[:,None]
    light+=detail*.32
    # Vary projection coverage with local facial curvature and the limits
    # of the unobstructed reference. Fall back to the original atlas under hair.
    mask=ramp(45,84,z)*(1-ramp(49,69,u))*ramp(693,708,y)
    # Retreat from the occluded temples, fringe, chin contour and jaw shadow.
    jawline=np.interp(u,[0,15,25,35,45,50,60,70],[699,705,711,718,727,735,751,770])
    mask*=ramp(jawline,jawline+13,y)
    mask*=ramp(524,547,refy)
    mask*=1-ramp(41,52,u)*ramp(775,803,y)
    mask*=1-(1-ramp(14,24,u))*ramp(793,815,y)
    mask*=1-ramp(49,56,u)*ramp(748,775,y)
    mask*=1-ramp(47,61,u)*ramp(788,819,y)
    mask*=np.clip(rim,0,1)
    mask*=1-.7*gauss(30,740,9,9)
    mask*=1-.59*gauss(32,792,22,6)
    mask*=1-(1-ramp(.18,1.25,abs(y-smile)))*(1-ramp(28,32,u))
    mask*=1-ramp(.5,.77,1-albedo[:,0])*ramp(800,817,y)
    weight=mask*np.clip(.67+.14*gauss(0,732,32,12)+.15*gauss(35,797,26,13),0,.9)
    # Small highlights remain the responsibility of roughness and the studio
    # light rig, not faces baked into a camera-facing plane.
    colour=original+weight[:,None]*(light-original)
    # Brow hairs follow a common arc but have independent roots, thicknesses
    # and inclinations. Keep the original broad silhouette under these hairs.
    brow_y=822.1-0.0101*(u-34)**2+sign*.52
    brow=gauss(32,823,35,11)*ramp(63,92,z)*ramp(12,20,u)*(1-ramp(49,58,u))
    region=(brow>.03)&(abs(y-brow_y)<7.5)
    q,v=u[region],(y-brow_y)[region]
    density=np.zeros_like(q)
    for side in (-1,1):
        rng=np.random.default_rng(173+side)
        on=(sign[region]==side)
        for i in range(166):
            t=rng.uniform(0,1)
            root=13.+38.*t
            rise=(1-t)**.75
            bottom=-1.85+(.65-1.3*rng.random())*(1.+rise)
            length=2+rng.uniform(1,5)+t*2
            height=(1.4+4.8*rise)*rng.uniform(.3,1.25)
            d=(q-root)/length
            along=np.clip(d,0,1)
            curve=bottom+height*along*(1.5-.57*along)
            transverse=(curve-v)/np.sqrt(1+(height/length)**2)
            strand=np.exp(-(transverse/(.178-.055*along))**2)
            density+=on*strand*ramp(0,.2,d)*(1-ramp(.52,1,d))*rng.uniform(.4,1.)
    amount=brow[region]*(1.-np.exp(-density))*0.59
    colour[region]+=amount[:,None]*([.172,.101,.078]-colour[region])
    # Soft tissue below the lower lashes is slightly pink. Use a smooth
    # attenuation across the canthi so the colour follows blinks cleanly.
    pink=gauss(33,796,17,6)*ramp(60,86,z)*ramp(0,2,lower-y)
    colour+=pink[:,None]*[.016,-.016,-.015]
    # A warm, partial supratarsal fold follows the upper arc, tapering
    # before either canthus. Because it is part of the skin, it folds with
    # the blink rig instead of remaining a stationary line above the iris.
    bridge=ramp(16,27,u)*(1-ramp(44,53,u))*ramp(62,88,z)
    offset=(y-upper)-1.9-.72*np.exp(-((u-34)/12)**2)
    fold=bridge*(.43*np.exp(-(offset/.95)**2)+.57*np.exp(-(offset/.42)**2))
    colour-=fold[:,None]*np.array([.061,.070,.065])
    # Keep the softer flesh at the outer end of the mouth. The older scan
    # contains isolated bright islands at the upper corners of the lips.
    lip=gauss(20,738,9,4)*ramp(71,91,z)
    colour-=np.maximum(0,colour-[.85,.60,.55])*lip[:,None]*.86
    if version >= 16:
        # A shadow painted on a compressed corner would move with the cheek
        # even when she opens her mouth. Recover local colour from uncreased
        # skin above and below on the same side, fading before the vermilion.
        dy=abs(y-smile)
        beyond=ramp(20,31,u)
        cheek=ramp(15,26,u)*ramp(68,84,z)*(1-ramp(40,49,u))
        cheek*=ramp(717,730,y)*(1-ramp(747,758,y))
        keep_lip=ramp(.25,3.4,dy)*(1-ramp(16,26,u))+ramp(18,28,u)
        blend=cheek*np.clip(keep_lip,0,1)*(.54+.42*beyond)
        blend=np.maximum(blend,.96*cheek*beyond)
        for side in [-1,1]:
            sel=(sign==side)&(blend>0)
            # Gentle vertical gradient follows the local base tone. Use
            # medians so nostril UV islands and lip glints cannot leak in.
            base=(sign==side)&(u>26)&(u<40)&(z>78)
            high=np.median(colour[base&(y>750)&(y<757)],axis=0)
            low=np.median(colour[base&(y>721)&(y<727)],axis=0)
            assert np.isfinite(high+low).all()
            skin=low+(high-low)*ramp(724,754,y[sel,None])
            colour[sel]+=(skin-colour[sel])*blend[sel,None]
    if version>=17:
        # Project the facial portrait in millimetres with separate charts for
        # the malar planes, mouth and nose. The colour charts overlap, while
        # the mobile lid arcs and contact line follow the measured skin curve.
        # Leave the specular lobes in the game material.
        front=ramp(47,83,z)
        ex=400.5+x*1.865
        ey=278+(804-y)*1.865
        front*=1-ramp(52,69,u)
        zone=front*ramp(696,712,y)*(1-ramp(807,818,y))
        boundary=np.interp(u,[0,13,27,36,47,55,63,70],[696,699,706,713,724,740,768,796])
        zone*=ramp(boundary,boundary+8,y)
        def transfer_detail(px,py):
            at=sample(design,px,py)
            blurred=(sample(design,px+2,py)+sample(design,px-2,py)+
                     sample(design,px,py-2)+sample(design,px,py+2))*.25
            # Keep pores, peach fuzz and freckles but reject sharp lighting
            # transitions that belong to hair occlusion, not skin albedo.
            return at+np.clip(at-blurred,-.035,.035)*.75
        # Follow each canthus independently. Sample only tissue outside the
        # sclera. This outline moves with the eye cut, including on blinks.
        edge_dist=np.maximum(y-upper,lower-y)
        span=[12,16,20,24,28,32,36,40,44,48,52,55]
        nasal=np.interp(u,span,[291,290,289,289,289,289,289,288,286,284,282,280])
        arch=np.interp(u,span,[291,287,280,274,269,266,266,267,270,275,279,281])
        tilt=np.where(x<0,1.1,-1.1)
        band=ramp(10,18,u)*(1-ramp(49,56,u))*(1-ramp(8,17,edge_dist))
        high=arch+tilt-1.5-1.92*(y-upper)
        low=nasal+tilt+1.6+1.88*(lower-y)
        offset=np.where(y>(upper+lower)*.5,high,low)
        mapped=ey+(offset-ey)*band
        clean=transfer_detail(ex,mapped)
        clean=np.clip(clean,[.63,.385,.31],[.94,.77,.72])
        clean+=np.array([.031,.004,-.009])[None,:]
        clean+=gauss(41,775,21,22)[:,None]*[.014,-.007,.003]
        clean-=gauss(0,788,23,25)[:,None]*[.011,.015,.005]
        # Register the tarsal fold with the 3D rim. Keep it soft at the
        # temporal edge, especially in the low-resolution skin atlas.
        canthi=ramp(12,21,u)*(1-ramp(46,53,u))
        crease=np.exp(-((y-upper-2.2)/1.13)**2)
        margin=np.exp(-((y-upper-.18)/1.13)**2)
        warm_lid=gauss(32,798,18,12)*canthi
        clean+=warm_lid[:,None]*[.024,-.015,-.039]
        clean-=(canthi*(.69*crease+margin))[:,None]*[.161,.172,.170]
        zone*=1-ramp(44,58,u)*ramp(771,802,y)
        zone*=1-ramp(785,814,y)*(1-ramp(10,17,u))
        zone*=1-ramp(787,805,y)*ramp(.58,.76,1-clean[:,0])
        zone*=1-ramp(798,818,y)*ramp(28,48,u)
        zone*=1-(1-ramp(-1,.55,edge_dist))*ramp(13,19,u)*(1-ramp(47,53,u))
        zone*=.89*(1-.55*gauss(0,753,21,30))
        colour+=zone[:,None]*(clean-colour)
        # Register the tip, both alae and the undersurface of the columella.
        ny=np.interp(y,[745,754,759,764,769,777,789,798],[386,372,364,355,346,330,306,289])
        nx=402.0+x*1.998
        tissue=transfer_detail(nx,ny)
        tissue=np.clip(tissue,[.57,.306,.221],[.91,.73,.66])
        alar=front*(1-ramp(15,25,u))*ramp(748,754,y)*(1-ramp(774,789,y))
        tissue+=gauss(6.8,762,9,5)[:,None]*[.063,.039,.031]
        tissue+=gauss(0,758,5,8)[:,None]*[.076,.009,-.026]
        colour+=.89*alar[:,None]*(tissue-colour)
        # Anchor a continuous vermilion margin to the actual contact spline.
        # The dark lip-line is intentionally narrow. No corner muscle crease
        # or surrounding expression is permanently painted into either cheek.
        mouth_x=x-.52
        v=abs(mouth_x)
        mouth_y=np.interp(v,[0,6,13,21,25,30,34],[405,405,403,401,399,396,394])
        pigment=transfer_detail(402+2.025*mouth_x,mouth_y-1.855*(y-smile))
        tone=np.clip(pigment,[.41,.182,.163],[.927,.689,.632])
        lip_zone=front*(1-ramp(23.5,31,v))*(1-ramp(8.4,13.8,dy))
        lip_zone*=ramp(717,726,y)*(1-ramp(744,754,y))
        warm=(1-ramp(6.1,10,dy))*(1-ramp(19,28,v))
        tone+=warm[:,None]*[.016,-.057,-.036]
        tone-=(1-ramp(0,1.0,dy))[:,None]*[.039,.022,.022]
        colour+=.95*lip_zone[:,None]*(tone-colour)
    return np.clip(colour,0,1),int(np.sum(weight>.01))

def pad_jaw_gutters(image,i,j,xyz):
    # At grazing angles the jaw uses several levels of mipmaps. Extend
    # island colours only across empty atlas pixels, growing the padding
    # from the jaw's texels. The UV coordinates and PBR maps stay intact.
    x,y,z=xyz.T
    area=(abs(x)<.064)&(y<.738)&(z>.044)
    active=np.zeros(image.shape[:2],bool)
    active[i[area],j[area]]=True
    active &= image[:,:,0]>.65
    empty=image.max(2)<.20
    step=np.array([[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]])
    for _ in range(48):
        bank=np.zeros_like(active)
        bank[1:] |= active[:-1]
        bank[:-1] |= active[1:]
        bank[:,1:] |= active[:,:-1]
        bank[:,:-1] |= active[:,1:]
        r,c=np.nonzero(bank&empty)
        if not len(r): break
        yy=np.clip(r[:,None]+step[:,0],0,image.shape[0]-1)
        xx=np.clip(c[:,None]+step[:,1],0,image.shape[1]-1)
        valid=active[yy,xx]
        image[r,c]=(image[yy,xx]*valid[:,:,None]).sum(1)/valid.sum(1)[:,None]
        active[r,c]=True
        empty[r,c]=False

def bake(root,doc,binary,read,land,skin,version=13):
    ref_path=root/'src/references/hinako-head-reference-v7.png'
    prim=doc['meshes'][0]['primitives'][0]
    attrs=prim['attributes']
    uv=read(attrs['TEXCOORD_0']).astype(float)
    verts=read(attrs['POSITION']).astype(float)
    tris=read(prim['indices']).reshape(-1,3)
    tex=doc['images'][0]['bufferView']
    views=doc['bufferViews']
    payload=[bytes(binary[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']]) for v in views]
    with TemporaryDirectory() as tmp:
        base=Path(tmp)/'atlas.png'
        base.write_bytes(payload[tex])
        img=bpy.data.images.load(str(base),check_existing=False)
        concept=bpy.data.images.load(str(ref_path),check_existing=False)
        assert tuple(concept.size)==(1086,1448)
        target=rgb(img)
        ref=rgb(concept)
        height,width=target.shape[:2]
        i,j,xyz=surface_samples(verts,uv,tris,width,height)
        design=None
        if version>=17:
            sheet_path=root/'art/hinako-v17-design.png'
            sheet=bpy.data.images.load(str(sheet_path),check_existing=False)
            assert tuple(sheet.size)==(2172,724)
            design=rgb(sheet)
            bpy.data.images.remove(sheet)
        target[i,j],count=complexion(xyz,target[i,j],ref,land,version,design)
        if version>=17: pad_jaw_gutters(target,i,j,xyz)
        pixels=np.ones((height,width,4),np.float32)
        pixels[:,:,:3]=target[::-1]
        img.pixels.foreach_set(pixels.ravel())
        img.update()
        img.filepath_raw=str(Path(tmp)/'skin.png')
        img.file_format='PNG'
        img.save()
        payload[tex]=Path(img.filepath_raw).read_bytes()
        bpy.data.images.remove(concept)
        bpy.data.images.remove(img)
        node=next(n for n in skin.node_tree.nodes if n.type=='TEX_IMAGE' and n.image.colorspace_settings.name=='sRGB')
        diffuse=bpy.data.images.load(str(Path(tmp)/'skin.png'),check_existing=False)
        diffuse.name=f'Hinako_Skin_V{version}'
        diffuse.pack()
        node.image=diffuse
    out=bytearray()
    for v,data in zip(views,payload):
        v.update(byteOffset=len(out),byteLength=len(data))
        out+=data
        out+=bytes(-len(out)%4)
    doc['buffers'][0]['byteLength']=len(out)
    stats=dict(uvSize=[width,height],texels=count,
        method='UV projection onto evaluated high-LOD triangles. Common scalp, neck, PBR maps and facial UVs across LODs.',
        albedoSHA256=sha256(payload[tex]).hexdigest(),referenceSHA256=sha256(ref_path.read_bytes()).hexdigest())
    if version>=17: stats['designSHA256']=sha256(sheet_path.read_bytes()).hexdigest()
    mat=doc['materials'][0]
    mat['name']=f'Hinako_V{version}_Skin'
    mat['extras']['hinakoSurface'].update(version=version,albedo='Blender facial surface projection on the native UV layout')
    print('Baked',stats)
    return out,stats
