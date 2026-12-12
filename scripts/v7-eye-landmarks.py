"""Read-only front-surface inspection of the actual retained Meshy head.

Produces a UV-colour orthographic projection and corresponding surface data for
manual anatomical landmark review. This does not change the production model.
"""
import argparse
import hashlib
import io
import json
import struct
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

parser = argparse.ArgumentParser()
parser.add_argument('--asset', required=True)
parser.add_argument('--out', required=True)
parser.add_argument('--report')
parser.add_argument('--bounds', nargs=4, type=float, default=[-.074, .074, .777, .828], metavar=('XMIN','XMAX','YMIN','YMAX'))
parser.add_argument('--size', nargs=2, type=int, default=[1920,662])
parser.add_argument('--projection-only', action='store_true')
args = parser.parse_args()
out = Path(args.out); out.mkdir(parents=True, exist_ok=True)
raw = Path(args.asset).read_bytes()
jlen = struct.unpack_from('<I', raw, 12)[0]
doc = json.loads(raw[20:20+jlen]); data = raw[28+jlen:]
types = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
widths = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
def accessor(index):
    a = doc['accessors'][index]; v = doc['bufferViews'][a['bufferView']]
    dtype = np.dtype(types[a['componentType']]); width = widths[a['type']]
    return np.ndarray((a['count'], width), dtype=dtype, buffer=data,
        offset=v.get('byteOffset', 0)+a.get('byteOffset', 0),
        strides=(v.get('byteStride', width*dtype.itemsize), dtype.itemsize)).copy()

primitive = doc['meshes'][0]['primitives'][0]
original = accessor(primitive['attributes']['POSITION'])
meta = doc['extras']['ricewind_head_extraction']
centre = np.array(meta['source_canonical_centre'])
scale = meta['source_canonical_scale']
pos = (original-centre)*scale
uv = accessor(primitive['attributes']['TEXCOORD_0'])
normals = accessor(primitive['attributes']['NORMAL'])
indices = accessor(primitive['indices']).reshape(-1, 3)
material = doc['materials'][primitive.get('material', 0)]
texture_id = material['pbrMetallicRoughness']['baseColorTexture']['index']
im = doc['images'][doc['textures'][texture_id]['source']]
view = doc['bufferViews'][im['bufferView']]; start = view.get('byteOffset', 0)
colour = np.asarray(Image.open(io.BytesIO(data[start:start+view['byteLength']])).convert('RGB'))

# Canonical dimensions, not pixels guessed from a beauty render.
xmin, xmax, ymin, ymax = args.bounds
width, height = args.size
screen = np.column_stack(((pos[:, 0]-xmin)/(xmax-xmin)*(width-1),
    (ymax-pos[:, 1])/(ymax-ymin)*(height-1)))
zbuffer = np.full((height, width), -np.inf, dtype=np.float32)
uvbuffer = np.zeros((height, width, 2), dtype=np.float32)
nbuffer = np.zeros((height, width, 3), dtype=np.float32)
tbuffer = np.full((height, width), -1, dtype=np.int32)
tri_bounds = pos[indices]
eligible = np.flatnonzero((tri_bounds[:, :, 0].max(1) >= xmin) &
    (tri_bounds[:, :, 0].min(1) <= xmax) &
    (tri_bounds[:, :, 1].max(1) >= ymin) &
    (tri_bounds[:, :, 1].min(1) <= ymax) &
    (tri_bounds[:, :, 2].max(1) > .02))
for tid in eligible:
    ids = indices[tid]; s = screen[ids]
    lo = np.maximum(np.floor(s.min(0)).astype(int), (0, 0))
    hi = np.minimum(np.ceil(s.max(0)).astype(int), (width-1, height-1))
    if np.any(hi < lo): continue
    xx, yy = np.meshgrid(np.arange(lo[0], hi[0]+1), np.arange(lo[1], hi[1]+1))
    a, b, c = s
    det = (b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1])
    if abs(det) < 1e-10: continue
    wa = ((b[1]-c[1])*(xx-c[0])+(c[0]-b[0])*(yy-c[1]))/det
    wb = ((c[1]-a[1])*(xx-c[0])+(a[0]-c[0])*(yy-c[1]))/det
    wc = 1-wa-wb
    z = wa*pos[ids[0], 2]+wb*pos[ids[1], 2]+wc*pos[ids[2], 2]
    previous = zbuffer[lo[1]:hi[1]+1, lo[0]:hi[0]+1]
    mask = (wa >= -1e-7) & (wb >= -1e-7) & (wc >= -1e-7) & (z > previous)
    sy, sx = np.where(mask); ry, rx = sy+lo[1], sx+lo[0]
    weights = np.column_stack((wa[mask], wb[mask], wc[mask]))
    zbuffer[ry, rx] = z[mask]
    uvbuffer[ry, rx] = weights@uv[ids]
    nbuffer[ry, rx] = weights@normals[ids]
    tbuffer[ry, rx] = tid

