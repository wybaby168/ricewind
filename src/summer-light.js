/* Light in the valley. Direct and indirect lighting, haze and the sky are
 * evaluated in linear colour. Phone and desktop share the same AgX look. */
window.createSummerLight=function(T,{mobile,env,world,scene,renderer,sun,ambient}){
 const sat=t=>Math.min(1,Math.max(0,t)),ease=(a,b,x)=>{const t=sat((x-a)/(b-a));return t*t*(3-2*t)};
 const C=new T.Color(),u={
  sunDir:{value:env.sunDirection},horizon:{value:env.horizonColor},zenith:{value:new T.Color()},
  disk:{value:new T.Color()},night:{value:0},cloud:{value:.28},time:{value:0},warmth:{value:0},
  hazeLight:{value:new T.Vector4()},hazeTint:{value:new T.Color()},skyMotion:{value:new T.Vector2()}
 };
 // Three r170 shares this chunk between the direct framebuffer and OutputPass.
 // Add the look once. Keep dark foliage cool and stop white fabric clipping.
 const chunk=T.ShaderChunk.tonemapping_pars_fragment;
 if(!chunk.includes('ricewindAgXBase')){
   T.ShaderChunk.tonemapping_pars_fragment=chunk.replace('vec3 AgXToneMapping(', 'vec3 ricewindAgXBase(')+`
   vec3 AgXToneMapping(vec3 light){
    vec3 c=ricewindAgXBase(light);
    float l=dot(c,vec3(.2126,.7152,.0722));
    float toe=1.-smoothstep(.0,.21,l);
    c=mix(vec3(l),c,1.19-.15*smoothstep(.3,.75,l));
    c*=mix(vec3(1.035,1.024,1.006),vec3(.76,.90,1.0),toe);
    return clamp(c+vec3(.0007,.0018,.0032)*toe,0.,1.);
   }`;
 }
 // Different inscattering for a view into the light and a look away from it.
 // Per-vertex angle and height, per-pixel transmittance. No depth texture or
 // extra scene pass for the landscape, including the direct mobile path.
 const seen=new Set();
 world.group.traverse(o=>{
  if(!o.isMesh)return;
  for(const m of Array.isArray(o.material)?o.material:[o.material]){
   if(!m||seen.has(m)||!m.fog||(!m.isMeshStandardMaterial&&!m.isMeshBasicMaterial))continue;
   seen.add(m);
   const previous=m.onBeforeCompile,key=m.customProgramCacheKey();
   m.customProgramCacheKey=()=>key+'-summer';
   m.onBeforeCompile=function(s,r){
    previous.call(this,s,r);
    s.uniforms.hazeLight=u.hazeLight;s.uniforms.hazeTint=u.hazeTint;
    s.vertexShader='uniform vec4 hazeLight;varying vec2 vAir;\n'+s.vertexShader.replace('#include <fog_vertex>',`#include <fog_vertex>
    #ifdef USE_FOG
     vec3 ray=mvPosition.xyz*mat3(viewMatrix);
     float cosine=max(0.,dot(normalize(ray),hazeLight.xyz));
     float f=cosine*cosine;f*=f;f*=f;
     vAir=vec2(f*(.4+.6*f)*hazeLight.w,1.-smoothstep(2.,40.,cameraPosition.y+ray.y));
    #endif`);
    s.fragmentShader='uniform vec3 hazeTint;varying vec2 vAir;\n'+s.fragmentShader
     .replace('#include <fog_fragment>','')
     .replace('#include <tonemapping_fragment>',`
     #ifdef USE_FOG
      float d=max(0.,vFogDepth-2.)*fogDensity;
      float air=1.-exp(-d*(.21+.30*vAir.y+.42*d));
      vec3 mist=hazeTint+vec3(1.,.61,.265)*vAir.x*1.8;
      gl_FragColor.rgb=mix(gl_FragColor.rgb,mist,air);
     #endif
     #include <tonemapping_fragment>`);
   };
  }
 });
 const sky=new T.Mesh(new T.SphereGeometry(1300,32,20),new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,uniforms:u,
  vertexShader:'varying vec3 vDir;void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`precision highp float;
  varying vec3 vDir;
  uniform vec3 sunDir,horizon,zenith,disk;
  uniform float time,cloud,night,warmth;
  uniform vec2 skyMotion;
  float hash(vec2 p){vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
  float noise(vec2 p){vec2 b=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(b),hash(b+vec2(1,0)),f.x),mix(hash(b+vec2(0,1)),hash(b+vec2(1)),f.x),f.y);}
  float cloudBank(vec2 p){
   float c=0.,w=.52;
   for(int i=0;i<${mobile?3:5};i++){c+=noise(p)*w;p=mat2(1.72,-1.17,1.17,1.72)*p+9.8;w*=.49;}
   return c;
  }
  void main(){
   vec3 v=normalize(vDir);float y=max(0.,v.y);
   float d=max(dot(v,sunDir),0.),moon=max(dot(v,-sunDir),0.);
   float haze=pow(d,8.),veil=pow(d,60.);
   vec3 sky=mix(horizon,zenith,1.-exp(-y*3.4));
   float sunlit=(1.-night)*(1.-.92*cloud*cloud);
   sky+=disk*sunlit*(haze*(.44+warmth)+veil*.86);
   float cover=0.;
   if(v.y>.0){
    vec2 p=v.xz/(y+.085)*vec2(1.05,1.45)-skyMotion;
    float mass=cloudBank(p);
    cover=smoothstep(.68-cloud*.33,.80-cloud*.23,mass)*smoothstep(.0,.22,y);
    float edge=1.-smoothstep(.5,.81,mass);
    vec3 shadow=mix(vec3(.38,.52,.68),vec3(.42,.215,.20),warmth);
    vec3 light=mix(vec3(1.95,2.02,2.03),vec3(2.5,1.21,.52),warmth);
    vec3 clouds=mix(shadow,light,edge*(.9-.56*cloud)+.18*haze);
    clouds=mix(clouds,vec3(.028,.054,.11),night);
    sky=mix(sky,clouds,cover*.97);
    if(night>.05){
     vec2 cell=v.xz/(y+.48)*340.;float id=hash(floor(cell));
     float star=smoothstep(.992,1.,id)*(1.-smoothstep(.04,.28,length(fract(cell)-.5)));
     sky+=vec3(.64,.78,1.)*night*(1.-cover)*(star*(1.+.22*sin(time*1.3+id*98.))+smoothstep(.99984,.99994,moon)*4.+pow(moon,260.)*.3);
    }
   }
   float core=smoothstep(.99978,.99989,d);
   sky+=disk*sunlit*(1.-cover*.89)*(core*10.+pow(d,510.)*2.25);
   gl_FragColor=vec4(sky,1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }`
 }));
 sky.name='Moving cloud banks and sun';sky.renderOrder=-100;scene.add(sky);
 function update(hours,time,dt,cloud,fog){
  const arc=(hours-6)*Math.PI/12,h=Math.sin(arc),along=-Math.cos(arc);
  const day=env.daylight=ease(-.18,.20,h),night=env.night=1-day;
  const clear=(1-ease(.21,1,cloud)*.93)*(1-fog*.8);
  const gold=(1-ease(.10,.78,h))*day,peach=gold*clear;
  env.cloudCover=cloud;env.fogLevel=fog;
  env.sunDirection.set(along*.93,h+.207*(1-Math.exp(-8*Math.abs(h)))*(1-h)*day,.23-1.06*h).normalize();
  u.night.value=night;u.time.value=time;u.cloud.value=cloud;u.warmth.value=peach;
  u.skyMotion.value.x+=dt*env.wind*Math.sin(env.windDirection)*.003;
  u.skyMotion.value.y+=dt*env.wind*Math.cos(env.windDirection)*.003;
  u.zenith.value.set('#429ed8').lerp(C.set('#a8bed0'),1-clear).lerp(C.set('#6878ad'),peach).lerp(C.set('#102344'),night);
  env.horizonColor.set('#bedff5').lerp(C.set('#d1dddf'),1-clear).lerp(C.set('#ffab62'),peach).multiplyScalar(1.26).lerp(C.set('#365582'),night);
  u.disk.value.set('#fff5cd').lerp(C.set('#ffad53'),peach);
  u.hazeTint.value.set('#73aad1').lerp(C.set('#9babb9'),1-clear).lerp(C.set('#d99783'),peach*.68).lerp(C.set('#cadbd8'),fog).lerp(C.set('#264367'),night);
  u.hazeLight.value.set(env.sunDirection.x,env.sunDirection.y,env.sunDirection.z,day*clear*(.08+gold*.47));
  scene.fog.color.copy(u.hazeTint.value);
  env.fogDensity=scene.fog.density=.0032+.0014*cloud+gold*.0009+fog*.014;
  ambient.color.set('#bbdbff').lerp(C.set('#dfebf8'),1-clear).lerp(C.set('#9ab9eb'),night);
  ambient.groundColor.set('#bbab83').lerp(C.set('#c08a75'),peach).lerp(C.set('#53658b'),night);
  ambient.intensity=.38+day*(1.62-.87*clear-.22*gold);
  sun.color.set('#ffefcf').lerp(C.set('#ff9c50'),gold).lerp(C.set('#ebf3ff'),1-clear).lerp(C.set('#8ab0f3'),night);
  sun.intensity=day*(.64+clear*(5.25-1.08*gold))+night*.54*(1-cloud*.5);
  scene.environmentIntensity=.09+day*(.65-.23*clear);
  renderer.toneMappingExposure=1.16+.15*gold+.12*(1-clear)+.28*night;
  env.warmth=peach;
 }
 return {sky,update};
};

// Desktop uses the resolved depth of the existing HDR pass. Keep the output
// on screen so only one full-resolution colour/depth target needs allocation.
window.attachPortraitLens=function(T,composer,output,camera){
 output.needsSwap=false;
 const target=composer.readBuffer;
 target.depthTexture=new T.DepthTexture(target.width,target.height,T.UnsignedIntType);
 const params={
  sceneDepth:{value:target.depthTexture},planes:{value:new T.Vector2(camera.near,camera.far)},
  shafts:{value:new T.Vector3()},invSize:{value:new T.Vector2()},focus:{value:0},aperture:{value:0},softLight:{value:0}
 };
 Object.assign(output.uniforms,params);
 const material=output.material;
 material.fragmentShader=material.fragmentShader.replace('void main() {',`
 uniform highp sampler2D sceneDepth;
 uniform vec3 shafts;
 uniform vec2 invSize, planes;
 uniform float aperture,focus,softLight;
 float distanceToLens(vec2 p){
  float z=texture2D(sceneDepth,p).r;
  return planes.x*planes.y/max(.00001,planes.y-z*(planes.y-planes.x));
 }
 vec3 lensSample(vec3 source){
  float sharpEnd=focus+max(.20,focus*.23);
  if(aperture>.03){
   float z=distanceToLens(vUv);
   float blur=smoothstep(sharpEnd,sharpEnd+1.9,z)*aperture;
   if(blur>.12){
    // Scatter into a disc behind the focal plane. Reject near taps so the
    // contours of the eyes, bob and ribbon do not bleed into the hills.
    float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    float angle=noise*6.2831853;
    vec2 p=vec2(cos(angle),sin(angle));
    vec3 sum=source*.4;
    float total=.4;
    for(int i=0;i<20;i++){
     vec2 uv=vUv+invSize*blur*p*sqrt((float(i)+.48)*.05);
     float keep=smoothstep(sharpEnd,sharpEnd+.4,distanceToLens(uv));
     vec3 other=texture2D(tDiffuse,uv).rgb;
     float weight=keep*(1.+min(dot(other,vec3(.24,.63,.13)),3.)*.36);
     sum+=weight*other;total+=weight;
     p=mat2(-.73737,.67549,-.67549,-.73737)*p;
    }
    return sum/total;
   }
  }
  return source;
 }
 void main() {`).replace('// tone mapping',`
  vec3 lit=lensSample(gl_FragColor.rgb);
  // A restrained veil from highlights, sampled in scene-linear light.
  if(softLight>.001){
   vec2 px=invSize*2.4;
   vec3 light=texture2D(tDiffuse,vUv+px).rgb+texture2D(tDiffuse,vUv-px).rgb
             +texture2D(tDiffuse,vUv+vec2(px.x,-px.y)).rgb+texture2D(tDiffuse,vUv-vec2(px.x,-px.y)).rgb;
   lit+=min(max(light*.25-.64,0.),vec3(2.5))*softLight;
  }
  // Only sky pixels transmit the evening sun through crowns and roofs.
  // Integrate short rays towards the projected disc in this same pass.
  if(shafts.z>.004){
   vec2 ray=shafts.xy-vUv;
   float fade=1.-smoothstep(.03,.53,length(ray));
   if(fade>.001){
    float dither=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    float air=0.;
    for(int i=0;i<16;i++){
     float t=(float(i)+dither)*.061;
     vec2 uv=vUv+ray*t;
     float openSky=smoothstep(.999946,.999996,texture2D(sceneDepth,uv).r);
     air+=openSky*(.42+.58*t);
    }
    float depth=distanceToLens(vUv);
    lit+=vec3(1.,.58,.22)*shafts.z*air*fade*.032*smoothstep(1.2,16.,depth);
   }
  }
  vec2 edge=vUv-.5;
  gl_FragColor.rgb=lit*(1.-.24*dot(edge,edge));
  // tone mapping`);
 return params;
};
