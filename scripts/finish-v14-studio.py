"""Complete the V14 study after the neutral GLB has been imported in Blender."""
from pathlib import Path
from math import pi
import sys
from mathutils import Vector
import bpy

scene=bpy.context.scene
root=Path(__file__).resolve().parents[1]
# Align a non-rendering reference to the projected pupil centres. The original
# is packed so the comparison remains available away from the source checkout.
bpy.context.view_layer.update()
def centre(ob):
    return ob.matrix_world @ (sum((v.co for v in ob.data.vertices),Vector()) / len(ob.data.vertices))
left,right=[centre(scene.objects[f'Eye_{side}_Pupil']) for side in ('Left','Right')]
scale=abs(right.x-left.x)/(697.-442.)
ref=bpy.data.images.load(str(root/'src/references/hinako-head-reference-v7.png'))
ref.name='Hinako • Front reference'
ref.pack()
w,h=ref.size
sheet=bpy.data.collections.new('05 • Reference   |   Front orthographic')
scene.collection.children.link(sheet)
card=bpy.data.objects.new('Front • Eyeline overlay',None)
sheet.objects.link(card)
card.empty_display_type='IMAGE'
card.data=ref
card.rotation_euler=(pi/2,0,0)
card.empty_display_size=max(w,h)*scale
card.empty_image_depth='FRONT'
card.empty_image_offset=(-.5,-.5)
card.location=(left+right)*.5 + Vector(((w*.5-569.5)*scale,-.108,(572.-h*.5)*scale))
card.color[3]=.43
card.use_empty_image_alpha=True
card.show_empty_image_orthographic=True
card.show_empty_image_perspective=False
card.hide_render=True
sheet.hide_render=True
sheet.hide_viewport=True
scene['Reference']='Toggle collection 05 in front orthographic view with overlays enabled. The reference is excluded from the render.'
scene['Reference m per pixel']=scale
if '--v17' in sys.argv or '--v18' in sys.argv:
    # Keep the first reference available. Match the eyes of the front
    # portrait on the new sheet independently of the old reference scale.
    design=bpy.data.images.load(str(root/'art/hinako-v17-design.png'))
    design.name='Hinako • V17 design'
    design.pack()
    w,h=design.size
    face_scale=abs(right.x-left.x)/(461.-340.)
    newer=bpy.data.collections.new('06 • Reference   |   V17 face')
    scene.collection.children.link(newer)
    overlay=card.copy()
    overlay.name='Front • V17 design overlay'
    newer.objects.link(overlay)
    overlay.data=design
    overlay.empty_display_size=max(w,h)*face_scale
    overlay.location=(left+right)*.5 + Vector(((w*.5-400.5)*face_scale,-.110,(278.-h*.5)*face_scale))
    newer.hide_render=newer.hide_viewport=True
    scene['V17 reference']='Enable collection 06 alone for the new front, three-quarter and profile views.'
    scene['V17 m per pixel']=face_scale

if '--v18' in sys.argv:
    # Use the full skin silhouette at the ears as the ruler for all views.
    # Changing eye spacing should visibly move pupils against this sheet.
    # Positive Y in the Blender scene points right in Right Orthographic.
    from mathutils import Matrix
    midpoint=(left+right)*.5
    sculpt_skin=scene.objects['Skin_And_Neck']
    extent=[(sculpt_skin.matrix_world @ v.co).x for v in sculpt_skin.data.vertices]
    metres=(max(extent)-min(extent))/357.
    for idx,kind,cx in [(7,'design',400.5),(8,'anatomy',391.)]:
        study=bpy.data.images.load(str(root/f'art/hinako-v18-{kind}.png'))
        study.name='Hinako • V18 '+kind
        study.pack()
        width,height=study.size
        sc=bpy.data.collections.new(f'{idx:02d} • V18   |   Front {kind}')
        scene.collection.children.link(sc)
        front=card.copy()
        front.name=f'Front • V18 {kind}'
        sc.objects.link(front)
        front.data=study
        front.empty_display_size=width*metres
        front.location=midpoint+Vector(((width*.5-cx)*metres,-.110,(280.-height*.5)*metres))
        sc.hide_render=sc.hide_viewport=True
        if kind=='design':
            profile=bpy.data.collections.new('09 • V18   |   Right profile')
            scene.collection.children.link(profile)
            side=front.copy()
            side.name='Right • V18 profile'
            profile.objects.link(side)
            side.rotation_euler=Matrix(((0,0,1),(1,0,0),(0,1,0))).to_euler()
            near=max((left,right),key=lambda p:p.x)
            side.location=near+Vector((.110,(width*.5-1637.)*metres,(280.-height*.5)*metres))
            profile.hide_render=profile.hide_viewport=True
    scene['V18 reference']='Turn overlays on. Front orthographic with 07 (hair) or 08 (brows), Right orthographic with 09 (profile). Enable only one reference at a time.'
    scene['V18 m per pixel']=metres
    scene['V18 reference ruler']='Skin width at ears, 357 pixels on the design sheet'

# Break up the single hair gloss lobe with roughness directed along the lock.
node_tree=scene.objects['Hair_Fringe'].active_material.node_tree
strand_shader=next(n for n in node_tree.nodes if n.type=='BSDF_PRINCIPLED')
strand_shader.inputs['Anisotropic'].default_value=.44
strand_shader.inputs['Specular IOR Level'].default_value=.23
strand_shader.inputs['Sheen Weight'].default_value=.045
fibres=node_tree.nodes['Bob • Chestnut fibres']
rough=node_tree.nodes.new('ShaderNodeMapRange')
rough.name='Fibre roughness'
rough.location=(fibres.location.x+216,fibres.location.y-360)
rough.inputs['To Min'].default_value=.62
rough.inputs['To Max'].default_value=.37
node_tree.links.new(fibres.outputs['Fac'],rough.inputs['Value'])
node_tree.links.new(rough.outputs['Result'],strand_shader.inputs['Roughness'])
node_tree.nodes['Bob • Fine strand relief'].inputs['Strength'].default_value=.13
# Stretch the softbox into a window and give it a dimmer neighbour. Reflections
# are cast by lights and the separate corneas, never painted onto the pupils.
eye=scene.objects['Eye light']
eye.data.shape='RECTANGLE'
eye.data.size=.041
eye.data.size_y=.058
eye.data.energy=.32
eye.data.color=(.86,.92,1.)
small=eye.copy()
small.data=eye.data.copy()
small.name='Window • transom'
small.data.size=.019
small.data.size_y=.039
small.data.energy=.082
eye.users_collection[0].objects.link(small)
small.location.x+=.038
small.rotation_euler=((left+right)*.5-small.location).to_track_quat('-Z','Y').to_euler()
scene.objects['Window'].data.energy=5.6
scene.objects['Sky bounce'].data.energy=2.9
rim=scene.objects['Sunset rim']
rim.location.x=-.29
rim.rotation_euler=((left+right)*.5-rim.location).to_track_quat('-Z','Y').to_euler()
rim.data.energy=4.1
rim.data.size=.28
scene.cycles.transparent_max_bounces=28
scene.cycles.samples=32
scene.render.resolution_x=1080
scene.render.resolution_y=1200