tu = np.clip(uvbuffer[:, :, 0]*(colour.shape[1]-1), 0, colour.shape[1]-1)
tv = np.clip(uvbuffer[:, :, 1]*(colour.shape[0]-1), 0, colour.shape[0]-1)
u0 = np.floor(tu).astype(int); v0 = np.floor(tv).astype(int)
u1 = np.minimum(u0+1, colour.shape[1]-1); v1 = np.minimum(v0+1, colour.shape[0]-1)
fu, fv = (tu-u0)[:, :, None], (tv-v0)[:, :, None]
rgb = ((colour[v0, u0]*(1-fu)+colour[v0, u1]*fu)*(1-fv)+
    (colour[v1, u0]*(1-fu)+colour[v1, u1]*fu)*fv).astype(np.uint8)
rgb[tbuffer < 0] = (50, 50, 50)
image = Image.fromarray(rgb); image.save(out/'native-eye-surface-colour.png')
normal_rgb = ((nbuffer*.5+.5)*255).clip(0, 255).astype(np.uint8)
Image.fromarray(normal_rgb).save(out/'native-eye-surface-normals.png')
grid = image.copy(); draw = ImageDraw.Draw(grid)
for x in np.arange(np.ceil(xmin/.005)*.005, xmax, .005):
    px = round((x-xmin)/(xmax-xmin)*(width-1))
    draw.line((px, 0, px, height), fill=(80, 155, 195), width=1)
    draw.text((px+2, 4), f'{x:.3f}', fill=(0, 30, 70))
for y in np.arange(np.ceil(ymin/.005)*.005, ymax, .005):
    py = round((ymax-y)/(ymax-ymin)*(height-1))
    draw.line((0, py, width, py), fill=(80, 155, 195), width=1)
    draw.text((4, py+2), f'{y:.3f}', fill=(0, 30, 70))
grid.save(out/'native-eye-surface-grid.png')
np.savez_compressed(out/'native-eye-surface-data.npz', positions=pos, indices=indices,
    uv=uv, zbuffer=zbuffer, triangleBuffer=tbuffer, rgb=rgb, normals=nbuffer,
    bounds=np.array([xmin,xmax,ymin,ymax]), size=np.array([width,height]))
(out/'projection.json').write_text(json.dumps({'asset':str(Path(args.asset).resolve()),
    'canonicalCentre':centre.tolist(),'canonicalScale':scale,
    'xMin':xmin,'xMax':xmax,'yMin':ymin,'yMax':ymax,'width':width,'height':height,
    'method':'Orthographic +Z frontmost native mesh raster, original UV base-colour only; no generated eyes, no lighting',
    'note':'No production edits. Pixel coordinates can be converted exactly to canonical x/y; front z is interpolated from native triangles.',
    'eligibleTriangles':len(eligible)},indent=2)+'\n')
print(json.dumps({'out':str(out.resolve()),'eligibleTriangles':len(eligible),'images':3}))
if args.projection_only:
    raise SystemExit(0)

