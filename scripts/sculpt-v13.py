"""Rebuild the editable Hinako facial study and bake Blender-evaluated LODs.

blender -b --factory-startup --python-exit-code 1 -P scripts/sculpt-v13.py
Append -- --assemble to pack the game-evaluated neutral portrait in the same file.
"""
from pathlib import Path
from hashlib import sha256
import json, struct, sys
import bpy
import numpy as np
from mathutils import Vector, Quaternion

root = Path(__file__).resolve().parents[1]
src, art = root/'src/assets', root/'art'
# The V14 assembly deliberately reuses this evaluated facial topology and
# its skin maps. Keep its snapshots separate from the original V13 master.
# V15 uses the same baked face and groom. Its evaluated neutral assembly
# includes the new mouth lining and must not overwrite the earlier study.
edition = 18 if '--v18' in sys.argv else 17 if '--v17' in sys.argv else 16 if '--v16' in sys.argv else 15 if '--v15' in sys.argv else 14 if '--v14' in sys.argv else 13
face_version = edition if edition >= 16 else 13
groom_version = min(edition,14)
evidence = root/f'validation-v{edition}'
evidence.mkdir(exist_ok=True)
raw = (src/'hinako-head-v11.glb').read_bytes()
nj = struct.unpack_from('<I',raw,12)[0]
doc = json.loads(raw[20:20+nj])
binary = bytearray(raw[28+nj:])
land = json.JSONDecoder().raw_decode((root/'src/facial-landmarks.js').read_text().split('HINAKO_FACE_LANDMARKS=')[1])[0]
def read(i):
    a = doc['accessors'][i]
    v = doc['bufferViews'][a['bufferView']]
    dtype = np.dtype({5126:'<f4',5125:'<u4',5123:'<u2'}[a['componentType']])
    n = {'VEC2':2,'VEC3':3,'SCALAR':1}[a['type']]
    return np.ndarray((a['count'],n),dtype=dtype,buffer=binary,offset=v.get('byteOffset',0)+a.get('byteOffset',0),
                      strides=(v.get('byteStride',n*dtype.itemsize),dtype.itemsize))

def ramp(a,b,x):
    t = np.clip((x-a)/(b-a),0,1)
    return t*t*(3-2*t)

def stroke_distance(p,paths):
    d = np.full(len(p),np.inf)
    for path in paths:
        for start,end in zip(path,path[1:]):
            v = np.subtract(end,start)
            f = np.clip(np.sum((p-start)*v,axis=1)/(v@v),0,1)
            d = np.minimum(d,np.linalg.norm(p-start-f[:,None]*v,axis=1))
    return d

