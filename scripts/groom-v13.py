"""Comb controls and tapered Cycles flyaways taken from the actual game strips.

Use the exported topology and its UV rows instead of hard-coded vertex IDs.
The two corrective keys per panel are left at zero in the released file.
"""
import bpy
import numpy as np
from math import pi
from mathutils import Vector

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
polish()
