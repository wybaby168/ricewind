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

def surface_samples(p,uv,t,w,h,values=None):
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
    if values is not None:
        active=np.any(values[t] < 1.,axis=(1,2))
    index=np.flatnonzero(active & (abs(np.linalg.det(sides))>1e-6))
    cost=np.full((h,w),np.inf,dtype=np.float32)
    xyz=np.zeros((h,w,3 if values is None else values.shape[1]),np.float32)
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
        xyz[y[ids],x[ids]]=np.einsum('ij,ijk->ik',weights[ids],(p if values is None else values)[t[a[ids]]])
    rows,cols=np.nonzero(cost<=16)
    return rows,cols,xyz[rows,cols]

def rgb(image):
    # Read raw channel values without applying a display transfer.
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

def complexion(world,original,ref,land,version=13,design=None,anatomy=None):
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
        ey=(280 if version>=18 else 278)+(804-y)*1.865
        atlas_u=u
        if version>=18:
            # Anchor the projection to both canthi, the pupil and the full
            # head breadth. The narrower source chart must not shrink the
            # rendered features or paint iris colour outside an enlarged cut.
            chart=np.empty_like(x)
            for side,eye in zip((-1,1),land['eyes']):
                knots=abs(np.array(eye['upper'])[:,0])*1000
                sel=sign==side
                chart[sel]=np.interp(u[sel],[0,knots.min(),abs(eye['centre'][0])*1000,knots.max(),77.],
                                     [0,32.5 if side<0 else 34.,60.5,96.5,137.])
            atlas_u=chart/1.865
            ex=400.5+sign*chart
            ey=280.5+(804.52-y)*1.788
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
        nasal=np.interp(atlas_u,span,[291,290,289,289,289,289,289,288,286,284,282,280])
        arch=np.interp(atlas_u,span,[291,287,280,274,269,266,266,267,270,275,279,281])
        tilt=np.where(x<0,1.1,-1.1)
        band=ramp(10,18,atlas_u)*(1-ramp(49,56,atlas_u))*(1-ramp(8,17,edge_dist))
        high=arch+tilt-1.5-1.92*(y-upper)
        low=nasal+tilt+1.6+1.88*(lower-y)
        offset=np.where(y>(upper+lower)*.5,high,low)
        mapped=ey+(offset-ey)*band
        clean=transfer_detail(ex,mapped)
        clean=np.clip(clean,[.63,.385,.31],[.94,.77,.72])
        clean+=np.array([.013,-.003,-.006] if version>=18 else [.031,.004,-.009])[None,:]
        clean+=gauss(41,775,21,22)[:,None]*[.014,-.007,.003]
        clean-=gauss(0,788,23,25)[:,None]*[.011,.015,.005]
        # Register the tarsal fold with the 3D rim. Keep it soft at the
        # temporal edge, especially in the low-resolution skin atlas.
        canthi=ramp(12,21,atlas_u)*(1-ramp(46,53,atlas_u))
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
        if anatomy is not None:
            # Use the clean chart for brows, temples and periorbital pigment.
            # Map each side to its own canthi. Exclude the globe and lashes.
            sy=280.5+(804.52-y)*1.778
            arch=np.interp(atlas_u,span,[291,289,282,276,272,269,268,269,272,276,280,282])
            top=arch+tilt-3.-(y-upper)*1.86
            bottom=nasal+tilt+4.+(lower-y)*1.86
            sy+=(np.where(y>mid,top,bottom)-sy)*band
            brow=sample(anatomy,391+sign*chart*1.008,sy)
            brow=np.clip(brow,[.34,.199,.145],[.95,.79,.75])
            # Feather the entire transition through the upper lid. No fixed
            # dark line across the opening when the character blinks.
            mask=ramp(6,16,u)*(1-ramp(52,65,u))*ramp(55,78,z)
            mask*=ramp(.12,2.5,edge_dist)*ramp(780,796,y)*(1-ramp(828,846,y))
            mask*=.47+.49*ramp(807,820,y)
            brow-=(canthi*crease)[:,None]*[.071,.083,.095]
            colour+=mask[:,None]*(brow-colour)
            # Tarsal crease and lower-lid colour follow the articulated arcs.
            # Avoid transferring the cast shadow or an edge of the reference iris.
            span=ramp(15,25,atlas_u)*(1-ramp(44,56,atlas_u))*ramp(63,83,z)
            corner=ramp(33,47,atlas_u)*(1-ramp(48,56,atlas_u))
            plate=y-upper
            base=lower-y
            crease=np.exp(-((plate-2.24-.54*corner)/.72)**2)
            lash=np.exp(-((plate-.24)/1.02)**2)
            den=np.exp(-((plate-1.50)/3.49)**2)
            colour-=(span*(.37*crease+.65*lash+.084*den))[:,None]*[.24,.27,.23]
            cuff=np.exp(-((base-1.12)/1.36)**2)
            trough=np.exp(-((base-5.95)/1.92)**2)
            roll=np.exp(-((base-3.40)/2.16)**2)
            colour+=(span*roll)[:,None]*[.032,.016,.005]
            colour-=(span*(.25*trough+.49*cuff))[:,None]*[.099,.130,.111]
            colour-=(span*corner*np.exp(-((base-1.15)/4.6)**2))[:,None]*[.066,.095,.081]
        # Register the tip, both alae and the undersurface of the columella.
        ny=np.interp(y,[745,754,759,764,769,777,789,798],[386,372,364,355,346,330,306,289])
        nx=402.0+x*1.998
        if version>=18:
            ny+=1.6
            nx=400.5+x*1.813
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
        if version>=18:
            # Follow the widened contact line with the original lip colours.
            half_span=(mouth[-1,0]-mouth[0,0])*.5
            mouth_x*=30./half_span
        v=abs(mouth_x)
        mouth_y=np.interp(v,[0,6,13,21,25,30,34],[405,405,403,401,399,396,394])
        if version>=18:
            mouth_y=np.interp(v,[0,6,13,21,25,30,34],[403,403,401,399,397,394,392])
        pigment=transfer_detail((401+1.976*mouth_x if version>=18 else 402+2.025*mouth_x),
                                mouth_y-(1.77 if version>=18 else 1.855)*(y-smile))
        tone=np.clip(pigment,[.41,.182,.163],[.927,.689,.632])
        lip_zone=front*(1-ramp(23.5,31,v))*(1-ramp(8.4,13.8,dy))
        lip_zone*=ramp(717,726,y)*(1-ramp(744,754,y))
        warm=(1-ramp(6.1,10,dy))*(1-ramp(19,28,v))
        tone+=warm[:,None]*[.016,-.057,-.036]
        tone-=(1-ramp(0,1.0,dy))[:,None]*[.039,.022,.022]
        colour+=.95*lip_zone[:,None]*(tone-colour)
        if version>=18:
            # Carry the cheek chroma through the turn, eliminating a band
            # of cool, pre-lit diffuse colour in front of the ear.
            side=ramp(34,51,u)*(1-ramp(68,78,u))*ramp(15,55,z)
            side*=ramp(702,736,y)*(1-ramp(782,814,y))
            tint=np.array([.884,.684,.622])+gauss(47,772,19,23)[:,None]*[.038,.008,.017]
            colour+=(tint-colour)*(.67*side)[:,None]
            # Keep the resting smile crease away from the lip pigments.
            outer=gauss(31.5,740,8.5,9)*ramp(23,30.5,u)*ramp(69,86,z)
            colour+=(np.array([.889,.679,.629])-colour)*(.75*outer)[:,None]
            # Pinna colour follows the oblique helix from the side chart.
            # Restrict the sampling to tissue to avoid the hair and the clip.
            ear=ramp(75,84,u)*ramp(-39,-29,z)*(1-ramp(-3,7,z))
            ear*=ramp(749,762,y)*(1-ramp(809,821,y))
            select=ear>.001
            ex=np.clip(377-1.59*z[select],379,427)
            ey=np.clip(313-(y[select]-786)*1.50,285,355)
            cartilage=np.clip(sample(design,1448+ex,ey),[.64,.365,.29],[.94,.74,.68])
            colour[select]+=(cartilage-colour[select])*(.49*ear[select,None])
            # Lower-lip blush is diffuse. Keep the wet reflection dynamic.
            blush=front*(1-ramp(16,29,v))*np.exp(-((y-smile+3.7)/3.8)**2)
            colour+=blush[:,None]*[.056,-.056,-.021]
            seal=front*(1-ramp(21,31,v))*np.exp(-((y-smile)/.95)**2)
            colour-=seal[:,None]*[.098,.104,.077]
            # Low frequency cheek pigment and small scattered ephelides
            # stay in the UV bake, with no change to live texture bindings.
            warmth=gauss(38,769,22,16)*ramp(62,92,z)
            colour+=warmth[:,None]*[.050,.004,.010]
            for cx,cy,r,opacity in [(-46,775,.61,.29),(44,771,.48,.23),(40,763,.56,.18),
                                    (-37,769,.39,.23),(11,779,.38,.21),(-15,782,.41,.25)]:
                spot=np.exp(-((x-cx)**2+(y-cy)**2)/r**2)*ramp(75,92,z)
                colour-=(opacity*spot)[:,None]*[.58,.66,.52]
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

