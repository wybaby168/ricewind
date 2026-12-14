"""Make an optional, editable, side by side study of the four Meshy sources.

blender -b --factory-startup --python-exit-code 1 -P scripts/parts-v18.py -- SOURCE_DIR

The anatomical masks are open reference surfaces. This local file is never
used as runtime geometry. The production fit uses the original dense scans.
"""
from pathlib import Path
from hashlib import file_digest
import json, runpy, sys
import bpy
import numpy as np
from mathutils import Quaternion, Vector

src=Path(sys.argv[sys.argv.index('--')+1]).resolve()
root=Path(__file__).resolve().parents[1]
load=runpy.run_path(str(root/'scripts/sample-v18-meshy.py'))['load']
report=json.loads((root/'art/hinako-v18-meshy.json').read_text())['parts']
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.unit_settings.system='METRIC'
scene.render.engine='BLENDER_WORKBENCH'
scene.display.shading.light='STUDIO'
scene.display.shading.color_type='OBJECT'
scene.display.shading.show_cavity=True
scene.display.shading.cavity_type='WORLD'
scene.display.shading.curvature_ridge_factor=.7
scene.display.shading.curvature_valley_factor=.65
scene.display.shading.show_specular_highlight=True
scene.world=bpy.data.worlds.new('Gallery grey')
scene.world.color=(.83,.82,.78)
scene.display.shading.background_type='WORLD'
scene.render.resolution_x=2000
scene.render.resolution_y=650
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'
scene.render.film_transparent=False
scene.render.filepath='//components.png'
scene.render.use_stamp=False
scene.render.use_stamp_filename=False
scene.render.use_stamp_date=False
scene.view_settings.view_transform='AgX'
bpy.context.preferences.filepaths.save_version=0

def simplify(name):
    path=src/(name+'.glb')
    with path.open('rb') as stream:
        assert file_digest(stream,'sha256').hexdigest()==report[name]['sha256']
    p,n,t=load(path)
    x,y,z=p.T
    if name=='face':
        keep=(z>.325)&(y>-.675)&(y<.455-.53*x*x)&(abs(x)<.467)
        pitch=.0029
    elif name=='ear':
        # Trace the pinna without the broad rectangle of temple or ponytail.
        heights=[-.48,-.43,-.36,-.23,-.13,-.04,.04,.13,.24,.33,.42,.47,.505]
        anterior=np.interp(y,heights,[-.08,-.16,-.18,-.17,-.14,-.071,-.055,-.003,.004,.022,.063,.116,.175])
        posterior=np.interp(y,heights,[-.01,.086,.235,.346,.405,.437,.457,.467,.455,.417,.351,.281,.201])
        keep=(x>anterior)&(x<posterior)&(y>heights[0])&(y<heights[-1])&(z>.467)
        pitch=.00275
    elif name=='design':
        # Retain the bangs, both sides and nape. Drop the inner facial mask.
        keep=(y>-.57)&((abs(x)>.535)|(y>.218-.54*x*x)|(z<.02))
        keep&=np.hypot(x,z)>.49-1.22*np.clip(y-.53,0,.50)
        pitch=.00525
    else:
        keep=y>-.657
        pitch=.006
    # Accumulate each occupied voxel once, then reuse it for all triangles.
    indices=np.flatnonzero(keep)
    code=np.floor((p[indices]+1.)/pitch).astype('i')
    key=code[:,0]*1024**2+code[:,1]*1024+code[:,2]
    _,inv=np.unique(key,return_inverse=True)
    lookup=np.full(len(p),-1,dtype='i')
    lookup[indices]=inv
    count=np.bincount(inv)
    vertices=np.stack([np.bincount(inv,weights=c)/count for c in p[indices].T],1)
    faces=[]
    for start in range(0,len(t),500000):
        f=lookup[t[start:start+500000]]
        a,b,c=f.T
        faces.append(f[(f.min(1)>=0)&(a!=b)&(b!=c)&(c!=a)])
    f=np.concatenate(faces)
    k=np.sort(f.astype('int64'),axis=1)
    _,ids=np.unique((k[:,0]*len(vertices)+k[:,1])*len(vertices)+k[:,2],return_index=True)
    # Keep the principal connected surface. The voxel merge can leave
    # small islands when a high-poly fold crosses a clipping plane.
    f=f[ids]
    owner=np.arange(len(vertices),dtype='i')
    for _ in range(48):
        lo,mid,hi=np.sort(owner[f],axis=1).T
        if (lo==hi).all():
            break
        np.minimum.at(owner,hi,lo)
        np.minimum.at(owner,mid,lo)
        owner=owner[owner]
    group=owner[f[:,0]]
    f=f[group==np.bincount(group).argmax()]
    used,indices=np.unique(f.ravel(),return_inverse=True)
    pts=vertices[used][:,[0,2,1]]*[1,-1,1]
    # Each crop occupies its own equal-width inspection frame.
    pts-=.5*(pts.max(0)+pts.min(0))
    pts*=.22/np.max(np.ptp(pts,axis=0))
    return pts,indices.reshape(-1,3)

for index,(name,label) in enumerate([('anatomy','01  Head and neck'),('face','02  Malar and jaw study'),('ear','03  Auricle'),('design','04  Bob envelope')]):
    points,triangles=simplify(name)
    me=bpy.data.meshes.new(label)
    me.from_pydata(points.tolist(),[],triangles.tolist())
    me.validate()
    me.update()
    me.polygons.foreach_set('use_smooth',np.ones(len(me.polygons),dtype=bool))
    ob=bpy.data.objects.new(label,me)
    scene.collection.objects.link(ob)
    ob.location=((index-1.5)*.267,0,0)
    ob.rotation_euler[2]=[-.40,-.25,-.12,-2.22][index]
    ob.color=(.74,.61,.53,1) if name!='design' else (.46,.35,.29,1)
    ob['Source GLB']=name+'.glb'
    ob['Source SHA256']=report[name]['sha256']
    ob['Source triangles']=report[name]['triangles']
    ob['Purpose']='Open surface study, scaled to its inspection frame'
    print(label,len(me.vertices),len(me.polygons),flush=True)
    if name=='face':
        bpy.context.view_layer.objects.active=ob
        ob.select_set(True)

data=bpy.data.cameras.new('Studies')
cam=bpy.data.objects.new('Studies',data)
scene.collection.objects.link(cam)
data.type='ORTHO'
data.ortho_scale=1.077
data.clip_start=.01
cam.location=(0,-1.5,0)
cam.rotation_euler=(np.pi/2,0,0)
scene.camera=cam
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            v=area.spaces.active
            v.clip_start=.001
            v.overlay.show_overlays=False
            v.region_3d.view_rotation=Quaternion((1,0,0),np.pi/2)
            v.region_3d.view_perspective='ORTHO'
            v.region_3d.view_distance=.90
            v.region_3d.view_location=Vector((0,0,0))
            v.shading.color_type='OBJECT'
            v.shading.show_cavity=True
dest=src/'hinako-components.blend'
bpy.ops.wm.save_as_mainfile(filepath=str(dest),compress=True)
bpy.ops.wm.open_mainfile(filepath=str(dest))
meshes=[o for o in bpy.context.scene.objects if o.type=='MESH']
assert len(meshes)==4
for obj in meshes:
    assert len(obj.data.polygons)>30000
    v=obj.data.vertices[0]
    start=v.co.copy()
    v.co.x+=.001
    assert (v.co-start).length>.0009
    v.co=start
print('Reopened and edited all four studies in memory.')
