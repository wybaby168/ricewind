/* Ricewind IX — grounded gait, planted quiet breathing and everyday gestures. */
window.createMeshyRider=function(T,asset,bicycle){
  if(!asset?.rig?.scene)throw new Error('阳菜子的骨骼模型尚未载入。');
  const {group,bike,character,parts:bikeParts,materials,headlight}=bicycle;
  const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),Q=()=>new T.Quaternion(),clamp=T.MathUtils.clamp,TAU=Math.PI*2;
  const visualRoot=new T.Group();visualRoot.name='Hinako mode transition';character.add(visualRoot);
  const normalizationRoot=new T.Group();normalizationRoot.name='Hinako metre normalization';visualRoot.add(normalizationRoot);
  const modelRoot=asset.rig.scene;modelRoot.name='阳菜子 · Meshy低模';normalizationRoot.add(modelRoot);
  if(window.applyHinakoAppearance)window.applyHinakoAppearance(T,{root:modelRoot,originalTexture:asset.originalTexture,toneTexture:asset.toneTexture});
  modelRoot.updateMatrixWorld(true);
  const originalBounds=new T.Box3().setFromObject(modelRoot),originalSize=originalBounds.getSize(V()),height=1.585;
  if(!Number.isFinite(originalSize.y)||originalSize.y<.01)throw new Error('阳菜子模型的尺寸无效。');
  const normalizeScale=height/originalSize.y,centre=originalBounds.getCenter(V());
  normalizationRoot.scale.setScalar(normalizeScale);
  normalizationRoot.position.set(-centre.x*normalizeScale,-originalBounds.min.y*normalizeScale,-centre.z*normalizeScale);
  const allBones=[],meshes=[],boneByName=new Map(),rest=new Map();
  const canonical=n=>String(n).replace(/mixamorig[:_]?/gi,'').replace(/[^a-z0-9]/gi,'').toLowerCase();
  modelRoot.traverse(o=>{if(o.isBone){allBones.push(o);boneByName.set(canonical(o.name),o);}if(o.isSkinnedMesh){meshes.push(o);o.castShadow=o.receiveShadow=true;o.frustumCulled=false;for(const m of Array.isArray(o.material)?o.material:[o.material]){m.envMapIntensity=.38;m.roughness=Math.max(.58,m.roughness??.7);m.metalness=0;if(m.normalScale)m.normalScale.multiplyScalar(.55);m.needsUpdate=true;}}});
  const find=(...names)=>{for(const n of names){const b=boneByName.get(canonical(n));if(b)return b;}for(const n of names){const key=canonical(n);for(const [k,b]of boneByName)if(k.endsWith(key))return b;}return null;};
  const bones={hips:find('Hips','pelvis'),spine:find('Spine'),spine1:find('Spine1','Spine01'),spine2:find('Spine2','Spine02','Chest'),neck:find('Neck'),head:find('Head')};
  for(const side of ['Left','Right'])for(const suffix of ['Shoulder','Arm','ForeArm','Hand','UpLeg','Leg','Foot','ToeBase'])bones[side.toLowerCase()+suffix]=find(side+suffix);
  const required=['hips','head','leftArm','leftForeArm','leftHand','leftUpLeg','leftLeg','leftFoot','rightArm','rightForeArm','rightHand','rightUpLeg','rightLeg','rightFoot'];
  const missing=required.filter(k=>!bones[k]);if(missing.length)throw new Error('阳菜子骨骼缺少：'+missing.join(', '));
  character.updateMatrixWorld(true);
  for(const b of allBones)rest.set(b,{position:b.position.clone(),quaternion:b.quaternion.clone(),scale:b.scale.clone()});
  function localPoint(o){return character.worldToLocal(o.getWorldPosition(V()));}
  function actorQuaternion(o){return character.getWorldQuaternion(Q()).invert().multiply(o.getWorldQuaternion(Q()));}
  const neutralHips=localPoint(bones.hips),neutralUpperLegCentre=localPoint(bones.leftUpLeg).add(localPoint(bones.rightUpLeg)).multiplyScalar(.5);
  const hipJointOffset=bones.hips.worldToLocal(character.localToWorld(neutralUpperLegCentre.clone()));
  const headRestCentre=localPoint(bones.head).add(V(0,.065,0)),headOffset=bones.head.worldToLocal(character.localToWorld(headRestCentre));
  const limbInfo=[];
  function solePitchHull(samples,scale,orientation){
    const points=samples.map(p=>p.clone().multiply(scale).applyQuaternion(orientation)).sort((a,b)=>a.y-b.y||a.z-b.z),cross=(a,b,c)=>(b.y-a.y)*(c.z-a.z)-(b.z-a.z)*(c.y-a.y);
    const half=values=>{const hull=[];for(const p of values){while(hull.length>1&&cross(hull[hull.length-2],hull[hull.length-1],p)<=0)hull.pop();hull.push(p);}return hull.slice(0,-1);};
    return half(points).concat(half(points.slice().reverse()));
  }
  for(const sideName of ['left','right']){
    const upper=bones[sideName+'UpLeg'],lower=bones[sideName+'Leg'],foot=bones[sideName+'Foot'];
    const side=Math.sign(localPoint(upper).x)|| (sideName==='left'?1:-1),footPos=localPoint(foot);
    const solePoints=[],soleVertices=[];for(const mesh of meshes){mesh.skeleton.update();const attr=mesh.geometry.attributes.position;for(let i=0;i<attr.count;i++){const p=V().fromBufferAttribute(attr,i);mesh.applyBoneTransform(i,p);p.applyMatrix4(mesh.matrixWorld);character.worldToLocal(p);if(Math.sign(p.x)===side&&p.y<.09&&Math.abs(p.x-footPos.x)<.12){solePoints.push(p);soleVertices.push({mesh,index:i});}}}
    const soleBounds=solePoints.length?new T.Box3().setFromPoints(solePoints):new T.Box3(V(footPos.x-.04,0,footPos.z-.07),V(footPos.x+.04,.06,footPos.z+.13));
    const contactZ=T.MathUtils.lerp(soleBounds.min.z,soleBounds.max.z,.67),soleActor=V(footPos.x,soleBounds.min.y,contactZ),footContact=foot.worldToLocal(character.localToWorld(soleActor));
    const soleEnds=[0,1].map(t=>foot.worldToLocal(character.localToWorld(V(footPos.x,soleBounds.min.y,T.MathUtils.lerp(soleBounds.min.z,soleBounds.max.z,t))))),soleSamples=solePoints.map(p=>foot.worldToLocal(character.localToWorld(p.clone())));
    const hand=bones[sideName+'Hand'],handPos=localPoint(hand),knuckles=['Index1','Middle1','Ring1','Pinky1'].map(n=>find(sideName+'Hand'+n)).filter(Boolean);
    const palmActor=knuckles.length?knuckles.reduce((a,b)=>a.add(localPoint(b)),V()).multiplyScalar(1/knuckles.length).lerp(handPos,.50):handPos.clone().add(V(0,-.035,0));
    const palmLocal=hand.worldToLocal(character.localToWorld(palmActor.clone())),palmForward=palmActor.clone().sub(handPos).normalize();
    const handNeutral=actorQuaternion(hand),footNeutral=actorQuaternion(foot);
    const handForwardLocal=palmForward.applyQuaternion(handNeutral.clone().invert());
    const indexBase=find(sideName+'HandIndex1'),pinkyBase=find(sideName+'HandPinky1'),widthActor=indexBase&&pinkyBase?localPoint(indexBase).sub(localPoint(pinkyBase)):V(0,0,1),handWidthLocal=widthActor.applyQuaternion(handNeutral.clone().invert()).addScaledVector(handForwardLocal,-widthActor.dot(handForwardLocal)).normalize();
    const handBasis=Q().setFromRotationMatrix(new T.Matrix4().makeBasis(handWidthLocal,handForwardLocal,handWidthLocal.clone().cross(handForwardLocal).normalize()));
    const fingers=[];for(const finger of ['Index','Middle','Ring','Pinky','Thumb'])for(let i=1;i<=3;i++){const b=find(sideName+'Hand'+finger+i);if(b)fingers.push({bone:b,finger,joint:i});}
    const arm=bones[sideName+'Arm'],forearm=bones[sideName+'ForeArm'],forearmLength=forearm.getWorldPosition(V()).distanceTo(hand.getWorldPosition(V())),armLength=arm.getWorldPosition(V()).distanceTo(forearm.getWorldPosition(V()))+forearmLength,handFromForearm=actorQuaternion(forearm).invert().multiply(handNeutral);
    limbInfo.push({sideName,side,upper,lower,foot,toe:bones[sideName+'ToeBase'],arm,forearm,armLength,forearmLength,handFromForearm,hand,footContact,soleEnds,soleSamples,soleVertices,palmLocal,handForwardLocal,handNeutral,handBasis,footNeutral,solePitchHull:solePitchHull(soleSamples,foot.getWorldScale(V()),footNeutral),neutralFoot:footPos.clone(),fingers,legLength:upper.getWorldPosition(V()).distanceTo(lower.getWorldPosition(V()))+lower.getWorldPosition(V()).distanceTo(foot.getWorldPosition(V())),plant:null,lastFootLocal:null});
  }
  function restoreBindPose(){for(const b of allBones){const r=rest.get(b);b.position.copy(r.position);b.quaternion.copy(r.quaternion);b.scale.copy(r.scale);}}
  function setWorldQuaternion(b,q){b.quaternion.copy(b.parent.getWorldQuaternion(Q()).invert().multiply(q));b.updateMatrixWorld(true);}
  function setWorldPosition(b,p){b.position.copy(b.parent.worldToLocal(p.clone()));b.updateMatrixWorld(true);}
  function rotateActorAxis(b,axis,angle){if(!b||Math.abs(angle)<1e-8)return;const worldAxis=axis.clone().applyQuaternion(character.getWorldQuaternion(Q()));setWorldQuaternion(b,Q().setFromAxisAngle(worldAxis,angle).multiply(b.getWorldQuaternion(Q())));}
  function aimChild(b,child,target){const origin=b.getWorldPosition(V()),from=child.getWorldPosition(V()).sub(origin),to=target.clone().sub(origin);if(from.lengthSq()<1e-12||to.lengthSq()<1e-12)return;setWorldQuaternion(b,Q().setFromUnitVectors(from.normalize(),to.normalize()).multiply(b.getWorldQuaternion(Q())));}
  function solveTwoBone(a,b,c,target,pole){
    a.updateWorldMatrix(true,true);const pa=a.getWorldPosition(V()),pb=b.getWorldPosition(V()),pc=c.getWorldPosition(V()),l1=pa.distanceTo(pb),l2=pb.distanceTo(pc),delta=target.clone().sub(pa),raw=delta.length(),d=clamp(raw,Math.abs(l1-l2)+1e-5,l1+l2-1e-5),dir=delta.divideScalar(raw||1);
    let normal=pole.clone().sub(pa).addScaledVector(dir,-pole.clone().sub(pa).dot(dir));if(normal.lengthSq()<1e-9)normal=V(0,0,1).addScaledVector(dir,-dir.z);normal.normalize();
    const along=(l1*l1-l2*l2+d*d)/(2*d),bend=Math.sqrt(Math.max(0,l1*l1-along*along)),elbow=pa.clone().addScaledVector(dir,along).addScaledVector(normal,bend),reachable=pa.clone().addScaledVector(dir,d);
    aimChild(a,b,elbow);aimChild(b,c,reachable);return{error:c.getWorldPosition(V()).distanceTo(target),clamped:Math.abs(raw-d)>1e-4};
  }
  function ridingElbowPole(l,wrist,forward,preferred){
    const shoulder=l.arm.getWorldPosition(V()),upperLength=l.armLength-l.forearmLength,delta=wrist.clone().sub(shoulder),distance=delta.length(),axis=delta.divideScalar(distance||1),along=(upperLength*upperLength-l.forearmLength*l.forearmLength+distance*distance)/(2*distance),radius=Math.sqrt(Math.max(0,upperLength*upperLength-along*along)),centre=shoulder.clone().addScaledVector(axis,along);
    const projected=p=>{const d=p.clone().sub(shoulder);return d.addScaledVector(axis,-d.dot(axis)).normalize();};
    const first=projected(preferred),last=projected(wrist.clone().addScaledVector(forward,-l.forearmLength));
    if(first.lengthSq()<.5||last.lengthSq()<.5||radius<1e-5)return preferred;
    const angle=Math.atan2(axis.dot(first.clone().cross(last)),first.dot(last)),tangent=axis.clone().cross(first),point=t=>centre.clone().addScaledVector(first,radius*Math.cos(angle*t)).addScaledVector(tangent,radius*Math.sin(angle*t));
    const bend=t=>wrist.clone().sub(point(t)).angleTo(forward),limit=T.MathUtils.degToRad(32);
    if(bend(0)<=limit)return preferred;
    const localShoulder=worldToActor(shoulder),minimumSide=Math.max(.025,localShoulder.x*l.side-.005),allowed=t=>{const p=worldToActor(point(t));return p.x*l.side>=minimumSide&&p.y<localShoulder.y-.045;};
    // Move only as far around the elbow's circle as needed to relax the wrist.
    // The inside elbow must remain beside its own shoulder, never through the chest.
    let end=1,previous=0;
    for(let i=1;i<=12;i++){const t=i/12;if(!allowed(t)){let lo=previous,hi=t;for(let k=0;k<14;k++){const mid=(lo+hi)*.5;if(allowed(mid))lo=mid;else hi=mid;}end=lo;break;}previous=t;}
    if(bend(end)>limit)return point(end);
    let lo=0,hi=end;for(let i=0;i<16;i++){const mid=(lo+hi)*.5;if(bend(mid)>limit)lo=mid;else hi=mid;}return point(hi);
  }
  function rotateOffset(b,offset,q){return offset.clone().multiply(b.getWorldScale(V())).applyQuaternion(q);}
  function actorToWorld(p){return character.localToWorld(p.clone());}
  function worldToActor(p){return character.worldToLocal(p.clone());}
  function clipFor(gltf,needle){const clips=gltf?.animations||[];return clips.find(c=>needle.test(c.name))||clips[0]||null;}
  function normalizeClip(source,name){if(!source)return null;const tracks=[];for(const original of source.tracks){const dot=original.name.lastIndexOf('.'),property=original.name.slice(dot+1),sourceName=original.name.slice(0,dot),bone=find(sourceName.replace(/^.*bones\[([^\]]+)\]$/,'$1'));if(!bone||property==='scale')continue;const track=original.clone();track.name=bone.name+'.'+property;if(bone===bones.hips&&property==='position'){const p=rest.get(bone).position,baseline=track.values[1];for(let i=0;i<track.values.length;i+=3){track.values[i]=p.x;track.values[i+1]=p.y+track.values[i+1]-baseline;track.values[i+2]=p.z;}}tracks.push(track);}return tracks.length?new T.AnimationClip(name,source.duration,tracks):null;}
  const clips={walk:normalizeClip(clipFor(asset.walk,/walk/i),'HinakoWalk'),idle:normalizeClip(clipFor(asset.idle,/idle/i),'HinakoIdle'),run:normalizeClip(clipFor(asset.run,/run/i),'HinakoRun')};
  if(!clips.walk)throw new Error('阳菜子的步行动画尚未载入。');
  const mixer=new T.AnimationMixer(modelRoot),actions={};for(const [name,clip] of Object.entries(clips))if(clip){const action=mixer.clipAction(clip);action.play();action.paused=true;action.setEffectiveWeight(0);actions[name]=action;}
  // Derive each heel-strike phase from the supplied clip's actual ankle path.
  // Meshy's ankle axes differ from this scan's bind axes; the hip/knee motion
  // remains from the clip while shoes use their measured bind orientation.
  const gaitOffsets={};for(const name of ['walk','run'])if(actions[name]){const phase={};for(const l of limbInfo)phase[l.sideName]={z:-Infinity,at:0};actions[name].setEffectiveWeight(1);for(let i=0;i<64;i++){actions[name].time=i/64*clips[name].duration;mixer.update(0);character.updateMatrixWorld(true);for(const l of limbInfo){const z=localPoint(l.foot).z;if(z>phase[l.sideName].z)phase[l.sideName]={z,at:i/64};}}actions[name].setEffectiveWeight(0);gaitOffsets[name]=Object.fromEntries(limbInfo.map(l=>[l.sideName,phase[l.sideName].at]));}restoreBindPose();character.updateMatrixWorld(true);
  // Sample the original Three.js tracks deterministically. AnimationMixer's
  // unchanged-value cache cannot be used after procedural IK restores bind
  // transforms, because a repeated time must still reapply every clip channel.
  const clipTracks=Object.fromEntries(Object.entries(clips).filter(([,clip])=>clip).map(([name,clip])=>[name,clip.tracks.map(track=>{const dot=track.name.lastIndexOf('.');return{bone:find(track.name.slice(0,dot)),property:track.name.slice(dot+1),interpolant:track.createInterpolant()};})]));
  const poseAccumulators=new Map(allBones.map(b=>[b,{position:V(),quaternion:Q(),positionWeight:0,quaternionWeight:0}])),sampleQuaternion=Q();
  function applyAnimationTracks(){
    for(const a of poseAccumulators.values()){a.position.set(0,0,0);a.positionWeight=a.quaternionWeight=0;}
    for(const [name,action]of Object.entries(actions)){const weight=action.getEffectiveWeight();if(weight<1e-8)continue;for(const track of clipTracks[name]){if(!track.bone)continue;const a=poseAccumulators.get(track.bone),value=track.interpolant.evaluate(action.time);if(track.property==='quaternion'){sampleQuaternion.fromArray(value).normalize();if(a.quaternionWeight===0)a.quaternion.copy(sampleQuaternion);else a.quaternion.slerp(sampleQuaternion,weight/(a.quaternionWeight+weight));a.quaternionWeight+=weight;}else if(track.property==='position'){a.position.x+=value[0]*weight;a.position.y+=value[1]*weight;a.position.z+=value[2]*weight;a.positionWeight+=weight;}}}
    for(const [bone,a]of poseAccumulators){const bind=rest.get(bone);if(a.quaternionWeight>0)bone.quaternion.slerpQuaternions(bind.quaternion,a.quaternion,Math.min(1,a.quaternionWeight));if(a.positionWeight>0)bone.position.copy(bind.position).multiplyScalar(Math.max(0,1-a.positionWeight)).add(a.position);}
  }
  // The clip phase follows actual travelled distance, so stopping never advances a phantom step.
  let walkCycles=0,walkWeight=0,runWeight=0,mode='ride',modeElapsed=1,transition=null,initialized=false,secondary=null,face=null,headGraft=null,idleElapsed=0,idleBodyBlend=0;
  const transitionDuration=.42,metrics={triangles:meshes.reduce((n,m)=>n+(m.geometry.index?.count||m.geometry.attributes.position.count)/3,0),boneCount:allBones.length,mode:'ride',footErrors:[],handErrors:[],ikClamps:0,walkStride:.96,runStride:1.46,footContacts:[],footstepSerial:0,lastFootstepSide:null,idleAction:'standing',idleElapsed:0,gaitOffsets,clipNames:Object.keys(clips).filter(k=>clips[k]),skinMeshes:meshes.length};
  let rideBlend=1;
  const transitionPosition=V(),transitionRotation=Q(),identityRotation=Q();
  function setMode(next){next=next==='walk'?'walk':'ride';if(next===mode)return;character.updateWorldMatrix(true,true);transition={worldOrigin:visualRoot.getWorldPosition(V()),worldRotation:visualRoot.getWorldQuaternion(Q()),poses:new Map(allBones.map(b=>[b,{position:b.position.clone(),quaternion:b.quaternion.clone()}])),offsetReady:false,fromRide:rideBlend};mode=next;modeElapsed=0;for(const l of limbInfo){l.plant=null;l.lastFootLocal=null;l.wasGrounded=undefined;}}
  function finishPose(dt,time,state){
    const step=clamp(dt,0,.1);modeElapsed+=step;const t=clamp(modeElapsed/transitionDuration,0,1),e=t*t*(3-2*t);rideBlend=transition?T.MathUtils.lerp(transition.fromRide,mode==='ride'?1:0,e):(mode==='ride'?1:0);
    if(transition){if(!transition.offsetReady){character.updateWorldMatrix(true,false);transitionPosition.copy(character.worldToLocal(transition.worldOrigin.clone()));transitionRotation.copy(character.getWorldQuaternion(Q()).invert().multiply(transition.worldRotation));transition.offsetReady=true;}for(const b of allBones){const p=transition.poses.get(b),targetQuaternion=b.quaternion.clone();b.position.lerpVectors(p.position,b.position,e);b.quaternion.slerpQuaternions(p.quaternion,targetQuaternion,e);}visualRoot.position.copy(transitionPosition).multiplyScalar(1-e);visualRoot.quaternion.slerpQuaternions(transitionRotation,identityRotation,e);if(t>=1){transition=null;visualRoot.position.set(0,0,0);visualRoot.quaternion.identity();}}
    character.updateWorldMatrix(true,true);for(const m of meshes)m.skeleton.update();
    headGraft?.setDetail?.(state.cameraDistance,state.quality||'high');
    if(secondary)secondary.update(step,time,{...state,mode,rideBlend,height,rideTargets:currentRideTargets});
    character.updateWorldMatrix(true,true);if(face)face.update(step,time,{...state,mode,rideBlend,height,idleElapsed,idleAction:metrics.idleAction,idleGazeX:metrics.idleGazeX||0,idleGazeY:metrics.idleGazeY||0});metrics.mode=mode;metrics.transitioning=!!transition;metrics.rideBlend=rideBlend;initialized=true;
  }
  let currentRideTargets=null;
  function startPose(){visualRoot.position.set(0,0,0);visualRoot.quaternion.identity();restoreBindPose();character.updateWorldMatrix(true,true);}
  function ridePose(state,dt,time){
    setMode('ride');startPose();idleElapsed=0;idleBodyBlend=0;metrics.idleBodyWeight=0;metrics.idleBreath=0;metrics.idleSwayMm=0;metrics.idleGazeX=metrics.idleGazeY=metrics.headTurnDegrees=0;metrics.footContacts=[];const angle=Number.isFinite(state.pedalAngle)?state.pedalAngle:0,steer=state.steer||0,bob=state.pedaling?Math.sin(angle*2)*.001:0;
    bicycle.updateBike(state);character.updateWorldMatrix(true,true);bike.updateWorldMatrix(true,true);
    rotateActorAxis(bones.hips,V(1,0,0),.035);
    const hipCentre=actorToWorld(V(-Math.sin(steer)*.11,.943+bob,-.229)),rootRotation=bones.hips.getWorldQuaternion(Q());setWorldPosition(bones.hips,hipCentre.sub(rotateOffset(bones.hips,hipJointOffset,rootRotation)));
    const torsoLean=.64+Math.abs(steer)*.46,totalLean=torsoLean+.32;
    rotateActorAxis(bones.spine,V(1,0,0),torsoLean);rotateActorAxis(bones.spine,V(0,0,1),steer*.22);rotateActorAxis(bones.spine1,V(1,0,0),.20);rotateActorAxis(bones.spine2,V(1,0,0),.12);rotateActorAxis(bones.spine2,V(0,1,0),steer*1.15);for(const l of limbInfo)rotateActorAxis(bones[l.sideName+'Shoulder'],V(0,1,0),-l.side*.35);rotateActorAxis(bones.neck,V(1,0,0),-(totalLean-.1)*.5);rotateActorAxis(bones.head,V(1,0,0),-(totalLean-.1)*.5);rotateActorAxis(bones.head,V(0,1,0),Math.sin(time*.47)*.018-steer*.35);
    const actorQ=character.getWorldQuaternion(Q()),knees=[],ankles=[],grips=[];metrics.footErrors=[];metrics.handErrors=[];metrics.ikClamps=0;
    for(const l of limbInfo){
      const a=angle+(l.side===-1?Math.PI:0),pitch=.055*Math.sin(a),pedal=bikeParts.pedals[l.side===-1?0:1],contact=pedal.localToWorld(V(0,.0135,0));
      const footQ=actorQ.clone().multiply(Q().setFromAxisAngle(V(1,0,0),pitch)).multiply(l.footNeutral),ankle=contact.clone().sub(rotateOffset(l.foot,l.footContact,footQ));
      const leg=solveTwoBone(l.upper,l.lower,l.foot,ankle,actorToWorld(V(l.side*.24,.72,.75)));setWorldQuaternion(l.foot,footQ);if(l.toe)l.toe.quaternion.copy(rest.get(l.toe).quaternion);
      const actualContact=l.foot.localToWorld(l.footContact.clone());metrics.footErrors.push({side:l.side,error:actualContact.distanceTo(contact)});metrics.ikClamps+=leg.clamped?1:0;knees.push({side:l.side,position:localPoint(l.lower)});ankles.push({side:l.side,position:localPoint(l.foot)});
      // The imported hand origin lies above its palm surface. These offsets
      // come from the evaluated palm/finger mesh against the 19 mm grip; the
      // repaired right hand needs a small steering-dependent contact correction.
      const palmLift=l.side>0?.048:.050+steer*.0085,gripAnchor=bikeParts.grips.find(g=>g.userData.side===l.side),grip=gripAnchor.localToWorld(V(0,palmLift,0)),barAxis=V().fromArray(gripAnchor.userData.axis||[0,0,-1]),width=barAxis.clone().negate(),forward=V(l.side*Math.abs(width.z),.15,Math.abs(width.x)).normalize();
      width.applyAxisAngle(V(0,1,0),steer).applyQuaternion(actorQ);forward.applyAxisAngle(V(0,1,0),steer).applyQuaternion(actorQ);
      const handQ=Q().setFromRotationMatrix(new T.Matrix4().makeBasis(width,forward,width.clone().cross(forward).normalize())).multiply(l.handBasis.clone().invert());
      const wrist=grip.clone().sub(rotateOffset(l.hand,l.palmLocal,handQ)),shoulder=localPoint(l.arm),preferredPole=actorToWorld(shoulder.clone().add(V(l.side*.045,-.30,-.10))),elbowPole=ridingElbowPole(l,wrist,forward,preferredPole),arm=solveTwoBone(l.arm,l.forearm,l.hand,wrist,elbowPole);setWorldQuaternion(l.hand,handQ);
      for(const finger of l.fingers){const amount=finger.finger==='Thumb'?[.25,.38,.25][finger.joint-1]:[.55,.68,.38][finger.joint-1],axis=width.clone().multiplyScalar(-l.side);setWorldQuaternion(finger.bone,Q().setFromAxisAngle(axis,amount).multiply(finger.bone.getWorldQuaternion(Q())));}
      metrics.handErrors.push({side:l.side,error:l.hand.localToWorld(l.palmLocal.clone()).distanceTo(grip)});metrics.ikClamps+=arm.clamped?1:0;grips.push({side:l.side,position:worldToActor(grip)});
    }
    currentRideTargets={hips:localPoint(bones.hips),knees,ankles,grips};finishPose(dt,time,state);
  }
  const smoothUnit=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
  function gestureEnvelope(t,start,duration,ramp){return smoothUnit((t-start)/ramp)*(1-smoothUnit((t-start-duration+ramp)/ramp));}
  function relaxedHandQuaternion(l,actorQ,forward=V(l.side*.045,-.998,.038)){
    // Preserve the scan's wrist roll while bringing its fingers gently down.
    const from=l.handForwardLocal.clone().applyQuaternion(l.handNeutral).normalize();
    return actorQ.clone().multiply(Q().setFromUnitVectors(from,forward.normalize())).multiply(l.handNeutral);
  }
  function limitWristBend(l,handQ,maximum){
    const fore=l.hand.getWorldPosition(V()).sub(l.forearm.getWorldPosition(V())).normalize(),fingers=l.handForwardLocal.clone().applyQuaternion(handQ).normalize(),angle=fore.angleTo(fingers);
    if(angle<=maximum)return handQ;
    const swing=Q().setFromUnitVectors(fore,fingers),limited=fore.clone().applyQuaternion(Q().slerpQuaternions(Q(),swing,maximum/angle));
    return Q().setFromUnitVectors(fingers,limited).multiply(handQ);
  }
  function poseNaturalArms(time,actorQ,still,hairWeight,hairTime,idleMotion){
    for(const l of limbInfo){
      const shoulder=localPoint(l.arm),offset=gaitOffsets.walk?.[l.sideName]||0,p=(walkCycles-offset+20)%1;
      // The arm opposite the advancing foot goes forward; both elbows stay close.
      const swing=-Math.cos(p*TAU)*T.MathUtils.lerp(.052,.092,runWeight)*walkWeight;
      // A relaxed elbow sits beside/slightly behind the rib cage. An outward,
      // forward pole made the old forearm turn back inward at the elbow even
      // though its wrist endpoint was correct. Scale the reach to each arm's
      // measured length rather than imposing the same shortening on both.
      const armSwing=-swing/l.armLength;
      // Walking keeps the repaired loose arm. Jogging folds the forearm gently
      // forward (about 55 degrees at the elbow), with the upper arm beside the
      // ribs; the hand follows that forearm instead of hanging from the wrist.
      const upperArm=l.armLength-l.forearmLength,jogElbow=.98;
      const relaxedReach=V(l.side*.045,-l.armLength*.985,.028),jogReach=V(l.side*.035,-upperArm-l.forearmLength*Math.cos(jogElbow),l.forearmLength*Math.sin(jogElbow));
      let wrist=shoulder.clone().add(relaxedReach.lerp(jogReach,runWeight).applyAxisAngle(V(1,0,0),armSwing));
      // Passive arms follow the slow breath and weight transfer, with less than
      // 2 mm of independent wrist settling. They remain beside the thighs.
      const relax=idleMotion.weight*(1-hairWeight);
      wrist.add(V(l.side*Math.sin(time*.61+l.side*.5)*.0008,Math.sin(time*.73+l.side*.4)*.0007,Math.sin(time*.57+l.side*.7)*.0014).multiplyScalar(relax));
      let pole=shoulder.clone().add(V(l.side*.018,-l.armLength*.54,T.MathUtils.lerp(-.085,-.11,runWeight)).applyAxisAngle(V(1,0,0),armSwing));
      const handForward=V(l.side*.04,-.994,.065).lerp(V(l.side*.035,-Math.cos(jogElbow),Math.sin(jogElbow)),runWeight).normalize();
      let handQ=relaxedHandQuaternion(l,actorQ,handForward.applyAxisAngle(V(1,0,0),armSwing*.75));
      if(l.side>0&&hairWeight>1e-5){
        const head=localPoint(bones.head),brush=smoothUnit((hairTime-1.1)/1.1),palm=head.clone().add(V(.096-brush*.006,.068+.006*Math.sin(brush*Math.PI),.054-brush*.028));
        const hairForward=V(-.10,.97,-.22).normalize(),hairWidth=V(0,0,-1).addScaledVector(hairForward,hairForward.z).normalize();
        const hairQ=actorQ.clone().multiply(Q().setFromRotationMatrix(new T.Matrix4().makeBasis(hairWidth,hairForward,hairWidth.clone().cross(hairForward).normalize()))).multiply(l.handBasis.clone().invert());
        const hairWrist=worldToActor(actorToWorld(palm).sub(rotateOffset(l.hand,l.palmLocal,hairQ)));
        // The hand travels in front of the chest instead of through the shoulder
        // singularity. Keep the elbow below the hand throughout the gesture.
        wrist.lerp(hairWrist,hairWeight).add(V(.012,0,.18).multiplyScalar(Math.sin(hairWeight*Math.PI)));
        pole.lerp(shoulder.clone().add(V(.085,-.32,-.04)),hairWeight);
      }
      solveTwoBone(l.arm,l.forearm,l.hand,actorToWorld(wrist),actorToWorld(pole));
      if(l.side>0&&hairWeight>0){
        handQ.slerp(l.forearm.getWorldQuaternion(Q()).multiply(l.handFromForearm),smoothUnit(hairWeight/.35));
        const touch=smoothUnit((hairWeight-.65)/.35),from=l.handForwardLocal.clone().applyQuaternion(handQ).normalize(),toward=V(-.22,.83,-.51).normalize().applyQuaternion(actorQ),turn=Q().setFromUnitVectors(from,toward);
        handQ.premultiply(Q().slerpQuaternions(Q(),turn,touch));
      }
      setWorldQuaternion(l.hand,limitWristBend(l,handQ,T.MathUtils.degToRad(32)));
      for(const f of l.fingers){const hairCurl=l.side>0?hairWeight:0,curl=f.finger==='Thumb'?.06+.08*hairCurl:T.MathUtils.lerp([.10,.12,.08][f.joint-1],[.22,.20,.12][f.joint-1],hairCurl),axis=V(0,0,-l.side).applyQuaternion(actorQ);setWorldQuaternion(f.bone,Q().setFromAxisAngle(axis,curl).multiply(f.bone.getWorldQuaternion(Q())));}
    }
  }
  function walkPose(state,dt,time){
    setMode('walk');startPose();const speed=Math.max(0,state.speed||0),isRun=!!actions.run&&speed>2.05,targetWalk=clamp(speed/.32,0,1),step=clamp(dt,0,.1),ease=1-Math.exp(-step*14);
    walkWeight+=(targetWalk-walkWeight)*ease;runWeight+=((isRun?1:0)-runWeight)*ease;walkCycles+=speed*step/T.MathUtils.lerp(metrics.walkStride,metrics.runStride,runWeight);
    if(step>0){if(speed>.08)idleElapsed=0;else idleElapsed+=step;}
    // No Meshy idle or exaggerated clip shoulder swing is mixed in. The measured
    // skeleton lengths drive a restrained gait, and stationary shoes stay planted.
    for(const a of Object.values(actions))a.setEffectiveWeight(0);
    const still=1-walkWeight,actorQ=character.getWorldQuaternion(Q()),phase=walkCycles*TAU;
    // Only relaxed standing receives this layer. Filtering the weight, while
    // keeping its phase continuous, avoids resetting the torso on the first
    // walking frame or snapping when an interaction starts.
    const idleTarget=still*(state.gesture?0:1);
    idleBodyBlend+=(idleTarget-idleBodyBlend)*(1-Math.exp(-step*5));
    const breath=Math.sin(time*TAU/4.7),sway=Math.sin(time*.46)*.0032+Math.sin(time*.79+.6)*.0007;
    const idleMotion={weight:idleBodyBlend,breath:breath*idleBodyBlend,x:sway*idleBodyBlend,z:Math.sin(time*.34)*.0013*idleBodyBlend,roll:Math.sin(time*.46)*.0042*idleBodyBlend,yaw:Math.sin(time*.31)*.0048*idleBodyBlend};
    metrics.idleBodyWeight=idleBodyBlend;metrics.idleBreath=idleMotion.breath;metrics.idleSwayMm=idleMotion.x*1000;
    // A quiet pause, a held left glance, a held right glance, then one hair
    // tuck. Eyes can lead the head by 220 ms; limits remain in the facial rig.
    const idlePhase=idleElapsed%31,hairTime=idlePhase-20.3,hairWeight=gestureEnvelope(idlePhase,20.3,3.9,1.2)*still*(state.gesture?0:1);
    const glanceAt=t=>gestureEnvelope(t,5.6,5,1.25)*T.MathUtils.degToRad(28)-gestureEnvelope(t,12.6,4.8,1.2)*T.MathUtils.degToRad(25);
    const glance=glanceAt(idlePhase)*still;
    const eyeLead=(glanceAt(idlePhase+.22)-glanceAt(idlePhase))*.35;
    metrics.idleGazeX=clamp((eyeLead+glance*.028)*still,-.030,.030);metrics.idleGazeY=-hairWeight*.010;
    const gaitPhase=(walkCycles-(gaitOffsets.walk?.left||0))*TAU;
    // Fixed reach allowance keeps a long rear step from dropping the entire
    // skeleton. Only a 4 mm walking pelvis cycle remains; jogging has a smooth
    // 14 mm spring cycle with its peak in the flight interval.
    const pelvisCycle=T.MathUtils.lerp(-Math.cos(gaitPhase*2)*.002,Math.cos(gaitPhase*2-.45*TAU*2)*.007,runWeight);
    const hip=neutralHips.clone().add(V(Math.sin(phase)*.003*walkWeight+idleMotion.x,(-T.MathUtils.lerp(.052,.074,runWeight)+pelvisCycle)*walkWeight,idleMotion.z));
    setWorldPosition(bones.hips,actorToWorld(hip));
    rotateActorAxis(bones.hips,V(0,1,0),Math.sin(phase)*.027*walkWeight+idleMotion.yaw);rotateActorAxis(bones.hips,V(0,0,1),Math.sin(phase)*.010*walkWeight+idleMotion.roll);
    rotateActorAxis(bones.spine,V(0,0,1),-Math.sin(phase)*.005*walkWeight-idleMotion.roll*.68);rotateActorAxis(bones.spine,V(1,0,0),T.MathUtils.lerp(.009,.055,runWeight)*walkWeight+idleMotion.breath*.0040);
    rotateActorAxis(bones.spine1,V(0,1,0),-Math.sin(phase)*.019*walkWeight-idleMotion.yaw*.55);rotateActorAxis(bones.spine1,V(1,0,0),idleMotion.breath*.0055);rotateActorAxis(bones.spine2,V(1,0,0),.018*runWeight-idleMotion.breath*.0015);
    // Small clavicle lifts make inhalation visible without stretching the skin
    // or scaling bones. The arm IK below follows these moving shoulder anchors.
    for(const l of limbInfo){const shoulderBone=bones[l.sideName+'Shoulder'];if(shoulderBone){const p=shoulderBone.getWorldPosition(V());p.add(V(0,idleMotion.breath*.0008,idleMotion.breath*.00025).applyQuaternion(actorQ));setWorldPosition(shoulderBone,p);rotateActorAxis(shoulderBone,V(0,0,1),-l.side*idleMotion.breath*.002);}}
    rotateActorAxis(bones.neck,V(1,0,0),-idleMotion.breath*.0035);
    rotateActorAxis(bones.neck,V(0,1,0),glance*.35+hairWeight*.022);rotateActorAxis(bones.head,V(0,1,0),glance*.65+hairWeight*.045);
    rotateActorAxis(bones.head,V(0,0,1),-.026*hairWeight);rotateActorAxis(bones.head,V(1,0,0),Math.sin(idleElapsed*.42)*.009*still);
    character.updateWorldMatrix(true,true);
    const targets=[],stanceDuration=T.MathUtils.lerp(.55,.40,runWeight),stride=T.MathUtils.lerp(metrics.walkStride,metrics.runStride,runWeight);
    let hipDrop=0;
    for(const l of limbInfo){
      const offset=gaitOffsets.walk?.[l.sideName]||0,p=(walkCycles-offset+20)%1,swing=p>=stanceDuration,u=clamp((p-stanceDuration)/(1-stanceDuration),0,1),travel=stride*stanceDuration;
      const z=swing?T.MathUtils.lerp(-travel*.5,travel*.5,smoothUnit(u)):travel*(.5-p/stanceDuration);
      const clearance=swing?Math.sin(u*Math.PI)**1.35*T.MathUtils.lerp(.035,.085,runWeight)*walkWeight:0;
      let pitch=0;if(!swing){const q=p/stanceDuration;pitch=q<.16?T.MathUtils.lerp(-.105,0,q/.16):q>.77?T.MathUtils.lerp(0,.185,(q-.77)/.23):0;}else pitch=u<.36?T.MathUtils.lerp(.185,-.055,u/.36):T.MathUtils.lerp(-.055,-.105,(u-.36)/.64);
      const localQ=Q().setFromAxisAngle(V(1,0,0),pitch*walkWeight).multiply(l.footNeutral),footQ=actorQ.clone().multiply(localQ);
      let soleMin=Infinity;const cp=Math.cos(pitch*walkWeight),sp=Math.sin(pitch*walkWeight);for(const point of l.solePitchHull)soleMin=Math.min(soleMin,point.y*cp-point.z*sp);
      const ankle=V(l.side*.052,clearance-soleMin,l.neutralFoot.z+z*walkWeight),upper=localPoint(l.upper),horizontal=(upper.x-ankle.x)**2+(upper.z-ankle.z)**2;
      const vertical=Math.sqrt(Math.max(.001,(l.legLength*.994)**2-horizontal));hipDrop=Math.max(hipDrop,upper.y-ankle.y-vertical);
      targets.push({limb:l,ankle,footQ,phase:p,stance:!swing});
    }
    // This is now only an exceptional reach guard while speed or heading
    // changes, not the phase-driven source of vertical character motion.
    if(hipDrop>0)setWorldPosition(bones.hips,bones.hips.getWorldPosition(V()).add(V(0,-hipDrop,0).applyQuaternion(actorQ)));
    metrics.reachCorrection=hipDrop;
    for(const target of targets){const {limb:l,ankle,footQ}=target;solveTwoBone(l.upper,l.lower,l.foot,actorToWorld(ankle),actorToWorld(V(l.side*.065,.49,.42)));setWorldQuaternion(l.foot,footQ);if(l.toe)l.toe.quaternion.copy(rest.get(l.toe).quaternion);}
    // Heel/forefoot samples, rather than the ankle origin, define the ground plane.
    let minimum=Infinity;const inverseActor=character.matrixWorld.clone().invert();for(const l of limbInfo){const e=new T.Matrix4().multiplyMatrices(inverseActor,l.foot.matrixWorld).elements;for(const p of l.soleSamples)minimum=Math.min(minimum,e[1]*p.x+e[5]*p.y+e[9]*p.z+e[13]);}
    // Correct penetration only. Lowering every positive minimum erased running
    // flight and made the torso snap down when support changed between feet.
    if(Number.isFinite(minimum)&&minimum<0){const p=bones.hips.getWorldPosition(V());p.add(V(0,-minimum,0).applyQuaternion(actorQ));setWorldPosition(bones.hips,p);}
    // The stance trajectory advances by actual distance, matching the actor's speed.
    // This small world-space lock also keeps contact when the player changes heading.
    for(const target of targets){const l=target.limb,soleWorld=l.foot.localToWorld(l.footContact.clone()),p=worldToActor(soleWorld),stance=step>0?speed>.12&&walkWeight>.75&&target.stance:!!l.plant;
      if(step>0)l.lastFootLocal=p.clone();if(!stance)l.plant=null;else{if(!l.plant)l.plant=soleWorld.clone();const correction=l.plant.clone().sub(soleWorld);correction.y=0;if(correction.length()>.10)l.plant=null;else{const footQ=l.foot.getWorldQuaternion(Q()),ankle=l.foot.getWorldPosition(V()).add(correction.multiplyScalar(.85));solveTwoBone(l.upper,l.lower,l.foot,ankle,actorToWorld(V(l.side*.065,.49,.42)));setWorldQuaternion(l.foot,footQ);}}
    }
    poseNaturalArms(time,actorQ,still,hairWeight,hairTime,idleMotion);
    metrics.idleAction=walkWeight>.05?'walking':hairWeight>.02?'hair-tuck':Math.abs(glance)>.015?'looking':'standing';metrics.idleElapsed=idleElapsed;metrics.hairGestureWeight=hairWeight;metrics.headTurnDegrees=T.MathUtils.radToDeg(glance+hairWeight*.067);
    metrics.footContacts=targets.map(({limb:l,phase,stance})=>{let height=Infinity;const e=new T.Matrix4().multiplyMatrices(inverseActor,l.foot.matrixWorld).elements;for(const p of l.soleSamples)height=Math.min(height,e[1]*p.x+e[5]*p.y+e[9]*p.z+e[13]);const grounded=height<.015&&(stance||walkWeight<.05);if(step>0){if(l.wasGrounded===false&&grounded&&walkWeight>.65){metrics.footstepSerial++;metrics.lastFootstepSide=l.side;}l.wasGrounded=grounded;}return{side:l.side,grounded,height,phase};});
    const gesture=state.gesture||'';if(gesture){const left=limbInfo.find(l=>l.side<0)||limbInfo[0],head=worldToActor(bones.head.localToWorld(headOffset.clone()));for(const l of limbInfo){const shoulder=localPoint(l.arm);let wrist=null;
      if(l===left&&(gesture==='wave'||gesture==='look'))wrist=head.clone().add(V(l.side*.14,.01,.06));
      if(l===left&&gesture==='drink')wrist=head.clone().add(V(l.side*.06,-.10,.10));
      if(['reach','water','pump'].includes(gesture))wrist=shoulder.clone().add(V(l.side*.025,-.17+(gesture==='pump'?Math.sin(time*4)*.04:0),.32));
      if(l===left&&gesture==='throw')wrist=shoulder.clone().add(V(l.side*.04,.02+Math.cos(time*5)*.07,.15+Math.sin(time*5)*.22));
      if(wrist){solveTwoBone(l.arm,l.forearm,l.hand,actorToWorld(wrist),actorToWorld(shoulder.clone().add(V(l.side*.23,-.25,-.12))));if(gesture==='wave')rotateActorAxis(l.hand,V(0,0,1),Math.sin(time*6)*.13);}}
    }
    metrics.footErrors=[];metrics.handErrors=[];metrics.ikClamps=0;metrics.walkBlend=walkWeight;metrics.runBlend=runWeight;metrics.walkPhase=walkCycles%1;metrics.idlePlanted=walkWeight<.01;
    currentRideTargets={hips:localPoint(bones.hips),knees:limbInfo.map(l=>({side:l.side,position:localPoint(l.lower)})),ankles:limbInfo.map(l=>({side:l.side,position:localPoint(l.foot)})),grips:[]};finishPose(dt,time,state);
  }
  if(window.graftHinakoMeshyHead&&asset.head)headGraft=window.graftHinakoMeshyHead(T,{meshes,bones,normalizationRoot,character,modelRoot,headAsset:asset.head,hairAsset:asset.hair,fit:{scale:1,position:[0,0,0],skinHeight:.040}});
  if(window.createHinakoFacialRig)face=window.createHinakoFacialRig(T,{meshes,bones,normalizationRoot,character,height,normalizeScale,modelRoot,visualRoot,headGraft,oralAsset:asset.oral});
  if(window.createHinakoSecondaryMotion)secondary=window.createHinakoSecondaryMotion(T,{root:modelRoot,actorRoot:character,normalizationRoot,meshes,bones,height,normalizeScale});
  face?.bindGeometry?.();metrics.headGraft=headGraft?.metrics;metrics.skinMeshes=meshes.length;
  metrics.baseTriangles=metrics.triangles;metrics.facialTriangles=face?.metrics.triangles||0;metrics.triangles=meshes.reduce((n,m)=>n+(m.geometry.index?.count||m.geometry.attributes.position.count)/3,0)+metrics.facialTriangles;
  ridePose({speed:0,steer:0,pedalAngle:.35,wheelSpin:0,pedaling:false},1,0);
  return{group,bike,character,update:ridePose,updateWalk:walkPose,updateBike:bicycle.updateBike,setMode,getHeadPosition:(target=V())=>bones.head.localToWorld(target.copy(headOffset)),materials,headlight,dimensions:{height:1.72,walkingHeight:height,wheelRadius:.35,wheelbase:1.17},parts:{...bikeParts,body:modelRoot,head:bones.head,hair:modelRoot,headSkin:meshes[0],bones,meshes,limbs:limbInfo,secondary,face,headGraft,normalizationRoot,visualRoot},metrics,getDiagnostics:()=>({...metrics,secondary:secondary?.metrics,face:face?.metrics}),get mode(){return mode;},get transitioning(){return!!transition;},setQuality:q=>{secondary?.setQuality?.(q);face?.setQuality?.(q);},dispose(){mixer.stopAllAction();secondary?.dispose?.();face?.dispose?.();headGraft?.dispose?.();}};
};