def sculpt(p):
    # All measurements are in the same canonical frame as the rest-pose landmarks.
    # Smooth ellipsoidal falloff across both LODs, including coincident UV vertices.
    x,y,z = p.T
    u = abs(x)
    def brush(cx,cy,sx,sy):
        return np.exp(-(((u-cx)/sx)**2+((y-cy)/sy)**2))
    orbit = stroke_distance(p,[e[part] for e in land['eyes'] for part in ('upper','lower')])
    lip = stroke_distance(p,[land['mouth']])
    front = ramp(.030,.067,z) * (1-ramp(.060,.076,u)) * (1-ramp(.814,.828,y))
    front *= np.maximum(ramp(.720,.737,y),ramp(.073,.086,z)) * ramp(.685,.700,y)
    front *= ramp(.0022,.008,orbit)*ramp(.00145,.007,lip)
    layers = {}
    def add(name,dx=0,dy=0,dz=0):
        layers[name] = np.stack([front*d for d in (dx,dy,dz)],axis=1)
    # Soften the blocky grafted alae and reduce the tall tip without erasing the
    # alar groove. Keep the philtrum and upper-lip support separate.
    tip = brush(0,.765,.017,.014)*ramp(.097,.117,z)
    wing = brush(.015,.761,.009,.011)*ramp(.091,.110,z)
    bridge = brush(0,.786,.010,.018)*ramp(.094,.104,z)
    columella = brush(0,.754,.006,.007)*ramp(.102,.115,z)
    add('01  Nasal bridge and alae',dx=-x*(.068*wing+.036*tip),
        dy=.00155*columella-.00075*tip+.00046*wing,
        dz=-.00325*tip-.0016*wing-.00095*bridge-.0016*columella)
    # Move volume from under the lower eyelids out toward the malar pads.
    pad = brush(.044,.773,.023,.020)
    tear = brush(.031,.790,.018,.006)
    arch = brush(.036,.818,.021,.009)
    add('02  Malar arc and orbit',dx=x*.015*pad,dy=.00062*pad,
        dz=.00265*pad+.00068*tear-.00082*arch+.00065*brush(.048,.751,.017,.014))
    # Small, soft smile planes beyond the measured lip closure line.
    fold = brush(.031,.740,.0058,.0065)
    cupid = brush(.006,.746,.005,.007)
    add('03  Smile and philtrum',dy=.00084*brush(.031,.742,.015,.012),
        dz=-.00065*fold+.00059*cupid-.00069*brush(.012,.726,.021,.006))
    # Continuous line from the mandibular angle into a less pointed chin.
    jaw = brush(.053,.731,.022,.023)
    chin = brush(0,.701,.032,.016)
    add('04  Oval jaw and chin',dx=x*(.042*chin-.046*jaw),
        dy=-.00335*chin-.00125*brush(.027,.711,.021,.015),
        dz=.0010*chin-.00068*jaw)
    # Follow each side's measured eye line instead of reflecting the left orbit.
    # Keep the blink rim fixed. A rounded mobile lower pad, a shallow groove
    # below it and a subtle lateral transition carry the shape into the cheek.
    eye_y = np.where(x < 0, .8022, .80395)
    t = u - .032
    lid = y-eye_y - (t*.087+6.5*t*t)
    span = np.exp(-((u-.033)/.017)**4)
    fold = np.exp(-((lid+.0114)/.0033)**2)*span
    roll = np.exp(-((lid+.008)/.0034)**2)*span
    arch2 = np.exp(-((lid-.0100)/.0047)**2)*span
    supra = np.exp(-((lid-.016)/.005)**2)*span
    add('05  Eyelid and tear trough',dz=.00088*roll-.00030*fold-.00070*arch2+.00047*supra)
    # A gentle lower orbital support. Preserve the outer canthus and avoid
    # flattening the nose root at the median plane.
    add('06  Smile support',dy=.00092*brush(.045,.772,.020,.018),
        dz=.00148*brush(.043,.779,.019,.013)+.00049*brush(.018,.793,.0078,.012)
        -.00065*brush(.046,.748,.012,.012))
    add('07  Alar and glabella planes',dz=.00108*brush(0,.789,.0077,.015)-
        .00128*brush(.016,.761,.0045,.007)-.00085*brush(.008,.755,.004,.004),
        dy=.00090*brush(.006,.757,.009,.006))
    add('08  Lip bow and chin',dx=x*.041*brush(.032,.711,.025,.010),
        dy=-.00265*brush(.022,.704,.020,.014)+.00073*brush(.032,.746,.013,.009),
        dz=.00078*brush(.009,.726,.017,.0055)+.00080*brush(.010,.740,.010,.005)
          -.00023*brush(.030,.740,.006,.007)+.0013*brush(0,.704,.025,.012))
    if edition >= 16:
        # The scan was captured with compressed corners. Release the dimple
        # and redistribute the outer cheek bulge over the resting jaw. Work
        # in world units on both LODs. Keep lip contact, the alae and scalp.
        mask = ramp(.073,.085,z)*ramp(.704,.723,y)*(1-ramp(.753,.766,y))
        mask *= ramp(.012,.023,u)*(1-ramp(.047,.058,u))
        mask *= np.maximum(ramp(.0006,.0048,lip),ramp(.021,.033,u))
        corner = brush(.031,.737,.0076,.0072)
        fold = brush(.031,.745,.009,.009)
        slope = brush(.040,.738,.007,.011)
        cushion = brush(.028,.728,.014,.012)
        dz = .00246*corner+.0010*fold-.00061*slope+.00061*cushion
        dy = -.00175*brush(.031,.741,.016,.012)
        layers['09  Relaxed cheeks and lip corners'] = np.stack((
            -.021*x*mask*corner,mask*dy,mask*dz),axis=1)
    if edition >= 17:
        # Work in the evaluated V16 face. Taper to exact zero at the original
        # groom's registration limits, neck, mouth slit and articulating lip.
        X,Y,Z = (p+sum(layers.values())).T
        U = abs(X)
        def bell(cx,cy,sx,sy):
            return np.exp(-((U-cx)/sx)**2-((Y-cy)/sy)**2)
        plane = ramp(.0625,.083,Z)*(1-ramp(.042,.0585,U))
        plane *= np.maximum(ramp(.720,.737,y),ramp(.073,.087,z))*ramp(.682,.693,y)
        seal = ((U/.033)**2+((Y-.735)/.009)**2)**.5
        plane *= ramp(1.04,1.88,seal)*(1-ramp(.761,.7698,Y))
        def plane_key(name,dx,dy,dz):
            layers[name] = np.stack((plane*dx,plane*dy,plane*dz),axis=1)
        # Round the point of the chin, blend out the hard roll just under
        # the lower lip and give the chin two broad, continuous shoulders.
        chin = np.exp(-(U/.032)**2)*(1-ramp(.699,.728,Y))
        chin *= .36+.64*ramp(.073,.100,z)
        flank = bell(.025,.707,.021,.017)
        plane_key('10  Rounded chin and jaw',
            X*(.090*flank+.047*chin),.0069*chin-.00046*flank,
            -.0016*chin+.00122*bell(.010,.718,.023,.009)+.0012*flank)
        # Broaden the jaw arc below the mouth. Bring the low cheek forward
        # to soften the hollow between the smile and the mandibular angle.
        cheek = bell(.037,.740,.023,.026)*(1-ramp(.745,.765,Y))
        apple = bell(.035,.750,.017,.014)
        plane_key('11  Soft lower cheeks',
            X*.065*cheek,-.00042*cheek,.00235*cheek+.00085*apple)
        # Draw the alae in, ease the projection of the tip and lift the
        # columella slightly. Leave the bridge and both inner canthi fixed.
        nose = bell(0,.762,.024,.010)*ramp(.098,.110,Z)
        ala = bell(.016,.763,.008,.010)*ramp(.096,.106,Z)
        plane_key('12  Petite nasal tip and wings',
            -X*(.079*nose+.061*ala),.0019*nose+.0006*ala+.0019*bell(0,.755,.008,.006),
            -.00054*nose-.00105*ala)
        # Register the entire mobile lip region with the new portrait.
        # Both arches, the tongue and the jaw axis follow the new landmarks.
        lips = ramp(.066,.084,z)*ramp(.720,.729,y)*(1-ramp(.742,.753,y))
        lips *= 1-ramp(.033,.050,u)
        rise=.00205+.00050*((x-.002)/.030)**2
        layers['13  Smile line and philtrum'] = np.stack((
            -.00148*lips,lips*rise,np.zeros_like(lips)),axis=1)
    return layers

def blender_coord(xyz):
    return (xyz[:,[0,2,1]]*[1,-1,1]).astype(np.float32)
def normals(p,norm):
    # Transform the authored split normals by the inverse transpose of the
    # brush Jacobian. This retains the original weighted mouth-corner normals.
    def field(q): return q+sum(sculpt(q).values())
    eps = 1e-5
    jac = np.stack([(field(p+axis)-field(p-axis))/(2*eps) for axis in np.eye(3)*eps],axis=2)
    det=np.linalg.det(jac)
    assert np.min(det)>.28, ('folding deformation field',det.min(),p[det.argmin()])
    n = np.linalg.solve(jac.transpose(0,2,1),norm[...,None])[:,:,0]
    n /= np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-15)
    return n

