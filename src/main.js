/* Ricewind 16 · Hinako: unhurried movement beneath the wooded satoyama. */
(function(){'use strict';
const $=id=>document.getElementById(id),T=window.THREE;
// Choose GPU budgets before creating the context or allocating the first buffers.
// A desktop window can be resized to phone width without losing desktop quality.
const coarse=window.matchMedia?.('(pointer: coarse), (any-pointer: coarse) and (max-width: 1100px)');
const mobileGPU=!!coarse?.matches||!!window.navigator?.userAgentData?.mobile;
const compactUI=()=>mobileGPU||innerWidth<=700;
const entryDevice=mobileGPU&&((window.navigator?.deviceMemory||8)<=3||(window.navigator?.hardwareConcurrency||8)<=4);
const inverseView=new T.Quaternion();
const avatarHeadTarget=new T.Vector3(),portraitOffset=new T.Vector3(),motionOrigin=new T.Vector3();
let trackingPortrait=false,gestureView=null,gestureStart=0,canvasTap=null;
const cameraTouches=new Map();
let contextLost=false,restoreTimer=0,redraw=true,stopped=false;

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),lerp=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x)};
let renderer,scene,camera,world,rider,physics,play,sun,ambient,fillLight,sky,rain,headlamp,lampTarget;
let composer,reflectionGenerator,reflectionTarget,summer,lens;
let memoryOpen=false,savedGameplay=null,walkingViewYaw=0,lastAvatarMode="ride",gesture="",gestureUntil=0,radioOn=false;
let weatherBlendRate=.5,portraitLight=0,windOverride=null,windBearing=Math.PI/4;
// Bearings follow world headings. Both axes are reversed on the paper map.
const blowingToward=['北','西北','西','西南','南','东南','东','东北'];
let modelAssets={};
let started=false,paused=false,settings=false,finished=false,clockHours=15.5,autoTime=true,autoWeather=true;
let weather='clear',wetness=0,cloudCover=.28,fogLevel=0,weatherElapsed=0,quality=mobileGPU?(entryDevice?'low':'medium'):'high',audioEnabled=true,showGuide=true,clean=false;
let cameraMode=0,orbit=0,orbitHeight=0,zoom=1,drag=null,gameTime=0,totalDistance=0,baselineDistance=0,saveAt=0,frameCount=0,fps=60;
let visited=[],toastTimer=0,lastSurface='',accumulator=0,lastFrame=0,uiTimer=0,envTimer=0;
let pageFocused=true;
const adaptive={scale:1,frameMs:1000/60,slowSeconds:0,fastSeconds:0,cooldown:4,adjustments:0,lastReason:'initial'};
const keys=new Set(),touch={throttle:0,brake:0,steer:0},held={};
const weatherNames={clear:'晴空',cloudy:'薄云',rain:'阵雨',fog:'晨雾'};
const weatherSettings={clear:{wet:0,cloud:.28,fog:0,wind:2.4},cloudy:{wet:0,cloud:.78,fog:.12,wind:3.5},rain:{wet:1,cloud:.95,fog:.48,wind:5.2},fog:{wet:.28,cloud:.62,fog:1,wind:1.1}};
const surfaces={road:'田间小路',grass:'草地',mud:'湿软泥地',water:'浅水田',bridge:'木桥'};
const env={wetness:0,wind:2.4,windBase:2.4,windGust:1,windDirection:Math.PI/4,windVector:new T.Vector2(),windTravel:new T.Vector2(),night:0,daylight:1,cloudCover:.28,fogLevel:0,fogDensity:.00067,horizonColor:new T.Color('#dbe0ce'),sunDirection:new T.Vector3(.5,.7,.4),playerPosition:new T.Vector3(),cameraPosition:new T.Vector3(),cameraDirection:new T.Vector3(),halfViewAngle:0};
const tempV=new T.Vector3(),camTarget=new T.Vector3(),desiredCam=new T.Vector3(),lookAt=new T.Vector3();
const markers=[],birds=[];let particles,particleData,fireflies,mapCtx=$('map').getContext('2d'),audioSys=null;
try{const saved=JSON.parse(localStorage.getItem('ricewind-v3')||localStorage.getItem('ricewind-v2')||'null');if(saved){visited=Array.isArray(saved.visited)?saved.visited:[];baselineDistance=Number(saved.distance)||0;savedGameplay=saved.gameplay||null;}}catch(e){}
function fatal(e){stopped=true;$('loading').style.display='none';$('fatal').style.display='flex';$('fatalDetail').textContent=e&&e.message?e.message:String(e);console.error(e)}
window.addEventListener('error',e=>fatal(e.error||e.message));window.addEventListener('unhandledrejection',e=>fatal(e.reason));
function toast(text,title=''){clearTimeout(toastTimer);$('toast').replaceChildren();if(title){const b=document.createElement('b');b.textContent=title;$('toast').append(b)}$('toast').append(document.createTextNode(text));$('toast').classList.add('show');toastTimer=setTimeout(()=>$('toast').classList.remove('show'),4000)}
function persist(){try{localStorage.setItem('ricewind-v3',JSON.stringify({visited,distance:baselineDistance+(physics?physics.state.distance:0),gameplay:play?play.serialize():null}))}catch(e){}}
function clearInputs(){canvasTap=null;drag=null;cameraTouches.clear();$('touchGas').classList.remove('sprint');keys.clear();for(const k of Object.keys(held))delete held[k];touch.throttle=touch.brake=touch.steer=0;document.querySelectorAll('.touchbtn.held').forEach(b=>b.classList.remove('held'));if(play)play.clearMotion()}
function updateSwitch(id,v){$(id).classList.toggle('on',v);$(id).setAttribute('aria-checked',String(v))}
function toggleSettings(force){settings=force===undefined?!settings:force;document.body.classList.toggle('settings-open',settings);$('settings').inert=!settings;$('settings').setAttribute('aria-hidden',String(!settings));$('settingsBtn').classList.toggle('active',settings);if(settings){clearInputs()}}
function setPause(v){if(!started||$('finishOverlay').classList.contains('visible')||memoryOpen)return;paused=v;syncAudioGate();if(!v)resumeAudio();$('pauseOverlay').classList.toggle('visible',paused);clearInputs();accumulator=0;resetPerformanceWindow();lastFrame=performance.now()}
function start(){if(started)return;started=true;document.body.classList.add('playing');$('intro').classList.add('hidden');if(audioEnabled)ensureAudio();toast(play.mode==='walk'?(compactUI()?'左手控制方向，右手按住前进，上滑跑步。':'用方向键散步，站定后按 G 打招呼，J 撩发。'):compactUI()?'左手转向，右手按住踩踏，上滑加速。':'阳菜子，欢迎回家。空格停车，F 下车，站定后按 G 打招呼，J 撩发。');resetPerformanceWindow();lastFrame=performance.now()}
function setWeather(v,manual=true){weather=v;weatherBlendRate=manual?.75:.14;if(manual){autoWeather=false;updateSwitch('autoWeather',false)}for(const b of $('weatherChoices').children)b.classList.toggle('active',b.dataset.weather===v);$('weatherLabel').textContent=weatherNames[v];const source=$('weatherChoices').querySelector('[data-weather="'+v+'"] svg');$('weatherIcon').innerHTML=source.innerHTML;if(manual&&started)toast(v==='rain'?'雨会打湿小路。提前减速，缓缓转弯。':'天空换了一个心情：'+weatherNames[v]);weatherElapsed=0}
function setTime(v){clockHours=(Number(v)+24)%24;updateClock()}
function updateClock(){const hours=Math.floor(clockHours),minutes=Math.floor((clockHours-hours)*60);const text=String(hours).padStart(2,'0')+':'+String(minutes).padStart(2,'0');$('clock').textContent=$('settingClock').textContent=text;if(document.activeElement!==$('timeSlider'))$('timeSlider').value=clockHours}
function cycleCamera(){gestureView=null;if(activeActor().indoorId){toast('老屋使用全景镜头，方便在房间里走动。出门后可以继续切换。');return}cameraMode=(cameraMode+1)%4;
 if(play.mode==='walk'&&(cameraMode===2||cameraMode===0))walkingViewYaw=play.actor.heading;
 orbit=0;orbitHeight=0;zoom=1;const s=['跟随镜头','风景镜头','侧拍镜头','人物特写'][cameraMode];$('cameraLabel').textContent=s+' · 拖动可环顾';if(cameraMode===3){clearTimeout(toastTimer);$('toast').classList.remove('show')}else toast(s+(compactUI()?' · 双指缩放，单指环顾':' · 滚轮可拉近或拉远'))}
