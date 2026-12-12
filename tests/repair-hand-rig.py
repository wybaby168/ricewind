"""Complete Hinako's inspected right-hand skin from her intact left hand.

Usage: python tests/repair-hand-rig.py INPUT.glb OUTPUT.glb --report REPORT.json
The supplied Meshy right hand has only two misplaced finger chains. This local
repair preserves mesh geometry, UVs, materials, the right wrist, and all skin
weights outside the right hand. It is specific to the inspected Hinako asset.
"""
from pathlib import Path
import argparse
import hashlib
import importlib.util
import json
import numpy as np

_spec=importlib.util.spec_from_file_location('hinako_rig_helpers',Path(__file__).with_name('repair-rig.py'))
_helpers=importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_helpers)
GLB,world,parents,set_local_matrix,local_matrix,quat_matrix,matquat=(
    _helpers.GLB,_helpers.world,_helpers.parents,_helpers.set_local_matrix,
    _helpers.local_matrix,_helpers.quat_matrix,_helpers.matrix_quat)
FINGERS=['Thumb','Index','Middle','Ring','Pinky']
MIRROR=np.diag([-1.,1.,1.,1.])

def digest(a):return hashlib.sha256(np.ascontiguousarray(a).tobytes()).hexdigest()
def smooth(a,b,x):
    t=np.clip((x-a)/(b-a),0,1)
    return t*t*(3-2*t)

