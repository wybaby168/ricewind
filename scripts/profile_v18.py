"""Project registered Meshy shell samples onto the animated portrait.

All dimensions inside the field solvers are millimetres. Outputs are additive
shape-key deltas in the original Y-up metre coordinates, for either LOD.
"""
import numpy as np
def smooth(a,b,x):
    t=np.clip((x-a)/(b-a),0,1)
    return t*t*(3-2*t)

def sculpture(p,tri,distance):
    x,y,z=p.T*1000
    u=abs(x)
    d=distance*1000
    # Local axes follow the mandibular arch from menton to gonion.
    reach=85.-.011*u*u-.11*u
    offset=z-reach
    edge=690.7+.0049*u*u+.089*u+10.7*smooth(44,73,u)
    gate=(1-smooth(721,757,y))*smooth(11,37,z)*(1-smooth(67,75,u))
    gate*=smooth(40.7,54,d)
    # Chin pad and undercut. Keep movement out of the lower lip.
    chin=np.exp(-(u/30.)**2)
    pad=chin*(1-smooth(706,724,y))*smooth(55,84,z)
    tip=chin*(1-smooth(698,722,y))*smooth(63,89,z)
    # Soft highlight on the outer arch. The under-plane is turned in
    # towards the throat. Feather to zero at the pre-existing skin seam.
    arch=smooth(8,34,u)*(1-smooth(61,72,u))
    arch*=np.exp(-((y-edge-4)/13.)**2)
    ridge=np.exp(-((offset+1)/14.)**2)
    roll=np.exp(-((offset+21)/13.)**2)
    jaw=arch*ridge
    lateral=smooth(22,52,u)*(1-smooth(63,75,u))
    plane=lateral*np.exp(-((y-edge-11)/20.)**2)*np.exp(-((offset+10)/27.)**2)
    down=6.85*tip+3.1*jaw+.89*plane-2.2*arch*roll
    push=7.35*pad+3.25*jaw+1.20*plane-1.6*arch*roll
    widen=(1.95*plane+.52*jaw-1.65*arch*roll)*np.sign(x)
    # Keep the animated oral seal and its support triangles independent.
    gate*=1-(1-smooth(25,43,u))*smooth(75,90,z)*smooth(717,724,y)
    gate*=1-smooth(104,109,z)
    delta=np.stack((widen,-down,push),axis=1)*gate[:,None]*.001
    return fair(p,tri,distance,delta)


def fair(p,tri,distance,delta):
    x,y,z=p.T*1000
    u=abs(x)
    # Smooth vectors on the actual surface in mm, sharing mass across UV splits.
    a,b,c=p[tri].transpose(1,0,2)
    area=np.linalg.norm(np.cross(b-a,c-a),axis=1)
    mass=np.bincount(tri.ravel(),weights=np.repeat(area,3),minlength=len(p))
    # Ease the anterior pad into the mandibular body. Keep the lower lip free.
    plane=smooth(12,33,u)*(1-smooth(39,63,u))*np.exp(-((z-66)/24)**2-((y-713)/16)**2)
    taper=smooth(40.65,54,distance*1000)
    delta[:,1]+=taper*(.0014*smooth(29,50,u)-.0019*plane)*(1-smooth(706.,741.,y))*smooth(26,54,z)*(1-smooth(60,69,u))
    delta[:,0]-=.0018*np.sign(x)*taper*np.exp(-((u-55)/13)**2-((y-728)/15)**2)*smooth(16.,45.,z)*(1-smooth(65,72,u))*smooth(12,25,u)*(1-smooth(747,756,y))
    out=delta.copy()
    active=(np.linalg.norm(delta,axis=1)>1.e-9)&(distance>.04065)
    for i in np.flatnonzero(active):
        dx=p-p[i]
        dr=np.einsum('ij,ij->i',dx,dx)
        sigma=.0052+.0022*smooth(6,31,u[i])
        near=dr<(3*sigma)**2
        w=mass[near]*np.exp(-.5*dr[near]/sigma**2)
        soft=(w@delta[near])/w.sum()
        blend=.36+.48*smooth(9,31,u[i])
        weight=taper[i]*smooth(9,28,z[i])*(1-smooth(65,73,u[i]))*(1-smooth(737,757,y[i]))
        weight*=1-smooth(716,724,y[i])*(1-smooth(25,44,u[i]))*smooth(67,90,z[i])
        out[i]=(delta[i]*(1-blend)+soft*blend)*weight
    out[~active]=0
    return out