function pixelRatioLimit(){
 const dpr=window.devicePixelRatio||1;
 if(!mobileGPU)return quality==='high'?Math.min(dpr,2):quality==='medium'?Math.min(dpr,1.1):.8;
 const pixels=quality==='high'?1100000:quality==='medium'?620000:360000;
 const cap=quality==='high'?1.85:quality==='medium'?1.4:1;
 return Math.min(dpr,cap,Math.sqrt(pixels/Math.max(1,innerWidth*innerHeight)));
}
function minimumRenderScale(){return Math.min(1,Math.max(.60,(mobileGPU?.68:.72)/pixelRatioLimit()))}
function applyRenderResolution(){
 const ratio=pixelRatioLimit()*adaptive.scale;
 const w=Math.max(1,innerWidth),h=Math.max(1,innerHeight);
 if(renderer.setDrawingBufferSize)renderer.setDrawingBufferSize(w,h,ratio);
 else{renderer.setPixelRatio(ratio);renderer.setSize(w,h)}
 redraw=true;
 if(composer){composer.setPixelRatio(ratio);composer.setSize(w,h)}
}
function resetPerformanceWindow(){adaptive.slowSeconds=0;adaptive.fastSeconds=0;adaptive.cooldown=mobileGPU?2.5:4;}
function updateAdaptiveResolution(raw){
 // Background throttling, overlays and a resumed tab are not GPU measurements.
 if(!started||paused||document.hidden||!pageFocused||settings||memoryOpen||!(raw>0)||raw>.5){adaptive.slowSeconds=adaptive.fastSeconds=0;return;}
 const dt=Math.min(raw,.12),sample=Math.min(raw*1000,120);
 adaptive.frameMs=lerp(adaptive.frameMs,sample,1-Math.exp(-dt/2.2));fps=1000/adaptive.frameMs;
 adaptive.cooldown=Math.max(0,adaptive.cooldown-dt);
 adaptive.slowSeconds=adaptive.frameMs>(mobileGPU?39:31)?adaptive.slowSeconds+dt:Math.max(0,adaptive.slowSeconds-dt*2);
 adaptive.fastSeconds=adaptive.frameMs<(mobileGPU?24:19)?adaptive.fastSeconds+dt:0;
 if(adaptive.cooldown>0)return;
 let target=adaptive.scale,reason='';
 if(adaptive.slowSeconds>(mobileGPU?1.65:3.5)&&target>minimumRenderScale()+.005){target=Math.max(minimumRenderScale(),Math.round((target-(mobileGPU?.12:.08))*100)/100);reason='sustained-frame-cost';}
 else if(adaptive.fastSeconds>12&&target<.995){target=Math.min(1,Math.round((target+.04)*100)/100);reason='recovered-headroom';}
 if(target!==adaptive.scale){adaptive.scale=target;adaptive.adjustments++;adaptive.lastReason=reason;adaptive.cooldown=reason==='recovered-headroom'?10:mobileGPU?2.5:4;adaptive.slowSeconds=adaptive.fastSeconds=0;applyRenderResolution();}
}
function setQuality(q,notice=true){
 quality=q;
 adaptive.scale=1;adaptive.frameMs=1000/60;adaptive.lastReason='quality-selection';resetPerformanceWindow();applyRenderResolution();
 const resolution=mobileGPU?(q==='high'?1536:768):q==='high'?4096:q==='medium'?2048:1024;
 sun.shadow.mapSize.set(resolution,resolution);
 if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null}
 // After toggling shadow maps Three needs to reselect shader variants.
 if(scene&&renderer.shadowMap.enabled!==(q!=='low'))scene.traverse(o=>{
  if(o.material)for(const m of Array.isArray(o.material)?o.material:[o.material])m.needsUpdate=true;
 });
 renderer.shadowMap.enabled=q!=='low';
 if(world&&world.setQuality)world.setQuality(q);
 if(rider&&rider.setQuality)rider.setQuality(q);
 for(const b of $('qualityChoices').children)b.classList.toggle('active',b.dataset.quality===q);
 if(notice)toast('画面已调整为'+({high:'细腻',medium:'均衡',low:'轻盈'})[q]);
}
function reset(){if(!play)return;play.recoverToRoad();clearInputs();walkingViewYaw=physics.state.heading;gesture='';gestureUntil=0;gestureView=null;toast('阳菜子扶好自行车，回到了附近的小路。');processGameplayEvents();syncAvatar(0);updateUI();}
const soundPath='<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4Z"/><path d="M16 8a7 7 0 0 1 0 8m3-11a11 11 0 0 1 0 14"/></svg>';
const mutePath='<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4Zm13 1 5 5m0-5-5 5"/></svg>';
function syncSound(){$('soundBtn').innerHTML=audioEnabled?soundPath:mutePath;$('soundBtn').setAttribute('aria-pressed',String(audioEnabled));updateSwitch('audioSwitch',audioEnabled)}
function syncAudioGate(){
 if(!audioSys)return false;const audible=!!(audioEnabled&&started&&!paused&&!memoryOpen&&!contextLost&&!document.hidden&&pageFocused);
 if(audible!==audioSys.audible){audioSys.audible=audible;audioSys.master.gain.setTargetAtTime(audible?.28:0,audioSys.ctx.currentTime,.045);audioSys.soundscape?.setEnabled(audible);if(!audible){audioSys.nextRadio=0;audioSys.voice?.stop();}}
 return audible;
}
function resumeAudio(){if(!audioSys||!audioEnabled||paused||document.hidden||!pageFocused)return;try{const request=audioSys.ctx.resume();if(request&&typeof request.catch==='function')request.catch(()=>{});}catch(_){}syncAudioGate();}
function toggleSound(){audioEnabled=!audioEnabled;syncSound();if(audioEnabled&&started)ensureAudio();syncAudioGate();}
function ensureAudio(){
 if(audioSys){resumeAudio();return;}const AudioContextClass=window.AudioContext||window.webkitAudioContext;
 if(!AudioContextClass){audioEnabled=false;syncSound();return;}let candidate=null;
 try{
  const ctx=candidate=new AudioContextClass(),master=ctx.createGain();master.gain.value=0;master.connect(ctx.destination);
  const ambience=ctx.createGain();ambience.connect(master);
  const size=ctx.sampleRate*3,buffer=ctx.createBuffer(1,size,ctx.sampleRate),d=buffer.getChannelData(0);for(let i=0;i<size;i++)d[i]=Math.random()*2-1;
  function noise(type,freq){const n=ctx.createBufferSource();n.buffer=buffer;n.loop=true;const f=ctx.createBiquadFilter();f.type=type;f.frequency.value=freq;const g=ctx.createGain();g.gain.value=0;n.connect(f);f.connect(g);g.connect(ambience);n.start();return{gain:g,filter:f};}
  const radioGain=ctx.createGain(),radioFilter=ctx.createBiquadFilter();radioGain.gain.value=0;radioFilter.type='lowpass';radioFilter.frequency.value=2100;radioGain.connect(radioFilter);radioFilter.connect(ambience);
  audioSys={ctx,master,ambience,radioGain,radioStep:0,nextRadio:0,wind:noise('lowpass',420),rain:noise('highpass',1300),gravel:noise('bandpass',900),nextBird:0,audible:null,nextHabitat:0,habitat:{waterDistance:1000,waterPan:0,waterStrength:1,vegetation:.5}};
  if(window.createRicewindSoundscape)audioSys.soundscape=window.createRicewindSoundscape({ctx,output:ambience});
  if(window.createHinakoVoice)audioSys.voice=window.createHinakoVoice({ctx,output:master,ambience});
  syncAudioGate();resumeAudio();
 }catch(_){audioSys=null;audioEnabled=false;syncSound();try{const closing=candidate?.close();if(closing&&typeof closing.catch==='function')closing.catch(()=>{});}catch(_){} }
}
function releaseTone(oscillator,gain){oscillator.onended=()=>{oscillator.disconnect();gain.disconnect();};}
function bell(){if(!started)start();if(paused||document.hidden||!pageFocused)return;ensureAudio();if(!audioSys||!audioEnabled)return;const {ctx,master}=audioSys;for(const [freq,delay,gain] of [[1710,0,.38],[2840,.035,.18],[1710,.23,.28],[3420,.25,.08]]){const o=ctx.createOscillator(),g=ctx.createGain(),t=ctx.currentTime+delay;o.type='sine';o.frequency.value=freq;g.gain.setValueAtTime(gain,t);g.gain.exponentialRampToValueAtTime(.0001,t+1.1);o.connect(g);g.connect(master);releaseTone(o,g);o.start(t);o.stop(t+1.15)}}
function updateAudio(dt){
 if(!audioSys)return;const {ctx,wind,rain,gravel,master,radioGain}=audioSys,s=activeActor(),sp=Math.abs(s.speed||0),indoor=!!s.indoorId;
 const audible=syncAudioGate();if(!audible)return;
 wind.gain.gain.setTargetAtTime((.007+.0045*env.wind+sp*.013)*(indoor?.18:1),ctx.currentTime,.25);wind.filter.frequency.setTargetAtTime(188+env.wind*30+sp*65,ctx.currentTime,.3);
 rain.gain.gain.setTargetAtTime(weather==='rain'?wetness*.24*(indoor?.25:1):0,ctx.currentTime,.3);
 const rolling=play.mode==='ride'?(physics.state.surface==='road'?.016:.03)*Math.min(sp,6):0;
 gravel.gain.gain.setTargetAtTime(rolling,ctx.currentTime,.08);
 if(ctx.currentTime>=audioSys.nextHabitat){audioSys.nextHabitat=ctx.currentTime+.05;audioSys.habitat=world.getSoundEnvironment?.(s.x,s.z,s.heading)||audioSys.habitat;}
 const motion=rider.metrics||{};
 audioSys.voice?.breath.update(dt,{breath:motion.breath,mode:play.mode,speed:sp,indoor,speaking:gesture==='greet',active:audible&&ctx.state==='running'});
 audioSys.soundscape?.update(dt,{...audioSys.habitat,mode:play.mode,speed:sp,surface:s.surface,grounded:s.grounded!==false&&!rider.transitioning,indoor,heading:s.heading,walkBlend:motion.walkBlend,footstepSerial:motion.footstepSerial,lastFootstepSide:motion.lastFootstepSide,footContacts:motion.footContacts,walkPhase:motion.walkPhase,wind:env.wind,windDirection:env.windDirection,night:env.night,wetness,paused:false});
 const radio=world.interactionSpots.find(p=>p.kind==='radio'),range=radio?Math.hypot(s.x-radio.x,s.z-radio.z):100;
 const radioAudible=radioOn&&range<16,level=radioAudible?Math.pow(1-clamp(range/16,0,1),2)*(indoor?.18:.09):0;
 radioGain.gain.setTargetAtTime(level,ctx.currentTime,.35);
 if(radioAudible){
  const notes=[72,76,79,81,79,76,74,72,69,72,74,76,74,72,67,0,72,74,76,79,81,79,76,74,72,69,67,69,72,0,0,0];
  if(audioSys.nextRadio<ctx.currentTime-.1)audioSys.nextRadio=ctx.currentTime+.03;
  while(audioSys.nextRadio<ctx.currentTime+.13){const n=notes[audioSys.radioStep%notes.length],t=audioSys.nextRadio;
   if(n){for(const [pitch,volume]of[[n,.42],[n-12,.10]]){const o=ctx.createOscillator(),g=ctx.createGain();o.type='triangle';o.frequency.value=440*Math.pow(2,(pitch-69)/12);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(volume,t+.025);g.gain.exponentialRampToValueAtTime(.0001,t+.66);o.connect(g);g.connect(radioGain);releaseTone(o,g);o.start(t);o.stop(t+.70)}}
   audioSys.radioStep++;audioSys.nextRadio+=.44;
  }
 }else audioSys.nextRadio=0;
 if(gameTime>audioSys.nextBird&&env.daylight>.3&&wetness<.6){audioSys.nextBird=gameTime+5+Math.random()*9;for(let j=0;j<3;j++){const o=ctx.createOscillator(),g=ctx.createGain(),t=ctx.currentTime+j*.17;o.frequency.setValueAtTime(1700+Math.random()*700,t);o.frequency.exponentialRampToValueAtTime(3400,t+.08);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(indoor?.010:.035,t+.025);g.gain.exponentialRampToValueAtTime(.0001,t+.15);o.connect(g);g.connect(master);releaseTone(o,g);o.start(t);o.stop(t+.16)}}
}
function downloadGame(){
 const a=document.createElement('a');
 a.download='ricewind.html';
 // The hosted download is the same prebuilt file as the offline distribution.
 // Keep the current standalone page's inline payload intact for local copies.
 if(modelAssets.ricewindPackage?.profile!=='offline'){
  a.href='./ricewind.html';
 }else{
  const copy=document.documentElement.cloneNode(true),body=copy.querySelector('body');
  body.className='';
  for(const attr of [...body.attributes])if(attr.name.startsWith('data-'))body.removeAttribute(attr.name);
  copy.querySelector('#scene').replaceChildren();
  for(const id of ['loading','fatal'])copy.querySelector('#'+id).removeAttribute('style');
  copy.querySelector('#intro').classList.remove('hidden');
  copy.querySelector('#settings').setAttribute('aria-hidden','true');
  copy.querySelectorAll('.overlay').forEach(e=>e.classList.remove('visible'));
  for(const id of ['toast','surface-note','interactionHint'])copy.querySelector('#'+id).classList.remove('show','visible');
  const blob=new Blob(['<!doctype html>\n'+copy.outerHTML],{type:'text/html;charset=utf-8'});
  const url=URL.createObjectURL(blob);a.href=url;setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
 a.click();toast('请保存稻风离线版，下载后可直接打开。');
}
function buildRain(){const count=mobileGPU?900:1600,pos=new Float32Array(count*6),seeds=new Float32Array(count*3);for(let i=0;i<count;i++){seeds[i*3]=Math.random()*70-35;seeds[i*3+1]=Math.random()*27;seeds[i*3+2]=Math.random()*70-35}const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(pos,3));const m=new T.LineBasicMaterial({color:'#dce8e4',transparent:true,opacity:.32,depthWrite:false});const obj=new T.LineSegments(geo,m);obj.frustumCulled=false;scene.add(obj);return{obj,seeds,pos}}
function buildParticles(){
 function pointMaterial(color,size,maxPixels,isFirefly=false){return new T.ShaderMaterial({
  transparent:true,depthWrite:false,depthTest:true,blending:T.NormalBlending,toneMapped:true,
  uniforms:{tint:{value:new T.Color(color)},pointSize:{value:size},maxPixels:{value:maxPixels},opacity:{value:0},clock:{value:0},pixelRatio:{value:renderer.getPixelRatio()},flow:{value:env.windVector},player:{value:env.playerPosition},isFirefly:{value:isFirefly?1:0}},
  vertexShader:`uniform float pointSize,maxPixels,pixelRatio,clock,isFirefly;uniform vec2 flow;uniform vec3 player;attribute float aLife;attribute float aPhase;varying float vAlpha;varying float vDepth;void main(){vec4 wp=modelMatrix*vec4(position,1.);if(isFirefly>.5){wp.xz+=flow*(.15+.060*sin(clock*.84+aPhase));wp.y+=.10*sin(clock*1.27+aPhase);}vec4 mv=viewMatrix*wp;vDepth=-mv.z;float safeDistance=length(wp.xz-player.xz);vAlpha=aLife*(isFirefly>.5?smoothstep(4.5,7.,safeDistance)*(.78+.22*sin(clock*.7+aPhase)):1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(pointSize*480./max(1.,-mv.z),.6,maxPixels)*pixelRatio;}`,
  fragmentShader:`uniform vec3 tint;uniform float opacity;varying float vAlpha,vDepth;void main(){vec2 p=gl_PointCoord-vec2(.5);float r2=dot(p,p);if(r2>.245||vAlpha<.002)discard;float soft=(1.-smoothstep(.015,.245,r2))*exp(-r2*7.);float a=opacity*vAlpha*soft*(1.-smoothstep(32.,85.,vDepth));if(a<.003)discard;gl_FragColor=vec4(tint,a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`
 });}
 const count=100,geo=new T.BufferGeometry(),pos=new Float32Array(count*3),life=new Float32Array(count),phase=new Float32Array(count);
 particleData=Array.from({length:count},()=>({age:10,life:1,x:0,y:-200,z:0,vx:0,vy:0,vz:0}));
 for(let i=0;i<count;i++){pos[i*3+1]=-200;phase[i]=i*.73}
 geo.setAttribute('position',new T.BufferAttribute(pos,3));geo.setAttribute('aLife',new T.BufferAttribute(life,1));geo.setAttribute('aPhase',new T.BufferAttribute(phase,1));
 particles=new T.Points(geo,pointMaterial('#b9ae8e',.20,6));particles.frustumCulled=false;particles.name='Soft circular tyre dust';scene.add(particles);
 const n=180,fg=new T.BufferGeometry(),fp=new Float32Array(n*3),fl=new Float32Array(n).fill(1),ph=new Float32Array(n);
 for(let i=0;i<n;i++){const p=world.pathSamples[(i*43+107)%world.pathSamples.length],angle=i*2.399,offset=4.5+(i%7)*1.1;const x=p.x+Math.cos(angle)*offset,z=p.z+Math.sin(angle)*offset;fp[i*3]=x;fp[i*3+1]=world.sampleGround(x,z).height+.50+(i%5)*.17;fp[i*3+2]=z;ph[i]=i*1.717}
 fg.setAttribute('position',new T.BufferAttribute(fp,3));fg.setAttribute('aLife',new T.BufferAttribute(fl,1));fg.setAttribute('aPhase',new T.BufferAttribute(ph,1));
 fireflies=new T.Points(fg,pointMaterial('#b7cf6f',.043,3.1,true));fireflies.name='Distant small summer fireflies';scene.add(fireflies);
}
function buildBirds(){const mat=new T.MeshBasicMaterial({color:'#39453c',side:T.DoubleSide});for(let i=0;i<8;i++){const group=new T.Group(),verts=new Float32Array([0,0,0,-.75,.06,-.15,-.4,0,.12,0,0,0,.75,.06,-.15,.4,0,.12]);const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(verts,3));geo.computeVertexNormals();const mesh=new T.Mesh(geo,mat);group.add(mesh);scene.add(group);birds.push({group,mesh,angle:i*.24,seed:i})}}
function makeMarkers(){world.landmarks.forEach((p,i)=>{const g=new T.Group();const m=new T.MeshBasicMaterial({color:visited.includes(i)?'#9eb974':'#eed58e',transparent:true,opacity:.82,depthWrite:false});const ring=new T.Mesh(new T.TorusGeometry(.67,.035,6,48),m);ring.rotation.x=Math.PI/2;g.add(ring);const inner=new T.Mesh(new T.CylinderGeometry(.06,.06,.35,8),m);inner.position.y=.25;g.add(inner);g.position.set(p.x,world.sampleGround(p.x,p.z).height+.09,p.z);scene.add(g);markers.push({group:g,mat:m,index:i})})}
function drawMap(){
 if(!world)return;const c=mapCtx,W=c.canvas.width,H=c.canvas.height;c.clearRect(0,0,W,H);let minx=Infinity,maxx=-Infinity,minz=Infinity,maxz=-Infinity;
 for(const p of world.pathSamples){minx=Math.min(minx,p.x);maxx=Math.max(maxx,p.x);minz=Math.min(minz,p.z);maxz=Math.max(maxz,p.z)}
 const scale=Math.min((W-45)/(maxx-minx),(H-36)/(maxz-minz)),mx=(minx+maxx)/2,mz=(minz+maxz)/2,X=x=>W/2-(x-mx)*scale,Y=z=>H/2-(z-mz)*scale,night=env.night>.6;
 const fieldColors={seedling:'#8da6a05e',rice:'#91a36e44',golden:'#c5ad635e',cosmos:'#c38b9d88',sunflower:'#dbb84c88',vegetable:'#789c685e'};
 for(const f of world.fields||[]){c.fillStyle=fieldColors[f.crop]||'#91a36e44';c.fillRect(X(f.x+f.w/2),Y(f.z+f.d/2),f.w*scale,f.d*scale)}
 c.strokeStyle=night?'#74826855':'#a8b68a33';c.lineWidth=1;for(let j=-150;j<=150;j+=30){c.beginPath();c.moveTo(8,Y(j));c.lineTo(W-8,Y(j));c.stroke();c.beginPath();c.moveTo(X(j),10);c.lineTo(X(j),H-10);c.stroke()}
 c.lineJoin='round';c.lineCap='round';c.beginPath();world.pathSamples.forEach((p,i)=>i?c.lineTo(X(p.x),Y(p.z)):c.moveTo(X(p.x),Y(p.z)));c.closePath();c.strokeStyle=night?'#d6d3ad77':'#fefdf3';c.lineWidth=10;c.stroke();c.strokeStyle=night?'#8eaa66':'#98aa77';c.lineWidth=3;c.stroke();
 world.landmarks.forEach((p,i)=>{c.beginPath();c.arc(X(p.x),Y(p.z),6,0,Math.PI*2);c.fillStyle=visited.includes(i)?'#678d53':'#d7ae66';c.fill();c.strokeStyle=night?'#2b4033':'#f9f7e8';c.lineWidth=2;c.stroke()});
 for(const h of world.houses||[]){const x=X(h.door.x),y=Y(h.door.z);c.fillStyle=night?'#e2c899':'#705b41';c.strokeStyle=night?'#253d34':'#f9f7e8';c.lineWidth=2.5;c.beginPath();c.moveTo(x-7,y);c.lineTo(x,y-6);c.lineTo(x+7,y);c.lineTo(x+5,y);c.lineTo(x+5,y+7);c.lineTo(x-5,y+7);c.lineTo(x-5,y);c.closePath();c.stroke();c.fill();c.font='11px sans-serif';c.textAlign='center';c.fillText('家',x,y+19)}
 if(play.mode==='walk'){const b=play.bikePark,x=X(b.x),y=Y(b.z);c.strokeStyle=night?'#d5e7dc':'#44635b';c.fillStyle=night?'#173e37':'#f6f5e9';c.lineWidth=1.6;c.beginPath();c.arc(x,y,6,0,Math.PI*2);c.fill();c.stroke();c.fillStyle=night?'#ecf4e4':'#44635b';c.font='9px sans-serif';c.textAlign='center';c.fillText('车',x,y+3)}
 const s=activeActor();c.save();c.translate(X(s.x),Y(s.z));c.rotate(-s.heading);c.beginPath();c.moveTo(0,-9);c.lineTo(6,6);c.lineTo(0,3);c.lineTo(-6,6);c.closePath();c.fillStyle=night?'#eff2dc':'#355a43';c.fill();c.strokeStyle=night?'#344e3a':'#fcfbec';c.lineWidth=2;c.stroke();c.restore();
}
function visitLandmarks(){if(!started||finished)return;const s=activeActor();world.landmarks.forEach((p,i)=>{if(!visited.includes(i)&&Math.hypot(s.x-p.x,s.z-p.z)<11){visited.push(i);markers[i].mat.color.set('#9eb974');toast(p.description||'把这一刻的风景，留在旅途里。','收到了明信片 · '+p.name);persist();if(visited.length>=world.landmarks.length){finished=true;setTimeout(()=>{if(!started)return;$('finishText').textContent='五张明信片，'+((baselineDistance+physics.state.distance)/1000).toFixed(2)+' 公里的乡间风景。路还在这里，你可以继续慢慢骑。';$('finishOverlay').classList.add('visible');paused=true;syncAudioGate();clearInputs()},2100)}}})}
// Replacing a button label on every HUD tick can cancel a touch on WebKit.
function setLabel(id,text){const node=$(id);if(node.textContent!==text)node.textContent=text;}
function updateUI(){
 const s=activeActor(),walking=play.mode==='walk',compact=compactUI();
 document.body.classList.toggle('compact',compact);$('speed').textContent=(Math.abs(s.speed||0)*(walking?1:3.6)).toFixed(1);$('speedUnit').textContent=walking?'m/s':'km/h';
 const indoor=world.houses?.find(h=>h.id===s.indoorId);$('surface').textContent=indoor?indoor.name:walking?(s.sprinting&&s.speed>1.8?'阳菜子 · 跑步':'阳菜子 · 散步'):surfaces[s.surface]||'田野';
 $('grade').textContent=walking?(indoor?'屋里坐坐':'听听田野的声音'):(((s.grade||0)*100>=0?'+':'')+Math.round((s.grade||0)*100)+'% 坡度');
 $('staminaFill').style.width=(s.stamina*100)+'%';totalDistance=baselineDistance+physics.state.distance;$('distance').textContent=(totalDistance/1000).toFixed(2)+' km';
 $('stampCount').textContent=visited.length+' / '+world.landmarks.length;[...$('pips').children].forEach((p,i)=>p.classList.toggle('done',visited.includes(i)));
 let next=null,d=1e10;world.landmarks.forEach((p,i)=>{const dd=Math.hypot(s.x-p.x,s.z-p.z);if(!visited.includes(i)&&dd<d){d=dd;next=p}});
 if(indoor){$('nextPlace').textContent=indoor.name;$('nextDistance').textContent=compact?'走近物件，轻触互动':'茶、旧相册和窗外的风 · 靠近物件按 E'}
 else if(next){$('nextPlace').textContent=next.name;$('nextDistance').textContent='距这里约 '+Math.round(d)+' 米 · 停下来，也有好风景'}
 else{$('nextPlace').textContent='慢慢走，慢慢发现。';$('nextDistance').textContent='去老屋坐坐，或者沿花田散步。'}
 const bikeDistance=Math.hypot(s.x-play.bikePark.x,s.z-play.bikePark.z);$('mapfooter').textContent=walking?'自行车在 '+Math.round(bikeDistance)+' m 外':next?'下一处风景，'+Math.round(d)+' m':'好风景，不止这五处';
 let note='';if(!walking){if(s.slip>.22&&s.speed>2)note='轮胎正在打滑 · 松开加速，缓缓回正';else if(s.surface==='water')note=compact?'水田阻力大，可从设置回到小路':'浅水田阻力较大 · 按 R 可回到小路';else if(s.surface==='mud'||s.surface==='grass')note=compact?'草地泥泞，停稳后可下车':'草地与泥地更费力 · 可以停车后按 F 下车';else if(s.stamina<.15)note='松一松脚踏，让体力恢复'}
 $('surface-note').textContent=note;$('surface-note').classList.toggle('visible',!!note&&started&&cameraMode!==3);
 const direction=blowingToward[(Math.round(env.windDirection*4/Math.PI)%8+8)%8];
 setLabel('windlabel',env.wind<.05?'静风':'吹向'+direction+' · '+env.wind.toFixed(1)+' m/s');
 $('windTurn').disabled=windOverride===0;
 const action=gameTime<gestureUntil?gesture:'',posing=action==='greet'||action==='hair';
 $('modeBadge').textContent=posing?(action==='greet'?'挥手问好':'整理刘海'):walking?(s.sprinting&&s.speed>1.8?'跑步中':'散步中'):'骑行中';$('memoryCount').textContent=play.progress.collected;
 $('cameraLabel').textContent=gestureView?'近景 · 拖动可环顾':indoor?'老屋全景 · WASD 散步':['跟随镜头','风景镜头','侧拍镜头','人物特写'][cameraMode]+' · 拖动可环顾';
 setLabel('mountBtn',compact?(walking?'上车':Math.abs(s.speed)>.6?'停稳下车':'下车'):walking?'F · 回到车上':Math.abs(s.speed)>.6?'F · 停稳后下车':'F · 下车走走');
 const busy=!walking||Math.abs(s.speed||0)>.12||rider.transitioning||gameTime<gestureUntil;
 $('greetBtn').disabled=busy;$('hairBtn').disabled=busy;
 $('greetBtn').title=walking?'站定后打招呼 · G':'停稳下车后可以打招呼 · G';
 $('hairBtn').title=walking?'站定后按 J 或轻点特写里的头发':'停稳下车后可以撩发 · J';
 $('greetBtn').classList.toggle('acting',action==='greet');
 $('hairBtn').classList.toggle('acting',action==='hair');
 document.body.classList.toggle('acting',posing);
 const elapsed=gameTime-gestureStart;
 setLabel('line',action==='greet'&&elapsed>.36&&elapsed<3.45?window.HinakoGreeting.caption:'');
 const spot=walking?play.nearestInteraction():null;const ready=spot&&spot.kind!=='mount';$('interactBtn').disabled=walking&&!ready;setLabel('interactBtn',walking?(compact?'':'E · ')+(ready?(spot.actionLabel||({door:'开关木门',tea:'喝杯麦茶',album:'翻看相册',radio:'听收音机',waterflowers:'给花浇水',pump:'压一压水泵',skipstone:'打水漂',windchime:'听听风铃',rest:'歇一会儿',rice:'闻闻稻香'})[spot.kind]||'互动'):compact?'互动':'看看四周'):compact?'车铃':'E · 车铃');
 $('interactionHint').classList.toggle('visible',!!spot&&!posing&&started&&!memoryOpen&&!paused&&(cameraMode!==3||spot.kind!=='mount'));$('hintKey').textContent=spot?.kind==='mount'?'F':'E';$('hintTitle').textContent=spot?.title||'';$('hintText').textContent=compact?(spot?.kind==='door'?'轻触开关木门，沿台阶走进老屋':spot?.kind==='mount'?'轻触上车，继续骑行':'靠近后轻触互动'):spot?.kind==='door'?(world.houses.find(h=>h.id===spot.houseId)?.door.open?'木门开着 · 走进去看看，或按 E 关门':'按 E 推开木门，再沿门前台阶走进去'):spot?.prompt||'';
 setLabel('touchGas',held.sprint?(walking?'跑步':'加速'):walking?'前进':'踩踏');setLabel('touchBrake',walking?'后退':'刹车');document.body.classList.toggle('walking',walking);document.body.classList.toggle('indoors',!!indoor);
 updateClock();if(started&&!clean)drawMap();visitLandmarks();document.body.dataset.ready='true';document.body.dataset.playing=String(started);document.body.dataset.mode=play.mode;document.body.dataset.speed=String(s.speed||0);document.body.dataset.distance=physics.state.distance.toFixed(1);document.body.dataset.weather=weather;document.body.dataset.time=clockHours.toFixed(2);document.body.dataset.memories=String(play.progress.collected);
}
function advanceWeather(dt){
 const w=weatherSettings[weather],blend=1-Math.exp(-dt*weatherBlendRate);
 wetness=lerp(wetness,w.wet,blend);cloudCover=lerp(cloudCover,w.cloud,blend);fogLevel=lerp(fogLevel,w.fog,blend);env.wetness=wetness;
 // Advect with the integral of velocity. Recomputing a phase from absolute
 // time times current velocity makes the field jump at every change of wind.
 const t=gameTime;
 env.windBase=lerp(env.windBase,windOverride??w.wind,windOverride===null?blend:1-Math.exp(-dt*2.35));
 if(windOverride===0&&env.windBase<.012)env.windBase=0;
 const squall=smooth(.12,.94,Math.sin(.74*t-.95)+.36*Math.sin(1.91*t+.4));
 env.windGust=.89+.115*Math.sin(.87*t)+.065*Math.sin(2.24*t)+.43*squall;
 env.wind=env.windBase*env.windGust;
 const delta=windBearing+.16*Math.sin(.24*t)+.055*Math.sin(.65*t)-env.windDirection;
 env.windDirection+=Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-dt*1.9));
 env.windVector.set(Math.sin(env.windDirection),Math.cos(env.windDirection)).multiplyScalar(env.wind);
 env.windTravel.addScaledVector(env.windVector,dt);
}
function updateEnvironment(dt){
 summer.update(clockHours,gameTime,dt,cloudCover,fogLevel);
 const day=env.daylight;
 // Reuse one directional light for soft sky bounce and the portrait reflector.
 // Follow the active camera with a slight offset; never flatten the sunlit side.
 const portrait=started&&(cameraMode===3||!!gestureView)&&!activeActor().indoorId;
 portraitLight=lerp(portraitLight,portrait?1:!started?.55:0,1-Math.exp(-dt*5));
 fillLight.color.set('#fff2e5').lerp(new T.Color('#becce2'),env.night);
 fillLight.intensity=.08+day*.19+portraitLight*(.28+day*1.25);
 // Keep the sky fill broad and the key offset so the planes of the face
 // read in shadow. summer.update resets both intensities before this mix.
 ambient.intensity*=1-portraitLight*.21;
 scene.environmentIntensity*=1-portraitLight*.19;
 if(lens){
  const w=renderer.domElement.width,h=renderer.domElement.height;
  lens.invSize.value.set(1/w,1/h);
  lens.focus.value=portrait?camera.position.distanceTo(rider.getHeadPosition(avatarHeadTarget)):0;
  lens.aperture.value=portrait&&quality!=='low'?Math.min(12,h*.009)*(quality==='high'?1:.68)*portraitLight:0;
  lens.softLight.value=quality==='high'?(.072+.075*env.warmth)*(1-wetness):0;
  const viewSun=tempV.copy(env.sunDirection).applyQuaternion(inverseView.copy(camera.quaternion).invert());
  const height=2*Math.tan(camera.fov*Math.PI/360)*Math.max(.001,-viewSun.z);
  const x=.5+viewSun.x/(height*camera.aspect)-camera.filmOffset/camera.getFilmWidth()/height;
  const y=.5+viewSun.y/height;
  const edge=Math.max(Math.abs(x-.5),Math.abs(y-.5));
  const rays=quality==='high'&&!portrait&&!activeActor().indoorId&&viewSun.z<0?
    (1-smooth(.42,.68,edge))*env.warmth*(1-wetness):0;
  lens.shafts.value.set(x,y,rays);
 }
 const s=activeActor(),lightDir=env.night>.8?tempV.set(-.4,.7,-.2).normalize():tempV.copy(env.sunDirection);lightDir.y=Math.max(lightDir.y,.1);lightDir.normalize();
 const closePortrait=portrait,shadowExtent=mobileGPU?(closePortrait?1.10:9):closePortrait?2.85:22;if(sun.shadow.camera.right!==shadowExtent){Object.assign(sun.shadow.camera,{left:-shadowExtent,right:shadowExtent,top:shadowExtent,bottom:-shadowExtent});sun.shadow.camera.updateProjectionMatrix()}sun.shadow.normalBias=closePortrait?(mobileGPU?.00138:.0011):.006;
 sun.shadow.bias=closePortrait?(mobileGPU?-.000005:-.000003):-.000025;
 sun.shadow.intensity=.96-portraitLight*.19;
 sun.intensity*=1-portraitLight*.19;
 const target=closePortrait?rider.getHeadPosition(new T.Vector3()):new T.Vector3(s.x,s.y,s.z),right=new T.Vector3().crossVectors(new T.Vector3(0,1,0),lightDir).normalize(),up=new T.Vector3().crossVectors(lightDir,right).normalize(),texel=2*shadowExtent/sun.shadow.mapSize.x;
 const tx=target.dot(right),ty=target.dot(up);target.addScaledVector(right,Math.round(tx/texel)*texel-tx).addScaledVector(up,Math.round(ty/texel)*texel-ty);
 sun.position.copy(target).addScaledVector(lightDir,160);sun.target.position.copy(target);sun.target.updateMatrixWorld();fillLight.target.position.set(s.x,s.y+1,s.z);
 const reflector=right.setFromMatrixColumn(camera.matrixWorld,2).addScaledVector(up.setFromMatrixColumn(camera.matrixWorld,0),-1.07);
 reflector.y+=.73;
 fillLight.position.set(-lightDir.x,.50,-lightDir.z).lerp(reflector,portraitLight).normalize().multiplyScalar(60).add(fillLight.target.position);
 fillLight.target.updateMatrixWorld();
 headlamp.intensity=env.night*15+fogLevel*2;headlamp.visible=env.night>.2||fogLevel>.6;if(rider.headlight)rider.headlight.emissiveIntensity=.12+env.night*.4;
 document.body.classList.toggle('night',env.night>.6);rain.obj.visible=weather==='rain'&&wetness>.03&&!s.indoorId;rain.obj.material.opacity=.20*wetness;
 env.cameraPosition.copy(camera.position);camera.getWorldDirection(env.cameraDirection);
 env.halfViewAngle=Math.atan(Math.tan(camera.fov*Math.PI/360)*camera.aspect+2*Math.abs(camera.filmOffset)/camera.getFilmWidth());
 env.playerPosition.set(s.x,s.y,s.z);env.indoorId=s.indoorId||null;env.portrait=portrait;
 fireflies.material.uniforms.opacity.value=env.night*(1-wetness)*.48*(s.indoorId?0:1);fireflies.material.uniforms.clock.value=gameTime;
 fireflies.material.uniforms.pixelRatio.value=renderer.getPixelRatio();
 for(const m of markers){m.group.visible=showGuide&&started&&!s.indoorId;m.mat.opacity=visited.includes(m.index)?.22:.42}
 world.update(gameTime,dt,env);
}
function updateFX(dt){
 const s=activeActor(),wind=env.windVector;
 if(rain.obj.visible){
  const p=rain.pos,seeds=rain.seeds,trail=.85/15;
  // Drift the entire shower and angle each streak against its actual fall.
  const dx=env.windTravel.x*.64,dz=env.windTravel.y*.64;
  for(let i=0;i<seeds.length;i+=3){
   const j=i*2;
   p[j]=s.x+((seeds[i]+dx+35)%70+70)%70-35;
   p[j+1]=s.y+((seeds[i+1]-gameTime*15)%27+27)%27-2;
   p[j+2]=s.z+((seeds[i+2]+dz+35)%70+70)%70-35;
   p[j+3]=p[j]-wind.x*trail*.64;p[j+4]=p[j+1]+.85;p[j+5]=p[j+2]-wind.y*trail*.64;
  }
  rain.obj.geometry.attributes.position.needsUpdate=true;
 }
 const arr=particles.geometry.attributes.position.array,alpha=particles.geometry.attributes.aLife.array;let spawned=0;const wet=wetness>.45,u=particles.material.uniforms;
 u.tint.value.set(wet?'#b9c6ce':'#b7aa8b');u.pointSize.value=wet?.055:.18;u.opacity.value=wet?.36:.18;u.pixelRatio.value=renderer.getPixelRatio();
 for(let i=0;i<particleData.length;i++){const p=particleData[i];p.age+=dt;if(p.age>p.life&&play.mode==='ride'&&s.speed>2&&spawned<2&&Math.random()<dt*12){p.age=0;p.life=wet?.45:1.2;p.x=s.x-Math.sin(s.heading)*.68;p.z=s.z-Math.cos(s.heading)*.68;p.y=s.y+.07;p.vx=(Math.random()-.5)*.45;p.vz=(Math.random()-.5)*.45;p.vy=wet?Math.random()*.9:.15+Math.random()*.12;spawned++}
  if(p.age<=p.life){const drag=(wet?.047:.31)*p.age;p.x+=(p.vx+wind.x*drag)*dt;p.y+=p.vy*dt;p.z+=(p.vz+wind.y*drag)*dt;if(wet)p.vy-=3*dt;arr[i*3]=p.x;arr[i*3+1]=p.y;arr[i*3+2]=p.z;alpha[i]=Math.sin(Math.PI*p.age/p.life)*.8}else{arr[i*3+1]=-200;alpha[i]=0}
 }
 particles.geometry.attributes.position.needsUpdate=true;particles.geometry.attributes.aLife.needsUpdate=true;
 for(const b of birds){const a=gameTime*.023+b.angle;b.group.position.set(Math.cos(a)*120,38+Math.sin(gameTime*.2+b.seed)*2+b.seed*.7,Math.sin(a)*110);b.group.rotation.y=-a;b.group.visible=env.daylight>.25&&!s.indoorId;const attr=b.mesh.geometry.attributes.position;attr.setY(1,Math.sin(gameTime*4+b.seed)*.28);attr.setY(4,Math.sin(gameTime*4+b.seed)*.28);attr.needsUpdate=true}
}
function updateCamera(dt){
 const s=activeActor(),walking=play&&play.mode==='walk',inside=s.indoorId&&world.houses?.find(h=>h.id===s.indoorId);
 let angle=(walking?walkingViewYaw:s.heading)+orbit,dist=(walking?4.5:5.8)*zoom,height=(walking?1.72:1.84)+orbitHeight,forward=walking?.25:1.5,targetHeight=walking?1.27:1.28;
 const portrait=camera.aspect<1,shot=gestureView,close=started&&(cameraMode===3||!!shot)&&!inside;
 if(!started){angle=s.heading+Math.PI*.86;dist=(portrait?4.65:4.25)*zoom;height=portrait?1.62:2.0;forward=.05;targetHeight=portrait?.49:1.05}
 else if(shot){
  const waving=shot.kind==='greet';
  angle=s.heading+Math.PI+(waving?.075:.26)+shot.orbit;
  dist=Math.max(waving?.91:.74,(waving?.99:.76)/camera.aspect)*shot.zoom;
  forward=0;
 }
 else if(cameraMode===1){dist=(walking?7.6:8.8)*zoom;height=2.35+orbitHeight;forward=1.5;targetHeight=1.81}
 else if(cameraMode===2){angle+=Math.PI*.46;dist=4.5*zoom;height=1.57+orbitHeight;forward=.45;targetHeight=1.12}
 else if(cameraMode===3){
  // Longer portrait lens reduces the perspective exaggeration of the nose.
  // Reserve space for the hair behind the ear when orbiting a narrow screen.
  angle=s.heading+orbit+Math.PI*.958;
  const side=Math.abs(Math.sin(angle-s.heading));
  const narrow=1-smooth(.46,.84,camera.aspect);
  const arc=smooth(.12,.94,side);
  const fit=1+narrow*arc*.235*(1-smooth(.69,1.06,zoom));
  dist=(portrait?1.1:.92)*zoom*1.30*fit;
  height=1.65;forward=0;
 }
 desiredCam.set(s.x-Math.sin(angle)*dist,s.y+height,s.z-Math.cos(angle)*dist);
 camTarget.set(s.x+Math.sin(walking?walkingViewYaw:s.heading)*forward,s.y+(cameraMode===3?1.3:targetHeight),s.z+Math.cos(walking?walkingViewYaw:s.heading)*forward);
 if(close&&rider.getHeadPosition){
  rider.getHeadPosition(camTarget);
  if(shot){
   // As the player zooms in, reframe toward the eyes and mouth.
   const offset=(shot.kind==='greet'?.078:.045)*smooth(.46,.97,shot.zoom);
   camTarget.x+=Math.cos(s.heading)*offset+Math.sin(s.heading)*.045;
   camTarget.z+=Math.cos(s.heading)*.045-Math.sin(s.heading)*offset;
  }
  if(!shot){
   const yaw=angle-s.heading;
   const shift=.037*smooth(.09,.91,Math.abs(Math.sin(yaw)))*(1-smooth(.50,1.24,camera.aspect));
   camTarget.x+=Math.sin(s.heading)*shift;
   camTarget.z+=Math.cos(s.heading)*shift;
  }
  camTarget.y-=shot?.012:.004;
  const elevation=clamp(.045+(shot?shot.height:orbitHeight)*.32,-.20,1.05),horizontal=dist*Math.cos(elevation);
  desiredCam.set(camTarget.x-Math.sin(angle)*horizontal,camTarget.y+dist*Math.sin(elevation),camTarget.z-Math.cos(angle)*horizontal);
 }
 if(inside){
  const b=inside.bounds,cx=(b.minX+b.maxX)/2,cz=(b.minZ+b.maxZ)/2;
  const x=portrait?lerp(cx,s.x,.85):cx,z=portrait?lerp(cz,s.z,.68):cz;
  desiredCam.set(x+(portrait?2:4.4),inside.floorY+7.3,z-7.1);camTarget.set(x,inside.floorY+.75,z+.05);
 }
 else{const ground=world.sampleGround(desiredCam.x,desiredCam.z).height;desiredCam.y=Math.max(desiredCam.y,ground+.55)}

 if(close){
  // Follow the actor's translation exactly. Smoothing in world coordinates
  // makes a moving subject overtake the camera at speed or when zoomed in.
  // Dampen only bob and rotation, never cut a chord through the face.
  if(!trackingPortrait)portraitOffset.copy(desiredCam).sub(camTarget);
  else {
   const yaw=Math.atan2(portraitOffset.x,portraitOffset.z);
   const delta=Math.atan2(desiredCam.x-camTarget.x,desiredCam.z-camTarget.z)-yaw;
   const smoothYaw=yaw+Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-dt*12));
   const len=lerp(Math.hypot(portraitOffset.x,portraitOffset.z),Math.hypot(desiredCam.x-camTarget.x,desiredCam.z-camTarget.z),1-Math.exp(-dt*14));
   portraitOffset.set(Math.sin(smoothYaw)*len,lerp(portraitOffset.y,desiredCam.y-camTarget.y,1-Math.exp(-dt*12)),Math.cos(smoothYaw)*len);
  }
  if(trackingPortrait){
   lookAt.x+=s.x-motionOrigin.x;lookAt.z+=s.z-motionOrigin.z;lookAt.y+=s.y-motionOrigin.y;
   lookAt.lerp(camTarget,1-Math.exp(-dt*24));
  }else lookAt.copy(camTarget);
  motionOrigin.set(s.x,s.y,s.z);
  camera.position.copy(lookAt).add(portraitOffset);
 }else if(trackingPortrait){
  camera.position.copy(desiredCam);lookAt.copy(camTarget);
 }else{
  camera.position.lerp(desiredCam,1-Math.exp(-dt*(started?5:1.6)));lookAt.lerp(camTarget,1-Math.exp(-dt*6));
 }
 trackingPortrait=close;
 camera.lookAt(lookAt);
 const targetFov=inside?48:!started?44:close?(shot?34:26.48):cameraMode===1?53:49;
 camera.fov=lerp(camera.fov,targetFov+(!walking&&started&&cameraMode!==3?Math.min(s.speed*.5,4):0),1-Math.exp(-dt*3));camera.filmOffset=started||portrait?0:-5.2;camera.updateProjectionMatrix();sky.position.copy(camera.position);
 if(!drag&&started&&!walking)orbit*=Math.exp(-dt*.10);
}
function frame(now){
 if(stopped)return;
 requestAnimationFrame(frame);
 if(document.hidden||contextLost){accumulator=0;return;}
 const raw=Math.max(0,(now-lastFrame)/1000),dt=Math.min(raw||1/60,.08);
 // Keep the last frame behind a paused overlay. Render once after resize/restore.
 if((paused||memoryOpen)&&!redraw){lastFrame=now;return;}
 if(!started&&mobileGPU&&!redraw&&raw<1/30-.001)return;
 lastFrame=now;frameCount++;updateAdaptiveResolution(raw);
 if(!paused&&!memoryOpen){gameTime+=dt;if(started&&autoTime)clockHours=(clockHours+dt/180)%24;
  if(started&&autoWeather){weatherElapsed+=dt;if(weatherElapsed>240){const a=['clear','cloudy','rain','fog'];setWeather(a[(a.indexOf(weather)+1)%a.length],false)}}
  advanceWeather(dt);
  const blocked=settings||memoryOpen,forward=blocked?0:clamp(touch.throttle+(keys.has('KeyW')||keys.has('ArrowUp')?1:0)-(touch.brake||keys.has('KeyS')||keys.has('ArrowDown')?1:0),-1,1),right=blocked?0:clamp(touch.steer+(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0),-1,1),sprint=!!held.sprint||keys.has('ShiftLeft')||keys.has('ShiftRight');
  const input={throttle:blocked?0:Math.max(touch.throttle,keys.has('KeyW')||keys.has('ArrowUp')?1:0),brake:blocked?1:Math.max(touch.brake,keys.has('KeyS')||keys.has('ArrowDown')||keys.has('Space')?1:0),steer:right,sprint};
  if(started){accumulator=Math.min(accumulator+dt,.1);while(accumulator>=1/120){if(play.mode==='ride')physics.step(1/120,input,env);else play.step(1/120,{forward,right,cameraYaw:(gestureView||cameraMode>=2)&&!play.actor.indoorId?walkingViewYaw:Math.atan2(lookAt.x-camera.position.x,lookAt.z-camera.position.z),sprint:!blocked&&sprint},env);accumulator-=1/120}}
  syncAvatar(dt);updateCamera(dt);updateEnvironment(dt);updateFX(dt);processGameplayEvents();if(started)updateAudio(dt);
  uiTimer+=dt;if(uiTimer>.12){updateUI();uiTimer=0}saveAt+=dt;if(saveAt>5&&started){persist();saveAt=0}
 }
 redraw=false;renderer.info.reset();if(composer)composer.render(dt);else renderer.render(scene,camera);
 if(frameCount===3){$('loading').style.opacity='0';setTimeout(()=>{if(!contextLost)$('loading').style.display='none'},650)}
}
function bind(){
 $('settings').inert=true;$('settingsBtn').classList.remove('active');setWeather(weather,false);updateSwitch('autoTime',autoTime);updateSwitch('autoWeather',autoWeather);updateSwitch('guideSwitch',showGuide);setQuality(quality,false);syncSound();
 $('startBtn').onclick=start;$('settingsBtn').onclick=()=>toggleSettings();$('weatherBadge').onclick=()=>toggleSettings();$('closeSettings').onclick=()=>toggleSettings(false);$('soundBtn').onclick=toggleSound;$('audioSwitch').onclick=toggleSound;$('cameraBtn').onclick=cycleCamera;$('resetBtn').onclick=reset;$('downloadBtn').onclick=downloadGame;
 $('pauseBtn').onclick=()=>setPause(true);$('resumeBtn').onclick=()=>setPause(false);$('pauseSettings').onclick=()=>{setPause(false);toggleSettings(true)};$('mountBtn').onclick=toggleMount;$('interactBtn').onclick=doInteract;$('greetBtn').onclick=greet;$('hairBtn').onclick=brushHair;$('bookBtn').onclick=()=>openMemoryBook();$('closeMemory').onclick=closeMemoryBook;
 $('autoWeather').onclick=()=>{autoWeather=!autoWeather;updateSwitch('autoWeather',autoWeather)};$('autoTime').onclick=()=>{autoTime=!autoTime;updateSwitch('autoTime',autoTime)};$('guideSwitch').onclick=()=>{showGuide=!showGuide;updateSwitch('guideSwitch',showGuide)};
 $('windChoices').onclick=e=>{
  const b=e.target.closest('[data-wind]');if(!b)return;
  windOverride=b.dataset.wind==='auto'?null:Number(b.dataset.wind);
  for(const item of $('windChoices').children){
   item.classList.toggle('active',item===b);item.setAttribute('aria-pressed',String(item===b));
  }
  updateUI();
 };
 $('windTurn').onclick=()=>{windBearing=(windBearing+Math.PI/2)%(Math.PI*2);};
 $('weatherChoices').onclick=e=>{const b=e.target.closest('[data-weather]');if(b)setWeather(b.dataset.weather)};$('qualityChoices').onclick=e=>{const b=e.target.closest('[data-quality]');if(b)setQuality(b.dataset.quality)};$('timeSlider').oninput=e=>setTime(e.target.value);document.querySelectorAll('[data-time]').forEach(b=>b.onclick=()=>setTime(b.dataset.time));
 $('finishContinue').onclick=()=>{$('finishOverlay').classList.remove('visible');paused=false;syncAudioGate();resumeAudio();resetPerformanceWindow();lastFrame=performance.now();};$('newJourney').onclick=()=>{visited=[];finished=false;$('finishOverlay').classList.remove('visible');paused=false;syncAudioGate();resumeAudio();resetPerformanceWindow();lastFrame=performance.now();markers.forEach(m=>m.mat.color.set('#eed58e'));persist();toast('五处风景，等你重新发现。')};
 window.addEventListener('keydown',e=>{
  if(e.target instanceof HTMLInputElement)return;if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','KeyF','KeyE','KeyB','KeyG','KeyJ'].includes(e.code))e.preventDefault();
  if(memoryOpen&&!['Escape','KeyP','KeyB'].includes(e.code))return;
  if(e.repeat){if(!memoryOpen)keys.add(e.code);return}
  if(e.code==='Escape'){if(memoryOpen)closeMemoryBook();else if(settings)toggleSettings(false);else setPause(!paused)}
  else if(e.code==='KeyP'){if(memoryOpen)closeMemoryBook();else setPause(!paused)}
  else if(e.code==='Enter'&&!started)start();else if(e.code==='KeyC')cycleCamera();else if(e.code==='KeyR')reset();else if(e.code==='KeyF')toggleMount();else if(e.code==='KeyE')doInteract();else if(e.code==='KeyG')greet();else if(e.code==='KeyJ')brushHair();
  else if(e.code==='KeyB'){if(memoryOpen)closeMemoryBook();else if(started)openMemoryBook()}
  else if(e.code==='KeyT')setTime((clockHours+3)%24);else if(e.code==='KeyV'){const a=Object.keys(weatherNames);setWeather(a[(a.indexOf(weather)+1)%a.length])}
  else if(e.code==='KeyH'){clean=!clean;document.body.classList.toggle('clean',clean)}keys.add(e.code);
 });
 window.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',()=>{pageFocused=false;clearInputs();if(started&&!paused&&!memoryOpen)setPause(true);syncAudioGate();resetPerformanceWindow();});window.addEventListener('focus',()=>{pageFocused=true;syncAudioGate();resetPerformanceWindow();lastFrame=performance.now();});document.addEventListener('visibilitychange',()=>{if(document.hidden){clearInputs();if(started&&!memoryOpen)setPause(true);persist();}syncAudioGate();resetPerformanceWindow();accumulator=0;lastFrame=performance.now();});
 window.addEventListener('resize',()=>{clearInputs();adaptive.scale=Math.max(minimumRenderScale(),adaptive.scale);applyRenderResolution();camera.aspect=Math.max(1,innerWidth)/Math.max(1,innerHeight);
 if(!started)updateCamera(3);
 camera.updateProjectionMatrix();resetPerformanceWindow();updateUI();});
 const canvas=renderer.domElement;
 function blocked(){return memoryOpen||paused||settings||contextLost||!started;}
 function scaleView(factor,offset=0){
  if(gestureView)gestureView.zoom=clamp(gestureView.zoom*factor+offset,gestureView.kind==='hair'?.54:.45,2.1);
  else zoom=clamp(zoom*factor+offset,.65,2.1);
 }
 function updateDrag(){
  const [a,b]=cameraTouches.values();
  drag=a?{x:a.x,y:a.y,pinch:b?Math.hypot(a.x-b.x,a.y-b.y):0}:null;
 }
 canvas.addEventListener('pointerdown',e=>{
  if(blocked()||cameraTouches.size>=2)return;
  canvasTap=cameraTouches.size===0&&e.button===0?{x:e.clientX,y:e.clientY,t:e.timeStamp}:null;
  cameraTouches.set(e.pointerId,{x:e.clientX,y:e.clientY});canvas.setPointerCapture(e.pointerId);updateDrag();
 });
 canvas.addEventListener('pointermove',e=>{
  if(!drag||!cameraTouches.has(e.pointerId))return;
  if(canvasTap&&Math.hypot(e.clientX-canvasTap.x,e.clientY-canvasTap.y)>7)canvasTap=null;
  const prev=drag;
  cameraTouches.set(e.pointerId,{x:e.clientX,y:e.clientY});updateDrag();
  if(cameraTouches.size===2){
   if(prev.pinch>4&&drag.pinch>4)scaleView(prev.pinch/drag.pinch);
  }else if(gestureView){
   gestureView.orbit-=(drag.x-prev.x)*.006;
   gestureView.height=clamp(gestureView.height+(drag.y-prev.y)*.012,-.7,4);
  }else{
   orbit-=(drag.x-prev.x)*.006;
   orbitHeight=clamp(orbitHeight+(drag.y-prev.y)*.012,-.7,4);
  }
 });
 const endDrag=e=>{
  if(!cameraTouches.delete(e.pointerId))return;
  updateDrag();const tap=canvasTap;canvasTap=null;
  if(tap&&!blocked()&&e.type==='pointerup'&&e.timeStamp-tap.t<420&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)<7)pickHair(e.clientX,e.clientY);
 };
 for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,endDrag);
 canvas.addEventListener('wheel',e=>{if(blocked())return;e.preventDefault();scaleView(1,e.deltaY*.0007)},{passive:false});
 function recompute(){
  touch.steer=(held.right?1:0)-(held.left?1:0);touch.throttle=held.gas?1:0;touch.brake=held.brake?1:0;
  $('touchGas').classList.toggle('sprint',!!held.sprint);
 }
 for(const[id,key]of[['touchLeft','left'],['touchRight','right'],['touchGas','gas'],['touchBrake','brake']]){
  const b=$(id);
  b.addEventListener('pointerdown',e=>{
   e.preventDefault();if(blocked()||held[key])return;
   b.setPointerCapture(e.pointerId);held[key]={id:e.pointerId,y:e.clientY};b.classList.add('held');recompute();
  });
  if(key==='gas')b.addEventListener('pointermove',e=>{
   if(held.gas?.id!==e.pointerId)return;
   held.sprint=held.gas.y-e.clientY>(held.sprint?18:30);recompute();
  });
  const up=e=>{
   if(held[key]?.id!==e.pointerId)return;
   delete held[key];if(key==='gas')delete held.sprint;
   b.classList.remove('held');recompute();
  };
  for(const event of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(event,up);
 }
 window.addEventListener('pagehide',()=>{pageFocused=false;clearInputs();syncAudioGate();persist();});
 window.addEventListener('pageshow',()=>{pageFocused=true;redraw=true;syncAudioGate();lastFrame=performance.now();});
}
async function loadModelAssets(){
 const dataNode=$('ricewind-assets');
 if(!dataNode)throw new Error('资源清单缺失，请重新获取稻风。');
 const pack=JSON.parse(dataNode.textContent),loader=new T.TextureLoader(),assets={};
 const entries=Object.entries(pack.textures),maps=pack.embedded||(mobileGPU?pack.mobile:pack.desktop);
 const {GLTFLoader,gunzipSync}=window.RICEWIND_LOADERS;
 if(!maps||!GLTFLoader||!gunzipSync)throw new Error('角色加载器未准备好，请刷新页面。');
 const names=['rig','head','hair','oral'];
 let loaded=0;
 function progress(){
  $('loadDetail').textContent='展开田野与角色 · '+(++loaded)+' / '+(entries.length+names.length);
 }
 function fromBase64(value){
  if(Uint8Array.fromBase64)return Uint8Array.fromBase64(value);
  const raw=atob(value),bytes=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
  return bytes;
 }
 async function model(name){
  try {
   let bytes;
   if(pack.embedded)bytes=fromBase64(maps[name]);
   else {
    const response=await fetch(maps[name]);
    if(!response.ok)throw Error('HTTP '+response.status);
    bytes=new Uint8Array(await response.arrayBuffer());
   }
   const raw=gunzipSync(bytes);
   if(raw.byteLength<28||raw[0]!==103||raw[1]!==108||new DataView(raw.buffer,raw.byteOffset).getUint32(8,true)!==raw.length)throw Error('模型数据不完整');
   const buffer=raw.byteOffset||raw.length!==raw.buffer.byteLength?raw.slice().buffer:raw.buffer;
   const result=await new GLTFLoader().parseAsync(buffer,'');
   progress();return result;
  }catch(error){
   throw new Error('阳菜子的'+({rig:'动作',head:'头部',hair:'发型',oral:'口腔'}[name])+'加载失败，请重试。'+error.message);
  }
 }
 const resources=await Promise.all([...names.map(model),...entries.map(async([key,url])=>{
  const map=await loader.loadAsync(url);
  map.name='Ricewind '+key;map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=Math.min(mobileGPU?2:8,renderer.capabilities.getMaxAnisotropy());
  assets[key]=map;progress();
 })]);
 assets.navy=assets.fabric.clone();assets.navy.needsUpdate=true;assets.canvas=assets.fabric.clone();assets.canvas.needsUpdate=true;
 const [rig,head,hair,oral]=resources;
 const clips=name=>({animations:rig.animations.filter(c=>c.name===name||c.name.startsWith(name+'_'))});
 assets.meshy={rig,head,hair,oral,walk:clips('walk'),run:clips('run'),idle:clips('idle')};
 assets.ricewindPackage={version:pack.version,profile:pack.embedded?'offline':mobileGPU?'mobile':'desktop',textures:entries.length};
 if(!assets.meshy.walk.animations.length||!assets.meshy.idle.animations.length)throw new Error('角色动作未完整载入，请重新打开稻风。');
 $('loadDetail').textContent='阳菜子准备好了，正在展开田野…';
 await new Promise(resolve=>requestAnimationFrame(resolve));
 return assets;
}
function setupPostProcessing(){
 const fx=window.RICEWIND_FX;
 // Avoid float MSAA framebuffers on mobile and GPUs lacking renderable float textures.
 if(mobileGPU||!fx||!renderer.extensions.has('EXT_color_buffer_float'))return;
 const target=new T.WebGLRenderTarget(innerWidth,innerHeight,{type:T.HalfFloatType,samples:Math.min(4,renderer.capabilities.maxSamples||0)});
 composer=new fx.EffectComposer(renderer,target);composer.setPixelRatio(renderer.getPixelRatio());composer.addPass(new fx.RenderPass(scene,camera));const output=new fx.OutputPass();
 lens=window.attachPortraitLens(T,composer,output,camera);
 composer.addPass(output);
}
function buildStableReflections(){
 // A broad, low-contrast sky probe has no moving bright texels or periodic replacement.
 if(!renderer.extensions.has('EXT_color_buffer_float')&&!renderer.extensions.has('EXT_color_buffer_half_float'))return;
 const w=mobileGPU?256:512,h=w/2,data=new Float32Array(w*h*4),top=new T.Color('#9dbbcb'),horizon=new T.Color('#e0e0d0'),ground=new T.Color('#67754f'),c=new T.Color();
 for(let y=0;y<h;y++){const elevation=Math.cos(y/(h-1)*Math.PI);c.copy(elevation>=0?horizon:ground);if(elevation>=0)c.lerp(top,Math.pow(elevation,.45));else c.lerp(horizon,Math.exp(elevation*8)*.32);for(let x=0;x<w;x++){const i=(y*w+x)*4;data[i]=c.r*.72;data[i+1]=c.g*.72;data[i+2]=c.b*.72;data[i+3]=1}}
 const texture=new T.DataTexture(data,w,h,T.RGBAFormat,T.FloatType);texture.mapping=T.EquirectangularReflectionMapping;texture.colorSpace=T.LinearSRGBColorSpace;texture.minFilter=texture.magFilter=renderer.extensions.has('OES_texture_float_linear')?T.LinearFilter:T.NearestFilter;texture.needsUpdate=true;
 reflectionGenerator=new T.PMREMGenerator(renderer);reflectionTarget=reflectionGenerator.fromEquirectangular(texture);scene.environment=reflectionTarget.texture;texture.dispose();reflectionGenerator.dispose();
}
function activeActor(){return play?play.actor:physics.state}
function syncAvatar(dt){
 const mode=play.mode,s=play.actor,b=mode==='ride'?physics.state:play.bikePark;
 if(mode!==lastAvatarMode){rider.setMode(mode);if(mode==='walk')walkingViewYaw=b.heading;lastAvatarMode=mode;orbit=0;orbitHeight=0;gesture='';}
 rider.bike.position.set(b.x,b.y,b.z);rider.bike.rotation.order='YXZ';rider.bike.rotation.set(b.pitch||0,b.heading,mode==='ride'?(b.lean||0):0);
 rider.character.position.set(s.x,s.y,s.z);rider.character.rotation.order='YXZ';rider.character.rotation.set(mode==='ride'?(s.pitch||0):0,s.heading,mode==='ride'?(s.lean||0):0);
 if(gameTime>=gestureUntil||!gesture||((gesture==='greet'||gesture==='hair')&&Math.abs(s.speed||0)>.14)){
  gesture='';gestureUntil=0;gestureView=null;
 }
 const cameraDistance=camera&&rider.getHeadPosition?camera.position.distanceTo(rider.getHeadPosition(avatarHeadTarget)):1;
 let elapsed=gesture?gameTime-gestureStart:0;
 // The same clock drives the voice, face, nod, wave and captions. The game
 // clock alone can fall behind audio when the renderer caps a long frame.
 if(audioSys?.audible&&audioSys.voice){
  elapsed=audioSys.voice.sync(gesture==='greet',elapsed);
  if(gesture==='greet'){
   gestureStart=gameTime-elapsed;
   gestureUntil=gestureStart+3.8;
  }
 }
 const motionState={...s,gestureTime:elapsed,windGust:env.windGust,windDirection:env.windDirection,windSpeed:s.indoorId?env.wind*.12:env.wind,quality,cameraDistance,
   gazeTarget:started&&(cameraMode===3||!!gestureView)&&!s.indoorId?camera.position:null};
 if(mode==='ride')rider.update(motionState,dt,gameTime);else{rider.updateBike?.(b);rider.updateWalk({...motionState,getWalkGround:world.getWalkGround,gesture:gameTime<gestureUntil?gesture:''},dt,gameTime);}
}
function toggleMount(){if(!started)start();if(paused||settings||memoryOpen)return;const result=play.toggleMount();if(result.ok)clearInputs();processGameplayEvents();syncAvatar(0);updateUI();persist()}
function greet(){perform('greet')}
function brushHair(){perform('hair')}
function perform(kind){
 if(!started||paused||settings||memoryOpen)return;
 if(play.mode!=='walk'){toast('先停稳下车，再试试吧。');return;}
 if(Math.abs(play.actor.speed||0)>.12||rider.transitioning){toast('站定一下，让脚步慢下来。');return;}
 if(gameTime<gestureUntil)return;
 clearInputs();clearTimeout(toastTimer);$('toast').classList.remove('show');
 if(kind==='greet'&&audioEnabled)ensureAudio();
 gesture=kind;gestureStart=gameTime;gestureUntil=gameTime+(kind==='greet'?3.8:3.9);
 // Use a temporary shot. The player's camera, its zoom and the walking
 // controls remain unchanged. An explicit camera switch takes precedence.
 if(!play.actor.indoorId)gestureView={kind,orbit:0,height:0,zoom:1};
 updateCamera(0);syncAvatar(0);updateUI();
}
function pickHair(x,y){
 if(cameraMode!==3||play.mode!=='walk'||play.actor.indoorId||gameTime<gestureUntil||rider.transitioning||Math.abs(play.actor.speed)>.12)return;
 const head=rider.parts.headGraft;if(!head?.hairModules)return;
 // Raycast only on a completed tap. Include the face in the depth test so
 // a tap on the nose cannot hit the hair on the back of the head.
 const rect=renderer.domElement.getBoundingClientRect(),ray=new T.Raycaster();
 ray.setFromCamera({x:2*(x-rect.left)/rect.width-1,y:1-2*(y-rect.top)/rect.height},camera);
 const visible=head.meshes.filter(m=>m.visible);
 for(const m of visible)if(m.isSkinnedMesh)m.computeBoundingSphere();
 const hit=ray.intersectObjects(visible,false)[0];
 if(hit&&head.hairModules.meshes.includes(hit.object))brushHair();
}
function doInteract(){if(!started)start();if(paused||settings||memoryOpen)return;if(play.mode==='ride'){bell();return}clearInputs();const spot=play.nearestInteraction(),result=play.interact(spot?.id);if(result.ok&&spot?.lookAt&&play.mode==='walk'){const dx=spot.lookAt.x-play.actor.x,dz=spot.lookAt.z-play.actor.z;if(Math.hypot(dx,dz)>.05)play.actor.heading=Math.atan2(dx,dz)}processGameplayEvents();syncAvatar(0);updateUI();persist()}
function processGameplayEvents(){if(!play)return;for(const e of play.drainEvents()){
 if(e.kind==='radio')radioOn=e.active===undefined?!radioOn:!!e.active;
 if(['mode','mounted','dismounted','mount','dismount','recover','hint','enter','exit'].includes(e.type)){if(e.text)toast(e.text,e.title||'');continue;}
 if(e.kind){gestureView=null;gestureStart=gameTime;gesture=({tea:'drink',flowers:'look',flower:'look',watering:'water',waterflowers:'water',pump:'pump',stone:'throw',skipstone:'throw',bench:'rest',rest:'rest',door:'reach',windchime:'reach',album:'look'})[e.kind]||'look';gestureUntil=gameTime+2.4;}
 if(e.modal||e.kind==='album')openMemoryBook(e.memory||{title:e.title||'夏日的一页',text:e.text||''});
 else if(e.text||e.title)toast(e.text||'',e.isNewMemory?'收进夏日手帖 · '+e.title:(e.title||''));
 interactionSound(e.kind);
 }}
