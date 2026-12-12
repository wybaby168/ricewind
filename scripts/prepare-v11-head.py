"""Deterministic local surface refinement of the canonical Meshy head.

Edits welded geometric vertices, then transfers the same deformation to UV splits
and both LODs. Original index winding, UVs and embedded texture bytes are retained.
No image retouching, normal-map illusion, or global recalculate-face-normals step.
"""
from pathlib import Path
import argparse, hashlib, json, struct
import numpy as np
from scipy.sparse import coo_matrix
from scipy.spatial import cKDTree

ROOT=Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser()
parser.add_argument('--pairs',type=int,default=90)
parser.add_argument('--strength',type=float,default=1.)
parser.add_argument('--out',default=str(ROOT/'src/assets/hinako-head-v11.glb'))
parser.add_argument('--review',default=str(ROOT/'validation-v11/sculpt'))
args=parser.parse_args()
source=ROOT/'src/assets/hinako-head-v10.glb'
out=Path(args.out);review=Path(args.review);review.mkdir(parents=True,exist_ok=True)
raw=source.read_bytes();jn=struct.unpack_from('<I',raw,12)[0]
doc=json.loads(raw[20:20+jn]);binary=bytearray(raw[28+jn:])
DT={5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1'}; NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
def accessor(i):
 a=doc['accessors'][i];v=doc['bufferViews'][a['bufferView']];dt=np.dtype(DT[a['componentType']]);nc=NC[a['type']]
 return np.ndarray((a['count'],nc),dtype=dt,buffer=binary,offset=v.get('byteOffset',0)+a.get('byteOffset',0),strides=(v.get('byteStride',nc*dt.itemsize),dt.itemsize))
def smooth(a,b,v):
 t=np.clip((v-a)/(b-a),0,1);return t*t*(3-2*t)
def distance_lines(p,lines):
 distances=np.full(len(p),np.inf)
 for line in lines:
  for a,b in zip(line[:-1],line[1:]):
   a,b=np.array(a),np.array(b);v=b-a;t=np.clip(((p-a)@v)/(v@v),0,1);distances=np.minimum(distances,np.linalg.norm(p-a-t[:,None]*v,axis=1))
 return distances
landmarks=json.JSONDecoder().raw_decode((ROOT/'src/facial-landmarks.js').read_text().split('window.HINAKO_FACE_LANDMARKS=')[1])[0]
high=next(m for m in doc['meshes'] if 'High' in m['name'])['primitives'][0]
original=np.array(accessor(high['attributes']['POSITION']),float)
face_indices=accessor(high['indices']).reshape(-1,3).astype(int)
# Exact geometric weld, not a UV weld: texture coordinates stay untouched.
_,first,inv=np.unique(np.round(original,7),axis=0,return_index=True,return_inverse=True)
p=original[first].copy();f=inv[face_indices];n=len(p)
edges=np.unique(np.sort(np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]),axis=1),axis=0)
edges=edges[edges[:,0]!=edges[:,1]]
rows=np.concatenate([edges[:,0],edges[:,1]]);cols=np.concatenate([edges[:,1],edges[:,0]])
length=np.linalg.norm(p[rows]-p[cols],axis=1)
# Inverse edge-length weights stop the irregular source triangulation from
# pulling small features toward a few distant neighbouring vertices.
weights=1/np.maximum(length,.00075)
sums=np.bincount(rows,weights,minlength=n)
A=coo_matrix((weights/sums[rows],(rows,cols)),shape=(n,n)).tocsr()
x,y,z=p.T
face_mask=smooth(.025,.063,z)*smooth(.687,.710,y)*(1-smooth(.866,.915,y))*(1-smooth(.078,.111,np.abs(x)))
# Protect true anterior neck, but allow the protruding chin pad to be faired.
neck=(y<.720)&(z<.073)
face_mask*=np.maximum(smooth(.720,.728,y),smooth(.073,.090,z))
face_mask[neck]=0
# Compactly supported anchor constraints around the ACTUAL traced apertures,
# replacing the old broad rectangular masks that froze generated bumps.
eye_lines=[r[which] for r in landmarks['eyes'] for which in ['upper','lower']]
eye_distance=distance_lines(p,eye_lines)
mouth_distance=distance_lines(p,[landmarks['mouth']])
eye_keep=smooth(.0017,.0055,eye_distance)
mouth_keep=smooth(.00065,.0033,mouth_distance)
# Keep the philtral central valley and nostril openings; soften the surrounding
# generated alar folds without flattening the nasal tip or the outer cheek.
nostril_centres=[(-.0135,.7595,.128),( .0135,.7595,.128)]
nostril_keep=np.ones(n)
for centre in nostril_centres:
 d=np.linalg.norm((p-np.array(centre))/[1.,.8,1.4],axis=1)
 nostril_keep=np.minimum(nostril_keep,.25+.75*smooth(.001,.005,d))
