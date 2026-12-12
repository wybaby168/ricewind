"""Extract the generated wig's strand surfaces without its mannequin filler.

The generator returned 775 disconnected components: one closed mannequin and
774 strand patches. Identification is checked against the original geometry,
then the actual index component is removed; no face-colour masking is used.
"""
import argparse, collections, hashlib, json, pathlib, struct
import numpy as np

def load_glb(path):
    b=path.read_bytes(); length,tag=struct.unpack_from('<II',b,12)
    assert tag==0x4e4f534a
    doc=json.loads(b[20:20+length]); blob=b[28+length:]
    arrays=[]
    for a in doc['accessors']:
        v=doc['bufferViews'][a['bufferView']]
        offset=v.get('byteOffset',0)+a.get('byteOffset',0)
        count=a['count']*{'SCALAR':1,'VEC3':3}[a['type']]
        arrays.append(np.frombuffer(blob,dtype={5125:'<u4',5126:'<f4'}[a['componentType']],count=count,offset=offset).copy())
    primitive=doc['meshes'][0]['primitives'][0]
    return arrays[primitive['attributes']['POSITION']].reshape(-1,3),arrays[primitive['indices']].reshape(-1,3),b

def save_glb(path,p,f,extras):
    indices=np.asarray(f,dtype='<u4').reshape(-1); positions=np.asarray(p,dtype='<f4')
    normals=np.zeros_like(positions); tri=positions[f]; face=np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0])
    for i in range(3):np.add.at(normals,f[:,i],face)
    normals/=np.maximum(np.linalg.norm(normals,axis=1)[:,None],1e-20)
    blobs=[indices.tobytes(),positions.tobytes(),normals.astype('<f4').tobytes()]
    offsets=[0,len(blobs[0]),len(blobs[0])+len(blobs[1])]; binary=b''.join(blobs)
    doc={'asset':{'version':'2.0','generator':'Ricewind V10 independent-wig extraction'},'scene':0,'scenes':[{'nodes':[0]}],'nodes':[{'name':'Hinako_Independent_Bob','mesh':0}],
         'meshes':[{'name':'Hinako_Independent_Bob','primitives':[{'attributes':{'POSITION':1,'NORMAL':2},'indices':0,'material':0}]}],
         'materials':[{'name':'Hinako_Chestnut_Hair','doubleSided':True,'pbrMetallicRoughness':{'baseColorFactor':[.07,.035,.019,1],'metallicFactor':0,'roughnessFactor':.65}}],
         'buffers':[{'byteLength':len(binary)}],'bufferViews':[{'buffer':0,'byteOffset':offsets[i],'byteLength':len(blob)} for i,blob in enumerate(blobs)],
         'accessors':[{'bufferView':0,'componentType':5125,'count':len(indices),'type':'SCALAR','min':[int(indices.min())],'max':[int(indices.max())]},
                      {'bufferView':1,'componentType':5126,'count':len(positions),'type':'VEC3','min':positions.min(0).tolist(),'max':positions.max(0).tolist()},
                      {'bufferView':2,'componentType':5126,'count':len(normals),'type':'VEC3'}],
         'extras':extras}
    j=json.dumps(doc,separators=(',',':')).encode();j+=b' '*((-len(j))%4);binary+=b'\0'*((-len(binary))%4)
    out=struct.pack('<III',0x46546c67,2,28+len(j)+len(binary))+struct.pack('<II',len(j),0x4e4f534a)+j+struct.pack('<II',len(binary),0x004e4942)+binary
    path.parent.mkdir(parents=True,exist_ok=True);path.write_bytes(out)

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--input',default='src/assets/hinako-bob-raw-v10.glb');ap.add_argument('--output',default='src/assets/hinako-bob-clean-v10.glb');ap.add_argument('--report',default='validation-v10/hair-extraction.json');args=ap.parse_args()
    p,f,b=load_glb(pathlib.Path(args.input));parent=np.arange(len(p))
    def find(a):
        while parent[a]!=a:parent[a]=parent[parent[a]];a=parent[a]
        return a
    def union(a,b):
        a=find(a);b=find(b)
        if a!=b:parent[b]=a
    for a,b,c in f:union(a,b);union(a,c)
    comps=collections.defaultdict(list)
    for i,t in enumerate(f):comps[find(t[0])].append(i)
    ranked=sorted(comps.values(),key=len,reverse=True);filler=ranked[0];ids=np.unique(f[filler]);q=p[ids]
    edges=collections.Counter(tuple(sorted((int(t[j]),int(t[(j+1)%3])))) for t in f[filler] for j in range(3))
    assert len(filler)==1958 and len(ids)==981, 'Unexpected source component: inspect a different generation before extraction.'
    assert all(n==2 for n in edges.values()), 'The removed object must be the closed mannequin, not open strand patches.'
    assert len(ids)-len(edges)+len(filler)==2
    assert np.all(q.ptp(0)>.5) if hasattr(q,'ptp') else np.all(np.ptp(q,axis=0)>.5)
    mask=np.ones(len(f),bool);mask[filler]=False;keep=f[mask];used=np.unique(keep);mapping=np.zeros(len(p),np.uint32);mapping[used]=np.arange(len(used));out_p=p[used];out_f=mapping[keep]
    report={'sourceTask':'01a26899-5696-71b4-8e85-4cca5de67868','sourceSHA256':hashlib.sha256(b).hexdigest(),'sourceTriangles':len(f),'sourceComponents':len(comps),'removed':{'reason':'closed low-detail mannequin generated inside the independent wig reference','triangles':len(filler),'vertices':len(ids),'closedManifold':True,'eulerCharacteristic':2,'bounds':{'min':q.min(0).tolist(),'max':q.max(0).tolist()}},'retainedTriangles':len(out_f),'retainedVertices':len(out_p),'retainedComponents':len(comps)-1,'generatedTextureUsed':False,'fit':'original generator space; runtime or authoring fit is explicit'}
    save_glb(pathlib.Path(args.output),out_p,out_f,{'hinakoAsset':'independent-wig','sourceTask':report['sourceTask'],'mannequinRemoved':True})
    report['outputSHA256']=hashlib.sha256(pathlib.Path(args.output).read_bytes()).hexdigest();dest=pathlib.Path(args.report);dest.parent.mkdir(parents=True,exist_ok=True);dest.write_text(json.dumps(report,ensure_ascii=False,indent=2));print(json.dumps(report,ensure_ascii=False))

if __name__=='__main__':main()
