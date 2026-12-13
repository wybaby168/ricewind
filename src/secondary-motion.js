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
    let quality=options.quality||'high',accumulator=0,normalAccumulator=0,disposed=false,filteredX=0,filteredZ=0,smoothedRide=0,hasPose=false;
    const stats={method:'bounded CPU garment and hair deformation with measured head clearance',vertices:0,activeVertices:0,hairVertices:0,skirtVertices:0,collarVertices:0,protectedFaceVertices:0,protectedFaceMoving:0,crownMoving:0,waistMoving:0,rewrittenSkirtWeights:0,updates:0,normalUpdates:0,updatedRecords:0,skippedHiddenRecords:0,visibleActiveVertices:0,reactivatedRecords:0,hairClearanceClamps:0,maxWindMetres:0,maxWindByRegionMetres:{hair:0,skirt:0,collar:0},maxGarmentCorrectionMetres:0,normalization:{height,sourceHeight:SOURCE_HEIGHT,rawHeight},quality};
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
      const armBones=new Set((mesh.skeleton?.bones||[]).map((bone,index)=>/arm|hand|finger|thumb|index|middle|ring|pinky/i.test(bone.name)?index:-1).filter(index=>index>=0));
      for(let i=0;i<p.count;i++){
        point.fromBufferAttribute(p,i).applyMatrix4(toCanonical);canonical.set([point.x,point.y,point.z],i*3);
        const c=classify(point.x,point.y,point.z,sampler?.(i));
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
      const active=[],stationary=[],skirt=[],skinIndex=geometry.attributes.skinIndex,skinWeight=geometry.attributes.skinWeight,hipsIndex=mesh.skeleton?.bones.indexOf(bones.hips)??-1;
      for(let i=0;i<p.count;i++){
        const j=i*3,h=weights[j],s=weights[j+1],c=weights[j+2],sr=regions[i];
        if(h>.001)stats.hairVertices++;if(s>.001)stats.skirtVertices++;if(c>.001)stats.collarVertices++;
        if(protectedSet[i]){stats.protectedFaceVertices++;if(h+s+c>.001)stats.protectedFaceMoving++;}
        if(canonical[j+1]>.93&&h>.001)stats.crownMoving++;
        if(canonical[j+1]>.18&&s>.001)stats.waistMoving++;
        if(h+s+c>.0001||sr>.35)active.push(i);else stationary.push(i);
        if(sr>.35){skirt.push(i);if(hipsIndex>=0&&skinIndex&&skinWeight){skinIndex.setXYZW(i,hipsIndex,0,0,0);skinWeight.setXYZW(i,1,0,0,0);stats.rewrittenSkirtWeights++;}}
      }
      if(skinIndex&&skinWeight&&hipsIndex>=0){skinIndex.needsUpdate=true;skinWeight.needsUpdate=true;}
      geometry.setAttribute('secondaryWeights',new T.BufferAttribute(weights,3));
      geometry.computeBoundingSphere();if(geometry.boundingSphere)geometry.boundingSphere.radius+=.15/Math.max(.001,options.normalizeScale||1);
      const welded=[...weld.values()].filter(x=>x.length>1),activeWeld=welded.filter(ids=>ids.some(i=>weights[i*3]+weights[i*3+1]+weights[i*3+2]>.001||regions[i]>.35));
      // A separate head has only strand motion. Its spatial phases and radial
      // direction do not change with time, so cache those values once. Keeping
      // double precision makes the angle-addition result agree with the original
      // formula before the final Float32 position write.
      let hairPhase=null;
      if(mesh.userData.hinakoMeshyHead&&active.length&&active.every(i=>weights[i*3]>.0001&&weights[i*3+1]<=.0001&&weights[i*3+2]<=.0001&&regions[i]<=.35)){
        hairPhase=new Float64Array(active.length*8);
        for(let k=0;k<active.length;k++){const i=active[k],j=i*3,x=canonical[j],z=canonical[j+2],phase=x*12+z*9,radialZ=z+.018,length=Math.hypot(x,radialZ)||1,offset=k*8;hairPhase.set([Math.sin(phase*1.3),Math.cos(phase*1.3),Math.sin(phase*2.9),Math.cos(phase*2.9),Math.sin(phase*.9),Math.cos(phase*.9),x/length,radialZ/length],offset);}
      }
      const record={mesh,geometry,originalGeometry,base,baseNormal,canonical,weights,regions,progress,poseParameters,protectedSet,active,stationary,skirt,hipsIndex,toCanonical,fromCanonical,waistGeometry:V(0,.185,-.012).applyMatrix4(fromCanonical),weld:welded,activeWeld,hairPhase,hairCollisionBudget:geometry.attributes.hinakoHairCollisionBudget,hipsToActor:M(),actorToHips:M(),headInverse:new T.Matrix3(),collarInverse:new T.Matrix3(),plainToActor:M(),wasVisible:recordVisible(mesh),visibleNow:recordVisible(mesh),reactivated:false,updates:0};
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
    function keepOutsideThighs(p,amount){
      const dx=p.x-waist.x,dz=p.z-waist.z,length=Math.hypot(dx,dz);if(length<1e-6)return 0;
      const rx=dx/length,rz=dz/length;let outer=0;
      for(const capsule of capsules)outer=Math.max(outer,outerCapsuleRadius(capsule,waist.x,p.y,waist.z,rx,rz));
      const correction=Math.min(.32,Math.max(0,outer+.006-length))*amount;
      p.x+=rx*correction;p.z+=rz*correction;return correction;
    }
    function avoidThighs(p,amount,maxCorrection){
      let total=0;
      for(const capsule of capsules){const ax=capsule.a.x,ay=capsule.a.y,az=capsule.a.z,dx=capsule.b.x-ax,dy=capsule.b.y-ay,dz=capsule.b.z-az,den=dx*dx+dy*dy+dz*dz,t=clamp(((p.x-ax)*dx+(p.y-ay)*dy+(p.z-az)*dz)/Math.max(1e-8,den));let nx=p.x-ax-t*dx,ny=p.y-ay-t*dy,nz=p.z-az-t*dz,d=Math.hypot(nx,ny,nz);if(d<capsule.radius){if(d<1e-6){nx=p.x>=waist.x?1:-1;ny=0;nz=.3;d=Math.hypot(nx,ny,nz);}const correction=Math.min(maxCorrection,capsule.radius-d)*amount;p.x+=nx/d*correction;p.y+=ny/d*correction;p.z+=nz/d*correction;total+=correction;}}
      return total;
    }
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

    function update(dt,time,state={}){
      if(disposed||!Number.isFinite(time))return;
      let reactivated=false;for(const record of records){record.visibleNow=recordVisible(record.mesh);record.reactivated=record.visibleNow&&!record.wasVisible;reactivated||=record.reactivated;record.wasVisible=record.visibleNow;}
      if(!(dt>0)&&!reactivated)return;
      const step=clamp(dt,0,.1);accumulator+=step;normalAccumulator+=step;if(state.quality&&state.quality!==quality)setQuality(state.quality);
      const interval=quality==='low'?1/15:quality==='medium'?1/24:1/30,windDue=accumulator>=interval;
      const ride=clamp(Number.isFinite(state.rideBlend)?state.rideBlend:state.mode==='ride'?1:0),poseActive=ride>.001||smoothedRide>.001||Math.abs(finite(state.speed))>.05||state.walkWeight>.015;
      // Knee clearance follows every articulated pose. Quality throttles the
      // free wind motion, never the skirt's contact with a moving leg.
      if(!windDue&&!poseActive&&!reactivated)return;
      const elapsed=poseActive?step:Math.min(.16,accumulator);if(windDue)accumulator=0;
      smoothedRide=hasPose?mix(smoothedRide,ride,1-Math.exp(-elapsed*15)):ride;hasPose=true;
      const direction=finite(state.windDirection,.8)-finite(state.heading),ambient=Math.max(0,finite(state.windSpeed,2.4)),speed=clamp(finite(state.speed),-3,15);
      const wx=Math.sin(direction)*ambient,wz=Math.cos(direction)*ambient-speed*.65,windBlend=1-Math.exp(-elapsed*4.2);filteredX=mix(filteredX,wx,windBlend);filteredZ=mix(filteredZ,wz,windBlend);
      const strength=clamp(Math.hypot(filteredX,filteredZ)/7,0,1.8),length=Math.max(.2,Math.hypot(filteredX,filteredZ)),windX=filteredX/length,windZ=filteredZ/length,gust=.79+.14*Math.sin(time*.79)+.07*Math.sin(time*1.73);
      const running=(1-smoothedRide)*(state.runWeight??smooth(1.65,2.7,Math.abs(speed)));
      actor.updateWorldMatrix(true,true);actorInverse.copy(actor.matrixWorld).invert();for(const record of records)if(record.visibleNow){record.mesh.updateMatrixWorld(true);record.mesh.skeleton?.update();}currentCapsules(speed);
      const normalDue=normalAccumulator>=(quality==='low'?1/6:quality==='medium'?1/10:1/15);if(normalDue)normalAccumulator=0;
      let maxWind=0,maxCorrection=0,maxHair=0,maxSkirt=0,maxCollar=0;stats.updatedRecords=0;stats.skippedHiddenRecords=0;stats.visibleActiveVertices=0;stats.reactivatedRecords=0;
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
          const cache=record.hairPhase,phase=time*2.4,s13=Math.sin(phase*1.3),c13=Math.cos(phase*1.3),s29=Math.sin(phase*2.9),c29=Math.cos(phase*2.9),s09=Math.sin(phase*.9),c09=Math.cos(phase*.9),amplitude=Math.min(.014,.0105*strength*gust),vertical=.0015*strength;
          record.headInverse.setFromMatrix4(skinToActor(record,bones.head,temporary).invert());
          for(let k=0;k<record.active.length;k++){
            const i=record.active[k],j=i*3,offset=k*8,h=w[j],flutterH=.78+.17*(s13*cache[offset+1]+c13*cache[offset])+.05*(s29*cache[offset+3]+c29*cache[offset+2]),radialX=cache[offset+6],radialZ=cache[offset+7];
            let dx=windX*amplitude*h*flutterH,dz=windZ*amplitude*h*flutterH;const dot=dx*radialX+dz*radialZ;if(dot<0){dx-=radialX*dot*.72;dz-=radialZ*dot*.72;}
            const dy=-Math.abs(s09*cache[offset+5]+c09*cache[offset+4])*vertical*h;delta.set(dx,dy,dz).applyMatrix3(record.headInverse);let collisionScale=1;
            if(record.hairCollisionBudget){const length=delta.length(),budget=record.hairCollisionBudget.getX(i);if(length>budget){collisionScale=budget/length;delta.multiplyScalar(collisionScale);stats.hairClearanceClamps++;}}
            a[j]=record.base[j]+delta.x;a[j+1]=record.base[j+1]+delta.y;a[j+2]=record.base[j+2]+delta.z;maxHair=Math.max(maxHair,Math.hypot(dx,dy,dz)*collisionScale);
          }
          p.needsUpdate=true;if(normalDue||record.reactivated)updateNormals(record);continue;
        }
        skinToActor(record,bones.hips,record.hipsToActor);record.actorToHips.copy(record.hipsToActor).invert();waist.copy(record.waistGeometry).applyMatrix4(record.hipsToActor);
        record.headInverse.setFromMatrix4(skinToActor(record,bones.head,temporary).invert());
        record.collarInverse.setFromMatrix4(skinToActor(record,bones.spine2||bones.spine1||bones.spine,temporary).invert());
        let positiveY=waist.y-.4,negativeY=waist.y-.4,positiveZ=waist.z,negativeZ=waist.z,kneeX=.14;
        for(const entry of knees){const q=entry.position;if(!q)continue;const qx=q.x??q[0],qy=q.y??q[1],qz=q.z??q[2];if(qx>=waist.x){positiveY=qy;positiveZ=qz;}else{negativeY=qy;negativeZ=qz;}kneeX=Math.max(kneeX,Math.abs(qx-waist.x));}
        const positiveHemY=clamp(positiveY+.05,waist.y-.23,waist.y+.13),negativeHemY=clamp(negativeY+.05,waist.y-.23,waist.y+.13),positiveHemZ=clamp(positiveZ+.065,waist.z+.22,waist.z+.52),negativeHemZ=clamp(negativeZ+.065,waist.z+.22,waist.z+.52),skirtLength=.469*metresPerCanonical;
        const leadingZ=Math.max(positiveZ,negativeZ),leadingY=positiveZ>negativeZ?positiveY:negativeY;
        const liftFront=smooth(.11,.31,leadingZ-waist.z)*running;
        for(const i of record.active){
          if(!recordWindDue&&record.regions[i]<=.35)continue;
          const j=i*3,x=c[j],y=c[j+1],z=c[j+2],h=w[j],s=w[j+1],collar=w[j+2],v=record.progress[i],pk=i*9,pp=record.poseParameters;
          a[j]=record.base[j];a[j+1]=record.base[j+1];a[j+2]=record.base[j+2];
          const phase=time*2.4+x*12+z*9,flutter=.70+.20*Math.sin(phase)+.10*Math.sin(phase*1.71+.6);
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
              const ty=waist.y-skirtLength*v+front*frontLift*pp[pk+4]+back*backLift*pp[pk+6]-.018*front*Math.sin(Math.PI*v)*(1-Math.abs(sin)*.35);
              const tz=waist.z+(z+.012)*metresPerCanonical+front*(frontHemZ-(waist.z+.180*metresPerCanonical))*pp[pk+5]+back*.028*metresPerCanonical*v;
              const blend=smoothedRide*pp[pk+7];target.lerp(delta.set(tx,ty,tz),blend);
            }
            const amplitude=Math.min(.026,.017*strength*gust)*s,dx=windX*amplitude*flutter,dz=windZ*amplitude*flutter,dy=-Math.abs(Math.sin(phase*.83))*.003*strength*s;
            target.x+=dx;target.y+=dy;target.z+=dz;maxSkirt=Math.max(maxSkirt,Math.hypot(dx,dy,dz));
            const correction=pp[pk+8]>.001?keepOutsideThighs(target,pp[pk+8])+avoidThighs(target,pp[pk+8],.12):0;maxCorrection=Math.max(maxCorrection,correction);
            target.applyMatrix4(record.actorToHips);target.toArray(a,j);
          }
          if(h>.0001){
            const amplitude=Math.min(.014,.0105*strength*gust)*h,flutterH=.78+.17*Math.sin(phase*1.3)+.05*Math.sin(phase*2.9);
            let dx=windX*amplitude*flutterH,dz=windZ*amplitude*flutterH;const radialX=x,radialZ=z+.018,rd=Math.hypot(radialX,radialZ)||1,dot=(dx*radialX+dz*radialZ)/rd;if(dot<0){dx-=radialX/rd*dot*.72;dz-=radialZ/rd*dot*.72;}
            const dy=-Math.abs(Math.sin(phase*.9))*.0015*h*strength;delta.set(dx,dy,dz).applyMatrix3(record.headInverse);let collisionScale=1;
            if(record.hairCollisionBudget){const length=delta.length(),budget=record.hairCollisionBudget.getX(i);if(length>budget){collisionScale=budget/length;delta.multiplyScalar(collisionScale);stats.hairClearanceClamps++;}}
            a[j]+=delta.x;a[j+1]+=delta.y;a[j+2]+=delta.z;maxHair=Math.max(maxHair,Math.hypot(dx,dy,dz)*collisionScale);
          }
          if(collar>.0001){
            const dx=windX*.0075*strength*collar*flutter,dy=-.0018*strength*collar*Math.abs(Math.sin(phase)),dz=-(.003+.0075*strength*gust)*collar*(.70+.30*Math.sin(phase*1.55));delta.set(dx,dy,dz).applyMatrix3(record.collarInverse);a[j]+=delta.x;a[j+1]+=delta.y;a[j+2]+=delta.z;maxCollar=Math.max(maxCollar,Math.hypot(dx,dy,dz));
          }
        }
        p.needsUpdate=true;if(normalDue||record.reactivated)updateNormals(record);
      }
      if(normalDue||reactivated)for(const group of crossHairWelds){if(!group[0].record.visibleNow)continue;normalSum.set(0,0,0);for(const entry of group)normalSum.add(normalVector.fromBufferAttribute(entry.record.geometry.attributes.normal,entry.i));if(normalSum.lengthSq()<1e-10)continue;normalSum.normalize();for(const entry of group){entry.record.geometry.attributes.normal.setXYZ(entry.i,normalSum.x,normalSum.y,normalSum.z);entry.record.geometry.attributes.normal.needsUpdate=true;}}
      maxWind=Math.max(maxHair,maxSkirt,maxCollar);stats.updates++;if(normalDue)stats.normalUpdates++;stats.maxWindMetres=Math.max(stats.maxWindMetres,maxWind);stats.maxWindByRegionMetres.hair=Math.max(stats.maxWindByRegionMetres.hair,maxHair);stats.maxWindByRegionMetres.skirt=Math.max(stats.maxWindByRegionMetres.skirt,maxSkirt);stats.maxWindByRegionMetres.collar=Math.max(stats.maxWindByRegionMetres.collar,maxCollar);stats.maxGarmentCorrectionMetres=Math.max(stats.maxGarmentCorrectionMetres,maxCorrection);stats.lastWind={x:filteredX,z:filteredZ};stats.rideBlend=smoothedRide;
    }
    function setQuality(value){quality=['low','medium','high'].includes(value)?value:'medium';stats.quality=quality;}
    function reset(){for(const record of records){record.geometry.attributes.position.array.set(record.base);record.geometry.attributes.normal.array.set(record.baseNormal);record.geometry.attributes.position.needsUpdate=true;record.geometry.attributes.normal.needsUpdate=true;}filteredX=filteredZ=0;accumulator=normalAccumulator=0;smoothedRide=0;hasPose=false;}
    function dispose(){if(disposed)return;for(const record of records){if(record.mesh.geometry===record.geometry)record.mesh.geometry=record.originalGeometry;record.geometry.dispose();}crossHairWelds.length=0;textures.clear();disposed=true;}
    return{update,setQuality,reset,dispose,metrics:stats,records};
  };
})();