function interactionSound(kind){if(!audioEnabled||paused||document.hidden||!pageFocused)return;ensureAudio();if(!audioSys)return;const {ctx,master}=audioSys;const tones=kind==='windchime'?[1568,2093,2637]:kind==='pump'||kind==='water'||kind==='waterflowers'?[390,520]:kind==='stone'||kind==='skipstone'?[520,440,330]:[659,784,988];tones.forEach((f,i)=>{const o=ctx.createOscillator(),g=ctx.createGain(),t=ctx.currentTime+i*.14;o.type='sine';o.frequency.value=f;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.07,t+.015);g.gain.exponentialRampToValueAtTime(.0001,t+.8);o.connect(g);g.connect(master);releaseTone(o,g);o.start(t);o.stop(t+.85)})}
function openMemoryBook(focus){memoryOpen=true;syncAudioGate();clearInputs();$('memoryOverlay').classList.add('visible');$('memoryList').replaceChildren();const entries=play?play.memories:[];$('bookProgress').textContent=(play?play.progress.collected:0)+' / '+(play?play.progress.total:0)+' 段夏日记忆';
 if(focus){$('memoryFocus').hidden=false;$('memoryFocusTitle').textContent=focus.title;$('memoryFocusText').textContent=focus.text}else $('memoryFocus').hidden=true;
 if(!entries.length){const p=document.createElement('p');p.className='empty-memory';p.textContent='先把自行车停稳，去老屋坐坐，或者沿着花田走一会儿。小时候喜欢的小事，都可以慢慢找回来。';$('memoryList').append(p)}
 entries.forEach((entry,i)=>{const article=document.createElement('article'),num=document.createElement('small'),h=document.createElement('h3'),p=document.createElement('p');num.textContent=String(i+1).padStart(2,'0')+' / 夏日片段';h.textContent=entry.title;p.textContent=entry.text;article.append(num,h,p);$('memoryList').append(article)});
}
function closeMemoryBook(){memoryOpen=false;syncAudioGate();resumeAudio();$('memoryOverlay').classList.remove('visible');clearInputs();lastFrame=performance.now()}