def relaxed_normals(p,n):
    # Smooth the scan's baked split normals in a 3D neighbourhood. A welded
    # sample has one vote even at UV seams. Preserve lip roll, the closure
    # line and the sharper contour of the nose; never reach across the mouth.
    u,y,z = abs(p[:,0]-.0016),p[:,1],p[:,2]
    path = np.array(land['mouth'])
    edge = y-np.interp(p[:,0],path[:,0],path[:,1])
    distance = abs(edge)
    region = ramp(.065,.084,z)*ramp(.706,.723,y)*(1-ramp(.748,.757,y))
    fade = ramp(.014,.027,u)*(1-ramp(.035,.046,u))
    rim = ramp(.0012,.0052,distance)*(1-ramp(.009,.016,distance))
    mask = region*np.maximum(.997*fade,.74*rim)
    ids = np.flatnonzero(mask>.001)
    samples = np.flatnonzero((z>.059)&(u<.06)&(y>.693)&(y<.771)&(n[:,2]>.07))
    samples = samples[np.unique(p[samples],axis=0,return_index=True)[1]]
    q,ns = p[samples],n[samples]
    result = n.copy()
    for i in ids:
        sigma = .002+.00385*fade[i]
        d = q-p[i]
        r2 = (d[:,0]**2+d[:,1]**2+.28*d[:,2]**2)/sigma**2
        active = r2<9.
        # At the central vermilion retain its two independent surfaces.
        if u[i]<.021: active &= edge[samples]*edge[i]>=0
        if not np.any(active): continue
        v = np.exp(-.5*r2[active]) @ ns[active]
        normal = n[i]*(1-mask[i])+mask[i]*v/max(np.linalg.norm(v),1e-8)
        result[i] = normal/max(np.linalg.norm(normal),1e-8)
    if edition>=17:
        # Blend over the underside as well as the front of the chin. Use a
        # 3D kernel with a normal agreement term to keep the neck separate.
        jaw = ramp(.060,.078,z)*(1-ramp(.710,.729,y))*(1-ramp(.041,.055,u))
        soft = ramp(.008,.024,u)*ramp(.060,.082,z)*(1-ramp(.047,.059,u))
        soft *= 1-ramp(.748,.770,y)
        jaw = np.maximum(jaw,.985*soft)
        def soften(mask,radius):
            use = np.flatnonzero(mask>.001)
            # UV duplicates must receive the same normal on both sides.
            bounds = p[use]
            keep = np.all((p>bounds.min(0)-3*radius)&(p<bounds.max(0)+3*radius),axis=1)
            samples = np.flatnonzero(keep)
            samples = samples[np.unique(p[samples],axis=0,return_index=True)[1]]
            q,ns = p[samples],result[samples]
            for i in use:
                r2 = np.sum((q-p[i])**2,axis=1)/radius**2
                w = np.exp(-.5*r2)*ramp(-.5,.72,ns@n[i])
                v = w@ns
                normal = result[i]*(1-mask[i])+mask[i]*v/max(np.linalg.norm(v),1e-8)
                result[i] = normal/max(np.linalg.norm(normal),1e-8)
        soften(jaw,.0066)
        # A narrower kernel blends the two sides of the tip without
        # blurring the rim of the nostrils. Leave mobile lid margins intact.
        tip = ramp(.096,.110,z)*(1-ramp(.012,.024,u))
        tip *= ramp(.751,.764,y)*(1-ramp(.772,.782,y))
        soften(tip,.0051)
        # Smooth the irregular underside left by the scan around the two
        # alar openings. Preserve the natural concavity of each aperture.
        under = ramp(.094,.109,z)*(1-ramp(.013,.021,u))*ramp(.749,.755,y)*(1-ramp(.765,.776,y))
        soften(.89*under,.0045)
        soften(.70*under,.0045)
        lower = np.empty_like(y)
        for sign,eye in zip((-1,1),land['eyes']):
            path = np.array(eye['lower'])
            side = p[:,0]<0 if sign<0 else p[:,0]>=0
            lower[side] = np.interp(p[side,0],path[:,0],path[:,1])
        pad = ramp(.070,.085,z)*ramp(.012,.024,u)*(1-ramp(.039,.051,u))
        pad *= ramp(.002,.0045,lower-y)*(1-ramp(.008,.015,lower-y))
        soften(.91*pad,.0044)
    return result

def fair_skin(p,n,tri,source,portrait):
    # Smooth the angle changes on the cheeks, nasal wings and chin with
    # bounded, area-weighted displacements along the original surface.
    q,first,inverse = np.unique(p,axis=0,return_index=True,return_inverse=True)
    inverse = inverse.ravel()
    n = n[first].astype(float)
    t = inverse[tri]
    a,b,c = q[t].transpose(1,0,2)
    cross = np.cross(b-a,c-a)
    area = np.linalg.norm(cross,axis=1)
    mass = np.bincount(t.ravel(),weights=np.repeat(area,3),minlength=len(q))
    x,y,z = q.T
    u = abs(x)
    fade = ramp(.068,.083,z)*(1-ramp(.040,.053,u))*(1-ramp(.762,.768,y))
    fade *= ramp(.697,.713,y)*np.maximum(ramp(.720,.735,source[first,1]),ramp(.074,.087,source[first,2]))
    fade *= ramp(.0025,.008,stroke_distance(q,[portrait['mouth']]))
    nose = (1-ramp(.013,.025,u))*ramp(.748,.755,y)
    sigma = .0060-.0026*nose
    delta = np.zeros_like(q)
    for i in np.flatnonzero(fade>.001):
        d = q-q[i]
        r2 = np.einsum('ij,ij->i',d,d)
        use = r2<9*sigma[i]**2
        weight = np.exp(-.5*r2[use]/sigma[i]**2)*mass[use]*ramp(-.42,.75,n[use]@n[i])
        pull = (weight@d[use])@n[i]/max(weight.sum(),1.e-20)
        delta[i] = n[i]*(.60*fade[i]*np.clip(pull,-.0016,.0016))
    # A small scan ridge protrudes through the cupid's bow. Reconstruct
    # depth with a weighted quadratic fit on the two sides of the philtrum.
    # The mask stops above the lip seal and below the nasal base.
    bow = ramp(.7385,.7418,y)*(1-ramp(.744,.749,y))
    bow *= (1-ramp(.006,.012,u))*ramp(.101,.109,z)
    for i in np.flatnonzero(bow>.001):
        dx=(u-u[i])/.003
        dy=(y-y[i])/.0027
        r2=dx**2+dy**2
        use=(r2<6)&(z>.105)&(n[:,2]>.26)&(y>.7385)&(y<.750)
        bx,by=dx[use],dy[use]
        basis=np.column_stack([np.ones(len(bx)),bx,by,bx*by,bx*bx,by*by])
        w=np.sqrt(mass[use]*np.exp(-.55*r2[use]))
        value=np.linalg.lstsq(basis*w[:,None],z[use]*w,rcond=None)[0][0]
        delta[i,2]+=bow[i]*(np.clip(value-z[i],-.0012,.0006)-delta[i,2])*.96
    # Reduce support around thin, near-collinear slivers before evaluation.
    a,b,c = source[tri].transpose(1,0,2)
    reference = np.cross(b-a,c-a)
    floor = .48*np.sum(cross*reference,axis=1)
    support=np.where(np.any(bow[t]>.05,axis=1),.12,.54)
    for _ in range(24):
        moved = q+delta
        a,b,c = moved[t].transpose(1,0,2)
        changed = np.cross(b-a,c-a)
        bad = np.sum(changed*cross,axis=1)<support*area**2
        bad |= np.sum(changed*reference,axis=1)<floor*np.minimum(1,support/.54)
        if not np.any(bad): break
        delta[np.unique(t[bad])] *= .5
    return delta[inverse]

