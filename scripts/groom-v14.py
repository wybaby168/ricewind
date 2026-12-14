"""V14 Blender groom. Bake the centre lines for both game LODs and retain the
editable detail curves and expression controls in the studio scene.
"""
import bpy
import json
import numpy as np
import sys
from math import pi, sin, cos, acos, exp
from pathlib import Path

def fringe():
    # Coordinates in millimetres, Y-up, in the fitted bob's local frame.
    # Followers share the trunk of each lock but separate below the brow.
    # The first number is a half-width. Narrow paths are loose detail hairs.
    return [
        (17, (10,945,28),(-25,939,53),(-61,910,65),(-86,872,54),(-99,841,32),(-104,813,4)),
        (16, (10,943,36),(-23,932,67),(-55,903,83),(-81,863,70),(-92,835,45),(-101,816,11)),
        (10.5, (9,940,43),(-17,928,76),(-49,893,91),(-71,849,83),(-79,806,64),(-82,778,41),(-80,756,33)),
        (9.5, (9,938,48),(-14,926,80),(-39,898,98),(-63,857,95),(-72,815,80),(-76,783,65),(-75,753,56)),
        (10, (9,936,53),(-9,920,85),(-33,892,101),(-55,852,102),(-65,816,93),(-73,788,75)),
        (11, (8,935,56),(-6,917,87),(-26,890,104),(-44,851,111),(-56,821,103),(-66,803,91)),
        (10, (8,933,59),(-5,913,92),(-18,881,111),(-29,851,117),(-43,826,112),(-55,808,104)),
        (7, (8,931,61),(1,916,90),(-9,887,111),(-21,858,119),(-32,831,119),(-45,810,111)),
        (7, (8,930,61),(4,915,91),(-2,888,111),(-8,854,121),(-14,826,121),(-19,812,118),(-26,803,115)),
        (5, (8,930,62),(7,916,90),(4,888,112),(0,850,122),(-3,827,122),(-7,813,119),(-16,803,117)),
        (3.8, (8,930,61),(9,915,91),(10,884,113),(10,851,122),(8,822,122),(3,810,119),(-5,801,116)),
        (3.7, (8,930,62),(12,914,92),(15,883,113),(16,850,121),(14,823,120),(10,810,118),(3,800,115)),
        (1.9, (8,930,61),(12,915,93),(17,887,113),(19,851,120),(18,824,119),(13,810,118),(8,800,116)),
        (8,(8,931,62),(17,913,90),(30,882,109),(41,846,111),(51,818,104),(65,789,91)),
        (8.6,(8,934,56),(23,910,90),(39,881,103),(53,851,103),(64,818,91),(75,789,72),(79,762,46)),
        (8, (8,937,49),(26,914,81),(44,887,95),(60,854,96),(71,821,80),(80,791,54),(82,766,34),(79,747,27)),
        (8,(8,938,47),(29,914,81),(46,889,93),(59,863,96),(67,838,84),(76,817,68),(84,798,42),(85,779,30),(83,762,24)),
        (8, (8,938,47),(30,915,81),(49,890,90),(65,859,84),(75,830,66),(84,812,51),(91,805,38)),
        (11,(8,939,45),(32,919,80),(52,891,87),(69,863,77),(80,834,56),(88,818,39),(98,812,19)),
        (12,(8,939,43),(29,920,75),(54,892,83),(71,857,65),(84,833,44),(95,815,14)),
        (14,(9,944,32),(39,926,61),(65,896,66),(78,864,53),(90,839,33),(101,818,4)),
        (16,(9,946,26),(42,930,54),(72,900,53),(90,864,35),(101,834,7),(104,814,-20)),
        # Independent curved wisps crossing the margins of larger locks.
        (1.3,(9,942,41),(-19,932,74),(-51,897,93),(-75,851,83),(-82,805,62),(-87,770,46),(-86,751,43),(-81,737,48)),
        (1.4,(8,937,50),(24,915,87),(47,887,98),(65,850,92),(74,820,78),(80,794,54),(82,771,36),(78,752,31)),
        (2.2,(8,937,52),(24,915,89),(40,885,100),(54,854,101),(67,814,88),(73,791,72),(74,770,57)),
        (2.2,(8,940,47),(27,915,82),(48,888,95),(61,859,95),(76,820,75),(84,797,46),(85,783,28),(82,763,16),(79,750,18)),
        (1.6,(8,930,61),(5,915,91),(2,886,114),(-2,851,122),(-8,833,121),(-17,821,118),(-32,810,116)),
        (1.4,(8,931,62),(-1,914,91),(-15,887,114),(-27,853,117),(-44,831,118),(-59,812,104)),
        (1.7,(8,932,62),(12,919,89),(19,889,111),(27,857,117),(37,833,113),(49,820,104),(60,808,96)),
        (1.5,(8,930,62),(-1,913,91),(-14,881,114),(-26,854,117),(-39,831,115),(-52,817,107)),
        (1.6,(8,932,61),(10,914,92),(12,879,116),(18,849,121),(15,821,121),(6,806,117)),
        (1.1,(8,931,61),(-1,914,91),(-7,880,115),(-16,849,121),(-26,825,121),(-39,814,112)),
        (1.2,(8,931,61),(6,915,91),(2,882,114),(5,849,123),(1,821,122),(-10,803,116)),
        (1.3,(8,932,59),(17,913,90),(25,883,110),(36,848,114),(48,821,107),(59,803,97)),
        (1.8,(9,940,45),(-13,927,79),(-47,893,95),(-68,854,93),(-78,815,77),(-82,779,48),(-79,749,40),(-74,735,44)),
        (1.7,(8,937,50),(27,914,82),(49,885,92),(64,851,90),(73,821,81),(80,791,58),(81,759,36),(76,738,32))
    ]

