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
edition = 16 if '--v16' in sys.argv else 15 if '--v15' in sys.argv else 14 if '--v14' in sys.argv else 13
face_version = 16 if edition >= 16 else 13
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
    return layers

def blender_coord(xyz):
    return (xyz[:,[0,2,1]]*[1,-1,1]).astype(np.float32)
def normals(p,norm):
    # Transform the authored split normals by the inverse transpose of the
    # brush Jacobian. This retains the original weighted mouth-corner normals.
    def field(q): return q+sum(sculpt(q).values())
    eps = 1e-5
    jac = np.stack([(field(p+axis)-field(p-axis))/(2*eps) for axis in np.eye(3)*eps],axis=2)
    assert np.min(np.linalg.det(jac))>.28, 'folding deformation field'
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
    return result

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
    normals_in[delta>0] = surface_normals[delta>0]
    me.normals_split_custom_set_from_vertices(blender_coord(normals_in).tolist())
    base[:] = final
    doc['accessors'][att['POSITION']].update(min=final.min(axis=0).tolist(),max=final.max(axis=0).tolist())
    m.setdefault('extras',{})['hinakoRefinementVersion']=face_version
    report.append(dict(mesh=m['name'],vertices=len(points),triangles=len(tri),shapeKeys=[k.name for k in me.shape_keys.key_blocks][1:],
                       moved=int((delta>1e-7).sum()),maxDelta=float(delta.max()),inverted=inverted,
                       protectedNeckAndCrown=int(protected.sum()),protectedMaxDelta=float(delta[protected].max())))
    print(report[-1])
    obj.hide_render = 'Low' in m['name']
    obj.hide_set(obj.hide_render)
doc['asset']['generator']=f'Ricewind {face_version} / Blender evaluated shape keys'
doc['extras'][f'ricewindV{face_version}']={'baseSHA256':sha256(raw).hexdigest(),'layers':list(layers)}
import runpy
transfer = runpy.run_path(str(root/'scripts/skin-v13.py'))['bake']
binary, skin_stats = transfer(root,doc,binary,read,land,skin,face_version)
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
scene['Study']='Hide collection 01, enable collection 02 and frame a single LOD to edit the design keys. The last key protects thin triangles.'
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
