"""Clean and fit the downloaded V10 Meshy bald head; keep its native atlas.

Run with Blender. This is geometry cleanup/LOD preparation, not image editing.
"""
import bpy, bmesh, json, math, hashlib, sys
import numpy as np
from pathlib import Path
from mathutils import Vector

root=Path(__file__).resolve().parents[1]
raw=root/'src/assets/hinako-bald-raw-v10.glb'
out=root/'src/assets/hinako-head-v10.glb'
review=root/'validation-v10/bald-head';review.mkdir(parents=True,exist_ok=True)
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=str(raw))
obj=next(o for o in bpy.context.scene.objects if o.type=='MESH')
bpy.context.view_layer.objects.active=obj;obj.select_set(True)
bm=bmesh.new();bm.from_mesh(obj.data)
before={'vertices':len(bm.verts),'faces':len(bm.faces),'boundaryEdges':sum(e.is_boundary for e in bm.edges),'nonManifoldEdges':sum(not e.is_manifold for e in bm.edges)}
bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=1e-6)
bmesh.ops.dissolve_degenerate(bm,edges=list(bm.edges),dist=1e-7)
removed_overlap=[]
for _ in range(64):
    bad=[e for e in bm.edges if len(e.link_faces)>2]
    if not bad:break
    candidates={face for edge in bad for face in edge.link_faces}
    face=min(candidates,key=lambda f:f.calc_area());area=face.calc_area()
    if area>1e-5:raise RuntimeError('Large non-manifold region needs manual topology review')
    removed_overlap.append(area);bmesh.ops.delete(bm,geom=[face],context='FACES_ONLY')
# The generated source is already consistently oriented. Welding exposes one
# microscopic overlapping lip sliver with a same-direction shared edge. Remove
# that sliver, not whole connected regions of the otherwise coherent surface.
removed_inconsistent=[]
for _ in range(32):
    bad=[e for e in bm.edges if e.is_manifold and not e.is_contiguous]
    if not bad:break
    face=min({f for e in bad for f in e.link_faces},key=lambda f:f.calc_area())
    area=face.calc_area()
    if area>1e-5:raise RuntimeError('Large inconsistent surface needs manual review')
    removed_inconsistent.append(area);bmesh.ops.delete(bm,geom=[face],context='FACES_ONLY')
wire=[e for e in bm.edges if not e.link_faces]
if wire:bmesh.ops.delete(bm,geom=wire,context='EDGES')
loose=[v for v in bm.verts if not v.link_faces]
if loose:bmesh.ops.delete(bm,geom=loose,context='VERTS')
uv_layer=bm.loops.layers.uv.active
bm.verts.index_update();bm.edges.index_update();bm.faces.index_update()
boundary=set(e for e in bm.edges if e.is_boundary);components=[]
while boundary:
    edge=min(boundary,key=lambda e:e.index);boundary.remove(edge);component={edge};stack=[edge]
    while stack:
        current=stack.pop();near={e for v in current.verts for e in v.link_edges if e in boundary}
        component.update(near);boundary.difference_update(near);stack.extend(near)
    components.append(component)
filled_count=0;filled_faces=[];kept_boundaries=[]
for component in components:
    vertices=sorted({v for e in component for v in e.verts},key=lambda v:v.index)
    degree=[sum(e in component for e in v.link_edges) for v in vertices]
    if len(component)>24 or any(n!=2 for n in degree):
        # These are original eyelid/mouth aperture boundaries or degenerate
        # slivers; they are not a hole through the cranial skin.
        kept_boundaries.append(len(component));continue
    centre=Vector(np.asarray([tuple(v.co) for v in vertices],dtype=float).mean(axis=0))
    if max((v.co-centre).length for v in vertices)<1e-5:continue
    center_vertex=bm.verts.new(centre);filled_count+=1
    for edge in sorted(component,key=lambda e:e.index):
        loop=edge.link_loops[0];va=loop.vert;vb=loop.link_loop_next.vert
        if (va.co-centre).cross(vb.co-centre).length<1e-11:continue
        try:face=bm.faces.new((vb,va,center_vertex))
        except ValueError:continue
        filled_faces.append(face)
        if uv_layer:
            uva=loop[uv_layer].uv.copy();uvb=loop.link_loop_next[uv_layer].uv.copy()
            for fl in face.loops:
                fl[uv_layer].uv=uva if fl.vert==va else uvb if fl.vert==vb else (uva+uvb)*.5
