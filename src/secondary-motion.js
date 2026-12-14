/* Hinako: restrained secondary motion on the actual Meshy skin.
 * Positions are updated in the same geometry used by the colour and shadow passes.
 * This is a bounded garment/strand approximation, not a cloth solver.
 */
(function(){
  'use strict';
  const SOURCE_HEIGHT=1.9013540148735046,SOURCE_MIN_Y=-.9502626657485962,SOURCE_CENTER_Z=.0027272470593452454;
  const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
  const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
  const mix=(a,b,t)=>a+(b-a)*t;
  const finite=(x,f=0)=>Number.isFinite(x)?x:f;

  window.createHinakoSecondaryMotion=function(T,options={}){
    const root=options.root,actor=options.actorRoot||root,bones=options.bones||{};
    if(!root||!actor)throw new Error('Hinako secondary motion needs its model and actor roots.');
    const height=options.height||1.585,metresPerCanonical=height/SOURCE_HEIGHT;
    const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),M=()=>new T.Matrix4();
    root.updateWorldMatrix(true,true);actor.updateWorldMatrix(true,true);
    const meshes=options.meshes||(()=>{const a=[];root.traverse(o=>{if(o.isMesh&&o.geometry?.attributes.position)a.push(o);});return a;})();
    const rootInverse=M().copy(root.matrixWorld).invert(),bounds=new T.Box3(),point=V();
    for(const mesh of meshes){const map=M().multiplyMatrices(rootInverse,mesh.matrixWorld),a=mesh.geometry.attributes.position;for(let i=0;i<a.count;i++)bounds.expandByPoint(point.fromBufferAttribute(a,i).applyMatrix4(map));}
    const rawHeight=Math.max(.001,bounds.max.y-bounds.min.y),canonScale=SOURCE_HEIGHT/rawHeight;
    const rootToCanonical=M().set(canonScale,0,0,-(bounds.min.x+bounds.max.x)*.5*canonScale,0,canonScale,0,SOURCE_MIN_Y-bounds.min.y*canonScale,0,0,canonScale,SOURCE_CENTER_Z-(bounds.min.z+bounds.max.z)*.5*canonScale,0,0,0,1);
    const textures=new Map(),records=[];
    let quality=options.quality||'high',accumulator=0,normalAccumulator=0,disposed=false,smoothedRide=0,hasPose=false;
    const stats={method:'bounded CPU garment and hair deformation with measured head clearance',vertices:0,activeVertices:0,hairVertices:0,skirtVertices:0,collarVertices:0,protectedFaceVertices:0,protectedFaceMoving:0,crownMoving:0,waistMoving:0,rewrittenSkirtWeights:0,updates:0,normalUpdates:0,updatedRecords:0,skippedHiddenRecords:0,visibleActiveVertices:0,reactivatedRecords:0,hairClearanceClamps:0,maxWindMetres:0,maxWindByRegionMetres:{hair:0,skirt:0,collar:0},maxGarmentCorrectionMetres:0,normalization:{height,sourceHeight:SOURCE_HEIGHT,rawHeight},quality};
    const flow={x:0,z:0,speed:0,windX:0,windZ:0,strength:0,gust:1,time:0,ride:0,run:0,walk:0};
    stats.flow=flow;stats.tieVertices=0;stats.maxWindByRegionMetres.tie=0;
    function recordVisible(mesh){for(let node=mesh;node;node=node.parent)if(!node.visible)return false;return true;}

    function colorSampler(mesh){
      if(typeof options.sampleColor==='function')return i=>options.sampleColor(mesh,i);
      const mat=Array.isArray(mesh.material)?mesh.material[0]:mesh.material,texture=mat?.map;
      if(!texture)return null;
      const cacheKey=texture.uuid+':'+mesh.geometry.uuid;
      if(textures.has(cacheKey))return textures.get(cacheKey);
      const source=texture.image||texture.source?.data,uv=mesh.geometry.attributes.uv;
      if(!source||!uv){textures.set(cacheKey,null);return null;}
      let data,width,height,channels,divisor=255;
      if(source.data&&source.width&&source.height){data=source.data;width=source.width;height=source.height;channels=Math.round(data.length/(width*height));if(data instanceof Float32Array||data instanceof Float64Array)divisor=1;}
      else if(typeof document!=='undefined'){
        try{width=Math.min(1024,source.width||source.videoWidth);height=Math.max(1,Math.round((source.height||source.videoHeight)*width/(source.width||source.videoWidth)));const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;const context=canvas.getContext('2d',{willReadFrequently:true});context.drawImage(source,0,0,width,height);data=context.getImageData(0,0,width,height).data;channels=4;}catch{}
      }
      if(!data||!width||!height||channels<3){textures.set(cacheKey,null);return null;}
      const sampler=i=>{let u=uv.getX(i),v=uv.getY(i);if(texture.flipY)v=1-v;const x=Math.round(clamp(u)*(width-1)),y=Math.round(clamp(v)*(height-1)),k=(y*width+x)*channels;return[data[k]/divisor,data[k+1]/divisor,data[k+2]/divisor];};
      textures.set(cacheKey,sampler);return sampler;
    }

    function classify(x,y,z,color){
      const ax=Math.abs(x),v=Math.max(...(color||[.8,.8,.8])),r=color?.[0]??.8,g=color?.[1]??.8,b=color?.[2]??.8;
      const protectedFace=y>.635&&y<.865&&z>-.015&&ax<.105;
      // The cheek/eye region and an ellipse around each ear are never wind-driven.
      const ear=Math.pow((ax-.112)/.028,2)+Math.pow((y-.779)/.071,2)+Math.pow((z+.006)/.049,2)<1.0;
      const rear=1-smooth(-.075,-.025,z),side=smooth(.087,.111,ax)*(1-smooth(.025,.075,z));
      const fringe=color?smooth(.848,.872,y)*smooth(.035,.075,z):0;
      const hairColour=color?1-smooth(.48,.72,v):1;
      let hair=smooth(.641,.695,y)*(1-smooth(.878,.930,y))*Math.max(rear,side,fringe)*hairColour;
      if(protectedFace||ear)hair=0;
      // Include the white piping in the geometric back-collar patch.
      const collar=smooth(.445,.482,y)*(1-smooth(.598,.645,y))*(1-smooth(.143,.184,ax))*(1-smooth(-.091,-.062,z));
      const navy=color?(1-smooth(.46,.65,v))*smooth(.65,.94,b/Math.max(.02,r)):1;
      const skirtProgress=clamp((.185-y)/.469),radius=Math.hypot(x/(.153+.090*skirtProgress),(z+.012)/(.105+.075*skirtProgress));
      // The pleated outer shell is fabric even at pale atlas highlights. Keeping
      // those vertices on thigh weights would open slits as the knees rise.
      const skinColour=color?smooth(.025,.070,r-b)*smooth(1.03,1.12,r/Math.max(.02,g)):0;
      const shell=color?Math.max(navy*smooth(.61,.76,radius),smooth(.76,.88,radius))*(1-skinColour):smooth(.89,1.0,radius);
      const skirtRegion=smooth(-.301,-.270,y)*(1-smooth(.177,.221,y))*(1-smooth(.238,.269,ax))*shell;
      const skirt=skirtRegion*Math.pow(smooth(.035,.97,skirtProgress),1.55);
      return{hair:clamp(hair),skirt:clamp(skirt),collar:clamp(collar),skirtRegion:clamp(skirtRegion),skirtProgress,protectedFace,ear};
    }

    for(const mesh of meshes){
      const originalGeometry=mesh.geometry,geometry=originalGeometry.clone();mesh.geometry=geometry;
      const p=geometry.attributes.position,n=geometry.attributes.normal;
      if(!n)geometry.computeVertexNormals();
      const normals=geometry.attributes.normal,base=p.array.slice(),baseNormal=normals.array.slice();
      p.setUsage(T.DynamicDrawUsage);normals.setUsage(T.DynamicDrawUsage);
      const toCanonical=M().multiplyMatrices(rootToCanonical,M().multiplyMatrices(rootInverse,mesh.matrixWorld)),fromCanonical=toCanonical.clone().invert();
      const canonical=new Float32Array(p.count*3),weights=new Float32Array(p.count*3),regions=new Float32Array(p.count),progress=new Float32Array(p.count),poseParameters=new Float32Array(p.count*9),protectedSet=new Uint8Array(p.count),weld=new Map(),sampler=colorSampler(mesh);
      const originalSkinIndex=geometry.attributes.skinIndex,originalSkinWeight=geometry.attributes.skinWeight,explicitHairTips=geometry.attributes.hinakoHairTipWeight,skinOnly=!!mesh.userData.hinakoSkinOnly;
      const tieWeights=!explicitHairTips&&!skinOnly?new Float32Array(p.count):null;
      const armBones=new Set((mesh.skeleton?.bones||[]).map((bone,index)=>/arm|hand|finger|thumb|index|middle|ring|pinky/i.test(bone.name)?index:-1).filter(index=>index>=0));
      for(let i=0;i<p.count;i++){
        point.fromBufferAttribute(p,i).applyMatrix4(toCanonical);canonical.set([point.x,point.y,point.z],i*3);
        const colour=sampler?.(i),c=classify(point.x,point.y,point.z,colour);
        if(tieWeights&&point.y>.30&&point.y<.477&&Math.abs(point.x)<.054&&point.z>.126){
          // The red tails project from the shirt. At the knot their backs
          // merge into it, so leave that shared patch attached to the chest.
          const red=colour?smooth(.035,.13,colour[0]-Math.max(colour[1],colour[2])):0;
          const shell=Math.max(smooth(.140,.148,point.z),red*smooth(.128,.142,point.z));
          const along=clamp((.476-point.y)/.159);
          tieWeights[i]=shell*along*along*(1-smooth(.041,.054,Math.abs(point.x)));
        }
        // Independent V10 hair modules have authored root/tip weights. The face
        // atlas no longer decides whether a strand can move; skin/scalp stay fixed.
        if(explicitHairTips){c.hair=clamp(explicitHairTips.getX(i));c.skirt=c.skirtRegion=c.collar=0;c.protectedFace=false;c.ear=false;}
        else if(skinOnly){c.hair=c.skirt=c.skirtRegion=c.collar=0;c.protectedFace=true;}
        // Fingers in the source A-pose lie beside the skirt. Baked shadows on skin
        // must not turn them into fabric when the hands move to the handlebars.
        if(originalSkinIndex&&originalSkinWeight){let armWeight=0;for(let k=0;k<4;k++)if(armBones.has(originalSkinIndex.array[i*4+k]))armWeight+=originalSkinWeight.array[i*4+k];if(armWeight>.045)c.skirt=c.skirtRegion=0;}
        weights.set([c.hair,c.skirt,c.collar],i*3);regions[i]=c.skirtRegion;progress[i]=c.skirtProgress;protectedSet[i]=c.protectedFace?1:0;
        const v=c.skirtProgress,angle=Math.atan2(point.x/(.153+.090*v),(point.z+.012)/(.105+.075*v)),cos=Math.cos(angle);poseParameters.set([Math.pow(Math.max(0,cos),.72),Math.pow(Math.max(0,-cos),1.2),Math.sin(angle),Math.pow(v,1.3),Math.pow(v,1.32),Math.pow(v,1.15),Math.pow(v,1.13),smooth(.015,.20,v),smooth(.035,.23,v)],i*9);
        const key=[Math.round(point.x*1e5),Math.round(point.y*1e5),Math.round(point.z*1e5)].join(',');if(!weld.has(key))weld.set(key,[]);weld.get(key).push(i);
      }
      // Coincident UV seams receive the same motion, so a texture seam cannot split the skin.
      for(const ids of weld.values())if(ids.length>1){let h=1,s=0,c=0,sr=0,protect=0;for(const i of ids){h=Math.min(h,weights[i*3]);s=Math.max(s,weights[i*3+1]);c=Math.max(c,weights[i*3+2]);sr=Math.max(sr,regions[i]);protect|=protectedSet[i];}for(const i of ids){weights.set([protect?0:h,s,c],i*3);regions[i]=sr;protectedSet[i]=protect;}}
      if(tieWeights)for(const ids of weld.values())if(ids.length>1){
        let w=0;for(const i of ids)w=Math.max(w,tieWeights[i]);
        if(w>0)for(const i of ids)tieWeights[i]=w;
      }
      const active=[],stationary=[],skirt=[],skinIndex=geometry.attributes.skinIndex,skinWeight=geometry.attributes.skinWeight,hipsIndex=mesh.skeleton?.bones.indexOf(bones.hips)??-1;
      for(let i=0;i<p.count;i++){
        const j=i*3,h=weights[j],s=weights[j+1],c=weights[j+2],sr=regions[i];
        if(h>.001)stats.hairVertices++;if(s>.001)stats.skirtVertices++;if(c>.001)stats.collarVertices++;
        if(protectedSet[i]){stats.protectedFaceVertices++;if(h+s+c>.001)stats.protectedFaceMoving++;}
        if(canonical[j+1]>.93&&h>.001)stats.crownMoving++;
        if(canonical[j+1]>.18&&s>.001)stats.waistMoving++;
        const tie=tieWeights?.[i]||0;if(tie>.0001)stats.tieVertices++;
        if(h+s+c+tie>.0001||sr>.35)active.push(i);else stationary.push(i);
        if(sr>.35){skirt.push(i);if(hipsIndex>=0&&skinIndex&&skinWeight){skinIndex.setXYZW(i,hipsIndex,0,0,0);skinWeight.setXYZW(i,1,0,0,0);stats.rewrittenSkirtWeights++;}}
      }
      if(skinIndex&&skinWeight&&hipsIndex>=0){skinIndex.needsUpdate=true;skinWeight.needsUpdate=true;}
      geometry.setAttribute('secondaryWeights',new T.BufferAttribute(weights,3));
      geometry.computeBoundingSphere();if(geometry.boundingSphere)geometry.boundingSphere.radius+=.15/Math.max(.001,options.normalizeScale||1);
      const welded=[...weld.values()].filter(x=>x.length>1),activeWeld=welded.filter(ids=>ids.some(i=>weights[i*3]+weights[i*3+1]+weights[i*3+2]>.001||regions[i]>.35||tieWeights?.[i]>.0001));
      // One phase per cross section of a Blender guide. The two sides of
      // a wisp must bend together even when its last row is subpixel thin.
      const hairPhase=mesh.userData.hinakoIndependentWig&&geometry.userData.guides&&active.length&&
        geometry.attributes.hinakoHairCollisionBudget?hairRows(mesh,geometry,active):null;
      const record={mesh,geometry,originalGeometry,base,baseNormal,canonical,weights,regions,progress,poseParameters,protectedSet,active,stationary,skirt,hipsIndex,toCanonical,fromCanonical,waistGeometry:V(0,.185,-.012).applyMatrix4(fromCanonical),weld:welded,activeWeld,hairPhase,hairCollisionBudget:geometry.attributes.hinakoHairCollisionBudget,hipsToActor:M(),actorToHips:M(),headInverse:new T.Matrix3(),collarInverse:new T.Matrix3(),plainToActor:M(),wasVisible:recordVisible(mesh),visibleNow:recordVisible(mesh),reactivated:false,updates:0};
      record.tieWeights=tieWeights;
      if(skirt.length){
        record.pleatDepth=new Float32Array(p.count);
        for(const i of skirt){
          const v=progress[i],j=i*3;
          const radius=Math.hypot(canonical[j]/(.153+.090*v),(canonical[j+2]+.012)/(.105+.075*v));
          record.pleatDepth[i]=clamp((radius-(1.08-.15*v))*.073,-.005,.012);
        }
      }
      // The collar and tie move in the torso's own frame. Convert metres
      // to rest-mesh units, then let the existing chest weights bend them.
      record.fabricBasis=new T.Matrix3().setFromMatrix4(fromCanonical).multiplyScalar(1/metresPerCanonical);
      records.push(record);stats.vertices+=p.count;stats.activeVertices+=active.length;
      mesh.userData.hinakoSecondaryMotion={vertices:p.count,activeVertices:active.length,skirtVertices:skirt.length,faceFixed:true,crownFixed:true};
    }
    // Splitting a continuous hairstyle into independent render meshes must not
    // introduce a lighting seam when each section recomputes its wind normals.
    // Only weld authored-smooth normals; genuine sharp strand folds stay sharp.
    const crossHairMap=new Map();
    for(const record of records){if(!record.mesh.userData.hinakoHairMaterial||!record.geometry.attributes.hinakoHairTipWeight)continue;const c=record.geometry.attributes.hinakoCanonical,n=record.baseNormal;if(!c)continue;
      for(let i=0;i<c.count;i++){const key=record.mesh.userData.hinakoHeadLod+'|'+[c.getX(i),c.getY(i),c.getZ(i)].map(v=>Math.round(v*1e6)).join('/')+'|'+[n[i*3],n[i*3+1],n[i*3+2]].map(v=>Math.round(v*1e4)).join('/');if(!crossHairMap.has(key))crossHairMap.set(key,[]);crossHairMap.get(key).push({record,i});}
    }
    const crossHairWelds=[...crossHairMap.values()].filter(group=>new Set(group.map(v=>v.record.mesh.uuid)).size>1);crossHairMap.clear();stats.crossModuleNormalWelds=crossHairWelds.length;
    const actorInverse=M(),temporary=M(),boneTransform=M(),skinLocal=M(),waist=V(),baseActor=V(),target=V(),delta=V(),normalVector=V(),normalSum=V(),hip=V(),knee=V(),capsules=[];

    function skinToActor(record,bone,out){
      out.multiplyMatrices(actorInverse,record.mesh.matrixWorld);
      const skeleton=record.mesh.skeleton,index=bone?skeleton?.bones.indexOf(bone):-1;
      if(index>=0){boneTransform.multiplyMatrices(bone.matrixWorld,skeleton.boneInverses[index]);skinLocal.multiplyMatrices(record.mesh.bindMatrixInverse,boneTransform).multiply(record.mesh.bindMatrix);out.multiply(skinLocal);}
      return out;
    }
    function currentCapsules(speed){
      capsules.length=0;
      // The generated upper-leg surface is wider than its Mixamo joint radius,
      // especially in a bent pose. The envelope includes that skinning bulge.
      const activity=Math.max(smoothedRide,smooth(.35,1.8,Math.abs(speed)));
      for(const side of ['left','right']){const upper=bones[side+'UpLeg'],lower=bones[side+'Leg'];if(!upper||!lower)continue;upper.getWorldPosition(hip).applyMatrix4(actorInverse);lower.getWorldPosition(knee).applyMatrix4(actorInverse);capsules.push({a:hip.clone(),b:knee.clone(),radius:mix(.092,.119,activity)*height/1.585});}
    }
    function outerCapsuleRadius(capsule,px,py,pz,rx,rz){
      const ax=capsule.a.x,ay=capsule.a.y,az=capsule.a.z,bx=capsule.b.x,by=capsule.b.y,bz=capsule.b.z,r=capsule.radius;
      const dx=bx-ax,dy=by-ay,dz=bz-az,len=Math.hypot(dx,dy,dz)||1,ux=dx/len,uy=dy/len,uz=dz/len;
      const ox=px-ax,oy=py-ay,oz=pz-az,du=rx*ux+rz*uz,ou=ox*ux+oy*uy+oz*uz;
      const qx=rx-ux*du,qy=-uy*du,qz=rz-uz*du,vx=ox-ux*ou,vy=oy-uy*ou,vz=oz-uz*ou;
      const aa=qx*qx+qy*qy+qz*qz,bb=qx*vx+qy*vy+qz*vz,cc=vx*vx+vy*vy+vz*vz-r*r,disc=bb*bb-aa*cc;
      let outer=0;
      if(aa>1e-9&&disc>=0){const t=(-bb+Math.sqrt(disc))/aa,s=ou+t*du;if(t>0&&s>=0&&s<=len)outer=t;}
      for(const end of [capsule.a,capsule.b]){const ex=px-end.x,ey=py-end.y,ez=pz-end.z,b=ex*rx+ez*rz,c=ex*ex+ey*ey+ez*ez-r*r,d=b*b-c;if(d>=0)outer=Math.max(outer,-b+Math.sqrt(d));}
      return outer;
    }
    function keepOutsideThighs(p,amount,fold){
      const dx=p.x-waist.x,dz=p.z-waist.z,length=Math.hypot(dx,dz);if(length<1e-6)return 0;
      const rx=dx/length,rz=dz/length;let outer=0;
      for(const capsule of capsules)outer=Math.max(outer,outerCapsuleRadius(capsule,waist.x,p.y,waist.z,rx,rz));
      // Preserve the inner/outer order of the pleats under compression.
      // Sending every fold to the exact same radius produces depth flicker.
      const gap=outer+.011+fold-length;
      const correction=Math.min(.32,gap<-.006?0:gap>.006?gap:(gap+.006)**2/.024)*amount;
      p.x+=rx*correction;p.z+=rz*correction;return correction;
    }
    function avoidThighs(p,amount,maxCorrection){
      let total=0;
      for(const capsule of capsules){const ax=capsule.a.x,ay=capsule.a.y,az=capsule.a.z,dx=capsule.b.x-ax,dy=capsule.b.y-ay,dz=capsule.b.z-az,den=dx*dx+dy*dy+dz*dz,t=clamp(((p.x-ax)*dx+(p.y-ay)*dy+(p.z-az)*dz)/Math.max(1e-8,den));let nx=p.x-ax-t*dx,ny=p.y-ay-t*dy,nz=p.z-az-t*dz,d=Math.hypot(nx,ny,nz);if(d<capsule.radius){if(d<1e-6){nx=p.x>=waist.x?1:-1;ny=0;nz=.3;d=Math.hypot(nx,ny,nz);}const correction=Math.min(maxCorrection,capsule.radius-d)*amount;p.x+=nx/d*correction;p.y+=ny/d*correction;p.z+=nz/d*correction;total+=correction;}}
      return total;
    }
    function hairRows(mesh,geometry,active){
      const {uv,hinakoCanonical:c}=geometry.attributes,rows=[];
      const fringe=mesh.userData.hinakoHairModule==='fringe';
      let nextGuide=0,phase=0;
      for(let k=0;k<active.length;){
        const first=active[k++],t=uv.getY(first),layer=Math.floor(uv.getX(first)*4);
        if(first>=nextGuide){
          // Use the guide tip as a stable seed, shared across LODs. A small
          // offset decorrelates neighbouring flyaways more than dense locks.
          nextGuide=first+1;
          while(nextGuide<uv.count&&uv.getY(nextGuide)>=uv.getY(nextGuide-1))nextGuide++;
          const end=nextGuide-1,x=c.getX(end),z=c.getZ(end);
          phase=x*19+z*14+(.24+.26*layer)*Math.sin(x*349+z*191);
        }
        while(k<active.length&&active[k]===active[k-1]+1&&uv.getY(active[k])===t)k++;
        const last=active[k-1],x=.5*(c.getX(first)+c.getX(last)),z=.5*(c.getZ(first)+c.getZ(last))+.025;
        const radius=Math.hypot(x,z)||1,angle=phase-t*(1.1+layer*.28);
        const sweep=fringe?2*smooth(-.021,.057,x)-1:0;
        rows.push(first,last,(fringe?4:0)+layer,x/radius,z/radius,
          Math.sin(angle),Math.cos(angle),(.22+.78*t)*(.57+.20*layer),sweep);
      }
      return new Float32Array(rows);
    }

    function createHairDynamics(){
      // Shared modes rather than one spring per vertex. Short fringe responds
      // sooner than the heavier bob. Outer wisps have less damping.
      const modes=Array.from({length:8},(_,i)=>{
        const layer=i%4;
        return {omega:(i>=4?19:12)+layer*1.6,damping:.82-.086*layer,
          position:new Float64Array(4),velocity:new Float64Array(4),wave:0,sin:0,cos:1,ripple:0};
      });
      const guides=records.filter(r=>r.hairPhase);
      // Distal bones stop before the fingertip surface. Sample their actual
      // skinned pads, keeping vertex indices only, never a second hand mesh.
      const pads=[],brushCentre=V(),candidate=V(),toHair=M(),bodyToHair=M();
      const brush=stats.brush={weight:0,gapMetres:null};
      let brushVelocity=0;
      if(guides.length)for(const r of records){
        const {skinIndex,skinWeight}=r.geometry.attributes;
        if(!skinWeight||!r.mesh.skeleton||r.mesh.userData.hinakoMeshyHead)continue;
        const byJoint=r.mesh.skeleton.bones.map(b=>/LeftHand(Index|Middle|Ring|Thumb)3$/.test(b.name)?{mesh:r.mesh,ids:[],point:V()}:null);
        if(!byJoint.some(Boolean))continue;
        for(let i=0;i<skinIndex.count;i++)for(let j=0;j<4;j++){
          const pad=byJoint[skinIndex.getComponent(i,j)];
          if(pad&&skinWeight.getComponent(i,j)>.42){pad.ids.push(i);break;}
        }
        for(const pad of byJoint)if(pad?.ids.length)pads.push(pad);
      }
      function brushContact(dt,frame,weight){
        brush.gapMetres=null;
        let pressure=0;
        if(weight>.82&&pads.length){
          // Both the fingertips and the strands are in head bind space.
          // A gesture alone cannot bend the hair when the hand misses.
          toHair.multiplyMatrices(frame,actorInverse);
          for(const pad of pads){
            bodyToHair.multiplyMatrices(toHair,pad.mesh.matrixWorld);
            pad.point.x=Infinity;
            for(const i of pad.ids){
              pad.mesh.getVertexPosition(i,candidate).applyMatrix4(bodyToHair);
              if(candidate.x<pad.point.x)pad.point.copy(candidate);
            }
          }
          let gapSq=Infinity,closest=null;
          for(const r of guides){
            if(!r.visibleNow||!['fringe','side-right'].includes(r.mesh.userData.hinakoHairModule))continue;
            const a=r.geometry.attributes.position.array;
            for(const pad of pads){
              const p=pad.point;
              for(let k=0;k<r.active.length;k++){
                const j=r.active[k]*3,dx=a[j]-p.x;
                if(dx*dx>gapSq)continue;
                const dy=a[j+1]-p.y,dz=a[j+2]-p.z,d=dx*dx+dy*dy+dz*dz;
                if(d<gapSq){gapSq=d;closest=p;}
              }
            }
          }
          if(closest){
            brush.gapMetres=Math.sqrt(gapSq)*scale;
            // Pad samples lie just behind the skinned surface. Allow for
            // the space between guide rows before the fingers disengage.
            pressure=1-smooth(.0048,.0085,brush.gapMetres);
            if(pressure>0)brushCentre.lerp(closest,brush.weight>.01?1-Math.exp(-dt*24):1);
          }
        }
        const count=Math.ceil(dt*120),step=dt/count;
        for(let i=0;i<count;i++){
          brushVelocity+=step*(420*(pressure-brush.weight)-21*brushVelocity);
          brush.weight+=step*brushVelocity;
        }
        if(!pressure&&Math.abs(brush.weight)+Math.abs(brushVelocity)<.001)brush.weight=brushVelocity=0;
      }
      const air=V(),forward=V(),head=V(),drive=new Float64Array(4);
      let lastYaw=0,lastY=0,tracked=false,scale=1;
      function reset(){
        tracked=false;brush.weight=brushVelocity=0;brush.gapMetres=null;
        for(const m of modes){m.position.fill(0);m.velocity.fill(0);m.wave=m.sin=m.ripple=0;m.cos=1;}
      }
      function update(step,flow,state){
        let record;
        for(const candidate of guides)if(candidate.visibleNow){record=candidate;break;}
        if(!record||step<=0){if(!record)tracked=false;return;}
        const frame=skinToActor(record,bones.head,temporary);
        scale=forward.setFromMatrixColumn(frame,0).length();
        // The wind is local to the actor. Yaw also includes the bicycle
        // turning in world space, so the hair lags both glances and steering.
        forward.set(0,0,1).transformDirection(frame).transformDirection(actor.matrixWorld);
        air.set(flow.x,0,flow.z).transformDirection(frame.invert()).multiplyScalar(flow.speed);
        brushContact(step,frame,state.hairGestureWeight);
        const yaw=Math.atan2(forward.x,forward.z);
        const y=head.setFromMatrixPosition(bones.head.matrixWorld).applyMatrix4(actorInverse).y;
        const turn=yaw-lastYaw;
        const yawRate=tracked?clamp(Math.atan2(Math.sin(turn),Math.cos(turn))/step,-5,5):0;
        const bounce=tracked?clamp((y-lastY)/step,-.7,.7):0;
        lastYaw=yaw;lastY=y;tracked=true;
        drive[0]=air.x*.28;drive[1]=air.z*.28;
        drive[2]=-.41*yawRate;drive[3]=air.y*.14-bounce*1.50;
        // Bound the substep through low frame rates and short frame stalls.
        const count=Math.ceil(step*120),dt=step/count;
        for(let i=0;i<modes.length;i++){
          const m=modes[i],p=m.position,v=m.velocity,w=m.omega;
          for(let s=0;s<count;s++)for(let j=0;j<4;j++){
            v[j]+=dt*w*((drive[j]-p[j])*w-2*m.damping*v[j]);
            p[j]+=dt*v[j];
          }
          const layer=i%4,pressure=Math.min(1.45,Math.hypot(p[0],p[1]));
          m.wave+=step*(5.1+1.39*layer+pressure*1.95+flow.run*1.3);
          m.sin=Math.sin(m.wave);m.cos=Math.cos(m.wave);
          m.ripple=pressure*(.12+.095*layer);
        }
      }
      function deform(record){
        const {base,baseNormal:rest,hairPhase:rows}=record;
        const {position,normal,hinakoHairData,hinakoHairCollisionBudget}=record.geometry.attributes;
        const a=position.array,n=normal.array,tangent=hinakoHairData.array,budgets=hinakoHairCollisionBudget.array;
        let maximum=0;
        for(let k=0;k<rows.length;k+=9){
          const first=rows[k],last=rows[k+1],m=modes[rows[k+2]],p=m.position;
          const rx=rows[k+3],rz=rows[k+4],flex=rows[k+7];
          const wave=m.ripple*(m.sin*rows[k+6]+m.cos*rows[k+5]);
          const lift=m.ripple*(m.cos*rows[k+6]-m.sin*rows[k+5]);
          // Resolve pressure travelling into the head along its surface.
          // Headwind sweeps the fringe outward and lifts the free ends.
          const inward=Math.max(0,-(p[0]*rx+p[1]*rz));
          const twist=p[2]+wave+.65*inward*rows[k+8];
          let x=p[0]+twist*rz+inward*rx*.92;
          let z=p[1]-twist*rx+inward*rz*.92;
          let y=p[3]+.26*inward+.15*m.ripple+.83*lift;
          if(brush.weight&&rx>0){
            // Carry the stroke down the length of the lock below contact.
            // Release follows the same spring, including its small rebound.
            const j=3*((first+last)>>1);
            const dx=(base[j]-brushCentre.x)*scale,dy=(base[j+1]-brushCentre.y)*scale,dz=(base[j+2]-brushCentre.z)*scale;
            const radiusSq=dx*dx+dz*dz+dy*dy*(dy<0?.19:1);
            const load=brush.weight*(1-smooth(.00035,.0072,radiusSq));
            const free=1-clamp(load*1.5);
            x=x*free-.72*load;y=y*free+2.8*load;z=z*free-3.7*load;
          }
          // A smooth saturation leaves room to flutter even at riding speed.
          // The original measured mesh-space collision budget remains absolute.
          const magSq=x*x+y*y+z*z,gain=.995*flex/Math.sqrt(1+magSq*flex*flex);
          for(let i=first;i<=last;i++){
            const j=3*i,d=budgets[i]*gain,dx=d*x,dy=d*y,dz=d*z;
            a[j]=base[j]+dx;a[j+1]=base[j+1]+dy;a[j+2]=base[j+2]+dz;
            maximum=Math.max(maximum,d*d*magSq);
            // Transport the smooth groom normal along its longitudinal bend.
            // No face-normal rebuild, no stepped light changes between frames.
            const u=4*i,nx=rest[j],ny=rest[j+1],nz=rest[j+2];
            const tilt=(nx*dx+ny*dy+nz*dz)*(rows[k+2]>=4?19:10);
            const inv=1/Math.sqrt(1+tilt*tilt);
            n[j]=(nx-tangent[u+1]*tilt)*inv;
            n[j+1]=(ny-tangent[u+2]*tilt)*inv;
            n[j+2]=(nz-tangent[u+3]*tilt)*inv;
          }
        }
        position.needsUpdate=true;normal.needsUpdate=true;
        return Math.sqrt(maximum)*scale;
      }
      return {update,reset,deform};
    }
    const hairDynamics=createHairDynamics();

    function updateNormals(record){
      const geometry=record.geometry;geometry.computeVertexNormals();const a=geometry.attributes.normal.array;
      // Preserve the authored smooth groom-volume normal field on thin sheets.
      // A small deformation-normal term follows the wind without resurrecting
      // the generator's alternating hard/shadow facets every fifteenth second.
      if(record.mesh.userData.hinakoIndependentWig)for(const i of record.active){const j=i*3;normalVector.set(a[j],a[j+1],a[j+2]);normalSum.fromArray(record.baseNormal,j);if(normalVector.dot(normalSum)<0)normalVector.negate();normalVector.multiplyScalar(.10).addScaledVector(normalSum,.90).normalize();a[j]=normalVector.x;a[j+1]=normalVector.y;a[j+2]=normalVector.z;}
      for(const i of record.stationary){const j=i*3;a[j]=record.baseNormal[j];a[j+1]=record.baseNormal[j+1];a[j+2]=record.baseNormal[j+2];}
      for(const ids of record.activeWeld){normalSum.set(0,0,0);for(const i of ids)normalSum.add(normalVector.fromArray(a,i*3));if(normalSum.lengthSq()>1e-10){normalSum.normalize();for(const i of ids)normalSum.toArray(a,i*3);}}
      geometry.attributes.normal.needsUpdate=true;
    }

    // A small spring chain per strip propagates a gust away from the seam.
    // The chains tick on elapsed simulation time, including frames on which
    // the mobile renderer skips a buffer upload. No per-vertex simulation.
    function makeStrip(rate,damping){
      const links=Array.from({length:5},()=>({x:0,z:0,vx:0,vz:0,twist:0,ripple:0}));
      function advance(dt,x,z,phase){
        const count=Math.ceil(dt*120),sub=dt/count;
        for(let n=0;n<count;n++)for(let k=0;k<links.length;k++){
          const link=links[k],lead=links[k-1];
          const tx=lead?lead.x:x,tz=lead?lead.z:z;
          link.vx+=((tx-link.x)*rate*rate-link.vx*(2*damping*rate))*sub;
          link.vz+=((tz-link.z)*rate*rate-link.vz*(2*damping*rate))*sub;
          link.x+=link.vx*sub;link.z+=link.vz*sub;
        }
        for(let k=0;k<links.length;k++){
          const link=links[k],p=phase-k*.52,a=Math.hypot(link.x,link.z);
          link.twist=a*(.74*Math.sin(p)+.26*Math.sin(p*1.79+.8));
          link.ripple=a*Math.sin(p*1.31-1.1);
        }
      }
      function reset(){for(const link of links)link.x=link.z=link.vx=link.vz=link.twist=link.ripple=0;}
      return{links,advance,reset};
    }
    const hem=makeStrip(23,.78),ribbon=makeStrip(31,.70),cape=makeStrip(27,.84);
    let flutterPhase=0;
    function advanceFlow(step,state,speed,ride){
      smoothedRide=hasPose?mix(smoothedRide,ride,1-Math.exp(-step*15)):ride;hasPose=true;
      const t=flow.time+=step;
      const direction=finite(state.windDirection,.8)-finite(state.heading);
      const breeze=clamp(finite(state.windSpeed,2.4),0,30);
      // The world supplies windSpeed after applying its gust and shelter.
      // Standalone pose evaluators can still pass a steady ambient speed.
      const shared=Number.isFinite(state.windGust);
      const pulse=.54*Math.sin(t*1.47)+.30*Math.sin(t*2.63+1.4)+.16*Math.sin(t*4.19-.8);
      flow.gust=shared?state.windGust:.58+.91*smooth(-.72,.78,pulse);
      const ambient=shared?breeze:breeze*flow.gust;
      // World wind points toward +Z at zero heading. A forward rider
      // subtracts her velocity from it, including in still air indoors.
      const alpha=1-Math.exp(-step*11);
      flow.x=mix(flow.x,Math.sin(direction)*ambient,alpha);
      flow.z=mix(flow.z,Math.cos(direction)*ambient-speed,alpha);
      const air=flow.speed=Math.hypot(flow.x,flow.z),unit=1/Math.max(.001,air);
      flow.windX=flow.x*unit;flow.windZ=flow.z*unit;
      flow.strength=clamp(air/6,0,1.8);
      flow.ride=smoothedRide;
      flow.run=(1-smoothedRide)*clamp(finite(state.runWeight,smooth(1.65,2.7,Math.abs(speed))));
      flow.walk=(1-smoothedRide)*clamp(finite(state.walkWeight,smooth(.1,.6,Math.abs(speed))))*(1-flow.run);
      flutterPhase+=step*(4.3+Math.min(air,9)*.76+flow.run*1.7);
      const pressure=.029/(1.65+air),x=flow.x*pressure,z=flow.z*pressure;
      hem.advance(step,x,z,flutterPhase);
      ribbon.advance(step,x,z,flutterPhase*1.37+.57);
      cape.advance(step,x,z,flutterPhase*1.08-.83);
    }

    function update(dt,time,state={}){
      if(disposed||!Number.isFinite(time))return;
      let reactivated=false;for(const record of records){record.visibleNow=recordVisible(record.mesh);record.reactivated=record.visibleNow&&!record.wasVisible;reactivated||=record.reactivated;record.wasVisible=record.visibleNow;}
      if(!(dt>0)&&!reactivated)return;
      const step=clamp(dt,0,.1);accumulator+=step;normalAccumulator+=step;if(state.quality&&state.quality!==quality)setQuality(state.quality);
      const interval=quality==='low'?1/20:quality==='medium'?1/30:state.cameraDistance<2.8?1/60:1/30;
      const windDue=accumulator+1e-8>=interval;
      if(windDue)accumulator=Math.max(0,accumulator-interval*Math.floor((accumulator+1e-8)/interval));
      const ride=clamp(Number.isFinite(state.rideBlend)?state.rideBlend:state.mode==='ride'?1:0),poseActive=ride>.001||smoothedRide>.001||Math.abs(finite(state.speed))>.05||state.walkWeight>.015;
      const speed=clamp(finite(state.speed),-3,15);
      actor.updateWorldMatrix(true,false);actorInverse.copy(actor.matrixWorld).invert();
      if(step>0){advanceFlow(step,state,speed,ride);hairDynamics.update(step,flow,state);}
      // Knee clearance follows every articulated pose. Quality throttles the
      // free wind motion, never the skirt's contact with a moving leg.
      if(!windDue&&!poseActive&&!reactivated)return;
      const running=flow.run;
      actor.updateWorldMatrix(false,true);for(const record of records)if(record.visibleNow){record.mesh.updateMatrixWorld(true);record.mesh.skeleton?.update();}currentCapsules(speed);
      const normalDue=normalAccumulator>=(quality==='low'?1/6:quality==='medium'?1/10:1/15);if(normalDue)normalAccumulator=0;
      let maxWind=0,maxCorrection=0,maxHair=0,maxSkirt=0,maxCollar=0,maxTie=0;stats.updatedRecords=0;stats.skippedHiddenRecords=0;stats.visibleActiveVertices=0;stats.reactivatedRecords=0;
      const knees=state.rideTargets?.knees||capsules.map((c,i)=>({side:i?1:-1,position:c.b}));
      for(const record of records){
        if(!record.visibleNow){stats.skippedHiddenRecords++;continue;}
        stats.visibleActiveVertices+=record.active.length;const recordWindDue=windDue||record.reactivated;
        if(record.reactivated)stats.reactivatedRecords++;
        // Skin, scalp and the rigid clip are bone driven. Do not resubmit their
        // unchanged buffers or overwrite facial-expression normals as wind work.
        if(!record.active.length)continue;
        if(!recordWindDue&&!record.skirt.length)continue;
        stats.updatedRecords++;record.updates++;
        const p=record.geometry.attributes.position,a=p.array,c=record.canonical,w=record.weights;
        if(record.hairPhase){
          maxHair=Math.max(maxHair,hairDynamics.deform(record));
          continue;
        }
        skinToActor(record,bones.hips,record.hipsToActor);record.actorToHips.copy(record.hipsToActor).invert();waist.copy(record.waistGeometry).applyMatrix4(record.hipsToActor);
        record.headInverse.setFromMatrix4(skinToActor(record,bones.head,temporary).invert());
        let positiveY=waist.y-.4,negativeY=waist.y-.4,positiveZ=waist.z,negativeZ=waist.z,kneeX=.14;
        for(const entry of knees){const q=entry.position;if(!q)continue;const qx=q.x??q[0],qy=q.y??q[1],qz=q.z??q[2];if(qx>=waist.x){positiveY=qy;positiveZ=qz;}else{negativeY=qy;negativeZ=qz;}kneeX=Math.max(kneeX,Math.abs(qx-waist.x));}
        const positiveHemY=clamp(positiveY+.05,waist.y-.23,waist.y+.13),negativeHemY=clamp(negativeY+.05,waist.y-.23,waist.y+.13),positiveHemZ=clamp(positiveZ+.065,waist.z+.22,waist.z+.52),negativeHemZ=clamp(negativeZ+.065,waist.z+.22,waist.z+.52),skirtLength=.469*metresPerCanonical;
        const leadingZ=Math.max(positiveZ,negativeZ),leadingY=positiveZ>negativeZ?positiveY:negativeY;
        const liftFront=smooth(.11,.31,leadingZ-waist.z)*running;
        for(const i of record.active){
          if(!recordWindDue&&record.regions[i]<=.35)continue;
          const j=i*3,x=c[j],y=c[j+1],z=c[j+2],h=w[j],s=w[j+1],collar=w[j+2],v=record.progress[i],pk=i*9,pp=record.poseParameters;
          a[j]=record.base[j];a[j+1]=record.base[j+1];a[j+2]=record.base[j+2];
          if(record.regions[i]>.35){
            baseActor.fromArray(record.base,j).applyMatrix4(record.hipsToActor);target.copy(baseActor);
            const front=pp[pk],back=pp[pk+1],sin=pp[pk+2],sideBlend=clamp(.5+sin*.72);
            if(smoothedRide<.999&&v>.015){
              const legY=mix(negativeY,positiveY,sideBlend),legZ=mix(negativeZ,positiveZ,sideBlend),forward=smooth(.13,.29,legZ-waist.z),backward=smooth(.13,.29,waist.z-legZ);
              // Carry the pleats across the leading thigh. Lifting only the
              // vertices directly over the knee makes a stretched pocket at
              // the hem and lets the cloth intersect the other leg.
              const across=positiveZ>negativeZ?sideBlend:1-sideBlend;
              const drape=liftFront*(.61+.39*across);
              const lift=Math.max(0,legY+.065-(waist.y-skirtLength));
              const frontLift=mix(forward*lift,Math.max(0,leadingY+.102-(waist.y-skirtLength)),drape);
              const hemZ=mix(forward*Math.max(0,legZ+.11-waist.z-.18*metresPerCanonical),Math.max(0,leadingZ+.064-waist.z-.18*metresPerCanonical),drape);
              target.y+=(front*frontLift+back*(backward*lift+.024*running))*pp[pk+4];
              target.z+=(front*hemZ-back*(backward*Math.max(0,waist.z-.18*metresPerCanonical-legZ+.09)+.054*running))*pp[pk+5];
            }
            if(smoothedRide>.001&&v>.015){
              const frontHemY=mix(negativeHemY,positiveHemY,sideBlend),frontHemZ=mix(negativeHemZ,positiveHemZ,sideBlend);
              const restHemY=waist.y-skirtLength,frontLift=frontHemY-restHemY,backLift=skirtLength-.24*height/1.585;
              const extraWidth=Math.min(.075,Math.max(0,kneeX+.052-.243*metresPerCanonical));
              const tx=waist.x+x*metresPerCanonical+sin*extraWidth*front*pp[pk+3];
              // At the top of the pedal cycle the cloth tightens over the
              // knee. A linear rise there keeps adjacent folds in order
              // without changing either the waist or the hem anchor.
              const tension=smooth(.12,.265,frontLift),rise=mix(pp[pk+4],v,tension);
              const ty=waist.y-skirtLength*v+front*frontLift*rise+back*backLift*pp[pk+6]-.018*front*Math.sin(Math.PI*v)*(1-Math.abs(sin)*.35)*(1-tension);
              const tz=waist.z+(z+.012)*metresPerCanonical+front*(frontHemZ-(waist.z+.180*metresPerCanonical))*pp[pk+5]+back*.028*metresPerCanonical*v;
              const blend=smoothedRide*pp[pk+7];target.lerp(delta.set(tx,ty,tz),blend);
            }
            // Blend neighbouring spring stations along each pleat. Opposite
            // folds respond at different phases while the waistband stays put.
            const level=v*4,index=Math.min(3,level|0),f=level-index;
            const first=hem.links[index],last=hem.links[index+1];
            const twist=mix(first.twist,last.twist,f),wave=mix(first.ripple,last.ripple,f);
            const weight=s*(1-smoothedRide*(.15+front*.31));
            let dx=weight*(mix(first.x,last.x,f)+(z+.012)*twist*2.25+sin*wave*.11);
            let dz=weight*(mix(first.z,last.z,f)-x*twist*1.76+(front-back)*wave*.13);
            let dy=weight*(sin*twist*.083+(front-back)*wave*.061);
            const magnitude=dx*dx+dy*dy+dz*dz;
            if(magnitude>.030**2){const factor=.030/Math.sqrt(magnitude);dx*=factor;dy*=factor;dz*=factor;}
            target.x+=dx;target.y+=dy;target.z+=dz;maxSkirt=Math.max(maxSkirt,Math.min(.030**2,magnitude));
            const correction=pp[pk+8]>.001?keepOutsideThighs(target,pp[pk+8],record.pleatDepth[i])+avoidThighs(target,pp[pk+8],.12):0;maxCorrection=Math.max(maxCorrection,correction);
            target.applyMatrix4(record.actorToHips);target.toArray(a,j);
          }
          if(h>.0001){
            // Legacy mixed body meshes lack guide rows and measured tips.
            const phase=flow.time*3.5+x*12+z*9;
            const amplitude=.012*h*flow.strength/(1+flow.strength)*(.84+.16*Math.sin(phase));
            const dx=flow.windX*amplitude,dz=flow.windZ*amplitude,dy=.14*amplitude*Math.sin(phase*.8);
            delta.set(dx,dy,dz).applyMatrix3(record.headInverse);
            const limit=record.hairCollisionBudget?.getX(i)??Infinity;
            if(delta.lengthSq()>limit*limit){delta.setLength(limit);stats.hairClearanceClamps++;}
            a[j]+=delta.x;a[j+1]+=delta.y;a[j+2]+=delta.z;
            maxHair=Math.max(maxHair,Math.min(limit,Math.hypot(dx,dy,dz)));
          }
          const tie=record.tieWeights?.[i]||0;
          if(collar>.0001||tie>.0001){
            const isTie=tie>.0001;
            const along=isTie?clamp((.476-y)/.159):clamp((.637-y)/.157);
            const level=along*4,index=Math.min(3,level|0),f=level-index,links=isTie?ribbon.links:cape.links;
            const first=links[index],last=links[index+1];
            const sx=mix(first.x,last.x,f),sz=mix(first.z,last.z,f);
            const twist=mix(first.twist,last.twist,f),wave=mix(first.ripple,last.ripple,f);
            let dx,dy,dz;
            if(isTie){
              // The knot is sewn down. Both tails swing together near the
              // centreline and open slightly at the ends. Limit inward travel
              // against the blouse, including when leaning over the bicycle.
              const side=clamp(x/.032,-1,1);
              dx=clamp(.82*sx+.31*twist+.14*side*wave,-.023,.023)*tie;
              dz=clamp(.48*sz+.24*Math.abs(sx)+.18*wave+.09*side*twist,-.002,.012)*tie;
              dy=(dx*dx+dz*dz)*3.8+tie*(.13*wave+.063*twist*side);
              maxTie=Math.max(maxTie,dx*dx+dy*dy+dz*dz);
            }else{
              const free=collar*along;
              dx=(.55*sx+.17*twist)*free;
              dy=(.18*wave+x*.60*twist)*free;
              dz=clamp(.46*sz-.15*Math.abs(sx)-.16*twist,-.015,.002)*free;
              maxCollar=Math.max(maxCollar,dx*dx+dy*dy+dz*dz);
            }
            delta.set(dx,dy,dz).applyMatrix3(record.fabricBasis);
            a[j]+=delta.x;a[j+1]+=delta.y;a[j+2]+=delta.z;
          }
        }
        p.needsUpdate=true;if(normalDue||record.reactivated)updateNormals(record);
      }
      if(normalDue||reactivated)for(const group of crossHairWelds){if(!group[0].record.visibleNow)continue;normalSum.set(0,0,0);for(const entry of group)normalSum.add(normalVector.fromBufferAttribute(entry.record.geometry.attributes.normal,entry.i));if(normalSum.lengthSq()<1e-10)continue;normalSum.normalize();for(const entry of group){entry.record.geometry.attributes.normal.setXYZ(entry.i,normalSum.x,normalSum.y,normalSum.z);entry.record.geometry.attributes.normal.needsUpdate=true;}}
      maxSkirt=Math.sqrt(maxSkirt);maxCollar=Math.sqrt(maxCollar);maxTie=Math.sqrt(maxTie);
      maxWind=Math.max(maxHair,maxSkirt,maxCollar,maxTie);stats.updates++;if(normalDue)stats.normalUpdates++;
      stats.maxWindMetres=Math.max(stats.maxWindMetres,maxWind);
      const maxima=stats.maxWindByRegionMetres;
      maxima.hair=Math.max(maxima.hair,maxHair);maxima.skirt=Math.max(maxima.skirt,maxSkirt);
      maxima.collar=Math.max(maxima.collar,maxCollar);maxima.tie=Math.max(maxima.tie,maxTie);
      stats.maxGarmentCorrectionMetres=Math.max(stats.maxGarmentCorrectionMetres,maxCorrection);
      stats.lastWind={x:flow.x,z:flow.z};stats.rideBlend=smoothedRide;
      stats.currentClothWindMetres={skirt:maxSkirt,collar:maxCollar,tie:maxTie};
    }
    function setQuality(value){quality=['low','medium','high'].includes(value)?value:'medium';stats.quality=quality;}
    function reset(){
      for(const record of records){record.geometry.attributes.position.array.set(record.base);record.geometry.attributes.normal.array.set(record.baseNormal);record.geometry.attributes.position.needsUpdate=true;record.geometry.attributes.normal.needsUpdate=true;}
      hairDynamics.reset();hem.reset();ribbon.reset();cape.reset();flutterPhase=0;
      for(const key of Object.keys(flow))flow[key]=key==='gust'?1:0;
      accumulator=normalAccumulator=smoothedRide=0;hasPose=false;
    }
    function dispose(){if(disposed)return;for(const record of records){if(record.mesh.geometry===record.geometry)record.mesh.geometry=record.originalGeometry;record.geometry.dispose();}crossHairWelds.length=0;textures.clear();disposed=true;}
    return{update,setQuality,reset,dispose,metrics:stats,records};
  };
})();