def temples():
    # Place an underlayer behind the longer bangs. Each side sweeps back
    # across the temple, ending just above the ear rather than on the face.
    for s in (-1,1):
        yield (12,(s*35,906,87),(s*60,878,81),(s*78,846,64),(s*88,831,41),(s*97,816,18),(s*104,808,-9))
        yield (13.5,(s*58,898,71),(s*76,871,63),(s*88,846,43),(s*97,832,25),(s*104,819,2),(s*106,810,-18))
        yield (8.5,(s*42,903,89),(s*63,867,85),(s*72,839,73),(s*80,823,56),(s*88,812,35),(s*96,805,13))

def bob(part):
    # Radial guides originate at the part and follow the fitted Meshy shell.
    # The last arc curls beneath the ear, with a deeper tuck below the clasp.
    rear=part=='rear'
    sign=-1 if part=='side-left' else 1
    count=13 if rear else 9
    start,end=(2.17,2*pi-2.17) if rear else (1.16,2.17)
    def smooth(a,b,x):
        q=min(1,max(0,(x-a)/(b-a)))
        return q*q*(3-2*q)
    for i in range(count):
        phase=sin((i+sign*2)*2.4)
        angle=start+(end-start)*(i+.5+.10*phase)/count
        front=1-smooth(1.16,1.68,angle)
        height=695+phase*3-front+(9 if rear else 0)+1.4*cos(i*1.55+sign)
        points=[]
        for q in (0,.16,.35,.56,.78,.94,1.08,1.27,1.44,1.58,1.66,1+(831-height)/170):
            h=min(q,1)
            fall=max(q-1,0)*170
            theta=angle+(.08*phase-.28*front)*(1-smooth(.21,1.55,q))
            theta+=front*(.47 if sign>0 else .33)*smooth(.88,1.38,q)*(1-smooth(1.39,1.97,q))
            theta+=.050*phase*sin(q*3.5)
            beta=.54*cos(theta)+.106+.013*phase
            arc=acos(cos(theta)*sin(beta))
            w,r=sin(arc*h)/sin(arc),sin(arc*(1-h))/sin(arc)
            u,v,z=sign*sin(theta)*w,cos(beta)*r,cos(theta)*w+sin(beta)*r
            radius=1+.048*sin(.021*fall)-(.375+.022*phase)*smooth(36,144,fall)+.021*phase*sin(.048*fall)
            seam=9+4*z+.9*sin(19*z)
            x=seam*v*v+u*((107-5*smooth(.12,.79,z))*radius+1.)
            y=831+v*126-fall-3.1*v*v*exp(-((x-seam)/6)**2)
            points.append((x,y,-25+z*((145 if z>0 else 121)*radius+1.)))
        yield (18.9 if rear else 15.8,*points)