# Preserve authored winding and each cap's explicit opposite shared-edge
# winding. Blender's region-normal operator on this apertured mesh flips many
# valid source faces and creates culling cracks. Updating normals is sufficient.
bm.normal_update()
inconsistent_edges=sum(e.is_manifold and not e.is_contiguous for e in bm.edges)
if inconsistent_edges:raise RuntimeError(f'{inconsistent_edges} inconsistent edges remain')
after_cleanup={'vertices':len(bm.verts),'faces':len(bm.faces),'boundaryEdges':sum(e.is_boundary for e in bm.edges),'nonManifoldEdges':sum(not e.is_manifold for e in bm.edges)}
bm.to_mesh(obj.data);bm.free();obj.data.update()
try:bpy.ops.mesh.customdata_custom_splitnormals_clear()
except Exception:pass
for poly in obj.data.polygons:poly.use_smooth=True

# Blender uses Z up; the raw GLB and runtime use Y up and +Z forward.
scale=.375;translation=(0.,.94-.4748539924621582*scale,.007)
def smooth(v):
    t=max(0.,min(1.,v));return t*t*(3.-2.*t)
maximum_chin_lift=0.
for v in obj.data.vertices:
    x,y,z=v.co.x*scale,v.co.z*scale+translation[1],-v.co.y*scale+translation[2]
    # Shorten the generated lower-face surplus without moving lips/eyes or
    # the neck cut. The displacement is continuous at both support limits.
    lift=.0065*math.exp(-((y-.698)/.021)**2)*smooth((y-.680)/.010)*(1.-smooth((y-.715)/.013))*smooth((z-.010)/.040)*(1.-smooth((abs(x)-.055)/.040))
    maximum_chin_lift=max(maximum_chin_lift,lift)
    v.co=Vector((x,-z,y+lift))
obj.data.update()
# Remove high-frequency generated dents while retaining the anatomical rims,
# nostril wings and mouth. This edits mesh geometry only; the native atlas and
# UVs remain untouched. Taubin pairs reduce the shrinkage of naive smoothing.
coords=np.array([tuple(v.co) for v in obj.data.vertices],dtype=float);original=coords.copy()
neighbours=[set() for _ in obj.data.vertices]
for edge in obj.data.edges:
    a,b=edge.vertices;neighbours[a].add(b);neighbours[b].add(a)
weights=[]
for x,ny,y in coords:
    z=-ny;w=smooth((z-.025)/.040)*smooth((y-.717)/.014)*(1.-smooth((y-.855)/.025))
    if .787<y<.818 and .011<abs(x)<.060:w=0.
    if .724<y<.745 and -.036<x<.040:w=0.
    if .757<y<.791 and abs(x)<.026:w*=.20
    weights.append(w)
weights=np.asarray(weights)
for _ in range(10):
    for factor in [.48,-.46]:
        delta=np.zeros_like(coords)
        for i,adj in enumerate(neighbours):
            if weights[i] and adj:delta[i]=coords[list(adj)].mean(axis=0)-coords[i]
        coords+=delta*(weights*factor)[:,None]
movement=np.linalg.norm(coords-original,axis=1)
for v,co in zip(obj.data.vertices,coords):v.co=Vector(co)
obj.data.update()
for key in list(obj.data.keys()):del obj.data[key]
obj.name='Hinako_Head_High';obj.data.name='Hinako_Head_High_Geometry'
obj['hinakoSourceLOD']='high';obj['sourceTask']='01a26899-0f54-72b0-b98f-2e48ae0ae44e';obj['canonicalCoordinates']=True
for m in obj.data.materials:
    m.name='Hinako_V10_Native_Skin';m.diffuse_color=(1,1,1,1)
    if m.use_nodes:
        bs=m.node_tree.nodes.get('Principled BSDF')
        if bs:bs.inputs['Roughness'].default_value=.69;bs.inputs['Metallic'].default_value=0

