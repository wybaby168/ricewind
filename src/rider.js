/* Ricewind IV — Hinako / 阳菜子, anatomical head and articulated rig in metres. */
window.createRider=function(T,assets={}){
  const group=new T.Group();group.name='阳菜子与自行车';const bike=new T.Group(),character=new T.Group();bike.name='City bicycle';character.name='阳菜子';group.add(bike,character);
  const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),TAU=Math.PI*2;
  let randomSeed=293847;const random=()=>{randomSeed=(Math.imul(randomSeed,1664525)+1013904223)>>>0;return randomSeed/4294967296;};
  function microNormal(kind){const n=128,p=new Uint8Array(n*n*4);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const k=(y*n+x)*4,a=kind==='hair'?Math.sin(x*.75)*.24:kind==='fabric'?Math.sin(x*Math.PI*.5)*.20:0,b=kind==='fabric'?Math.sin(y*Math.PI*.5)*.20:0,noise=(random()-.5)*(kind==='skin'?.025:.06);p[k]=128+(a+noise)*127;p[k+1]=128+(b+noise)*127;p[k+2]=252;p[k+3]=255;}const tx=new T.DataTexture(p,n,n,T.RGBAFormat);tx.wrapS=tx.wrapT=T.RepeatWrapping;tx.magFilter=T.LinearFilter;tx.minFilter=T.LinearMipmapLinearFilter;tx.generateMipmaps=true;tx.needsUpdate=true;return tx;}
  function tile(tx,repeat=1){if(!tx)return null;const q=tx.clone();q.wrapS=q.wrapT=T.RepeatWrapping;q.repeat.set(repeat,repeat);q.needsUpdate=true;return q;}
  const fabricNormal=microNormal('fabric'),skinNormal=microNormal('skin'),hairNormal=microNormal('hair');
  const fabricMap=tile(assets.fabric,3),navyMap=tile(assets.navy,4),hairMap=tile(assets.hair,1),canvasMap=tile(assets.canvas,3);
  function standard(color,roughness=.7,metalness=0,extra={}){return new T.MeshStandardMaterial({color,roughness,metalness,...extra});}
  const M={paint:standard(0x85a89b,.28,.65),paintDark:standard(0x506f67,.35,.6),chrome:standard(0xc6caca,.23,.95),brass:standard(0xb99c6a,.39,.78),rubber:standard(0x222522,.86),cream:standard(0xded8c8,.77),leather:standard(0x4a3023,.43,0,{normalMap:fabricNormal,normalScale:new T.Vector2(.06,.06)}),wicker:standard(0x9d794c,.82),wickerLight:standard(0xbe9968,.81),white:standard(0xeeeae2,.91,0,{map:fabricMap,normalMap:fabricNormal,normalScale:new T.Vector2(.12,.12)}),navy:standard(0x263044,.89,0,{map:navyMap,normalMap:fabricNormal,normalScale:new T.Vector2(.14,.14),side:T.DoubleSide}),navyLight:standard(0x3a4351,.9,0,{normalMap:fabricNormal,normalScale:new T.Vector2(.13,.13)}),red:standard(0x863936,.78,0,{normalMap:fabricNormal,normalScale:new T.Vector2(.08,.08),side:T.DoubleSide}),skin:new T.MeshPhysicalMaterial({color:assets.skinColor||0xe2b59d,roughness:.61,metalness:0,normalMap:skinNormal,normalScale:new T.Vector2(.06,.06),clearcoat:.04,clearcoatRoughness:.7}),skinWarm:standard(0xc18b74,.67),hair:new T.MeshPhysicalMaterial({color:hairMap?0xb8b0a6:0x302820,map:hairMap,roughness:.69,metalness:0,normalMap:hairNormal,normalScale:new T.Vector2(.025,.018)}),hairLight:standard(hairMap?0xccc0b1:0x49372b,.72,0,{map:hairMap,normalMap:hairNormal,normalScale:new T.Vector2(.020,.015)}),hairDeep:standard(0x1d1a18,.49),pack:standard(0x9a8767,.9,0,{map:canvasMap,normalMap:fabricNormal,normalScale:new T.Vector2(.17,.17)}),packDark:standard(0x6e573e,.62),leaf:standard(0x56764b,.83),flower:standard(0xe6c581,.8),flowerPink:standard(0xcb9aa3,.79),lamp:standard(0xffefd1,.22,0,{emissive:0xffd8a4,emissiveIntensity:.25}),reflector:standard(0xbb3327,.3,0,{emissive:0xa5271c,emissiveIntensity:.2})};
  M.face=standard(0xffffff,.66,0,{vertexColors:true,normalMap:skinNormal,normalScale:new T.Vector2(.025,.025)});
  M.socks=standard(0x252d36,.95,0,{normalMap:fabricNormal,normalScale:new T.Vector2(.18,.11)});
  M.sclera=standard(0xd4cec3,.54);M.iris=standard(0xffffff,.47,0,{vertexColors:true});M.pupil=standard(0x0e0b08,.36);
  M.lid=standard(assets.skinColor||0xe2b59d,.74);M.lips=standard(0xffffff,.67,0,{vertexColors:true});M.mouth=standard(0x8b5a51,.88);M.nostril=standard(0x735046,.93);M.tear=standard(0xc39783,.73);M.brow=standard(0x34271f,.85);
  const sphereG=new T.SphereGeometry(1,28,22),cylG=new T.CylinderGeometry(1,1,1,14,1),boxG=new T.BoxGeometry(1,1,1);
  function mesh(parent,geo,mat,pos,scale,rot){const m=new T.Mesh(geo,mat);if(pos)m.position.set(...pos);if(scale)m.scale.set(...scale);if(rot)m.rotation.set(...rot);m.castShadow=m.receiveShadow=true;parent.add(m);return m;}
  function ell(parent,mat,p,s,r){return mesh(parent,sphereG,mat,p,s,r);}
  function box(parent,mat,p,s,r){return mesh(parent,boxG,mat,p,s,r);}
  function rod(parent,a,b,r,mat,r2){const pa=V(...a),pb=V(...b),d=pb.clone().sub(pa),g=r2===undefined?cylG:new T.CylinderGeometry(r2,r,1,16);const m=mesh(parent,g,mat,pa.clone().add(pb).multiplyScalar(.5).toArray(),r2===undefined?[r,d.length(),r]:[1,d.length(),1]);m.quaternion.setFromUnitVectors(V(0,1,0),d.normalize());return m;}
  function curve(parent,pts,r,mat,segments=32){return mesh(parent,new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p=>V(...p))),segments,r,7,false),mat);}
  function torus(parent,r,t,mat,p,rot=[0,Math.PI/2,0],arc=TAU){return mesh(parent,new T.TorusGeometry(r,t,10,80,arc),mat,p,null,rot);}
  function poly(parent,pts,mat){const p=[],uv=[];for(let i=1;i<pts.length-1;i++){p.push(...pts[0],...pts[i],...pts[i+1]);uv.push(0,0,1,0,1,1);}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.computeVertexNormals();return mesh(parent,g,mat);}
  function gridGeom(nu,nv,fn,flip=false){const p=[],uv=[],idx=[];for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){const v=fn(i/nu,j/nv);p.push(v[0],v[1],v[2]);uv.push(v[3]??i/nu,v[4]??j/nv);}for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const k=j*(nu+1)+i;if(flip)idx.push(k,k+nu+1,k+1,k+1,k+nu+1,k+nu+2);else idx.push(k,k+1,k+nu+1,k+1,k+nu+2,k+nu+1);}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;}
  function sampleRings(rings,y){let a=rings[0],b=rings[1];for(let i=0;i<rings.length-1;i++){if(y>=rings[i][0]){a=rings[i];b=rings[i+1];}}const t=T.MathUtils.clamp((y-a[0])/(b[0]-a[0]),0,1);return [y,...a.slice(1).map((v,i)=>T.MathUtils.lerp(v,b[i+1],t))];}
  function loft(parent,rings,mat,n=64,ny=32,wrinkles=0){const ymin=rings[0][0],ymax=rings[rings.length-1][0];return mesh(parent,gridGeom(n,ny,(u,v)=>{const y=T.MathUtils.lerp(ymin,ymax,v),r=sampleRings(rings,y),a=u*TAU,w=1+wrinkles*Math.sin(a*9+v*18)*Math.sin(Math.PI*v);return [Math.sin(a)*r[2]*w,y,r[1]+Math.cos(a)*r[3]*w,u*3,v*3];}),mat);}
  // Every batch retains texture coordinates; material maps remain real 3D surface textures.
  function batch(root){root.updateMatrixWorld(true);const inv=root.matrixWorld.clone().invert(),buckets=new Map(),old=[];root.traverse(o=>{if(o.isMesh){old.push(o);const key=o.material.uuid;if(!buckets.has(key))buckets.set(key,{mat:o.material,p:[],n:[],uv:[],c:[]});const b=buckets.get(key),g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();g.applyMatrix4(inv.clone().multiply(o.matrixWorld));const p=g.attributes.position.array,n=g.attributes.normal.array,uv=g.attributes.uv?.array,cc=g.attributes.color?.array;for(let i=0;i<p.length;i++){b.p.push(p[i]);b.n.push(n[i]);b.c.push(cc?cc[i]:1);}if(uv)for(let i=0;i<uv.length;i++)b.uv.push(uv[i]);else for(let i=0;i<p.length/3;i++)b.uv.push(0,0);g.dispose();}});old.forEach(o=>o.parent.remove(o));for(const b of buckets.values()){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(b.p,3));g.setAttribute('normal',new T.Float32BufferAttribute(b.n,3));g.setAttribute('uv',new T.Float32BufferAttribute(b.uv,2));g.setAttribute('color',new T.Float32BufferAttribute(b.c,3));mesh(root,g,b.mat);}return root;}
  const fixed=new T.Group();bike.add(fixed);
  // Main steel frame: a genuinely open step-through geometry.
  curve(fixed,[[0,.60,.49],[0,.48,.31],[0,.37,.07],[0,.40,-.12],[0,.82,-.24]],.028,M.paint);
  curve(fixed,[[0,.81,-.24],[0,.60,-.15],[0,.47,.10],[0,.56,.46]],.022,M.paint);
  rod(fixed,[0,.34,.025],[0,.83,-.24],.025,M.paint);
  rod(fixed,[0,.58,.49],[0,.91,.37],.032,M.paint);
  rod(fixed,[0,.82,-.24],[0,.86,-.27],.013,M.chrome);
  for(const s of [-1,1]){rod(fixed,[s*.065,.35,-.55],[s*.045,.35,.025],.012,M.paint);rod(fixed,[s*.065,.35,-.55],[s*.035,.81,-.22],.012,M.paint);}
  ell(fixed,M.leather,[0,.868,-.222],[.122,.037,.102]);
  ell(fixed,M.leather,[0,.864,-.145],[.069,.027,.090]);
  rod(fixed,[-.05,.825,-.30],[-.05,.825,-.12],.008,M.chrome);rod(fixed,[.05,.825,-.30],[.05,.825,-.12],.008,M.chrome);
  // Chaincase, enclosed chain, rear gears and crank axle.
  ell(fixed,M.paintDark,[.071,.34,-.11],[.018,.102,.282]);
  ell(fixed,M.paint,[.089,.34,-.105],[.013,.088,.268]);
  torus(fixed,.097,.008,M.brass,[.105,.34,.025]);
  rod(fixed,[-.12,.34,.025],[.125,.34,.025],.023,M.chrome);
  for(const s of [-1,1]){curve(fixed,[[s*.08,.35,-.55],[s*.105,.75,-.73],[s*.10,.78,-.43]],.008,M.chrome);rod(fixed,[s*.10,.78,-.85],[s*.10,.78,-.43],.009,M.chrome);}
  for(let j=0;j<5;j++)rod(fixed,[-.105,.78,-.83+j*.09],[.105,.78,-.83+j*.09],.007,M.chrome);
  box(fixed,M.reflector,[0,.73,-.88],[.073,.044,.017]);
  // Rear mudguard follows the upper tyre, with thin silver edge piping.
  const rearPts=[];for(let i=0;i<=32;i++){const a=-.17+Math.PI*1.25*i/32;rearPts.push([0,.35+Math.sin(a)*.38,-.55+Math.cos(a)*.38]);}
  curve(fixed,rearPts,.033,M.paint,40);
  for(const s of [-1,1])curve(fixed,rearPts.map(p=>[s*.024,p[1]+.004,p[2]]),.003,M.chrome,40);
  rod(fixed,[0,.79,-.52],[0,.72,-.88],.008,M.chrome);
  // Frame badge and a small bell.
  ell(fixed,M.brass,[0,.79,.424],[.019,.031,.008]);
  batch(fixed);
  function makeWheel(){const w=new T.Group();torus(w,.318,.032,M.rubber,[0,0,0]);torus(w,.282,.014,M.chrome,[0,0,0]);for(const s of [-1,1]){torus(w,.314,.0035,M.cream,[s*.023,0,0]);for(let i=0;i<20;i++){const a=i/20*Math.PI*2;rod(w,[s*.032,.021*Math.cos(a+.4),.021*Math.sin(a+.4)],[s*.007,.28*Math.cos(a),.28*Math.sin(a)],.0019,M.chrome);}}rod(w,[-.044,0,0],[.044,0,0],.024,M.chrome);box(w,M.cream,[.019,.205,.02],[.009,.058,.02],[Math.PI*.11,0,0]);return batch(w);}
  const rearWheel=makeWheel();rearWheel.position.set(0,.35,-.55);bike.add(rearWheel);
  const steering=new T.Group();steering.position.set(0,.68,.46);bike.add(steering);
  const frontFixed=new T.Group();steering.add(frontFixed);
  // Grip centres are 46 cm apart. Moderately swept grips let the forearm,
  // wrist and palm follow one line instead of folding the wrist inward.
  // Their contact anchors and axes come from the actual leather cylinders.
  const fittedBar=!!assets.meshy?.rig,barWidth=fittedBar?.230:.30,barRise=fittedBar?.060:0,barSweep=fittedBar?-.0145:0,barScale=barWidth/.30;
  for(const s of [-1,1])curve(frontFixed,[[s*.066,-.33,.16],[s*.068,-.23,.115],[s*.039,.04,-.025],[s*.028,.16,-.08]],.014,M.paint);
  rod(frontFixed,[0,.11,-.052],[0,.36+barRise,-.132+barSweep*.34],.014,M.chrome);
  curve(frontFixed,fittedBar?[[-.2795,.467,-.21],[-.1805,.467,-.21],[-.155,.474,-.17],[0,.475,-.145],[.155,.474,-.17],[.1805,.467,-.21],[.2795,.467,-.21]]:[[-.30,.407,-.205],[-.30,.409,-.13],[-.23,.414,-.085],[0,.415,-.11],[.23,.414,-.085],[.30,.409,-.13],[.30,.407,-.205]].map(p=>[p[0]*barScale,p[1]+barRise,p[2]+barSweep*(.34+.66*Math.abs(p[0])/.30)]),.012,M.chrome);
  const grips=[];
  for(const s of [-1,1]){const centre=V(s*barWidth,.407+barRise,(-.146-.245)*.5+barSweep),axis=fittedBar?V(s,0,0):V(0,0,-1),a=centre.clone().addScaledVector(axis,-.0495),b=centre.clone().addScaledVector(axis,.0495);rod(frontFixed,a.toArray(),b.toArray(),.019,M.leather);const anchor=new T.Object3D();anchor.name=(s<0?'Right':'Left')+' real leather grip';anchor.position.copy(centre);anchor.userData.radius=.019;anchor.userData.halfLength=.0495;anchor.userData.axis=axis.toArray();anchor.userData.side=s;steering.add(anchor);grips.push(anchor);}
  for(const s of [-1,1])rod(frontFixed,[s*.275*barScale,.401+barRise,-.148+barSweep],[s*.265*barScale,.378+barRise,-.218+barSweep],.006,M.chrome);
  ell(frontFixed,M.brass,[-.19*barScale,.433+barRise,-.105+barSweep*.76],[.025,.016,.025]);
  curve(frontFixed,[[-.25*barScale,.39+barRise,-.13+barSweep],[-.23,.17,-.07],[-.10,-.02,.02],[-.02,-.05,.13]],.003,M.rubber);
  curve(frontFixed,[[.25*barScale,.39+barRise,-.13+barSweep],[.22,.13,-.07],[.05,-.03,.02],[.01,-.07,.15]],.003,M.rubber);
  const fp=[];for(let i=0;i<=30;i++){const a=-.10+Math.PI*1.22*i/30;fp.push([0,-.33+Math.sin(a)*.38,.16+Math.cos(a)*.38]);}curve(frontFixed,fp,.032,M.paint,36);
  for(const s of [-1,1]){curve(frontFixed,fp.map(p=>[s*.024,p[1]+.004,p[2]]),.003,M.chrome,36);rod(frontFixed,[s*.055,-.33,.16],[s*.046,-.12,.48],.006,M.chrome);}
  // Lamp points forward; parent can vary emissive intensity with time of day.
  ell(frontFixed,M.chrome,[0,.09,.39],[.052,.048,.065]);
  ell(frontFixed,M.lamp,[0,.09,.448],[.043,.039,.012]);
  // Woven wicker basket: open top, elliptical struts and horizontal weave.
  const basketY=.245,basketZ=.295;
  box(frontFixed,M.wicker,[0,basketY-.12,basketZ],[.34,.018,.22]);
  for(let j=0;j<7;j++){const y=basketY-.12+j*.038,t=j/6,rx=.177+t*.043,rz=.122+t*.025,pts=[];for(let k=0;k<=48;k++){const a=k/48*Math.PI*2;pts.push([rx*Math.cos(a),y,basketZ+rz*Math.sin(a)]);}curve(frontFixed,pts,j===6?.011:.0055,j%2?M.wickerLight:M.wicker,48);}
  for(let k=0;k<24;k++){const a=k/24*Math.PI*2;curve(frontFixed,[[.177*Math.cos(a),basketY-.12,basketZ+.122*Math.sin(a)],[.195*Math.cos(a),basketY,basketZ+.135*Math.sin(a)],[.22*Math.cos(a),basketY+.108,basketZ+.147*Math.sin(a)]],.004,M.wickerLight,8);}
  for(const s of [-1,1])rod(frontFixed,[s*.13,-.12,.22],[s*.15,basketY-.12,basketZ],.0055,M.chrome);
  // A few roadside flowers peek above the basket rim.
  for(let i=0;i<5;i++){const a=i*2.4,x=Math.cos(a)*.075,z=basketZ+Math.sin(a)*.065,top=.39+(i%3)*.025;curve(frontFixed,[[x*.5,.18,basketZ],[x,.30,z],[x+.02,top,z]],.003,M.leaf,9);ell(frontFixed,M.leaf,[x-.018,.31,z],[.03,.011,.014],[0,0,.5]);ell(frontFixed,M.brass,[x+.02,top,z],[.012,.009,.012]);for(let p=0;p<5;p++){const b=p*Math.PI*.4;ell(frontFixed,i%2?M.flowerPink:M.flower,[x+.02+Math.cos(b)*.018,top+.004,z+Math.sin(b)*.018],[.016,.007,.012],[0,-b,0]);}}
  batch(frontFixed);
  const frontWheel=makeWheel();frontWheel.position.set(0,-.33,.16);steering.add(frontWheel);
  const pedals=[];
  const crank=new T.Group();crank.position.set(0,.34,.025);bike.add(crank);
  for(const s of [-1,1]){rod(crank,[s*.113,0,0],[s*.113,0,s*.145],.010,M.chrome);const pg=new T.Group();box(pg,M.rubber,[0,0,0],[.091,.027,.065]);box(pg,M.chrome,[0,-.009,0],[.10,.009,.07]);box(pg,M.brass,[0,0,.037],[.047,.014,.004]);batch(pg);bike.add(pg);pedals.push(pg);}batch(crank);
  // A Meshy asset replaces the entire legacy avatar before its high-density meshes are built.
  if(assets.meshy?.rig){
    const updateBike=(state={})=>{const angle=Number.isFinite(state.pedalAngle)?state.pedalAngle:0;rearWheel.rotation.x=frontWheel.rotation.x=state.wheelSpin||0;steering.rotation.y=state.steer||0;crank.rotation.x=angle;for(let i=0;i<2;i++){const side=i===0?-1:1,a=angle+(side===-1?Math.PI:0);pedals[i].position.set(side*.145,.34-Math.sin(a)*.145,.025+Math.cos(a)*.145);pedals[i].rotation.x=.055*Math.sin(a);}};
    return window.createMeshyRider(T,assets.meshy,{group,bike,character,materials:M,headlight:M.lamp,parts:{bike,character,steering,frontWheel,rearWheel,crank,pedals,grips},updateBike});
  }
  // Tailored cotton blouse, narrowed to natural adolescent proportions from the reference.
  const body=new T.Group();body.name='Tailored sailor uniform';character.add(body);
  const blouseRings=[[.982,-.220,.139,.078],[1.018,-.212,.143,.083],[1.10,-.17,.136,.084],[1.21,-.111,.146,.091],[1.31,-.064,.158,.085],[1.373,-.043,.160,.068],[1.408,-.028,.113,.054],[1.439,-.017,.042,.036]];
  loft(body,blouseRings,M.white,112,64,.012);
  // The anatomical head includes its continuous neck; no overlapping legacy neck loft.
  const waistRings=[[.982,-.22,.145,.084],[1.010,-.213,.147,.087]];loft(body,waistRings,M.navy,80,8);
  function garmentZ(x,y,front=true,offset=.004){const r=sampleRings(blouseRings,y);return r[1]+(front?1:-1)*(r[3]*Math.sqrt(Math.max(0,1-x*x/(r[2]*r[2])))+offset);}
  function collarTriangle(points){const p=[],uv=[],idx=[],rows=[],n=22;for(let i=0;i<=n;i++){rows[i]=[];for(let j=0;j<=n-i;j++){const u=i/n,v=j/n,x=points[0][0]*(1-u-v)+points[1][0]*u+points[2][0]*v,y=points[0][1]*(1-u-v)+points[1][1]*u+points[2][1]*v;rows[i][j]=p.length/3;p.push(x,y,garmentZ(x,y,true,.005));uv.push(x*16,y*16);}}for(let i=0;i<n;i++)for(let j=0;j<n-i;j++){idx.push(rows[i][j],rows[i+1][j],rows[i][j+1]);if(j<n-i-1)idx.push(rows[i+1][j],rows[i+1][j+1],rows[i][j+1]);}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();mesh(body,g,M.navy);}
  function seam(points,r=.001,mat=M.white,front=true,offset=.007){const c=new T.CatmullRomCurve3(points.map(p=>V(p[0],p[1],0))),pts=c.getPoints(48).map(p=>[p.x,p.y,garmentZ(p.x,p.y,front,offset)]);curve(body,pts,r,mat,48);}
  for(const s of [-1,1]){collarTriangle([[s*.142,1.384],[s*.037,1.432],[0,1.235]]);seam([[s*.132,1.381],[s*.041,1.419],[s*.006,1.253]],.00155);seam([[s*.122,1.375],[s*.047,1.403],[s*.013,1.272]],.0013);}
  const backCollar=gridGeom(42,34,(u,v)=>{const y=1.23+v*.17,w=.125+v*.014,x=(u*2-1)*w;return [x,y,garmentZ(x,y,false,.005),u*2,v*2];});mesh(body,backCollar,M.navy);
  seam([[-.129,1.386],[-.120,1.244],[.120,1.244],[.129,1.386]],.0016,M.white,false);seam([[-.119,1.374],[-.110,1.256],[.110,1.256],[.119,1.374]],.00125,M.white,false);
  // The breast pocket, hem stitching and subtle vertical tailoring seams.
  {const x=.072,y=1.194,w=.043,h=.052;const g=gridGeom(12,14,(u,v)=>{const xx=x+(u-.5)*w,yy=y+(v-.5)*h;return[xx,yy,garmentZ(xx,yy,true,.002),u,v];});mesh(body,g,M.white);seam([[x-w/2,y+h/2],[x+w/2,y+h/2]],.00055,M.cream,true,.003);}
  seam([[-.119,1.025],[0,1.021],[.119,1.025]],.00055,M.cream);for(const s of [-1,1])seam([[s*.115,1.06],[s*.120,1.17],[s*.127,1.27]],.00045,M.cream);
  // Scarf hangs as gently folded fabric with actual thickness and a small knot.
  ell(body,M.red,[0,1.236,.005],[.013,.016,.011]);
  for(const s of [-1,1]){const g=gridGeom(12,30,(u,v)=>{const width=(.011+Math.sin(v*Math.PI)*.004)*(1-.5*Math.pow(v,8)),x=s*.008+(u-.5)*width+s*.009*v,y=1.229-.156*v,z=.008-.080*v+.003*Math.sin(u*Math.PI*2)+.006*Math.sin(v*Math.PI);return[x,y,z,u,v*2];},true);mesh(body,g,M.red);}
  // A compact canvas rucksack with seams, flap, pockets and leather buckles.
  function roundedBox(parent,mat,c,s,r=.025){const pts=[];const shape=new T.Shape();const w=s[0]/2,h=s[1]/2;shape.moveTo(-w+r,-h);shape.lineTo(w-r,-h);shape.quadraticCurveTo(w,-h,w,-h+r);shape.lineTo(w,h-r);shape.quadraticCurveTo(w,h,w-r,h);shape.lineTo(-w+r,h);shape.quadraticCurveTo(-w,h,-w,h-r);shape.lineTo(-w,-h+r);shape.quadraticCurveTo(-w,-h,-w+r,-h);const geo=new T.ExtrudeGeometry(shape,{depth:s[2],bevelEnabled:true,bevelSegments:4,steps:1,bevelSize:r*.35,bevelThickness:r*.35,curveSegments:10});geo.translate(0,0,-s[2]/2);return mesh(parent,geo,mat,c);}
  roundedBox(body,M.pack,[0,1.196,-.272],[.215,.265,.080],.028);
  roundedBox(body,M.pack,[0,1.103,-.321],[.165,.087,.032],.013);
  roundedBox(body,M.packDark,[0,1.319,-.285],[.220,.072,.086],.020);
  roundedBox(body,M.pack,[0,1.328,-.291],[.214,.063,.085],.018);
  for(const s of [-1,1]){curve(body,[[s*.080,1.34,-.259],[s*.122,1.397,-.09],[s*.125,1.35,-.006],[s*.118,1.15,-.073],[s*.085,1.06,-.23]],.008,M.packDark,36);roundedBox(body,M.packDark,[s*.048,1.161,-.346],[.014,.127,.007],.002);box(body,M.brass,[s*.048,1.191,-.352],[.022,.020,.004]);box(body,M.pack,[s*.048,1.191,-.356],[.013,.011,.004]);}
  curve(body,[[-.035,1.367,-.268],[-.033,1.392,-.27],[.033,1.392,-.27],[.035,1.367,-.268]],.006,M.packDark,24);
  for(const s of [-1,1])curve(body,[[s*.091,1.31,-.319],[s*.099,1.16,-.319],[s*.076,1.078,-.319]],.0007,M.cream,24);
  batch(body);
  // The reference-guided anatomical head preserves a full occiput, real orbits and connected eyelids.
  const portrait=window.createHinakoHead(T,assets),{head,hair,eyes,headSkin}=portrait;
  head.position.y=hair.position.y=-.056;body.add(head,hair);
  const headY=1.525;
  function updateFace(time,state={}){portrait.update(time,state);}
  // Continuous swept skin: no detached primitive joints at elbows or knees.
  function makeSweep(mat,nr=48,nl=48){const g=gridGeom(nr,nl,(u,v)=>[Math.cos(u*TAU)*.02,v,Math.sin(u*TAU)*.02,u*2,v*2]);g.boundingSphere=new T.Sphere(V(0,1,0),1.7);const m=mesh(character,g,mat);return {mesh:m,nr,nl};}
  function sweepUpdate(part,centres,radii,oval=1){const c=new T.CatmullRomCurve3(centres,false,'centripetal'),p=part.mesh.geometry.attributes.position,normal=V(),binormal=V(),at=V(),dir=V();for(let j=0;j<=part.nl;j++){const v=j/part.nl;c.getPoint(v,at);c.getTangent(v,dir).normalize();normal.set(1,0,0).addScaledVector(dir,-dir.x).normalize();binormal.crossVectors(dir,normal).normalize();const rf=v*(radii.length-1),ri=Math.min(radii.length-2,Math.floor(rf)),rad=T.MathUtils.lerp(radii[ri],radii[ri+1],rf-ri);for(let i=0;i<=part.nr;i++){const a=i/part.nr*TAU,co=Math.cos(a)*rad,si=Math.sin(a)*rad*oval;p.setXYZ(j*(part.nr+1)+i,at.x+normal.x*co+binormal.x*si,at.y+normal.y*co+binormal.y*si,at.z+normal.z*co+binormal.z*si);}}p.needsUpdate=true;part.mesh.geometry.computeVertexNormals();}
  function solveLimb(a,b,l1,l2,pole){const dir=b.clone().sub(a),raw=dir.length(),d=Math.min(raw,l1+l2-.00001);dir.divideScalar(raw||1);const along=(l1*l1-l2*l2+d*d)/(2*d),h=Math.sqrt(Math.max(0,l1*l1-along*along)),perp=pole.clone().addScaledVector(dir,-pole.dot(dir)).normalize();return a.clone().addScaledVector(dir,along).addScaledVector(perp,h);}
  function makeHand(side){const h=new T.Group();const palm=gridGeom(56,36,(u,v)=>{const a=u*TAU,z=-.034+v*.067,w=.0205*(.85+.15*Math.sin(v*Math.PI)),th=.009*(.85+.15*Math.sin(v*Math.PI)),x=Math.cos(a)*w,y=.021+Math.sin(a)*th;return[x,y,z,u,v];});mesh(h,palm,M.skin);
    for(let i=0;i<4;i++){const z=-.025+i*.016,L=[.90,1,.98,.81][i],points=[[side*.014,.023,z],[side*.026,.014,z],[side*.025,-.004,z],[side*.014,-.014*L,z],[side*.003,-.014*L,z-.001]],path=new T.CatmullRomCurve3(points.map(p=>V(...p)));const g=gridGeom(12,18,(u,v)=>{const c=path.getPoint(v),d=path.getTangent(v).normalize(),n=V(0,0,1),b=V().crossVectors(d,n).normalize(),a=u*TAU,r=.0047*(1-.33*v);c.addScaledVector(n,Math.cos(a)*r).addScaledVector(b,Math.sin(a)*r);return[c.x,c.y,c.z,u,v];});mesh(h,g,M.skin);}
    const thumbPath=[[side*-.014,.025,-.028],[side*-.027,.018,-.016],[side*-.025,.004,.001],[side*-.017,-.003,.008]];curve(h,thumbPath,.0056,M.skin,24);batch(h);character.add(h);return h;}
  function makeRelaxedHand(side){const h=new T.Group();h.name='Relaxed articulated hand';mesh(h,gridGeom(48,36,(u,v)=>{const a=u*TAU,y=.006-v*.063,w=.0185*(.94+.06*Math.sin(v*Math.PI));return[Math.cos(a)*w,y,Math.sin(a)*.009,u,v];}),M.skin);for(let i=0;i<4;i++){const x=(-1.5+i)*.0105,L=[.035,.044,.042,.033][i],c=new T.CatmullRomCurve3([V(x,-.049,.001),V(x,-.049-L*.48,.004),V(x+side*.001,-.049-L,.009)]);mesh(h,gridGeom(12,20,(u,v)=>{const p=c.getPoint(v),r=.0045*(1-.34*v),a=u*TAU;return[p.x+Math.cos(a)*r,p.y,p.z+Math.sin(a)*r,u,v];}),M.skin);}curve(h,[[side*.016,-.012,.002],[side*.028,-.028,.004],[side*.024,-.048,.010]],.0054,M.skin,24);batch(h);h.visible=false;character.add(h);return h;}
  function makeShoe(){const shoe=new T.Group(),shape=[[-.091,.026,.022],[-.073,.034,.034],[-.025,.036,.045],[.025,.043,.032],[.082,.042,.022],[.124,.023,.017],[.137,.003,.010]];
    function section(z){let a=shape[0],b=shape[1];for(let i=0;i<shape.length-1;i++)if(z>=shape[i][0]){a=shape[i];b=shape[i+1];}const t=T.MathUtils.clamp((z-a[0])/(b[0]-a[0]),0,1);return[T.MathUtils.lerp(a[1],b[1],t),T.MathUtils.lerp(a[2],b[2],t)];}
    const upper=gridGeom(72,66,(u,v)=>{const z=-.091+v*.228,[w,h]=section(z),a=u*TAU,y=.013+Math.max(0,Math.sin(a))*h;return[Math.cos(a)*w,y,z,u*2,v*2];});mesh(shoe,upper,M.leather);
    const sole=gridGeom(64,20,(u,v)=>{const a=u*TAU,z=-.09+v*.226,[w]=section(z);return[Math.cos(a)*(w+.0018),.006+Math.sin(a)*.006,z,u,v];});mesh(shoe,sole,M.rubber);
    curve(shoe,[[-.028,.029,.015],[-.034,.031,.071],[0,.033,.111],[.034,.031,.071],[.028,.029,.015]],.00115,M.packDark,42);
    curve(shoe,[[-.031,.039,.004],[0,.054,.003],[.031,.039,.004]],.0047,M.leather,24);
    curve(shoe,[[-.017,.042,.008],[0,.047,.015],[.017,.042,.008]],.00065,M.cream,24);
    batch(shoe);character.add(shoe);return shoe;}
  const arms=[],legs=[];
  function sleeveCapGeometry(){return gridGeom(64,18,(u,v)=>{const a=u*TAU,r=.054*Math.sin(v*Math.PI/2);return[Math.cos(a)*r,-.16*Math.cos(v*Math.PI/2),Math.sin(a)*r*.94,u*2,v];},true);}
  function sleeveGeometry(){return gridGeom(64,36,(u,v)=>{const a=u*TAU,r=(.054+.010*Math.sin(Math.PI*v))*(1+.022*Math.sin(a*10+v*11)*Math.sin(Math.PI*v));return[Math.cos(a)*r,v,Math.sin(a)*r*.94,u*2,v*2];},true);}
  function setBetween(m,a,b){m.position.copy(a);m.scale.y=a.distanceTo(b);m.quaternion.setFromUnitVectors(V(0,1,0),b.clone().sub(a).normalize());}
  for(const side of [-1,1]){const arm={side,skin:makeSweep(M.skin,32,38),sleeve:mesh(character,sleeveGeometry(),M.white),shoulderCap:mesh(character,sleeveCapGeometry(),M.white),cuff:mesh(character,new T.CylinderGeometry(.056,.056,1,64,1,true),M.navy),braid:mesh(character,new T.CylinderGeometry(.0564,.0564,1,64,1,true),M.white),hand:makeHand(side),relaxedHand:makeRelaxedHand(side),shoulder:V(),elbow:V(),wrist:V()};arms.push(arm);
    const leg={side,skin:makeSweep(M.skin,40,42),sock:makeSweep(M.socks,32,28),shoe:makeShoe(),hip:V(),knee:V(),ankle:V()};legs.push(leg);}
  // A many-fold skirt drapes over the actual knees, while the waistband stays fitted.
  const clothState={knees:[.80,.80],phase:0,lapY:.86};
  function skirtPoint(u,v){const a=u*TAU,front=Math.max(0,Math.cos(a)),lapY=clothState.lapY,s=v<.25?v/.25:(v<.57?(v-.25)/.32:(v-.57)/.43);let y,rx,rz,zc;
    const lapTop=T.MathUtils.lerp(.912,lapY,Math.pow(front,.35));
    if(v<.25){y=T.MathUtils.lerp(1.003,lapTop,s);rx=T.MathUtils.lerp(.147,.224,s);rz=T.MathUtils.lerp(.088,.296,s);zc=T.MathUtils.lerp(-.213,-.035,s);}else if(v<.57){y=T.MathUtils.lerp(lapTop,.756,s);rx=T.MathUtils.lerp(.224,.229,s);rz=T.MathUtils.lerp(.296,.300,s);zc=T.MathUtils.lerp(-.035,-.041,s);}else{y=T.MathUtils.lerp(.756,.623-.010*front+.005*Math.sin(a*2+clothState.phase),s);rx=T.MathUtils.lerp(.229,.230,s);rz=T.MathUtils.lerp(.300,.302,s);zc=T.MathUtils.lerp(-.041,-.049,s);}
    const phase=(u*28)%1,pleat=(1-4*Math.abs(phase-.5))*.0062*Math.pow(v,.6),crease=.0014*Math.sin(v*26+a*7)*Math.sin(Math.PI*v),r=pleat+crease;return[Math.sin(a)*(rx+r),y,zc+Math.cos(a)*(rz+r),u*7,v*3];}
  const skirtGeometry=gridGeom(224,40,skirtPoint,true);skirtGeometry.boundingSphere=new T.Sphere(V(0,.85,0),.7);const skirt=mesh(character,skirtGeometry,M.navy);skirt.name='Draped 28-pleat skirt';
  const skirtHem=mesh(character,gridGeom(224,4,(u,v)=>skirtPoint(u,.987+v*.013),true),M.navyLight);
  const lining=mesh(character,gridGeom(96,22,(u,v)=>{const a=u*TAU,r=.145+.057*v;return[Math.sin(a)*r,.985-.25*v,-.21+Math.cos(a)*r,u,v];},true),M.navy);
  let clothAccumulator=1,previousCadence=0;
  const axle=V(1,0,0),up=V(0,1,0),hairTime={value:0},hairWind={value:.001};
  let mode='ride',walkClock=0;
  const bodyPivot=V(0,1.003,-.213),headPivot=V(0,1.51,.019);
  function setMode(next){next=next==='walk'?'walk':'ride';if(mode!==next){mode=next;clothAccumulator=1;}lining.visible=mode==='ride';for(const a of arms){a.hand.traverse(o=>o.visible=mode==='ride');a.relaxedHand.traverse(o=>o.visible=mode==='walk');}}
  function poseBody(bob,walking=false,speed=0,waistY=.835){if(!walking){body.position.set(0,bob,0);body.rotation.set(0,0,0);for(const p of [head,hair]){p.rotation.set(0,0,0);p.position.set(0,-.056,0);}lining.position.set(0,0,0);lining.scale.set(1,1,1);}else{body.rotation.set(-.30+Math.min(2,speed)*.012,0,0);body.position.copy(V(0,waistY,0).sub(bodyPivot.clone().applyQuaternion(body.quaternion)));for(const p of [head,hair]){p.rotation.set(-body.rotation.x,0,0);p.position.copy(headPivot).add(V(0,-.056,0)).sub(headPivot.clone().applyQuaternion(p.quaternion));}lining.position.set(0,waistY-.985,.126);lining.scale.set(1,1,.6);}for(const p of [head,hair])p.updateMatrix();body.updateMatrix();}
  function poseLeg(leg,hip,ankle){const knee=solveLimb(hip,ankle,.375,.365,V(0,.15,1));leg.hip.copy(hip);leg.knee.copy(knee);leg.ankle.copy(ankle);sweepUpdate(leg.skin,[hip,hip.clone().lerp(knee,.64),knee,knee.clone().lerp(ankle,.55),ankle],[.056,.051,.038,.042,.025],.95);const sockTop=ankle.clone().lerp(knee,.80);sweepUpdate(leg.sock,[ankle,ankle.clone().lerp(sockTop,.5),sockTop],[.0285,.046,.049],.99);return knee;}
  function poseArm(arm,shoulder,wrist,pole){const reach=wrist.clone().sub(shoulder);if(reach.length()>.468)wrist.copy(shoulder).addScaledVector(reach.normalize(),.468);const elbow=solveLimb(shoulder,wrist,.245,.225,pole);arm.shoulder.copy(shoulder);arm.elbow.copy(elbow);arm.wrist.copy(wrist);sweepUpdate(arm.skin,[shoulder,shoulder.clone().lerp(elbow,.65),elbow,elbow.clone().lerp(wrist,.6),wrist],[.041,.038,.031,.032,.020],.94);const cuffA=shoulder.clone().lerp(elbow,.61),cuffB=shoulder.clone().lerp(elbow,.66);setBetween(arm.sleeve,shoulder,cuffA);arm.shoulderCap.position.copy(arm.sleeve.position);arm.shoulderCap.scale.copy(arm.sleeve.scale);arm.shoulderCap.quaternion.copy(arm.sleeve.quaternion);const centre=cuffA.clone().add(cuffB).multiplyScalar(.5);arm.cuff.position.copy(centre);arm.cuff.scale.y=cuffA.distanceTo(cuffB);arm.cuff.quaternion.copy(arm.sleeve.quaternion);arm.braid.position.copy(centre);arm.braid.scale.y=.0017;arm.braid.quaternion.copy(arm.sleeve.quaternion);}
  function poseCloth(fn,dt){clothAccumulator+=dt;if(clothAccumulator<1/30)return;clothAccumulator=0;for(const [m,isHem] of [[skirt,false],[skirtHem,true]]){const attr=m.geometry.attributes.position,nv=isHem?4:40;for(let j=0;j<=nv;j++)for(let i=0;i<=224;i++){const p=fn(i/224,isHem?.987+j/nv*.013:j/nv);if(isHem){const a=i/224*TAU;p[0]+=Math.sin(a)*.0011;p[2]+=Math.cos(a)*.0011;}attr.setXYZ(j*225+i,p[0],p[1],p[2]);}attr.needsUpdate=true;m.geometry.computeVertexNormals();}}
  function update(state={},dt=1/60,time=0){setMode('ride');const angle=Number.isFinite(state.pedalAngle)?state.pedalAngle:0,steer=Number.isFinite(state.steer)?state.steer:0,bob=state.pedaling?Math.sin(angle*2)*.0015:0;poseBody(bob);rearWheel.rotation.x=state.wheelSpin||0;frontWheel.rotation.x=state.wheelSpin||0;steering.rotation.y=steer;crank.rotation.x=angle;
    for(let i=0;i<legs.length;i++){const leg=legs[i],a=angle+(leg.side===-1?Math.PI:0),footPitch=.055*Math.sin(a),pedal=V(leg.side*.145,.34-Math.sin(a)*.145,.025+Math.cos(a)*.145);pedals[i].position.copy(pedal);pedals[i].rotation.x=footPitch;const ankle=pedal.clone().add(V(0,.074,-.055).applyAxisAngle(axle,footPitch)),hip=V(leg.side*.108,.943+bob,-.229);poseLeg(leg,hip,ankle);leg.shoe.position.copy(pedal).add(V(0,.0135,-.020).applyAxisAngle(axle,footPitch));leg.shoe.rotation.set(footPitch,0,0);clothState.knees[i]=leg.knee.y;}
    for(const arm of arms){const s=arm.side,shoulder=V(s*.148,1.365+bob,-.041),grip=V(s*.30,.407,-.203).applyAxisAngle(up,steer).add(steering.position),wrist=grip.clone().add(V(0,.027,-.036).applyAxisAngle(up,steer));poseArm(arm,shoulder,wrist,V(s*.25,-.8,-.6));arm.hand.position.copy(grip);arm.hand.rotation.set(0,steer,0);}
    clothState.phase=angle;clothState.lapY=Math.max(.86,Math.max(...clothState.knees)+.049);poseCloth((u,v)=>{const p=skirtPoint(u,v);p[1]+=bob;return p;},dt);updateFace(time,state);
  }
  function updateWalk(state={},dt=1/60,time=0){setMode('walk');const speed=Math.abs(state.speed||0),pace=T.MathUtils.clamp(speed/1.55,0,1.35);walkClock+=speed*dt*7.6;const phase=Number.isFinite(state.walkPhase)?state.walkPhase:walkClock,stride=.178*Math.min(1.18,pace),bob=.003*Math.cos(phase*2)*Math.min(1,pace)+.0008*Math.sin(time*1.5),footStates=[];let hipY=.785+bob;
    for(let i=0;i<legs.length;i++){const leg=legs[i],a=phase+(leg.side===-1?Math.PI:0),sine=Math.sin(a),swing=Math.max(0,-sine),lift=.055*swing*Math.min(1,pace),pitch=(sine>=0?-.105*Math.cos(a):-.045)*Math.min(1,pace),rollClearance=Math.max(.137*Math.sin(pitch),-.091*Math.sin(pitch),0),foot=V(leg.side*.098,lift+rollClearance,.020+Math.cos(a)*stride),ankle=foot.clone().add(V(0,.0605,-.035).applyAxisAngle(axle,pitch));footStates.push({leg,foot,ankle,pitch});const hz=ankle.z,dx=ankle.x-leg.side*.108;hipY=Math.min(hipY,ankle.y+Math.sqrt(Math.max(.1,.735*.735-hz*hz-dx*dx)));}
    const waistY=hipY+.050;poseBody(bob,true,speed,waistY);
    for(const f of footStates){poseLeg(f.leg,V(f.leg.side*.108,hipY,0),f.ankle);f.leg.shoe.position.copy(f.foot);f.leg.shoe.rotation.set(f.pitch,0,0);}
    for(const arm of arms){const s=arm.side,a=phase+(s===-1?Math.PI:0),shoulder=V(s*.148,1.365,-.041).applyMatrix4(body.matrix),swing=-Math.cos(a)*.11*Math.min(1.15,pace),wrist=shoulder.clone().add(V(s*.032,-.448+.006*Math.abs(Math.sin(a))*pace,swing)),gesture=state.gesture||'';let raised=false;const mouth=V(0,headY+.049,.100).applyMatrix4(head.matrix).applyMatrix4(body.matrix);
      if(s===-1&&(gesture==='wave'||gesture==='look')){wrist.copy(mouth).add(V(-.090,.075,.065));raised=true;}
      if(s===-1&&gesture==='drink'){wrist.copy(mouth).add(V(-.065,-.032,.055));raised=true;}
      if(gesture==='reach'||gesture==='water'||gesture==='pump'){wrist.copy(shoulder).add(V(s*.035,-.17+(gesture==='pump'?Math.sin(time*4)*.04:0),.36));raised=true;}
      if(s===-1&&gesture==='throw'){wrist.copy(shoulder).add(V(-.035,.04+Math.cos(time*5)*.08,.13+Math.sin(time*5)*.25));raised=true;}
      poseArm(arm,shoulder,wrist,V(s*.30,-.1,-.45));arm.relaxedHand.position.copy(wrist);arm.relaxedHand.rotation.set(raised?-.65:swing*.7,s*.08,gesture==='wave'&&s===-1?Math.PI+.14*Math.sin(time*6):s*.065);
    }
    poseCloth((u,v)=>{const a=u*TAU,sp=Math.sin(a),co=Math.cos(a),wave=(1-4*Math.abs((u*28)%1-.5))*.0062*Math.pow(v,.6),y=waistY-.39*v+.003*Math.sin(a*2+phase)*v*pace,x=sp*(.147+.059*v+wave)+.006*Math.sin(phase)*v*pace;let z=co*(.089+.054*v+wave);if(co>0)for(const leg of legs){const clothZ=leg.knee.z+.042-.85*Math.abs(y-leg.knee.y)-1.7*Math.abs(x-leg.knee.x);z=Math.max(z,clothZ*Math.pow(co,.35));}return[x,y,z,u*7,v*3];},dt);updateFace(time,state);
  }
  update({speed:0,steer:0,pedalAngle:.35,wheelSpin:0,pedaling:false},1,0);
  group.traverse(o=>{if(o.isMesh){o.castShadow=!o.userData.noDetailShadow;o.receiveShadow=!o.userData.noDetailShadow;}});
  return{group,bike,character,update,updateWalk,setMode,getHeadPosition:(target=V())=>head.localToWorld(target.fromArray(portrait.landmarks.headCenter)),materials:M,headlight:M.lamp,dimensions:{height:1.702,walkingHeight:1.585,wheelRadius:.35,wheelbase:1.17},parts:{bike,character,body,head,hair,eyes,headSkin,portrait,skirt,steering,frontWheel,rearWheel,crank,pedals,arms,legs},get mode(){return mode;}};
};