mask=face_mask*eye_keep*mouth_keep*nostril_keep
# Every true boundary is fixed: source culling holes are not obscured or patched.
all_edges=np.sort(np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]),axis=1)
ue,ct=np.unique(all_edges,axis=0,return_counts=True);boundary=np.unique(ue[ct==1]);mask[boundary]=0
q=p.copy()
# Nonshrinking low-pass fairing removes generated high-frequency dimpling;
# broad volumes and anatomical anchor positions remain in the reference frame.
for _ in range(args.pairs):
 for scale in (.49,-.475):
  q+=(A@q-q)*(mask*scale*args.strength)[:,None]
# Low-frequency relaxation around the two mouth corners is intentionally
# gentler than the high-frequency filter and excludes the actual lip seam.
corner=np.exp(-(((np.abs(x)-.029)/.013)**2+((y-.739)/.015)**2))*smooth(.065,.09,z)
underlip=np.exp(-((x/.032)**2+((y-.719)/.010)**2))*smooth(.06,.09,z)
coarse_mask=mask*np.maximum(corner*.36,underlip*.24)
for _ in range(24):
 q+=(A@q-q)*coarse_mask[:,None]*.18
# Bound displacement in source units: this is controlled resurfacing, not a new
# head scale or facial transplant. Neck and aperture anchors remain exact.
delta=q-p;length=np.linalg.norm(delta,axis=1);limit=.0038
delta*=np.minimum(1,limit/np.maximum(length,1e-12))[:,None];q=p+delta
# Safeguard against triangle inversion. Dampen only vertices of suspect faces,
# preserving authored index winding even on the source's very thin triangles.
fn0=np.cross(p[f[:,1]]-p[f[:,0]],p[f[:,2]]-p[f[:,0]])
for _ in range(16):
 fn1=np.cross(q[f[:,1]]-q[f[:,0]],q[f[:,2]]-q[f[:,0]])
 bad=np.sum(fn0*fn1,axis=1)<0
 if not np.any(bad):break
 ids=np.unique(f[bad]);q[ids]=p[ids]+.5*(q[ids]-p[ids])
movement=q-p;tree=cKDTree(p)
def transfer(pos):
 d,ids=tree.query(pos,k=4);exact=d[:,0]<2e-7;w=1/np.maximum(d,1e-7)**2;w/=w.sum(axis=1,keepdims=True)
 disp=(movement[ids]*w[:,:,None]).sum(axis=1);disp[exact]=movement[ids[exact,0]]
 # Protected neck vertices must remain bit-identical at both LODs.
 protected=(pos[:,1]<.720)&(pos[:,2]<.073);disp[protected]=0
 return pos+disp
reports=[]
for mesh in doc['meshes']:
 primitive=mesh['primitives'][0];pa=accessor(primitive['attributes']['POSITION']);old=np.array(pa,float);normal_acc=accessor(primitive['attributes']['NORMAL']);old_normals=np.array(normal_acc,float)
 new=transfer(old);pa[:]=new
 doc['accessors'][primitive['attributes']['POSITION']]['min']=new.min(axis=0).tolist();doc['accessors'][primitive['attributes']['POSITION']]['max']=new.max(axis=0).tolist()
 inds=accessor(primitive['indices']).reshape(-1,3).astype(int)
 # Angle-weighted smooth normals are computed on welded geometry then copied
 # to all UV seams; source index winding is never rewritten or inferred.
 _,uf,iv=np.unique(np.round(old,7),axis=0,return_index=True,return_inverse=True);uq=new[uf];tri=iv[inds]
 fn=np.cross(uq[tri[:,1]]-uq[tri[:,0]],uq[tri[:,2]]-uq[tri[:,0]]);fn/=np.maximum(np.linalg.norm(fn,axis=1,keepdims=True),1e-20)
 nn=np.zeros_like(uq)
 area2=np.linalg.norm(np.cross(uq[tri[:,1]]-uq[tri[:,0]],uq[tri[:,2]]-uq[tri[:,0]]),axis=1)
 area_nn=np.zeros_like(uq)
 for k in range(3):
  a=uq[tri[:,(k+1)%3]]-uq[tri[:,k]];b=uq[tri[:,(k+2)%3]]-uq[tri[:,k]]
  angle=np.arccos(np.clip(np.sum(a*b,axis=1)/np.maximum(np.linalg.norm(a,axis=1)*np.linalg.norm(b,axis=1),1e-20),-1,1))
  np.add.at(nn,tri[:,k],fn*angle[:,None])
  np.add.at(area_nn,tri[:,k],fn*area2[:,None])
 nn/=np.maximum(np.linalg.norm(nn,axis=1,keepdims=True),1e-20)
 area_nn/=np.maximum(np.linalg.norm(area_nn,axis=1,keepdims=True),1e-20)
 # The source has tiny inward lip-corner caps. Angle-only weighting gives
 # these microscopic faces disproportionate influence and a false white spike.
 # Use standard area-weighted geometric normals locally, with a smooth fade.
 corner_distance=np.minimum(np.linalg.norm((uq-np.array([-.028,.744,.097]))/[1.,1.,1.5],axis=1),np.linalg.norm((uq-np.array([.030,.741,.091]))/[1.,1.,1.5],axis=1))
 normal_blend=1-smooth(.003,.009,corner_distance)
 nn=nn*(1-normal_blend[:,None])+area_nn*normal_blend[:,None]
 nn/=np.maximum(np.linalg.norm(nn,axis=1,keepdims=True),1e-20)
 norms=nn[iv]
 # The unchanged lower neck retains its original smooth-shading attachment.
 blend=smooth(.719,.728,old[:,1]);blend=np.maximum(blend,smooth(.073,.086,old[:,2]))
 norms=old_normals*(1-blend[:,None])+norms*blend[:,None];norms/=np.maximum(np.linalg.norm(norms,axis=1,keepdims=True),1e-20);normal_acc[:]=norms
 mesh.setdefault('extras',{})['hinakoRefinementVersion']=11
 moved=np.linalg.norm(new-old,axis=1)
 reports.append({'name':mesh['name'],'vertices':len(old),'triangles':len(inds),'movedVertices':int((moved>1e-8).sum()),'maximumDisplacementCanonical':float(moved.max()),'meanDisplacementCanonical':float(moved.mean()),'protectedNeckMaxError':float(moved[(old[:,1]<.720)&(old[:,2]<.073)].max(initial=0))})
