/** V8 integration audit using actual Three, GLB clips, world, physics and gameplay.
 * Run from the repository: node tests/world-v8-integration.mjs
 * This is a CPU / controller audit. It does not claim WebGL or browser coverage.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import {root,THREE as T,loadImage,createCharacter} from './character-runtime.mjs';

const output=path.resolve(root,process.env.RICEWIND_VALIDATION_DIR||'validation-v8','world-integration.json');
const report={version:parseInt(JSON.parse(fs.readFileSync(path.join(root,'package.json'))).version,10),scope:'Actual world / physics / gameplay / main syncAvatar with the supplied repaired GLB and clips',gpuValidation:false,browserValidation:false,fixtures:[],checks:[],headSamples:[],sourceSHA256:{}};
const V=(...a)=>new T.Vector3(...a);
function check(name,passed,data){report.checks.push({name,passed:Boolean(passed),...(data===undefined?{}:{data:JSON.parse(JSON.stringify(data))})});if(!passed)console.error('FAIL:',name,JSON.stringify(data));}
const snapshot=value=>JSON.parse(JSON.stringify(value));
const near=(a,b,e=1e-8)=>Math.abs(a-b)<=e;
const maxDelta=(a,b)=>Math.max(...a.map((n,i)=>Math.abs(n-b[i])));
const fileHash=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

try{
  for(const name of ['vegetation.js','landscape.js','world.js','physics.js','gameplay.js']){
    const source=fs.readFileSync(path.join(root,'src',name),'utf8');
    report.sourceSHA256[name]=fileHash(path.join(root,'src',name));
    vm.runInThisContext(source,{filename:name});
  }
  const names=['bark','road','wood','roof','ground','mountainPanorama'];
  const textures=Object.fromEntries(await Promise.all(names.map(async name=>{
    const map=new T.Texture(await loadImage(path.join(root,'src/assets',name+'.webp')));
    map.colorSpace=T.SRGBColorSpace;map.needsUpdate=true;return[name,map];
  })));
  const world=window.createWorld(T,textures),physics=new window.BicyclePhysics(world);
  let play=window.createCountrysideGameplay(T,world,physics);
  const rider=await createCharacter(),scene=new T.Scene();
  scene.add(world.group,rider.bike,rider.character);
  report.sourceSHA256['hinako-game.glb']=fileHash(path.join(root,'src/assets/hinako-game.glb'));
  for(const name of ['meshy-character.js','meshy-appearance.js','hair-material.js','meshy-head.js','facial-rig.js','secondary-motion.js','rider.js','main.js'])report.sourceSHA256[name]=fileHash(path.join(root,'src',name));
  report.assets={textures:names,triangles:rider.metrics.triangles,bones:rider.metrics.boneCount,clips:rider.metrics.clipNames,houses:world.houses.length,interactionSpots:world.interactionSpots.length,fieldTypes:[...new Set(world.fields.map(f=>f.crop))]};
  check('real_asset_and_world_contract',rider.parts.meshes.some(m=>m.isSkinnedMesh)&&rider.metrics.clipNames.includes('walk')&&rider.metrics.clipNames.includes('idle')&&world.houses.length>0&&world.interactionSpots.length>5,report.assets);
  check('bike_and_character_have_independent_scene_roots',rider.bike!==rider.character&&rider.bike.parent===scene&&rider.character.parent===scene&&!rider.bike.children.includes(rider.character));

  // Execute the production function verbatim so a future root-transform change
  // cannot silently drift away from a copied test implementation.
  const main=fs.readFileSync(path.join(root,'src/main.js'),'utf8');
  const start=main.indexOf('function syncAvatar(dt){'),end=main.indexOf('\nfunction toggleMount()',start);
  if(start<0||end<0)throw new Error('Could not locate the production syncAvatar function');
  const env={windDirection:.45,wind:1.3,wetness:0,night:0};
  const camera=new T.PerspectiveCamera(49,16/9,.06,1500);camera.position.set(0,2.25,-3.8);
  const context=vm.createContext({audioSys:null,rider,play,physics,world,started:true,cameraMode:0,env,camera,avatarHeadTarget:V(),quality:'high',gameTime:0,lastAvatarMode:undefined,walkingViewYaw:0,orbit:0,orbitHeight:0,gesture:'',gestureUntil:0,gestureStart:0,gestureView:null});
  vm.runInContext(main.slice(start,end),context,{filename:'main.js:syncAvatar'});
  const sync=dt=>{context.play=play;context.syncAvatar(dt);scene.updateMatrixWorld(true);};
  const events=[];
  function tick(count,input={}){
    for(let i=0;i<count;i++){
      if(play.mode==='ride')physics.step(1/60,input,env);else play.step(1/60,input,env);
      context.gameTime+=1/60;sync(1/60);
      world.update(context.gameTime,1/60,{...env,indoorId:play.actor.indoorId,playerPosition:V(play.actor.x,play.actor.y,play.actor.z)});
      events.push(...play.drainEvents());
    }
  }
  const bikeState=()=>({pose:snapshot(play.mode==='ride'?physics.state:play.bikePark),physics:{distance:physics.state.distance,wheelSpin:physics.state.wheelSpin,pedalAngle:physics.state.pedalAngle,heading:physics.state.heading,steer:physics.state.steer},matrix:rider.bike.matrixWorld.toArray(),frontWheel:rider.parts.frontWheel.rotation.toArray(),rearWheel:rider.parts.rearWheel.rotation.toArray(),crank:rider.parts.crank.rotation.toArray(),steering:rider.parts.steering.rotation.toArray()});
  function assertBikeUnchanged(name,before,{privatePhysics=true}={}){const after=bikeState();const visible=['frontWheel','rearWheel','crank','steering'].every(k=>maxDelta(before[k].slice(0,3),after[k].slice(0,3))<1e-9);const parked=['x','y','z','heading','pitch','steer','wheelSpin','pedalAngle'].every(k=>near(before.pose[k],after.pose[k],1e-9));const physicsEqual=privatePhysics?JSON.stringify(before.physics)===JSON.stringify(after.physics):near(before.physics.distance,after.physics.distance);check(name,visible&&parked&&physicsEqual&&maxDelta(before.matrix,after.matrix)<1e-9,{distanceBefore:before.physics.distance,distanceAfter:after.physics.distance,maxRootDelta:maxDelta(before.matrix,after.matrix),wheelSpinBefore:before.pose.wheelSpin,wheelSpinAfter:after.pose.wheelSpin,pedalAngleBefore:before.pose.pedalAngle,pedalAngleAfter:after.pose.pedalAngle,visibleTransformsPreserved:visible,parkedStatePreserved:parked});}
  const headVertices=rider.parts.meshes.map(mesh=>{
    const bone=mesh.skeleton.bones.indexOf(rider.parts.bones.head),j=mesh.geometry.attributes.skinIndex,w=mesh.geometry.attributes.skinWeight,indices=[];
    for(let i=0;i<j.count;i++){let weight=0;for(let k=0;k<4;k++)if(j.array[i*4+k]===bone)weight+=w.array[i*4+k];if(weight>.75)indices.push(i);}
    return{mesh,indices};
  });
  function headSample(label){
    const head=rider.getHeadPosition(V()),bounds=new T.Box3();
    for(const {mesh,indices}of headVertices){mesh.skeleton.update();for(const i of indices){const p=V().fromBufferAttribute(mesh.geometry.attributes.position,i);mesh.applyBoneTransform(i,p);p.applyMatrix4(mesh.matrixWorld);bounds.expandByPoint(p);}}
    const p=rider.character.worldToLocal(head.clone()),bone=rider.parts.bones.head.getWorldPosition(V());
    const valid=head.toArray().every(Number.isFinite)&&!bounds.isEmpty()&&bounds.clone().expandByScalar(.015).containsPoint(head)&&head.distanceTo(bone)<.13&&p.y>.9&&p.y<1.8;
    report.headSamples.push({label,mode:play.mode,world:head.toArray(),actorLocal:p.toArray(),headSkinBounds:{min:bounds.min.toArray(),max:bounds.max.toArray()},distanceToHeadBone:head.distanceTo(bone),passed:valid});
    check('head_position_'+label,valid);
  }
  sync(0);tick(150,{throttle:1,steer:.035});headSample('riding_world_transform');
  check('riding_advances_real_wheels_pedals_and_mileage',physics.state.distance>.5&&physics.state.wheelSpin>1&&physics.state.pedalAngle>0,{distance:physics.state.distance,wheelSpin:physics.state.wheelSpin,pedalAngle:physics.state.pedalAngle});
  const movingDismount=play.toggleMount();
  check('cannot_dismount_a_moving_bicycle',!movingDismount.ok&&play.mode==='ride',movingDismount);
  tick(180,{brake:1});const rideSave=play.serialize();
  const dismount=play.toggleMount();sync(0);tick(35);
  check('stop_then_dismount_works',dismount.ok&&play.mode==='walk',dismount);
  if(!dismount.ok)throw new Error('Stopped bicycle cannot dismount at spawn road');
  const parked=bikeState(),walkStart=V(play.actor.x,play.actor.y,play.actor.z);
  tick(100,{forward:1,cameraYaw:physics.state.heading+.25});headSample('walking_away_from_bicycle');
  const walked=V(play.actor.x,play.actor.y,play.actor.z).distanceTo(walkStart);
  check('walker_moves_with_actual_animation',walked>.5&&rider.mode==='walk',{distance:walked,walkPhase:play.actor.walkPhase});
  assertBikeUnchanged('walking_does_not_spin_move_steer_or_add_bicycle_mileage',parked);

  const h=world.houses[0],door=world.interactionSpots.find(s=>s.kind==='door'&&s.houseId===h.id);
  function fixture(x,z,label,heading=0){
    const ground=world.getWalkGround(x,z);
    Object.assign(play.actor,{x,y:ground.height,z,heading,speed:0});play.clearMotion();
    tick(1);report.fixtures.push({label,x,z,ground:ground.surface,houseId:ground.houseId});
  }
  // Isolate the doorway without asserting a particular path across the whole map.
  // The entry, threshold, step, inside, exit and remount are traversed by controls.
  fixture(h.door.x,h.door.z-1.05,'outside actual farmhouse entrance');
  check('closed_door_is_discoverable',play.nearestInteraction()?.id===door.id,{nearest:play.nearestInteraction()?.id,door:door.id});
  tick(90,{forward:1,cameraYaw:0});
  check('closed_door_blocks_walking_through',!play.actor.indoorId&&play.actor.z<h.door.z-.30&&h.blocker.enabled,{actorZ:play.actor.z,doorZ:h.door.z,indoorId:play.actor.indoorId});
  const opened=play.interact(door.id);tick(45);
  check('door_interaction_opens_real_panels_and_collider',opened.ok&&h.door.open&&!h.blocker.enabled&&h.doorProgress>.98,{interaction:opened.ok,doorOpen:h.door.open,blocker:h.blocker.enabled,progress:h.doorProgress});
  tick(105,{forward:1,cameraYaw:0});tick(20);headSample('inside_furnished_house');
  check('walks_through_real_entrance_and_onto_house_floor',play.actor.indoorId===h.id&&play.actor.z>h.entryBounds.maxZ&&Math.abs(play.actor.y-world.getWalkGround(play.actor.x,play.actor.z).height)<1e-6,{actor:snapshot(play.actor),doorZ:h.door.z,interiorStepZ:h.entryBounds.maxZ});
  check('enter_event_is_emitted',events.some(e=>e.type==='enter'&&e.houseId===h.id));
  const table=world.interactionSpots.find(s=>s.kind==='tea'&&s.houseId===h.id);
  fixture(table.x,table.z,'tea-table interaction approach');tick(30);
  play.actor.stamina=.20;
  const tea=play.interact(table.id);tick(35);
  check('tea_interaction_restores_stamina_and_adds_memory',tea.ok&&play.actor.stamina===1&&play.memories.some(m=>m.spotId===table.id),{ok:tea.ok,stamina:play.actor.stamina,memories:play.memories.map(m=>m.spotId)});
  const memoryCount=play.memories.length,teaAgain=play.interact(table.id);tick(35);
  check('repeated_interaction_does_not_duplicate_memory',teaAgain.ok&&play.memories.length===memoryCount&&play.memories.find(m=>m.spotId===table.id)?.visits===2);
  const radio=world.interactionSpots.find(s=>s.kind==='radio'&&s.houseId===h.id);
  fixture(radio.x,radio.z,'radio interaction approach');tick(30);
  const radioOn=play.interact(radio.id);tick(35);
  check('radio_interaction_has_persistent_toggle_state',radioOn.ok&&play.serialize().interactionStates[radio.id]===true);
  assertBikeUnchanged('house_walking_and_interactions_leave_bicycle_parked',parked);

  // This is the main.js save envelope, including mileage outside gameplay data.
  const totalBeforeSave=271.5+physics.state.distance;
  const save=JSON.parse(JSON.stringify({visited:[0,2],distance:totalBeforeSave,gameplay:play.serialize()}));
  const countsBefore=snapshot(save.gameplay.interactionCounts),memoriesBefore=snapshot(save.gameplay.memories);
  world.setDoorOpen(h.id,false);world.setInteractionState(radio.id,false);
  play=window.createCountrysideGameplay(T,world,physics);
  const restored=play.restore(save.gameplay),restoreEvents=play.drainEvents();sync(0);tick(35);
  const resaved=play.serialize();
  check('save_restore_preserves_walk_mode_location_and_door',restored&&play.mode==='walk'&&play.actor.indoorId===h.id&&h.door.open&&!h.blocker.enabled&&Math.hypot(play.actor.x-save.gameplay.actor.x,play.actor.z-save.gameplay.actor.z)<1e-6,{mode:play.mode,doorOpen:h.door.open,indoorId:play.actor.indoorId});
  const countIds=new Set([...Object.keys(countsBefore),...Object.keys(resaved.interactionCounts)]);
  check('save_restore_preserves_memories_counts_and_radio_without_replaying',JSON.stringify(resaved.memories)===JSON.stringify(memoriesBefore)&&[...countIds].every(id=>(resaved.interactionCounts[id]||0)===(countsBefore[id]||0))&&resaved.interactionStates[radio.id]===true&&restoreEvents.length===0,{memories:resaved.memories.length,radio:resaved.interactionStates[radio.id],counts:resaved.interactionCounts,restoreEvents:restoreEvents.length});
  check('save_envelope_preserves_total_mileage',near(save.distance,totalBeforeSave)&&near(physics.state.distance,parked.physics.distance),{savedTotal:save.distance,currentSessionDistance:physics.state.distance});
  const freshRider=await createCharacter(),freshScene=new T.Scene();freshScene.add(freshRider.bike,freshRider.character);
  const freshContext=vm.createContext({...context,rider:freshRider,lastAvatarMode:undefined});
  vm.runInContext(main.slice(start,end),freshContext);freshContext.syncAvatar(0);freshScene.updateMatrixWorld(true);
  check('fresh_page_walk_restore_renders_saved_bicycle_phase',near(freshRider.parts.frontWheel.rotation.x,resaved.bikePark.wheelSpin)&&near(freshRider.parts.rearWheel.rotation.x,resaved.bikePark.wheelSpin)&&near(freshRider.parts.crank.rotation.x,resaved.bikePark.pedalAngle)&&near(freshRider.parts.steering.rotation.y,resaved.bikePark.steer),{savedWheelSpin:resaved.bikePark.wheelSpin,renderedWheelSpin:freshRider.parts.frontWheel.rotation.x,savedPedalAngle:resaved.bikePark.pedalAngle,renderedPedalAngle:freshRider.parts.crank.rotation.x,savedSteer:resaved.bikePark.steer,renderedSteer:freshRider.parts.steering.rotation.y});
  freshRider.dispose();
  tick(30);const radioOff=play.interact(radio.id);tick(35);
  check('restored_radio_toggles_off_on_next_interaction',radioOff.ok&&play.serialize().interactionStates[radio.id]===false);
  fixture(h.door.x,h.door.z+.65,'inside doorway exit approach',Math.PI);tick(90,{forward:1,cameraYaw:Math.PI});tick(20);
  check('walks_out_of_house_and_emits_exit',play.actor.indoorId===null&&play.actor.z<h.door.z-.40&&events.some(e=>e.type==='exit'&&e.houseId===h.id),{actorZ:play.actor.z,doorZ:h.door.z,indoorId:play.actor.indoorId});
  assertBikeUnchanged('exit_and_restore_do_not_change_parked_bicycle',parked,{privatePhysics:false});

  const b=play.bikePark;
  fixture(b.x-Math.cos(b.heading)*.86,b.z+Math.sin(b.heading)*.86,'return beside parked bicycle',b.heading);tick(35);
  const beforeMount=snapshot(play.bikePark),beforeMileage=physics.state.distance,mounted=play.toggleMount();sync(0);
  check('can_remount_after_indoor_visit_and_restore',mounted.ok&&play.mode==='ride'&&rider.mode==='ride',mounted);
  check('remount_preserves_bicycle_phase_steer_and_mileage',near(physics.state.distance,beforeMileage,1e-5)&&near(physics.state.wheelSpin,beforeMount.wheelSpin,1e-5)&&near(physics.state.pedalAngle,beforeMount.pedalAngle,1e-5)&&near(physics.state.steer,beforeMount.steer,1e-5)&&near(physics.state.heading,beforeMount.heading,1e-5),{beforeMileage,afterMileage:physics.state.distance,beforeWheel:beforeMount.wheelSpin,afterWheel:physics.state.wheelSpin,beforePedal:beforeMount.pedalAngle,afterPedal:physics.state.pedalAngle});
  tick(35,{brake:1});headSample('remounted_after_house_visit');
  tick(90,{throttle:1});
  const extraDistance=physics.state.distance-beforeMileage,wheelExpected=(beforeMount.wheelSpin+extraDistance/physics.wheelRadius)%(Math.PI*2);
  check('riding_resumes_after_remount',extraDistance>.2&&Math.abs(Math.atan2(Math.sin(physics.state.wheelSpin-wheelExpected),Math.cos(physics.state.wheelSpin-wheelExpected)))<1e-6,{additionalDistance:extraDistance,wheelExpected,actualWheel:physics.state.wheelSpin});
  check('all_bone_and_root_matrices_remain_finite',rider.bike.matrixWorld.elements.every(Number.isFinite)&&rider.character.matrixWorld.elements.every(Number.isFinite)&&Object.values(rider.parts.bones).filter(Boolean).every(b=>b.matrixWorld.elements.every(Number.isFinite)));
  // Restore into a new controller only after the live visit has finished: world
  // door/radio state is shared intentionally by all controllers in this fixture.
  const freshPhysics=new window.BicyclePhysics(world),freshPlay=window.createCountrysideGameplay(T,world,freshPhysics);freshPlay.restore(rideSave);
  check('ride_save_restore_preserves_phase_and_steering',near(freshPhysics.state.wheelSpin,rideSave.bikePark.wheelSpin)&&near(freshPhysics.state.pedalAngle,rideSave.bikePark.pedalAngle)&&near(freshPhysics.state.steer,rideSave.bikePark.steer),{savedWheelSpin:rideSave.bikePark.wheelSpin,restoredWheelSpin:freshPhysics.state.wheelSpin,savedPedalAngle:rideSave.bikePark.pedalAngle,restoredPedalAngle:freshPhysics.state.pedalAngle});
  report.events={enter:events.filter(e=>e.type==='enter').length,exit:events.filter(e=>e.type==='exit').length,interactions:events.filter(e=>e.type==='interaction').map(e=>e.kind)};
  report.notes=['Controller and skinning checks use actual repository assets and production functions.','Doorway and object approach fixtures set actor location directly; actual entrance, exit, collision and remount use production controls.','Browser input dispatch, visual occlusion, rendered shadows, WebGL shader compilation and frame rate require separate GPU/browser validation.'];
}catch(error){report.error={message:error.message,stack:error.stack};check('audit_completed_without_exception',false,error.message);}
report.passed=!report.error&&report.checks.every(c=>c.passed);
fs.mkdirSync(path.dirname(output),{recursive:true});
fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({passed:report.passed,checks:report.checks.length,failed:report.checks.filter(c=>!c.passed),output,assets:report.assets,error:report.error},null,2));
if(!report.passed)process.exitCode=1;