def shell_fit(x,y,z,part,shell):
    # Sample the smoothed asymmetric bob envelope. Decouple the wisps
    # below the eyebrows and preserve each part's rooted attachment.
    az=np.arctan2(x,z+25)*36/pi%72
    h=float(np.clip((y-685)/5,0,54.999))
    a,b=int(az),int(h)
    def row(k):
        return shell[k,a]*(1-az+a)+shell[k,(a+1)%72]*(az-a)
    target=row(b)*(1-h+b)+row(b+1)*(h-b)
    radius=np.hypot(x,z+25)
    base=802 if part=='fringe' else 684
    gate=np.clip((y-base)/32,0,1)*np.clip((940-y)/38,0,1)
    change=gate*np.clip(.20*(target-radius),-2.,2.4)
    ratio=1+change/max(1.,radius)
    return x*ratio,y,(z+25)*ratio-25

def bake_guides(destination):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene
    shell=None
    if '--fit-v18' in sys.argv:
        with np.load(Path(__file__).resolve().parents[1]/'art/hinako-v18-fit.npz',allow_pickle=False) as fit:
            shell=fit['bob']
    data={'scale':100000,'samples':33}
    data['undercoat']=len(fringe())
    for part in ['fringe','side-left','side-right','rear']:
        data[part]=records=[]
        for index,(width,*points) in enumerate(fringe()+list(temples()) if part=='fringe' else bob(part)):
            curve=bpy.data.curves.new(f'{part}.{index:02d}','CURVE')
            curve.dimensions='3D'
            curve.resolution_u=12
            spline=curve.splines.new('BEZIER')
            spline.bezier_points.add(len(points)-1)
            for p,(x,y,z) in zip(spline.bezier_points,points):
                if shell is not None:
                    x,y,z=shell_fit(x,y,z,part,shell)
                p.co=(x*.001,-z*.001,y*.001)
                p.handle_left_type=p.handle_right_type='AUTO'
            ob=bpy.data.objects.new(curve.name,curve)
            ob['half_width_mm']=width
            scene.collection.objects.link(ob)
            # Sample the Blender-evaluated Bézier centreline at equal arc
            # lengths, so close-set knots don't bunch up the texture.
            evaluated=ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
            mesh=evaluated.to_mesh()
            xy=np.asarray([v.co[:] for v in mesh.vertices])
            evaluated.to_mesh_clear()
            d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(xy,axis=0),axis=1))]
            s=np.linspace(0,d[-1],data['samples'])
            v=np.stack([np.interp(s,d,xy[:,i]) for i in (0,2,1)],axis=1)
            v[:,2]*=-1
            records.append([width,*np.round(v.ravel()*data['scale']).astype(int).tolist()])
    Path(destination).write_text(json.dumps(data,separators=(',',':')))
    if '--save-guides' in sys.argv:
        bpy.ops.wm.save_as_mainfile(filepath=sys.argv[sys.argv.index('--save-guides')+1],compress=True)

if '--bake-guides' in sys.argv:
    bake_guides(sys.argv[sys.argv.index('--bake-guides')+1])

def panels(mesh):
    parent=list(range(len(mesh.vertices)))
    def root(k):
        while parent[k]!=k:
            parent[k]=parent[parent[k]]
            k=parent[k]
        return k
    for edge in mesh.edges:
        a,b=edge.vertices
        parent[root(b)]=root(a)
    groups={}
    uv=np.zeros((len(parent),2))
    data=mesh.uv_layers.active.data
    for loop in mesh.loops:
        uv[loop.vertex_index]=data[loop.index].uv
    for i in range(len(parent)):
        groups.setdefault(root(i),[]).append(i)
    for indices in groups.values():
        patches={}
        for i in indices:
            patches.setdefault(round(uv[i,1],4),[]).append(i)
        if len(patches)<6: continue
        lines=[sorted(patches[key],key=lambda i:uv[i,0]) for key in sorted(patches,reverse=True)]
        if len({len(line) for line in lines})!=1:continue
        yield np.array(lines)

