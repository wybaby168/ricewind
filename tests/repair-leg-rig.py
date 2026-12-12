"""Repair the observed duplicated leg armature in Hinako's Meshy result.

Retains the supplied Meshy upper-body rig and clips. Reparents its real right
ankle, consolidates duplicate leg influences, removes remote foot influences,
and reconstructs the absent right-ankle animation from the opposite gait phase.
"""
from pathlib import Path
import argparse, json, math, struct
import numpy as np

DT={5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1',5122:'<i2'}
WIDTH={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}

def quat_matrix(q):
    x,y,z,w=np.asarray(q)/np.linalg.norm(q)
    return np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],
                     [2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],
                     [2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])

def matrix_quat(m):
    # Eigenvector formulation avoids sign/near-pi special cases.
    K=np.array([[m[0,0]-m[1,1]-m[2,2],m[0,1]+m[1,0],m[0,2]+m[2,0],m[2,1]-m[1,2]],
                [m[0,1]+m[1,0],m[1,1]-m[0,0]-m[2,2],m[1,2]+m[2,1],m[0,2]-m[2,0]],
                [m[0,2]+m[2,0],m[1,2]+m[2,1],m[2,2]-m[0,0]-m[1,1],m[1,0]-m[0,1]],
                [m[2,1]-m[1,2],m[0,2]-m[2,0],m[1,0]-m[0,1],m.trace()]])/3
    _,v=np.linalg.eigh(K);q=v[:,-1]
    return q if q[3]>=0 else -q

def slerp(a,b,t):
    a=np.asarray(a,dtype=float);b=np.asarray(b,dtype=float);a/=np.linalg.norm(a);b/=np.linalg.norm(b)
    dot=float(a@b)
    if dot<0:b=-b;dot=-dot
    if dot>.9995:
        q=a+(b-a)*t;return q/np.linalg.norm(q)
    theta=math.acos(np.clip(dot,-1,1))
    return (math.sin((1-t)*theta)*a+math.sin(t*theta)*b)/math.sin(theta)

class GLB:
    def __init__(self,path):
        self.path=Path(path);raw=self.path.read_bytes();size=struct.unpack_from('<I',raw,12)[0]
        self.g=json.loads(raw[20:20+size]);self.data=bytearray(raw[28+size:]);self.initial=json.loads(json.dumps(self.g))
    def access(self,i):
        a=self.g['accessors'][i];v=self.g['bufferViews'][a['bufferView']];dtype=np.dtype(DT[a['componentType']]);width=WIDTH[a['type']]
        return np.ndarray((a['count'],width),dtype=dtype,buffer=self.data,offset=v.get('byteOffset',0)+a.get('byteOffset',0),strides=(v.get('byteStride',dtype.itemsize*width),dtype.itemsize))
    def append(self,values,typ):
        self.data.extend(b'\0'*((-len(self.data))%4));offset=len(self.data);raw=np.asarray(values,dtype='<f4').tobytes();self.data.extend(raw)
        view=len(self.g['bufferViews']);self.g['bufferViews'].append({'buffer':0,'byteOffset':offset,'byteLength':len(raw)})
        idx=len(self.g['accessors']);self.g['accessors'].append({'bufferView':view,'componentType':5126,'count':len(values),'type':typ})
        return idx
    def write(self,path):
        self.g['buffers'][0]['byteLength']=len(self.data);js=json.dumps(self.g,separators=(',',':')).encode();js+=b' '*((-len(js))%4);data=bytes(self.data);data+=b'\0'*((-len(data))%4)
        Path(path).write_bytes(struct.pack('<III',0x46546c67,2,28+len(js)+len(data))+struct.pack('<II',len(js),0x4e4f534a)+js+struct.pack('<II',len(data),0x004e4942)+data)

def parents(g):return {c:i for i,n in enumerate(g['nodes']) for c in n.get('children',[])}
def local_matrix(node,pose=None):
    if pose is None and 'matrix'in node:return np.array(node['matrix']).reshape(4,4).T
    pose=pose or {};m=np.eye(4);m[:3,:3]=quat_matrix(pose.get('rotation',node.get('rotation',[0,0,0,1])))@np.diag(pose.get('scale',node.get('scale',[1,1,1])));m[:3,3]=pose.get('translation',node.get('translation',[0,0,0]));return m
def world(g,index,pose=None,cache=None):
    cache={} if cache is None else cache
    if index in cache:return cache[index]
    p=parents(g);m=local_matrix(g['nodes'][index],(pose or {}).get(index));cache[index]=world(g,p[index],pose,cache)@m if index in p else m;return cache[index]
