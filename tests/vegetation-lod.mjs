/** CPU geometry / LOD / pooling audit. Does not assert browser GPU frame rate. */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {root,THREE as T,loadImage} from './character-runtime.mjs';
for(const name of ['vegetation.js','world.js'])vm.runInThisContext(fs.readFileSync(path.join(root,'src',name),'utf8'),{filename:name});
const textures=Object.fromEntries(await Promise.all(['leaf','grass','bark','road','wood','roof','ground','forest'].map(async name=>{const t=new T.Texture(await loadImage(path.join(root,'src/assets',name+'.webp')));t.colorSpace=T.SRGBColorSpace;t.needsUpdate=true;return[name,t];})));
const report={version:6,scope:'Production world geometry, opaque leaf surfaces, shadow wind, fixed pools and distance LOD',gpuFrameRateMeasured:false,checks:[],samples:[],sourceSHA256:{}};
function check(name,passed,data){report.checks.push({name,passed:!!passed,...(data===undefined?{}:{data})});if(!passed)console.error('FAIL',name,data);}
const start=performance.now(),world=window.createWorld(T,textures);report.buildMilliseconds=performance.now()-start;
const meshes=[];world.group.traverse(o=>{if(o.name.startsWith('V6 ')&&o.isInstancedMesh)meshes.push(o);});
const geometryIDs=meshes.map(m=>m.geometry.uuid),matrixIDs=meshes.map(m=>m.instanceMatrix.array),colorIDs=meshes.map(m=>m.instanceColor.array),geoSet=new Set(meshes.map(m=>m.geometry));
check('twelve_fixed_lod_meshes',meshes.length===12,meshes.map(m=>m.name));
check('all_foliage_opaque_no_texture_cutout',meshes.every(m=>!m.material.transparent&&!m.material.map&&m.material.alphaTest===0));
check('all_templates_have_volume',meshes.every(m=>{const b=m.geometry.boundingBox,s=b.getSize(new T.Vector3());return s.x>.04&&s.y>.1&&s.z>.04;}));
check('all_geometry_finite',meshes.every(m=>Object.values(m.geometry.attributes).every(a=>Array.from(a.array).every(Number.isFinite))));
check('all_have_per_vertex_wind_anchors',meshes.every(m=>{const a=m.geometry.attributes.windWeight;return a&&Math.min(...a.array)<.17&&Math.max(...a.array)>.5;}));
const shaderString=material=>{const shader={uniforms:{},vertexShader:'#include <begin_vertex>'};material.onBeforeCompile(shader);return shader.vertexShader;};
check('shadow_and_colour_deform_identically',meshes.every(m=>shaderString(m.material)===shaderString(m.customDepthMaterial)&&shaderString(m.material)===shaderString(m.customDistanceMaterial)));
check('six_field_varieties_and_enterable_house_retained',new Set(world.fields.map(f=>f.crop)).size===6&&world.houses.length>0&&world.interactionSpots.length>=10,{fields:world.fields.length,types:[...new Set(world.fields.map(f=>f.crop))],houses:world.houses.length,interactionSpots:world.interactionSpots.length});
const channelSound=world.getSoundEnvironment(world.spawn.x,world.spawn.z,world.spawn.heading),inside=world.houses[0];const insideSound=world.getSoundEnvironment((inside.bounds.minX+inside.bounds.maxX)/2,(inside.bounds.minZ+inside.bounds.maxZ)/2);check('actual_channel_and_indoor_acoustic_environment',channelSound.waterDistance<5&&channelSound.waterKind==='canal'&&insideSound.vegetation===0,{channelSound,insideSound});

const env={cameraPosition:new T.Vector3(world.spawn.x,2,world.spawn.z),playerPosition:new T.Vector3(world.spawn.x,0,world.spawn.z),wind:2.4,night:0},measure=[];
for(const quality of ['high','medium','low']){world.setQuality(quality);const t=performance.now();world.update(1,1/60,env);measure.push(performance.now()-t);const d=world.getVegetationDiagnostics();report.samples.push({place:'spawn',quality,...d});check('pool_capacity_respected_'+quality,meshes.every(m=>m.count<=m.instanceMatrix.count&&m.count<=m.instanceColor.count));}
const high=report.samples[0],med=report.samples[1],low=report.samples[2];check('quality_reduces_visible_triangles',high.visibleTriangles>med.visibleTriangles&&med.visibleTriangles>low.visibleTriangles,{high:high.visibleTriangles,medium:med.visibleTriangles,low:low.visibleTriangles});
check('bounded_vegetation_draw_calls',report.samples.every(s=>s.drawCalls<=12));
check('high_detail_grass_near_spawn',high.kinds.grass.levels[0].instances>100&&high.kinds.leaves.levels[0].instances>100,{grass:high.kinds.grass.levels[0].instances,leaves:high.kinds.leaves.levels[0].instances});
world.setQuality('high');let time=3;
for(let step=0;step<=36;step++){const p=world.route.getPointAt(step/36);env.cameraPosition.set(p.x,2+p.y,p.z);env.playerPosition.copy(env.cameraPosition);time+=.4;const t=performance.now();world.update(time,.016,env);measure.push(performance.now()-t);const d=world.getVegetationDiagnostics();report.samples.push({place:'route '+step,quality:'high',visibleTriangles:d.visibleTriangles,shadowTriangles:d.shadowTriangles,drawCalls:d.drawCalls,grassHigh:d.kinds.grass.levels[0].instances});}
check('pool_geometry_and_buffers_reused',meshes.every((m,i)=>m.geometry.uuid===geometryIDs[i]&&m.instanceMatrix.array===matrixIDs[i]&&m.instanceColor.array===colorIDs[i]));
const before=world.getVegetationDiagnostics().rebuilds;for(let i=0;i<240;i++){time+=1/60;world.update(time,1/60,env);}check('stationary_camera_does_not_rebuild_instances',world.getVegetationDiagnostics().rebuilds===before);
env.cameraPosition.set(1000,2,1000);time+=1;world.update(time,.016,env);const far=world.getVegetationDiagnostics();check('out_of_range_all_foliage_culled',far.visibleInstances===0,far.visibleInstances);
report.peakVisibleTriangles=Math.max(...report.samples.map(s=>s.visibleTriangles));report.peakShadowTriangles=Math.max(...report.samples.map(s=>s.shadowTriangles));report.lodUpdateMilliseconds={mean:measure.reduce((a,b)=>a+b,0)/measure.length,p95:[...measure].sort((a,b)=>a-b)[Math.floor(measure.length*.95)],max:Math.max(...measure)};
check('high_route_budget_below_1600k',report.peakVisibleTriangles<1600000,report.peakVisibleTriangles);
for(const file of ['src/world.js','src/vegetation.js'])report.sourceSHA256[file]=crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex');
report.passed=report.checks.every(c=>c.passed);fs.mkdirSync(path.join(root,'validation-v6'),{recursive:true});fs.writeFileSync(path.join(root,'validation-v6/vegetation-lod.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({passed:report.passed,checks:report.checks.length,buildMilliseconds:report.buildMilliseconds,lodUpdateMilliseconds:report.lodUpdateMilliseconds,peakVisibleTriangles:report.peakVisibleTriangles,peakShadowTriangles:report.peakShadowTriangles,qualities:report.samples.slice(0,3).map(s=>({quality:s.quality,triangles:s.visibleTriangles,drawCalls:s.drawCalls}))},null,2));process.exitCode=report.passed?0:1;
