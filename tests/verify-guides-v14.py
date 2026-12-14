"""Re-sample the editable Blender curves and compare with the game input."""
from hashlib import sha256
from pathlib import Path
import json, struct
import numpy as np
import bpy,sys
version=18 if "--v18" in sys.argv else 14

root=Path(__file__).resolve().parents[1]
raw=(root/f'src/assets/hinako-bob-v{version}.glb').read_bytes()
size=struct.unpack_from('<I',raw,12)[0]
guides=json.loads(raw[20:20+size])['extras']['hinakoPreparedWig']['guides']
objects=bpy.context.scene.objects
counts={}
for part in ['fringe','side-left','side-right','rear']:
    counts[part]=len(guides[part])
    for index,expected in enumerate(guides[part]):
        obj=objects[f'{part}.{index:02d}']
        assert obj.type=='CURVE' and obj.data.splines[0].type=='BEZIER'
        ev=obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
        mesh=ev.to_mesh()
        pts=np.array([v.co[:] for v in mesh.vertices])
        ev.to_mesh_clear()
        distance=np.r_[0,np.cumsum(np.linalg.norm(np.diff(pts,axis=0),axis=1))]
        samples=np.linspace(0,distance[-1],guides['samples'])
        xyz=np.stack([np.interp(samples,distance,pts[:,k]) for k in (0,2,1)],axis=1)
        xyz[:,2]*=-1
        actual=[obj['half_width_mm'],*np.rint(xyz.ravel()*guides['scale']).astype(int)]
        assert expected==actual,obj.name
assert sum(counts.values())==len(objects)
digest=sha256(Path(bpy.data.filepath).read_bytes()).hexdigest()
report=dict(passed=True,blender=bpy.app.version_string,curves=counts,total=sum(counts.values()),
            samplesPerCurve=guides['samples'],sha256=digest,gameHairSHA256=sha256(raw).hexdigest())
(root/f'validation-v{version}/hair/controls.json').write_text(json.dumps(report,indent=2)+'\n')
print('All control curves match.',counts)