def set_local_matrix(node,m):
    scale=np.linalg.norm(m[:3,:3],axis=0);r=m[:3,:3]/scale
    node.pop('matrix',None);node['translation']=m[:3,3].tolist();node['rotation']=matrix_quat(r).tolist();node['scale']=scale.tolist()

def repair(source,destination):
    f=GLB(source);g=f.g;original=f.initial;names={n.get('name'):i for i,n in enumerate(g['nodes'])}
    required=['mixamorig:RightLeg','mixamorig:LeftFoot','Bone_008','Bone_007','Bone_006']
    if not all(n in names for n in required):raise ValueError('This repair only accepts the inspected Hinako rig, not an arbitrary character')
    right_leg=names['mixamorig:RightLeg'];right_foot=names['Bone_008'];right_toe=names['Bone_007'];right_end=names['Bone_006'];left_foot=names['mixamorig:LeftFoot'];left_toe=names['mixamorig:LeftToeBase'];left_end=names['mixamorig:LeftToe_End']
    old_parent=parents(g)[right_foot];old_foot_world=world(g,right_foot).copy();g['nodes'][old_parent]['children'].remove(right_foot);g['nodes'][right_leg].setdefault('children',[]).append(right_foot)
    set_local_matrix(g['nodes'][right_foot],np.linalg.inv(world(g,right_leg))@old_foot_world)
    g['nodes'][right_foot]['name']='mixamorig:RightFoot';g['nodes'][right_toe]['name']='mixamorig:RightToeBase';g['nodes'][right_end]['name']='mixamorig:RightToe_End'
    # The old left toe end sat by the hand and attracted spurious body weights.
    end_world=np.eye(4);end_world[:3,3]=world(original,names['Bone_011'])[:3,3]
    set_local_matrix(g['nodes'][left_end],np.linalg.inv(world(g,left_toe))@end_world)
    alias={'Bone_003':'mixamorig:Hips','Bone_002':'mixamorig:Hips','Bone_010':'mixamorig:RightUpLeg','Bone_009':'mixamorig:RightLeg','Bone_008':'mixamorig:RightFoot','Bone_007':'mixamorig:RightFoot','Bone_006':'mixamorig:RightFoot','Bone_015':'mixamorig:LeftUpLeg','Bone_014':'mixamorig:LeftLeg','Bone_013':'mixamorig:LeftFoot','Bone_012':'mixamorig:LeftFoot','Bone_011':'mixamorig:LeftFoot','mixamorig:LeftToeBase':'mixamorig:LeftFoot','mixamorig:LeftToe_End':'mixamorig:LeftFoot'}
    repaired_names={n.get('name'):i for i,n in enumerate(g['nodes'])};report={'source':Path(source).name,'destination':Path(destination).name,'renamed_right_ankle':right_foot,'right_ankle_rest_drift_m':float(np.max(np.abs(world(g,right_foot)-old_foot_world))),'weight_vertices_changed':0,'remote_foot_influences_removed':0,'cross_leg_influences_removed':0,'shoe_vertices_stiffened':0,'zero_weight_fallbacks':0,'animation_right_foot_keys':0}
    for skin in g['skins']:
        joints=skin['joints'];slots={g['nodes'][n].get('name'):i for i,n in enumerate(joints)};old_names={i:original['nodes'][n].get('name') for i,n in enumerate(joints)}
        remap={i:slots[alias.get(old_names[i],g['nodes'][n].get('name'))] for i,n in enumerate(joints)}
        left={slots['mixamorig:LeftUpLeg'],slots['mixamorig:LeftLeg'],slots['mixamorig:LeftFoot']};right={slots['mixamorig:RightUpLeg'],slots['mixamorig:RightLeg'],slots['mixamorig:RightFoot']};feet={slots['mixamorig:LeftFoot'],slots['mixamorig:RightFoot']}
        positions={s:world(g,n)[:3,3] for s,n in enumerate(joints)}
        for mesh in g['meshes']:
            for p in mesh['primitives']:
                if 'JOINTS_0'not in p['attributes']:continue
                pos=f.access(p['attributes']['POSITION']);js=f.access(p['attributes']['JOINTS_0']);ws=f.access(p['attributes']['WEIGHTS_0'])
                for index,(xyz,ji,wi) in enumerate(zip(pos,js,ws)):
                    accum={};original_indices=ji.copy();original_weights=wi.copy()
                    for j,w in zip(ji,wi):
                        if w<1e-7:continue
                        slot=remap[int(j)]
                        if slot in feet and xyz[1]>.29:report['remote_foot_influences_removed']+=1;continue
                        # The separated shins and shoes must follow their own side.
                        if xyz[1]<.65 and ((xyz[0]>.005 and slot in right)or(xyz[0]<-.005 and slot in left)):
                            report['cross_leg_influences_removed']+=1;continue
                        accum[slot]=accum.get(slot,0)+float(w)
                    # The scanned loafer must remain a rigid shoe. Fade its
                    # inherited shin/thigh influence into the ankle over the
                    # ankle/sock transition, with no discontinuity at the seam.
                    if xyz[1]<.22 and accum:
                        foot_slot=slots['mixamorig:LeftFoot' if xyz[0]>=0 else 'mixamorig:RightFoot']
                        a=float(np.clip((xyz[1]-.12)/.10,0,1));stiffness=1-a*a*(3-2*a)
                        transferred=0
                        for slot in list(accum):
                            if slot!=foot_slot:
                                amount=accum[slot]*stiffness;accum[slot]-=amount;transferred+=amount
                        accum[foot_slot]=accum.get(foot_slot,0)+transferred
                        report['shoe_vertices_stiffened']+=int(transferred>1e-7)
                    if not accum:
                        candidates=list(left if xyz[0]>=0 else right) if xyz[1]<1.05 else [i for i in slots.values() if i not in left|right|feet and not old_names[i].startswith('Bone_')]
                        best=min(candidates,key=lambda s:np.linalg.norm(xyz-positions[s]));accum={best:1};report['zero_weight_fallbacks']+=1
                    order=sorted(accum.items(),key=lambda a:-a[1])[:4];total=sum(w for _,w in order);ji[:]=0;wi[:]=0
                    for k,(j,w)in enumerate(order):ji[k]=j;wi[k]=w/total
                    report['weight_vertices_changed']+=int(not np.array_equal(ji,original_indices)or not np.allclose(wi,original_weights,atol=1e-6))
                if np.max(np.abs(ws.sum(axis=1)-1))>1e-5:raise AssertionError('Weights are not normalized')
                if not np.isfinite(ws).all():raise AssertionError('Non-finite weights')
    # Only Mixamo bones had animation. The added right ankle gets a symmetric
    # world-space gait at half-cycle, converted into the real right shin space.
    for anim in g.get('animations',[]):
        channels={}
        for ch in anim['channels']:
            sampler=anim['samplers'][ch['sampler']];channels[(ch['target']['node'],ch['target']['path'])]=(f.access(sampler['input']).reshape(-1).copy(),f.access(sampler['output']).copy())
        duration=max(float(t[-1]) for t,v in channels.values());left_times=channels[(left_foot,'rotation')][0]
        def sample(t):
            pose={}
            for (node,prop),(times,values)in channels.items():
                k=int(np.searchsorted(times,t,side='right')-1);k=max(0,min(k,len(times)-2));u=float(np.clip((t-times[k])/max(1e-12,times[k+1]-times[k]),0,1));v=slerp(values[k],values[k+1],u) if prop=='rotation' else values[k]*(1-u)+values[k+1]*u;pose.setdefault(node,{})[prop]=v
            return pose
        mirror=np.diag([-1.,1.,1.]);result=[]
        for t in left_times:
            current=sample(float(t));opposite=sample(float((t+duration*.5)%duration));left_world=world(original,left_foot,opposite)[:3,:3];right_parent=world(original,right_leg,current)[:3,:3]
            q=matrix_quat(np.linalg.inv(right_parent)@mirror@left_world@mirror)
            if result and np.dot(result[-1],q)<0:q=-q
            result.append(q)
        # Drop malformed toe-end tracks; all shoe vertices now follow the ankle.
        anim['channels']=[c for c in anim['channels'] if c['target']['node']not in [left_toe,left_end,right_toe,right_end]]
        output=f.append(result,'VEC4');input_acc=next(s['input']for c in anim['channels']if c['target']['node']==left_foot and c['target']['path']=='rotation' for s in [anim['samplers'][c['sampler']]])
        sampler=len(anim['samplers']);anim['samplers'].append({'input':input_acc,'output':output,'interpolation':'LINEAR'});anim['channels'].append({'sampler':sampler,'target':{'node':right_foot,'path':'rotation'}})
        report['animation_right_foot_keys']+=len(result)
    g['asset'].setdefault('extras',{})['ricewind_rig_repair']={'version':1,'source':'Meshy 0d24cc40','notes':'Consolidated duplicate leg weights, reparented real right ankle, repaired missing ankle track; supplied upper-body rig retained.'}
    f.write(destination);return report

if __name__=='__main__':
    ap=argparse.ArgumentParser();ap.add_argument('source');ap.add_argument('destination');ap.add_argument('--report');args=ap.parse_args();report=repair(args.source,args.destination);text=json.dumps(report,indent=2)
    if args.report:Path(args.report).write_text(text+'\n')
    print(text)
