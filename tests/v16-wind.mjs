// WebGL regression for shared landscape wind. Run from the repository root.
// RICEWIND_VALIDATION_DIR=work/wind node tests/v16-wind.mjs
import fs from 'node:fs';
import path from 'node:path';
import {chromium} from 'playwright-core';
import {build} from 'esbuild';

const dir=path.resolve(process.env.RICEWIND_VALIDATION_DIR||'work/wind');
fs.mkdirSync(dir,{recursive:true});
const bundle=await build({stdin:{contents:'import * as T from "three";window.T=T;',resolveDir:process.cwd()},
  bundle:true,format:'iife',minify:true,write:false,target:'es2020'});
const script=[bundle.outputFiles[0].text,...['vegetation','landscape','world'].map(n=>fs.readFileSync('src/'+n+'.js','utf8'))].join('\n');
const errors=[],browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--enable-unsafe-swiftshader']});
try{
  const page=await browser.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(0,1200));}});
  await page.route('**/*',async route=>{
    const u=new URL(route.request().url());
    if(u.hostname!=='wind.invalid')return route.abort();
    if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><script src="scene.js"></script>'});
    if(u.pathname==='/scene.js')return route.fulfill({contentType:'text/javascript',body:script});
    if(u.pathname.endsWith('.webp'))return route.fulfill({contentType:'image/webp',path:path.resolve('src/assets',path.basename(u.pathname))});
    return route.abort();
  });
  await page.goto('http://wind.invalid/');
  const report=await page.evaluate(async mobile=>{
    const T=window.T,vec=(x,y,z)=>new T.Vector3(x,y,z),loader=new T.TextureLoader();
    const textures=Object.fromEntries(await Promise.all(['bark','road','wood','roof','ground','mountainPanorama'].map(async name=>{
      const m=await loader.loadAsync(name+'.webp');m.colorSpace=T.SRGBColorSpace;return [name,m];
    })));
    const world=window.createWorld(T,textures,{mobile});
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(40,1.6,.03,1500);
    const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
    renderer.setSize(704,440);renderer.shadowMap.enabled=true;
    renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;
    const sun=new T.DirectionalLight(0xfff2d7,2.1);
    sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.normalBias=.009;
    Object.assign(sun.shadow.camera,{top:11,bottom:-11,left:-11,right:11,near:.2,far:50});
    sun.shadow.camera.updateProjectionMatrix();
    scene.background=new T.Color(0xb5dbe8);
    scene.add(world.group,new T.HemisphereLight(0xf3faff,0xffdbb3,1.75),sun,sun.target);
    const chime=world.group.getObjectByName('Glass wind chime'),paper=world.group.getObjectByName('Wind chime strip');
    const checks=[],check=(name,pass,data)=>checks.push({name,pass:!!pass,data}),counts={},meshes={};
    let pools=0;
    world.group.traverse(o=>{
      if(o.isInstancedMesh&&o.name.startsWith('V8 '))pools++;
      const k=o.material?.userData.windKind;
      if(!k)return;
      counts[k]=(counts[k]||0)+1;
      if(!meshes[k]||k==='rice'&&o.geometry.attributes.position.count>meshes[k].geometry.attributes.position.count)meshes[k]=o;
    });
    check('fixed_pool_count',pools===15,pools);
    check('rigid_surfaces', ['roof','stone','wood','plaster'].every(k=>!world.materials[k].userData.windKind));
    const shader=m=>{
      const s={uniforms:{},vertexShader:'#include <begin_vertex>\n// stop\n#include <project_vertex>',fragmentShader:''};
      m.onBeforeCompile(s);return {u:s.uniforms,shape:s.vertexShader.split('<begin_vertex>')[1].split('// stop')[0]};
    };
    const shared=shader(meshes.leaves.material).u;
    for(const [k,o] of Object.entries(meshes)){
      if(k==='water'||k==='lines')continue;
      const variants=[o.material,o.customDepthMaterial,o.customDistanceMaterial].map(shader);
      check(k+'_colour_depth_distance',variants.every(v=>v.shape===variants[0].shape&&v.u.vegWind===shared.vegWind&&v.u.windTravel===shared.windTravel&&v.u.flowDir===shared.flowDir));
    }
    const waterShader=shader(meshes.water.material);
    check('water_receives_shared_force_and_travel',waterShader.u.breeze===shared.vegWind&&
      waterShader.u.waterTravel===shared.windTravel&&waterShader.u.waterDir===shared.flowDir);
    const w=meshes.branches.geometry.attributes.windWeight.array;
    check('fixed_root_and_free_branch_tips',w.includes(0)&&w.some(x=>x>=220),w.length);
    const env={wind:0,windBase:3,windGust:1.74,windDirection:0,windVector:new T.Vector2(),windTravel:new T.Vector2(),cameraPosition:camera.position,
      sunDirection:vec(-.4,.8,-.46).normalize(),horizonColor:new T.Color(0xcee6ec),daylight:1};
    let time=0;
    function blow(x,z,n=1,dt=1/60){
      env.wind=Math.hypot(x,z);env.windDirection=Math.atan2(x,z);env.windVector.set(x,z);
      for(let i=0;i<n;i++){
        env.windTravel.addScaledVector(env.windVector,dt);time+=dt;world.update(time,dt,env);
      }
    }
    function tip(){
      paper.updateWorldMatrix(true,false);
      const pos=paper.geometry.attributes.position;
      const mid=i=>vec().fromBufferAttribute(pos,i*2).lerp(vec().fromBufferAttribute(pos,i*2+1),.5).applyMatrix4(paper.matrixWorld);
      let length=0;for(let i=0;i<8;i++)length+=mid(i).distanceTo(mid(i+1));
      return {offset:mid(8).sub(chime.position).toArray(),length};
    }
    const frames={},stats=[];
    const f=world.fields.find(f=>f.crop==='rice'),water=meshes.water.position;
    const views={
      chime:[chime.position.clone().add(vec(.16,-.4,-1.04)),chime.position.clone().add(vec(0,-.37,0))],
      tree:[vec(7,4,-129),vec(7,4.45,-113.4)],
      field:[vec(f.x+1,f.h+1.27,f.z-4),vec(f.x,f.h+.83,f.z+2)],
      water:[water.clone().add(vec(4,1.05,1)),water.clone().add(vec(0,0,-5))]
    };
    const motion={};
    for(const [name,[eye,aim]] of Object.entries(views)){
      camera.position.copy(eye);camera.lookAt(aim);
      sun.target.position.copy(aim);sun.position.copy(aim).addScaledVector(env.sunDirection,19);
      world.setQuality(mobile?(name==='tree'?'medium':'low'):'high');
      for(const speed of [0,6,-6]){
        blow(speed,0,96);
        if(name==='chime')motion[speed]=tip();
        renderer.render(scene,camera);
        frames[name+'-'+(speed>0?'east':speed<0?'west':'still')]=renderer.domElement.toDataURL('image/png').split(',')[1];
        stats.push({name,speed,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles});
      }
    }
    check('chime_follows_both_directions',motion[6].offset[0]>.08&&motion[-6].offset[0]<-.08&&Math.abs(motion[0].offset[0])<.001,motion);
    check('inextensible_paper',Object.values(motion).every(p=>Math.abs(p.length-.228)<.0001));
    blow(0,5.2,105);
    check('flow_is_positive_z',tip().offset[2]>.08,tip());
    check('no_duplicate_gust',Math.abs(shared.vegWind.value-5.2)<1e-5&&env.windTravel.equals(shared.windTravel.value));
    const before=tip();blow(0,5.2,1,0);
    check('pause',JSON.stringify(before)===JSON.stringify(tip()));
    blow(0,0,180);
    check('settles_in_calm',Math.hypot(tip().offset[0],tip().offset[2])<.0015,tip());
    world.interact('grandma-house-windchime');blow(0,0,10);
    check('tap_still_rings',Math.abs(tip().offset[0])>.02,tip());
    const get=name=>world.group.getObjectByName(name);
    const steam=get('Tea steam'),pump=get('Pump stream'),can=get('Watering stream'),ring=get('Pond ripple 0');
    const anchor=ring.position.clone();
    for(const id of ['grandma-house-tea','garden-pump','garden-watering','pond-skipstone'])world.interact(id);
    blow(6,0,48);
    const closed=steam.rotation.z;
    check('watering_drift',pump.visible&&can.visible&&pump.rotation.z>0&&can.rotation.z>.55);
    check('ripples_drift_and_stretch',ring.visible&&ring.position.x>anchor.x&&ring.scale.x>ring.scale.y);
    world.setDoorOpen('grandma-house',true);blow(6,0,60);
    check('sheltered_tea_draft',Math.abs(steam.rotation.z)>5*Math.abs(closed)&&Math.abs(steam.rotation.z)<.2,
      {closed,open:steam.rotation.z});
    blow(-6,0,1);
    check('water_and_steam_reverse',pump.rotation.z<0&&can.rotation.z<.55&&steam.rotation.z>0);
    blow(0,0,80);
    check('temporary_effects_expire',!pump.visible&&!can.visible&&!ring.visible);
    const start=shared.windTravel.value.clone();
    world.update(time+=.1,.1,{windDirection:Math.PI/2,wind:2});
    check('legacy_preview_integrates_speed',Math.abs(shared.windTravel.value.x-start.x-.2)<1e-6);
    // Isolate one real instance per species. Measure the pixel centroid at
    // a fixed wave phase, including rotated and non-uniformly scaled leaves.
    renderer.setSize(320,320);renderer.setClearColor(0,0);renderer.shadowMap.enabled=false;
    const sample=new T.Scene(),probe=new T.OrthographicCamera(-1,1,1,-1,.01,100);
    const gl=renderer.getContext(),pixels=new Uint8Array(320*320*4),centroids={};
    sample.add(new T.AmbientLight(0xffffff,2));
    for(const k of ['grass','rice','flower','leaves','ferns','hydrangea','daisy','forest','cedar']){
      const o=meshes[k],mesh=new T.InstancedMesh(o.geometry,o.material,1),tr=new T.Object3D();
      tr.rotation.set(k==='leaves'?1.41:0,2.25,k==='leaves'?-.81:0);
      tr.scale.set(.92,1.04,.86);
      if(k==='hydrangea')tr.scale.set(.07,.045,.07);
      tr.updateMatrix();mesh.setMatrixAt(0,tr.matrix);
      if(k==='leaves'){
        const attr=mesh.geometry.attributes.treeFlex;
        attr.setX(0,.9);attr.needsUpdate=true;
      }
      mesh.computeBoundingSphere();const {center,radius}=mesh.boundingSphere;
      probe.position.copy(center).add(vec(0,.95,24));probe.lookAt(center);
      probe.zoom=.87/(radius+.42);probe.updateProjectionMatrix();sample.add(mesh);
      const values=[];
      for(const speed of [-6,0,1.5,6]){
        env.windTravel.set(0,0);blow(speed,0,1,0);renderer.render(sample,probe);
        gl.readPixels(0,0,320,320,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        let total=0,sx=0;
        for(let i=0;i<320*320;i++){const a=pixels[i*4+3];total+=a;sx+=a*(i%320);}
        values.push(sx/total);
      }
      centroids[k]=values;
      check(k+'_silhouette_follows_wind',values[0]<values[1]&&values[1]<values[2]&&values[2]<values[3],values);
      sample.remove(mesh);mesh.dispose();
    }
    const gpuErrors=gl.getError();
    check('no_webgl_errors',gpuErrors===gl.NO_ERROR,gpuErrors);
    const rendererName=gl.getExtension('WEBGL_debug_renderer_info');
    return {mobile,checks,counts,stats,centroids,frames,renderer:rendererName?gl.getParameter(rendererName.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER)};
  },!process.argv.includes('--desktop'));
  for(const [name,data] of Object.entries(report.frames))fs.writeFileSync(path.join(dir,name+'.png'),Buffer.from(data,'base64'));
  delete report.frames;
  report.errors=errors;report.passed=report.checks.every(c=>c.pass)&&errors.length===0;
  fs.writeFileSync(path.join(dir,'v16-wind.json'),JSON.stringify(report,null,2)+'\n');
  console.log({renderer:report.renderer,checks:report.checks.length,failed:report.checks.filter(c=>!c.pass),errors:errors.length,dir});
  if(!report.passed)process.exitCode=1;
}finally{await browser.close();}