def eyelid_relief(p,tri,reference,portrait):
    # Orbicularis and upper tarsal relief on the actual head surface.
    # The central aperture and both canthi are held fixed for the live rig.
    x,y,z=p.T
    u=abs(x)
    delta=np.zeros_like(p)
    for sign,eye in zip((-1,1),portrait['eyes']):
        upper,lower=[np.array(eye[k]) for k in ('upper','lower')]
        hi=y-np.interp(x,upper[:,0],upper[:,1])
        lo=np.interp(x,lower[:,0],lower[:,1])-y
        band=ramp(.019,.027,sign*x)*(1-ramp(.038,.048,sign*x))
        band*=ramp(.073,.086,z)*ramp(.780,.786,y)*(1-ramp(.818,.824,y))
        roll=np.exp(-((lo-.0033)/.00245)**2)
        trough=np.exp(-((lo-.0069)/.00275)**2)
        plate=np.exp(-((hi-.0020)/.00160)**2)
        crease=np.exp(-((hi-.0044)/.00180)**2)
        depth=(.00032*roll-.00009*trough)*ramp(.0010,.0030,lo)
        depth+=(.00041*plate-.00025*crease)*ramp(.0006,.0021,hi)
        delta[:,2]+=band*depth
    # Retain area around scan slivers and check both evaluated meshes.
    def area(q):
        a,b,c=q[tri].transpose(1,0,2)
        return np.cross(b-a,c-a)
    ref=area(reference)
    orig=area(p)
    keys=np.unique(p,axis=0,return_inverse=True)[1].ravel()
    for _ in range(18):
        new=area(p+delta)
        bad=np.sum(new*ref,axis=1)<.6*np.sum(orig*ref,axis=1)
        bad|=np.sum(new*orig,axis=1)<.6*np.sum(orig*orig,axis=1)
        if not bad.any(): break
        delta[np.isin(keys,keys[tri[bad]])]*=.5
    assert not bad.any()
    return delta

