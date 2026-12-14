/* Ricewind XV — distance-driven locomotion, breathing and quiet standing. */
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
    limbInfo.push({sideName,side,upper,lower,foot,toe:bones[sideName+'ToeBase'],arm,forearm,armLength,forearmLength,handFromForearm,hand,footContact,soleEnds,soleSamples,soleVertices,palmLocal,handForwardLocal,handNeutral,handBasis,footNeutral,soleOffset:footContact.clone().multiply(foot.getWorldScale(V())).applyQuaternion(footNeutral),solePitchHull:solePitchHull(soleSamples,foot.getWorldScale(V()),footNeutral),neutralFoot:footPos.clone(),fingers,legLength:upper.getWorldPosition(V()).distanceTo(lower.getWorldPosition(V()))+lower.getWorldPosition(V()).distanceTo(foot.getWorldPosition(V())),plant:null,release:V()});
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
  // Retain the clip rhythm and stride phase. Use bind-space limbs below to
  // avoid the extreme sprint's crossed wrists, heel kick and toe penetration.
  const gaitOffsets={};for(const name of ['walk','run'])if(actions[name]){const phase={};for(const l of limbInfo)phase[l.sideName]={z:-Infinity,at:0};actions[name].setEffectiveWeight(1);for(let i=0;i<64;i++){actions[name].time=i/64*clips[name].duration;mixer.update(0);character.updateMatrixWorld(true);for(const l of limbInfo){const z=localPoint(l.foot).z;if(z>phase[l.sideName].z)phase[l.sideName]={z,at:i/64};}}actions[name].setEffectiveWeight(0);gaitOffsets[name]=Object.fromEntries(limbInfo.map(l=>[l.sideName,phase[l.sideName].at]));}restoreBindPose();character.updateMatrixWorld(true);
  mixer.stopAllAction();
  mixer.uncacheRoot(modelRoot);
  const walkStride=1.12,runStride=clamp((clips.run?.duration||.66)*3.05*1.05,1.96,2.08);
  const phaseOf=l=>(walkCycles-(gaitOffsets.walk.left||0)+(l.side<0?.5:0)+1)%1;
  const prevOrigin=V();
  let haveOrigin=false,stride=walkStride,bodyGroundY;
  // The clip phase follows actual travelled distance, so stopping never advances a phantom step.
  let walkCycles=0,walkWeight=0,runWeight=0,mode='ride',modeElapsed=1,transition=null,initialized=false,secondary=null,face=null,headGraft=null,idleElapsed=0,idleBodyBlend=0;
  const transitionDuration=.42,metrics={triangles:meshes.reduce((n,m)=>n+(m.geometry.index?.count||m.geometry.attributes.position.count)/3,0),boneCount:allBones.length,mode:'ride',footErrors:[],handErrors:[],ikClamps:0,walkStride,runStride,footContacts:[],footstepSerial:0,lastFootstepSide:null,idleAction:'standing',idleElapsed:0,gaitOffsets,clipNames:Object.keys(clips).filter(k=>clips[k]),skinMeshes:meshes.length};
  let rideBlend=1;
  // Keep a single respiratory phase across accelerations, coasting, dismount
  // and rest. Effort rises promptly and decays over several slower breaths.
  const breath=metrics.breath={effort:0,phase:0,bpm:60/4.7,expansion:0,jaw:0};
  const attention=metrics.attention={away:0,smile:0,liftDegrees:0,part:0,inhale:0,turnDegrees:0};
  function breathe(state,dt){
    const step=clamp(dt,0,.1),v=Math.abs(state.speed||0),riding=mode==='ride';
    const demand=riding?(state.pedaling?.56+.22*smoothUnit(v/8)+(state.sprinting?.12:0):.31*smoothUnit(v/3))
      :.11*smoothUnit(v/1.4)+.89*smoothUnit((v-1.55)/1.45);
    breath.effort+=(demand-breath.effort)*(1-Math.exp(-step/(demand>breath.effort?.84:3.15)));
    const e=breath.effort;
    breath.bpm=60/4.7+21.5*e;
    breath.phase=(breath.phase+step*breath.bpm/60)%1;
    const p=breath.phase,fill=smoothUnit(p/.425)*(1-smoothUnit((p-.425)/.575));
    // Lips part just before peak inhalation and settle during expiration.
    const draw=smoothUnit((p-.035)/.28)*(1-smoothUnit((p-.33)/.49));
    const pant=smoothUnit((e-.10)/.24);
    breath.expansion=(2*fill-1)*(1+1.85*e);
    breath.jaw=(.12*e+(.15+.60*e)*draw)*pant;
    // A fresh idle sequence starts after exertion settles. Its first soft
    // inhalation has a local clock, independent of phase at the dismount.
    if(step>0){
      if(v>.08||(riding&&state.pedaling)||state.gesture||e>.22)idleElapsed=0;
      else idleElapsed+=step;
    }
    metrics.idleElapsed=idleElapsed;
    const t=idleElapsed%31,ease=1-Math.exp(-step*9);
    const first=gestureEnvelope(t,.44,1.89,.86);
    const later=gestureEnvelope(t,10.4,2.54,.8)+gestureEnvelope(t,23,6,.92);
    attention.part+=(.226*Math.max(first,later*draw)-attention.part)*ease;
    attention.inhale+=(gestureEnvelope(t,.44,2.86,1.35)-attention.inhale)*ease;
    breath.expansion+=(1-breath.expansion)*.78*attention.inhale;
    // Let the eyes release the observer, then lift the chin and smile.
    const look=gestureEnvelope(t,2.24,5.25,.39);
    const up=gestureEnvelope(t,2.67,4.68,1.10);
    const smile=gestureEnvelope(t,3.21,4.34,1.22);
    const away=Math.max(look,gestureEnvelope(t,5.25,5.68,.45),gestureEnvelope(t,12.25,5.53,.49),gestureEnvelope(t,19.4,6.8,.61),gestureEnvelope(t,27.9,2.42,.49));
    attention.away+=(away-attention.away)*ease;
    attention.smile+=(smile*.93-attention.smile)*ease;
    attention.liftDegrees+=(4.6*up-attention.liftDegrees)*ease;
    const turn=riding?0:gestureEnvelope(t,5.6,5,1.25);
    const second=gestureEnvelope(t,12.14,5.38,.52);
    metrics.idleGazeX=look*(.113-.085*turn)-(riding?.105:.018)*second;
    metrics.idleGazeY=look*.063-up*.042+.024*second;
    attention.turnDegrees+=((riding?up*5.6-second*5:0)-attention.turnDegrees)*ease;
    if(riding){
      metrics.headTurnDegrees=attention.turnDegrees;
      metrics.idleAction=idleElapsed<=0?'riding':look>.1||second>.1?'looking':'parked';
    }
  }
  function liftShoulders(actorQ,amount){
    for(const l of limbInfo){
      const shoulder=bones[l.sideName+'Shoulder'];if(!shoulder)continue;
      const p=shoulder.getWorldPosition(V());
      p.add(V(0,amount*.00096,amount*.00025).applyQuaternion(actorQ));
      setWorldPosition(shoulder,p);rotateActorAxis(shoulder,V(0,0,1),-l.side*amount*.002);
    }
  }
  const transitionPosition=V(),transitionRotation=Q(),identityRotation=Q();
  function setMode(next){next=next==='walk'?'walk':'ride';if(next===mode)return;character.updateWorldMatrix(true,true);transition={worldOrigin:visualRoot.getWorldPosition(V()),worldRotation:visualRoot.getWorldQuaternion(Q()),poses:new Map(allBones.map(b=>[b,{position:b.position.clone(),quaternion:b.quaternion.clone()}])),offsetReady:false,fromRide:rideBlend};mode=next;modeElapsed=0;idleElapsed=0;haveOrigin=false;bodyGroundY=undefined;walkWeight=runWeight=0;stride=walkStride;for(const l of limbInfo){l.plant=null;l.groundY=undefined;l.release.set(0,0,0);l.wasGrounded=undefined;}}
  function finishPose(dt,time,state){
    const step=clamp(dt,0,.1);modeElapsed+=step;const t=clamp(modeElapsed/transitionDuration,0,1),e=t*t*(3-2*t);rideBlend=transition?T.MathUtils.lerp(transition.fromRide,mode==='ride'?1:0,e):(mode==='ride'?1:0);
    if(transition){if(!transition.offsetReady){character.updateWorldMatrix(true,false);transitionPosition.copy(character.worldToLocal(transition.worldOrigin.clone()));transitionRotation.copy(character.getWorldQuaternion(Q()).invert().multiply(transition.worldRotation));transition.offsetReady=true;}for(const b of allBones){const p=transition.poses.get(b),targetQuaternion=b.quaternion.clone();b.position.lerpVectors(p.position,b.position,e);b.quaternion.slerpQuaternions(p.quaternion,targetQuaternion,e);}visualRoot.position.copy(transitionPosition).multiplyScalar(1-e);visualRoot.quaternion.slerpQuaternions(transitionRotation,identityRotation,e);if(t>=1){transition=null;visualRoot.position.set(0,0,0);visualRoot.quaternion.identity();}}
    character.updateWorldMatrix(true,true);for(const m of meshes)m.skeleton.update();
    headGraft?.setDetail?.(state.cameraDistance,state.quality||'high');
    const gestureState={...state,mode,rideBlend,height,
      hairGestureWeight:mode==='walk'?metrics.hairGestureWeight:0,
      greetGestureWeight:mode==='walk'?metrics.greetGestureWeight:0};
    if(secondary)secondary.update(step,time,{...gestureState,walkWeight,runWeight,rideTargets:currentRideTargets});
    character.updateWorldMatrix(true,true);
    if(face)face.update(step,time,{...gestureState,breath,attention,idleElapsed,idleAction:metrics.idleAction,idleGazeX:metrics.idleGazeX||0,idleGazeY:metrics.idleGazeY||0});
    metrics.mode=mode;metrics.transitioning=!!transition;metrics.rideBlend=rideBlend;initialized=true;
  }
  let currentRideTargets=null;
  function startPose(){visualRoot.position.set(0,0,0);visualRoot.quaternion.identity();restoreBindPose();character.updateWorldMatrix(true,true);}
  function ridePose(state,dt,time){
    if(handAction||previousRequest){
      handAction=previousRequest='';handoff=null;
      handTime=handWeight=releaseFrom=releaseElapsed=0;
      metrics.hairGestureWeight=metrics.greetGestureWeight=0;
    }
    setMode('ride');startPose();idleBodyBlend=0;metrics.idleBodyWeight=0;metrics.idleBreath=0;metrics.idleSwayMm=0;metrics.idleGazeX=metrics.idleGazeY=metrics.headTurnDegrees=0;metrics.footContacts=[];const angle=Number.isFinite(state.pedalAngle)?state.pedalAngle:0,steer=state.steer||0,bob=state.pedaling?Math.sin(angle*2)*.001:0;
    bicycle.updateBike(state);character.updateWorldMatrix(true,true);bike.updateWorldMatrix(true,true);
    rotateActorAxis(bones.hips,V(1,0,0),.035);
    const hipCentre=actorToWorld(V(-Math.sin(steer)*.11,.943+bob,-.229)),rootRotation=bones.hips.getWorldQuaternion(Q());setWorldPosition(bones.hips,hipCentre.sub(rotateOffset(bones.hips,hipJointOffset,rootRotation)));
    const torsoLean=.64+Math.abs(steer)*.46,totalLean=torsoLean+.32;
    rotateActorAxis(bones.spine,V(1,0,0),torsoLean);rotateActorAxis(bones.spine,V(0,0,1),steer*.22);rotateActorAxis(bones.spine1,V(1,0,0),.20);rotateActorAxis(bones.spine2,V(1,0,0),.12);rotateActorAxis(bones.spine2,V(0,1,0),steer*1.15);for(const l of limbInfo)rotateActorAxis(bones[l.sideName+'Shoulder'],V(0,1,0),-l.side*.35);rotateActorAxis(bones.neck,V(1,0,0),-(totalLean-.1)*.5);rotateActorAxis(bones.head,V(1,0,0),-(totalLean-.1)*.5);rotateActorAxis(bones.head,V(0,1,0),Math.sin(time*.47)*.018-steer*.35);
    const actorQ=character.getWorldQuaternion(Q()),knees=[],ankles=[],grips=[];metrics.footErrors=[];metrics.handErrors=[];metrics.ikClamps=0;
    // Apply clavicle and rib-cage motion before solving against the grips.
    breathe(state,dt);
    rotateActorAxis(bones.spine1,V(1,0,0),-.0046*breath.expansion);
    rotateActorAxis(bones.neck,V(1,0,0),.0024*breath.expansion);
    rotateActorAxis(bones.head,V(1,0,0),-T.MathUtils.degToRad(attention.liftDegrees));
    rotateActorAxis(bones.head,V(0,1,0),T.MathUtils.degToRad(metrics.headTurnDegrees));
    liftShoulders(actorQ,breath.expansion*.79);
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
  // The same reach is used for the idle hair tuck and the player action.
  // On cancellation hold the current stroke phase while lowering the arm.
  let handAction='',handTime=0,handWeight=0,releaseFrom=0,releaseElapsed=0;
  let previousRequest='',handoff=null;
  function advanceGesture(state,idlePhase,step){
    const requested=state.gesture==='greet'||state.gesture==='hair'?state.gesture:'';
    const idle=!state.gesture&&idlePhase>=20.3&&idlePhase<24.2;
    const action=(state.speed||0)>.14?'':requested||(idle?'hair':'');
    // A button can be pressed in the middle of the automatic tuck. Move
    // from that pose into the new one without dropping the arm for a frame.
    if(requested&&action&&requested!==previousRequest&&handWeight>.01){
      handoff={action:handAction,time:handTime,weight:handWeight,blend:0};
    }
    previousRequest=requested;
    if(action){
      handTime=idle?idlePhase-20.3:Number.isFinite(state.gestureTime)?state.gestureTime:handAction===action?handTime+step:0;
      handAction=action;
      handWeight=action==='greet'?gestureEnvelope(handTime,.04,3.70,.96):gestureEnvelope(handTime,.02,3.85,1.16);
      if(handoff){
        handoff.blend=smoothUnit(handTime/.86);
        handWeight=T.MathUtils.lerp(handoff.weight,handWeight,handoff.blend);
        if(handoff.blend>=1)handoff=null;
      }
      releaseFrom=handWeight;releaseElapsed=0;
    }else{
      releaseElapsed+=step;
      handWeight=releaseFrom*(1-smoothUnit(releaseElapsed/.54));
      if(handWeight===0){handAction='';handoff=null;}
    }
    const previous=handoff?1-handoff.blend:0;
    metrics.hairGestureWeight=handWeight*((handAction==='hair'?1-previous:0)+(handoff?.action==='hair'?previous:0));
    metrics.greetGestureWeight=handWeight-metrics.hairGestureWeight;
  }
  function gestureTarget(l,actorQ,kind=handAction,t=handTime){
    const head=localPoint(bones.head),wave=kind==='greet';
    const brush=smoothUnit((t-1.14)/1.55);
    const sweep=Math.sin((t-.90)*7.35)*gestureEnvelope(t,.61,2.52,.39);
    // Fit the fingertip arc over the temple and then back towards the ear.
    // The distant groom omits its outer two layers, about 4 mm of loft.
    const outer=headGraft?.metrics.activeLod==='low'?(.0015+.0034*smoothUnit((brush-.42)/.27)-.0007*smoothUnit((brush-.25)/.12)):0;
    // Approach outside the loose temple wisps before the fingers settle
    // against the shorter locks behind the ear. Pin the arc to hand time.
    const approach=1-smoothUnit((brush-.08)*2.22);
    // The tapered clasp pins the shorter strands closer to the head.
    // Follow the new temple contour while retaining room for rebound.
    const wrist=wave?V(.195+.017*sweep,.057+.006*Math.sin(t*5),.178)
      :V(.1398+.0234*approach+.020*brush+.0034*smoothUnit(brush/.41)+.00535*smoothUnit((brush-.34)/.34)-outer,
        -.013+.022*Math.sin(brush*Math.PI),.162+.008*approach-.066*brush);
    const forward=(wave?V(.31*sweep+.04,.99,-.033):V(-.30,.83,-.47)).normalize();
    const width=wave?V(-1,0,-.06):V(0,-.47,-.83);
    width.addScaledVector(forward,-width.dot(forward)).normalize();
    const basis=new T.Matrix4().makeBasis(width,forward,width.clone().cross(forward));
    const orientation=actorQ.clone().multiply(Q().setFromRotationMatrix(basis)).multiply(l.handBasis.clone().invert());
    return {wrist:wrist.add(head),orientation};
  }
  // Angles are relative to the curled bind pose, about the posed knuckle
  // line. The thumb opens from its base before the fingertips fan apart.
  const openFingers={Index:[.26,.43,.38,-.25],Middle:[.26,.36,.47,-.12],Ring:[.20,.43,.43,-.02],Pinky:[.34,.36,.41,.18],Thumb:[.14,.12,.10,-.57]};
  function poseNaturalArms(time,actorQ,idleMotion){
    for(const l of limbInfo){
      const shoulder=localPoint(l.arm);
      // The forward knee peaks just before foot strike. The opposite arm
      // leads with the elbow on the way back and folds on the way forward.
      const swing=-Math.cos(phaseOf(l)*TAU+.24+.26*runWeight)*walkWeight;
      const walkSwing=-swing*.25;
      const upperAngle=-.46+.58*swing,foreAngle=upperAngle+1.49+.17*swing;
      const elbow=V(l.side*.24,-Math.cos(upperAngle),Math.sin(upperAngle)).setLength(l.armLength-l.forearmLength);
      const fore=V(-l.side*(.116+.346*swing),-Math.cos(foreAngle),Math.sin(foreAngle)).setLength(l.forearmLength);
      const reach=V(l.side*(.045+.016*walkWeight),-l.armLength*(.985-.015*walkWeight),.028).applyAxisAngle(V(1,0,0),walkSwing);
      const wrist=shoulder.clone().add(reach.lerp(fore.clone().add(elbow),runWeight));
      // Passive arms follow the slow breath and weight transfer, with less than
      // 2 mm of independent wrist settling. They remain beside the thighs.
      const gesture=l.side>0?handWeight:0;
      const relax=idleMotion.weight*(1-gesture);
      wrist.add(V(l.side*Math.sin(time*.61+l.side*.5)*.0008,Math.sin(time*.73+l.side*.4)*.0007,Math.sin(time*.57+l.side*.7)*.0014).multiplyScalar(relax));
      const pole=shoulder.clone().add(V(l.side*.018,-l.armLength*.54,-.085).applyAxisAngle(V(1,0,0),walkSwing).lerp(elbow,runWeight));
      const handForward=V(l.side*.04,-.994,.065).applyAxisAngle(V(1,0,0),walkSwing*.75);
      const handQ=relaxedHandQuaternion(l,actorQ,handForward);
      if(runWeight>.001){
        // Rotate the palm with the forearm instead of bending the wrist to
        // keep the hand pointing down, and curl the fingers into a loose fist.
        const width=V(0,Math.sin(foreAngle),Math.cos(foreAngle));
        const forward=fore.normalize();
        const basis=new T.Matrix4().makeBasis(width,forward,width.clone().cross(forward).normalize());
        handQ.slerp(actorQ.clone().multiply(Q().setFromRotationMatrix(basis)).multiply(l.handBasis.clone().invert()),runWeight);
      }
      const action=gesture>0?gestureTarget(l,actorQ):null;
      if(action){
        if(handoff){
          const old=gestureTarget(l,actorQ,handoff.action,handoff.time);
          action.wrist.lerp(old.wrist,1-handoff.blend);
          action.orientation.slerp(old.orientation,1-handoff.blend);
        }
        const arc=Math.sin(gesture*Math.PI);
        wrist.lerp(action.wrist,gesture).add(V(.038,0,.155).multiplyScalar(arc));
        pole.lerp(shoulder.clone().add(V(.094,-.32,-.052)),gesture);
      }
      solveTwoBone(l.arm,l.forearm,l.hand,actorToWorld(wrist),actorToWorld(pole));
      if(action){
        handQ.slerp(l.forearm.getWorldQuaternion(Q()).multiply(l.handFromForearm),smoothUnit(gesture/.45));
        handQ.slerp(action.orientation,smoothUnit((gesture-.28)/.72));
      }
      setWorldQuaternion(l.hand,limitWristBend(l,handQ,T.MathUtils.degToRad(32+5*gesture)));
      const curlAxis=V(0,0,-l.side).applyAxisAngle(V(1,0,0),-foreAngle*runWeight).applyQuaternion(actorQ);
      const thumbAxis=V(1,0,0).applyQuaternion(actorQ);
      const palmFrame=action?l.hand.getWorldQuaternion(Q()).multiply(l.handBasis):null;
      const knuckles=action?V(1,0,0).applyQuaternion(palmFrame):null;
      const dorsum=action?V(0,0,1).applyQuaternion(palmFrame):null;
      for(const f of l.fingers){
        const i=f.joint-1;
        const loose=f.finger==='Thumb'?.06:[.10,.12,.08][i];
        const curl=T.MathUtils.lerp(loose,f.finger==='Thumb'?[.22,.32,.14][i]:[.53,.69,.43][i],runWeight);
        const rotation=Q().setFromAxisAngle(curlAxis,curl).multiply(f.bone.getWorldQuaternion(Q()));
        if(f.finger==='Thumb'&&runWeight>.001)rotation.premultiply(Q().setFromAxisAngle(thumbAxis,[.31,.14,.06][i]*runWeight));
        if(action){
          const angles=openFingers[f.finger],greet=metrics.greetGestureWeight/gesture;
          // Keep a shallow natural bend at full extension. Overextending
          // the joints folds the webbing between the first two fingers.
          const straight=angles[i]*(.61+.17*greet);
          const finger=Q().setFromAxisAngle(knuckles,straight).multiply(f.bone.getWorldQuaternion(Q()));
          if(i===0)finger.premultiply(Q().setFromAxisAngle(dorsum,angles[3]*(.45+.34*greet)));
          rotation.slerp(finger,smoothUnit(gesture/.94));
        }
        setWorldQuaternion(f.bone,rotation);
      }
    }
  }
  function groundOffset(state,origin,x,z){
    const g=state.getWalkGround(x,z);
    if(!g||g.walkable===false||g.surface==='water'||!Number.isFinite(g.height))return 0;
    const dy=g.height-origin.y;
    // The outside walls are not stairs. Only cross the actual threshold.
    if(Math.abs(dy)>.28||((g.houseId||null)!==(state.indoorId||null)&&Math.abs(dy)>.045))return 0;
    return dy;
  }
  function footTarget(l,state,step,origin,actorQ,stanceDuration,speed){
    const phase=phaseOf(l),stance=phase<stanceDuration,q=phase/stanceDuration;
    const u=clamp((phase-stanceDuration)/(1-stanceDuration),0,1),mix=(a,b)=>T.MathUtils.lerp(a,b,runWeight);
    const travel=stride*stanceDuration;
    // Cubic swing with the same backwards velocity at either end as the
    // support interval. The toe pushes off before the heel folds up behind.
    const z=(stance?travel*(.5-q):travel*(smoothUnit(u)-.5)-stride*(1-stanceDuration)*u*(1-u)*(1-2*u))-mix(.018,.077);
    const arc=Math.sin(u*Math.PI);
    const lift=arc**1.23*(1+mix(.54,.32)*Math.cos(u*Math.PI))*mix(.039,.162)*walkWeight;
    const strike=mix(-.12,-.065),push=mix(.34,.63),fold=mix(.39,.95);
    let pitch=(stance?strike*(1-smoothUnit(q/.22))+push*smoothUnit((q-.52)/.48):
      push+(fold-push)*smoothUnit(u/.23)+(strike-fold)*smoothUnit((u-.23)/.62))*walkWeight;
    // Anchor the measured ball of the shoe, not the ankle bone. Roll the
    // heel around that point while the body advances over the supporting leg.
    const ball=V(l.side*(.052+arc*.012*walkWeight),0,l.neutralFoot.z+l.soleOffset.z+z*walkWeight);
    const world=ball.clone().applyQuaternion(actorQ).add(origin);
    if(step>0){
      if(stance&&speed>.12&&walkWeight>.65){
        if(!l.plant)l.plant=world.clone();
        l.release.copy(l.plant).sub(world);l.release.y=0;
        if(l.release.lengthSq()>.08**2){l.release.clampLength(0,.08);l.plant.copy(world).add(l.release);}
      }else{
        l.plant=null;
        l.release.multiplyScalar(Math.exp(-step*22));
      }
    }
    world.add(l.release);
    ball.add(l.release.clone().applyQuaternion(actorQ.clone().invert()));
    let ground=0,slope=0;
    if(state.getWalkGround){
      const forward=V(0,0,1).applyQuaternion(actorQ);
      const sample=z=>groundOffset(state,origin,world.x+forward.x*z,world.z+forward.z*z);
      const heel=sample(-.13),toe=sample(.055);
      if(Math.abs(toe-heel)<.05){
        slope=(toe-heel)/.185;
        ground=heel+slope*.13;
        pitch-=Math.atan(slope)*(1-arc);
      }else ground=Math.max(heel,toe);
      // Look ahead with the swinging toe to climb a riser before impact.
      // Filter abrupt stone/wood changes in world height, so the 26 cm
      // threshold never teleports both shoes when the player origin steps.
      if(!stance&&state.indoorId&&speed>.15){
        const ahead=sample(.055+.22*arc);
        if(ahead-ground>.05)ground=ahead;
      }
      const target=ground+origin.y,rise=step*(1.28+speed*.43),descent=step*(.85+speed*.29);
      if(l.groundY==null||Math.abs(target-l.groundY)>.55)l.groundY=target;
      l.groundY+=clamp(target-l.groundY,-descent,rise);
      ground=l.groundY-origin.y;
    }
    const cp=Math.cos(pitch),sp=Math.sin(pitch);
    const pivot=l.soleOffset.z*cp+l.soleOffset.y*sp;
    let soleMin=Infinity;
    for(const p of l.solePitchHull){
      const z=p.z*cp+p.y*sp-pivot;
      soleMin=Math.min(soleMin,p.y*cp-p.z*sp-slope*z);
    }
    const ankle=V(ball.x,lift+ground-soleMin,ball.z-pivot);
    const footQ=actorQ.clone().multiply(Q().setFromAxisAngle(V(1,0,0),pitch)).multiply(l.footNeutral);
    return{limb:l,ankle,footQ,phase,stance,ground,soleMin,slope,level:ground-slope*ball.z};
  }
  function walkPose(state,dt,time){
    setMode('walk');startPose();
    const speed=Math.max(0,state.speed||0),step=clamp(dt,0,.1),ease=1-Math.exp(-step*14);
    const origin=character.getWorldPosition(V()),actorQ=character.getWorldQuaternion(Q());
    const moved=haveOrigin?Math.hypot(origin.x-prevOrigin.x,origin.z-prevOrigin.z):0;
    const distance=moved>0&&moved<step*4?moved:speed*step;
    if(step>0){
      prevOrigin.copy(origin);haveOrigin=true;
      walkWeight+=(smoothUnit(speed/.47)-walkWeight)*ease;
      runWeight+=(smoothUnit((speed-1.55)/1.10)-runWeight)*ease;
      const walking=T.MathUtils.lerp(.58,walkStride,clamp(speed/1.55,0,1));
      stride+= (T.MathUtils.lerp(walking,runStride,smoothUnit((speed-1.55)/1.38))-stride)*ease;
      walkCycles=(walkCycles+distance/stride)%1;
    }
    const still=1-walkWeight;
    // Only relaxed standing receives this layer. Filtering the weight, while
    // keeping its phase continuous, avoids resetting the torso on the first
    // walking frame or snapping when an interaction starts.
    const idleTarget=still*(state.gesture?0:1);
    idleBodyBlend+=(idleTarget-idleBodyBlend)*(1-Math.exp(-step*5));
    breathe(state,step);
    const sway=Math.sin(time*.46)*.0032+Math.sin(time*.79+.6)*.0007;
    const idleMotion={weight:idleBodyBlend,breath:breath.expansion*(idleBodyBlend+walkWeight*.72),x:sway*idleBodyBlend,z:Math.sin(time*.34)*.0013*idleBodyBlend,roll:Math.sin(time*.46)*.0042*idleBodyBlend,yaw:Math.sin(time*.31)*.0048*idleBodyBlend};
    metrics.idleBodyWeight=idleBodyBlend;metrics.idleBreath=breath.expansion*idleBodyBlend;metrics.idleSwayMm=idleMotion.x*1000;
    // A quiet pause, a held left glance, a held right glance, then one hair
    // tuck. Eyes can lead the head by 220 ms; limits remain in the facial rig.
    const idlePhase=idleElapsed%31;
    advanceGesture(state,idlePhase,step);
    const hairWeight=metrics.hairGestureWeight,greetWeight=metrics.greetGestureWeight;
    const nod=greetWeight*(.12*gestureEnvelope(handTime,.40,.95,.45)+.065*gestureEnvelope(handTime,1.88,.86,.40));
    const glanceAt=t=>gestureEnvelope(t,5.6,5,1.25)*T.MathUtils.degToRad(28)-gestureEnvelope(t,12.6,4.8,1.2)*T.MathUtils.degToRad(25);
    const glance=glanceAt(idlePhase)*still;
    const eyeLead=(glanceAt(idlePhase+.22)-glanceAt(idlePhase))*.35;
    metrics.idleGazeX+=clamp((eyeLead+glance*.028)*still,-.030,.030);
    metrics.idleGazeY-=hairWeight*.010;
    const gaitPhase=phaseOf(limbInfo[0])*TAU;
    const pelvisCycle=T.MathUtils.lerp(-Math.cos(gaitPhase*2)*.003,Math.cos(gaitPhase*2-.43*TAU*2)*.012,runWeight);
    const shift=Math.sin(gaitPhase+.24)*walkWeight;
    const twist=Math.cos(gaitPhase+.34)*walkWeight;
    const lean=T.MathUtils.lerp(.034,.307,runWeight)*walkWeight;
    const walkDrop=.020+.031*smoothUnit((stride-.72)/.40);
    const hip=neutralHips.clone().add(V(shift*T.MathUtils.lerp(.012,.008,runWeight)+idleMotion.x,(-T.MathUtils.lerp(walkDrop,.073,runWeight)+pelvisCycle)*walkWeight,idleMotion.z));
    setWorldPosition(bones.hips,actorToWorld(hip));
    // Counter-rotate shoulders and pelvis around the spine. The neck cancels
    // the run lean and most of the shoulder turn to keep the gaze level.
    const yaw=twist*T.MathUtils.lerp(.058,.089,runWeight);
    rotateActorAxis(bones.hips,V(0,1,0),-yaw+idleMotion.yaw);
    rotateActorAxis(bones.hips,V(0,0,1),shift*.019+idleMotion.roll);
    rotateActorAxis(bones.hips,V(1,0,0),lean*.48);
    rotateActorAxis(bones.spine,V(0,0,1),-shift*.011-idleMotion.roll*.68);
    rotateActorAxis(bones.spine,V(1,0,0),lean*.26+idleMotion.breath*.0040);
    rotateActorAxis(bones.spine1,V(0,1,0),yaw*1.19-idleMotion.yaw*.55);
    rotateActorAxis(bones.spine1,V(1,0,0),lean*.19+idleMotion.breath*.0055);
    rotateActorAxis(bones.spine2,V(1,0,0),lean*.07-idleMotion.breath*.0015);
    rotateActorAxis(bones.spine2,V(0,1,0),yaw*.8);
    // Small clavicle lifts make inhalation visible without stretching the skin
    // or scaling bones. The arm IK below follows these moving shoulder anchors.
    liftShoulders(actorQ,idleMotion.breath);
    rotateActorAxis(bones.neck,V(1,0,0),-lean*.50-idleMotion.breath*.0035);
    rotateActorAxis(bones.neck,V(0,1,0),-yaw*.76);
    rotateActorAxis(bones.head,V(1,0,0),-lean*.42-T.MathUtils.degToRad(attention.liftDegrees));
    rotateActorAxis(bones.neck,V(0,1,0),glance*.35+hairWeight*.022);rotateActorAxis(bones.head,V(0,1,0),glance*.65+hairWeight*.045);
    rotateActorAxis(bones.head,V(0,0,1),-.026*hairWeight+.038*greetWeight);
    rotateActorAxis(bones.head,V(1,0,0),Math.sin(idleElapsed*.42)*.009*still+nod);
    character.updateWorldMatrix(true,true);
    const stanceDuration=T.MathUtils.lerp(.56,.37,runWeight);
    const targets=limbInfo.map(l=>footTarget(l,state,step,origin,actorQ,stanceDuration,speed));
    let reachLimit=Infinity;
    for(const {limb:l,ankle} of targets){
      const upper=localPoint(l.upper),horizontal=(upper.x-ankle.x)**2+(upper.z-ankle.z)**2;
      const vertical=Math.sqrt(Math.max(.001,(l.legLength*.994)**2-horizontal));
      reachLimit=Math.min(reachLimit,ankle.y+vertical-upper.y);
    }
    // Transfer weight between the two elevations independently of the
    // collision capsule. Keep enough leg length for the lower shoe.
    // On a continuous slope use the plane below the body, so the swing
    // leg cannot pull the torso downhill and back up on each step.
    const [left,right]=targets;
    const incline=Math.abs(left.slope-right.slope)<.035&&Math.max(Math.abs(left.level),Math.abs(right.level))<.012;
    const support=incline?-Math.abs(left.slope+right.slope)*.12*walkWeight:(left.ground+right.ground)*.5;
    let offset=Math.min(support,reachLimit);
    if(bodyGroundY!=null&&Math.abs(bodyGroundY-origin.y)<.55){
      const cap=step*(.86+.39*speed);
      offset=Math.min(reachLimit,bodyGroundY+clamp(origin.y+offset-bodyGroundY,-cap,cap)-origin.y);
    }
    bodyGroundY=origin.y+offset;
    if(Math.abs(offset)>1e-7)setWorldPosition(bones.hips,bones.hips.getWorldPosition(V()).add(V(0,offset,0).applyQuaternion(actorQ)));
    metrics.reachCorrection=Math.max(0,support-reachLimit);
    for(const {limb:l,ankle,footQ} of targets){
      solveTwoBone(l.upper,l.lower,l.foot,actorToWorld(ankle),actorToWorld(V(l.side*.075,.49,.42)));
      setWorldQuaternion(l.foot,footQ);
      if(l.toe)l.toe.quaternion.copy(rest.get(l.toe).quaternion);
    }
    poseNaturalArms(time,actorQ,idleMotion);
    metrics.idleAction=walkWeight>.05?'walking':hairWeight>.02?'hair-tuck':greetWeight>.02?'greet':Math.abs(glance)>.015?'looking':'standing';
    metrics.idleElapsed=idleElapsed;metrics.headTurnDegrees=T.MathUtils.radToDeg(glance+hairWeight*.067);
    metrics.footContacts=targets.map(({limb:l,phase,stance,ground,soleMin})=>{
      const height=localPoint(l.foot).y+soleMin-ground;
      const grounded=height<.015&&(stance||walkWeight<.05);
      if(step>0){
        if(l.wasGrounded===false&&grounded&&walkWeight>.65){metrics.footstepSerial++;metrics.lastFootstepSide=l.side;}
        l.wasGrounded=grounded;
      }
      return{side:l.side,grounded,height,phase,ground};
    });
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
  return{group,bike,character,update:ridePose,updateWalk:walkPose,updateBike:bicycle.updateBike,setMode,getHeadPosition:(target=V())=>bones.head.localToWorld(target.copy(headOffset)),materials,headlight,dimensions:{height:1.72,walkingHeight:height,wheelRadius:.35,wheelbase:1.17},parts:{...bikeParts,body:modelRoot,head:bones.head,hair:modelRoot,headSkin:meshes[0],bones,meshes,limbs:limbInfo,secondary,face,headGraft,normalizationRoot,visualRoot},metrics,getDiagnostics:()=>({...metrics,secondary:secondary?.metrics,face:face?.metrics}),get mode(){return mode;},get transitioning(){return!!transition;},setQuality:q=>{secondary?.setQuality?.(q);face?.setQuality?.(q);},dispose(){secondary?.dispose?.();face?.dispose?.();headGraft?.dispose?.();}};
};