def field(p,n,distance,cage):
    x,y,z=p.T*1000
    u=abs(x)
    # Three control regions share a continuous signed offset from the scan.
    # The middle of the face, active lip line and ear attachments stay put.
    d=distance*1000
    gate=smooth(40.65,54.5,d)*smooth(6.,30.,z)*(1-smooth(66.,74.,u))
    gate*=1-smooth(723.,758.,y)
    gate*=1-(1-smooth(23.,52.,u))*smooth(63,87,z)*smooth(714,723.5,y)
    gate*=1-smooth(104,108,z)
    return project(p,n,cage,gate,5.4,8.,9.)


def project(p,n,cage,gate,sigma,lower,upper):
    # Signed point-to-plane offsets with a soft normal compatibility test.
    x,y,z=p.T*1000
    u=abs(x)
    projection=np.zeros_like(p)
    for i in np.flatnonzero(gate>0.0005):
        v0=np.array([u[i],y[i],z[i]])
        dv=cage[:,:3]-v0
        v1=n[i]*[np.sign(x[i]),1,1]
        dist2=np.einsum('ij,ij->i',dv,dv)
        near=dist2<(4.45*sigma)**2
        weight=np.exp(-dist2[near]/(2*sigma**2))
        normal=cage[near,3:]
        weight*=smooth(-.55,.49,normal@v1)
        if weight.sum()<.05: continue
        weight/=weight.sum()
        a=weight@normal
        a/=max(1e-6,np.linalg.norm(a))
        offset=np.sum(dv[near]*normal,axis=1)
        scalar=weight@offset
        projection[i]=np.clip(scalar,-lower,upper)*a
        projection[i,0]*=np.sign(x[i])*smooth(0,6,u[i])
    return projection*gate[:,None]*.001

def fit_profile(p,tri,distance,n,cage):
    x,y,z=p.T*1000
    u=abs(x)
    analytic=sculpture(p,tri,distance)
    shell=field(p+analytic*.73,n,distance,cage)
    influence=.70*smooth(12,47,u)+.14
    delta=analytic*(1-.22*influence[:,None])+shell*influence[:,None]
    # Fan out the chin pad along the mandibular plane, then blend towards
    # the tighter surface below the ramus rather than towards the cheek.
    delta[:,1]-=.00188*np.exp(-(u/27)**2-((z-81)/13)**2)*smooth(41,55,distance*1000)*(1-smooth(699,710,y))
    delta=fair(p,tri,distance,delta)
    # Round the submental transition in profile. Broaden the underside
    # independently from the labiomental groove and the neck blend.
    x,y,z=(p+delta).T*1000
    u=abs(x)
    free=smooth(41.,57.,distance*1000)
    base=free*(1-smooth(694,707,y))*smooth(50,70,z)
    pad=np.exp(-((z-79)/9.65)**2-(u/20)**2)
    delta[:,1]-=.00197*pad*base
    # Ease the two turns at the sides of the chin into one convex arc.
    edge=free*(1-smooth(699,721,y))*smooth(37,66,z)
    edge*=1-smooth(41,54,u)
    hollow=np.exp(-((u-32)/8.5)**2)
    point=np.exp(-((u-20)/6.5)**2)
    delta[:,1]+=edge*(.00125*point-.00169*hollow)
    delta[:,2]+=.00121*free*np.exp(-(u/19)**2-((y-712)/8)**2)*smooth(89,99,z)*(1-smooth(716,723,y))
    return delta