def portrait_normals(p,authored,tri,neck_distance,fit):
    # Rebuild directly from the evaluated, welded shape. Coincident UV
    # splits receive the same votes even on the low detail mesh.
    q,unique,inverse = np.unique(p,axis=0,return_index=True,return_inverse=True)
    inverse = inverse.ravel()
    t = inverse[tri]
    def unit(v):
        return v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1.e-18)
    def dot(a,b):
        return np.sum(a*b,axis=-1)
    def degree(a,b):
        return np.rad2deg(np.arccos(np.clip(dot(unit(a),unit(b)),-1,1)))
    a,b,c = q[t].transpose(1,0,2)
    cross = np.cross(b-a,c-a)
    area = np.linalg.norm(cross,axis=1)
    faces = unit(cross)
    geometric = np.zeros_like(q)
    weighted = np.zeros_like(q)
    for i in range(3):
        j,k,l = t[:,[i,(i+1)%3,(i+2)%3]].T
        theta = np.arctan2(area,dot(q[k]-q[j],q[l]-q[j]))
        np.add.at(geometric,j,faces*theta[:,None])
        np.add.at(weighted,j,faces*(theta*area**.35)[:,None])
    reference = unit(geometric)
    normal = unit(weighted)
    x,y,z = q.T
    u = abs(x)
    mask = ramp(.021,.055,z)*(1-ramp(.061,.071,u))
    mask *= ramp(.687,.696,y)*(1-ramp(.823,.834,y))
    # Preserve the scalp normals. Include the edited pinna and the rear
    # of the mandibular arch in the local reconstruction.
    pinna = ramp(.075,.081,u)*(1-ramp(.094,.099,u))
    pinna *= ramp(-.037,-.028,z)*(1-ramp(-.002,.007,z))
    pinna *= ramp(.750,.764,y)*(1-ramp(.801,.814,y))
    arch = ramp(.006,.034,z)*(1-ramp(.066,.075,u))*ramp(.680,.696,y)*(1-ramp(.735,.758,y))
    mask = np.maximum.reduce((mask,pinna,arch))
    mask *= ramp(fit['skinHeight']+.0005,fit['skinHeight']+.006,neck_distance[unique])
    old = authored[unique].astype(float)
    # Suppress reversed slivers only while estimating the local tissue field.
    normal = unit(old+(normal-old)*ramp(-.18,.24,dot(old,normal))[:,None])
    # The alar rim and lip contour need a smaller filter than the soft
    # tissue on the chin. Vertex mass compensates for irregular tessellation.
    mass = np.bincount(t.ravel(),weights=np.repeat(area,3),minlength=len(q))
    lip = (1-ramp(.012,.026,u))*(1-ramp(.006,.013,abs(y-.736)))
    corner = ramp(.012,.026,u)*(1-ramp(.032,.041,u))*(1-ramp(.007,.016,abs(y-.740)))
    nose = (1-ramp(.015,.025,u))*ramp(.747,.755,y)*(1-ramp(.770,.786,y))
    eye = ramp(.008,.016,u)*(1-ramp(.048,.057,u))*ramp(.786,.795,y)*(1-ramp(.808,.818,y))
    high = np.maximum.reduce((lip,nose,eye))
    radius = .0043-.0031*high+.00085*corner+.00062*nose+.00025*lip
    radius *= 1-.52*pinna
    blend = .76-.26*high+.09*corner-.46*eye+.16*nose+.09*lip
    normal = unit(normal+(reference-normal)*eye[:,None])
    field = normal.copy()
    for i in np.flatnonzero(mask>0):
        d = q-q[i]
        r2 = np.einsum("ij,ij->i",d,d)
        near = r2<9*radius[i]**2
        weight = np.exp(-.5*r2[near]/radius[i]**2)*mass[near]
        weight *= ramp(-.6,.52,normal[near]@old[i])
        average = unit(weight@normal[near])
        beta = max(blend[i],1-ramp(.03,.39,normal[i]@old[i]))
        field[i] = unit(normal[i]+(average-normal[i])*beta)
    # Keep reconstructed normals in the hemisphere of the evaluated
    # angle-weighted surface, even on slivers inside the lip corners. Bound
    # the normal rotation, not any individual world-space component.
    # Retain the measured plane changes across cheek, lid and chin. Avoid
    # accentuating slivers on the inner lip or in tight nostril folds.
    tissue = (1.-.71*lip)*(1.-.65*corner)*(1.-.7*nose)
    reliability = ramp(.3,.86,dot(old,reference))
    restore = mask*tissue*reliability*(.27+.09*eye)
    field = unit(field+(reference-field)*restore[:,None])
    cosine = np.clip(dot(field,reference),-1,1)
    folded = 1-ramp(.15,.60,dot(reference,old))
    limit = np.radians(12+15*corner+5*lip+16*folded+5*nose)
    off = (cosine<np.cos(limit))&(mask>0)
    tangent = unit(field[off]-cosine[off,None]*reference[off])
    field[off] = np.cos(limit[off,None])*reference[off]+np.sin(limit[off,None])*tangent
    normal = field
    final = unit(old+(normal-old)*mask[:,None])
    selected = mask>.99
    assert np.all(np.isfinite(final))
    assert np.allclose(np.linalg.norm(final[selected],axis=1),1.)
    result = authored.copy()
    result[mask[inverse]>0] = final[inverse[mask[inverse]>0]]
    assert np.array_equal(result,result[unique][inverse])
    stats = dict(welded=int(len(q)),rebuilt=int((mask>0).sum()),
        oldP95=float(np.percentile(degree(old[selected],reference[selected]),95)),
        newP95=float(np.percentile(degree(final[selected],reference[selected]),95)))
    return result,stats

