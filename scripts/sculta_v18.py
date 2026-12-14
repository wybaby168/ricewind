"""Transfer Sculta lofts to Blender morphs without remeshing a bound face."""
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory
import os
import numpy as np
from profile_v18 import smooth, protect_slivers


def load_forms():
    source = Path(__file__).resolve().parents[1]/'art/sculta/portrait.sculta'
    with TemporaryDirectory() as d:
        path = Path(d)/'portrait.obj'
        run([os.environ.get('SCULTA','sculta'),'eval','--strict','--scene','--out',str(path)],
            input=source.read_bytes(), check=True)
        forms = {}
        for line in path.read_text().splitlines():
            kind,*fields = line.split()
            if kind=='o':
                form=forms[fields[0]]=[]
            elif kind=='v':
                form.append(tuple(map(float,fields)))
    return {name:np.asarray(vertices) for name,vertices in forms.items()}


def relief(form,x,y,sigma):
    """Read anterior sections in mm. Smooth the depth over the station joins."""
    heights=np.unique(form[:,2])
    sections=[]
    for height in heights:
        ring=form[(form[:,2]==height)&(form[:,1]>=0)]
        assert len(ring)>=12
        section=ring[np.argsort(ring[:,0])]
        sections.append(np.interp(x,*section[:,:2].T,left=0,right=0))
    sections=np.asarray(sections)
    out=np.zeros_like(x)
    ids=np.arange(len(x))
    for k,weight in zip(range(-2,3),(1,4,6,4,1)):
        v=y+k*sigma
        i=np.searchsorted(heights,v).clip(1,len(heights)-1)
        t=(v-heights[i-1])/(heights[i]-heights[i-1])
        out+=weight/16*np.where((t>=0)&(t<=1),(1-t)*sections[i-1,ids]+t*sections[i,ids],0)
    return out


def layers(forms,p,tri,distance):
    x,y,z=p.T*1000
    u=abs(x)
    free=smooth(41,55,distance*1000)
    # Preserve the inner canthi, lip seal, nasal cavity and alar insertions.
    bridge=relief(forms['bridge'],x,y,1.60)
    bridge*=free*smooth(745,752,y)*(1-smooth(815,823,y))
    bridge*=smooth(82,102,z)*(1-smooth(9,16,u))
    cheek=relief(forms['malar'],u,y,2.5)
    cheek*=free*smooth(59,85,z)*smooth(16,28,u)*(1-smooth(48,59,u))
    cheek*=smooth(738,751,y)*(1-smooth(772,780,y))
    roll=relief(forms['lid'],u,y,.76)
    roll*=free*smooth(79,93,z)*smooth(21,26,u)*(1-smooth(40,46,u))
    roll*=smooth(785,789,y)*(1-smooth(793,795,y))
    # The scanned right orbit lies further behind the lid curve. Carry
    # the extra volume into the temple while leaving the inner wall fixed.
    orbit=relief(forms['orbit'],u,y,1.38)
    orbit*=free*smooth(77.2,84,z)*smooth(26,38,u)*(1-smooth(53,67,u))
    orbit*=smooth(779,788,y)*(1-smooth(814,824,y))*np.where(x<0,.66,1.)
    for name,amount in [('22  Sculta nasal dorsum and tip',bridge),
                        ('23  Sculta malar plane',cheek),
                        ('24  Sculta lower tarsal roll',roll),
                        ('25  Sculta lateral orbital cushion',orbit)]:
        delta=np.zeros_like(p)
        delta[:,2]=amount*.001
        safe=protect_slivers(p,tri,delta,depth_only=True)
        assert np.max(abs(safe[:,:2]))<1e-10, 'Tangential motion of a fixed landmark'
        yield name,safe