def relief(p,n,distance,cage,ear):
    x,y,z=p.T*1000
    u=abs(x)
    if ear:
        gate=smooth(76,83,u)*(1-smooth(94,98,u))
        gate*=smooth(-36,-28,z)*(1-smooth(-2,6,z))
        gate*=smooth(751,764,y)*(1-smooth(801,813,y))
        sigma,limit=2.55,.85
    else:
        # Exclude lashes, the orbital aperture, the vermilion border and
        # the smile line. Taper to zero across the nasolabial transition.
        gate=smooth(48,76,z)*(1-smooth(56,65,u))
        gate*=smooth(716,743,y)*(1-smooth(777,784,y))
        gate*=np.maximum(smooth(29,47,u),smooth(746,758,y))
        gate*=1-smooth(777,780,y)*smooth(12,19,u)*(1-smooth(48,55,u))
        sigma,limit=4.35,1.34
    gate*=smooth(41,55,distance*1000)
    delta=project(p,n,cage,gate,sigma,limit,limit)
    # Fair the offsets, not the landmarks. Avoid transferring generated
    # ridges over the living face or bridging opposite sides of a fold.
    unique,first,inv=np.unique(p,axis=0,return_index=True,return_inverse=True)
    out=delta[first].copy()
    for j in np.flatnonzero(gate[first]>0):
        i=first[j]
        dp=unique-p[i]
        r2=np.einsum('ij,ij->i',dp,dp)/(sigma*.00069)**2
        local=r2<9
        weights=np.exp(-.5*r2[local])*smooth(-.3,.72,n[first[local]]@n[i])
        out[j]=gate[i]*(weights@delta[first[local]])/max(1.e-8,weights.sum())
    return out[inv.ravel()]


def layers_for(path,p,n,tri,distance):
    with np.load(path,allow_pickle=False) as study:
        jaw=protect_slivers(p,tri,fit_profile(p,tri,distance,n,study['jaw']))
        yield '18  Meshy - chin and mandibular arch',jaw
        face=relief(p+jaw,n,distance,study['face'],False)
        yield '19  Meshy 4K - malar and nasal planes',protect_slivers(p+jaw,tri,face)
        yield '20  Meshy 4K - helix and concha',protect_slivers(p,tri,relief(p,n,distance,study['pinna'],True))


def protect_slivers(p,tri,offset,*,depth_only=False):
    # The concha and alar folds have nearly collinear triangles. Correct the smallest
    # set of offsets that preserves the winding on the original topology.
    def cross(v):
        a,b,c=v[tri].transpose(1,0,2)
        return np.cross(b-a,c-a)
    ref=cross(p)
    length=np.linalg.norm(ref,axis=1)
    direction=ref/np.maximum(length[:,None],1.e-18)
    candidate=p+offset
    active=np.any(offset!=0,axis=1)
    for _ in range(25):
        area=np.sum(direction*cross(candidate),axis=1)
        bad=np.flatnonzero((area<.18*length)&active[tri].any(axis=1))
        if not len(bad):
            return candidate-p
        for i in bad:
            ids=tri[i]
            a,b,c=candidate[ids]
            gradient=np.cross(np.array([b-c,c-a,a-b]),direction[i])
            if depth_only: gradient[:,:2]=0
            gradient[~active[ids]]=0
            step=(.36*length[i]-area[i])/max(np.sum(gradient**2),1.e-24)
            for j,g in zip(ids,gradient):
                candidate[(p==p[j]).all(axis=1)]+=step*g
    raise ValueError("Unresolved triangle fold during shape transfer")


def finish(p,tri,distance,rounding=1.,fullness=1.):
    """Return a continuous, bilateral finishing pass on the fitted volume."""
    x,y,z=p.T*1000.
    u=abs(x)
    # Spread the chin pad back toward the throat without pulling the neck
    # ring. Turn its anterior edge up, rounding the chin in both views.
    free=smooth(40.70,46.,distance*1000.)
    pad=free*(1-smooth(694.,708.,y))*smooth(62.,72.,z)
    pad*=np.exp(-(u/23.)**2)
    lift=1.16*np.exp(-((z-96.)/8.6)**2)
    fall=2.36*np.exp(-((z-74.5)/9.1)**2)
    delta=np.zeros_like(p)
    delta[:,1]=rounding*(lift-fall)*pad
    # The outline of the mental eminence continues into the anterior jaw.
    edge=free*(1-smooth(699.,723.,y))*smooth(50.,74.,z)
    delta[:,1]-=rounding*1.41*edge*np.exp(-((u-25.)/10.)**2)
    # Fill the cheeks above the arch. Keep the canthi and expression mask
    # clear, and stay inside the existing outline at the ear.
    malar=np.exp(-((u-48.)/17.)**2-((y-755.)/30.)**2)
    malar*=free*smooth(27.,44.,u)*(1-smooth(54.,65.,u))
    malar*=smooth(49.,72.,z)*(1-smooth(772.,779.,y))*smooth(711.,735.,y)
    delta[:,0]=fullness*1.34*malar*np.sign(x)
    delta[:,2]=fullness*1.33*malar
    delta[:,1]-=fullness*.48*malar
    return protect_slivers(p,tri,delta*.001)
