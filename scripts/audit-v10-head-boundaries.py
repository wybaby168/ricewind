import bpy,bmesh,json
from pathlib import Path
root=Path(__file__).resolve().parents[1]
bpy.ops.import_scene.gltf(filepath=str(root/'src/assets/hinako-bald-raw-v10.glb'))
o=next(o for o in bpy.context.scene.objects if o.type=='MESH')
b=bmesh.new();b.from_mesh(o.data);bmesh.ops.remove_doubles(b,verts=list(b.verts),dist=1e-6)
edges=set(e for e in b.edges if e.is_boundary);comps=[]
while edges:
    e=edges.pop();c={e};todo=[e]
    while todo:
        e=todo.pop();around={q for v in e.verts for q in v.link_edges if q in edges}
        c.update(around);edges.difference_update(around);todo.extend(around)
    vs={v for e in c for v in e.verts};coords=[list(v.co) for v in vs]
    comps.append({'edges':len(c),'vertices':len(vs),'bounds':[[min(p[i] for p in coords) for i in range(3)],[max(p[i] for p in coords) for i in range(3)]],'degree':[sum(q in c for q in v.link_edges) for v in vs]})
(root/'validation-v10/bald-head/raw-boundaries.json').write_text(json.dumps(comps,indent=2))
print(json.dumps(comps))