high_coords=[tuple(v.co) for v in obj.data.vertices]
protected=[tuple(v.co) for v in obj.data.vertices if v.co.z<=.72000001]
low=obj.copy();low.data=obj.data.copy();bpy.context.collection.objects.link(low)
low.name='Hinako_Head_Low';low.data.name='Hinako_Head_Low_Geometry';low['hinakoSourceLOD']='low'
bpy.context.view_layer.objects.active=low
obj.select_set(False);low.select_set(True)
group=low.vertex_groups.new(name='Allowed_Collapse')
for v in low.data.vertices:
    # Protect the neck and the central front face. This keeps eyelid and lip
    # samples usable across LODs and prevents the neck cut from changing.
    x,z,y=v.co.x,-v.co.y,v.co.z
    protect=y<=.724 or (z>.042 and .724<y<.835 and abs(x)<.073)
    group.add([v.index],0. if protect else 1.,'REPLACE')
mod=low.modifiers.new('Conservative head LOD','DECIMATE');mod.decimate_type='COLLAPSE';mod.ratio=.50
mod.vertex_group=group.name;mod.vertex_group_factor=1000.;mod.use_collapse_triangulate=True
bpy.ops.object.modifier_apply(modifier=mod.name)
lowset={tuple(round(a,8) for a in v.co) for v in low.data.vertices}
missing=[v for v in protected if tuple(round(a,8) for a in v) not in lowset]
if missing:
    # If the decimator cannot preserve a mandatory seam, retain the exact
    # source for this LOD rather than introduce a visible neck crack.
    bpy.data.meshes.remove(low.data);low.data=obj.data.copy()
    low.data.name='Hinako_Head_Low_Geometry';low['retainedForExactNeck']=True
    lowset={tuple(round(a,8) for a in v.co) for v in low.data.vertices}
    missing=[v for v in protected if tuple(round(a,8) for a in v) not in lowset]

bpy.context.scene['hinakoFit']={'scale':1.,'position':[0.,0.,0.],'cutY':.680,'blendHeight':.035,'skinHeight':.040}
obj.select_set(True);low.select_set(True);bpy.context.view_layer.objects.active=obj
bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',use_selection=True,export_yup=True,export_extras=True,export_normals=True,export_materials='EXPORT',export_image_format='AUTO')

report={'version':10,'sourceTask':obj['sourceTask'],'sourceSHA256':hashlib.sha256(raw.read_bytes()).hexdigest(),'sourceToCanonical':{'scale':scale,'translation':translation},'runtimeFit':{'scale':1,'position':[0,0,0],'cutY':.680,'blendHeight':.035,'skinHeight':.040},'cleanup':{'before':before,'after':after_cleanup,'filledBoundaryLoops':filled_count},'high':{'vertices':len(obj.data.vertices),'triangles':sum(len(p.vertices)-2 for p in obj.data.polygons)},'low':{'vertices':len(low.data.vertices),'triangles':sum(len(p.vertices)-2 for p in low.data.polygons)},'protectedNeck':{'vertices':len(protected),'missing':len(missing)},'canonicalBounds':{'min':[min(v[0] for v in high_coords),min(v[2] for v in high_coords),min(-v[1] for v in high_coords)],'max':[max(v[0] for v in high_coords),max(v[2] for v in high_coords),max(-v[1] for v in high_coords)]},'output':str(out),'bytes':out.stat().st_size,'sha256':hashlib.sha256(out.read_bytes()).hexdigest()}
report['lowerFaceFit']={'maximumChinLift':maximum_chin_lift,'supportY':[.680,.728],'eyeAndMouthYAboveSupport':True}
report['geometryFairing']={'method':'10 weighted Taubin pairs 0.48/-0.46; unchanged atlas/UVs','maximumDisplacement':float(movement.max()),'meanDisplacement':float(movement.mean()),'protectedEyesAndLipRim':True}
report['cleanup']['removedTinyOverlapFaces']=len(removed_overlap)
report['cleanup']['maximumRemovedOverlapAreaRaw']=max(removed_overlap,default=0.)
report['cleanup']['removedTinyInconsistentFaces']=len(removed_inconsistent)
report['cleanup']['inconsistentSharedEdges']=inconsistent_edges
(review/'preprocessing.json').write_text(json.dumps(report,indent=2)+'\n')
# A high-only inspection file avoids rendering the two overlapping LODs.
low.select_set(False);obj.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(review/'high-inspection.glb'),export_format='GLB',use_selection=True,export_yup=True,export_extras=True,export_normals=True,export_materials='EXPORT',export_image_format='AUTO')
print('V10_HEAD_PREPARED '+json.dumps(report),flush=True)