def jaw_contour(p,n,tri,fit):
    # The old rectangular neck exclusion also contains the underside of the
    # chin. Reconstruct the actual neck cut from the unmodified mesh, and
    # lock every vertex in the full skinning/colour transition around it.
    cut = fit['cutY']
    radius = max(fit['skinHeight'],fit['blendHeight'])
    # Intersect each triangle separately so disconnected islands and UV
    # duplicates cannot create false segments on the neck boundary.
    sections = []
    vertices = p[tri]
    for face in vertices[(vertices[:,:,1].min(1)<cut)&(vertices[:,:,1].max(1)>=cut)]:
        segment = []
        for a,b in zip(face,face[[1,2,0]]):
            if (a[1]<cut)!=(b[1]<cut):
                segment.append(a+(b-a)*((cut-a[1])/(b[1]-a[1])))
        if len(segment)==2 and np.linalg.norm(segment[0]-segment[1])>1.e-10:
            sections.append(segment)
    assert len(sections)>8
    x,y,z = p.T
    u = abs(x)
    distance = np.full(len(p),np.inf)
    near = (y<cut+radius+.02)&(y>cut-.02)
    distance[near] = stroke_distance(p[near],sections)
    influence = ramp(radius+.0005,radius+.009,distance)
    influence *= (1-ramp(.062,.069,u))*ramp(.689,.707,y)*(1-ramp(.725,.756,y))
    # Project onto local tangent planes. Triangle area is one vote per
    # surface patch, independent of the number of duplicated UV vertices.
    a,b,c = p[tri].transpose(1,0,2)
    size = np.linalg.norm(np.cross(b-a,c-a),axis=1)
    area = np.bincount(tri.ravel(),weights=np.repeat(size,3),minlength=len(p))
    mask = influence*ramp(.007,.028,z)*(1-ramp(.072,.097,z))*ramp(.028,.042,u)
    mask *= 1-ramp(.069,.086,z)*(1-ramp(.033,.043,u))
    q,ns = p.copy(),n.astype(float)
    for i in np.flatnonzero(mask>.001):
        r2 = np.sum((p-p[i])**2,axis=1)
        use = r2<.036**2
        weight = area[use]*np.exp(-.5*r2[use]/.012**2)*ramp(-.6,.65,n[use]@n[i])
        weight /= weight.sum()
        target = weight@n[use]
        target /= np.linalg.norm(target)
        q[i] += mask[i]*target*((weight@p[use]-p[i])@target)
        normal = mask[i]*target+(1-mask[i])*n[i]
        ns[i] = normal/np.linalg.norm(normal)
    chin = np.exp(-(u/.037)**2-((y-.694)/.013)**2)
    chin *= ramp(.040,.060,z)*(1-ramp(.076,.100,z))*(1-ramp(.704,.716,y))
    chin *= ramp(radius+.0005,radius+.009,distance)*ramp(.689,.693,y)
    q[:,1] += .00295*chin
    locked = (distance<=radius)|(y<=.689)|(y>=.756)|(z<=.007)|(u>=.069)
    locked |= (u<=.033)&(z>=.086)&(y>=.716) # articulating lip margins
    assert np.array_equal(q[locked],p[locked])
    assert np.array_equal(ns[locked],n[locked])
    return q,ns,locked,distance

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.name = 'Hinako • Summer portrait'
scene.render.engine = 'CYCLES'
scene.cycles.samples = 24
scene.render.resolution_x = 1080
scene.render.resolution_y = 1200
scene.render.resolution_percentage = 100
scene.world = bpy.data.worlds.new('Pearl grey')
scene.world.color = (.29,.34,.35)
bpy.ops.import_scene.gltf(filepath=str(src/'hinako-head-v11.glb'),import_pack_images=True)
skin = next(o for o in scene.objects if o.type=='MESH').data.materials[0]
for o in list(scene.objects): bpy.data.objects.remove(o,do_unlink=True)
study = bpy.data.collections.new('02 • Sculpt   |   choose one LOD')
scene.collection.children.link(study)
sculpts = []
report = []
for m in doc['meshes']:
    prim = m['primitives'][0]
    att = prim['attributes']
    base, normals_in = read(att['POSITION']),read(att['NORMAL'])
    points = base.astype(float)
    tri = read(prim['indices']).reshape(-1,3).astype(int)
    uv = read(att['TEXCOORD_0']).copy()
    uv[:,1] = 1-uv[:,1]
    me = bpy.data.meshes.new(m['name'])
    me.from_pydata(blender_coord(points).tolist(),[],tri.tolist())
    me.update()
    me.polygons.foreach_set('use_smooth',np.ones(len(tri),bool))
    assert len(me.vertices)==len(points) and len(me.loops)==tri.size
    me.uv_layers.new(name='UVMap').data.foreach_set('uv',uv[tri.ravel()].ravel())
    me.materials.append(skin)
    obj = bpy.data.objects.new(m['name'].replace('Geometry','Sculpt'),me)
    study.objects.link(obj)
    sculpts.append(obj)
    obj.shape_key_add(name='Basis | V11',from_mix=False)
    layers = sculpt(points)
    for label,delta in layers.items():
        key = obj.shape_key_add(name=label,from_mix=False)
        key.data.foreach_set('co',blender_coord(points+delta).ravel())
        key.value = 1.0
    bpy.context.view_layer.update()
    evaluated = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    coords = np.empty((len(points),3),np.float32)
    evaluated.vertices.foreach_get('co',coords.ravel())
    final = coords[:,[0,2,1]]*[1,1,-1]
    assert np.max(abs(points + sum(layers.values()) - final))<5.e-7
    def areas(v):
        a,b,c = v[tri].transpose(1,0,2)
        return np.cross(b-a,c-a)
    # A narrow triangle can cross its own baseline under a smooth non-linear
    # stroke. Project the smallest possible correction onto the gradient of
    # its signed double area. Share the correction across all UV copies.
    reference = areas(points)
    area2 = np.linalg.norm(reference,axis=1)
    direction = reference/np.maximum(area2[:,None],1e-18)
    corrected = final.copy()
    for _ in range(15):
        area = np.sum(direction*areas(corrected),axis=1)
        bad = np.where(area<.18*area2)[0]
        if not len(bad): break
        for i in bad:
            ids = tri[i]
            a,b,c = corrected[ids]
            gradient = np.cross(np.array([b-c,c-a,a-b]),direction[i])
            gradient[np.all(points[ids]==final[ids],axis=1)]=0
            step = (.35*area2[i]-area[i])/max(np.sum(gradient**2),1e-24)
            for j,g in zip(ids,gradient):
                corrected[(points==points[j]).all(axis=1)] += step*g
    if not np.array_equal(corrected,final):
        key = obj.shape_key_add(name=f'{len(layers)+1:02d}  Triangle guards',from_mix=False)
        key.data.foreach_set('co',blender_coord(points+corrected-final).ravel())
        key.value=1.
        bpy.context.view_layer.update()
        obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices.foreach_get('co',coords.ravel())
        final = coords[:,[0,2,1]]*[1,1,-1]
    inverted = int(np.count_nonzero(np.sum(areas(final)*areas(points),axis=1)<0))
    assert not inverted, (m['name'], inverted)
    delta = np.linalg.norm(final-points,axis=1)
    protected = ((points[:,1] < .720)&(points[:,2] < .073)) | (points[:,1]>=.828)
    assert np.max(delta[protected])==0
    _,first,index = np.unique(points,axis=0,return_index=True,return_inverse=True)
    assert np.array_equal(final,final[first][index.ravel()])
    surface_normals = normals(points,normals_in.copy())
    if edition>=16: surface_normals=relaxed_normals(final,surface_normals)
    changed = delta>0
    if edition>=17:
        # A smooth normal transition spans the untouched underside of the chin.
        changed |= (points[:,1]<.721)&(points[:,1]>.686)&(points[:,2]>.060)
    normals_in[changed] = surface_normals[changed]
    contour_stats = {}
    if edition>=17:
        previous = final.copy()
        fit = doc['scenes'][0]['extras']['hinakoFit']
        q,normals_out,locked,distance = jaw_contour(previous,normals_in.astype(float),tri,fit)
        label = '15  Mandibular contour'
        key = obj.shape_key_add(name=label,from_mix=False)
        key.data.foreach_set('co',blender_coord(points+q-previous).ravel())
        key.value=1.
        bpy.context.view_layer.update()
        obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices.foreach_get('co',coords.ravel())
        final = coords[:,[0,2,1]]*[1,1,-1]
        assert np.max(abs(q-final))<5.e-7
        assert np.array_equal(final,final[first][index.ravel()])
        assert np.array_equal(previous[locked],final[locked])
        affected = np.linalg.norm(final-previous,axis=1)
        assert 0<affected.max()<.004
        assert np.all(distance[affected>0]-affected[affected>0]>fit['skinHeight'])
        inverted = int(np.count_nonzero(np.sum(areas(final)*areas(points),axis=1)<0))
        assert not inverted, (m['name'],inverted)
        normals_in[:] = normals_out
        delta = np.linalg.norm(final-points,axis=1)
        # The seam band and crown are unchanged across the complete stack.
        protected &= locked
        assert np.max(delta[protected])==0
        contour_stats = dict(vertices=int((affected>0).sum()),maxDelta=float(affected.max()),
            lockedVertices=int(locked.sum()),protectedMaxDelta=float(affected[locked].max()),
            minimumNeckCutDistance=float(np.min((distance-affected)[affected>0])),
            skinBlendRadius=fit['skinHeight'])
        layers[label] = final-previous
    if edition>=18:
        portrait = json.JSONDecoder().raw_decode((root/'src/facial-landmarks.js').read_text().split('HINAKO_STUDIO_LANDMARKS=')[1])[0]
        start = final.copy()
        displacement = fair_skin(start,normals_in,tri,points,portrait)
        label = '16  Cheek and alar transitions'
        key = obj.shape_key_add(name=label,from_mix=False)
        key.data.foreach_set('co',blender_coord(points+displacement).ravel())
        key.value=1.
        bpy.context.view_layer.update()
        obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices.foreach_get('co',coords.ravel())
        final = coords[:,[0,2,1]]*[1,1,-1]
        assert np.max(abs(final-start-displacement))<5.e-7
        assert np.array_equal(final,final[first][index.ravel()])
        assert np.array_equal(start[protected],final[protected])
        inverted = int(np.count_nonzero(np.sum(areas(final)*areas(points),axis=1)<0))
        assert not inverted, (m['name'],inverted)
        layers[label] = final-start
        start = final.copy()
        displacement = eyelid_relief(start,tri,points,portrait)
        label = '17  Orbicularis and tarsal folds'
        key = obj.shape_key_add(name=label,from_mix=False)
        key.data.foreach_set('co',blender_coord(points+displacement).ravel())
        key.value=1.
        bpy.context.view_layer.update()
        obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices.foreach_get('co',coords.ravel())
        final = coords[:,[0,2,1]]*[1,1,-1]
        assert np.max(abs(final-start-displacement))<5.e-7
        assert np.array_equal(final,final[first][index.ravel()])
        assert np.array_equal(start[protected],final[protected])
        inverted = int(np.count_nonzero(np.sum(areas(final)*areas(points),axis=1)<0))
        assert not inverted, (m['name'],inverted)
        layers[label] = final-start
        sys.path.insert(0,str(root/'scripts'))
        from profile_v18 import layers_for, finish
        from sculta_v18 import load_forms, layers as sculta_layers
        source = final.copy()
        radius = max(fit['skinHeight'],fit['blendHeight'])
        protected = (distance<=radius)|(points[:,1]>=.828)
        study_stats = {}
        def study_layers():
            yield from layers_for(art/'hinako-v18-fit.npz',source,normals_in,tri,distance)
            # Use the actual Blender-evaluated coordinates after the first
            # three layers, including their float32 interpolation.
            yield '21  Submental arc and buccal volume',finish(final,tri,distance,1.25,1.15)
            yield from sculta_layers(load_forms(),final,tri,distance)
        for label,displacement in study_layers():
            start = final.copy()
            key = obj.shape_key_add(name=label,from_mix=False)
            key.data.foreach_set('co',blender_coord(points+displacement).ravel())
            key.value=1.
            bpy.context.view_layer.update()
            obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices.foreach_get('co',coords.ravel())
            final = coords[:,[0,2,1]]*[1,1,-1]
            assert np.max(abs(final-start-displacement))<5.e-7
            assert np.array_equal(final,final[first][index.ravel()])
            assert np.array_equal(start[protected],final[protected])
            inverted = int(np.count_nonzero(np.sum(areas(final)*areas(points),axis=1)<0))
            assert not inverted, (m['name'],label,inverted)
            layers[label] = final-start
            length = np.linalg.norm(layers[label],axis=1)
            assert .0001<length.max()<.012
            study_stats[label] = dict(vertices=int((length>1e-7).sum()),peakMM=float(length.max()*1000))
        movement = np.linalg.norm(final-source,axis=1)
        assert np.all((distance-movement)[movement>0]>radius)
        delta = np.linalg.norm(final-points,axis=1)
        normals_in[:],normal_stats = portrait_normals(final,normals_in,tri,distance,fit)
    me.normals_split_custom_set_from_vertices(blender_coord(normals_in).tolist())
    base[:] = final
    doc['accessors'][att['POSITION']].update(min=final.min(axis=0).tolist(),max=final.max(axis=0).tolist())
    m.setdefault('extras',{})['hinakoRefinementVersion']=face_version
    report.append(dict(mesh=m['name'],vertices=len(points),triangles=len(tri),shapeKeys=[k.name for k in me.shape_keys.key_blocks][1:],
                       moved=int((delta>1e-7).sum()),maxDelta=float(delta.max()),inverted=inverted,
                       protectedNeckAndCrown=int(protected.sum()),protectedMaxDelta=float(delta[protected].max())))
    if contour_stats: report[-1].update(jawContour=contour_stats)
    if edition>=18: report[-1].update(portraitNormals=normal_stats,meshy=study_stats)
    print(report[-1])
    obj.hide_render = 'Low' in m['name']
    obj.hide_set(obj.hide_render)