# Manually reviewed on the exact front-surface colour image above, with its normal
# map cross-check. These are native opening margins, not a symmetric ellipse.
# The texture is not high enough resolution to make sub-0.5 mm claims here.
pixel_landmarks = {
    'negativeX': {
        'anatomicalSide': 'right',
        'iris': [505, 322],
        'upper': [[292,307],[330,299],[370,284],[410,274],[450,272],
            [490,274],[530,280],[570,291],[610,311],[642,333],[664,364]],
        'lower': [[292,307],[330,321],[370,347],[410,367],[450,376],
            [490,379],[530,379],[570,376],[610,370],[642,368],[664,364]],
        'innerIndex': -1,
    },
    'positiveX': {
        'anatomicalSide': 'left',
        'iris': [1403, 313],
        'upper': [[1181,372],[1220,332],[1260,297],[1300,271],[1340,255],
            [1380,249],[1420,250],[1460,257],[1500,273],[1540,286],
            [1580,299],[1632,302]],
        'lower': [[1181,372],[1220,367],[1260,367],[1300,371],[1340,377],
            [1380,379],[1420,374],[1460,357],[1500,329],[1540,312],
            [1580,303],[1632,302]],
        'innerIndex': 0,
    },
}
def resolve_pixel(pixel):
    px, py = pixel; ix, iy = int(round(px)), int(round(py))
    x = xmin+px/(width-1)*(xmax-xmin)
    y = ymax-py/(height-1)*(ymax-ymin)
    tid = int(tbuffer[iy, ix]); ids = indices[tid]
    triangle = pos[ids]
    matrix = np.column_stack((triangle[0, :2]-triangle[2, :2],
        triangle[1, :2]-triangle[2, :2]))
    weights = np.linalg.solve(matrix, np.array([x, y])-triangle[2, :2])
    bary = np.array([weights[0], weights[1], 1-weights.sum()])
    point = bary@triangle
    point_uv = bary@uv[ids]
    return {'canonical':point.round(8).tolist(), 'pixel':pixel,
        'triangleIndex':tid, 'vertexIndices':ids.astype(int).tolist(),
        'barycentric':bary.round(7).tolist(), 'uv':point_uv.round(7).tolist()}
def in_polygon(points, polygon):
    x, y = points[:, 0], points[:, 1]
    inside = np.zeros(len(points), dtype=bool)
    for a, b in zip(polygon, np.roll(polygon, -1, axis=0)):
        inside ^= ((a[1] > y) != (b[1] > y)) & (x < (b[0]-a[0])*(y-a[1])/(b[1]-a[1]+1e-30)+a[0])
    return inside
annotated = image.copy(); adraw = ImageDraw.Draw(annotated)
eye_reports = {}
for name, definition in pixel_landmarks.items():
    upper = [resolve_pixel(p) for p in definition['upper']]
    lower = [resolve_pixel(p) for p in definition['lower']]
    iris = resolve_pixel(definition['iris'])
    inner = upper[definition['innerIndex']]
    outer = upper[0 if definition['innerIndex'] == -1 else -1]
    polygon = np.array([p['canonical'][:2] for p in upper+list(reversed(lower))[1:-1]])
    # A conservative selection guide, not a promise of anatomically separate mesh
    # topology. All source parts are still one continuous Meshy surface.
    centroids = tri_bounds.mean(1)
    covered = in_polygon(centroids[:, :2], polygon)
    candidate_ids = np.flatnonzero(covered & (centroids[:, 2] > .04))
    selected = []
    for tid in candidate_ids:
        p = centroids[tid]
        px = int(np.clip(round((p[0]-xmin)/(xmax-xmin)*(width-1)), 0, width-1))
        py = int(np.clip(round((ymax-p[1])/(ymax-ymin)*(height-1)), 0, height-1))
        if abs(float(zbuffer[py, px])-p[2]) < .0015:
            selected.append(int(tid))
    selected_vertices = np.unique(indices[selected]).astype(int)
    region = pos[selected_vertices]
    inner_xy = np.array(inner['canonical'][:2]); outer_xy = np.array(outer['canonical'][:2])
    curve_top = np.array([p['canonical'] for p in upper])
    curve_bottom = np.array([p['canonical'] for p in lower])
    eye_reports[name] = {
        'anatomicalSide':definition['anatomicalSide'],
        'screenSideInFrontView':'left' if name == 'negativeX' else 'right',
        'centreDefinition':'Apparent iris centre on existing UV texture; NOT a fitted globe rotation pivot',
        'centre':iris['canonical'], 'apparentIrisCentre':iris,
        'innerCorner':inner, 'outerCorner':outer,
        'cornerMidpointXY':((inner_xy+outer_xy)/2).round(8).tolist(),
        'upperLidOpeningCurve':upper, 'lowerLidOpeningCurve':lower,
        'curveOrder':'ascending canonical X',
        'openingWidthX':round(float(abs(inner_xy[0]-outer_xy[0])),8),
        'openingYRange':[round(float(curve_bottom[:,1].min()),8),round(float(curve_top[:,1].max()),8)],
        'eyeSurfaceExtractionGuide':{
            'polygonXY':polygon.round(8).tolist(),
            'requiresFrontmostSurfaceGate':True,
            'maxFrontDepthDeviation':.0015,
            'triangleCentroidCandidates':len(selected),
            'uniqueCandidateVertices':len(selected_vertices),
            'surfaceBounds':{'min':region.min(0).round(8).tolist(),'max':region.max(0).round(8).tolist()},
            'note':'Selection contains the existing painted sclera/iris surface only. Final clipping must interpolate boundary attributes. It does not identify a watertight independent eyeball.',
        },
        'suggestedNativeEyelidInfluence':{
            'upperSkinBandAboveOpening':.0055,
            'lowerSkinBandBelowOpening':.0025,
            'lateralFalloffPastCorners':.0015,
            'constraints':['Keep eye corners effectively pinned','Do not deform eyebrows or nasal bridge','Native neutral positions and UVs must remain bit-identical','Verify intermediate and fully closed blink in front and side views'],
            'status':'Starting envelope requiring rendered validation, not an approved deformation',
        },
        'uncertainty':{'openingMarginXYMetres':.0007,'irisCentreXYMetres':.0006,
            'reason':'Manual image/normal review of native mesh; coloured opening edge is soft and partly includes baked eyelash shading'},
    }
    adraw.line([tuple(p) for p in definition['upper']],fill=(20,255,180),width=3)
    adraw.line([tuple(p) for p in definition['lower']],fill=(255,170,25),width=3)
    for p in definition['upper']+definition['lower']:
        adraw.ellipse((p[0]-3,p[1]-3,p[0]+3,p[1]+3),fill=(255,255,255))
    cx,cy=definition['iris'];adraw.line((cx-12,cy,cx+12,cy),fill=(255,40,80),width=3)
    adraw.line((cx,cy-12,cx,cy+12),fill=(255,40,80),width=3)
    adraw.text((min(p[0] for p in definition['upper']),440),name+'; green upper / orange lower / red iris',fill=(0,20,30))