def bake_visibility(vertices,normals,tris,uv,doc,payload,skin,tmp):
    """Short-range cosine visibility in spare R of the linear roughness atlas.

    Trace the final sculpt only. Do not imprint hair shadows or specular
    reflections on skin. Sample once per welded vertex, with the same
    hemisphere at duplicate UV edges. Leave the blended neck fully lit.
    """
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    from math import sqrt,cos,sin
    p,first,index=np.unique(vertices,axis=0,return_index=True,return_inverse=True)
    t=index.ravel()[tris]
    tree=BVHTree.FromPolygons(p.tolist(),t.tolist(),all_triangles=True)
    n=normals[first]
    _,y,z=p.T
    area=ramp(.668,.706,y)*(1-ramp(.848,.87,y))*ramp(-.068,-.022,z)
    count,radius=96,.042
    rays=[]
    for k in range(count):
        r=sqrt((k+.5)/count)
        rays.append((r*cos(k*2.39996322973),r*sin(k*2.39996322973),sqrt(1-r*r)))
    blocked=np.zeros(len(p))
    for i in np.flatnonzero(area>0):
        normal=Vector(n[i]).normalized()
        tangent=normal.orthogonal().normalized()
        bitangent=normal.cross(tangent)
        origin=Vector(p[i])+normal*.00030
        total=0.
        for a,b,c in rays:
            direction=tangent*a+bitangent*b+normal*c
            distance=tree.ray_cast(origin,direction,radius)[3]
            if distance is not None and distance>.00024:
                total+=(1-distance/radius)**2
        blocked[i]=total/count
    # Fade sampling noise over adjacent, similarly oriented edges. Avoid
    # bleeding darkness from the inner lip onto the face.
    a=t.ravel()
    b=np.roll(t,-1,axis=1).ravel()
    w=ramp(.45,.95,(n[a]*n[b]).sum(1))
    adjacent=np.bincount(a,weights=w*blocked[b],minlength=len(p))
    mass=np.bincount(a,weights=w,minlength=len(p))
    blocked=area*(.67*blocked+.33*(adjacent+.04*blocked)/(mass+.04))
    # Attenuate occlusion inside the pinna and mobile vermilion, where
    # transmission through thin tissue matters most.
    ear=ramp(.058,.080,abs(p[:,0]))
    lips=(1-ramp(.018,.036,abs(p[:,0])))*(1-ramp(.006,.014,abs(y-.737)))
    visibility=1-np.clip(1.65*blocked*(1-.28*ear-.45*lips),0,.78)
    pbr=doc['materials'][0]['pbrMetallicRoughness']
    tex=doc['textures'][pbr['metallicRoughnessTexture']['index']]['source']
    image=doc['images'][tex]
    slot=image['bufferView']
    path=Path(tmp)/'visibility.png'
    path.write_bytes(payload[slot])
    atlas=bpy.data.images.load(str(path),check_existing=False)
    pixels=rgb(atlas)
    h,w=pixels.shape[:2]
    i,j,val=surface_samples(vertices,uv,tris,w,h,visibility[index.ravel(),None])
    pixels[:,:,0]=1
    pixels[i,j,0]=val[:,0]
    rgba=np.ones((h,w,4),np.float32)
    rgba[:,:,:3]=pixels[::-1]
    atlas.pixels.foreach_set(rgba.ravel())
    atlas.update()
    atlas.file_format='PNG'
    atlas.save()
    payload[slot]=path.read_bytes()
    bpy.data.images.remove(atlas)
    packed=bpy.data.images.load(str(path),check_existing=False)
    assert np.max(abs(rgb(packed)-pixels)) < .0021
    nodes=[node for node in skin.node_tree.nodes if node.type=='TEX_IMAGE' and node.image.name.startswith(image['name'])]
    assert nodes, [node.image.name for node in skin.node_tree.nodes if node.type=='TEX_IMAGE']
    packed.name=image['name']='Hinako_V18_Visibility_Roughness_Linear'
    packed.pack()
    for node in nodes: node.image=packed
    return dict(samples=count,radius=radius,size=[w,h],vertices=int((area>0).sum()),
        texels=int((val<.998).sum()),range=[float(val.min()),float(val.max())],
        sha256=sha256(payload[slot]).hexdigest())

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
        design=anatomy=None
        if version>=17:
            sheet_path=root/f'art/hinako-v{version}-design.png'
            sheet=bpy.data.images.load(str(sheet_path),check_existing=False)
            assert tuple(sheet.size)==(2172,724)
            design=rgb(sheet)
            bpy.data.images.remove(sheet)
        if version>=18:
            study_path=root/'art/hinako-v18-anatomy.png'
            sheet=bpy.data.images.load(str(study_path),check_existing=False)
            assert tuple(sheet.size)==(2172,724)
            anatomy=rgb(sheet)
            bpy.data.images.remove(sheet)
            ao=bake_visibility(verts,read(attrs['NORMAL']).astype(float),tris,uv,doc,payload,skin,tmp)
        target[i,j],count=complexion(xyz,target[i,j],ref,land,version,design,anatomy)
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
    if version>=18: stats.update(visibility=ao,anatomySHA256=sha256(study_path.read_bytes()).hexdigest())
    mat=doc['materials'][0]
    mat['name']=f'Hinako_V{version}_Skin'
    mat['extras']['hinakoSurface'].update(version=version,albedo='Blender facial surface projection on the native UV layout')
    print('Baked',stats)
    return out,stats
