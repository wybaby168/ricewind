/* Ricewind landscape V8 — geometric vegetation, shared pools and inhabited farmland. */
window.createWorld = function(THREE, assets={}, {mobile=false}={}) {
  const group=new THREE.Group();group.name='A living countryside';
  const colliders=[],landmarks=[],footbridges=[],houses=[],walkColliders=[],interactionSpots=[],interiorLights=[],windowMaterials=[],walkSurfaces=[],batches=new Map(),lod=[];let batchDestination=batches,activeIndoorId=null,lastEnvIndoor=undefined;const interactiveProps=new Map();let seed=820171,quality=mobile?'medium':'high';
  const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;},clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),smooth=(a,b,v)=>{let t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};
  const V=(x,y,z)=>new THREE.Vector3(x,y,z),obj=new THREE.Object3D(),col=new THREE.Color(),wind={time:{value:0},strength:{value:1},travel:{value:new THREE.Vector2()},direction:{value:new THREE.Vector2(.717,.697)},horizon:{value:new THREE.Color()},day:{value:1},sun:{value:V(.3,.7,.5)},night:{value:0}};
  const makeCanvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return [c,c.getContext('2d')];};
  function texture(canvas,repeat=1){const t=new THREE.CanvasTexture(canvas);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(repeat,repeat);t.anisotropy=8;return t;}
  function noiseTexture(base,scale=1){const [c,ctx]=makeCanvas(512,512);ctx.fillStyle=base;ctx.fillRect(0,0,512,512);for(let i=0;i<46000;i++){let v=rand()>.5?255:0;ctx.fillStyle=`rgba(${v},${v},${v},${.015+rand()*.07})`;let r=.3+rand()*scale;ctx.fillRect(rand()*512,rand()*512,r,r);}return texture(c);}
  const maps={bark:assets.bark||noiseTexture('#5a5345',3),road:assets.road||noiseTexture('#686762',2),wood:assets.wood||noiseTexture('#65584a',3),roof:assets.roof||noiseTexture('#565e5f',2),ground:assets.ground||noiseTexture('#53603f',4)};
  Object.values(maps).forEach(t=>{t.anisotropy=mobile?2:8;t.colorSpace=THREE.SRGBColorSpace;});
  function tileMap(map,x,y=x){const t=map.clone();t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(x,y);t.needsUpdate=true;return t;}
  function mat(color,opts={}){return new THREE.MeshStandardMaterial({color,roughness:.92,...opts});}
  function mapped(kind,color=0xffffff,repeat=1,extra={}){const m=mat(color,{map:tileMap(maps[kind],repeat),...extra});if(!mobile||kind==='road')m.bumpMap=m.map;m.bumpScale=kind==='bark'?.045:kind==='road'?.022:kind==='wood'?.018:.026;if(assets[kind+'Normal'])m.normalMap=assets[kind+'Normal'];if(assets[kind+'Roughness'])m.roughnessMap=assets[kind+'Roughness'];return m;}
  const M={bark:mapped('bark',0xb6b7a4,1,{roughness:.99}),wood:mapped('wood',0xb5aa93,1),woodDark:mapped('wood',0x777767,1),roof:mapped('roof',0xb9bfb9,1,{roughness:.84}),roof2:mapped('roof',0x9da99d,1,{roughness:.89}),stone:mapped('ground',0x89927c,1),moss:mapped('ground',0x78805a,1),earth:mapped('ground',0x949180,1),plaster:mat(0xcac8b4),window:mat(0x5e756f,{metalness:.28,roughness:.26}),metal:mat(0x8b9991,{metalness:.65,roughness:.45}),wire:mat(0x303931),cream:mat(0xdbd7bd),red:mat(0x7b4e38),flower:mat(0xcac8ee),flower2:mat(0x99acd0),yellow:mat(0xcab05d)};
  const boxes=new THREE.BoxGeometry(1,1,1),rockGeo=new THREE.IcosahedronGeometry(1,mobile?0:1);
  function bake(g,m,matrix){let k=g.clone();if(matrix)k.applyMatrix4(matrix);if(k.index)k=k.toNonIndexed();if(!k.attributes.normal)k.computeVertexNormals();if(!batchDestination.has(m))batchDestination.set(m,[]);batchDestination.get(m).push(k);}
  function box(m,x,y,z,w,h,d,ry=0,rx=0,rz=0){obj.position.set(x,y,z);obj.rotation.set(rx,ry,rz);obj.scale.set(w,h,d);obj.updateMatrix();bake(boxes,m,obj.matrix);}
  function rock(x,y,z,sx,sy,sz,m=M.stone){obj.position.set(x,y,z);obj.rotation.set(rand()*2,rand()*6,rand()*2);obj.scale.set(sx,sy,sz);obj.updateMatrix();bake(rockGeo,m,obj.matrix);}
  function taperedBranch(points,r0,r1,material=M.bark,sides=7,segments=7){if(mobile){sides=Math.max(4,Math.ceil(sides*.72));segments=Math.max(1,Math.ceil(segments*.62));}const curve=new THREE.CatmullRomCurve3(points),frames=curve.computeFrenetFrames(segments,false),p=[],uv=[],ix=[];for(let j=0;j<=segments;j++){const q=curve.getPoint(j/segments),r=r0+(r1-r0)*j/segments;for(let i=0;i<=sides;i++){const a=i/sides*Math.PI*2,rr=r*(1+.045*Math.sin(i*2.4+j*.7));let v=q.clone().addScaledVector(frames.normals[j],Math.cos(a)*rr).addScaledVector(frames.binormals[j],Math.sin(a)*rr);p.push(v.x,v.y,v.z);uv.push(i/sides,j/segments*curve.getLength()*.7);if(j<segments&&i<sides){const k=j*(sides+1)+i;ix.push(k,k+sides+1,k+1,k+1,k+sides+1,k+sides+2);}}}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();bake(g,material);}
  function rod(m,a,b,r=.04){const mid=a.clone().lerp(b,.5);taperedBranch([a,mid,b],r,r,m,6,1);}
  function mesh(geo,m){const o=new THREE.Mesh(geo,m);o.receiveShadow=true;group.add(o);return o;}
  function triangleMesh(pp,ix,m,uv){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pp,3));if(ix)g.setIndex(ix);if(uv)g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();return mesh(g,m);}
  const routeCoords=[[0,-110],[43,-96],[80,-47],[111,6],[104,55],[69,94],[13,114],[-41,106],[-89,76],[-112,23],[-99,-37],[-58,-90]];
  const farmHeight=(x,z)=>.52*Math.sin(x*.018)+.38*Math.cos(z*.023)+2.8*Math.exp(-((x+80)**2+(z-79)**2)/2400)+.14*Math.sin((x+z)*.035);
  const terrainBase=(x,z)=>farmHeight(x,z)+smooth(132,255,Math.hypot(x,z))*(20+14*Math.sin(x*.019+z*.009)+8*Math.sin(z*.035-x*.027)+4*Math.cos(x*.06+z*.04));
  const landscape=window.createSatoyamaLandscape?.(THREE,{group,terrainHeight:terrainBase,panorama:assets.mountainPanorama});
  const route=new THREE.CatmullRomCurve3(routeCoords.map(([x,z])=>V(x,farmHeight(x,z)+.035,z)),true,'catmullrom',.5);route.arcLengthDivisions=1800;route.updateArcLengths();
  const samples=route.getSpacedPoints(750),bins=new Map();samples.forEach((p,i)=>{const k=Math.floor(p.x/12)+','+Math.floor(p.z/12);if(!bins.has(k))bins.set(k,[]);bins.get(k).push(i);});
  function roadInfo(x,z){const gx=Math.floor(x/12),gz=Math.floor(z/12);let cand=[],best=1e12,index=0,px=0,pz=0;for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const s=bins.get((gx+a)+','+(gz+b));if(s)cand.push(...s);}if(!cand.length)for(let i=0;i<750;i+=9)cand.push(i);for(let i of cand){const p=samples[i],q=samples[(i+1)%750],dx=q.x-p.x,dz=q.z-p.z,t=clamp(((x-p.x)*dx+(z-p.z)*dz)/(dx*dx+dz*dz),0,1),xx=p.x+dx*t,zz=p.z+dz*t,d=(x-xx)**2+(z-zz)**2;if(d<best){best=d;index=i;px=xx;pz=zz;}}const p=samples[index],q=samples[(index+1)%750],len=Math.hypot(q.x-p.x,q.z-p.z),nx=(q.z-p.z)/len,nz=-(q.x-p.x)/len;return{distance:Math.sqrt(best),signed:(x-px)*nx+(z-pz)*nz,index,x:px,z:pz,nx,nz};}
  function roadAt(t,offset=0){const p=route.getPointAt((t+1)%1),d=route.getTangentAt((t+1)%1),x=p.x+d.z*offset,z=p.z-d.x*offset;return{x,z,y:farmHeight(x,z),yaw:Math.atan2(d.x,d.z),t};}
  const fields=[];
  for(let z of [-76,-43,-10,23,56,87])for(let x of [-77,-42,-7,28,63,98]){const w=28,d=25;if(x*x+z*z>13600)continue;if([[x-w/2,z-d/2],[x+w/2,z-d/2],[x-w/2,z+d/2],[x+w/2,z+d/2],[x,z]].some(([a,b])=>roadInfo(a,b).distance<5))continue;fields.push({x,z,w,d,h:farmHeight(x,z)-.17});}
  for(const [x,z,w,d] of [[14,-95,24,12],[19,-121.8,32,15],[34,-76,18,19],[65,-112,22,19],[91,-86,22,23]]){if(fields.every(f=>Math.abs(f.x-x)>(f.w+w)/2+.7||Math.abs(f.z-z)>(f.d+d)/2+.7))fields.push({x,z,w,d,h:farmHeight(x,z)-.17});}
  // Reserve dry courtyards around the opening farmhouse and village buildings.
  for(let i=0;i<fields.length;i++){let f=fields[i];if(f.x===28&&f.z===-76)fields[i]={x:23,z:-73,w:18,d:22,h:farmHeight(23,-73)-.17};if(f.x===98&&f.z===-43)fields[i]={x:102,z:-61,w:18,d:8,h:farmHeight(102,-61)-.17};}
  // A patchwork of working farmland gives each bend its own season and colour.
  fields.forEach((f,i)=>{f.crop=i%7===0?'seedling':i%5===0?'golden':'rice';if(f.x===23&&f.z===-73)f.crop='cosmos';if(f.x===19&&f.z===-121.8)f.crop='golden';if(f.x===65&&f.z===-112)f.crop='sunflower';if((f.x===91&&f.z===-86)||(f.x===102&&f.z===-61))f.crop='vegetable';if(f.x===63&&f.z===23)f.crop='cosmos';f.label=({seedling:'新插的秧田',golden:'金色稻浪',rice:'青绿稻田',cosmos:'波斯菊花田',sunflower:'向日葵田',vegetable:'乡间菜畦'})[f.crop];});
  const pond={x:-146,z:7,rx:21,rz:31,h:farmHeight(-146,7)-.22};
  function groundHeight(x,z,ri){let h=terrainBase(x,z);for(const f of fields){const e=Math.max(Math.abs(x-f.x)-f.w/2,Math.abs(z-f.z)-f.d/2);if(e<1.15){const blend=1-smooth(-.25,1.15,e);h=h*(1-blend)+(f.h-.15)*blend;}}const pondD=Math.sqrt(((x-pond.x)/pond.rx)**2+((z-pond.z)/pond.rz)**2);if(pondD<1.1){const t=1-smooth(.85,1.1,pondD);h=h*(1-t)+(pond.h-.6)*t;}if(Math.abs(x)<125&&Math.abs(z)<120){ri=ri||roadInfo(x,z);if(ri.index<185&&Math.abs(ri.signed+3.65)<.8)h=farmHeight(x,z)-.5;if(ri.distance<2.7){const t=1-smooth(1.65,2.7,ri.distance);h=h*(1-t)+farmHeight(x,z)*t;}}return h;}
  function sampleGround(x,z){const ri=roadInfo(x,z);let height=groundHeight(x,z,ri),surface='grass';if(ri.distance<1.43){surface='road';height=farmHeight(x,z)+.035;}else if(ri.distance<2.1)surface='mud';else for(const f of fields)if(Math.abs(x-f.x)<f.w/2-.2&&Math.abs(z-f.z)<f.d/2-.2){surface='mud';break;}if((ri.index<185&&Math.abs(ri.signed+3.65)<.58)||(((x-pond.x)/pond.rx)**2+((z-pond.z)/pond.rz)**2<.85)){surface='water';}if(ri.index>=315&&ri.index<=321&&ri.distance<1.6){surface='bridge';height=farmHeight(x,z)+.065;}for(const b of footbridges){const dx=x-b.x,dz=z-b.z;if(Math.abs(dx*b.nx+dz*b.nz)<=.99&&Math.abs(dx*b.dx+dz*b.dz)<=.9){surface='bridge';height=b.height;}}return{height,surface,roadDistance:ri.distance};}
  const pathSamples=samples.map(p=>V(p.x,farmHeight(p.x,p.z)+.035,p.z));
  // Sculpted valley: fine elevation mesh plus shaded, textured forest hills.
  const terrainGeo=new THREE.PlaneGeometry(780,780,196,196);terrainGeo.rotateX(-Math.PI/2);const pp=terrainGeo.attributes.position,cv=[];for(let i=0;i<pp.count;i++){const x=pp.getX(i),z=pp.getZ(i),h=groundHeight(x,z);pp.setY(i,h);const mott=.82+.14*Math.sin(x*.03+z*.017)+.06*Math.cos(x*.11-z*.083),high=smooth(2,18,h);cv.push((.39-high*.25)*mott,(.62-high*.35)*mott,(.24-high*.16)*mott);}terrainGeo.setAttribute('color',new THREE.Float32BufferAttribute(cv,3));const terrainIndices=[];const originalIndices=terrainGeo.index.array;for(let j=0;j<originalIndices.length;j+=3){const a=originalIndices[j],b=originalIndices[j+1],c=originalIndices[j+2],x=(pp.getX(a)+pp.getX(b)+pp.getX(c))/3,z=(pp.getZ(a)+pp.getZ(b)+pp.getZ(c))/3;let remove=false;if(x>-20&&x<130&&z>-125&&z<35){const ri=roadInfo(x,z);remove=(ri.index<195||ri.index>739)&&ri.distance<7.1;}if(!remove)terrainIndices.push(a,b,c);}terrainGeo.setIndex(terrainIndices);terrainGeo.computeVertexNormals();const terrainMat=mapped('ground',0xffffff,140,{vertexColors:true});
  terrainMat.userData.satoyamaCanopyTexture=landscape?.canopyTexture;
  terrainMat.onBeforeCompile=s=>{if(landscape?.canopyTexture)s.uniforms.satoyamaCanopy={value:landscape.canopyTexture};s.vertexShader='varying vec3 vLandWorld;\n'+s.vertexShader;s.vertexShader=s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvLandWorld=(modelMatrix*vec4(position,1.)).xyz;');s.fragmentShader=(landscape?.canopyTexture?'uniform sampler2D satoyamaCanopy;\n':'')+'varying vec3 vLandWorld;\nfloat landNoise(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453123);}\n'+s.fragmentShader;s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nfloat detail=landNoise(floor(vLandWorld.xz*19.));float shade=.5+.25*sin(vLandWorld.x*.31+vLandWorld.z*.15)+.25*cos(vLandWorld.z*.42-vLandWorld.x*.17);diffuseColor.rgb=(diffuseColor.rgb*vec3(.89,1.21,.91)+vec3(.017,.043,.01)*shade)*(.86+.25*detail);'+(landscape?.canopyTexture?'\nfloat forestBlend=smoothstep(151.,192.,length(vLandWorld.xz));vec3 forestAlbedo=texture2D(satoyamaCanopy,vLandWorld.xz/vec2(160.,44.)).rgb;diffuseColor.rgb=mix(diffuseColor.rgb,forestAlbedo*.84,forestBlend);':''));};const coarseTerrain=mesh(terrainGeo,terrainMat);coarseTerrain.name='CountrysideGround';coarseTerrain.material.polygonOffset=true;coarseTerrain.material.polygonOffsetFactor=1;coarseTerrain.material.polygonOffsetUnits=1;
  // A dense replacement strip resolves the narrow canal rather than spanning it with 4 m triangles.
  const stripOffsets=[-12,-10,-8,-6,-5,-4.8,-4.47,-4.43,-4.25,-4,-3.65,-3.3,-3.05,-2.87,-2.83,-2.6,-2.3,-1.8,-1.4,0,1.4,1.8,2.3,3.5,5,7,9,12],stripP=[],stripC=[],stripUV=[],stripI=[],stripRows=460;for(let row=0;row<=stripRows;row++){const t=-.016+row/stripRows*.278;for(const off of stripOffsets){const p=roadAt(t,off),h=groundHeight(p.x,p.z);stripP.push(p.x,h+.002,p.z);stripUV.push((p.x+390)/780,(390-p.z)/780);const mott=.82+.14*Math.sin(p.x*.03+p.z*.017)+.06*Math.cos(p.x*.11-p.z*.083),hi=smooth(2,18,h);stripC.push((.39-hi*.25)*mott,(.62-hi*.35)*mott,(.24-hi*.16)*mott);}if(row<stripRows)for(let j=0;j<stripOffsets.length-1;j++){let k=row*stripOffsets.length+j;stripI.push(k,k+stripOffsets.length,k+1,k+1,k+stripOffsets.length,k+stripOffsets.length+1);}}const stripGeo=new THREE.BufferGeometry();stripGeo.setAttribute('position',new THREE.Float32BufferAttribute(stripP,3));stripGeo.setAttribute('color',new THREE.Float32BufferAttribute(stripC,3));stripGeo.setAttribute('uv',new THREE.Float32BufferAttribute(stripUV,2));stripGeo.setIndex(stripI);stripGeo.computeVertexNormals();const canalGround=mesh(stripGeo,terrainMat);canalGround.name='CanalGround';
  const roadMat=mapped('road',0xb8b9ae,1,{roughness:.9}),shoulderMat=mapped('ground',0x95937e,1);roadMat.map.repeat.set(2,3);
  roadMat.onBeforeCompile=s=>{
    s.vertexShader='varying vec2 vLane;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvLane=uv;');
    s.fragmentShader='varying vec2 vLane;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float shoulder=abs(vLane.x-.5)*2.;
      float verge=smoothstep(.72,1.02,shoulder+.04*sin(vLane.y*23.)+.035*cos(vLane.y*41.2));
      diffuseColor.rgb*=mix(vec3(1.06,1.04,1.),vec3(.51,.52,.39),verge);
      diffuseColor.rgb*=.94+.055*sin(vLane.y*1.7+vLane.x*3.1)+.046*cos(vLane.y*2.8-vLane.x*7.8);`);
  };
  function ribbon(width,material,lift,offset=0){const p=[],uv=[],ix=[];for(let i=0;i<=750;i++){const a=samples[i%750],b=samples[(i+1)%750],c=samples[(i+749)%750],d=b.clone().sub(c).normalize(),nx=d.z,nz=-d.x;for(let s of [-1,1]){let x=a.x+nx*(s*width/2+offset),z=a.z+nz*(s*width/2+offset);p.push(x,farmHeight(x,z)+lift,z);uv.push((s+1)/2,i*.155);}if(i<750){const k=i*2;ix.push(k,k+2,k+1,k+1,k+2,k+3);}}return triangleMesh(p,ix,material,uv);}
  ribbon(3.75,shoulderMat,.013);ribbon(2.84,roadMat,.038);
  // Small cracking seams and tar repairs break up the lane's repeating albedo.
  const crackMat=mat(0x343c36,{transparent:true,opacity:.42,depthWrite:false});for(let j=0;j<16;j++){const p=roadAt(.012+j*.0075),path=[];for(let k=0;k<5;k++){const off=-1.25+k*.62,q=roadAt(p.t+(rand()-.5)*.001,off);path.push(V(q.x,farmHeight(q.x,q.z)+.044,q.z));}for(let k=0;k<4;k++)rod(crackMat,path[k],path[k+1],.008+rand()*.008);}
  const water=new THREE.MeshPhysicalMaterial({color:0x718d77,metalness:.12,roughness:.15,transparent:true,opacity:.76,clearcoat:1,clearcoatRoughness:.12,side:THREE.DoubleSide});
  water.forceSinglePass=true; // Canal, pond and field water are planar.
  // World-space normals keep the reflection fixed when the camera turns.
  water.color.setHex(0x386c65);water.opacity=.83;water.clearcoat=.48;
  water.userData.windKind='water';
  water.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{waterTime:wind.time,waterTravel:wind.travel,waterDir:wind.direction,waterSun:wind.sun,waterSky:wind.horizon,waterDay:wind.day,breeze:wind.strength});
    s.vertexShader='varying vec3 vWaterWorld;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      vWaterWorld=(modelMatrix*vec4(position,1.)).xyz;`);
    s.fragmentShader=`uniform float waterTime,waterDay,breeze;uniform vec2 waterTravel,waterDir;uniform vec3 waterSun,waterSky;varying vec3 vWaterWorld;\n`+s.fragmentShader;
    s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      // Small travelling capillary waves gain energy along the flow. Fixed
      // spatial frequencies prevent a whole pond pivoting when wind turns.
      vec2 bank=vWaterWorld.xz-waterTravel*.073;
      float wobble=sin(dot(bank,vec2(2.1,-4.5))+waterTime*.19);
      float swell=cos(dot(bank,vec2(-2.7,-1.3))+wobble*.72);
      vec2 chop=bank+.08*vec2(swell,wobble);
      vec2 w1=vec2(.93,.367),w2=vec2(-.33,.944),w3=vec2(.72,-.694);
      float r1=sin(dot(chop,w1)*16.+wobble)*(.19+.81*abs(dot(w1,waterDir)));
      float r2=cos(dot(chop,w2)*23.+swell)*(.19+.81*abs(dot(w2,waterDir)));
      float r3=sin(dot(chop,w3)*31.-wobble)*(.19+.81*abs(dot(w3,waterDir)));
      float detail=1.-smoothstep(.04,.40,length(fwidth(bank)));
      vec2 slope=(w1*r1+w2*r2*.84+w3*r3*.68)*(.004+.058*breeze/(3.+breeze))*(.12+.88*detail);
      vec3 surface=normalize(vec3(slope.x,1.,slope.y));
      normal=mat3(viewMatrix)*surface;`)
    .replace('#include <opaque_fragment>',`
      vec3 eye=normalize(cameraPosition-vWaterWorld);
      vec3 reflected=reflect(-eye,surface);
      float grazing=pow(1.-clamp(dot(eye,surface),0.,1.),4.);
      float glitter=pow(max(0.,dot(reflected,waterSun)),420.)*waterDay;
      vec3 skyBand=mix(waterSky*vec3(.19,.28,.25),waterSky*.94,smoothstep(.01,.29,reflected.y+.04*wobble));
      outgoingLight=mix(outgoingLight,skyBand,.18+.64*grazing)+glitter*vec3(2.2,1.57,.86);
      #include <opaque_fragment>`);
  };
  const pondPlane=mesh(new THREE.CircleGeometry(1,72),water);pondPlane.rotation.x=-Math.PI/2;pondPlane.position.set(pond.x,pond.h+.04,pond.z);pondPlane.scale.set(pond.rx,pond.rz,1);
  // Mossy irrigation channel accompanies the opening road.
  const canalP=[],canalUV=[],canalI=[];for(let i=0;i<=180;i++){const t=i/750,p=roadAt(t,-3.65);for(let off of [-.57,.57]){let q=roadAt(t,-3.65+off);canalP.push(q.x,farmHeight(q.x,q.z)-.23,q.z);canalUV.push((off+.57)/1.14,i*.3);}if(i<180){let k=i*2;canalI.push(k,k+1,k+2,k+1,k+3,k+2);}if(i%2===0)for(const off of [-.81,.81]){const q=roadAt(t,-3.65+off);for(let row=0;row<2;row++)rock(q.x+(rand()-.5)*.15,farmHeight(q.x,q.z)-.26+row*.28,q.z,.34+rand()*.1,.22,.39+rand()*.14,row?M.moss:M.stone);}}triangleMesh(canalP,canalI,water,canalUV);
  for(let i=0;i<88;i++){const a=i/88*Math.PI*2,x=pond.x+Math.cos(a)*pond.rx,z=pond.z+Math.sin(a)*pond.rz;rock(x,groundHeight(x,z)+.16,z,.45+rand()*.35,.32,.45+rand()*.4,M.moss);}
  const vegetation=window.createCountrysideVegetation(THREE,{group,wind,mobile});
  vegetation.bindWind(M.bark,'branches',.049);
  vegetation.bindWind(M.flower,'hydrangea',.018);
  function windMaterial(m,amp,rice=false){
    vegetation.bindWind(m,rice?'rice':'flower',amp,s=>{
      Object.assign(s.uniforms,{foliageSun:wind.sun,foliageDay:wind.day});
      s.vertexShader='uniform vec3 foliageSun;varying vec3 vLeafLight;\n'+s.vertexShader.replace('#include <project_vertex>',`
      vec3 viewRay=normalize(sprout[3].xyz-cameraPosition);
      float light=max(0.,dot(viewRay,foliageSun));
      vLeafLight=vec3(stalk,bend,light*light*light*light);
      #include <project_vertex>`);
      s.fragmentShader='uniform float foliageDay;varying vec3 vLeafLight;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
       float tip=smoothstep(.035,.82,vLeafLight.x);
       diffuseColor.rgb*=mix(vec3(.24,.31,.19),vec3(1.2,1.09,.82),tip)*(.87+.18*vLeafLight.y);`)
       .replace('#include <opaque_fragment>',`
       outgoingLight+=diffuseColor.rgb*vec3(1.23,.85,.32)*foliageDay*tip*(.12+vLeafLight.z*${rice?'1.15':'.47'});
       #include <opaque_fragment>`);
    });
  }
  // Curved blades with actual stems and drooping grain silhouettes, repeated in dense rows.
  const riceP=[],riceC=[];function tri(a,b,c,color){riceP.push(...a,...b,...c);for(let k=0;k<3;k++)riceC.push(...color);}
  for(let leaf=0;leaf<5;leaf++){const a=leaf*Math.PI*.4,dx=Math.cos(a),dz=Math.sin(a),height=.7+leaf*.055,lean=.26+leaf*.026,width=.025;let prev=[0,0,0];for(let s=1;s<=3;s++){const t=s/3,next=[dx*lean*t*t,height*t,dz*lean*t*t],w=width*(1-(s-1)/3*.8),wn=s===3?0:width*(1-s/3*.8);const A=[prev[0]-dz*w,prev[1],prev[2]+dx*w],B=[prev[0]+dz*w,prev[1],prev[2]-dx*w],C=[next[0]+dz*wn,next[1],next[2]-dx*wn],D=[next[0]-dz*wn,next[1],next[2]+dx*wn];tri(A,B,D,[.67,.82,.40]);if(s<3)tri(B,C,D,[.73,.84,.43]);prev=next;}}
  // Contiguous stalks meet the grain at the same vertex under wind. Keep
  // the previous ten triangles per panicle and the seedling prefix intact.
  for(let j=0;j<2;j++){
    const a=j*2.9+.5,dx=Math.cos(a),dz=Math.sin(a);
    const straw=[.76,.80,.35],grain=[.84,.77,.43];
    let l=[-.005,0,0],r=[.005,0,0];
    for(const t of [.45,.77,1]){
      const reach=.09*t+.21*t*t*t,x=dx*reach,y=(1.14-j*.12)*t-.28*t*t*t,z=dz*reach;
      const left=[x-.005,y,z],right=[x+.005,y,z];
      tri(l,r,left,straw);tri(r,right,left,straw);l=left;r=right;
      if(t>.45)for(const side of [-1,1]){
        const drop=t===1?-.055:.037;
        tri(side>0?r:l,[x+side*.035,y+drop*.55,z+side*.022],[x+side*.038,y+drop,z+side*.035],grain);
      }
    }
  }
  const riceGeo=new THREE.BufferGeometry();riceGeo.setAttribute('position',new THREE.Float32BufferAttribute(riceP,3));riceGeo.setAttribute('color',new THREE.Float32BufferAttribute(riceC,3));riceGeo.computeVertexNormals();const riceMat=mat(0xffffff,{vertexColors:true,side:THREE.DoubleSide,roughness:.93});windMaterial(riceMat,.083,true);
  function instances(geo,material,transforms,center,range=170,shadow=false){const m=new THREE.InstancedMesh(geo,material,transforms.length);for(let i=0;i<transforms.length;i++){const p=transforms[i];obj.position.set(p.x,p.y,p.z);obj.rotation.set(p.rx||0,p.ry||0,p.rz||0);obj.scale.set(p.sx??1,p.sy??1,p.sz??1);obj.updateMatrix();m.setMatrixAt(i,obj.matrix);if(p.color!==undefined)m.setColorAt(i,col.set(p.color));}m.count=transforms.length;m.castShadow=shadow;m.receiveShadow=true;// Compute with the complete field. Prefix LOD changes must never shrink this bound.
    vegetation.matchShadows(m);m.computeBoundingSphere();m.boundingSphere.radius+=1.5;
    group.add(m);
    lod.push({mesh:m,full:transforms.length,center:center||V(0,0,0),range,shadow,
      crop:material===riceMat||material===cropMat});
    return m;
  }
  // Paddies are individually level; dry plots share the same validated field bed.
  const seedGeo=new THREE.BufferGeometry();seedGeo.setAttribute('position',new THREE.Float32BufferAttribute(riceP.slice(0,225),3));seedGeo.setAttribute('color',new THREE.Float32BufferAttribute(riceC.slice(0,225),3));seedGeo.computeVertexNormals();
  const cropMat=mat(0xffffff,{vertexColors:true,side:THREE.DoubleSide,roughness:.92});windMaterial(cropMat,.055);
  function cropGeometry(kind,tint){const p=[],colors=[];function add(geo,matrix,color){let g=geo.clone();if(matrix)g.applyMatrix4(matrix);if(g.index)g=g.toNonIndexed();const a=g.attributes.position.array;for(let i=0;i<a.length;i++)p.push(a[i]);const c=new THREE.Color(color);for(let i=0;i<a.length/3;i++)colors.push(c.r,c.g,c.b);}
    function tr(a,b,c,color){p.push(...a,...b,...c);const cc=new THREE.Color(color);for(let j=0;j<3;j++)colors.push(cc.r,cc.g,cc.b);}const temp=new THREE.Object3D();
    const height=kind==='sunflower'?1.45:kind==='cabbage'?.2:.83;
    if(kind==='cabbage'){temp.position.set(0,.17,0);temp.scale.set(.22,.18,.22);temp.updateMatrix();add(new THREE.SphereGeometry(1,10,7),temp.matrix,0x7f985c);for(let j=0;j<7;j++){const a=j*6.28/7,dx=Math.cos(a),dz=Math.sin(a);for(let k=0;k<3;k++){let u=k/3,v=(k+1)/3,r=.10+u*.28,r2=.10+v*.28,h=.22*Math.sin(u*Math.PI*.7),h2=.22*Math.sin(v*Math.PI*.7),w=.12*Math.sin((u*.7+.2)*Math.PI);tr([dx*r-dz*w,h,dz*r+dx*w],[dx*r+dz*w,h,dz*r-dx*w],[dx*r2,h2,dz*r2],j%2?0x6a8a4a:0x8ba466);}}}
    else {temp.position.set(0,height/2,0);temp.scale.set(1,1,1);temp.updateMatrix();add(new THREE.CylinderGeometry(kind==='sunflower'?.012:.006,kind==='sunflower'?.018:.008,height,5,1,true),temp.matrix,0x5d7c36);for(let j=0;j<4;j++){let a=j*2.1,dy=.17+j*.12,l=kind==='sunflower'?.27:.16,dx=Math.cos(a),dz=Math.sin(a);tr([0,dy,0],[dx*l-dz*l*.35,dy+.09,dz*l+dx*l*.35],[dx*l*1.3,dy+.16,dz*l*1.3],0x5f853d);tr([0,dy,0],[dx*l*1.3,dy+.16,dz*l*1.3],[dx*l+dz*l*.35,dy+.09,dz*l-dx*l*.35],0x6c8c40);}
      const headStart=p.length,petals=kind==='sunflower'?16:8,outer=kind==='sunflower'?.22:.105,inner=kind==='sunflower'?.075:.026;for(let j=0;j<petals;j++){const a=j*Math.PI*2/petals,dx=Math.cos(a),dz=Math.sin(a),w=outer*(kind==='sunflower'?.15:.29);const A=[dx*inner,height,dz*inner],B=[dx*(outer*.75)-dz*w,height+.019,dz*(outer*.75)+dx*w],C=[dx*outer,height+.008,dz*outer],D=[dx*(outer*.75)+dz*w,height+.019,dz*(outer*.75)-dx*w];tr(A,B,C,tint);tr(A,C,D,tint);}
      temp.position.set(0,height+.009,0);temp.scale.set(kind==='sunflower'?.080:.028,kind==='sunflower'?.027:.014,kind==='sunflower'?.080:.028);temp.updateMatrix();add(new THREE.SphereGeometry(1,10,5),temp.matrix,kind==='sunflower'?0x5e4b27:0xcea64c);if(kind==='sunflower')for(let q=headStart;q<p.length;q+=3){const dy=p[q+1]-height,dz=p[q+2];p[q+1]=height+dy*.5-dz*.866;p[q+2]=dy*.866+dz*.5;}
    }const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.computeVertexNormals();return g;}
  const cosmosGeos=[cropGeometry('cosmos',0xe8c4d1),cropGeometry('cosmos',0xc77f9f),cropGeometry('cosmos',0xf1ecdb)],sunflowerGeo=cropGeometry('sunflower',0xe6bd46),cabbageGeo=cropGeometry('cabbage');
  for(const f of fields){const flooded=['seedling','rice'].includes(f.crop);const p=mesh(new THREE.PlaneGeometry(f.w-.3,f.d-.3),flooded?water:M.earth);p.rotation.x=-Math.PI/2;p.position.set(f.x,flooded?f.h-.055:f.h-.145,f.z);for(const side of [-1,1]){box(M.earth,f.x,f.h-.02,f.z+side*f.d/2,f.w+.5,.19,.35);box(M.earth,f.x+side*f.w/2,f.h-.02,f.z,.35,.19,f.d);}const plants=[],variants=[[],[],[]],spacing=f.crop==='seedling'?.72:f.crop==='cosmos'?.49:f.crop==='sunflower'?.83:f.crop==='vegetable'?.86:.62;for(let x=-f.w/2+.65;x<f.w/2-.65;x+=spacing)for(let z=-f.d/2+.65;z<f.d/2-.65;z+=spacing){let scale=f.crop==='seedling'?.27+rand()*.11:.84+rand()*.27;const plant={x:f.x+x+(rand()-.5)*.11,y:f.h-(flooded?.11:.146),z:f.z+z+(rand()-.5)*.11,ry:rand()*6.28,sx:scale,sy:scale,sz:scale};if(f.crop==='golden'||f.crop==='rice'){plant.sx*=1.29;plant.sz*=1.29;}if(f.crop==='golden')plant.color=new THREE.Color().setHSL(.096+rand()*.024,.76,.43+rand()*.13);else if(f.crop==='rice'||f.crop==='seedling')plant.color=new THREE.Color().setHSL(.225+rand()*.04,.67,.36+rand()*.1);if(f.crop==='seedling'){plant.sx=.50+rand()*.18;plant.sz=plant.sx;}if(f.crop==='cosmos'){variants[Math.floor(rand()*3)].push(plant);}else plants.push(plant);}for(let i=plants.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[plants[i],plants[j]]=[plants[j],plants[i]];}if(f.crop==='cosmos')variants.forEach((p,i)=>{
      // LOD renders a prefix. Interleave flower rows independently of the world seed
      // so the field stays covered and the tree/road layout never changes.
      let seed=901+i;
      for(let n=p.length-1;n>0;n--){seed=(Math.imul(1664525,seed)+1013904223)>>>0;const j=Math.floor(seed/4294967296*(n+1));[p[n],p[j]]=[p[j],p[n]];}
      instances(cosmosGeos[i],cropMat,p,V(f.x,0,f.z),145);
    });else instances(f.crop==='seedling'?seedGeo:f.crop==='sunflower'?sunflowerGeo:f.crop==='vegetable'?cabbageGeo:riceGeo,['sunflower','vegetable'].includes(f.crop)?cropMat:riceMat,plants,V(f.x,0,f.z),170);if(f.crop==='vegetable'){for(let x=-f.w/2+1;x<f.w/2;x+=1.72)box(M.earth,f.x+x,f.h-.08,f.z,.44,.08,f.d-1.0);}}
  // Roadside foliage uses curved opaque leaves; no alpha cards are used for grass or trees.
  const leafData=[],treeCenters=[],homeClearance=roadAt(.075,-10.5);
  function tree(x,z,scale=1,hero=false){if(Math.abs(x-homeClearance.x)<8.9&&Math.abs(z-homeClearance.z)<8.3)return;const ri=roadInfo(x,z);if(!hero&&(ri.distance<2.8||fields.some(f=>Math.abs(x-f.x)<f.w/2+1&&Math.abs(z-f.z)<f.d/2+1)))return;const y=groundHeight(x,z),height=(hero?6.2:4.7+rand()*2.3)*scale,radius=(hero?.34:.18+rand()*.08)*scale,lean=hero?V(.3,0,1.3):V((rand()-.5)*.8,0,(rand()-.5)*.8);colliders.push({x,z,radius:radius+.1});treeCenters.push(V(x,y,z));
    // One byte per vertex on the existing merged trunk mesh. The root and
    // trunk are stiff while the fine outer branches travel with their leaves.
    const first=batches.get(M.bark)?.length||0;
    const treeFlex=(px,py,pz)=>{
      const h=clamp((py-y-.5)/height,0,1);
      return clamp(h*h*(.76+.06*Math.hypot(px-x,pz-z)),0,1);
    };
    const base=V(x,y,z),top=V(x+lean.x,y+height,z+lean.z);taperedBranch([base,base.clone().lerp(top,.4).add(V(-.1,0,.1)),top],radius,radius*.35,M.bark,hero?12:8,hero?14:9);
    for(let b=0;b<(hero?8:6);b++){const angle=b*2.399+rand()*.3,level=.5+rand()*.32,origin=base.clone().lerp(top,level),spread=(hero?3.8:2.2+rand()*1.4)*scale,end=origin.clone().add(V(Math.cos(angle)*spread,height*(.19+rand()*.14),Math.sin(angle)*spread));taperedBranch([origin,origin.clone().lerp(end,.55).add(V(0,.45*scale,0)),end],radius*(.42-level*.16),.025*scale,M.bark,7,7);
      for(let j=0;j<4;j++){const ta=angle+(j-1.5)*.58,anchor=origin.clone().lerp(end,.54+j*.10),twig=anchor.clone().add(V(Math.cos(ta)*(1.1+rand()*.7)*scale,(.4+rand()*.65)*scale,Math.sin(ta)*(1.1+rand()*.7)*scale));taperedBranch([anchor,anchor.clone().lerp(twig,.5).add(V(0,.15,0)),twig],.033*scale,.008*scale,M.bark,5,3);
        const count=hero?42:25;for(let k=0;k<count;k++){const t=rand(),c=anchor.clone().lerp(twig,t),r=Math.sqrt(rand())*.9*scale,a=rand()*6.28;c.x+=Math.cos(a)*r;c.z+=Math.sin(a)*r;c.y+=(rand()-.5)*.9*scale;const sc=(.48+rand()*.43)*scale;leafData.push({x:c.x,y:c.y,z:c.z,treeFlex:treeFlex(c.x,c.y,c.z),rx:(rand()-.5)*2.7,ry:rand()*6.28,rz:(rand()-.5)*1.4,sx:sc,sy:sc,sz:sc,color:new THREE.Color().setRGB(.85+rand()*.15,.88+rand()*.12,.81+rand()*.19)});}
      }
    }
    // Root flare and lichen-covered stones at the base of mature trees.
    if(hero)for(let i=0;i<6;i++){const a=i*1.05;const end=V(x+Math.cos(a)*1.35,y+.03,z+Math.sin(a)*1.35);taperedBranch([base.clone().add(V(0,.35,0)),end.clone().lerp(base,.5).add(V(0,.1,0)),end],radius*.35,.025,M.bark,6,5);}
    const branches=batches.get(M.bark);
    for(let j=first;j<branches.length;j++)branches[j].userData.treeFlex=treeFlex;
  }
  tree(7,-113.4,1.1,true);tree(19,-112.8,.95,true);tree(37,-88.5,.95,false);
  for(let t of [.12,.17,.23,.29,.34,.42,.47,.53,.59,.63,.69,.74,.81,.86,.91,.97]){const p=roadAt(t,(t% .2<.1?1:-1)*(6+rand()*5));tree(p.x,p.z,.8+rand()*.35);}
  for(let k=0;k<20;k++){const a=rand()*6.28,r=127+rand()*30;tree(Math.cos(a)*r,Math.sin(a)*r,.8+rand()*.35);}
  vegetation.addLeaves(leafData);
  // A continuous mountain surface connects the field-edge woodland to three
  // deeper ridges. Distant panoramic foliage sits behind actual wooded slopes.
  const forest=[],cedars=[];let forestMinBase=Infinity,forestMaxBase=-Infinity;
  for(let k=0;k<8400;k++){
    const a=rand()*Math.PI*2,r=k<5200?145+rand()*214:330+rand()*292,x=Math.cos(a)*r,z=Math.sin(a)*r;
    const h=landscape?landscape.heightAt(x,z):terrainBase(x,z);if(h<2)continue;
    const slope=Math.hypot((landscape?landscape.heightAt(x+2,z):terrainBase(x+2,z))-h,(landscape?landscape.heightAt(x,z+2):terrainBase(x,z+2))-h)/2;
    if(slope>1.45)continue;
    // Distinct groves follow aspect and contour instead of alternating species.
    const grove=Math.sin(x*.028+z*.011)+.65*Math.cos(z*.023-x*.017),cedar=grove>.15;
    const s=(cedar?.83:.84)+rand()*(cedar?.52:.56),width=s*(cedar?.86:.96),entry={x,y:h-.16,z,ry:rand()*6.28,sx:width,sy:s,sz:width,color:new THREE.Color().setRGB(.84+rand()*.14,.87+rand()*.12,.78+rand()*.16)};
    (cedar?cedars:forest).push(entry);forestMinBase=Math.min(forestMinBase,h);forestMaxBase=Math.max(forestMaxBase,h);
  }
  vegetation.setForestTexture?.(landscape?.canopyTexture);vegetation.addForest(forest);vegetation.addCedars?.(cedars);landscape?.setForestCount(forest.length+cedars.length);
  // Six individually curved blades make a near clump. The finite instance pool
  // replaces detail with simpler solid blades as it recedes, never billboards.
  for(let bin=0;bin<20;bin++){const plants=[];for(let k=0;k<950;k++){const t=(bin+rand())/20,side=rand()<.5?-1:1,offset=side*(1.75+Math.pow(rand(),1.7)*4.1),p=roadAt(t,offset);if(fields.some(f=>Math.abs(p.x-f.x)<f.w/2+.1&&Math.abs(p.z-f.z)<f.d/2+.1))continue;const ri=roadInfo(p.x,p.z);if(ri.index<185&&Math.abs(ri.signed+3.65)<.75)continue;const s=.38+rand()*.59;plants.push({x:p.x,y:groundHeight(p.x,p.z),z:p.z,ry:rand()*6.28,sx:s*(.8+rand()*.6),sy:s,sz:s,color:new THREE.Color().setRGB(.85+rand()*.15,.9+rand()*.1,.82+rand()*.18)});}vegetation.addGrass(plants);}
  // Small clumps fill the strip between each bank and the cultivated plots.
  // A separate sequence keeps houses, crops and collision shapes unchanged.
  const meadow=[];
  let grassSeed=1731;
  const pick=()=>((grassSeed=Math.imul(grassSeed,1664525)+1013904223>>>0)/4294967296);
  for(let i=0;i<(mobile?380:1250);i++){
    const t=pick()*.28,side=pick()<.5?-1:1;
    const p=roadAt(t,side*(4.88+pick()*5.88));
    if(fields.some(f=>Math.abs(p.x-f.x)<f.w/2+.12&&Math.abs(p.z-f.z)<f.d/2+.12))continue;
    if(Math.abs(p.x-homeClearance.x)<5.2&&Math.abs(p.z-homeClearance.z)<4.9)continue;
    const scale=.21+.51*pick();
    meadow.push({x:p.x,y:groundHeight(p.x,p.z)-.026,z:p.z,ry:pick()*6.28,sx:scale*1.65,sy:scale,sz:scale*1.65,color:pick()<.28?0xfdeb91:0xcfeab2});
  }
  vegetation.addGrass(meadow);
  const ferns=[];for(let i=0;i<300;i++){const p=roadAt(rand()*.18,(rand()<.6?1:-1)*(2.0+rand()*3));if(fields.some(f=>Math.abs(p.x-f.x)<f.w/2&&Math.abs(p.z-f.z)<f.d/2))continue;const s=.45+rand()*.7;ferns.push({x:p.x,y:groundHeight(p.x,p.z),z:p.z,ry:rand()*6.28,sx:s,sy:s,sz:s,color:0xd8e5b4});}vegetation.addFerns(ferns);
  // Farmhouses: timber grain, deep eaves, individually curved tiles and weathered frames.
  function roof(x,y,z,w,d,rise){const p=[-w/2,0,-d/2,w/2,0,-d/2,0,rise,-d/2,-w/2,0,d/2,0,rise,d/2,w/2,0,d/2,-w/2,0,-d/2,0,rise,-d/2,0,rise,d/2,-w/2,0,d/2,w/2,0,-d/2,w/2,0,d/2,0,rise,d/2,0,rise,-d/2],ix=[0,1,2,3,4,5,6,7,8,6,8,9,10,11,12,10,12,13],uv=[0,0,1,0,.5,1,0,0,.5,1,1,0,0,0,1,0,1,1,0,1,0,0,0,1,1,1,1,0];const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();obj.position.set(x,y,z);obj.rotation.set(0,0,0);obj.scale.set(1,1,1);obj.updateMatrix();bake(g,M.roof,obj.matrix);
    // Overlapping curved tile channels, including a raised ridge cap.
    for(let zz=-d/2;zz<d/2;zz+=.38)for(let side of [-1,1]){const pts=[];for(let k=0;k<=8;k++){let t=k/8;pts.push(V(x+side*w/2*t,y+rise*(1-t)+.055+Math.sin(t*Math.PI)*.03,z+zz));}taperedBranch(pts,.045,.045,(Math.floor(zz*7)%3)?M.roof:M.roof2,6,8);}rod(M.roof,V(x,y+rise+.12,z-d/2-.1),V(x,y+rise+.12,z+d/2+.1),.14);
  }
  function flushLocal(bucket,parent){bucket.forEach((geos,material)=>{let n=geos.reduce((s,g)=>s+g.attributes.position.array.length,0),p=new Float32Array(n),norm=new Float32Array(n),uv=new Float32Array(n/3*2),off=0,uo=0;for(const g of geos){p.set(g.attributes.position.array,off);norm.set(g.attributes.normal.array,off);if(g.attributes.uv)uv.set(g.attributes.uv.array,uo);off+=g.attributes.position.array.length;uo+=g.attributes.position.count*2;g.dispose();}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));g.setAttribute('normal',new THREE.BufferAttribute(norm,3));g.setAttribute('uv',new THREE.BufferAttribute(uv,2));const o=new THREE.Mesh(g,material);o.castShadow=true;o.receiveShadow=true;parent.add(o);});}
  function into(parent,fn){const previous=batchDestination;batchDestination=new Map();fn();const created=batchDestination;batchDestination=previous;flushLocal(created,parent);}
  function direct(parent,geo,material,pos,scale,rotation){const o=new THREE.Mesh(geo,material);if(pos)o.position.set(...pos);if(scale)o.scale.set(...scale);if(rotation)o.rotation.set(...rotation);o.castShadow=true;o.receiveShadow=true;parent.add(o);return vegetation.matchShadows(o);}
  function localSphere(parent,material,pos,scale){return direct(parent,new THREE.SphereGeometry(1,16,10),material,pos,scale);}
  function walkBox(id,minX,maxX,minZ,maxZ,extra={}){const c={type:'box',id,minX,maxX,minZ,maxZ,...extra};walkColliders.push(c);return c;}
  function spot(id,kind,title,prompt,x,y,z,radius=1.5,extra={}){const s={id,kind,title,prompt,x,y,z,radius,...extra};interactionSpots.push(s);return s;}
  function makeEnterableHouse(t,offset,scale=1){
    const p=roadAt(t,offset),x=p.x,z=p.z,y=groundHeight(x,z),w=8.1,d=6.9,front=z-d/2,back=z+d/2,fy=y+.42,entryY=y+.16,h=2.9,id='grandma-house';
    const houseGroup=new THREE.Group(),walls=new THREE.Group(),frontGroup=new THREE.Group(),roofGroup=new THREE.Group(),interior=new THREE.Group(),doorGroup=new THREE.Group();houseGroup.name='Grandmother farmhouse, fully enterable';walls.name='House walls with actual openings';frontGroup.name='House front occluder';roofGroup.name='Removable roof and ceiling';interior.name='Furnished tatami room';doorGroup.name='Sliding entrance doors';houseGroup.add(walls,frontGroup,roofGroup,interior,doorGroup);group.add(houseGroup);
    const tatamiRects=[];const tatami=mat(0xb5b58c,{roughness:.98}),tatamiBorder=mat(0x45594c),tile=mat(0xaaa598),linen=mat(0xd8c8af),ceramic=mat(0xe3d6b5,{roughness:.35}),tea=mat(0x635735,{roughness:.18}),radioWood=mat(0x654b35),speaker=mat(0x927e62),fanPaint=mat(0x8ba99b,{roughness:.52,metalness:.36});
    const glass=new THREE.MeshPhysicalMaterial({color:0xb8cfc2,transparent:true,opacity:.13,roughness:.1,metalness:.05,depthWrite:false,side:THREE.DoubleSide});
    // Full building shell: four thin walls, a real entrance aperture, and glazed windows.
    into(walls,()=>{
      box(M.stone,x,y-.04,z,w+.25,.18,d+.25);box(M.woodDark,x-w/2,fy-.12,z,.20,.56,d);box(M.woodDark,x+w/2,fy-.12,z,.20,.56,d);box(M.woodDark,x,fy-.12,back,w,.56,.20);
      box(M.wood,x,fy-.075,z+.715,w-.24,.15,d-1.43);box(M.wood,x-(w/2-.12+1.15)/2,fy-.075,front+.75,w/2-1.27,.15,1.48);box(M.wood,x+(w/2-.12+1.15)/2,fy-.075,front+.75,w/2-1.27,.15,1.48);box(tile,x,entryY-.035,front+.69,2.3,.07,1.4);box(M.woodDark,x,fy-.14,front+1.43,2.34,.28,.10);
      // Solid left wall and a large real window in the right wall.
      box(M.plaster,x-w/2,fy+h/2,z,.18,h,d);
      // The road looks onto the shaded timber siding under the western eave.
      const outside=x-w/2-.106;
      box(M.woodDark,outside,fy+.52,z,.031,1.10,d);
      for(let j=0;j<24;j++)box(M.wood,outside-.021,fy+.52,front+d*(j+.5)/24,.025,1.04,d/26);
      for(let j=0;j<=4;j++)box(M.woodDark,outside-.037,fy+h*.5,front+d*j/4,.086,h,.103);
      for(const y of [1.09,h-.22,h-.04])box(M.woodDark,outside-.06,fy+y,z,.13,.098,d+.16);
      box(M.wood,x-w/2+.11,fy+.42,z,.035,.78,d-.18);
      box(M.plaster,x+w/2,fy+.43,z,.18,.86,d);box(M.plaster,x+w/2,fy+2.52,z,.18,.76,d);box(M.plaster,x+w/2,fy+1.51,front+.85,.18,1.3,1.7);box(M.plaster,x+w/2,fy+1.51,back-.85,.18,1.3,1.7);
      // Back wall window frames a view across the fields.
      box(M.plaster,x,fy+.43,back,w,.86,.18);box(M.plaster,x,fy+2.52,back,w,.76,.18);box(M.plaster,x-w/2+1.1,fy+1.51,back,2.2,1.3,.18);box(M.plaster,x+w/2-1.1,fy+1.51,back,2.2,1.3,.18);
      for(let xx of [-w/2,0,w/2])box(M.woodDark,x+xx,fy+h/2,back,.14,h,.25);for(let zz of [front,z,back])box(M.woodDark,x+w/2,fy+h/2,zz,.25,h,.14);
      for(let xx=-1.8;xx<=1.8;xx+=.6)box(M.wood,x+xx,fy+1.51,back-.055,.035,1.34,.06);for(let yy of [.86,1.5,2.16])box(M.wood,x,fy+yy,back-.055,3.75,.045,.06);
      for(let zz=-1.7;zz<=1.7;zz+=.56)box(M.wood,x+w/2-.055,fy+1.51,z+zz,.06,1.34,.035);for(let yy of [.86,1.5,2.16])box(M.wood,x+w/2-.055,fy+yy,z,.06,.045,3.5);
      // Tatami mats with cloth borders; the entry remains a lower stone genkan.
      for(let row=0;row<3;row++)for(let column=0;column<3;column++){const mx=x-2.42+column*2.42,mz=front+2.25+row*1.42;tatamiRects.push({minX:mx-1.18,maxX:mx+1.18,minZ:mz-.68,maxZ:mz+.68});box(tatami,mx,fy+.007,mz,2.36,.014,1.36);box(tatamiBorder,mx-1.155,fy+.017,mz,.035,.006,1.36);box(tatamiBorder,mx+1.155,fy+.017,mz,.035,.006,1.36);}
    });
    direct(walls,new THREE.PlaneGeometry(3.65,1.26),glass,[x,fy+1.51,back-.015]).castShadow=false;direct(walls,new THREE.PlaneGeometry(3.45,1.26),glass,[x+w/2-.015,fy+1.51,z],null,[0,-Math.PI/2,0]).castShadow=false;windowMaterials.push(glass);
    into(frontGroup,()=>{
      // Timber hanger fixed to the front wall at the pendulum pivot.
      box(M.woodDark,x+1.15,fy+2.655,front-.265,.052,.062,.39);
      const sideW=w/2-.83;box(M.plaster,x-(w/2+.83)/2,fy+h/2,front,sideW,h,.18);box(M.plaster,x+(w/2+.83)/2,fy+h/2,front,sideW,h,.18);box(M.plaster,x,entryY+2.57,front,1.66,.74,.18);
      for(let xx of [-w/2,-.85,.85,w/2])box(M.woodDark,x+xx,entryY+1.48,front-.04,.13,2.96,.22);box(M.woodDark,x,entryY+2.2,front-.07,1.8,.14,.24);
      box(M.wood,x-2.45,fy+.42,front-.115,2.9,.78,.04);box(M.wood,x+2.45,fy+.42,front-.115,2.9,.78,.04);
    });
    into(roofGroup,()=>{roof(x,fy+h+.05,z,w+1.65,d+1.75,2.1);box(linen,x,fy+h-.045,z,w-.2,.065,d-.2);for(let xx of [-2.65,0,2.65])box(M.woodDark,x+xx,fy+h-.14,z,.15,.18,d-.12);});
    const panels=[];for(const side of [-1,1]){const panel=new THREE.Group();panel.position.set(x+side*.405,entryY+1.06,front-.025);doorGroup.add(panel);direct(panel,new THREE.BoxGeometry(.79,2.10,.055),M.wood,[0,0,0]);direct(panel,new THREE.BoxGeometry(.69,.92,.018),linen,[0,.43,-.037]);for(let i=-2;i<=2;i++)direct(panel,new THREE.BoxGeometry(.024,.96,.025),M.woodDark,[i*.135,.43,-.055]);direct(panel,new THREE.BoxGeometry(.025,.14,.035),M.metal,[-side*.27,-.03,-.06]);panels.push({object:panel,side});}
    const blocker=walkBox('grandma-house-door-blocker',x-.85,x+.85,front-.16,front+.16,{houseId:id,doorId:'grandma-house-door',enabled:true});
    walkBox(id+'-wall-left',x-w/2-.11,x-w/2+.11,front-.11,back+.11,{houseId:id});walkBox(id+'-wall-right',x+w/2-.11,x+w/2+.11,front-.11,back+.11,{houseId:id});walkBox(id+'-wall-back',x-w/2,x+w/2,back-.11,back+.11,{houseId:id});walkBox(id+'-front-left',x-w/2,x-.83,front-.11,front+.11,{houseId:id});walkBox(id+'-front-right',x+.83,x+w/2,front-.11,front+.11,{houseId:id});
    const cameraCutawayGroup=new THREE.Group();cameraCutawayGroup.name='Shadow-preserving camera cutaway';houseGroup.add(cameraCutawayGroup);cameraCutawayGroup.add(roofGroup,frontGroup);
    const house={id,name:'外婆的老屋',door:{x,y:entryY,z:front,heading:0,open:false,blockerId:blocker.id},bounds:{minX:x-w/2+.12,maxX:x+w/2-.12,minZ:front+.05,maxZ:back-.12},floorY:fy+.014,baseFloorY:fy,tatamiRects,entryY,entryBounds:{minX:x-1.15,maxX:x+1.15,minZ:front-.08,maxZ:front+1.43},insideSpawn:{x,y:fy+.014,z:front+1.9,heading:0},exitSpawn:{x,y:groundHeight(x,front-1.1),z:front-1.1,heading:Math.PI},roofGroup,frontGroup,cameraCutawayGroup,interior,group:houseGroup,doorGroup,panels,blocker,doorProgress:0,doorTarget:0};houses.push(house);colliders.push({x,z,radius:4.7,houseId:id,walkIgnore:true});
    // The entrance ramp rises less than 16 cm, then the genkan step is 27.4 cm.
    const rampStart=front-1.25,rampY=groundHeight(x,rampStart),rampP=[x-1,rampY,rampStart,x+1,rampY,rampStart,x-1,entryY,front+.06,x+1,entryY,front+.06];triangleMesh(rampP,[0,2,1,1,2,3],M.wood,[0,0,1,0,0,1,1,1]);walkSurfaces.push({type:'ramp',minX:x-1,maxX:x+1,minZ:rampStart,maxZ:front+.06,startY:rampY,endY:entryY,houseId:id});house.exitSpawn.y=rampY;
    const tableX=x-1.15,tableZ=z-.05;into(interior,()=>{
      box(M.wood,tableX,fy+.40,tableZ,1.55,.085,.96);for(let dx of [-.62,.62])for(let dz of [-.34,.34])box(M.woodDark,tableX+dx,fy+.21,tableZ+dz,.08,.40,.08);
      box(linen,tableX,fy+.05,tableZ-.95,.66,.09,.58);box(linen,tableX+.05,fy+.05,tableZ+.96,.66,.09,.58);box(M.wood,tableX+.12,fy+.465,tableZ-.03,.65,.035,.40);
      // An old wooden radio cabinet and a shallow shelf beside the window.
      box(M.wood,x+2.82,fy+.49,z+1.9,1.12,.98,.48);box(M.woodDark,x+2.82,fy+.995,z+1.9,1.18,.055,.53);box(M.wood,x-3.1,fy+1.5,z+1.85,1.35,.09,.36);
      // A pair of neatly placed shoes on the lowered entry tiles.
    });
    localSphere(interior,radioWood,[x-.61,entryY+.035,front+.66],[.080,.033,.15]);localSphere(interior,radioWood,[x-.40,entryY+.035,front+.66],[.080,.033,.15]);
    walkBox(id+'-tea-table',tableX-.78,tableX+.78,tableZ-.49,tableZ+.49,{houseId:id});walkBox(id+'-radio-cabinet',x+2.24,x+3.4,z+1.63,z+2.17,{houseId:id});
    const cupX=tableX+.03,cupZ=tableZ-.03;direct(interior,new THREE.CylinderGeometry(.075,.057,.07,20,1,true),ceramic,[cupX,fy+.52,cupZ]);direct(interior,new THREE.CircleGeometry(.067,24),tea,[cupX,fy+.552,cupZ],null,[-Math.PI/2,0,0]);localSphere(interior,ceramic,[tableX+.27,fy+.54,tableZ+.04],[.10,.072,.09]);direct(interior,new THREE.TorusGeometry(.065,.012,6,20),ceramic,[tableX+.32,fy+.55,tableZ+.04],null,[0,Math.PI/2,0]);direct(interior,new THREE.CylinderGeometry(.013,.024,.13,10),ceramic,[tableX+.19,fy+.59,tableZ+.04],null,[0,0,.75]);localSphere(interior,ceramic,[tableX+.27,fy+.62,tableZ+.04],[.061,.012,.055]);
    const steamMat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,uniforms:{opacity:{value:0}},vertexShader:'varying vec2 vSteam;void main(){vSteam=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',fragmentShader:'varying vec2 vSteam;uniform float opacity;void main(){float a=exp(-pow((vSteam.x-.5)*5.,2.))*smoothstep(0.,.2,vSteam.y)*(1.-smoothstep(.55,1.,vSteam.y));gl_FragColor=vec4(.93,.89,.79,a*opacity);}'}),steam=[];for(let j=0;j<3;j++)steam.push(direct(interior,new THREE.PlaneGeometry(.035,.22),steamMat,[cupX+(j-1)*.025,fy+.71,cupZ]));steam.forEach(o=>{o.name='Tea steam';o.castShadow=false;});interactiveProps.set(id+'-tea',{kind:'tea',steam,anchors:steam.map(o=>o.position.clone()),material:steamMat,last:-100});
    // An open photo album is modelled as paper leaves and a clothbound cover.
    const album=new THREE.Group();album.position.set(tableX-.44,fy+.465,tableZ+.12);interior.add(album);direct(album,new THREE.BoxGeometry(.43,.025,.29),mat(0x6c5044),[0,0,0]);const pageMat=mat(0xe9e0c6),pageLeft=direct(album,new THREE.BoxGeometry(.20,.008,.26),pageMat,[-.105,.018,0],null,[0,0,-.04]),pageRight=direct(album,new THREE.BoxGeometry(.20,.008,.26),pageMat,[.105,.018,0],null,[0,0,.04]);
    const photoMat=mat(0x7b9275);direct(album,new THREE.BoxGeometry(.145,.003,.17),photoMat,[-.105,.026,0]);direct(album,new THREE.BoxGeometry(.145,.003,.17),mat(0xb6a37b),[.105,.026,0]);for(let j=0;j<3;j++)direct(album,new THREE.BoxGeometry(.09,.004,.009),M.wood,[-.105,.030,.085+j*.012]);interactiveProps.set(id+'-album',{kind:'album',page:pageRight,open:true});
    const radio=new THREE.Group();radio.position.set(x+2.82,fy+1.17,z+1.88);interior.add(radio);direct(radio,new THREE.BoxGeometry(.63,.32,.25),radioWood,[0,0,0]);direct(radio,new THREE.BoxGeometry(.32,.22,.018),speaker,[-.12,0,-.137]);for(let j=-5;j<=5;j++)direct(radio,new THREE.BoxGeometry(.012,.22,.016),M.woodDark,[-.12+j*.025,0,-.15]);const dial=direct(radio,new THREE.BoxGeometry(.20,.065,.021),mat(0xb6a37c,{emissive:0xc67f38,emissiveIntensity:.08}),[.19,.076,-.143]);for(let k=-3;k<=3;k++)direct(radio,new THREE.BoxGeometry(.006,.035,.015),M.cream,[.19+k*.023,.075,-.158]);const knob=direct(radio,new THREE.CylinderGeometry(.032,.032,.022,16),M.cream,[.20,-.08,-.15],null,[Math.PI/2,0,0]);interactiveProps.set(id+'-radio',{kind:'radio',dial,knob,active:false});
    // A running table fan, with a real cage, three blades and a slowly oscillating head.
    const fan=new THREE.Group();fan.position.set(x+2.10,fy,z+.95);interior.add(fan);localSphere(fan,fanPaint,[0,.04,0],[.22,.04,.17]);direct(fan,new THREE.CylinderGeometry(.034,.045,.66,12),fanPaint,[0,.36,0]);const fanHead=new THREE.Group();fanHead.position.set(0,.79,0);fan.add(fanHead);direct(fanHead,new THREE.TorusGeometry(.25,.008,6,40),M.metal,[0,0,0]);direct(fanHead,new THREE.TorusGeometry(.18,.004,5,32),M.metal,[0,0,-.015]);for(let k=0;k<12;k++){const a=k*Math.PI/6;direct(fanHead,new THREE.BoxGeometry(.49,.006,.006),M.metal,[0,0,-.028],null,[0,0,a]);}const fanBlades=new THREE.Group();fanHead.add(fanBlades);for(let k=0;k<3;k++)localSphere(fanBlades,fanPaint,[Math.cos(k*2.094)*.115,Math.sin(k*2.094)*.115,.018],[.105,.046,.018]).rotation.z=k*2.094;localSphere(fanHead,fanPaint,[0,0,-.045],[.052,.052,.026]);walkColliders.push({type:'circle',x:x+2.1,z:z+.95,radius:.23,houseId:id,id:id+'-fan'});interactiveProps.set(id+'-fan',{kind:'fan',blades:fanBlades,head:fanHead});
    // Warm local light stays present when the camera removes the roof.
    const lampY=fy+2.42;direct(interior,new THREE.CylinderGeometry(.12,.24,.20,20,1,true),ceramic,[x, lampY,z],null);direct(interior,new THREE.CylinderGeometry(.007,.007,.42,6),M.woodDark,[x,lampY+.31,z]);const bulbMat=mat(0xffe4a8,{emissive:0xffcf87,emissiveIntensity:2});localSphere(interior,bulbMat,[x,lampY-.06,z],[.065,.065,.065]);const light=new THREE.PointLight(0xffd29b,14,12,2);light.position.set(x,lampY-.15,z);light.userData.houseId=id;group.add(light);interiorLights.push(light);
    // A transparent glass wind chime and paper strip above the entrance.
    const chime=new THREE.Group();chime.name='Glass wind chime';
    chime.position.set(x+1.15,fy+2.625,front-.38);group.add(chime);
    direct(chime,new THREE.CylinderGeometry(.002,.002,.338,5),M.woodDark,[0,-.169,0]);
    const bellGlass=new THREE.MeshPhysicalMaterial({color:0x98d8d9,transparent:true,
      opacity:.43,roughness:.12,metalness:.1,depthWrite:false,side:THREE.DoubleSide});
    // A glass rim and a small sky glint remain visible under the eaves.
    bellGlass.onBeforeCompile=s=>{
      s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
        float rim=1.-abs(dot(normal,normalize(vViewPosition)));
        float glint=smoothstep(.979,.999,dot(normal,normalize(vec3(-.36,.48,.79))));
        float lightLevel=clamp(dot(outgoingLight,vec3(.8)),.06,1.);
        outgoingLight+=lightLevel*(vec3(.61,.92,.97)*rim*rim+vec3(2.3)*glint);
        diffuseColor.a+=.37*rim+.19*glint;
        #include <opaque_fragment>`);
    };
    direct(chime,new THREE.SphereGeometry(.062,24,14,0,Math.PI*2,0,Math.PI*.68),
      bellGlass,[0,-.28,0]).castShadow=false;
    direct(chime,new THREE.SphereGeometry(.012,8,6),mat(0xa63a28),[0,-.332,0]);
    // A tiny painted paper strip, pinned under the glass. Just 18 vertices.
    const [card,ink]=makeCanvas(64,256);
    ink.fillStyle='#fff3d5';ink.fillRect(0,0,64,256);
    ink.fillStyle='#c95c40';ink.beginPath();ink.arc(37,54,13,0,Math.PI*2);ink.fill();
    ink.strokeStyle='#348987';ink.lineWidth=4;
    for(let i=0;i<4;i++){
      ink.beginPath();ink.moveTo(-5,170+18*i);ink.bezierCurveTo(33,145+18*i,25,187+18*i,70,150+18*i);ink.stroke();
    }
    const paper=direct(chime,new THREE.PlaneGeometry(.047,.228,1,8).translate(0,-.114,0),
      mat(0xffffff,{map:texture(card),side:THREE.DoubleSide}),[0,-.344,0]);
    paper.name='Wind chime strip';
    paper.geometry.attributes.position.setUsage(THREE.DynamicDrawUsage);
    paper.geometry.attributes.normal.setUsage(THREE.DynamicDrawUsage);
    paper.geometry.boundingSphere=new THREE.Sphere(V(0,0,0),.255);
    interactiveProps.set(id+'-windchime',{kind:'windchime',object:chime,paper,
      lean:new THREE.Vector2(),velocity:new THREE.Vector2(),tail:new THREE.Vector2(),tailVelocity:new THREE.Vector2()});
    spot(id+'-door','door','外婆的老屋','打开木门',x,entryY+.7,front-1.0,1.8,{houseId:id,lookAt:{x,y:entryY+.9,z:front}});spot(id+'-tea','tea','一杯温热的麦茶','喝口麦茶，听听窗外的风',tableX,fy+.5,tableZ-.86,1.3,{houseId:id,colliderId:id+'-tea-table',lookAt:{x:tableX,y:fy+.5,z:tableZ}});spot(id+'-album','album','旧相册','翻开那年夏天的照片',tableX-.5,fy+.5,tableZ+.74,1.3,{houseId:id,colliderId:id+'-tea-table',lookAt:{x:tableX,y:fy+.5,z:tableZ}});spot(id+'-radio','radio','木壳收音机','转动旋钮，听听旧日声音',x+2.7,fy+1.2,z+1.1,1.25,{houseId:id,colliderId:id+'-radio-cabinet',lookAt:{x:x+2.82,y:fy+1.17,z:z+1.88}});spot(id+'-windchime','windchime','檐下风铃','轻轻碰一下风铃',x+1.15,entryY+1,front-.75,1.35,{houseId:id,lookAt:{x:x+1.15,y:fy+2.36,z:front-.24}});
    // Keep the verified canal crossing, now aligned with a short garden approach.
    const b=roadAt(t,-3.65),nx=Math.cos(p.yaw),nz=-Math.sin(p.yaw),dx=Math.sin(p.yaw),dz=Math.cos(p.yaw);for(let j=-5;j<=5;j++)box(M.wood,b.x+nx*j*.18,b.y-.03,b.z+nz*j*.18,.17,.08,1.8,p.yaw);footbridges.push({x:b.x,z:b.z,nx,nz,dx,dz,height:b.y+.01});
    const curve=new THREE.CatmullRomCurve3([V(b.x-nx,b.y,b.z-nz),V(x+2.3,groundHeight(x+2.3,front-1.1),front-1.1),V(x,groundHeight(x,front-1.1),front-1.1)]);for(let i=0;i<9;i++){const q=curve.getPoint(i/8),h0=groundHeight(q.x,q.z);box(M.stone,q.x,h0-.025,q.z,.67,.05,.48,(rand()-.5)*.2);}
    return {...p,houseId:id};
  }

  function house(t,offset,scale=1){if(Math.abs(t-.075)<.00001)return makeEnterableHouse(t,offset,scale);const p=roadAt(t,offset),x=p.x,z=p.z,y=groundHeight(x,z),w=8.1*scale,d=6.9*scale,h=4.15*scale;colliders.push({x,z,radius:Math.max(w,d)*.58});box(M.stone,x,y+.2,z,w+.6,.4,d+.6);box(M.plaster,x,y+h/2+.35,z,w,h,d);for(let side of [-1,1]){const zz=z+side*(d/2+.035);box(M.woodDark,x,y+1.35,z+side*(d/2+.06),w,2,.14);for(let xx=-w/2;xx<=w/2;xx+=.25)box(M.wood,x+xx,y+1.34,zz+side*.065,.035,2,.035);for(let xx of [-w/2,-w*.23,w*.23,w/2])box(M.woodDark,x+xx,y+h/2+.35,zz+side*.13,.15,h,.13);for(let xx of [-w*.29,w*.29]){box(M.woodDark,x+xx,y+2.62*scale,zz+side*.13,1.95*scale,1.74*scale,.13);box(M.window,x+xx,y+2.62*scale,zz+side*.21,1.72*scale,1.50*scale,.04);for(let k=-3;k<=3;k++)box(M.wood,x+xx+k*.235*scale,y+2.62*scale,zz+side*.25,.036,1.55*scale,.035);for(let k of [-.37,.37])box(M.wood,x+xx,y+(2.62+k)*scale,zz+side*.25,1.76*scale,.033,.035);}}
    for(let xx of [-w/2,w/2]){box(M.woodDark,x+xx,y+h/2+.35,z,.13,h,d);for(let j=-d/2;j<d/2;j+=.26)box(M.wood,x+xx+(xx>0?.075:-.075),y+1.4,z+j,.03,2.1,.035);}
    roof(x,y+h+.32,z,w+1.75,d+1.9,2.25*scale);box(M.woodDark,x,y+1.25*scale,z-d/2-.15,1.25*scale,2.3*scale,.13);for(let k=-3;k<=3;k++)box(M.wood,x+k*.16,y+1.3,z-d/2-.235,.025,2.0,.025);
    box(M.wood,x,y+.35,z-d/2-.35,w+.5,.22,.9);for(let xx of [-w/2,w/2])box(M.woodDark,x+xx,y+1.9,z-d/2-.7,.13,3.1,.13);box(M.roof,x,y+3.34,z-d/2-.55,w+1.1,.12,1.8,0,.09);for(let j=0;j<4;j++)rock(x-w/2-.3+j*.9,y+.12,z-d/2-2.4,.48,.17,.38,M.stone);
    // A narrow footbridge crosses the stone ditch to the front door.
    if(t<.24){const b=roadAt(t,-3.65),nx=Math.cos(p.yaw),nz=-Math.sin(p.yaw),dx=Math.sin(p.yaw),dz=Math.cos(p.yaw);for(let j=-5;j<=5;j++)box(M.wood,b.x+nx*j*.18,b.y-.03,b.z+nz*j*.18,.17,.08,1.8,p.yaw);footbridges.push({x:b.x,z:b.z,nx,nz,dx,dz,height:b.y+.01});}return p;
  }
  const farm=house(.075,-10.5,1),farm2=house(.16,12,.87),farm3=house(.20,16,.8);house(.63,12,.8);
  // Hydrangeas and tiny verge flowers have actual petals and leaves.
  const floretGeo=new THREE.SphereGeometry(1,6,4),florets=[];for(let b=0;b<7;b++){const bx=farm.x-5.1+b*1.5,bz=farm.z-4.9,by=groundHeight(bx,bz);if(Math.abs(bx-farm.x)<1.5)continue;for(let k=0;k<45;k++){const a=rand()*6.28,t=Math.acos(2*rand()-1),r=.35+rand()*.16;florets.push({x:bx+Math.sin(t)*Math.cos(a)*r,y:by+.8+Math.cos(t)*r,z:bz+Math.sin(t)*Math.sin(a)*r,sx:.07,sy:.045,sz:.07,color:k%2?0xaaaee0:0xcac3ed});}}instances(floretGeo,M.flower,florets,V(farm.x,0,farm.z),90);
  const daisyGeo=new THREE.BufferGeometry(),dp=[],dc=[];for(let j=0;j<6;j++){let a=j*Math.PI/3,c=Math.cos(a),s=Math.sin(a);dp.push(c*.025,.42,s*.025,c*.085-s*.025,.425,s*.085+c*.025,c*.10+s*.025,.42,s*.10-c*.025);for(let k=0;k<3;k++)dc.push(.95,.94,.81);}dp.push(-.025,.428,-.022,.026,.428,-.022,0,.428,.028);for(let k=0;k<3;k++)dc.push(.83,.65,.18);// Two slender crossed stems keep the flower attached to the verge.
  for(let j=0;j<2;j++){
    const x=j?.005:0,z=j?0:.005;
    dp.push(-x,0,-z,x,0,z,.45*x,.424,.45*z, -x,0,-z,.45*x,.424,.45*z,-.45*x,.424,-.45*z);
    for(let k=0;k<6;k++)dc.push(.18,.31,.06);
  }
  daisyGeo.setAttribute('position',new THREE.Float32BufferAttribute(dp,3));daisyGeo.setAttribute('color',new THREE.Float32BufferAttribute(dc,3));daisyGeo.computeVertexNormals();const daisyMat=mat(0xffffff,{vertexColors:true,side:THREE.DoubleSide}),daisies=[];vegetation.bindWind(daisyMat,'daisy',.115);for(let i=0;i<1050;i++){const p=roadAt(rand()*.3,(rand()<.5?1:-1)*(1.8+rand()*1.1)),s=.5+rand()*.8;daisies.push({x:p.x,y:groundHeight(p.x,p.z),z:p.z,ry:rand()*6.28,sx:s,sy:s,sz:s});}instances(daisyGeo,daisyMat,daisies,V(45,0,-90),110);
  // Weathered poles, ceramic insulators, and slightly sagging black wires.
  const poles=[];for(let t=.022;t<.97;t+=.09){const p=roadAt(t,3.2),y=groundHeight(p.x,p.z);p.y=y;poles.push(p);taperedBranch([V(p.x,y,p.z),V(p.x,y+8.6,p.z)],.15,.105,M.stone,10,1);box(M.metal,p.x,y+7.65,p.z,2.3,.10,.12,p.yaw);for(let j of [-1,0,1]){const n=V(Math.cos(p.yaw),0,-Math.sin(p.yaw));for(let k=0;k<3;k++)rock(p.x+n.x*j*.85,y+7.9+k*.065,p.z+n.z*j*.85,.085,.034,.085,M.cream);}colliders.push({x:p.x,z:p.z,radius:.24});}
  const wires=[],sag=[];
  for(let i=0;i<poles.length-1;i++){
    const a=poles[i],b=poles[i+1];
    for(let j of [-1,0,1])for(let k=0;k<18;k++)for(let t of [k/18,(k+1)/18]){
      const weight=Math.sin(t*Math.PI);
      wires.push(a.x+(b.x-a.x)*t+j*.8,a.y+8.08+(b.y-a.y)*t-weight*1.1,a.z+(b.z-a.z)*t);
      sag.push(weight);
    }
  }
  const wireG=new THREE.BufferGeometry();
  wireG.setAttribute('position',new THREE.Float32BufferAttribute(wires,3));
  wireG.setAttribute('windWeight',new THREE.Float32BufferAttribute(sag,1));
  const wireMat=new THREE.LineBasicMaterial({color:0x323b36,transparent:true,opacity:.86});
  vegetation.bindWind(wireMat,'lines',.014);
  group.add(new THREE.LineSegments(wireG,wireMat));
  // Roadside destinations use the same gently graded riding loop.
  const shrine=roadAt(.58,9),sy=groundHeight(shrine.x,shrine.z);box(M.stone,shrine.x,sy+.24,shrine.z,5.5,.48,4.6);for(let xx of [-2,2])for(let zz of [-1.6,1.6])box(M.woodDark,shrine.x+xx,sy+1.9,shrine.z+zz,.2,3.2,.2);roof(shrine.x,sy+3.6,shrine.z,6,5.4,1.8);box(M.wood,shrine.x,sy+1.8,shrine.z+1.6,4.1,2.6,.15);colliders.push({x:shrine.x,z:shrine.z,radius:3});
  const bridge=roadAt(.425);for(let j=-4;j<=4;j++){const p=roadAt(.425+j*.0006);box(M.wood,p.x,farmHeight(p.x,p.z)+.045,p.z,3.2,.04,.36,p.yaw);}for(let side of [-1,1]){const a=roadAt(.421,side*1.85),b=roadAt(.429,side*1.85);rod(M.wood,V(a.x,a.y+.9,a.z),V(b.x,b.y+.9,b.z),.045);for(let p of [a,b])rod(M.woodDark,V(p.x,p.y,p.z),V(p.x,p.y+1.0,p.z),.065);}
  // Small outdoor discoveries make a walk worthwhile after parking the bicycle.
  const pumpX=farm.x+6.0,pumpZ=farm.z-1.2,pumpY=groundHeight(pumpX,pumpZ),pumpColor=mat(0x587d6d,{metalness:.42,roughness:.64}),pumpGroup=new THREE.Group();group.add(pumpGroup);
  direct(pumpGroup,new THREE.CylinderGeometry(.055,.075,.66,14),pumpColor,[pumpX,pumpY+.37,pumpZ]);direct(pumpGroup,new THREE.CylinderGeometry(.10,.12,.07,14),pumpColor,[pumpX,pumpY+.08,pumpZ]);direct(pumpGroup,new THREE.CylinderGeometry(.029,.034,.31,12),pumpColor,[pumpX+.15,pumpY+.62,pumpZ],null,[0,0,Math.PI/2]);direct(pumpGroup,new THREE.CylinderGeometry(.029,.029,.13,12),pumpColor,[pumpX+.29,pumpY+.56,pumpZ]);const pumpHandle=new THREE.Group();pumpHandle.position.set(pumpX,pumpY+.76,pumpZ);pumpGroup.add(pumpHandle);direct(pumpHandle,new THREE.BoxGeometry(.42,.035,.045),M.woodDark,[-.18,.035,0],null,[0,0,-.28]);direct(pumpHandle,new THREE.CylinderGeometry(.022,.022,.18,10),M.wood,[-.38,.09,0],null,[Math.PI/2,0,0]);
  direct(pumpGroup,new THREE.CylinderGeometry(.16,.13,.24,18,1,true),M.metal,[pumpX+.29,pumpY+.13,pumpZ]);direct(pumpGroup,new THREE.CircleGeometry(.14,20),water,[pumpX+.29,pumpY+.17,pumpZ],null,[-Math.PI/2,0,0]);const pumpStream=direct(pumpGroup,new THREE.CylinderGeometry(.012,.009,.34,8),water,[pumpX+.29,pumpY+.36,pumpZ]);pumpStream.name='Pump stream';pumpStream.geometry.translate(0,-.17,0);pumpStream.position.y+=.17;pumpStream.visible=false;colliders.push({x:pumpX,z:pumpZ,radius:.25,id:'garden-pump-body'});interactiveProps.set('garden-pump',{kind:'pump',handle:pumpHandle,stream:pumpStream,last:-100});spot('garden-pump','pump','老式压水井','压一压手柄，汲一桶井水',pumpX-.55,pumpY+.6,pumpZ+.3,1.4,{colliderId:'garden-pump-body',lookAt:{x:pumpX,y:pumpY+.7,z:pumpZ}});
  const gardenX=pumpX+2.7,gardenZ=pumpZ+1.6,gardenY=groundHeight(gardenX,gardenZ);box(M.wood,gardenX,gardenY+.16,gardenZ,1.95,.32,1.02);box(M.earth,gardenX,gardenY+.31,gardenZ,1.80,.05,.87);for(let j=0;j<5;j++){const f=direct(group,cosmosGeos[j%3],cropMat,[gardenX-.7+j*.35,gardenY+.33,gardenZ],[.6,.6,.6]);}walkBox('garden-planter',gardenX-1,gardenX+1,gardenZ-.53,gardenZ+.53);const wateringStream=direct(group,new THREE.CylinderGeometry(.012,.03,.65,8),water,[gardenX,gardenY+.8,gardenZ],null,[0,0,.55]);wateringStream.name='Watering stream';wateringStream.geometry.translate(0,-.325,0);
  wateringStream.position.add(V(0,.325,0).applyQuaternion(wateringStream.quaternion));wateringStream.visible=false;interactiveProps.set('garden-watering',{kind:'waterflowers',stream:wateringStream,last:-100});spot('garden-watering','waterflowers','院角的小花圃','给门前的花浇一点水',gardenX,gardenY+.6,gardenZ-.96,1.5,{colliderId:'garden-planter',lookAt:{x:gardenX,y:gardenY+.6,z:gardenZ}});
  const flowerPlot=fields.find(f=>f.crop==='cosmos'),pickX=flowerPlot.x+flowerPlot.w/2+.42,pickZ=flowerPlot.z-flowerPlot.d/2+2.7,pickY=groundHeight(pickX,pickZ);const pickFlower=direct(group,cosmosGeos[0],cropMat,[pickX-.12,pickY,pickZ],[1,1,1]);interactiveProps.set('cosmos-keepsake',{kind:'collect',object:pickFlower,picked:false});spot('cosmos-keepsake','collect','一朵波斯菊','摘一朵花，夹进夏日手账',pickX+.35,pickY+.6,pickZ,1.5,{crop:'cosmos',lookAt:{x:pickX-.12,y:pickY+.6,z:pickZ}});
  const benchP=roadAt(.035,4.7),benchY=groundHeight(benchP.x,benchP.z);box(M.wood,benchP.x,benchY+.46,benchP.z,1.85,.09,.47);for(let xx of [-.72,.72])box(M.woodDark,benchP.x+xx,benchY+.22,benchP.z,.09,.44,.34);box(M.wood,benchP.x,benchY+.80,benchP.z-.22,1.85,.12,.08);box(M.wood,benchP.x,benchY+1.0,benchP.z-.22,1.85,.12,.08);walkBox('shade-bench',benchP.x-.96,benchP.x+.96,benchP.z-.31,benchP.z+.28);spot('shade-bench-rest','rest','树荫下的长凳','歇一会儿，听听田间的风',benchP.x,benchY+.55,benchP.z+.84,1.55,{lookAt:{x:benchP.x,y:benchY+.55,z:benchP.z},sitPosition:{x:benchP.x,y:benchY+.51,z:benchP.z,heading:0}});
  const skipX=pond.x+pond.rx+1.6,skipZ=pond.z+4,skipY=groundHeight(skipX,skipZ),ripples=[];for(let j=0;j<3;j++){const m=new THREE.MeshBasicMaterial({color:0xdde7d1,transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide}),ring=direct(group,new THREE.RingGeometry(.19,.21,40),m,[pond.x+pond.rx-4-j*3.2,pond.h+.047,pond.z+3-j*.4],null,[-Math.PI/2,0,0]);ring.name='Pond ripple '+j;ripples.push(ring);}const skippingStone=localSphere(group,M.stone,[skipX,skipY+.6,skipZ],[.035,.025,.035]);skippingStone.visible=false;interactiveProps.set('pond-skipstone',{kind:'skipstone',ripples,anchors:ripples.map(o=>o.position.clone()),stone:skippingStone,last:-100,start:V(skipX,skipY+.65,skipZ)});spot('pond-skipstone','skipstone','池塘边的扁石头','挑一块石头，打个水漂',skipX,skipY+.4,skipZ,1.8,{lookAt:{x:pond.x+pond.rx-4,y:pond.h,z:pond.z+3}});

  // Low meadow cover fills the open ground between cultivated plots and the forest edge.
  const meadowBins=new Map();let meadowCount=0;for(let attempt=0;attempt<65000&&meadowCount<12000;attempt++){const x=(rand()-.5)*280,z=(rand()-.5)*280;if(Math.hypot(x,z)>137)continue;const ri=roadInfo(x,z);if(ri.distance<3.4)continue;if(fields.some(f=>Math.abs(x-f.x)<f.w/2+.7&&Math.abs(z-f.z)<f.d/2+.7))continue;if(colliders.some(c=>Math.hypot(x-c.x,z-c.z)<c.radius+1.1))continue;const sample=sampleGround(x,z);if(sample.surface!=='grass'||sample.height>5)continue;const gx=Math.floor((x+140)/70),gz=Math.floor((z+140)/70),key=gx+','+gz;if(!meadowBins.has(key))meadowBins.set(key,{x:gx*70-105,z:gz*70-105,p:[]});const scale=.3+rand()*.35;meadowBins.get(key).p.push({x,y:groundHeight(x,z),z,ry:rand()*6.28,sx:scale*(.85+rand()*.4),sy:scale,sz:scale,color:new THREE.Color().setRGB(.87+rand()*.13,.9+rand()*.1,.83+rand()*.17)});meadowCount++;}for(const cell of meadowBins.values())vegetation.addGrass(cell.p);
  // Final merged static geometry keeps detailed architecture and branches inexpensive to submit.
  batches.forEach((geos,material)=>{
    const n=geos.reduce((s,g)=>s+g.attributes.position.array.length,0);
    const p=new Float32Array(n),norm=new Float32Array(n),uv=new Float32Array(n/3*2);
    const weights=material===M.bark?new Uint8Array(n/3):null;
    let off=0,uo=0;
    for(const g of geos){
      const a=g.attributes.position.array;
      if(weights){
        const flex=g.userData.treeFlex;
        for(let j=0;j<a.length;j+=3)weights[(off+j)/3]=Math.round(255*flex(a[j],a[j+1],a[j+2]));
      }
      p.set(a,off);norm.set(g.attributes.normal.array,off);
      if(g.attributes.uv)uv.set(g.attributes.uv.array,uo);
      off+=a.length;uo+=g.attributes.position.count*2;g.dispose();
    }
    const g=new THREE.BufferGeometry();
    if(weights)g.setAttribute('windWeight',new THREE.BufferAttribute(weights,1,true));
    g.setAttribute('position',new THREE.BufferAttribute(p,3));
    g.setAttribute('normal',new THREE.BufferAttribute(norm,3));
    g.setAttribute('uv',new THREE.BufferAttribute(uv,2));
    const m=mesh(g,material);m.castShadow=true;vegetation.matchShadows(m);
  });
  batches.clear(); // The merged meshes own their buffers. Release temporary geometries.
  const landmarkDefs=[['青禾旧舍',.075,'穿过树荫与石渠，沿着旧木屋慢慢骑行'],['稻浪田埂',.23,'近处是成熟稻穗，远处是层层林山'],['溪水小桥',.425,'木桥下的水面映着天光'],['山间小社',.58,'停在树下，看山坡上的小社与风'],['暮色池塘',.83,'静水、老树，以及归途的光']];landmarkDefs.forEach(([name,t,description])=>{const p=roadAt(t);landmarks.push({name,x:p.x,z:p.z,description});});
  // Walking uses the actual entry ramp, lower genkan, and raised tatami floor.
  for(let i=0;i<colliders.length;i++){const c=colliders[i];if(c.walkIgnore)continue;walkColliders.push({type:'circle',...c,id:c.id||'outdoor-'+i});}
  function getWalkGround(x,z){for(const house of houses){const b=house.bounds;if(x>=b.minX&&x<=b.maxX&&z>=b.minZ&&z<=b.maxZ){const e=house.entryBounds;if(x>=e.minX&&x<=e.maxX&&z>=e.minZ&&z<=e.maxZ)return {height:house.entryY,houseId:house.id,surface:'stone'};const onMat=house.tatamiRects.some(t=>x>=t.minX&&x<=t.maxX&&z>=t.minZ&&z<=t.maxZ);return {height:house.baseFloorY+(onMat?.014:0),houseId:house.id,surface:onMat?'tatami':'wood'};}}for(const s of walkSurfaces)if(x>=s.minX&&x<=s.maxX&&z>=s.minZ&&z<=s.maxZ){const t=clamp((z-s.minZ)/(s.maxZ-s.minZ),0,1);return{height:s.startY+(s.endY-s.startY)*t,houseId:null,surface:'wood'};}const base=sampleGround(x,z);for(const f of fields)if(['cosmos','sunflower','vegetable','golden'].includes(f.crop)&&Math.abs(x-f.x)<f.w/2-.2&&Math.abs(z-f.z)<f.d/2-.2){base.surface='soil';break;}return{...base,houseId:null};}
  function setDoorOpen(houseId,open){const h=houses.find(x=>x.id===houseId);if(!h)return false;h.door.open=!!open;h.doorTarget=open?1:0;h.blocker.enabled=!open;return h.door.open;}
  function cutaway(target,enabled){target.traverse(o=>{if(!o.isMesh)return;if(enabled){if(!o.userData.originalCutawayMaterial){o.userData.originalCutawayMaterial=o.material;const clone=m=>{const c=m.clone();c.colorWrite=false;c.depthWrite=false;return c;};o.userData.cutawayMaterial=Array.isArray(o.material)?o.material.map(clone):clone(o.material);}o.material=o.userData.cutawayMaterial;}else if(o.userData.originalCutawayMaterial)o.material=o.userData.originalCutawayMaterial;});}
  function setIndoor(houseId){activeIndoorId=houses.some(h=>h.id===houseId)?houseId:null;for(const h of houses)cutaway(h.cameraCutawayGroup,h.id===activeIndoorId);return activeIndoorId;}
  function setInteractionState(id,active){const p=interactiveProps.get(id);if(!p)return false;if(p.kind==='radio'){p.active=!!active;p.dial.material.emissiveIntensity=p.active?.65:.06;p.knob.rotation.z=p.active?.48:0;return true;}if(p.kind==='collect'){p.picked=!!active;p.object.visible=!p.picked;return true;}return false;}
  function interact(id){const s=interactionSpots.find(x=>x.id===id);if(!s)return{ok:false,title:'这里很安静',text:'沿着田埂再走走吧。'};const prop=interactiveProps.get(id),now=wind.time.value;const result={ok:true,id,kind:s.kind,title:s.title,houseId:s.houseId||null,modal:false};
    if(s.kind==='door'){const h=houses.find(h=>h.id===s.houseId),open=setDoorOpen(s.houseId,!h.door.open);return{...result,open,text:open?'木门轻轻滑开，屋里有淡淡的榻榻米香。':'轻轻带上门，把夏日的风留在檐下。'};}
    if(s.kind==='tea'){prop.last=now;return{...result,text:'麦茶暖暖的，带一点烘焙的香气。阳菜子捧着杯子，听窗外的风吹过稻田。',duration:3};}
    if(s.kind==='album')return{...result,modal:true,text:'旧相册 · 夏日的一页\n\n照片里，阳菜子还够不到自行车的车把。外婆站在田埂边，手里是一顶宽檐草帽。\n\n背面只写了一行小字：\n「慢慢来，路上的花也要看看。」\n\n窗外还是那片稻田，风铃响了一声。'};
    if(s.kind==='radio'){prop.active=!prop.active;return{...result,active:prop.active,text:prop.active?'收音机亮起暖橙色的小灯，旧日的旋律在屋里轻轻响起。':'旋律慢慢停下，只剩电扇和窗外的风。'};}
    if(s.kind==='pump'){prop.last=now;return{...result,text:'压水井咕噜响了一声，清凉的井水落进小桶里。',effect:'water'};}
    if(s.kind==='waterflowers'){prop.last=now;return{...result,text:'水珠顺着叶子滑下，泥土的气味慢慢散开。门前的花看起来精神了一点。'};}
    if(s.kind==='collect'){if(!prop.picked){prop.picked=true;prop.object.visible=false;}return{...result,item:'cosmos',text:'阳菜子挑了一朵淡粉色的波斯菊，把它轻轻夹进夏日手账。'};}
    if(s.kind==='skipstone'){prop.last=now;return{...result,text:'一下、两下、三下——小石头在池塘上留下三圈涟漪。'};}
    if(s.kind==='windchime'){prop.velocity.x=1.9;prop.tailVelocity.x=-2.4;return{...result,text:'叮——玻璃风铃轻轻响起。纸签跟着风晃了晃。'};}
    if(s.kind==='rest')return{...result,text:'树荫很凉。阳菜子在长凳旁歇一会儿，看稻穗一层层地伏下又抬起。',sitPosition:s.sitPosition,duration:5};
    return{...result,text:'把这个小小的夏日片刻收进手账。'};
  }
  // Spatial audio samples the actual irrigation channel and pond shore.
  // Quiet paddy water is deliberately excluded from the running-water source.
  const canalSoundEnds=[roadAt(0,-3.65),roadAt(180/750,-3.65)];
  function getSoundEnvironment(x,z,heading=0){const ri=roadInfo(x,z);let sx,sz;
    if(ri.index<=180){sx=ri.x-ri.nx*3.65;sz=ri.z-ri.nz*3.65;}
    else{const a=canalSoundEnds[0],b=canalSoundEnds[1],e=Math.hypot(x-a.x,z-a.z)<Math.hypot(x-b.x,z-b.z)?a:b;sx=e.x;sz=e.z;}
    let waterDistance=Math.max(0,Math.hypot(x-sx,z-sz)-.57),waterKind='canal',waterStrength=1;
    const angle=Math.atan2((z-pond.z)/pond.rz,(x-pond.x)/pond.rx),px=pond.x+Math.cos(angle)*pond.rx,pz=pond.z+Math.sin(angle)*pond.rz,pd=Math.hypot(x-px,z-pz);
    if(pd<waterDistance){waterDistance=pd;sx=px;sz=pz;waterKind='pond';waterStrength=.28;}
    const ground=getWalkGround(x,z),vegetation=ground.houseId?0:['grass','soil','mud'].includes(ground.surface)?1:.48;
    return{waterDistance,waterPan:clamp(-Math.sin(Math.atan2(sx-x,sz-z)-heading)*.85,-1,1),waterKind,waterStrength,vegetation,surface:ground.surface};
  }
  windowMaterials.push(M.window);M.window.emissive.set(0xffc58b);
  function spring2(q,v,x,z,omega,drag,dt){
    v.x+=((x-q.x)*omega*omega-drag*v.x)*dt;
    v.y+=((z-q.y)*omega*omega-drag*v.y)*dt;
    q.addScaledVector(v,dt);
  }
  function updateChime(p,t,dt,flow,force){
    if(!(dt>0))return;
    const h=Math.min(dt,.125),steps=Math.ceil(h*120),step=h/steps;
    const flutter=force*(.09*Math.sin(t*15)+.06*Math.sin(t*22.3));
    const lean=force*(.215+.035*Math.sin(t*5.3)),drag=force*(.85+.13*Math.sin(t*8.7));
    for(let j=0;j<steps;j++){
      spring2(p.lean,p.velocity,flow.x*lean,flow.y*lean,7.8,5.5,step);
      spring2(p.tail,p.tailVelocity,flow.x*drag-flow.y*flutter-p.velocity.x*.12,
              flow.y*drag+flow.x*flutter-p.velocity.y*.12,14.5,16,step);
    }
    p.object.rotation.set(-p.lean.y,0,p.lean.x);
    // Integrate unit tangents so the paper can curl without stretching.
    const g=p.paper.geometry,a=g.attributes.position;
    let x=0,y=0,z=0,dx=0,dz=0;
    for(let i=0;i<=8;i++){
      const u=i/8;
      if(i){
        const ripple=force*u*Math.sin(t*18-5*u)*.19;
        dx=p.tail.x*(.54+1.24*u)-flow.y*ripple;dz=p.tail.y*(.54+1.24*u)+flow.x*ripple;
        const segment=.0285/Math.sqrt(1+dx*dx+dz*dz);
        x+=dx*segment;y-=segment;z+=dz*segment;
      }
      const twist=force*u*(.72*flow.x+.5*Math.sin(t*10-3*u));
      const wx=Math.cos(twist),wz=Math.sin(twist),wy=dx*wx+dz*wz;
      const width=.0235/Math.sqrt(1+wy*wy);
      a.setXYZ(i*2,x-width*wx,y-width*wy,z-width*wz);
      a.setXYZ(i*2+1,x+width*wx,y+width*wy,z+width*wz);
    }
    a.needsUpdate=true;g.computeVertexNormals();
  }
  function updateProps(time,dt,env){
    if(Object.prototype.hasOwnProperty.call(env,'indoorId')&&env.indoorId!==lastEnvIndoor){
      lastEnvIndoor=env.indoorId;setIndoor(env.indoorId);
    }
    for(const h of houses){
      h.doorProgress+=(h.doorTarget-h.doorProgress)*(1-Math.exp(-dt*8));
      for(const p of h.panels)p.object.position.x=h.door.x+p.side*(.405+h.doorProgress*.79);
    }
    const night=env.night||0;
    for(const light of interiorLights)light.intensity=light.userData.houseId===activeIndoorId?16:4+night*10;
    for(const m of windowMaterials){
      m.emissive?.set(0xffc58b);
      if(m.emissive)m.emissiveIntensity=night*(m===M.window?.22:.035);
    }
    const flow=wind.direction.value,speed=wind.strength.value,force=speed/(speed+4);
    for(const p of interactiveProps.values()){
      if(p.kind==='fan'){
        p.blades.rotation.z+=dt*16;p.head.rotation.y=Math.sin(time*.36)*.24;
      }else if(p.kind==='tea'){
        const age=time-p.last;
        p.material.uniforms.opacity.value=age<5?.12*Math.max(0,1-age/5):0;
        const draft=force*(.002+.022*houses[0].doorProgress);
        p.steam.forEach((o,i)=>{
          o.position.copy(p.anchors[i]);
          o.position.x+=Math.sin(time*1.8+i)*.003+flow.x*draft;
          o.position.z+=flow.y*draft;
          o.rotation.set(flow.y*draft*8,time*.15+i,-flow.x*draft*8,'ZXY');
        });
      }else if(p.kind==='radio'){
        p.dial.material.emissiveIntensity=p.active?.65:.06;p.knob.rotation.z=p.active?.48:0;
      }else if(p.kind==='pump'||p.kind==='waterflowers'){
        const age=time-p.last,pump=p.kind==='pump',active=age<2.5;
        if(pump)p.handle.rotation.z=active?Math.sin(age*10)*.35:0;
        p.stream.visible=active&&(!pump||age>.15);
        const drift=(pump?.11:.21)*force;
        if(p.stream.visible)p.stream.rotation.set(-flow.y*drift,0,(pump?0:.55)+flow.x*drift);
      }else if(p.kind==='windchime'){
        updateChime(p,time,dt,flow,force);
      }else if(p.kind==='skipstone'){
        const age=time-p.last;
        for(let j=0;j<3;j++){
          const a=age-.38-j*.32,ring=p.ripples[j];
          ring.visible=a>=0&&a<1.8;
          if(!ring.visible)continue;
          ring.material.opacity=.65*(1-a/1.8);
          ring.position.copy(p.anchors[j]);
          ring.position.x+=flow.x*a*force*.22;ring.position.z+=flow.y*a*force*.22;
          const radius=1+a*3.4;
          ring.rotation.z=-Math.atan2(flow.y,flow.x);ring.scale.set(radius*(1+force*.12),radius,1);
        }
        p.stone.visible=age>=0&&age<1.25;
        if(p.stone.visible){
          const t=clamp(age/1.25,0,1);
          p.stone.position.copy(p.start).lerp(p.anchors[2],t);
          p.stone.position.y+=Math.abs(Math.sin(t*Math.PI*3))*(.55*(1-t));
        }
      }
    }
  }

  const start=roadAt(.005),spawn={x:start.x,z:start.z,heading:start.yaw};const lodFallback=V(spawn.x,1,spawn.z);vegetation.seal();let lastLod=-10;
  function setQuality(q){quality=q==='low'?'low':q==='medium'?'medium':'high';vegetation.setQuality(quality);landscape?.setQuality(quality);lastLod=-10;}
  function update(time,dt,env={}){
    // The global clock has already applied gusts. Keep a local integrator
    // only for previews that don't supply the accumulated displacement.
    wind.time.value=time;
    const v=env.windVector,travel=env.windTravel,angle=env.windDirection??.8;
    const length=v?Math.hypot(v.x,v.y):0;
    const speed=clamp(env.wind??(v?length:1),0,28);
    wind.strength.value=speed;
    if(length>.0001)wind.direction.value.copy(v).multiplyScalar(1/length);
    else wind.direction.value.set(Math.sin(angle),Math.cos(angle));
    if(travel)wind.travel.value.copy(travel);
    else wind.travel.value.addScaledVector(wind.direction.value,speed*Math.max(0,dt));
    updateProps(time,dt,env);
    landscape?.update(time,dt,env);
    vegetation.update(time,env.cameraPosition||env.playerPosition?env:{cameraPosition:lodFallback});
    wind.day.value=(env.daylight??1)*(1-.86*(env.cloudCover??.28));
    if(env.horizonColor)wind.horizon.value.copy(env.horizonColor);
    wind.night.value=env.night||0;if(env.sunDirection)wind.sun.value.copy(env.sunDirection);const wet=env.wetness||0;roadMat.roughness=.92-wet*.61;roadMat.color.setRGB(.5-wet*.28,.485-wet*.23,.413-wet*.19);if(time-lastLod>.35){
      lastLod=time;
      const eye=env.cameraPosition||env.playerPosition||lodFallback;
      const q=mobile?(quality==='high'?.75:quality==='medium'?.44:.27):(quality==='high'?1:quality==='medium'?.68:.36);
      const reach=mobile?(quality==='high'?.86:quality==='medium'?.68:.55):(quality==='low'?.8:1);
      for(const e of lod){
        const distance=Math.hypot(eye.x-e.center.x,eye.z-e.center.z);
        const fade=mobile?1-smooth(24,105,distance)*.80:distance<35?1:distance<75?.8:distance<120?.5:.25;
        e.mesh.visible=distance<e.range*reach;
        // Only the high desktop preset pays for extra paddy shadow draws.
        e.mesh.castShadow=e.shadow||(!mobile&&quality==='high'&&e.crop&&distance<22+e.mesh.boundingSphere.radius);
        e.mesh.count=Math.floor(e.full*q*fade);
      }
      // Over 80 tiny room details can be hidden as one group beyond the courtyard.
      for(const h of houses)h.interior.visible=h.id===activeIndoorId||Math.hypot(h.door.x-eye.x,h.door.z-eye.z)<(mobile?30:64);
    }
  }
  update(0,0,{});
  return {group,sampleGround,getWalkGround,colliders,walkColliders,houses,interactionSpots,interiorLights,windowMaterials,setDoorOpen,setIndoor,setInteractionState,interact,route,pathSamples,spawn,landmarks,update,setQuality,fields,materials:M,roadWidth:2.84,getSoundEnvironment,getVegetationDiagnostics:vegetation.getDiagnostics,getLandscapeDiagnostics:()=>({...landscape?.getDiagnostics(),broadleafSource:forest.length,cedarSource:cedars.length,forestBaseElevation:{min:forestMinBase,max:forestMaxBase}})};
};