annotated.save(out/'native-eye-landmarks.png')
report={
    'status':'Conservative fitting landmarks for integration; no final animation acceptance',
    'source':str(Path(args.asset).resolve()), 'sourceSHA256':hashlib.sha256(raw).hexdigest(),
    'coordinates':{'frame':'Y-up, +Z front, centred original full-body Meshy canonical',
        'transform':'canonical=(sourcePosition-originalFullBodyCentre)*canonicalScale',
        'originalFullBodyCentre':centre.tolist(),'canonicalScale':scale,
        'important':'Do not normalize by the extracted head bounding box'},
    'method':'Frontmost native triangle raster with original base-colour UV, manual opening contour traced and normal image checked; Z, UV and triangle identity interpolated from actual mesh',
    'eyes':eye_reports,
    'limitations':['Single continuous fused Meshy surface: there are no native separate eyeballs or mobile eyelids.',
        'Landmarks guide precise clipping and native-surface morphing, but do not prove physically correct gaze rotation.',
        'Small asymmetry is intentional in the retained source. Do not replace curves with one mirrored ellipse.',
        'The 0.7 mm margin uncertainty is material for this eye size; visual verification is mandatory.'],
    'diagnostics':{'colour':str(out/'native-eye-surface-colour.png'),'normals':str(out/'native-eye-surface-normals.png'),
        'grid':str(out/'native-eye-surface-grid.png'),'landmarks':str(out/'native-eye-landmarks.png')},
}
report_path=Path(args.report) if args.report else out/'eye-landmarks.json'
report_path.parent.mkdir(parents=True,exist_ok=True)
if args.report:
    diagnostic_path=report_path.with_suffix('.png')
    annotated.save(diagnostic_path)
    report['diagnostics']['landmarks']=str(diagnostic_path.resolve())
report_path.write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps({'landmarksReport':str(report_path.resolve()),
    'eyes':{n:{'centre':r['centre'],'widthX':r['openingWidthX'],'yRange':r['openingYRange'],
        'nativeSurfaceTriangles':r['eyeSurfaceExtractionGuide']['triangleCentroidCandidates']} for n,r in eye_reports.items()}}))