# Original material receives no diffuse/normal texture changes.
doc.setdefault('extras',{})['ricewindV11Refinement']={'sourceSHA256':hashlib.sha256(raw).hexdigest(),'method':'Anatomical narrow-anchor, UV-seam welded, nonshrinking multiscale surface fairing; unchanged source face winding and original 2K atlas','pairs':args.pairs,'features':'Exact neck and traced eye/lip boundaries; controlled alar and perioral skin refinement; local area-weighted lip-corner normals'}
def save_glb(path,d):
 jb=json.dumps(d,separators=(',',':'),ensure_ascii=False).encode();jb+=b' '*((-len(jb))%4);bb=bytes(binary);bb+=b'\0'*((-len(bb))%4)
 path.parent.mkdir(parents=True,exist_ok=True);path.write_bytes(struct.pack('<III',0x46546c67,2,12+8+len(jb)+8+len(bb))+struct.pack('<II',len(jb),0x4e4f534a)+jb+struct.pack('<II',len(bb),0x004e4942)+bb)
save_glb(out,doc)
# Inspection scene references high only, retaining identical payload bytes.
import copy
high_doc=copy.deepcopy(doc)
for scene in high_doc.get('scenes',[]):scene['nodes']=[i for i in scene.get('nodes',[]) if 'Low' not in high_doc['nodes'][i].get('name','')]
for node in high_doc.get('nodes',[]):
 if 'children' in node:node['children']=[i for i in node['children'] if 'Low' not in high_doc['nodes'][i].get('name','')]
high_doc['nodes']=[high_doc['nodes'][0]]
high_doc['meshes']=[high_doc['meshes'][0]]
save_glb(review/'high-inspection.glb',high_doc)
curvature0=np.linalg.norm(A@p-p,axis=1);curvature1=np.linalg.norm(A@q-q,axis=1)
selected=mask>.7
report={'version':11,'source':str(source),'sourceSHA256':hashlib.sha256(raw).hexdigest(),'output':str(out),'sha256':hashlib.sha256(out.read_bytes()).hexdigest(),'method':doc['extras']['ricewindV11Refinement'],'cornerNormals':{'method':'Area-weighted actual geometric normals inside mouth-corner patches; angle-weighted elsewhere; continuous 3–9 mm canonical fade','textureOrShaderTrick':False},'meshes':reports,'weldedVertices':n,'apertureLockedVertices':int(((eye_distance<=.0017)|(mouth_distance<=.00065)).sum()),'boundaryLockedVertices':len(boundary),'indexBuffersUnchanged':True,'uvBuffersUnchanged':True,'embeddedImagesUnchanged':True,'negativeFaceOrientationChanges':int((np.sum(fn0*fn1,axis=1)<0).sum()),'highFrequencyResidualCanonical':{'beforeRMS':float(np.sqrt(np.mean(curvature0[selected]**2))),'afterRMS':float(np.sqrt(np.mean(curvature1[selected]**2)))},'anatomicalRegions':{'chinMayMove':'only anterior chin z>=.073, with smooth support above y=.687; neck at z<.073 below y=.720 remains exact','eyeBoundaryProtectionCanonical':.0017,'mouthSeamProtectionCanonical':.00065},'limits':'This is deterministic geometric resurfacing of a generated triangular mesh, not artist-authored quad retopology or AAA certification.'}
(review/'refinement.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps(report,indent=2))