function onContextLost(e){
 e.preventDefault();contextLost=true;clearInputs();
 // The old context owns these handles. Drop them now, before Three installs
 // a new context; disposing an old framebuffer after restore is invalid.
 if(scene)scene.environment=null;
 if(sun)sun.shadow.map=null;
 reflectionTarget=reflectionGenerator=composer=lens=null;
 if(play)persist();
 if(started&&!memoryOpen)setPause(true);
 syncAudioGate();
 $('loading').style.display='flex';$('loading').style.opacity='1';
 $('loadDetail').textContent='正在恢复画面…';
 clearTimeout(restoreTimer);
 restoreTimer=setTimeout(()=>{
  if(contextLost){$('fatalDetail').textContent='图形资源暂时不足，请关闭其他占用较多内存的页面后重试。';$('fatal').style.display='flex';}
 },10000);
}
function onContextRestored(){
 clearTimeout(restoreTimer);contextLost=false;redraw=true;
 if(stopped)return;
 $('fatal').style.display='none';
 if(!scene||!sun||!play||!rider)return; // The loader is still running.
 try{
  // Three recreates GPU objects; the generated sky probe has to be baked again.
  buildStableReflections();
  setQuality('low',false);resetPerformanceWindow();lastFrame=performance.now();
  $('loading').style.display='none';toast('画面已恢复，已切到轻盈画质。');
 }catch(e){fatal(e);}
}
async function init(){try{
 renderer=new T.WebGLRenderer({antialias:!entryDevice,alpha:false,powerPreference:mobileGPU?'default':'high-performance'});applyRenderResolution();renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.AgXToneMapping;renderer.toneMappingExposure=1.02;renderer.info.autoReset=false;
 renderer.shadowMap.enabled=quality!=='low';renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.domElement.setAttribute('aria-label','阳菜子的三维乡间世界，可拖动环顾');$('scene').append(renderer.domElement);
 renderer.domElement.addEventListener('webglcontextlost',onContextLost);
 renderer.domElement.addEventListener('webglcontextrestored',onContextRestored);
 [modelAssets]=await Promise.all([loadModelAssets(),window.HinakoRig.ready]);
 if(contextLost)await new Promise(resolve=>renderer.domElement.addEventListener('webglcontextrestored',resolve,{once:true}));
 scene=new T.Scene();scene.fog=new T.FogExp2('#dbe0ce',.00067);camera=new T.PerspectiveCamera(49,innerWidth/innerHeight,.06,1500);
 ambient=new T.HemisphereLight('#d8e8ef','#7c8963',.95);scene.add(ambient);sun=new T.DirectionalLight('#fff0db',2.3);sun.castShadow=true;sun.shadow.mapSize.set(mobileGPU?768:4096,mobileGPU?768:4096);
 Object.assign(sun.shadow.camera,{left:-22,right:22,top:22,bottom:-22,near:1,far:390});sun.shadow.camera.updateProjectionMatrix();sun.shadow.bias=-.000025;sun.shadow.normalBias=.006;sun.shadow.radius=2;
 fillLight=new T.DirectionalLight('#d0e3ee',.2);scene.add(sun,sun.target,fillLight,fillLight.target);
 world=window.createWorld(T,modelAssets,{mobile:mobileGPU});scene.add(world.group);physics=new window.BicyclePhysics(world);play=window.createCountrysideGameplay(T,world,physics);if(savedGameplay)play.restore(savedGameplay);radioOn=world.interactionSpots.filter(s=>s.kind==='radio').some(s=>play.serialize().interactionStates[s.id]);
 if(mobileGPU){
  $('loadDetail').textContent='整理车篮，准备出发…';
  await new Promise(resolve=>requestAnimationFrame(resolve));
 }
 rider=window.createRider(T,modelAssets);scene.add(rider.bike,rider.character);walkingViewYaw=physics.state.heading;
 // Drop the parsed loader scenes and their original GLB buffers. The active
 // meshes, actions and textures are retained by the world and character.
 delete modelAssets.meshy;
 $('loadDetail').textContent='点亮夏日的田野…';
 scene.traverse(o=>{if(!o.isMesh)return;for(const m of(Array.isArray(o.material)?o.material:[o.material])){if(m.alphaTest>0)m.alphaToCoverage=!entryDevice;if(m.isMeshStandardMaterial)m.envMapIntensity=Math.min(m.metalness>.4?.8:.45,m.envMapIntensity??1);}});
 headlamp=new T.SpotLight('#fff0d0',0,26,.51,.75,2);headlamp.position.set(0,.09,.448);lampTarget=new T.Object3D();lampTarget.position.set(0,-.5,14);rider.parts.steering.add(headlamp,lampTarget);headlamp.target=lampTarget;
 summer=window.createSummerLight(T,{mobile:mobileGPU,env,world,scene,renderer,sun,ambient});sky=summer.sky;rain=buildRain();buildParticles();buildBirds();makeMarkers();buildStableReflections();setupPostProcessing();
 visited=visited.filter(i=>i>=0&&i<world.landmarks.length);finished=visited.length>=world.landmarks.length;const s=activeActor();camera.position.set(s.x-3,s.y+2.1,s.z+4);lookAt.set(s.x,s.y+1.05,s.z);
 bind();advanceWeather(0);syncAvatar(0);updateCamera(3);updateEnvironment(1);updateUI();lastFrame=performance.now();requestAnimationFrame(frame);
 window.Ricewind={version:modelAssets.ricewindPackage.version,heroine:'阳菜子',age:16,getState:()=>({...activeActor(),mode:play.mode,bikePark:{...play.bikePark},weather,clockHours,visited:[...visited],memories:play.memories,progress:play.progress,fps,quality,character:'hinako-metahuman-retopology-v21',characterDiagnostics:rider.getDiagnostics?.(),face:rider.parts.face?.metrics||null,voice:audioSys?.voice?.metrics||null,soundscape:audioSys?.soundscape?.metrics||null,vegetation:world.getVegetationDiagnostics?.(),landscape:world.getLandscapeDiagnostics?.(),embeddedTextures:modelAssets.ricewindPackage.textures,assetProfile:modelAssets.ricewindPackage.profile,atmosphere:{warmth:env.warmth,daylight:env.daylight,wind:env.wind,windBase:env.windBase,windGust:env.windGust,windDirection:env.windDirection,windVector:env.windVector.toArray(),windTravel:env.windTravel.toArray(),night:env.night,fogDensity:env.fogDensity,shafts:lens?.shafts.value.z||0,skyLight:ambient.intensity,sun:sun.intensity,exposure:renderer.toneMappingExposure,focus:env.portrait?camera.position.distanceTo(rider.getHeadPosition(avatarHeadTarget)):0},drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,render:{...renderer.info.render,mobile:mobileGPU,shadows:renderer.shadowMap.enabled,postProcessing:!!composer,paused,contextLost,cameraMode,gestureCamera:gestureView?.kind||'',zoom,geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,pixelRatio:renderer.getPixelRatio(),width:renderer.domElement.width,height:renderer.domElement.height,resolutionScale:adaptive.scale,smoothedFrameMs:adaptive.frameMs,adaptiveAdjustments:adaptive.adjustments,adaptiveReason:adaptive.lastReason},gesture:gameTime<gestureUntil?gesture:'',gestureTime:gesture?gameTime-gestureStart:0,audioAudible:!!audioSys?.audible})};
 }catch(e){fatal(e)}
}
requestAnimationFrame(init);
})();