def repair(source,destination):
    f=GLB(source);g=f.g;original=f.initial
    if g.get('asset',{}).get('extras',{}).get('ricewind_right_hand_repair'):
        raise ValueError('Hand repair has already been applied')
    names={n.get('name'):i for i,n in enumerate(g['nodes'])}
    left='mixamorig:LeftHand';right='mixamorig:RightHand'
    required=[left,right]+[left+finger+str(i) for finger in FINGERS for i in range(1,5)]
    if any(n not in names for n in required):raise ValueError('Expected inspected Hinako left-hand rig')
    rh=names[right];lh=names[left]
    left_nodes=[names[left+finger+str(i)]for finger in FINGERS for i in range(1,5)]
    old_right_nodes=[n for name,n in names.items()if name.startswith(right)and name!=right]
    right_nodes=[];mirror_node={};old_parents=parents(original)
    original_right_wrist=world(original,rh).copy()
    old_mesh_attributes=[]
    for mesh in g['meshes']:
        for primitive in mesh['primitives']:
            attrs=primitive['attributes']
            if 'JOINTS_0'not in attrs:continue
            old_mesh_attributes.append({key:f.access(idx).copy()for key,idx in attrs.items()})
    # Reuse existing right-finger IDs so old channels can be removed explicitly;
    # append only the three missing chains. Retain the actual wrist node.
    for left_node in left_nodes:
        name=g['nodes'][left_node]['name'].replace('LeftHand','RightHand')
        if name in names:right_node=names[name]
        else:
            right_node=len(g['nodes']);g['nodes'].append({'name':name});names[name]=right_node
        mirror_node[left_node]=right_node;right_nodes.append(right_node)
    for node in g['nodes']:
        if 'children'in node:node['children']=[i for i in node['children']if i not in right_nodes]
    for left_node in left_nodes:
        right_node=mirror_node[left_node];left_parent=old_parents[left_node]
        right_parent=rh if left_parent==lh else mirror_node[left_parent]
        g['nodes'][right_parent].setdefault('children',[]).append(right_node)
        target_world=MIRROR@world(original,left_node)@MIRROR
        set_local_matrix(g['nodes'][right_node],np.linalg.inv(world(g,right_parent))@target_world)
    report={'source':Path(source).name,'destination':Path(destination).name,
            'sourceSHA256':hashlib.sha256(Path(source).read_bytes()).hexdigest(),
            'oldFingerJoints':len(old_right_nodes),'newFingerJoints':len(right_nodes),
            'addedJoints':len(right_nodes)-len(old_right_nodes),'meshes':[],
            'replacedAnimationChannels':0,'newAnimationChannels':0,
            'rightWristRestDrift':float(np.max(abs(world(g,rh)-original_right_wrist)))}
    mesh_counter=0
    for skin_index,skin in enumerate(g['skins']):
        old_joints=list(skin['joints']);old_ibm=f.access(skin['inverseBindMatrices']).copy()
        for node in right_nodes:
            if node not in skin['joints']:skin['joints'].append(node)
        joints=skin['joints'];slots={g['nodes'][n].get('name'):i for i,n in enumerate(joints)}
        left_slots={i for n,i in slots.items()if n.startswith(left)}
        right_slots={i for n,i in slots.items()if n.startswith(right)}
        slot_mirror={i:slots[n.replace('LeftHand','RightHand')]for n,i in slots.items()if n.startswith(left)}
        mesh_nodes=[i for i,n in enumerate(g['nodes'])if n.get('skin')==skin_index]
        if len(mesh_nodes)!=1:raise ValueError('Expected a single mesh for the inspected skin')
        mesh_world=world(g,mesh_nodes[0]);mesh=g['meshes'][g['nodes'][mesh_nodes[0]]['mesh']]
        for primitive in mesh['primitives']:
            attrs=primitive['attributes']
            if 'JOINTS_0'not in attrs:continue
            p=f.access(attrs['POSITION']);ji=f.access(attrs['JOINTS_0']);wi=f.access(attrs['WEIGHTS_0'])
            before_j=ji.copy();before_w=wi.copy()
            # Actual model-space hand bounds. The arm and uniform stay untouched.
            y=p[:,1];z=p[:,2]
            region=(y>.83)&(y<1.047)&(z>-.032)&(z<.083)
            left_ids=np.flatnonzero(region&(p[:,0]>.30));right_ids=np.flatnonzero(region&(p[:,0]<-.30))
            query=p[right_ids].copy();query[:,0]*=-1
            d2=np.sum((query[:,None,:]-p[left_ids][None,:,:])**2,axis=2)
            nearest=np.argsort(d2,axis=1)[:,:3]
            first_dist=np.sqrt(d2[np.arange(len(right_ids)),nearest[:,0]])
            if len(right_ids)<300 or np.quantile(first_dist,.95)>.012:raise ValueError('Hand geometry is not the inspected mirror-compatible model')
            for row,vertex in enumerate(right_ids):
                # Three local samples suppress UV-seam/triangulation noise; the
                # Gaussian rapidly rejects a neighboring, separate finger.
                nearest_ids=left_ids[nearest[row]];ds=d2[row,nearest[row]]
                sample_weights=np.exp(-(ds-ds[0])/(.0035**2));sample_weights/=sample_weights.sum()
                distribution={}
                for lvertex,sample_weight in zip(nearest_ids,sample_weights):
                    for slot,weight in zip(before_j[lvertex],before_w[lvertex]):
                        if int(slot)in left_slots:
                            target=slot_mirror[int(slot)];distribution[target]=distribution.get(target,0)+float(weight*sample_weight)
                mass=sum(distribution.values())
                if mass<1e-6:continue
                # Preserve all existing forearm/other contributions at the wrist.
                other={int(slot):float(weight)for slot,weight in zip(before_j[vertex],before_w[vertex])if int(slot)not in right_slots and weight>1e-8}
                hand_mass=max(0,1-sum(other.values()))
                amount=float(1-smooth(.985,1.047,p[vertex,1]))
                accum=dict(other)
                for slot,weight in zip(before_j[vertex],before_w[vertex]):
                    if int(slot)in right_slots:accum[int(slot)]=accum.get(int(slot),0)+float(weight)*(1-amount)
                for slot,weight in distribution.items():accum[slot]=accum.get(slot,0)+hand_mass*amount*weight/mass
                order=sorted(accum.items(),key=lambda x:-x[1])[:4];total=sum(w for _,w in order)
                ji[vertex]=0;wi[vertex]=0
                for k,(slot,weight)in enumerate(order):ji[vertex,k]=slot;wi[vertex,k]=weight/total
            outside=np.ones(len(p),bool);outside[right_ids]=False
            outside_unchanged=np.array_equal(before_j[outside],ji[outside])and np.array_equal(before_w[outside],wi[outside])
            protected={key:digest(f.access(attrs[key])) for key in ['POSITION','NORMAL','TEXCOORD_0']}
            source_protected={key:digest(old_mesh_attributes[mesh_counter][key])for key in protected}
            finger_mass={finger:float(np.where(np.isin(ji,[slots[right+finger+str(i)]for i in range(1,5)]),wi,0).sum())for finger in FINGERS}
            report['meshes'].append({'rightRegionVertices':int(len(right_ids)),
                'changedWeightVertices':int(np.sum(np.any(ji!=before_j,axis=1)|np.any(wi!=before_w,axis=1))),
                'mirrorNearestPointDistance':{'median':float(np.median(first_dist)),'p95':float(np.quantile(first_dist,.95)),'max':float(first_dist.max())},
                'outsideHandWeightsUnchanged':outside_unchanged,'protectedAttributeSHA256':protected,
                'shapeNormalsUVUnchanged':protected==source_protected,'rightFingerWeightMass':finger_mass,
                'maxWeightSumError':float(np.max(abs(wi.sum(1)-1))),'minimumWeight':float(wi.min())})
            mesh_counter+=1
            if not outside_unchanged or protected!=source_protected or min(finger_mass.values())<10:raise AssertionError('Local hand-only repair validation failed')
        # Refresh bind matrices only for corrected/new fingers. Retain every
        # existing non-finger matrix bit-for-bit.
        new_ibm=[]
        for slot,node in enumerate(joints):
            new_ibm.append((np.linalg.inv(world(g,node))@mesh_world).T.reshape(-1)if node in right_nodes else old_ibm[old_joints.index(node)])
        skin['inverseBindMatrices']=f.append(new_ibm,'MAT4')
    # Mirror left joint-local finger motion into the repaired right bind frames.
    # The wrists retain their original asymmetric arm animation.
    for animation in g.get('animations',[]):
        source_channels=list(animation['channels'])
        removed=[c for c in source_channels if c['target']['node']in old_right_nodes]
        animation['channels']=[c for c in source_channels if c['target']['node']not in old_right_nodes]
        report['replacedAnimationChannels']+=len(removed)
        for channel in source_channels:
            left_node=channel['target']['node'];prop=channel['target']['path']
            if left_node not in mirror_node or prop not in ['rotation','translation','scale']:continue
            right_node=mirror_node[left_node];left_parent=old_parents[left_node];right_parent=parents(g)[right_node]
            change=np.linalg.inv(world(g,right_parent))@MIRROR@world(original,left_parent)
            sampler=animation['samplers'][channel['sampler']]
            if sampler.get('interpolation','LINEAR')=='CUBICSPLINE':raise ValueError('Inspected assets use linear tracks; cubic tangents need separate conversion')
            values=f.access(sampler['output']).copy();out=[]
            for value in values:
                matrix=change@local_matrix(original['nodes'][left_node],{prop:value})@MIRROR
                if prop=='translation':converted=matrix[:3,3]
                elif prop=='scale':converted=np.linalg.norm(matrix[:3,:3],axis=0)
                else:
                    converted=matquat(matrix[:3,:3]/np.linalg.norm(matrix[:3,:3],axis=0))
                    if out and np.dot(out[-1],converted)<0:converted=-converted
                out.append(converted)
            output=f.append(out,'VEC4'if prop=='rotation'else'VEC3');index=len(animation['samplers'])
            animation['samplers'].append({'input':sampler['input'],'output':output,'interpolation':sampler.get('interpolation','LINEAR')})
            animation['channels'].append({'sampler':index,'target':{'node':right_node,'path':prop}})
            report['newAnimationChannels']+=1
    # Verify actual linear-blend skinning at rest, including the corrected bind.
    for skin_index,skin in enumerate(g['skins']):
        mesh_node=next(i for i,n in enumerate(g['nodes'])if n.get('skin')==skin_index)
        mesh_world=world(g,mesh_node);mesh_inverse=np.linalg.inv(mesh_world)
        ibm=f.access(skin['inverseBindMatrices']);matrices=np.array([mesh_inverse@world(g,node)@ibm[i].reshape(4,4).T for i,node in enumerate(skin['joints'])])
        for primitive in g['meshes'][g['nodes'][mesh_node]['mesh']]['primitives']:
            attrs=primitive['attributes'];p=f.access(attrs['POSITION']);ji=f.access(attrs['JOINTS_0']);wi=f.access(attrs['WEIGHTS_0'])
            ph=np.column_stack([p,np.ones(len(p))]);deformed=np.zeros_like(ph)
            for k in range(4):deformed+=np.einsum('nij,nj->ni',matrices[ji[:,k]],ph)*wi[:,k,None]
            drift=np.linalg.norm(deformed[:,:3]-p,axis=1)
            report['restSkinningMaxDrift']=float(drift.max());report['restSkinningRMSDrift']=float(np.sqrt(np.mean(drift*drift)))
            if drift.max()>5e-5:raise AssertionError('Rest shape changed after hand binding')
    report['boneCount']=len(g['skins'][0]['joints'])
    report['rightFingerBindPositions']={g['nodes'][node]['name']:world(g,node)[:3,3].tolist()for node in right_nodes}
    report['passed']=report['rightWristRestDrift']<1e-10 and all(m['outsideHandWeightsUnchanged']and m['shapeNormalsUVUnchanged']and m['maxWeightSumError']<1e-5 for m in report['meshes'])
    g['asset'].setdefault('extras',{})['ricewind_right_hand_repair']={'version':1,'notes':'Right wrist retained; mirrored intact left five-finger bind and local weights; supplied mesh and materials unchanged.'}
    Path(destination).parent.mkdir(parents=True,exist_ok=True);f.write(destination)
    report['destinationSHA256']=hashlib.sha256(Path(destination).read_bytes()).hexdigest()
    return report

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source');parser.add_argument('destination');parser.add_argument('--report')
    args=parser.parse_args();result=repair(args.source,args.destination);text=json.dumps(result,indent=2)
    if args.report:
        path=Path(args.report);path.parent.mkdir(parents=True,exist_ok=True);path.write_text(text+'\n')
    print(text)
    raise SystemExit(0 if result['passed']else 1)