doc['asset']['generator']=f'Ricewind {face_version} / Blender evaluated shape keys'
doc['extras'][f'ricewindV{face_version}']={'baseSHA256':sha256(raw).hexdigest(),'layers':list(layers)}
if edition>=17:
    sheet_key = 'HINAKO_STUDIO_LANDMARKS=' if edition>=18 else 'HINAKO_PORTRAIT_LANDMARKS='
    portrait = json.JSONDecoder().raw_decode((root/'src/facial-landmarks.js').read_text().split(sheet_key)[1])[0]
import runpy
transfer = runpy.run_path(str(root/'scripts/skin-v13.py'))['bake']
binary, skin_stats = transfer(root,doc,binary,read,portrait if edition>=17 else land,skin,face_version)
encoded = json.dumps(doc,separators=(',',':'),ensure_ascii=False).encode()
encoded += b' '*(-len(encoded)%4)
payload = struct.pack('<4s4I',b'glTF',2,28+len(encoded)+len(binary),len(encoded),0x4e4f534a)+encoded+struct.pack('<II',len(binary),0x004e4942)+binary
out = src/f'hinako-head-v{face_version}.glb'
if '--assemble' in sys.argv and out.exists():
    assert out.read_bytes()==payload, 'Rebuild hair and static GLB after sculpt changes'
