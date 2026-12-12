"""Cycles materials for the static neutral head. Called by sculpt-v12.py.
Re-run from Blender's scripting panel to tune the portrait after editing.
"""
import bpy

def studio():
    scene=bpy.context.scene
    for obj_name,energy,diameter in [('Window',6.2,.40),('Sky bounce',3.2,.55),('Sunset rim',3.3,.41)]:
        obj=scene.objects.get(obj_name)
        if obj:
            obj.data.energy=energy
            obj.data.size=diameter
    scene.world.color=(.39,.42,.43)
    if not scene.objects.get('Eye light'):
        lamp=bpy.data.lights.new('Eye light',type='AREA')
        lamp.shape='DISK'
        lamp.size=.072
        lamp.energy=.29
        eye=bpy.data.objects.new('Eye light',lamp)
        scene.camera.users_collection[0].objects.link(eye)
        eye.location=(-.065,-.48,.216)
        from mathutils import Vector
        eye.rotation_euler=(Vector((0,-.09,.11))-eye.location).to_track_quat('-Z','Y').to_euler()
    hair=scene.objects['Hair_Fringe'].active_material
    nt=hair.node_tree
    for node in list(nt.nodes):
        if node.name.startswith('Bob • '):nt.nodes.remove(node)
    bsdf=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED')
    for key,value in [('Roughness',.65),('Sheen Weight',.035),('Specular IOR Level',.165),('Anisotropic',.26)]:
        if key in bsdf.inputs:bsdf.inputs[key].default_value=value
    def new(kind,name,x,y):
        n=nt.nodes.new('ShaderNode'+kind)
        n.label=name
        n.name='Bob • '+name
        n.location=(bsdf.location[0]+x,bsdf.location[1]+y)
        return n
    def connect(a,o,b,i):nt.links.new(a.outputs[o],b.inputs[i])
    # The actual groom UV has circumferential U and longitudinal V on the
    # side locks, nape, fringe and underlying cap. Keep the flow continuous.
    uv=new('TexCoord','Groom UV',-1230,35)
    flow=new('VectorMath','Along the lock',-1000,35)
    flow.operation='MULTIPLY'
    flow.inputs[1].default_value=(540,6,1)
    connect(uv,'UV',flow,0)
    fibre=new('TexNoise','Chestnut fibres',-763,35)
    fibre.inputs['Scale'].default_value=1.
    fibre.inputs['Detail'].default_value=1.8
    fibre.inputs['Roughness'].default_value=.46
    connect(flow,'Vector',fibre,'Vector')
    warmth=new('ValToRGB','Root and fibre colours',-505,35)
    ramp=warmth.color_ramp
    ramp.elements[0].position=.24
    ramp.elements[0].color=(.013,.0075,.0068,1.)
    ramp.elements[1].position=.78
    ramp.elements[1].color=(.060,.035,.025,1.)
    ramp.elements.new(.50).color=(.029,.016,.0127,1.)
    connect(fibre,'Fac',warmth,'Fac')
    connect(warmth,'Color',bsdf,'Base Color')
    relief=new('Bump','Fine strand relief',-435,-278)
    relief.inputs['Strength'].default_value=.32
    relief.inputs['Distance'].default_value=.00023
    connect(fibre,'Fac',relief,'Height')
    connect(relief,'Normal',bsdf,'Normal')
    # Use a softly lit background independent of the incident light level.
    world=scene.world
    world.use_nodes=True
    w=world.node_tree
    w.nodes.clear()
    path=w.nodes.new('ShaderNodeLightPath')
    path.location=(-720,280)
    tone=w.nodes.new('ShaderNodeMixRGB')
    tone.location=(-460,200)
    tone.inputs[1].default_value=(.36,.39,.42,1)
    tone.inputs[2].default_value=(.37,.42,.42,1)
    w.links.new(path.outputs['Is Camera Ray'],tone.inputs[0])
    bg=w.nodes.new('ShaderNodeBackground')
    bg.location=(-200,200)
    w.links.new(tone.outputs[0],bg.inputs['Color'])
    out=w.nodes.new('ShaderNodeOutputWorld')
    out.location=(80,200)
    w.links.new(bg.outputs[0],out.inputs['Surface'])

studio()
