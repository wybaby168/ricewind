/* Ricewind V3: walking, mounting, real door access and a persistent memory book.
 * No rendering or network dependencies. +Y up, character/bicycle forward +Z.
 * Walk controls are camera-relative; player-right is (-cos(yaw), +sin(yaw)).
 * Root owns ride physics.step(). This controller.step() advances WALK only.
 */
(function(root){
'use strict';
const TAU=Math.PI*2,EPS=1e-5;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const number=(x,fallback=0)=>Number.isFinite(x)?x:fallback;
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const text=(v,max=4000)=>typeof v==='string'?v.slice(0,max):'';
const kindOf=s=>({water:'waterflowers',flowers:'waterflowers',book:'album',stone:'skipstone',chime:'windchime',memory:'collect'}[s]||s||'collect');
const STORIES={
 door:{title:'推开外婆家的门',text:'门轴轻轻响了一声。熟悉的木头气味迎面而来，像是这个家一直替你留着一盏灯。',memoryTitle:'一扇为你留着的门',modal:false},
 tea:{title:'坐一会儿，喝杯茶',text:'热茶的香气慢慢升起来。杯子还是小时候那一只，掌心捂着它，连赶路的念头也放轻了。体力已经恢复。',memoryTitle:'一杯温热的茶',modal:true},
 rest:{title:'在树荫下歇一会儿',text:'你在长凳旁停了一会儿。稻田里的风慢慢吹过来，带走额头上的热意，也把体力重新还给了你。',memoryTitle:'长凳旁的一小段午后',modal:false},
 album:{title:'旧相册里的夏天',text:'你翻开泛黄的相册。\n\n第一页，是小时候站在田埂上的你，手里举着一朵比脸还大的向日葵。\n第二页，外婆扶着自行车后座，你紧张地握住车把，却笑得很开心。\n最后一页没有贴照片，只写着一句话：\n“等阳菜子下次回来，再一起拍一张。”',memoryTitle:'还空着一页的相册',modal:true},
 radio:{title:'老收音机',text:'旋钮转过一点沙沙声，一段轻柔的旋律从木壳里传出来。午后的屋子，好像也跟着亮了起来。',memoryTitle:'午后的电台',modal:false},
 waterflowers:{title:'给花浇一点水',text:'水珠落在叶尖，滚成一颗颗小小的光。外婆以前说，照顾一朵花，也是在照顾明天的心情。',memoryTitle:'叶尖上的水珠',modal:false},
 pump:{title:'井边的凉意',text:'压动旧水泵，清凉的水流出来。你伸手碰了碰，记起小时候洗完西瓜，总要先偷偷尝一口井水的夏天。',memoryTitle:'旧井边的夏天',modal:false},
 skipstone:{title:'把石子送远一点',text:'你挑了一块扁扁的石子，让它轻轻掠过水面。涟漪一圈接着一圈，替你把心事带向远处。',memoryTitle:'水面上的小小回声',modal:false},
 windchime:{title:'听一阵风铃',text:'风铃轻轻响了。你站着没有动，等最后一点声音也落进了树影里。',memoryTitle:'风经过的时候',modal:false},
 rice:{title:'稻香里的田埂',text:'成熟的稻穗低着头，擦过指尖。风一来，整片田野都像在轻轻点头。',memoryTitle:'一阵新米的香气',modal:false},
 collect:{title:'收起一段小小回忆',text:'你把这一刻轻轻记下来。以后想起这条小路时，连风的温度也能一起想起来。',memoryTitle:'田野手记',modal:false}
};
function rectangle(c){return(c.type==='box'||c.type==='aabb'||Number.isFinite(c.minX))&&[c.minX,c.maxX,c.minZ,c.maxZ].every(Number.isFinite);}
function active(c){return c&&c.enabled!==false&&c.disabled!==true&&c.solid!==false;}
function overlaps(x,z,r,c){
 if(rectangle(c))return x>c.minX-r+EPS&&x<c.maxX+r-EPS&&z>c.minZ-r+EPS&&z<c.maxZ+r-EPS;
 const cr=number(c.radius,number(c.r));return cr>0&&(x-c.x)**2+(z-c.z)**2<(r+cr)**2-EPS;
}
function sweep(x,z,dx,dz,r,c){
 if(rectangle(c)){
  const bounds=[[x,dx,c.minX-r,c.maxX+r,1,0],[z,dz,c.minZ-r,c.maxZ+r,0,1]];
  let enter=-Infinity,leave=Infinity,nx=0,nz=0;
  for(const [p,d,min,max,ax,az] of bounds){
   if(Math.abs(d)<1e-12){if(p<min-EPS||p>max+EPS)return null;continue;}
   let a=(min-p)/d,b=(max-p)/d,sign=-1;
   if(a>b){[a,b]=[b,a];sign=1;}
   if(a>enter){enter=a;nx=ax*sign;nz=az*sign;}leave=Math.min(leave,b);
   if(enter>leave)return null;
  }
  if(leave<0||enter>1||enter<-.0001)return null;
  if(dx*nx+dz*nz>=0)return null;
  return{t:Math.max(0,enter),nx,nz};
 }
 const cr=number(c.radius,number(c.r));if(!(cr>0))return null;
 const rx=x-c.x,rz=z-c.z,a=dx*dx+dz*dz,b=2*(rx*dx+rz*dz),cc=rx*rx+rz*rz-(r+cr)**2;
 if(a<1e-16)return null;const disc=b*b-4*a*cc;if(disc<0)return null;
 let t=(-b-Math.sqrt(disc))/(2*a);if(cc<0&&b<0)t=0;if(t<0||t>1)return null;
 const px=rx+dx*t,pz=rz+dz*t,len=Math.hypot(px,pz)||1,nx=px/len,nz=pz/len;
 if(dx*nx+dz*nz>=0)return null;return{t,nx,nz};
}
function createCountrysideGameplay(T,world,physics){
 const radius=.23,maxStep=.28,maxDrop=.46;
 let mode='ride',time=0,eventSequence=0,lastAction=-100,lastBlocked=-100,vx=0,vz=0,runReady=true;
 let bikePark=pose(physics.state),walker=walkState(physics.state),lastIndoor=null;
 const queue=[],memories=[],memoryById=new Map(),counts=Object.create(null),states=Object.create(null);
 const api={onEvent:null};
 function pose(s){return{x:number(s.x),y:number(s.y),z:number(s.z),heading:number(s.heading),pitch:number(s.pitch),lean:0,steer:number(s.steer),speed:0,wheelSpin:number(s.wheelSpin),pedalAngle:number(s.pedalAngle),pedaling:false,brake:0};}
 function walkState(s){return{x:number(s.x),y:number(s.y),z:number(s.z),heading:number(s.heading),speed:0,walkPhase:number(s.walkPhase),indoorId:null,surface:'grass',stamina:clamp(number(s.stamina,1),0,1),sprinting:false,grounded:true};}
 function emit(event){const item={sequence:++eventSequence,time,modal:false,...event};queue.push(item);if(queue.length>64)queue.shift();if(typeof api.onEvent==='function'){try{api.onEvent(item)}catch(e){if(typeof console!=='undefined')console.warn('Gameplay event listener:',e)}}return item;}
 function fail(reason,kind='blocked'){emit({type:'hint',kind,title:'慢一点，没关系',text:reason});return{ok:false,reason,mode};}
 function bounds(){const b=world.bounds||{};return{minX:number(b.minX,-210),maxX:number(b.maxX,210),minZ:number(b.minZ,-210),maxZ:number(b.maxZ,210)};}
 function ground(x,z){const fn=world.getWalkGround||world.sampleGround;const g=fn?fn.call(world,x,z)||{}:{};return{height:number(g.height,NaN),surface:g.surface||'grass',houseId:g.houseId||g.indoorId||null,walkable:g.walkable!==false};}
 function colliderList(includeBike=true,ignoreDoor=null){
  const source=Array.isArray(world.walkColliders)?world.walkColliders:(world.colliders||[]);
  const ignored=new Set(Array.isArray(ignoreDoor)?ignoreDoor:ignoreDoor?[ignoreDoor]:[]);
  const list=source.filter(c=>active(c)&&!ignored.has(c.doorId)&&!ignored.has(c.id));
  if(includeBike&&mode==='walk')for(const offset of [-.38,.38])list.push({type:'circle',x:bikePark.x+Math.sin(bikePark.heading)*offset,z:bikePark.z+Math.cos(bikePark.heading)*offset,radius:.23,parkedBike:true});
  return list;
 }
 function safeGround(x,z,referenceY,footprint=true){
  const b=bounds();if(x<b.minX+radius||x>b.maxX-radius||z<b.minZ+radius||z>b.maxZ-radius)return null;
  const g=ground(x,z);if(!Number.isFinite(g.height)||!g.walkable||g.surface==='water')return null;
  if(Number.isFinite(referenceY)&&(g.height-referenceY>maxStep+EPS||referenceY-g.height>maxDrop+EPS))return null;
  if(footprint)for(let i=0;i<8;i++){const a=i/8*TAU,p=ground(x+Math.cos(a)*radius*.94,z+Math.sin(a)*radius*.94);if(!Number.isFinite(p.height)||!p.walkable||p.surface==='water'||Math.abs(p.height-g.height)>.34)return null;}
  return g;
 }
 function canStand(x,z,referenceY,includeBike=true){const g=safeGround(x,z,referenceY);if(!g)return null;return colliderList(includeBike).some(c=>overlaps(x,z,radius,c))?null:g;}
 function clearSegment(ax,az,bx,bz,includeBike=false,ignoreDoor=null,checkGround=true){
  const dx=bx-ax,dz=bz-az;
  if(colliderList(includeBike,ignoreDoor).some(c=>{const h=sweep(ax,az,dx,dz,.18,c);return h&&h.t<.985}))return false;
  if(checkGround){const count=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.12));let y=ground(ax,az).height;for(let i=1;i<=count;i++){const g=safeGround(ax+dx*i/count,az+dz*i/count,y);if(!g)return false;y=g.height;}}
  return true;
 }
 function resolveMove(x,z,dx,dz){
  const obstacles=colliderList(true);let px=x,pz=z,rx=dx,rz=dz;
  for(let pass=0;pass<4;pass++){
   let hit=null;for(const c of obstacles){
    if(rectangle(c)){if(Math.max(px,px+rx)+radius<c.minX||Math.min(px,px+rx)-radius>c.maxX||Math.max(pz,pz+rz)+radius<c.minZ||Math.min(pz,pz+rz)-radius>c.maxZ)continue;}
    else{const r=number(c.radius,number(c.r))+radius;if(Math.abs(c.x-px)>r+Math.abs(rx)||Math.abs(c.z-pz)>r+Math.abs(rz))continue;}
    const h=sweep(px,pz,rx,rz,radius,c);if(h&&(!hit||h.t<hit.t))hit=h;
   }
   if(!hit){px+=rx;pz+=rz;break;}
   const t=Math.max(0,hit.t-.0001);px+=rx*t;pz+=rz*t;rx*=1-hit.t;rz*=1-hit.t;
   const into=Math.min(0,rx*hit.nx+rz*hit.nz);rx-=hit.nx*into;rz-=hit.nz*into;
   if(rx*rx+rz*rz<1e-14)break;
  }
  return{x:px,z:pz};
 }
 function setIndoor(id,quiet=false){
  id=id||null;walker.indoorId=id;if(id===lastIndoor)return;
  const prior=lastIndoor;lastIndoor=id;if(typeof world.setIndoor==='function')world.setIndoor(id);
  if(!quiet){if(id){const h=(world.houses||[]).find(h=>h.id===id);emit({type:'enter',kind:'enter',houseId:id,title:h?.name||'走进老屋',text:'屋里安静下来。走近物件，按 E 看看那些被时光留下的小事。'});}else if(prior)emit({type:'exit',kind:'exit',houseId:prior,title:'又回到田野里',text:'屋外的风，还是刚才那一阵。'});}
 }
 function findDismount(p){
  const right={x:-Math.cos(p.heading),z:Math.sin(p.heading)},forward={x:Math.sin(p.heading),z:Math.cos(p.heading)};
  const offsets=[[.86,0],[-.86,0],[1.12,-.28],[-1.12,-.28],[.7,-1.0],[-.7,-1.0],[0,-1.35],[0,1.45],[1.5,0],[-1.5,0]];
  for(const [side,ahead]of offsets){const x=p.x+right.x*side+forward.x*ahead,z=p.z+right.z*side+forward.z*ahead,g=canStand(x,z,p.y,false);if(g&&clearSegment(p.x,p.z,x,z,false,null,true))return{x,y:g.height,z,heading:p.heading,ground:g};}
  return null;
 }
 function toggleMount(){
  if(mode==='ride'){
   if(Math.abs(number(physics.state.speed))>=.6)return fail('先刹稳自行车，再下车走走吧。','brake-first');
   const parked=pose(physics.state),spot=findDismount(parked);
   if(!spot)return fail('这里没有安全的落脚处。把车挪到宽一点的路边，或按 R 回到小路。','no-dismount-space');
   bikePark=parked;physics.state.speed=0;physics.state.brake=0;physics.state.pedaling=false;
   walker=walkState({...physics.state,...spot});walker.surface=spot.ground.surface;vx=vz=0;mode='walk';setIndoor(spot.ground.houseId);
   emit({type:'dismount',kind:'dismount',title:'把自行车停在这里',text:'WASD 自由走动。走近物件按 E，回到自行车旁按 F 上车。',mode});
   return{ok:true,mode,actor:walker};
  }
  const distance=Math.hypot(walker.x-bikePark.x,walker.z-bikePark.z);
  if(distance>1.95)return fail('自行车还停在原处。走近一点，再按 F 上车。','bike-too-far');
  if(Math.abs(walker.y-bikePark.y)>.65||!clearSegment(walker.x,walker.z,bikePark.x,bikePark.z,false,null,true))return fail('先从门口或小路绕到自行车旁边吧。','bike-obstructed');
  const distanceRidden=physics.state.distance,stamina=walker.stamina;
  physics.reset(bikePark);Object.assign(physics.state,{distance:distanceRidden,stamina,wheelSpin:bikePark.wheelSpin,pedalAngle:bikePark.pedalAngle,steer:bikePark.steer,walkPhase:0,indoorId:null});
  mode='ride';vx=vz=0;setIndoor(null);emit({type:'mount',kind:'mount',title:'继续慢慢骑',text:'你扶好车把，熟悉的小路又在眼前展开。',mode});return{ok:true,mode,actor:physics.state};
 }
 function walkStep(dt,input,env){
  time+=dt;const yaw=number(input.cameraYaw,walker.heading),f=clamp(number(input.forward),-1,1),r=clamp(number(input.right),-1,1),strength=Math.min(1,Math.hypot(f,r)),norm=Math.max(1,Math.hypot(f,r));
  const dirX=(Math.sin(yaw)*f-Math.cos(yaw)*r)/norm,dirZ=(Math.cos(yaw)*f+Math.sin(yaw)*r)/norm;
  if(walker.stamina<.035)runReady=false;if(walker.stamina>.20)runReady=true;
  walker.sprinting=Boolean(input.sprint&&runReady&&strength>.1);
  const base=walker.surface==='mud'?1.05:walker.surface==='grass'?1.40:1.55;
  const maxSpeed=(walker.sprinting?3.05:base)*(walker.surface==='mud'?.9:1);
  const targetX=dirX*maxSpeed,targetZ=dirZ*maxSpeed,dvx=targetX-vx,dvz=targetZ-vz,change=Math.hypot(dvx,dvz),limit=(strength>.01?8:11)*dt;
  if(change>limit){vx+=dvx/change*limit;vz+=dvz/change*limit}else{vx=targetX;vz=targetZ;}
  const x=walker.x,z=walker.z,dx=vx*dt,dz=vz*dt;
  let next=resolveMove(x,z,dx,dz),g=safeGround(next.x,next.z,walker.y);
  if(!g){
   const alternatives=[resolveMove(x,z,dx,0),resolveMove(x,z,0,dz)].map(p=>({...p,g:safeGround(p.x,p.z,walker.y)})).filter(p=>p.g);
   if(alternatives.length){alternatives.sort((a,b)=>((b.x-x)*dx+(b.z-z)*dz)-((a.x-x)*dx+(a.z-z)*dz));next=alternatives[0];g=next.g;}
   else{let lo=0,hi=1;for(let i=0;i<8;i++){const t=(lo+hi)/2,p=resolveMove(x,z,dx*t,dz*t);if(safeGround(p.x,p.z,walker.y))lo=t;else hi=t;}next=resolveMove(x,z,dx*lo,dz*lo);g=safeGround(next.x,next.z,walker.y);}
   if(time-lastBlocked>3&&strength>.15){lastBlocked=time;emit({type:'hint',kind:'water-edge',title:'沿着小路走吧',text:'水渠和池塘要绕开，过水时找一座小桥。'});}
  }
  if(g){walker.x=next.x;walker.z=next.z;walker.y=g.height;walker.surface=g.surface;setIndoor(g.houseId);}
  const travelled=Math.hypot(walker.x-x,walker.z-z);walker.speed=travelled/dt;
  // Eliminate the blocked component rather than storing velocity against a wall.
  vx=(walker.x-x)/dt;vz=(walker.z-z)/dt;
  if(walker.speed>.025){const target=Math.atan2(walker.x-x,walker.z-z);walker.heading=wrap(walker.heading+wrap(target-walker.heading)*(1-Math.exp(-dt*15)));walker.walkPhase=(walker.walkPhase+travelled*TAU/(walker.sprinting?1.70:1.25))%TAU;}
  else if(strength<.01){walker.speed=0;vx=vz=0;}
  walker.stamina=clamp(walker.stamina+dt*(walker.sprinting&&walker.speed>.3?-.048:.055),0,1);
 }
 function step(dt,input={},env={}){
  if(mode!=='walk'||!Number.isFinite(dt)||dt<=0)return api.actor;
  dt=Math.min(dt,.15);const steps=Math.max(1,Math.ceil(dt*120));for(let i=0;i<steps;i++)walkStep(dt/steps,input,env);
  return walker;
 }
 function spotAllowed(spot){
  const kind=kindOf(spot.kind);if(spot.enabled===false||spot.disabled)return false;
  const h=(world.houses||[]).find(h=>h.id===spot.houseId),b=h?.bounds;
  const locatedInside=Boolean(b&&spot.x>=b.minX&&spot.x<=b.maxX&&spot.z>=b.minZ&&spot.z<=b.maxZ);
  const requiresInside=spot.indoorOnly??locatedInside;
  if(spot.houseId&&kind!=='door'&&requiresInside&&walker.indoorId!==spot.houseId)return false;
  if(walker.indoorId&&spot.houseId!==walker.indoorId&&kind!=='door')return false;
  return true;
 }
 function spotVisible(spot){
  const ignored=[...(Array.isArray(spot.ignoreColliderIds)?spot.ignoreColliderIds:[])];
  if(spot.colliderId)ignored.push(spot.colliderId);if(kindOf(spot.kind)==='door')ignored.push(spot.id);
  return clearSegment(walker.x,walker.z,spot.x,spot.z,false,ignored,false);
 }
 function nearestInteraction(options={}){
  if(mode!=='walk')return null;let best=null;
  for(const spot of world.interactionSpots||[]){
   if(!spotAllowed(spot))continue;const distance=Math.hypot(walker.x-spot.x,walker.z-spot.z),reach=number(spot.radius,1.65);
   if(distance>reach||distance>(options.maxDistance??Infinity))continue;
   const kind=kindOf(spot.kind);if(!spotVisible(spot))continue;
   if(!best||distance<best.distance)best={...spot,kind,distance,actionKey:'E'};
  }
  if(best)return best;
  if(options.includeMount!==false&&Math.hypot(walker.x-bikePark.x,walker.z-bikePark.z)<=1.95&&clearSegment(walker.x,walker.z,bikePark.x,bikePark.z,false,null,true))return{id:'__mount',kind:'mount',title:'自行车',prompt:'骑上自行车',actionKey:'F',distance:Math.hypot(walker.x-bikePark.x,walker.z-bikePark.z)};
  return null;
 }
 function doorOccupied(spot){
  const h=(world.houses||[]).find(h=>h.id===spot.houseId);if(!h?.door?.open)return false;
  const blockers=(world.walkColliders||[]).filter(c=>c.doorId===spot.id||c.doorId===spot.houseId||c.id===spot.id+'-blocker');
  return blockers.length?blockers.some(c=>overlaps(walker.x,walker.z,radius+.035,c)):Math.hypot(walker.x-spot.x,walker.z-spot.z)<.48;
 }
 function finishInteraction(spot,result){
  if(result===false||result?.ok===false)return fail(result?.text||result?.reason||'现在还不能这样做。','interaction-blocked');
  result=result&&typeof result==='object'?result:{};const kind=kindOf(result.kind||spot.kind),story=STORIES[kind]||STORIES.collect;
  counts[spot.id]=(counts[spot.id]||0)+1;
  if(kind==='tea'||kind==='rest'){walker.stamina=1;physics.state.stamina=1;}
  if(kind==='radio')states[spot.id]=result.active??result.on??!states[spot.id];
  if(kind==='door')states[spot.id]=result.open??(world.houses||[]).find(h=>h.id===spot.houseId)?.door?.open;
  if(kind==='collect')states[spot.id]=true;
  let title=text(result.title||spot.title||story.title,140),body=text(result.text||story.text),modal=result.modal??(spot.modal??story.modal);
  if(kind==='radio'&&!states[spot.id])body=result.text||'你轻轻关掉收音机。房间重新安静下来，窗外还听得见风声。';
  if(kind==='door'&&states[spot.id]===false)body=result.text||'你轻轻把门带上，没有惊动屋里安静的时光。';
  const canCollect=spot.collectible!==false&&!(kind==='door'&&states[spot.id]===false)&&!(kind==='radio'&&states[spot.id]===false);
  let memory=null,isNewMemory=false;
  if(canCollect){const id=text(spot.memoryId||spot.id,120);memory=memoryById.get(id);if(!memory){memory={id,spotId:spot.id,kind,title:text(spot.memoryTitle||story.memoryTitle||title,140),text:text(spot.memoryText||body),collectedAt:new Date().toISOString(),visits:1};memoryById.set(id,memory);memories.push(memory);isNewMemory=true;}else memory.visits++;}
  const event=emit({type:'interaction',kind,id:spot.id,houseId:spot.houseId||null,title,text:body,modal:Boolean(modal),memory:memory?{...memory}:null,isNewMemory,active:states[spot.id],worldResult:result});
  return{ok:true,kind,event,memory:event.memory,isNewMemory};
 }
 function interact(id){
  if(mode!=='walk')return fail('先停好自行车，再走近看看吧。','dismount-first');
  const near=nearestInteraction();if(id==='__mount'||(!id&&near?.kind==='mount'))return toggleMount();
  let spot=id?(world.interactionSpots||[]).find(s=>s.id===id):near;
  if(!spot)return fail('走近门、旧物或田边的小景，看看会发现什么。','nothing-nearby');
  const distance=Math.hypot(walker.x-spot.x,walker.z-spot.z),kind=kindOf(spot.kind);
  if(!spotAllowed(spot)||distance>number(spot.radius,1.65)||!spotVisible(spot))return fail('再走近一点，别隔着墙或水渠伸手。','out-of-reach');
  if(kind==='door'&&doorOccupied(spot))return fail('先离开门口一点，再轻轻关门吧。','door-occupied');
  if(time-lastAction<.45)return{ok:false,reason:'稍等片刻，再试一次吧。',mode};lastAction=time;
  try{const result=typeof world.interact==='function'?world.interact(spot.id):{};if(result&&typeof result.then==='function'){result.then(r=>finishInteraction(spot,r)).catch(()=>fail('这件小事暂时没有回应，稍后再试试吧。','interaction-error'));return{ok:true,pending:true};}return finishInteraction(spot,result);}catch(e){if(typeof console!=='undefined')console.warn('World interaction:',e);return fail('这件小事暂时没有回应，稍后再试试吧。','interaction-error');}
 }
 function nearestRoad(x,z){
  const pts=world.pathSamples||[],candidates=pts.map((p,i)=>({p,i,d:(p.x-x)**2+(p.z-z)**2})).sort((a,b)=>a.d-b.d);
  for(const c of candidates){const p=c.p,g=canStand(p.x,p.z,undefined,false);if(!g)continue;const n=pts[(c.i+2)%pts.length],b=pts[(c.i-2+pts.length)%pts.length];return{x:p.x,y:g.height,z:p.z,heading:Math.atan2(n.x-b.x,n.z-b.z)};}
  return world.spawn||{x:0,z:0,heading:0};
 }
 function recoverToRoad(){
  const current=api.actor,p=nearestRoad(current.x,current.z),distance=physics.state.distance,stamina=mode==='walk'?walker.stamina:physics.state.stamina;
  physics.reset(p);physics.state.distance=distance;physics.state.stamina=stamina;bikePark=pose(physics.state);mode='ride';vx=vz=0;setIndoor(null);emit({type:'recover',kind:'recover',title:'回到熟悉的小路',text:'人和自行车都好好的。想骑，或想走，都可以慢慢来。',mode});return{ok:true,mode,actor:physics.state};
 }
 function serialize(){
  const doors={};for(const h of world.houses||[])if(typeof h.door?.open==='boolean')doors[h.id]=h.door.open;
  return{version:1,mode,bikePark:pose(mode==='ride'?physics.state:bikePark),actor:{...api.actor,speed:0},memories:memories.map(m=>({...m})),interactionCounts:{...counts},interactionStates:{...states},doors};
 }
 function restore(data){
  if(!data||typeof data!=='object')return false;
  for(const h of world.houses||[])if(typeof data.doors?.[h.id]==='boolean'&&typeof world.setDoorOpen==='function')world.setDoorOpen(h.id,data.doors[h.id]);
  memories.length=0;memoryById.clear();
  const validSpots=new Set((world.interactionSpots||[]).map(s=>s.id));
  for(const saved of(Array.isArray(data.memories)?data.memories:[]).slice(0,128)){if(!saved||!validSpots.has(saved.spotId)||typeof saved.id!=='string'||memoryById.has(saved.id))continue;const m={id:text(saved.id,120),spotId:saved.spotId,kind:text(saved.kind,60),title:text(saved.title,140),text:text(saved.text),collectedAt:text(saved.collectedAt,80),visits:clamp(Math.floor(number(saved.visits,1)),1,1000000)};memoryById.set(m.id,m);memories.push(m);}
  for(const id of Object.keys(counts))delete counts[id];for(const id of Object.keys(states))delete states[id];
  for(const spot of world.interactionSpots||[]){
   const id=spot.id,kind=kindOf(spot.kind);counts[id]=clamp(Math.floor(number(data.interactionCounts?.[id])),0,1000000);
   if(typeof data.interactionStates?.[id]==='boolean')states[id]=data.interactionStates[id];
   else if(kind==='collect')states[id]=memories.some(m=>m.spotId===id);
   else if(kind==='radio')states[id]=false;
   // Restore persistent visuals directly. Never replay an interaction, its
   // sound/particles, or its memory/count side effects while loading a save.
   if((kind==='radio'||kind==='collect')&&typeof world.setInteractionState==='function')world.setInteractionState(id,Boolean(states[id]));
  }
  let parked=data.bikePark;if(!parked||![parked.x,parked.z,parked.heading].every(Number.isFinite))parked=world.spawn||physics.state;
  const b=bounds();if(parked.x<b.minX||parked.x>b.maxX||parked.z<b.minZ||parked.z>b.maxZ)parked=nearestRoad(physics.state.x,physics.state.z);
  const mileage=physics.state.distance,energy=physics.state.stamina;physics.reset(parked);physics.state.distance=mileage;physics.state.stamina=energy;
  // Restore the saved mechanical phase as well as the bicycle's world position.
  // The same state drives a parked bike and the first riding frame after reload.
  physics.state.wheelSpin=number(parked.wheelSpin,physics.state.wheelSpin);
  physics.state.pedalAngle=number(parked.pedalAngle,physics.state.pedalAngle);
  physics.state.steer=clamp(number(parked.steer,physics.state.steer),-.59,.59);
  bikePark=pose(physics.state);
  mode='ride';vx=vz=0;lastIndoor=undefined;
  if(data.mode==='walk'){
   const a=data.actor||{},g=[a.x,a.z].every(Number.isFinite)?canStand(a.x,a.z,undefined,false):null;
   const safe=g?{...a,y:g.height,ground:g}:findDismount(bikePark);
   if(safe){mode='walk';walker=walkState({...physics.state,...safe});walker.surface=safe.ground.surface;setIndoor(safe.ground.houseId,true);}else setIndoor(null,true);
  }else setIndoor(null,true);
  queue.length=0;return true;
 }
 Object.defineProperties(api,{
  mode:{get:()=>mode},actor:{get:()=>{if(mode==='walk')return walker;physics.state.indoorId=null;physics.state.walkPhase=0;return physics.state;}},
  bikePark:{get:()=>bikePark},indoorHouse:{get:()=>(world.houses||[]).find(h=>h.id===walker.indoorId)||null},
  memories:{get:()=>memories.map(m=>({...m}))},memoryBook:{get:()=>memories.map(m=>({...m}))},
  progress:{get:()=>({collected:memories.length,total:new Set((world.interactionSpots||[]).filter(s=>s.collectible!==false).map(s=>s.memoryId||s.id)).size,interactions:Object.values(counts).reduce((a,b)=>a+b,0)})}
 });
 Object.assign(api,{step,toggleMount,nearestInteraction,interact,recoverToRoad,resetToRoad:recoverToRoad,serialize,restore,drainEvents:()=>queue.splice(0),clearMotion:()=>{vx=vz=0;walker.speed=0;walker.sprinting=false;}});
 return api;
}
root.createCountrysideGameplay=createCountrysideGameplay;
if(typeof module!=='undefined'&&module.exports)module.exports=createCountrysideGameplay;
})(typeof window!=='undefined'?window:globalThis);
