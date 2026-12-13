/* V8 vegetation: actual curved leaf surfaces, fixed instance pools and distance LOD.
 * No billboard, crossed-card, alpha-cutout or per-frame geometry allocation.
 */
window.createCountrysideVegetation = function(T,{group,wind,mobile=false}) {
  const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),tmp=new T.Object3D(),colour=new T.Color();
  const kinds=['grass','leaves','ferns','forest','cedar'],pending=Object.fromEntries(kinds.map(k=>[k,[]]));
  const pools=[],geometries=[],materials=[];let forestTexture=null;let quality='high',sealed=false,revision=0,lastX=Infinity,lastZ=Infinity,lastUpdate=-Infinity,force=true;
  const stats={version:8,technique:'Opaque curved leaves, layered broadleaf crowns and Japanese cedar branch whorls in fixed instance pools',billboards:0,crossedCards:0,alphaCutouts:0,shadowWindMatched:true,runtimeGeometryAllocations:0,rebuilds:0};
  const hash=i=>{let n=Math.imul(i+37,374761393);n=(n^(n>>>13));return((Math.imul(n,1274126177)^(n>>>16))>>>0)/4294967296;};
  function builder(){const pos=[],normal=[],color=[],weight=[],uv=[];return {pos,normal,color,weight,uv,
    triangle(a,b,c,tint,wa=0,wb=wa,wc=wa){const n=V().subVectors(b,a).cross(V().subVectors(c,a)).normalize();const co=new T.Color(tint);for(const [p,w]of [[a,wa],[b,wb],[c,wc]]){pos.push(p.x,p.y,p.z);normal.push(n.x,n.y,n.z);color.push(co.r,co.g,co.b);weight.push(w);uv.push(p.x,p.y);}},
    append(geo,matrix,tint=0xffffff,flex=0){const g=geo.index?geo.toNonIndexed():geo.clone();g.applyMatrix4(matrix);const p=g.attributes.position,n=g.attributes.normal;const co=new T.Color(tint);for(let i=0;i<p.count;i++){pos.push(p.getX(i),p.getY(i),p.getZ(i));normal.push(n.getX(i),n.getY(i),n.getZ(i));color.push(co.r,co.g,co.b);weight.push(flex);uv.push(p.getX(i),p.getY(i));}g.dispose();},
    finish(name){const sums=new Map();for(let i=0;i<pos.length/3;i++){const key=[Math.round(pos[i*3]*1e6),Math.round(pos[i*3+1]*1e6),Math.round(pos[i*3+2]*1e6),Math.round(color[i*3]*1000),Math.round(color[i*3+1]*1000),Math.round(color[i*3+2]*1000)].join(',');let a=sums.get(key);if(!a){a={x:0,y:0,z:0,indices:[]};sums.set(key,a);}a.x+=normal[i*3];a.y+=normal[i*3+1];a.z+=normal[i*3+2];a.indices.push(i);}for(const a of sums.values()){const len=Math.hypot(a.x,a.y,a.z)||1;for(const i of a.indices){normal[i*3]=a.x/len;normal[i*3+1]=a.y/len;normal[i*3+2]=a.z/len;}}const g=new T.BufferGeometry();g.name=name;g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));g.setAttribute('color',new T.Float32BufferAttribute(color,3));g.setAttribute('windWeight',new T.Float32BufferAttribute(weight,1));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.computeBoundingBox();g.computeBoundingSphere();geometries.push(g);return g;}};}
  // A closed, ridged grass blade: paired front/back surfaces preserve its volume
  // at grazing angles. Each station follows a curved centreline, never a card.
  function grassBlade(b,angle,h,lean,width,segments,thick,phase,solid=true){const dx=Math.cos(angle),dz=Math.sin(angle),rows=[];
    for(let j=0;j<=segments;j++){const t=j/segments,r=lean*t*t+Math.sin(t*Math.PI)*.012,yy=h*(t-.12*t*t),w=width*Math.pow(Math.max(0,Math.sin((.05+t*.95)*Math.PI)),.75),x=dx*r,z=dz*r,side=V(-dz,0,dx),ridge=width*.23*Math.sin(t*Math.PI),edgeY=yy-ridge;rows.push([V(x-side.x*w,edgeY,z-side.z*w),V(x,yy+thick,z),V(x+side.x*w,edgeY,z+side.z*w),V(x,yy-thick,z)]);}
    for(let j=0;j<segments;j++){const a=rows[j],c=rows[j+1],t=j/segments,u=(j+1)/segments,col=j===0?0x4f6930:phase%3===0?0x819a4e:phase%3===1?0x789046:0x67823c;for(let edge=0;edge<(solid?4:2);edge++){const k=[0,1,2,3][edge],l=[1,2,3,0][edge];b.triangle(a[k],a[l],c[k],col,t*t,t*t,u*u);if(j<segments-1)b.triangle(a[l],c[l],c[k],col,t*t,u*u,u*u);}}
  }
  function grassGeometry(tier){const b=builder(),blades=tier===0?6:tier===1?4:3,segments=tier===0?4:tier===1?3:2;for(let i=0;i<blades;i++)grassBlade(b,i*2.399+.31,.68+hash(i)*.34,.12+hash(i+13)*.21,.014+hash(i+41)*.008,segments,tier===0?.0015:.0007,i,tier===0);return b.finish('Grass / '+['ridged six-blade clump','four-blade clump','three-blade silhouette'][tier]);}
  // A petiole and five bent, pointed leaves form one reusable branch spray.
  // Leaves have a raised central vein and a real under surface, with serrated
  // outlines and different normals across their span.
  function leaf(b,origin,angle,pitch,length,width,segments,tint,thickness=.002,solid=true){const dir=V(Math.cos(angle)*Math.cos(pitch),Math.sin(pitch),Math.sin(angle)*Math.cos(pitch)),side=V(-Math.sin(angle),0,Math.cos(angle)),up=side.clone().cross(dir).normalize(),rows=[];
    for(let j=0;j<=segments;j++){const t=j/segments,edge=Math.pow(Math.sin(Math.PI*t),.85)*(1+(j%2?-.04:.035)),center=origin.clone().addScaledVector(dir,length*t).addScaledVector(up,Math.sin(t*Math.PI)*length*.13-length*t*t*.18),w=width*edge;rows.push([center.clone().addScaledVector(side,-w).addScaledVector(up,-w*.16),center.clone().addScaledVector(up,thickness+w*.16),center.clone().addScaledVector(side,w).addScaledVector(up,-w*.16),center.clone().addScaledVector(up,-thickness)]);}
    for(let j=0;j<segments;j++){const a=rows[j],c=rows[j+1],v=.16+j/segments*.84,u=.16+(j+1)/segments*.84;for(let edge=0;edge<(solid?4:2);edge++){const k=edge,l=(edge+1)%4;const shade=edge<2?tint:0x4c6b30;if(j>0)b.triangle(a[k],a[l],c[k],shade,v,v,u);if(j<segments-1)b.triangle(a[l],c[l],c[k],shade,v,u,u);}}
  }
  function twig(b,a,c,r,tint=0x6f7745,sides=5){const d=c.clone().sub(a),g=new T.CylinderGeometry(r*.62,r,d.length(),sides,1,true);tmp.position.copy(a).lerp(c,.5);tmp.quaternion.setFromUnitVectors(V(0,1,0),d.normalize());tmp.scale.set(1,1,1);tmp.updateMatrix();b.append(g,tmp.matrix,tint,.08);g.dispose();}
  function leafGeometry(tier){const b=builder(),count=tier===0?5:tier===1?4:3,segments=tier===0?6:tier===1?3:2;const start=V(0,0,0),tip=V(.06,.68,.02);if(tier===0)twig(b,start,tip,.006);for(let i=0;i<count;i++){const t=.17+i/(count-1)*.75,o=start.clone().lerp(tip,t),a=i*2.399+.6,root=o.clone().add(V(Math.cos(a)*.055,.018,Math.sin(a)*.055));if(tier===0)twig(b,o,root,.0027,0x6f7745,3);leaf(b,root,a,.13+(i%2)*.18,.28+(i%3)*.025,.072+(i%2)*.012,segments,i%3===0?0x6f8a41:i%3===1?0x809b4a:0x5d7c37,tier===0?.002:.0006,tier===0);}return b.finish('Tree spray / '+['petioles and ridged leaves','curved leaves','leaf silhouettes'][tier]);}
  function fernGeometry(tier){const b=builder(),fronds=tier===0?6:tier===1?5:4,pairs=tier===0?6:tier===1?4:3;for(let f=0;f<fronds;f++){const angle=f*2.399,a=V(),tip=V(Math.cos(angle)*.68,.32,Math.sin(angle)*.68);if(tier===0){let last=a;for(let st=1;st<=6;st++){const u=st/6,next=V(Math.cos(angle)*u*.68,Math.sin(u*Math.PI*.76)*.44,Math.sin(angle)*u*.68);twig(b,last,next,.005*(1-u*.6),0x688443,4);last=next;}}for(let j=0;j<pairs;j++){const t=(j+1)/(pairs+1),o=V(Math.cos(angle)*t*.68,Math.sin(t*Math.PI*.76)*.44,Math.sin(angle)*t*.68);for(const s of [-1,1])leaf(b,o,angle+s*.93,-.15,.19*Math.sin(t*Math.PI)+.045,.021,tier===0?4:2,j%2?0x5f7f3b:0x78954d,.0008,tier===0);}}return b.finish('Fern / '+['individual pinnate leaflets','curved fronds','frond silhouette'][tier]);}
  // Forest trees keep a closed canopy at every LOD. Broadleaf crowns follow
  // a lobed continuous surface; cedars have tapered, draped needle tiers.
  // Near LOD adds physical leaf/needle sprays along the outer silhouette.
  function irregularCanopy(b,tier){
    const rings=tier===0?13:mobile&&tier===2?5:9,sides=tier===0?28:mobile&&tier===2?9:18,p=[],ix=[];
    for(let j=0;j<=rings;j++){
      const phi=j/rings*Math.PI,t=j/rings;
      for(let i=0;i<=sides;i++){
        const a=i/sides*Math.PI*2;
        // Large forks and small leafy irregularities are independent: the
        // outline remains broadleaf at low LOD without becoming a geosphere.
        const lobes=1+.18*Math.sin(a*3+.6)+.13*Math.cos(a*5-phi*3)+.085*Math.sin(a*11+phi*7)+.035*Math.cos(a*19-phi*13);
        const r=Math.sin(phi)*3.64*lobes*(.93+.09*Math.sin(phi*3));
        const x=Math.cos(a)*r+.12*Math.sin(phi*2),z=Math.sin(a)*r*(.93+.08*Math.sin(a*2));
        const y=4.65+Math.cos(phi)*2.84+.28*Math.sin(a*4+.8)*Math.sin(phi)+.19*Math.sin(a*9+phi*5)*Math.sin(phi);
        p.push(x,y,z);
        if(j<rings&&i<sides){const k=j*(sides+1)+i;if(j>0)ix.push(k,k+sides+1,k+1);if(j<rings-1)ix.push(k+1,k+sides+1,k+sides+2);}
      }
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(ix);g.computeVertexNormals();tmp.position.set(0,0,0);tmp.rotation.set(0,0,0);tmp.scale.set(1,1,1);tmp.updateMatrix();b.append(g,tmp.matrix,0x4e6c38,.68);g.dispose();
  }
  function forestGeometry(tier){
    const b=builder();twig(b,V(0,-.25,0),V(.13,4.55,.08),.25,0x5a5140,tier===0?9:6);
    for(let j=0;j<(tier===2?3:7);j++){const a=j*2.399,tip=V(Math.cos(a)*1.8,3.9+(j%3)*.55,Math.sin(a)*1.8);twig(b,V(0,1.65+(j%3)*.17,0),tip,.105,tier===2?0x5a5140:0x625a43,tier===0?6:3);}
    irregularCanopy(b,tier);
    if(tier===0)for(let j=0;j<68;j++){
      const a=j*2.399,phi=.42+hash(j+12)*2.32,r=Math.sin(phi)*(3.5+hash(j+81)*.3),o=V(Math.cos(a)*r,4.65+Math.cos(phi)*2.75,Math.sin(a)*r*.94);
      leaf(b,o,a,.12+(hash(j+40)-.5)*.5,.23+hash(j+61)*.16,.072,3,[0x648344,0x78914c,0x52723a][j%3],.001,false);
    }
    return b.finish('Satoyama broadleaf / '+['continuous lobed crown, internal forks and rim leaves','irregular closed leafy crown','full leafy silhouette with low forks'][tier]);
  }
  function cedarGeometry(tier){
    const b=builder(),whorls=tier===0?15:tier===1?11:mobile?3:6,sides=tier===0?18:tier===1?12:mobile?6:8,p=[],ix=[];
    twig(b,V(0,-.25,0),V(.02,10.55,-.02),.21,0x65533e,tier===0?8:5);
    // A closed evergreen crown surrounds its trunk from 1.4m upwards. Each
    // paired radial row creates a drooping bough skirt with a serrated rim.
    const rows=whorls*2;
    for(let row=0;row<=rows;row++){
      const u=row/rows,y=1.38+u*9.2,skirt=row%2===0?1:.76;
      for(let j=0;j<=sides;j++){
        const a=j/sides*Math.PI*2,r=(2.7*Math.pow(1-u,.82)+.025)*skirt*(1+.13*Math.sin(a*5+row*.9)+.06*Math.cos(a*9-row*.4));
        p.push(Math.cos(a)*r,y-(row%2===0?.20:0)*(1-u),Math.sin(a)*r);
        if(row<rows&&j<sides){const k=row*(sides+1)+j;ix.push(k,k+sides+1,k+1,k+1,k+sides+1,k+sides+2);}
      }
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(ix);g.computeVertexNormals();tmp.position.set(0,0,0);tmp.rotation.set(0,0,0);tmp.scale.set(1,1,1);tmp.updateMatrix();b.append(g,tmp.matrix,0x3c5d37,.73);g.dispose();
    if(tier===0)for(let j=0;j<82;j++){
      const u=.08+hash(j+19)*.86,a=j*2.399,r=2.7*Math.pow(1-u,.82),o=V(Math.cos(a)*r,1.38+u*9.2,Math.sin(a)*r);
      leaf(b,o,a,-.24,.26*(1-u)+.10,.055,2,j%3?0x476a3e:0x597b46,.001,false);
    }
    return b.finish('Japanese cedar / '+['closed fifteen-tier needle crown and fine sprays','closed eleven-tier drooping crown','closed six-tier evergreen silhouette'][tier]);
  }
  // Project the world breeze into each randomly oriented instance. The shadow
  // shader uses the identical function so moving leaves keep their penumbra.
  function windShader(s,amp){
    s.uniforms.vegTime=wind.time;s.uniforms.vegWind=wind.strength;s.uniforms.flowDir=wind.direction;
    s.vertexShader='uniform float vegTime,vegWind;uniform vec2 flowDir;attribute float windWeight;\n'+s.vertexShader;
    s.vertexShader=s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      float vegPhase=0.;
      vec2 localDir=flowDir;
      #ifdef USE_INSTANCING
       vegPhase=dot(instanceMatrix[3].xz,flowDir)*.47;
       localDir=flowDir*mat2(instanceMatrix[0].xz,instanceMatrix[2].xz);
      #endif
      float smallWave=sin(vegTime*2.73-vegPhase*1.91);
      float pressure=.71+.45*sin(vegPhase-vegTime*1.45)+.22*smallWave;
      float amount=clamp(vegWind,0.,7.)*windWeight*${amp.toFixed(5)};
      transformed.xz+=(localDir*pressure+vec2(-localDir.y,localDir.x)*.16*smallWave)*amount;
    `);
  }
  function makeMaterial(name,amp){const m=new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,side:T.DoubleSide,roughness:.88,metalness:0});m.name=name;
    if(forestTexture&&(/forest|cedar/.test(name))){
      m.map=forestTexture;m.userData.forestLuminanceDetail=true;
    }
    m.onBeforeCompile=s=>{
      windShader(s,amp);
      if(!m.map){
        s.uniforms.foliageSun=wind.sun;s.uniforms.leafDay=wind.day;
        s.vertexShader='varying vec2 vLeaf;uniform vec3 foliageSun;\n'+s.vertexShader;
        s.vertexShader=s.vertexShader.replace('#include <project_vertex>',`
          float towards=max(0.,dot(normalize(instanceMatrix[3].xyz-cameraPosition),foliageSun));
          vLeaf=vec2(clamp(windWeight,0.,1.),towards*towards*towards*towards);
          #include <project_vertex>`);
        s.fragmentShader='varying vec2 vLeaf;uniform float leafDay;\n'+s.fragmentShader;
        s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
          diffuseColor.rgb*=mix(vec3(.46,.62,.55),vec3(1.27,1.32,.94),smoothstep(.0,.78,vLeaf.x));`)
          .replace('#include <opaque_fragment>',`
          outgoingLight+=diffuseColor.rgb*leafDay*vLeaf.x*vec3(.83,.88,.31)*(.17+vLeaf.y*1.03);
          #include <opaque_fragment>`);
        return;
      }
      // Two crossed projections keep foliage detail on the sides of each crown.
      // The offset is constant per tree and anchored to its local position.
      s.vertexShader='varying vec3 vCrown;\n'+s.vertexShader;
      s.vertexShader=s.vertexShader.replace('#include <project_vertex>',`
        vCrown=position + vec3(vegPhase,0.,vegPhase*.73);
        #include <project_vertex>`);
      s.fragmentShader='varying vec3 vCrown;\n'+s.fragmentShader;
      s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`#ifdef USE_MAP
        vec2 leafUV=vCrown.xz*vec2(.032,.081)+vCrown.y*vec2(.023,-.068);
        vec2 canopyUV=vCrown.zx*vec2(.012,.029)+vCrown.y*vec2(-.010,.038);
        vec3 leafGrain=texture2D(map,leafUV).rgb;
        vec3 lightPatch=texture2D(map,canopyUV).rgb;
        float value=dot(.55*leafGrain+.45*lightPatch,vec3(.2126,.7152,.0722));
        diffuseColor.rgb*=clamp(.42+value*6.8,.43,2.);
        diffuseColor.rgb*=mix(vec3(.18,.39,.43),vec3(.82,1.09,1.12),smoothstep(1.,6.7,vCrown.y));
        #endif`);
    };
    m.customProgramCacheKey=()=>`ricewind-v8-${name}-${amp}`;materials.push(m);const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide}),distance=new T.MeshDistanceMaterial({side:T.DoubleSide});for(const d of [depth,distance]){d.onBeforeCompile=s=>windShader(s,amp);d.customProgramCacheKey=()=>`ricewind-v8-shadow-${name}-${amp}-${d.type}`;}return{m,depth,distance};}
  const config={grass:{build:grassGeometry,amp:.055,capacity:[2400,6500,10000],radii:[19,43,92],density:[1,.83,.56],shadow:true},leaves:{build:leafGeometry,amp:.022,capacity:[2600,10500,22000],radii:[16,50,175],density:[1,.9,.7],shadow:true},ferns:{build:fernGeometry,amp:.028,capacity:[100,220,320],radii:[17,38,75],density:[1,.85,.65],shadow:true},forest:{build:forestGeometry,amp:.015,capacity:[60,320,2200],radii:[44,105,510],density:[1,.84,.63],shadow:false},cedar:{build:cedarGeometry,amp:.011,capacity:[60,320,2400],radii:[44,105,620],density:[1,.86,.65],shadow:false}};
  function makePool(kind,entries){const conf=config[kind],n=entries.length,mat=makeMaterial('V8 '+kind,conf.amp),matrix=new Float32Array(n*16),colors=new Float32Array(n*3),positions=new Float32Array(n*2),rank=new Float32Array(n),prior=new Int8Array(n).fill(-1),cellMap=new Map();
    for(let i=0;i<n;i++){const p=entries[i];tmp.position.set(p.x,p.y,p.z);tmp.rotation.set(p.rx||0,p.ry||0,p.rz||0);tmp.scale.set(p.sx??1,p.sy??1,p.sz??1);tmp.updateMatrix();for(let a=0;a<16;a++)matrix[i*16+a]=tmp.matrix.elements[a];colour.set(p.color??0xffffff);colors[i*3]=colour.r;colors[i*3+1]=colour.g;colors[i*3+2]=colour.b;positions[i*2]=p.x;positions[i*2+1]=p.z;rank[i]=hash(i);const cx=Math.floor(p.x/14),cz=Math.floor(p.z/14),key=cx+','+cz;if(!cellMap.has(key))cellMap.set(key,{x:cx*14+7,z:cz*14+7,indices:[],d:0});cellMap.get(key).indices.push(i);}
    const cells=[...cellMap.values()];for(const c of cells)c.indices=Uint32Array.from(c.indices);
    const levels=conf.capacity.map((capacity,tier)=>{const geo=conf.build(tier),mesh=new T.InstancedMesh(geo,mat.m,Math.min(n,capacity));mesh.name=`V8 ${kind} / LOD ${tier}`;mesh.count=0;mesh.frustumCulled=false;mesh.castShadow=conf.shadow&&tier===0;mesh.receiveShadow=true;mesh.customDepthMaterial=mat.depth;mesh.customDistanceMaterial=mat.distance;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(mesh.instanceMatrix.count*3),3).setUsage(T.DynamicDrawUsage);group.add(mesh);return{mesh,triangles:geo.attributes.position.count/3,capacity:mesh.instanceMatrix.count,active:0};});
    pools.push({kind,n,conf,matrix,colors,positions,rank,prior,cells,levels,culled:0,downgraded:0});
  }
  function seal(){if(sealed)return;for(const kind of kinds)makePool(kind,pending[kind]);for(const k of kinds)pending[k].length=0;sealed=true;}
  // Keep the original 15 pools. Compact visible instances in place; changing
  // the view, even at a standstill, must refresh the selection before drawing.
  let lastDirX=0,lastDirZ=0,lastCone=-1,lastPortrait=false;
  function update(time,env={}){
    if(!sealed)seal();
    const eye=env.cameraPosition||env.playerPosition;if(!eye)return;
    const dx=eye.x-lastX,dz=eye.z-lastZ,view=env.cameraDirection;
    // Horizontal cone padded for pitch, camera movement, off-centre lenses,
    // crown width and wind. Keep shadow casters near the player on every side.
    const length=view?Math.hypot(view.x,view.z):0;
    const dirX=length?view.x/length:0,dirZ=length?view.z/length:0;
    const cone=length>.72&&Number.isFinite(env.halfViewAngle)
      ?Math.cos(Math.min(Math.PI/2,env.halfViewAngle+.22+.55*(1-length))):-1;
    const turn=(dirX-lastDirX)**2+(dirZ-lastDirZ)**2;
    const changed=lastPortrait!==!!env.portrait||turn>.012||Math.abs(cone-lastCone)>.028;
    if(!force&&!changed&&(dx*dx+dz*dz<.64||(time-lastUpdate<.22&&dx*dx+dz*dz<12)))return;
    lastPortrait=!!env.portrait;lastX=eye.x;lastZ=eye.z;lastDirX=dirX;lastDirZ=dirZ;lastCone=cone;lastUpdate=time;
    const qi=quality==='high'?0:quality==='medium'?1:2;
    // Close shots have a narrow frustum and a distant, out-of-focus canopy.
    // Keep local shadow casters while using simpler surfaces behind the face.
    const qscale=mobile?[.78,.60,.46][qi]:[1,.79,.58][qi];
    for(const pool of pools){
      const {kind,conf,positions,prior,rank,matrix,colors,levels,cells}=pool;
      const canopy=kind==='forest'||kind==='cedar';
      const rs=conf.radii,outer=rs[2]*qscale,threshold=conf.density[qi]*(mobile?[.91,.76,.60][qi]:1);
      const pad=canopy?13:kind==='leaves'?6:3;
      const shadow=conf.shadow&&(mobile?qi===0:qi!==2);
      const keep=shadow?Math.max(14,rs[0]*qscale+3):0;
      const nearest=mobile&&qi>0?.42:1;
      for(const l of levels)l.active=0;
      pool.culled=pool.downgraded=0;
      for(const c of cells)c.d=(c.x-eye.x)**2+(c.z-eye.z)**2;
      cells.sort((a,b)=>a.d-b.d);
      for(const cell of cells){
        if(cell.d>(outer*1.06+10)**2){pool.culled+=cell.indices.length;continue;}
        for(const i of cell.indices){
          const x=positions[i*2]-eye.x,z=positions[i*2+1]-eye.z,d=Math.sqrt(x*x+z*z),jitter=.94+rank[i]*.12;
          if(rank[i]>threshold||d>=outer*jitter||(cone>=0&&d>keep&&x*dirX+z*dirZ<d*cone-pad)){
            prior[i]=-1;pool.culled++;continue;
          }
          const close=rs[0]*qscale*jitter*nearest*(env.portrait?.65:1),mid=rs[1]*qscale*jitter*(env.portrait?.68:1);
          let tier=d<close?0:d<mid?1:2;
          const old=prior[i];
          if(!force&&old>=0&&Math.abs(old-tier)===1&&Math.abs(d-(Math.min(old,tier)===0?close:mid))<1.2)tier=old;
          prior[i]=tier;
          const preferred=tier;
          while(tier<3&&levels[tier].active>=levels[tier].capacity)tier++;
          if(tier===3){pool.culled++;continue;}
          if(tier!==preferred)pool.downgraded++;
          const level=levels[tier],j=level.active++,ma=level.mesh.instanceMatrix.array,ca=level.mesh.instanceColor.array;
          for(let a=0;a<16;a++)ma[j*16+a]=matrix[i*16+a];
          ca[j*3]=colors[i*3];ca[j*3+1]=colors[i*3+1];ca[j*3+2]=colors[i*3+2];
        }
      }
      for(const level of levels){
        const mesh=level.mesh;mesh.count=level.active;mesh.visible=level.active>0;mesh.castShadow=shadow&&mesh===levels[0].mesh;
        if(!mesh.visible)continue;
        mesh.instanceMatrix.clearUpdateRanges();mesh.instanceMatrix.addUpdateRange(0,level.active*16);mesh.instanceMatrix.needsUpdate=true;
        mesh.instanceColor.clearUpdateRanges();mesh.instanceColor.addUpdateRange(0,level.active*3);mesh.instanceColor.needsUpdate=true;
      }
    }
    force=false;revision++;stats.rebuilds++;
  }
  function diagnostics(){let triangles=0,drawCalls=0,capacity=0,active=0,shadowTriangles=0;const detail={};for(const p of pools){detail[p.kind]={sourceInstances:p.n,culled:p.culled,budgetDowngrades:p.downgraded,levels:p.levels.map((l,tier)=>{const tris=l.active*l.triangles;triangles+=tris;capacity+=l.capacity;active+=l.active;if(l.active)drawCalls++;if(l.mesh.castShadow)shadowTriangles+=tris;return{tier,instances:l.active,capacity:l.capacity,trianglesPerInstance:l.triangles,triangles:tris,castsShadow:l.mesh.castShadow};})};}return{...stats,quality,revision,geometryTemplates:geometries.length,sharedMaterials:materials.length,fixedInstanceCapacity:capacity,visibleInstances:active,visibleTriangles:triangles,shadowTriangles,drawCalls,kinds:detail};}
  return{addGrass:entries=>pending.grass.push(...entries),addLeaves:entries=>pending.leaves.push(...entries),addFerns:entries=>pending.ferns.push(...entries),addForest:entries=>pending.forest.push(...entries),addCedars:entries=>pending.cedar.push(...entries),setForestTexture:t=>{forestTexture=t;},seal,update,setQuality(q){quality=q==='low'?'low':q==='medium'?'medium':'high';force=true;},getDiagnostics:diagnostics,dispose(){for(const p of pools)for(const l of p.levels){l.mesh.removeFromParent();l.mesh.dispose();}for(const g of geometries)g.dispose();for(const m of materials)m.dispose();for(const p of pools){p.levels[0].mesh.customDepthMaterial.dispose();p.levels[0].mesh.customDistanceMaterial.dispose();}}};
};