def polish():
    sc=bpy.context.scene
    if bpy.data.collections.get('04 • Fine strands'):return
    fine=bpy.data.collections.new('04 • Fine strands')
    sc.collection.children.link(fine)
    mats=[]
    for i,(name,tint) in enumerate([('Umber',(.019,.010,.008,1)),('Chestnut',(.043,.024,.017,1)),('Sunlight',(.072,.044,.027,1))]):
        mat=bpy.data.materials.new('Fine hair • '+name)
        mat.use_nodes=True
        shader=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
        shader.inputs['Base Color'].default_value=tint
        shader.inputs['Roughness'].default_value=.48
        shader.inputs['Specular IOR Level'].default_value=.28
        mats.append(mat)
    rng=np.random.default_rng(1310)
    for name in ('Hair_Fringe','Hair_SideLeft','Hair_SideRight','Hair_Rear'):
        ob=sc.objects[name]
        mesh=ob.data
        fringe=name=='Hair_Fringe'
        base=np.asarray([v.co[:] for v in mesh.vertices])
        attrib=mesh.attributes
        weights=np.array([v.value for v in attrib['_HINAKO_HAIR_TIP'].data])
        budget=np.array([v.value for v in attrib['_HINAKO_HAIR_MAX_DISPLACEMENT'].data])
        # A combined pose remains inside the maximum displacement baked in
        # the game. Do not displace the row anchored to the scalp.
        ob.shape_key_add(name='Basis | Game',from_mix=False)
        for label,axis in [('Sweep',(.47,-.07,.1)),('Lift',(.01,-.12,.37))]:
            shape=ob.shape_key_add(name=label,from_mix=False)
            delta=np.minimum(budget,.009*np.maximum(0,weights))
            shape.data.foreach_set('co',(base+np.outer(delta,axis)*.80).astype('f').ravel())
            shape.slider_min=-1.
            shape.value=0.
        curve=bpy.data.curves.new(name+' • wisps','CURVE')
        curve.dimensions='3D'
        curve.resolution_u=2
        curve.bevel_depth=.000048
        curve.bevel_resolution=0
        for mat in mats:curve.materials.append(mat)
        for lines in panels(mesh):
            strand=base[lines]
            w=weights[lines]
            if np.mean(w[0])>np.mean(w[-1]): strand=strand[::-1]
            n=len(lines)
            t=np.linspace(0,1,n)[:,None]
            outward=strand.mean(1)-[0,0,.105]
            outward[:,2]=np.maximum(0,outward[:,2])*.83
            outward/=np.maximum(np.linalg.norm(outward,axis=1,keepdims=True),1e-6)
            for j in range(5 if fringe else 3):
                # Interpolate longitudinally down one strip, bow out very
                # slightly and taper individual hair tips to a point.
                u=rng.uniform(.018,.982)*(strand.shape[1]-1)
                k=int(u)
                path=(1-(u-k))*strand[:,k]+(u-k)*strand[:,k+1]
                loft=rng.uniform(.00035,.0026)
                feather=np.sin(t*pi)*loft+np.sin(2*pi*t)*loft*.21
                path+=outward*feather
                path+=t**4*rng.uniform(-.0018,.0018,(1,3))
                path[-1]+=(path[-1]-path[-2])*rng.uniform(-.25,.36)
                radii=(.43+.62*np.sin(np.power(t,.7)*pi))*(1-t**6)*rng.uniform(.66,1.35)
                spline=curve.splines.new('NURBS')
                spline.points.add(n-1)
                spline.points.foreach_set('co',np.column_stack((path,np.ones(n))).astype('f').ravel())
                spline.points.foreach_set('radius',radii.astype('f').ravel())
                spline.order_u=3
                spline.use_endpoint_u=True
                spline.material_index=int(rng.choice([0,1,2],p=[.51,.36,.13]))
        assert len(curve.splines)>0,name
        filaments=bpy.data.objects.new(name+' • silhouette',curve)
        fine.objects.link(filaments)
        filaments['Purpose']='Cycles detail over the neutral WebGL groom. Hide collection 04 when reshaping or animating the underlying panels.'
        print('Editable guide hairs',name,len(curve.splines))
if '--bake-guides' not in sys.argv:
    polish()