else:
    out.write_bytes(payload)
(evidence/'sculpt.json').write_text(json.dumps(dict(blender=bpy.app.version_string,base=sha256(raw).hexdigest(),
    output=sha256(payload).hexdigest(),lod=report,skin=skin_stats),indent=2)+'\n')

# Put the neutral evaluated head, the editable canonical shape-key studies, and
# the camera rig into separate collections. They intentionally use different
# origins. Never render two LODs or the neutral head and the study together.
assembled = '--assemble' in sys.argv
if assembled:
    snapshot = art/f'hinako-head-modules-v{edition}.glb'
    manifest = json.loads(snapshot.with_suffix('.json').read_text())
    assert manifest['passed'] and manifest['sha256']==sha256(snapshot.read_bytes()).hexdigest()
    assert all(sha256((root/p).read_bytes()).hexdigest()==h for p,h in manifest['sourceHashes'].items())
    prev = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(snapshot),import_pack_images=True)
    assembly = bpy.data.collections.new('01 • Hinako   |   assembled')
    scene.collection.children.link(assembly)
    new = set(bpy.data.objects)-prev
    for obj in new:
        for col in list(obj.users_collection): col.objects.unlink(obj)
        assembly.objects.link(obj)
    assert len([o for o in new if o.type=='MESH'])==len(manifest['modules'])
    study.hide_render=True
    study.hide_viewport=True
    scene['Assembly SHA256']=manifest['sha256']
    # Give Cycles a real clear coat with separate light reflections. The
    # in-engine cornea is a custom shader and cannot be stored in glTF.
    for mat in bpy.data.materials:
        if not mat.node_tree: continue
        shader=next((n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
        if shader is None:continue
        def set_socket(key,value):
            if key in shader.inputs and not shader.inputs[key].is_linked:
                shader.inputs[key].default_value=value
        if '角膜' in mat.name:
            set_socket('Alpha',1)
            set_socket('Base Color',(1,1,1,1))
            set_socket('Transmission Weight',1.)
            set_socket('Roughness',.08)
            set_socket('IOR',1.08)
            set_socket('Coat Weight',.33)
        if '头颈' in mat.name or mat==skin:
            set_socket('Subsurface Weight',.11)
            set_socket('Subsurface Scale',.0012)
            set_socket('Subsurface Radius',(1.,.48,.29))
            set_socket('Specular IOR Level',.29)
        if '棕发' in mat.name:
            set_socket('Anisotropic',.48)
            set_socket('Roughness',.54)
            set_socket('Sheen Weight',.11)
    selected=next(o for o in new if o.name=='Skin_And_Neck')
    centre=Vector((0,-.035,.118))
else:
    selected=sculpts[0]
    centre=Vector((0,-.018,.799))
studio=bpy.data.collections.new('03 • Portrait lighting')
scene.collection.children.link(studio)
def aim(o,offset):
    o.location=centre+Vector(offset)
    o.rotation_euler=(centre-o.location).to_track_quat('-Z','Y').to_euler()
def light(name,offset,watts,size,tint):
    lamp=bpy.data.lights.new(name,type='AREA')
    lamp.energy=watts
    lamp.shape='DISK'
    lamp.size=size
    lamp.color=tint
    obj=bpy.data.objects.new(name,lamp)
    studio.objects.link(obj)
    aim(obj,offset)
light('Window',(-.40,-.53,.34),8.0,.44,(1.,.91,.83))
light('Sky bounce',(.43,-.32,.05),3.6,.46,(.86,.90,1.))
light('Sunset rim',(.14,.32,.34),9.,.28,(1.,.84,.70))
cam=bpy.data.cameras.new('Portrait 85 mm')
cam.lens=85
cam.clip_start=.01
cam.clip_end=20.
camera=bpy.data.objects.new('Portrait 85 mm',cam)
studio.objects.link(camera)
aim(camera,(.110,-.627,.010))
scene.camera=camera
scene.cycles.use_denoising=True
scene.cycles.max_bounces=6
scene.cycles.transparent_max_bounces=16
scene.render.image_settings.file_format='PNG'
scene.render.filepath='//portrait.png'
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
scene['Study']='Hide collection 01, enable collection 02 and frame a single LOD to edit the design keys. The corrective keys preserve thin triangles.'
for obj in scene.objects:obj.select_set(False)
selected.select_set(True)
bpy.context.view_layer.objects.active=selected
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type!='VIEW_3D': continue
        space=area.spaces.active
        space.clip_start=.002
        space.clip_end=30
        space.overlay.show_overlays=False
        space.shading.type='SOLID'
        space.shading.color_type='TEXTURE'
        space.region_3d.view_distance=.40
        space.region_3d.view_location=centre
        space.region_3d.view_rotation=Quaternion((1,0,0),1.57079633)
        space.region_3d.view_perspective='ORTHO'
bpy.ops.outliner.orphans_purge(do_recursive=True)
if assembled:
    import runpy
    runpy.run_path(str(root/'scripts/finish-v13-studio.py'))
    runpy.run_path(str(root/f'scripts/groom-v{groom_version}.py'))
    if groom_version==14:
        runpy.run_path(str(root/'scripts/finish-v14-studio.py'))
# The glTF importer already packed every image. Do not try to re-read
# unnamed embedded images from the project directory.
for im in bpy.data.images:
    if im.packed_file:
        extension='.jpg' if im.packed_file.data[:2]==bytes([255,216]) else '.png'
        filename=im.name+extension
        im.filepath_raw='//textures/'+filename
        for packed in im.packed_files: packed.filepath=im.filepath
bpy.context.preferences.filepaths.save_version=0
target=art/(f'hinako-v{edition}.blend' if assembled else f'hinako-sculpt-v{face_version}.blend')
if assembled or '--study' in sys.argv:
    bpy.ops.wm.save_as_mainfile(filepath=str(target),compress=True)
