/* V8 satoyama backdrop. Distant forest is an actual LDR panoramic asset, not
 * an HDR/EXR lighting probe. The playing field remains independent of this
 * visual terrain; new trees use the same continuous mountain height surface.
 */
window.createSatoyamaLandscape = function(T,{group,terrainHeight,panorama=null}) {
  const TAU=Math.PI*2,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};
  const root=new T.Group();root.name='Satoyama • foothills and distant forest';group.add(root);
  const resources=[],materials=[],ridgeMeshes=[],baseColours=[];let quality='high';
  const dayTint=new T.Color('#87adbd'),nightTint=new T.Color('#18325a'),horizon=new T.Color('#dbe0ce');
  const atmospheric={haze:{value:.26},horizon:{value:horizon},night:{value:0}};
  let canopyTexture=null;
  if(panorama?.image){const image=panorama.image,c=document.createElement('canvas');c.width=image.width;c.height=Math.floor(image.height*.32);const ctx=c.getContext('2d');ctx.drawImage(image,0,image.height-c.height,image.width,c.height,0,0,c.width,c.height);canopyTexture=new T.CanvasTexture(c);canopyTexture.colorSpace=T.SRGBColorSpace;canopyTexture.wrapS=canopyTexture.wrapT=T.MirroredRepeatWrapping;canopyTexture.anisotropy=4;canopyTexture.userData={asset:'mountainPanorama.webp',crop:[0,.68,1,.32]};resources.push(canopyTexture);}
  const stats={version:8,farAssetType:'LDR RGBA panorama',layers:3,panoramaLoaded:!!panorama,panoramaDimensions:panorama?.image?{width:panorama.image.width,height:panorama.image.height}:null,nearCards:0,panoramaRepeats:4,panoramaRadius:1030,geometryTriangles:0,sourceForestTrees:0,terrainCollisionsChanged:false};
  function heightAt(x,z){
    const r=Math.hypot(x,z),a=Math.atan2(z,x),base=terrainHeight(x,z);
    if(r<=295)return base;
    const crestA=396+34*Math.sin(a*3+.4)+21*Math.cos(a*5),crestB=660+46*Math.sin(a*2-1.2)+36*Math.cos(a*5+.6);
    const low=(33+11*Math.sin(a*3+.7)+9*Math.cos(a*7-.8))*Math.exp(-(((r-crestA)/108)**2));
    const high=(76+23*Math.sin(a*2-.6)+16*Math.cos(a*5+1.1))*Math.exp(-(((r-crestB)/172)**2));
    const detail=(2.8*Math.sin(x*.047+Math.sin(z*.024)*2)+2.1*Math.sin(z*.061-x*.018))*smooth(300,390,r);
    return base+smooth(295,370,r)*(low+high+detail);
  }
  // The same radial rows are used by adjacent sections. Their boundaries
  // coincide exactly, so atmospheric colouring cannot expose vertical cracks.
  const spans=[[295,440,10],[440,620,11],[620,835,12]],angular=256;
  for(let layer=0;layer<spans.length;layer++){
    const [inner,outer,rows]=spans[layer],p=[],n=[],uv=[],colors=[],index=[];
    const base=new T.Color([0xbbc0a9,0xa9bab1,0xb3c9c6][layer]);baseColours.push(base.clone());
    for(let row=0;row<=rows;row++){
      const r=inner+(outer-inner)*row/rows;
      for(let j=0;j<=angular;j++){
        const a=j/angular*TAU,x=Math.cos(a)*r,z=Math.sin(a)*r,y=heightAt(x,z);
        p.push(x,y+.018,z);uv.push(x/160,z/44);
        const grain=.91+.055*Math.sin(x*.29+z*.11)+.045*Math.sin(z*.43-x*.17),slope=(heightAt(x+1,z)-heightAt(x-1,z))*.5;
        const shade=clamp(grain+slope*.08,.68,1.12);
        colors.push(base.r*shade,base.g*shade,base.b*shade);
        if(row<rows&&j<angular){const k=row*(angular+1)+j;index.push(k,k+1,k+angular+1,k+1,k+angular+2,k+angular+1);}
      }
    }
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(p,3));geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(index);geo.computeVertexNormals();geo.computeBoundingSphere();
    // Patches of tightly spaced canopy microstructure stay on the real slope.
    const mat=new T.MeshStandardMaterial({map:canopyTexture,vertexColors:true,roughness:1,metalness:0,side:T.DoubleSide});mat.name='Satoyama slope / '+layer;
    mat.onBeforeCompile=s=>{s.vertexShader='varying vec3 vSatoyamaPosition;\n'+s.vertexShader;s.vertexShader=s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvSatoyamaPosition=(modelMatrix*vec4(position,1.)).xyz;');s.fragmentShader='varying vec3 vSatoyamaPosition;\nfloat forestHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}\n'+s.fragmentShader;s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nvec2 canopyCell=floor(vSatoyamaPosition.xz*.51);float canopyShade=forestHash(canopyCell);float canopyRim=(1.-smoothstep(.08,.49,length(fract(vSatoyamaPosition.xz*.51)-.5)));diffuseColor.rgb*=.76+.27*canopyRim+.12*canopyShade;');};
    mat.customProgramCacheKey=()=>`ricewind-v8-satoyama-${layer}`;
    const mesh=new T.Mesh(geo,mat);mesh.name='Satoyama continuous ridge '+layer;mesh.receiveShadow=false;mesh.castShadow=false;root.add(mesh);ridgeMeshes.push(mesh);resources.push(geo);materials.push(mat);stats.geometryTriangles+=index.length/3;
  }
  let panoramaMesh=null;
  if(panorama){
    const map=panorama.clone();map.wrapS=T.MirroredRepeatWrapping;map.wrapT=T.ClampToEdgeWrapping;map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;map.needsUpdate=true;
    // Four mirrored 3:1 panels on one cylindrical band retain the scale of the
    // generated crowns. Even repeat count makes the full-circle seam exact.
    const p=[],uv=[],index=[],segments=256,r=1030,bottom=-60,top=292;
    for(let j=0;j<=segments;j++){
      const a=j/segments*TAU+.21,x=Math.cos(a)*r,z=Math.sin(a)*r;
      p.push(x,bottom,z,x,top,z);uv.push(j/segments*4,0,j/segments*4,1);
      if(j<segments){const k=j*2;index.push(k,k+2,k+1,k+1,k+2,k+3);}
    }
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(p,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(index);geo.computeVertexNormals();geo.computeBoundingSphere();
    const mat=new T.MeshBasicMaterial({map,transparent:true,alphaTest:.025,depthWrite:false,side:T.DoubleSide,fog:false,color:0xffffff,toneMapped:true});mat.name='Satoyama generated forest panorama beyond the ridges';
    mat.onBeforeCompile=s=>{s.uniforms.satoyamaHaze=atmospheric.haze;s.uniforms.satoyamaHorizon=atmospheric.horizon;s.vertexShader='varying float vSatoyamaHeight;\n'+s.vertexShader;s.vertexShader=s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvSatoyamaHeight=position.y;');s.fragmentShader='uniform float satoyamaHaze;uniform vec3 satoyamaHorizon;varying float vSatoyamaHeight;\n'+s.fragmentShader;s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nfloat veil=satoyamaHaze+(.16*(1.-smoothstep(35.,330.,vSatoyamaHeight)));diffuseColor.rgb=mix(diffuseColor.rgb,satoyamaHorizon,clamp(veil,0.,.96));');};
    mat.customProgramCacheKey=()=> 'ricewind-v8-satoyama-panorama';
    panoramaMesh=new T.Mesh(geo,mat);panoramaMesh.name='Satoyama panoramic forest / LDR background';panoramaMesh.renderOrder=-1;panoramaMesh.frustumCulled=false;root.add(panoramaMesh);resources.push(geo,map);materials.push(mat);stats.geometryTriangles+=index.length/3;
  }
  function update(time,dt,env={}){
    const night=clamp(env.night||0,0,1),fog=clamp(env.fogLevel??((env.wetness||0)*.5),0,1),cloud=clamp(env.cloudCover??.25,0,1);
    if(env.horizonColor?.isColor)horizon.copy(env.horizonColor).multiplyScalar(.76);else horizon.set('#dbe0ce').lerp(new T.Color('#435c74'),night);
    atmospheric.haze.value=clamp(.22+cloud*.14+fog*.69,.22,.94);
    if(panoramaMesh){panoramaMesh.material.color.copy(dayTint).lerp(nightTint,night).multiplyScalar(1-cloud*.12);panoramaMesh.material.opacity=1;}
  }
  update(0,0,{});
  return{root,heightAt,canopyTexture,update,setQuality(q){quality=q==='low'?'low':q==='medium'?'medium':'high';},setForestCount(n){stats.sourceForestTrees=n;},getDiagnostics(){return{...stats,quality,drawCalls:ridgeMeshes.length+(panoramaMesh?1:0),haze:atmospheric.haze.value,nightReactive:!!panoramaMesh};},dispose(){root.removeFromParent();for(const r of resources)r.dispose();for(const m of materials)m.dispose();}};
};
