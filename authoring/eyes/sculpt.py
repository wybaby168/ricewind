"""Blender sculpt layers for the web eyelid. Local units mm, Z up, -Y anterior.
Run on art/hinako-lids-v24.blend with -- --resculpt to recreate the keys.
Without the flag, export the current blend of the editable layers as is.
"""
import bpy
import numpy as np
import sys
from pathlib import Path
from math import pi, sin, exp
from mathutils import Quaternion

root = Path(__file__).resolve().parents[2]
obj = bpy.data.objects['Palpebral margins']
mesh = obj.data
scene = bpy.context.scene
rebuild = '--resculpt' in sys.argv
bpy.context.preferences.filepaths.save_version = 0


def members(label):
    k = obj.vertex_groups[label].index
    return [v.index for v in mesh.vertices if any(w.group == k for w in v.groups)]


def crest(side, row):
    return sorted(members('Crest.' + row + '.' + side),
                  key=lambda i: abs(mesh.vertices[i].co.x))


def bell(d, width):
    return exp(-(d / width)**2)


def smooth(x):
    t = max(0., min(1., x))
    return t*t*(3.-2.*t)


if rebuild:
    if mesh.shape_keys:
        obj.shape_key_clear()
    basis = obj.shape_key_add(name='Basis', from_mix=False)
    def layer(name):
        key = obj.shape_key_add(name=name, from_mix=False)
        key.slider_max = 1.35
        key.value = 1.
        return key

    sweep = layer('01 • Palpebral arc')
    corner = layer('02 • Medial canthus')
    lake = layer('03 • Semilunar fold')
    lower = set(sum([members('Lid.Lower.'+s) for s in 'LR'], []))
    upper = set(sum([members('Lid.Upper.'+s) for s in 'LR'], []))
    lines = [crest(s, 'Upper') for s in 'LR']
    # Trace the lower lid in the common frame. Average the original
    # bilateral curves so their original left/right asymmetry survives.
    lower_rails = [crest(s, 'Lower') for s in 'LR']
    original = np.mean([[basis.data[i].co.z for i in rail] for rail in lower_rails], axis=0)

    def section(x):
        rail = lines[int(x > 0)]
        a, b = [abs(basis.data[k].co.x) for k in (rail[0], rail[-1])]
        return min(1., max(0., (abs(x)-a)/(b-a)))

    # Slide the margin along the limbus. The raised shoulder tapers into
    # the temporal junction. Both rails share the same medial apex.
    for v in mesh.vertices:
        i, (x, y, z) = v.index, v.co
        u = section(x)
        lo = i in lower
        f = smooth((z+.4)/5.)
        if i in upper:
            f = 1.
        elif lo:
            f = 0.
        j, k = [mesh.attributes['lake.'+n].data[i].value for n in ('column', 'row')]
        if j:
            f = k/16.
        gate = smooth(u/.064) * smooth((1-u)/.145)
        top = -.52*bell(u-.11,.104) + .32*bell(u-.265,.093) - .27*bell(u-.51,.16) - .56*bell(u-.84,.125)
        t = min(1., max(0., (u-.065)/.935))
        station = 22*((36+2304*u)**.5-6)/16 if u<14/72 else 8+72*u
        target = -5.00 - .58*sin(pi*t) + 4.04*t**2.53 - .25*bell(t-.366,.208)
        bottom = (target-np.interp(station, np.arange(81), original))*smooth((u-.07)/.092)
        bottom += .47*bell(u-.061,.052)
        sweep.data[i].co.z += gate * (bottom*(1-f)+top*f)
        sweep.data[i].co.z += .68*smooth((u-.7)/.3)
        corner.data[i].co.y += 1.17*(1-smooth(u/.237)) + .27*bell(u-.069,.055)
        corner.data[i].co.z -= .17*(1-smooth(u/.152))
        # Sculpt the crescent and the caruncle between the wet margins.
        # The two attachment rows have zero relative displacement.
        if j and 0 < k < 16:
            mid = k/16
            t = (j-8*(j/22)*(2-j/22))/14
            s = sin(pi*mid)
            arch = .627-.115*s-.07*(mid-.5)
            delta = (.32*bell(t-.315+(mid-.34)*.096,.133)*bell(mid-.375,.23)
                     +.147*bell(t-arch,.069)+.25*smooth((t-.445)/.376))
            lake.data[i].co.y += s*delta
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            space = area.spaces.active
            space.overlay.show_floor = False
            space.overlay.show_axis_x = space.overlay.show_axis_y = False
            space.overlay.show_outline_selected = False
            space.overlay.show_cursor = False
            space.region_3d.view_rotation = Quaternion((1., 0., 0.), pi/2)
            space.region_3d.view_perspective = 'ORTHO'
            space.region_3d.view_location = (0,0,0)
            space.region_3d.view_distance = 79.
            space.shading.show_cavity = True
    obj.active_shape_key_index = 1
    for poly in mesh.polygons:
        poly.use_smooth = True
    obj['Source'] = 'Web V23 Eyelid_Inner_Margins, neutral shape. Editable controls for the animated web rig, in mm.'
    obj['Export'] = 'Export with authoring/eyes/sculpt.py. Vertical crest, medial setback and fold depth only. Preserve topology.'
    bpy.ops.wm.save_as_mainfile(filepath=str(root/'art/hinako-lids-v24.blend'), compress=True)

# Bake the evaluated mesh, not the brush functions. The old mesh supplies
# only the rest position. The game supplies wet-edge contact and blinks.
bpy.context.view_layer.update()
evaluated = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
rest = mesh.shape_keys.key_blocks[0].data
delta = np.array([v.co[:] for v in evaluated.vertices])-np.array([v.co[:] for v in rest])
assert len(delta) == 5268 and np.isfinite(delta).all()
table = {}
for row in ('Upper', 'Lower'):
    rails = [crest(side,row) for side in 'LR']
    assert all(len(ids)==81 for ids in rails)
    offsets = np.mean(delta[rails], axis=0)
    table[row.lower()] = offsets[:,2]
    if row == 'Upper':
        table['recess'] = -offsets[:,1]
assert abs(table['upper'][0]-table['lower'][0]) < .001
assert abs(table['upper'][-1]-table['lower'][-1]) < .001
# Depth relative to the chord. Remove rigid displacement of both rails.
fold = np.zeros((22,17))
for v in mesh.vertices:
    j,k = [mesh.attributes['lake.'+n].data[v.index].value for n in ('column', 'row')]
    if j:
        fold[j-1,k] -= .5*delta[v.index,1]
for line in fold:
    line -= np.linspace(line[0], line[-1], 17)
table['fold'] = fold[:,1:-1].flatten()
assert np.max(np.abs(table['fold'])) < 1. and np.max(np.abs(table['recess'])) < 3.
start,end = ' // Blender lid bake begin',' // Blender lid bake end'
src = root/'src/facial-rig.js'
code = src.read_text()
a,b = code.index(start),code.index(end)
body = [start, ' const sculpt={']
for label, values in table.items():
    numbers = np.rint(1000*values).astype(int)
    width = 15 if label=='fold' else 27
    body.append('  '+label+':[')
    for n in range(0,len(numbers),width):
        body.append('   '+','.join(map(str,numbers[n:n+width]))+',')
    body.append('  ],')
    print(label,len(numbers),min(numbers),max(numbers),'microns')
body.append(' };')
src.write_text(code[:a]+'\n'.join(body)+'\n'+code[b:])
