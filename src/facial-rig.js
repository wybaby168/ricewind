/* Hinako V24: independent complete eyes with fitted native eyelid and lip skin.
 * Both near and far heads have real apertures. A far LOD never restores painted
 * eyeballs; only the independent ocular geometry changes detail.
 */
(function(){
'use strict';
 // Evaluated relative offsets in micrometres. Use authoring/eyes/sculpt.py to rebake.
 // Blender lid bake begin
 const sculpt={
  upper:[
   -170,-172,-178,-191,-213,-246,-291,-347,-410,-473,-521,-539,-550,-554,-550,-535,-509,-470,-418,-355,-279,-190,-95,0,86,157,208,
   236,243,228,197,153,102,48,-5,-54,-98,-137,-170,-198,-221,-239,-253,-263,-269,-270,-268,-261,-252,-240,-227,-213,-201,-190,
   -183,-181,-185,-197,-216,-241,-266,-290,-312,-329,-340,-343,-335,-314,-279,-231,-166,-68,54,187,317,432,527,599,646,672,680,
  ],
  recess:[
   -1226,-1236,-1246,-1256,-1266,-1276,-1283,-1286,-1283,-1270,-1242,-1197,-1132,-1045,-939,-820,-695,-571,-454,-348,-253,-171,-101,-48,-13,0,0,
   0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,
   0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,
  ],
  lower:[
   -170,-168,-160,-143,-112,-62,9,100,203,297,357,362,347,322,273,186,58,-68,-119,-76,-11,-3,-57,-142,-232,-312,-372,
   -399,-391,-354,-297,-231,-162,-100,-42,22,95,170,241,304,353,392,429,468,510,555,601,648,688,711,720,721,719,721,
   728,740,753,767,789,823,880,959,1058,1173,1300,1434,1572,1705,1805,1870,1883,1802,1652,1467,1275,1086,922,792,714,684,680,
  ],
  fold:[
   0,0,-1,-1,-2,-3,-4,-4,-3,-2,-1,-1,0,0,0,
   0,-1,-2,-3,-5,-6,-7,-7,-6,-4,-3,-2,-1,-1,0,
   0,-1,-3,-6,-9,-12,-14,-13,-11,-8,-5,-3,-1,-1,0,
   -1,-2,-5,-11,-17,-24,-27,-25,-20,-13,-8,-4,-2,-1,0,
   -1,-4,-10,-20,-33,-45,-50,-46,-35,-23,-12,-6,-2,-1,0,
   -2,-7,-18,-37,-61,-80,-88,-79,-59,-36,-19,-8,-3,-1,0,
   -3,-12,-32,-64,-103,-134,-143,-125,-91,-54,-26,-10,-3,0,0,
   -4,-18,-50,-100,-158,-200,-208,-177,-124,-71,-32,-10,-1,1,1,
   -5,-25,-69,-136,-209,-258,-261,-215,-145,-78,-32,-8,2,3,2,
   -6,-29,-79,-153,-230,-277,-271,-216,-138,-69,-23,-1,7,6,4,
   -4,-26,-72,-138,-202,-236,-223,-169,-101,-43,-7,9,13,10,5,
   -1,-15,-46,-91,-133,-153,-141,-103,-57,-19,6,16,18,14,7,
   4,-1,-16,-42,-72,-94,-100,-89,-68,-43,-21,-3,8,11,7,
   3,-1,-20,-54,-95,-126,-138,-136,-125,-111,-94,-71,-44,-19,-4,
   -10,-37,-78,-116,-133,-130,-119,-107,-99,-95,-94,-91,-81,-59,-28,
   -38,-81,-104,-107,-99,-90,-85,-81,-77,-74,-70,-67,-62,-52,-33,
   -46,-73,-87,-99,-110,-120,-127,-129,-126,-119,-107,-92,-73,-52,-29,
   -40,-74,-105,-133,-156,-174,-184,-188,-184,-173,-156,-133,-104,-72,-37,
   -44,-87,-126,-161,-189,-210,-223,-228,-223,-210,-189,-161,-126,-87,-44,
   -46,-91,-132,-168,-198,-220,-234,-238,-234,-220,-198,-168,-132,-91,-46,
   -48,-94,-136,-173,-204,-226,-240,-245,-240,-226,-204,-173,-136,-94,-48,
   -49,-96,-139,-177,-208,-231,-245,-250,-245,-231,-208,-177,-139,-96,-49,
  ],
 };
 // Blender lid bake end
const greeting=window.HinakoGreeting={
 caption:'你好呀！今天的风，很舒服呢。',lead:.42,
 // Seconds relative to hinako-greeting.wav, jaw opening, tongue, smile,
 // brow lift and lip rounding. The lips anticipate the sound by 15–40 ms.
 cues:[
  [-.42,0,.10,0,0,0],[-.20,.12,.24,.23,.32,0],[-.035,.19,.91,.44,.72,0],
  [.071,.37,.68,.64,.90,0], // 你
  [.168,.80,.36,.47,.75,.19],[.216,.56,.24,.39,.63,.47], // 好
  [.297,.98,.53,.50,.60,0],[.346,.96,.44,.59,.56,0],[.45,.24,.16,.72,.43,0], // 呀
  [.54,.015,.08,.73,.29,0],[.67,.045,.15,.69,.23,0],
  [.80,.31,.21,.51,.21,0],[.98,.16,.15,.61,.18,0], // audible intake
  [1.12,.035,.09,.65,.15,0],[1.29,.10,.83,.62,.35,0],
  [1.374,.39,.73,.60,.48,0],[1.456,.17,.96,.57,.54,0], // 今
  [1.548,.70,.55,.49,.61,0],[1.618,.19,.94,.52,.56,0], // 天
  [1.678,.53,.49,.52,.47,0],[1.743,.09,.15,.43,.37,.13], // 的 / f
  [1.845,.68,.38,.47,.36,.17],[1.947,.56,.29,.54,.32,.10],
  [2.044,.23,.18,.65,.27,0],[2.117,.13,.14,.68,.21,0], // 风
  [2.225,.58,.47,.61,.26,0],[2.29,.25,.76,.47,.30,.43], // 很
  [2.358,.18,.85,.28,.34,.82],[2.472,.39,.36,.20,.29,1], // 舒
  [2.563,.085,.15,.24,.24,.54],[2.646,.385,.27,.28,.18,.87], // 服
  [2.697,.22,.94,.52,.19,.30],[2.767,.53,.51,.72,.20,.03], // 呢
  [2.855,.14,.12,.87,.16,0],[2.965,.015,.10,.91,.11,0],
  [3.13,0,.13,.74,.08,0],[3.38,0,.12,0,0,0]
 ]
};
window.createHinakoFacialRig=function(T,options={}){
 const graft=options.headGraft,head=graft?.headMeshes?.[0],bones=options.bones,data=window.HINAKO_FACE_LANDMARKS;
 if(!head||!bones?.head||!data)return null;
 if(!window.createHinakoEyeParts)throw new Error('Load the independent ocular module before the facial rig.');
 const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),clamp=T.MathUtils.clamp;
 const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
 const report={version:18,method:'Independent eyes, upper and lower lips, cheeks, brows and articulated tongue',eyeCount:2,completeIndependentEyes:true,articulatedLids:4,teethSource:'Meshy mouth-interior asset',sourceFaceTextureUsedByEyes:false,overlaidSkinPatches:0,skullPreserved:true,blink:0,mouthOpen:0,gaze:[0,0],quality:'high',poseUpdates:0,geometryUpdates:0,cutEyeTriangles:0,cutLipTriangles:0,triangles:0,drawCalls:0,visible:true,levels:[]};
 const root=new T.Group();root.name='阳菜子 · 独立眼球与面部动作';bones.head.add(root);root.matrixAutoUpdate=false;
 head.updateWorldMatrix(true,false);bones.head.updateWorldMatrix(true,false);
 root.matrix.copy(bones.head.matrixWorld).invert().multiply(head.matrixWorld).multiply(graft.canonicalToMesh);
 // Use the same sculpted contour for light falling across the eyeball.
 function shadowMargin(region,x,upper,u){
  const xmin=region.upper[0][0],xmax=region.upper.at(-1)[0];
  return lidArc({...region,xmin,xmax},x,upper)+(upper?-.00158:.00078)*Math.sin(Math.PI*u)**.55;
 }
 const eyeAssemblies=window.createHinakoEyeParts(T,{regions:data.eyes,parent:root,shadowMargin}),eyeParts=eyeAssemblies.eyes;
 report.eyes=eyeAssemblies.metrics;
 const channels=window.createHinakoChannels?.();
 if(channels)report.dna=channels.info;
 const motion=graft.metrics.surface&&window.HinakoRig?.motion;
 if(motion){
  report.version=22;
  report.surface=graft.metrics.surface;
  report.dna.nativeMuscles=['brow','cheek','breath'];
 }
 // Recorded from the saved MH_Hinako in UE. The neutral FBX is 167.573 mm
 // across the ears, or .20105 in canonical head space. Calibrate amplitudes
 // once at bind time, leaving the seam, eyelid and eye pivots untouched.
 const fit=window.HinakoRig?.profile,unit=.20105/167.573;
 const browLift=fit?fit.browHeight.map(h=>h*unit*.196):[.0029,.0029];
 const cheekLift=fit?fit.cheekHeight.map(h=>h*unit*.042):[.00223,.00223];
 const alarTravel=fit?fit.alarWidth[0]*unit*.024:.00094;
 const lipRoll=fit?fit.lipWidth[0]*unit*.014:.00078;
 let solved=null;
 const mouthCurve=data.mouth,mouthCentre=mouthCurve.reduce((p,q)=>p.add(V(...q)),V()).multiplyScalar(1/mouthCurve.length),mouthHalfWidth=(mouthCurve.at(-1)[0]-mouthCurve[0][0])*.5;
 const jawPivot=V(...(data.jawPivot||[mouthCentre.x,mouthCentre.y+.023,mouthCentre.z-.120]));report.jawPivot=jawPivot.toArray();
 function curveAt(curve,x){if(x<=curve[0][0])return curve[0].slice(1);if(x>=curve.at(-1)[0])return curve.at(-1).slice(1);for(let i=1;i<curve.length;i++)if(x<=curve[i][0]){const a=curve[i-1],b=curve[i],t=(x-a[0])/(b[0]-a[0]);return[a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];}}
 function jawWeightAt(x,y,lowerSide){
  const lip=curveAt(mouthCurve,x)[0],distance=Math.abs(x-mouthCentre.x);
  const horizontal=1-smooth(mouthHalfWidth*1.6,mouthHalfWidth*2.8,distance);
  const vertical=smooth(mouthCentre.y-.052,mouthCentre.y-.024,y)*(1-smooth(lip+.005,lip+.014,y));
  // Both margins share the same hinge weight at the commissures. The
  // opening rounds off before the corners instead of stretching a slit.
  const centre=1-smooth(.22,.765,distance/mouthHalfWidth);
  const lipBand=1-smooth(0,.013,Math.abs(y-lip));
  const rim=.24+(lowerSide?1.23:-.68)*centre;
  return ((lowerSide?1-lipBand:0)+rim*lipBand)*horizontal*vertical;
 }
 function smileAt(x,y){
  const u=(x-mouthCentre.x)/mouthHalfWidth;
  const vertical=1-smooth(0,.016,Math.abs(y-mouthCentre.y-.001));
  const pull=vertical*smooth(.04,.92,Math.abs(u))*(1-smooth(.92,1.86,Math.abs(u)));
  return pull*(1+.045*u);
 }
 // Apply the same corner motion to skin and inner lip. Keep the landmark
 // weights and output vectors around between frames, including on mobile.
 const corners=V();
 function lipOffsets(open,smile,purse){
  const smilingJaw=solved ? .5*(solved[22]+solved[23]):open*smile;
  const round=open-smilingJaw+1.6*purse;
  const projection=solved ? lipRoll*solved[26]:0;
  return corners.set(.00119*smile-.0018*round,.00312*smile-.0020*open*(1-smile),-.00067*smile+.00050*round+.0009*purse+projection);
 }
 const lips=[false,true].map(lower=>mouthCurve.map(([x,y,z])=>({
  x,y:y-jawPivot.y,z:z-jawPivot.z,weight:jawWeightAt(x,y,lower),
  side:Math.sign(x-mouthCentre.x),pull:smileAt(x,y),point:V()
 })));
 function updateLipMargins(open,smile,purse){
  const offset=lipOffsets(open,smile,purse);
  for(const row of lips)for(const r of row){
   const theta=oral.angle(open)*r.weight,co=Math.cos(theta),si=Math.sin(theta);
   r.point.set(r.x+offset.x*r.side*r.pull,
    jawPivot.y+co*r.y-si*r.z+offset.y*r.pull,
    jawPivot.z+si*r.y+co*r.z+offset.z*r.pull);
  }
  oral.lineLips(lips);
 }
 // Fit a continuous arc to the two canthi and the crease. In the source
 // scan the separately painted lid surfaces can be several mm apart.
 function rimArc(r,x,upper){
  const f=clamp((x-r.xmin)/(r.xmax-r.xmin),0,1),u=r.centre[0]<0?1-f:f;
  return r.centre[2]+.00038-.0013*(1-smooth(.08,.31,u))+.0050*u-.0175*u*u+.00145*smooth(.53,.86,u)+(upper?.00135:-.00028)*Math.sin(Math.PI*u);
 }
 // Scale this band with the globe. A change to the iris should never open the socket.
 // Carry the skin onto the globe over the optical aperture. Transition
 // back to the measured tear duct and temporal attachment at the corners.
 function lidContact(r,x){
  const t=Math.abs(x-r.centre[0])/r.contactRadius;
  return 1-smooth(1.10,2.0,t);
 }
 function skinRim(r,x,y,upper,source,shell=eyeAssemblies.envelopeDepth(r,x,y)){
  if(!Number.isFinite(shell))return source;
  const close=shell+.00063+.00039*Number(upper);
  return Math.max(shell+.00055,source+(close-source)*lidContact(r,x));
 }
 // A shape-preserving, piecewise Hermite fit removes the facets between
 // anatomical landmarks without overshooting the commissures.
 function arc(curve,x){
  let k=1;
  while(k<curve.length-1&&x>curve[k][0])k++;
  const slope=i=>(curve[i+1][1]-curve[i][1])/(curve[i+1][0]-curve[i][0]);
  function tangent(i){
   if(!i)return slope(0);
   if(i>=curve.length-1)return slope(i-1);
   const a=slope(i-1),b=slope(i);
   return a*b>0?2*a*b/(a+b):0;
  }
  const a=curve[k-1],b=curve[k],w=b[0]-a[0],t=clamp((x-a[0])/w,0,1);
  return T.MathUtils.lerp(a[1],b[1],t*t*(3-2*t))+t*(1-t)*w*((1-t)*tangent(k-1)-t*tangent(k));
 }

 // Blend the lacrimal lake into the surface of the globe.
 function softUnion(a,b,w){
  const k=Math.max(0,1-Math.abs(a-b)/w);
  return Math.max(a,b)+w*k*k*.25;
 }
 // Invert station() to interpolate the two Blender control rails at
 // arbitrary skin vertices. The fine mesh and LOD share the same section.
 function reliefAt(table,t){
  const n=t<14/72?22*(Math.sqrt(36+2304*t)-6)/16:8+72*t;
  const j=Math.min(79,Math.floor(n));
  return (table[j]+(table[j+1]-table[j])*(n-j))*1e-6;
 }
 function rimSurface(r,x,y,upper,blink){
  const eye=eyeParts[r.eyeIndex],c=eye.centre;
  const u=clamp((x-r.xmin)/(r.xmax-r.xmin),0,1),t=x<0?1-u:u;
  const ball=c.z+Math.sqrt(Math.max(.000001,eye.lidRadius**2-(x-c.x)**2-(y-c.y)**2));
  const sclera=ball+.00065+.00037*Number(upper)*(1-blink);
  const duct=c.z+.01839-.00132*smooth(0,.121,t)+reliefAt(sculpt.recess,t);
  const temporal=c.z+.01813-.00894*((Math.max(0,t-.704)/.296)**2);
  return t<.50?softUnion(sclera,duct-.011*smooth(.194,.324,t),.00275)
    :sclera+smooth(.705,.835,t)*(softUnion(sclera,temporal,.001)-sclera);
 }
 // The nasal junction is a rounded commissure. Keep the apex above
 // the lower lid; only the free edge forms the small lacrimal papilla.
 function lidArc(r,x,upper){
  const d=Math.abs(x)-Math.min(Math.abs(r.xmin),Math.abs(r.xmax));
  const t=clamp(d/.0028,0,1),turn=Math.sqrt(t)*(1-t)**2;
  const tip=(1-t)**2;
  const papilla=Math.exp(-(((d-.00469)/.00115)**2));
  const delta=reliefAt(upper?sculpt.upper:sculpt.lower,clamp(d/(r.xmax-r.xmin),0,1));
  return arc(upper?r.upper:r.lower,x)+delta+.00131*tip+(upper?.00215:-.00135)*turn+(upper?-.00017:.00047)*papilla;
 }
 function regionSpecs(){
  const regions=data.eyes.map((e,i)=>({...e,eyeIndex:i,contactRadius:eyeParts[i].radius*.385,kind:'eye',xmin:e.upper[0][0],xmax:e.upper.at(-1)[0],ymin:Math.min(...e.lower.map(p=>p[1])),ymax:Math.max(...e.upper.map(p=>p[1]))}));
  for(const r of regions){let numerator=0,denominator=0;for(let j=1;j<r.upper.length-1;j++){const u=(r.upper[j][0]-r.xmin)/(r.xmax-r.xmin),shape=4*u*(1-u),line=r.upper[0][1]*(1-u)+r.upper.at(-1)[1]*u,target=curveAt(r.lower,r.upper[j][0])[0]+.20*(r.upper[j][1]-curveAt(r.lower,r.upper[j][0])[0]);numerator+=shape*(line-target);denominator+=shape*shape;}r.closedSag=clamp(numerator/(denominator||1),.0004,.0024);r.upperBand=(r.xmax-r.xmin)*.34;r.lowerBand=(r.xmax-r.xmin)*.20;r.closedCurve=r.upper.map(p=>{const u=(p[0]-r.xmin)/(r.xmax-r.xmin),y=r.upper[0][1]*(1-u)+r.upper.at(-1)[1]*u-r.closedSag*4*u*(1-u),z=skinRim(r,p[0],y,false,rimArc(r,p[0],false)-.00017);return[p[0],y,z];});}
  // The skin beyond the two moving commissures stays continuous. Extending
  // the cut to the ends of the painted lip line leaves pinholes when talking.
  const xmin=mouthCentre.x-mouthHalfWidth*.776,xmax=mouthCentre.x+mouthHalfWidth*.776;
  const aperture=[[xmin,...curveAt(mouthCurve,xmin)],...mouthCurve.filter(([x])=>x>xmin&&x<xmax),[xmax,...curveAt(mouthCurve,xmax)]];
  regions.push({kind:'mouth',name:'lips',upper:aperture.map(([x,y,z])=>[x,y+.000012,z]),lower:aperture.map(([x,y,z])=>[x,y-.000012,z]),
   xmin,xmax,ymin:Math.min(...aperture.map(p=>p[1]))-.000012,ymax:Math.max(...aperture.map(p=>p[1]))+.000012});
  for(const r of regions){r.zmin=Math.min(...r.upper.concat(r.lower).map(p=>p[2]))-.018;r.zmax=Math.max(...r.upper.concat(r.lower).map(p=>p[2]))+.022;r.slices=[];for(let i=0;i<r.upper.length-1;i++){const a=r.upper[i],b=r.upper[i+1],c=curveAt(r.lower,b[0]),d=curveAt(r.lower,a[0]);r.slices.push([[a[0],a[1]],[b[0],b[1]],[b[0],c[0]],[a[0],d[0]]]);}r.front=[];}
  return regions;
 }
 function prepareSkin(mesh,lod){
  const original=mesh.geometry,attributes=original.attributes,names=Object.keys(attributes),canonical=attributes.hinakoCanonical,ix=original.index,regions=regionSpecs();
  if(!canonical||!ix)throw new Error('An independent-eye head requires indexed canonical geometry: '+lod);
  const metrics={lod,cutEyeTriangles:0,cutLipTriangles:0,lidVertices:0,jawVertices:0,neutralLidFitMax:0,geometryUpdates:0};
  for(let j=0;j<ix.count;j+=3){const ids=[ix.getX(j),ix.getX(j+1),ix.getX(j+2)],p=ids.map(i=>[canonical.getX(i),canonical.getY(i),canonical.getZ(i)]);
   for(const r of regions){if(Math.max(...p.map(v=>v[0]))<r.xmin-.010||Math.min(...p.map(v=>v[0]))>r.xmax+.010||Math.max(...p.map(v=>v[1]))<r.ymin-.012||Math.min(...p.map(v=>v[1]))>r.ymax+.014||Math.max(...p.map(v=>v[2]))<r.zmin||Math.min(...p.map(v=>v[2]))>r.zmax)continue;const[a,b,c]=p,den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);if(Math.abs(den)>1e-13)r.front.push({p,den,loX:Math.min(a[0],b[0],c[0]),hiX:Math.max(a[0],b[0],c[0]),loY:Math.min(a[1],b[1],c[1]),hiY:Math.max(a[1],b[1],c[1])});}
  }
  function front(r,x,y){let best=-Infinity;for(const t of r.front){if(x<t.loX-1e-7||x>t.hiX+1e-7||y<t.loY-1e-7||y>t.hiY+1e-7)continue;const[a,b,c]=t.p,u=((b[1]-c[1])*(x-c[0])+(c[0]-b[0])*(y-c[1]))/t.den,v=((c[1]-a[1])*(x-c[0])+(a[0]-c[0])*(y-c[1]))/t.den,w=1-u-v;if(Math.min(u,v,w)<-1e-5)continue;const z=u*a[2]+v*b[2]+w*c[2];if(z>r.zmin&&z<r.zmax&&z>best)best=z;}return best;}
  const values=Object.fromEntries(names.map(k=>[k,Array.from(attributes[k].array)])),out=[];
  function vertex(i){return{id:i,c:[canonical.getX(i),canonical.getY(i),canonical.getZ(i)],a:Object.fromEntries(names.map(k=>[k,Array.from({length:attributes[k].itemSize},(_,j)=>attributes[k].getComponent(i,j))]))};}
  function mix(a,b,t){const v={id:-1,c:a.c.map((x,j)=>x+(b.c[j]-x)*t),a:{}};for(const k of names)v.a[k]=a.a[k].map((x,j)=>x+(b.a[k][j]-x)*t);if(v.a.normal){const len=Math.hypot(...v.a.normal)||1;v.a.normal=v.a.normal.map(x=>x/len);}if(v.a.skinIndex&&v.a.skinWeight){const weights=new Map();for(const[q,f]of[[a,1-t],[b,t]])for(let k=0;k<4;k++){const id=q.a.skinIndex[k];weights.set(id,(weights.get(id)||0)+q.a.skinWeight[k]*f);}const top=[...weights].sort((a,b)=>b[1]-a[1]).slice(0,4),sum=top.reduce((s,p)=>s+p[1],0)||1;v.a.skinIndex=[0,0,0,0];v.a.skinWeight=[0,0,0,0];top.forEach(([id,w],i)=>{v.a.skinIndex[i]=id;v.a.skinWeight[i]=w/sum;});}return v;}
  function subtract(poly,shape){let inside=poly;const outside=[];for(let k=0;k<shape.length&&inside.length;k++){const a=shape[k],b=shape[(k+1)%shape.length],dx=b[0]-a[0],dy=b[1]-a[1];if(Math.abs(dx)+Math.abs(dy)<1e-12)continue;const inc=[],exc=[];for(let j=0;j<inside.length;j++){const u=inside[j],v=inside[(j+1)%inside.length],du=-(dx*(u.c[1]-a[1])-dy*(u.c[0]-a[0])),dv=-(dx*(v.c[1]-a[1])-dy*(v.c[0]-a[0])),ui=du>=-1e-12,vi=dv>=-1e-12;(ui?inc:exc).push(u);if(ui!==vi){const q=mix(u,v,du/(du-dv));inc.push(q);exc.push(q);}}if(exc.length>=3)outside.push(exc);inside=inc;}return{outside,inside};}
  function addSkin(poly){if(poly.length<3)return;for(const v of poly)if(v.id<0){v.id=values.position.length/3;for(const k of names)values[k].push(...v.a[k]);}for(let i=1;i<poly.length-1;i++)out.push(poly[0].id,poly[i].id,poly[i+1].id);}
  for(let j=0;j<ix.count;j+=3){const ids=[ix.getX(j),ix.getX(j+1),ix.getX(j+2)],a=ids.map(i=>[canonical.getX(i),canonical.getY(i),canonical.getZ(i)]),xc=(a[0][0]+a[1][0]+a[2][0])/3,yc=(a[0][1]+a[1][1]+a[2][1])/3,zc=(a[0][2]+a[1][2]+a[2][2])/3;
   const candidates=regions.filter(r=>Math.max(...a.map(p=>p[0]))>=r.xmin&&Math.min(...a.map(p=>p[0]))<=r.xmax&&Math.max(...a.map(p=>p[1]))>=r.ymin&&Math.min(...a.map(p=>p[1]))<=r.ymax&&zc>r.zmin&&zc<r.zmax&&(r.kind==='eye'||Math.abs(zc-front(r,xc,yc))<.0025));
   if(!candidates.length){out.push(...ids);continue;}let polys=[ids.map(vertex)];
   for(const r of candidates)for(const shape of r.slices){if(Math.max(...a.map(p=>p[0]))<shape[0][0]||Math.min(...a.map(p=>p[0]))>shape[1][0])continue;const next=[];for(const poly of polys){const split=subtract(poly,shape);if(split.inside.length>=3)metrics[r.kind==='eye'?'cutEyeTriangles':'cutLipTriangles']++;next.push(...split.outside);}polys=next;}
   for(const poly of polys)addSkin(poly);
  }
  // Cutting each UV triangle separately leaves T-junctions on the next
  // triangle. They are invisible until a blink moves the inserted points.
  // Split the neighbouring faces at the same cuts, retaining UV seams.
  const orbits=regions.filter(r=>r.kind==='eye');
  function stitchApertures(){
   const xyz=values.hinakoCanonical,uv=values.uv,slots=new Map(),eps=2e-8;
   const width=.0025,tile=(x,y)=>Math.floor(x/width)*4096+Math.floor(y/width);
   for(let i=canonical.count;i<xyz.length/3;i++){
    const x=xyz[3*i],y=xyz[3*i+1],z=xyz[3*i+2];
    if(!regions.some(r=>x>=r.xmin-.006&&x<=r.xmax+.006&&y>=r.ymin-.008&&y<=r.ymax+.009&&z>=r.zmin&&z<=r.zmax))continue;
    const k=tile(x,y);if(!slots.has(k))slots.set(k,[]);
    slots.get(k).push(i);
   }
   function split(i,j){
    const a=3*i,b=3*j,x=xyz[a],y=xyz[a+1],z=xyz[a+2];
    if(y<mouthCentre.y-.018||y>.828||z<.060||Math.abs(x)>.064)return -1;
    const dx=xyz[b]-x,dy=xyz[b+1]-y,dz=xyz[b+2]-z;
    const length=dx*dx+dy*dy+dz*dz;
    if(length<16*eps*eps)return -1;
    const l=Math.floor((Math.min(x,xyz[b])-eps)/width),r=Math.floor((Math.max(x,xyz[b])+eps)/width);
    const m=Math.floor((Math.min(y,xyz[b+1])-eps)/width),n=Math.floor((Math.max(y,xyz[b+1])+eps)/width);
    for(let u=l;u<=r;u++)for(let v=m;v<=n;v++){
     const pool=slots.get(u*4096+v);if(!pool)continue;
     for(const id of pool){
      if(id===i||id===j)continue;
      const px=xyz[3*id]-x,py=xyz[3*id+1]-y,pz=xyz[3*id+2]-z;
      const f=(px*dx+py*dy+pz*dz)/length;
      if(f<=0||f>=1||Math.min(f,1-f)**2*length<eps*eps)continue;
      if((px-f*dx)**2+(py-f*dy)**2+(pz-f*dz)**2>eps*eps)continue;
      const au=uv[i*2]+(uv[j*2]-uv[i*2])*f,av=uv[i*2+1]+(uv[j*2+1]-uv[i*2+1])*f;
      if(Math.abs(au-uv[id*2])+Math.abs(av-uv[id*2+1])<1e-5)return id;
      // Duplicate across an island boundary with this triangle's UV.
      const idx=xyz.length/3;
      for(const name of names){
       const a=values[name],d=attributes[name].itemSize;
       for(let k=0;k<d;k++)a.push(name==='uv'?(k?av:au):a[id*d+k]);
      }
      return idx;
     }
    }
    return -1;
   }
   const initial=out.length;
   for(let k=0;k<out.length;k+=3){
    let [a,b,c]=[out[k],out[k+1],out[k+2]];
    for(let j=0;j<3;j++){
     const mid=split(a,b);
     if(mid>=0&&mid!==c){
      out[k]=a;out[k+1]=mid;out[k+2]=c;
      out.push(mid,b,c);k-=3;break;
     }
     [a,b,c]=[b,c,a];
    }
    if(out.length>initial+slots.size*2000)throw new Error('Eyelid edge subdivision failed');
   }
   metrics.stitchedTriangles=(out.length-initial)/3;
  }
  stitchApertures();
  // A thin overlapping face from the source scan can span both cut
  // margins. Leave its two separate lip edges free to move apart.
  const xyz=values.hinakoCanonical;
  const lipSide=i=>{
   const x=xyz[3*i],y=xyz[3*i+1],z=xyz[3*i+2];
   if(Math.abs(x-mouthCentre.x)>=.72*mouthHalfWidth||Math.abs(y-mouthCentre.y)>.008||z<mouthCentre.z-.019)return 0;
   const delta=y-curveAt(mouthCurve,x)[0];
   return Math.abs(Math.abs(delta)-.000012)<.000002?Math.sign(delta):0;
  };
  let keep=0;
  for(let i=0;i<out.length;i+=3){
   const a=lipSide(out[i]),b=lipSide(out[i+1]),c=lipSide(out[i+2]);
   if(Math.min(a,b,c)<0&&Math.max(a,b,c)>0)continue;
   out[keep++]=out[i];out[keep++]=out[i+1];out[keep++]=out[i+2];
  }
  out.length=keep;
  // Model the wet side of each lip as a continuous roll. A front-only
  // slit can leak teeth in a view from below. Sample the native UVs and
  // weights along the cut, then articulate each half on its own side of
  // the contact line. The corners remain compressed around the opening.
  const mouth=regions.find(r=>r.kind==='mouth'),edge=[[],[]];
  for(let i=0;i<xyz.length/3;i++){
   const x=xyz[i*3],y=xyz[i*3+1],z=xyz[i*3+2];
   if(x<mouth.xmin-.000001||x>mouth.xmax+.000001||z<mouthCentre.z-.024)continue;
   const d=y-curveAt(mouthCurve,x)[0];
   if(Math.abs(Math.abs(d)-.000012)<.000001)edge[d>0?1:0].push(i);
  }
  const steps=56,start=out.length;
  for(const side of [0,1]){
   if(!edge[side].length)continue;
   const sign=side?1:-1;
   for(let k=0;k<=steps;k++){
    const x=T.MathUtils.lerp(mouth.xmin-.0048,mouth.xmax+.0048,k/steps);
    const [y,depth]=curveAt(mouthCurve,x),candidate=front(mouth,x,y);
    const corner=smooth(.68,.92,Math.abs(x-mouthCentre.x)/mouthHalfWidth);
    const z=(Number.isFinite(candidate)?candidate:depth)-.0056*corner;
    const source=edge[side].reduce((a,b)=>Math.abs(x-xyz[a*3])<Math.abs(x-xyz[b*3])?a:b);
    const first=xyz.length/3;
    for(const [height,recess] of [[.0029,.00142],[.000012,.00186],[.000012,.00545]]){
     const base=xyz.length;
     for(const name of names){
      const n=attributes[name].itemSize,array=values[name];
      for(let c=0;c<n;c++)array.push(array[source*n+c]);
     }
     xyz[base]=x;xyz[base+1]=y+sign*height;xyz[base+2]=z-recess;
    }
    if(k)for(let j=0;j<2;j++){
     const a=first-3+j,b=a+1,c=a+3,d=c+1;
     if(side)out.push(a,b,c,b,d,c);else out.push(a,c,b,b,c,d);
    }
   }
  }
  metrics.innerLipTriangles=(out.length-start)/3;
  // Give each clipped lid a continuous inward return. The first vertex
  // of each rib IS the skinned edge, including UV splits and the corners.
  // Its other end sits inside the opaque globe in every gaze direction.
  // This never relies on the separate lash strip lining up with the cut.
  const skinCount=xyz.length/3,skinIndices=out.length;
  for(const r of orbits){
   const eye=eyeParts.find(e=>e.r.name===r.name),c=eye.centre;
   const inside=new Map();
   for(let i=0;i<skinCount;i++){
    const x=xyz[3*i],y=xyz[3*i+1],z=xyz[3*i+2];
    if(x<r.xmin-1e-7||x>r.xmax+1e-7||z<r.zmin||z>r.zmax)continue;
    const delta=Math.min(Math.abs(y-curveAt(r.upper,x)[0]),Math.abs(y-curveAt(r.lower,x)[0]));
    if(delta>2e-6||Math.abs(z-front(r,x,y))>.0025)continue;
    const id=xyz.length/3;
    inside.set(i,id);
    for(const name of names){
     const n=attributes[name].itemSize,array=values[name];
     for(let k=0;k<n;k++)array.push(array[i*n+k]);
    }
    // Turn the return posteriorly. A radial fan aimed at the centre
    // of the globe would be visible in the corners as a skin wedge.
    const q=V(x,y,c.z+.0032).sub(c);
    q.setLength(Math.min(q.length(),eye.radius-.0011)).add(c);
    q.toArray(xyz,id*3);
    q.applyMatrix4(graft.canonicalToMesh).toArray(values.position,id*3);
   }
   for(let j=0;j<skinIndices;j+=3)for(let k=0;k<3;k++){
    const a=out[j+k],b=out[j+(k+1)%3],u=inside.get(a),v=inside.get(b);
    if(u===undefined||v===undefined)continue;
    out.push(b,a,u,b,u,v);
   }
  }
  metrics.lidReturnTriangles=(out.length-skinIndices)/3;
  const geometry=original.clone();for(const k of names)geometry.setAttribute(k,new T.BufferAttribute(new attributes[k].array.constructor(values[k]),attributes[k].itemSize,attributes[k].normalized));geometry.setIndex(out);geometry.computeBoundingBox();geometry.computeBoundingSphere();mesh.geometry=geometry;
  const canon=geometry.attributes.hinakoCanonical,basePosition=new Float32Array(geometry.attributes.position.array),baseNormal=new Float32Array(geometry.attributes.normal.array),active=new Uint8Array(canon.count),records=[];
  for(let i=0;i<skinCount;i++){const x=canon.getX(i),y=canon.getY(i),z=canon.getZ(i);let found=false;
   for(const r of orbits){
    // A cut endpoint round-tripped through Float32 can fall just outside
    // the interval. Move both sides of each corner with a smooth falloff.
    const outside=Math.max(0,r.xmin-x,x-r.xmax);
    if(outside>.004||z<r.zmin||z>r.zmax)continue;
    const up=curveAt(r.upper,x)[0],lo=curveAt(r.lower,x)[0];
    const onAperture=outside<1e-7&&Math.min(Math.abs(y-up),Math.abs(y-lo))<.000002;
    const surfaceZ=front(r,x,y);
    if(!Number.isFinite(surfaceZ)||Math.abs(z-surfaceZ)>.0025)continue;
    const above=y>=up-3e-7,below=y<=lo+3e-7;
    if(!above&&!below)continue;
    const edge=above?up:lo,band=above?r.upperBand:r.lowerBand,d=Math.abs(y-edge);
    if(d>band)continue;
    // Preserve the silhouette as the outer canthus turns away from the
    // camera. Pulling that corner inward exposes the cut from the far side.
    const falloff=1-smooth(0,.004,outside),w=(1-smooth(0,band,d))*falloff,envelope=eyeAssemblies.envelopeDepth(r,x,y);
    const lateral=Math.abs(x)-Math.abs(r.centre[0]);
    const retreat=.003*(1-smooth(.003,.010,lateral));
    const soft=z+clamp(rimArc(r,x,above)-z,-retreat,.00285)*(1-smooth(.0001,.0045,d));
    const pressure=1-smooth(0,.005,d);
    const fit=skinRim(r,x,y,above,soft,envelope);
    const neutralZ=Math.max(soft+(fit-soft)*pressure,envelope+.00055,z-retreat+
     .00244*smooth(.008,.014,lateral)*(1-smooth(.017,.022,lateral))*pressure);
    metrics.neutralLidFitMax=Math.max(metrics.neutralLidFitMax,neutralZ-z);
    const seam=curveAt(r.closedCurve,x),exact=lidArc(r,x,above);
    const weight=1-smooth(0,.0038,Math.hypot(d,outside));
    // Shape the anterior tarsal roll and the shallow crease above it.
    // Their displacement dies at the cut and is cached at rest in both LODs.
    const section=clamp((Math.abs(x)-Math.min(Math.abs(r.xmin),Math.abs(r.xmax)))/(r.xmax-r.xmin),0,1);
    const bandWeight=smooth(.046,.246,section)*(1-smooth(.751,.946,section))*smooth(0,.00125,d);
    const ridge=bandWeight*(above?.00072*Math.exp(-(((d-.00125)/.00114)**2))-.00039*Math.exp(-(((d-.0034)/.00114)**2))
     :.00045*Math.exp(-(((d-.00192)/.00173)**2)));
    records.push({i,kind:'lid',ridge,r,x,y,z:z+falloff*(neutralZ-z),upper:above,up,lo,w,edge:onAperture,
     seam,exact,weight,closedY:arc(r.closedCurve,x),falloff});
    active[i]=1;found=true;break;
   }
   if(found)continue;
   const horizontalDistance=Math.abs(x-mouthCentre.x);
   if(y>mouthCentre.y-.052&&y<mouthCentre.y+.019&&horizontalDistance<mouthHalfWidth*2.8&&z>mouthCentre.z-.052&&z<mouthCentre.z+.028){const lip=curveAt(mouthCurve,x)[0],horizontal=1-smooth(mouthHalfWidth*1.6,mouthHalfWidth*2.8,horizontalDistance),vertical=smooth(mouthCentre.y-.052,mouthCentre.y-.024,y)*(1-smooth(lip+.005,lip+.014,y));if(horizontal*vertical>.00001){// The cut leaves two separate edges for jaw animation. Bring the
     // soft lip margins into contact at rest. Feather compression across
     // the first 0.55 mm of tissue and release it as the jaw opens.
     const rim=Math.abs(y-lip);
     const seal=Math.sign(lip-y)*.000085*(1-smooth(.000014,.00055,rim))*
       (1-smooth(mouthHalfWidth,mouthHalfWidth+.0015,horizontalDistance));
     records.push({i,kind:'jaw',x,y,z,lip,horizontal,vertical,seal});active[i]=1;}}
  }
  // Aperture cuts can also cross hidden inner head surfaces. Only the front
  // skin layer becomes an eyelid; pulling those inner cuts onto the eye would
  // create overlapping folds and spikes .024 canonical units from their source.
  // Preserve authored cheek/lip normals at neutral. Only changed eyelids need
  // local face averaging; geometric duplicates across UV seams share one sum.
  const normalToCanonical=new T.Matrix3().getNormalMatrix(graft.meshToCanonical),normalToMesh=new T.Matrix3().getNormalMatrix(graft.canonicalToMesh),jacobian=new T.Matrix3(),normalTransport=new T.Matrix3();
  const jaw=records.filter(r=>r.kind==='jaw'),lids=records.filter(r=>r.kind==='lid');
  for(const r of jaw){
   const e=.00002,lo=r.y<r.lip;
   r.weight=jawWeightAt(r.x,r.y,lo);
   r.weightDX=(jawWeightAt(r.x+e,r.y,lo)-jawWeightAt(r.x-e,r.y,lo))/(2*e);
   r.weightDY=(jawWeightAt(r.x,r.y+e,lo)-jawWeightAt(r.x,r.y-e,lo))/(2*e);
   r.smile=smileAt(r.x,r.y);
   r.smileDX=(smileAt(r.x+e,r.y)-smileAt(r.x-e,r.y))/(2*e);
   r.smileDY=(smileAt(r.x,r.y+e)-smileAt(r.x,r.y-e))/(2*e);
   r.side=Math.sign(r.x-mouthCentre.x);r.sourceNormal=V();
   r.cornerSeal=smooth(.67,.756,Math.abs(r.x-mouthCentre.x)/mouthHalfWidth);
  }
  const groupByPosition=new Map(),weldId=new Int32Array(canon.count),groups=[];
  for(let i=0;i<canon.count;i++){const key=[canon.getX(i),canon.getY(i),canon.getZ(i)].map(v=>Math.round(v*1e7)).join('/');let candidates=groupByPosition.get(key);if(!candidates){candidates=[];groupByPosition.set(key,candidates);}let id=candidates.find(id=>{const j=groups[id][0];return baseNormal[i*3]*baseNormal[j*3]+baseNormal[i*3+1]*baseNormal[j*3+1]+baseNormal[i*3+2]*baseNormal[j*3+2]>.65;});if(id===undefined){id=groups.length;groups.push([]);candidates.push(id);}groups[id].push(i);weldId[i]=id;}
  // Polygon clipping can reach the same new boundary point through separate
  // triangle paths. Keep original authored normals; reconcile only generated
  // duplicates before transporting them, so a cut never creates a UV seam.
  for(const ids of groups){const added=ids.filter(i=>i>=attributes.position.count);if(!added.length||ids.length<2)continue;const originalId=ids.find(i=>i<attributes.position.count),sum=V();if(originalId!==undefined)sum.fromArray(baseNormal,originalId*3);else{for(const i of ids)sum.add(V().fromArray(baseNormal,i*3));sum.normalize();}for(const i of added){baseNormal[i*3]=sum.x;baseNormal[i*3+1]=sum.y;baseNormal[i*3+2]=sum.z;}}
  for(const r of records)if(r.kind==='jaw')r.sourceNormal.fromArray(baseNormal,r.i*3).applyMatrix3(normalToCanonical).normalize();
  // Cache three poses of the welded lid surface. Thin triangles along the
  // aperture have wildly unequal areas. Integrate over neighbouring surface
  // patches on the same margin, without smoothing across the open slit.
  const n=V(),point=V();
  function positionLids(p,blink){
    for(const r of lids){point.set(r.x,r.y,r.z);
     const seam=r.seam,closed=seam[0],edge=r.upper?r.up:r.lo;
     point.y+=(closed-edge)*blink*r.w;
     const envelope=eyeAssemblies.envelopeDepth(r.r,r.x,point.y);
     if(Number.isFinite(envelope)){
      // Blend the narrow tarsal band into the closing arc as well as the
      // cut edge. A static second row can fold over a moving edge on blinks.
      const sewn=seam[1];
      const close=r.z+(sewn-r.z)*blink;
      // The closing edge slides on an arc, not a chord through the cornea.
      const edgeZ=skinRim(r.r,r.x,point.y,r.upper?1-blink:0,close,envelope);
      const temple=smooth(.008,.013,Math.abs(r.x)-Math.abs(r.r.centre[0]));
      if(r.edge)point.z=edgeZ+temple*Math.max(0,r.z-edgeZ);
      else {
       const band=1-smooth(0,.004,Math.abs(r.y-edge));
       // Carry the temporal ridge right up to the same limit as
       // the return strip. Adjacent rows must not tuck behind the rim.
       const follow=blink*band*(1-temple)*r.falloff;
       point.z=Math.max(envelope+.00055,r.z+follow*(edgeZ-r.z));
      }
     }
     const fit=r.weight;
     if(fit>0){
      const y=r.exact+(r.closedY-r.exact)*blink;
      point.y+=(y-(edge+(closed-edge)*blink))*fit;
      point.z+=(rimSurface(r.r,r.x,point.y,r.upper,blink)-point.z)*fit;
     }
     point.z+=r.ridge*(1-blink);
     point.applyMatrix4(graft.canonicalToMesh);p.setXYZ(r.i,point.x,point.y,point.z);
    }
  }
  function bakeLidNormals(){
   const roots=new Map(),samples=[],incident=[];
   for(const r of lids){
    const id=weldId[r.i];
    if(!roots.has(id)){
     roots.set(id,samples.length);
     samples.push({...r,id,from:V().fromArray(baseNormal,3*r.i).applyMatrix3(normalToCanonical).normalize()});
    }
    r.sample=roots.get(id);
   }
   const ix=geometry.index.array;
   for(let j=0;j<skinIndices;j+=3){
    if(roots.has(weldId[ix[j]])||roots.has(weldId[ix[j+1]])||roots.has(weldId[ix[j+2]]))incident.push(j);
   }
   const pos=geometry.attributes.position,ab=V(),ac=V(),normal=V(),q=V(),origin=V();
   const coords=new Float32Array(pos.array.length);
   const positions=new T.BufferAttribute(coords,3);
   const kernels=samples.map(r=>{
    const ids=[],weights=[];
    // Smooth the transition into nasal skin with a common neighbourhood.
    // Never average the opposite lip of an open palpebral fissure.
    const d=Math.abs(r.x)-Math.min(Math.abs(r.r.xmin),Math.abs(r.r.xmax));
    const bridge=1-smooth(.0004,.0056,d);
    const sigma=T.MathUtils.lerp(r.upper?.00188:.00265,.00308,bridge),rr=2*sigma*sigma;
    for(let j=0;j<samples.length;j++){
     const s=samples[j];
     if(s.r!==r.r||(!bridge&&s.upper!==r.upper))continue;
     const d=((r.x-s.x)**2+.86*(r.y-s.y)**2+.25*(r.z-s.z)**2)/rr;
     if(d<5.5){ids.push(j);weights.push(Math.exp(-d)*(s.upper===r.upper?1:bridge));}
    }
    return {ids,weights,bridge};
   });
   const bake=blink=>{
    positionLids(pos,blink);
    for(const j of incident)for(let k=j;k<j+3;k++){
     const i=ix[k];
     q.fromBufferAttribute(pos,i).applyMatrix4(graft.meshToCanonical).toArray(coords,3*i);
    }
    const sums=samples.map(()=>V());
    for(const j of incident){
     origin.fromBufferAttribute(positions,ix[j]);
     ab.fromBufferAttribute(positions,ix[j+1]).sub(origin);
     ac.fromBufferAttribute(positions,ix[j+2]).sub(origin);
     normal.crossVectors(ab,ac);
     if(normal.z<=0)continue;
     // Cap the influence of coarse scan triangles at a UV junction.
     const area=normal.length();
     normal.multiplyScalar(Math.min(1,7.5e-6/area));
     for(let k=j;k<j+3;k++){
      const id=roots.get(weldId[ix[k]]);
      if(id!==undefined)sums[id].add(normal);
     }
    }
    return samples.map((r,i)=>{
     const {ids,weights,bridge}=kernels[i],v=V();
     for(let k=0;k<ids.length;k++)v.addScaledVector(sums[ids[k]],weights[k]);
     if(v.lengthSq()<1e-18)v.copy(r.from);
     const limit=r.upper?r.r.upperBand:r.r.lowerBand;
     const blend=1-smooth(.36,1,Math.abs(r.y-(r.upper?r.up:r.lo))/limit);
     return v.normalize().lerp(r.from,1-T.MathUtils.lerp(r.upper?.83:.71,1,bridge)*blend).applyMatrix3(normalToMesh).normalize();
    });
   };
   const keys=[bake(0),bake(.5),bake(1)];
   pos.array.set(basePosition);
   return keys;
  }
  const lidNormals=bakeLidNormals();
  function updateLidNormals(g,blink){
   const a=blink<.5?0:1,t=2*blink-a;
   for(const r of lids){
    n.lerpVectors(lidNormals[a][r.sample],lidNormals[a+1][r.sample],t).normalize();
    g.attributes.normal.setXYZ(r.i,n.x,n.y,n.z);
   }
  }
  function moveJaw(p,normals,open,smile,purse){
   // Lift and draw the corners slightly back into the cheeks. Transport
   // the original welded normals with the same jaw and smile deformation.
   const seal=1-smooth(0,.048,open),amount=oral?.angle(open)??.065*open;
   const {x:pull,y:lift,z:tuck}=lipOffsets(open,smile,purse);
   for(const r of jaw){
    const theta=amount*r.weight,co=Math.cos(theta),si=Math.sin(theta),y=r.y-jawPivot.y,z=r.z-jawPivot.z,uy=-si*y-co*z,uz=co*y-si*z,kx=amount*r.weightDX,ky=amount*r.weightDY;
    const dx=pull*r.side,sx=r.smileDX,sy=r.smileDY;
    point.set(r.x+dx*r.smile,jawPivot.y+uz+lift*r.smile+r.seal*(seal+(1-seal)*r.cornerSeal),jawPivot.z-uy+tuck*r.smile);
    point.applyMatrix4(graft.canonicalToMesh);p.setXYZ(r.i,point.x,point.y,point.z);
    if(open<1e-5&&smile<1e-5){normals.setXYZ(r.i,baseNormal[r.i*3],baseNormal[r.i*3+1],baseNormal[r.i*3+2]);continue;}
    jacobian.set(1+dx*sx,dx*sy,0,uy*kx+lift*sx,co+uy*ky+lift*sy,-si,uz*kx+tuck*sx,si+uz*ky+tuck*sy,co);
    normalTransport.copy(jacobian).invert().transpose();n.copy(r.sourceNormal).applyMatrix3(normalTransport).applyMatrix3(normalToMesh).normalize();normals.setXYZ(r.i,n.x,n.y,n.z);
   }
  }
  // Move the original brow and cheek skin. Stop the falloff outside the
  // stitched eyelid strips so a brow lift cannot disturb the orbital seal.
  const muscles=[];
  function muscle(x,y,z,upper){
   const d=Math.abs(x),front=smooth(.055,.081,z);
   if(upper)return front*smooth(.009,.022,d)*(1-smooth(.044,.062,d))*smooth(.820,.828,y)*(1-smooth(.830,.850,y))*(x<0?.90:1);
   return front*smooth(.013,.032,d)*(1-smooth(.038,.063,d))*smooth(.752,.768,y)*(1-smooth(.769,.787,y));
  }
  // The solved joint and shape fields are spatially varying. Precompute the
  // first and second order terms of cofactor(I+sJ) * n for each moving normal.
  function bindMotion(x,y,z,upper,source){
   const field=upper?'brow':'cheek';
   const f=(x,y,z)=>motion(field,x,y,V()).multiplyScalar(muscle(x,y,z,upper));
   const e=.00004,scale=.5/e;
   const a=f(x+e,y,z).sub(f(x-e,y,z)).multiplyScalar(scale);
   const b=f(x,y+e,z).sub(f(x,y-e,z)).multiplyScalar(scale);
   const c=f(x,y,z+e).sub(f(x,y,z-e)).multiplyScalar(scale);
   const linear=source.clone().multiplyScalar(a.x+b.y+c.z).sub(V(a.dot(source),b.dot(source),c.dot(source)));
   const quadratic=V().crossVectors(b,c).multiplyScalar(source.x)
    .addScaledVector(V().crossVectors(c,a),source.y).addScaledVector(V().crossVectors(a,b),source.z);
   return {linear,quadratic,delta:motion(field,x,y,V())};
  }
  for(let i=0;i<skinCount;i++){
   if(active[i])continue;
   const x=canon.getX(i),y=canon.getY(i),z=canon.getZ(i);
   if(z<.055||Math.abs(x)>.067)continue;
   const upper=y>.8,e=.00002,weight=muscle(x,y,z,upper);
   if(weight<1e-5)continue;
   const source=V().fromArray(baseNormal,3*i).applyMatrix3(normalToCanonical).normalize();
   const side=x>0?0:1;
   if(motion){
    muscles.push({i,x,y,z,upper,side,outer:smooth(.019,.047,Math.abs(x)),source,weight,...bindMotion(x,y,z,upper,source)});
    continue;
   }
   const delta=upper?V(.00023*Math.sign(x),browLift[side],.00024):V(.00046*Math.sign(x),cheekLift[side],.00128);
   const gradient=V(muscle(x+e,y,z,upper)-muscle(x-e,y,z,upper),
     muscle(x,y+e,z,upper)-muscle(x,y-e,z,upper),muscle(x,y,z+e,upper)-muscle(x,y,z-e,upper)).multiplyScalar(.5/e);
   muscles.push({i,x,y,z,upper,side,outer:smooth(.019,.047,Math.abs(x)),source,delta,weight,gradient,dot:delta.dot(source),divergence:gradient.dot(delta)});
  }
  // The lateral wall of each ala opens on inhalation. Skin weights are
  // computed once in head coordinates and never affect the nasal tip or lip.
  const alae=[];
  for(let i=0;i<skinCount;i++){
   if(active[i])continue;
   const x=canon.getX(i),y=canon.getY(i),z=canon.getZ(i);
   const r2=((Math.abs(x)-.0115)/.0075)**2+((y-.762)/.008)**2;
   if(z<.090||r2>=1)continue;
   const w=(1-r2)**2*smooth(.09,.103,z);
   const d=motion?motion('breath',x,y,V()):V(Math.sign(x)*alarTravel,.00034,.00026);
   alae.push({i,x,y,z,side:x>0?0:1,dx:d.x*w,dy:d.y*w,dz:d.z*w});
  }
  metrics.expressionVertices=muscles.length;
  metrics.breathVertices=alae.length;
  let lastAir=-1,lastOuter=-1;
  let lastBlink=-1,lastOpen=-1,lastSmile=-1,lastBrow=-1,lastPurse=-1;
  function deform(blink,open,smile=0,brow=0,purse=0){
   const changeLids=Math.abs(blink-lastBlink)>=1e-5,changeJaw=Math.abs(purse-lastPurse)>=1e-5||Math.abs(open-lastOpen)>=1e-5||Math.abs(smile-lastSmile)>=1e-5;
   const air=solved?solved[18]+.2*solved[27]:0,outer=solved?solved[8]:0;
   const changeAir=Math.abs(air-lastAir)>1e-5;
   const changeUpper=Math.abs(smile-lastSmile)>=1e-5||Math.abs(brow-lastBrow)>=1e-5||Math.abs(outer-lastOuter)>1e-5;
   if(!changeLids&&!changeJaw&&!changeUpper&&!changeAir)return;
   const g=mesh.geometry,p=g.attributes.position;
   if(changeLids){
    positionLids(p,blink);
    updateLidNormals(g,blink);lastBlink=blink;
   }
   if(changeAir){
    for(const a of alae){
     const weight=solved?solved[18+a.side]+.2*solved[27]:0;
     point.set(a.x+a.dx*weight,a.y+a.dy*weight,a.z+a.dz*weight).applyMatrix4(graft.canonicalToMesh);
     p.setXYZ(a.i,point.x,point.y,point.z);
    }
    lastAir=air;
   }
   if(changeUpper){
    for(const r of muscles){
     const strength=solved?(r.upper?
      solved[6+r.side]*(1-r.outer)+solved[8+r.side]*r.outer-solved[13]:
      solved[4+r.side]*.85+solved[20+r.side]*.38):(r.upper?brow:smile);
     point.set(r.x,r.y,r.z).addScaledVector(r.delta,strength*r.weight).applyMatrix4(graft.canonicalToMesh);
     p.setXYZ(r.i,point.x,point.y,point.z);
     // Inverse transpose of I + displacement * gradient^T, in head space.
     if(motion)n.copy(r.source).addScaledVector(r.linear,strength).addScaledVector(r.quadratic,strength*strength);
     else n.copy(r.source).addScaledVector(r.gradient,-strength*r.dot/(1+strength*r.divergence));
     n.applyMatrix3(normalToMesh).normalize();
     g.attributes.normal.setXYZ(r.i,n.x,n.y,n.z);
    }
    lastBrow=brow;lastOuter=outer;
   }
   if(changeJaw){moveJaw(p,g.attributes.normal,open,smile,purse);lastPurse=purse;lastOpen=open;lastSmile=smile;}
   p.needsUpdate=true;g.attributes.normal.needsUpdate=true;metrics.geometryUpdates++;report.geometryUpdates++;
  }
  metrics.lidVertices=records.filter(r=>r.kind==='lid').length;metrics.jawVertices=records.filter(r=>r.kind==='jaw').length;report.cutEyeTriangles+=metrics.cutEyeTriangles;report.cutLipTriangles+=metrics.cutLipTriangles;report.levels.push(metrics);
  return{mesh,lod,geometry,original,metrics,regions,records,deform,invalidate(){lastBlink=-1;lastOpen=-1;},dispose(){if(mesh.geometry===geometry)mesh.geometry=original;geometry.dispose();}};
 }
 const levels=[prepareSkin(head,'high')];for(const mesh of graft.lowMeshes||[])if(mesh!==head)levels.push(prepareSkin(mesh,'low'));
 // Lash root, grey line and tear meniscus are distinct sections of the
 // same moving lid. Coordinates follow the registered head (metres).
 function createLidMargins(){
  const regions=regionSpecs().filter(r=>r.kind==='eye'),steps=80;
  // Concentrate the added stations in the nasal fifth. The transition is
  // tangent to the uniform globe sampling, including at the opposite eye.
  const slices=22,bands=16;
  function station(j){
   const extra=8,t=Math.min(j/slices,1);
   return (j-extra*t*(2-t))/(steps-extra);
  }
  const positions=[],indices=[],samples=[],lashes=[],colours=[],moisture=[],corners=[];
  const rowCount=steps+1,canthi=[];
  const colour=hex=>new T.Color(hex);
  const skin=colour(0xbc7e70),lid=colour(0x9e6254),lower=colour(0xa77162);
  const rootTone=colour(0x38211d),limb=colour(0x6c443b),wetTone=colour(0x9e645b);
  const lashBase=colour(0x381f1b),lashTip=colour(0x7b5140);
  const lowerBase=colour(0x875546),lowerTip=colour(0xbb8574);
  const blend=(a,b,t)=>a+(b-a)*t;
  function vertex(tone,film,bounce){
   const index=positions.length/3;
   positions.push(0,0,0);tone.toArray(colours,colours.length);moisture.push(film,bounce);
   return index;
  }
  function strip(a,b,reverse){
   for(let i=1;i<a.length;i++){
    const j=i-1;
    if(reverse)indices.push(a[j],a[i],b[j],b[j],a[i],b[i]);
    else indices.push(a[j],b[j],a[i],b[j],b[i],a[i]);
   }
  }
  // Keep the three principal rim samples contiguous for contact probes:
  // anterior roll, free edge and the posterior wet line, respectively.
  for(const [h,r] of regions.entries())for(const upper of [true,false]){
   const eye=eyeParts[h],side=Math.sign(r.centre[0]);
   for(let j=0;j<=steps;j++){
    const outer=station(side<0?steps-j:j),x=blend(r.xmin,r.xmax,side<0?1-outer:outer);
    const y=lidArc(r,x,upper),closedY=arc(r.closedCurve,x);
    const span=outer>=1?0:Math.sin(Math.PI*outer)**.55;
    const nasal=1-smooth(.04,.206,outer),temporal=smooth(.69,1,outer);
    const pigment=smooth(.093,.277,outer)*(1-smooth(.897,1,outer));
    const rim=upper?lid.clone().lerp(rootTone,pigment):lower.clone().lerp(wetTone,.48);
    const edge=rim.clone().lerp(wetTone,.53*nasal+.49*temporal);
    const crest=vertex(rim,.05,.15);
    const lip=vertex(edge,upper?.10:.33,.14);
    const bead=vertex(upper?rootTone.clone().lerp(wetTone,nasal*.85):wetTone,upper?.14:.45,.22);
    samples.push({eye,r,x,y,closedY,outer,nasal,temporal,side,upper,span,crest,lip,bead});
   }
  }
  // Wrapped section. The dry side terminates inside the surrounding skin.
  // The posterior face turns under the rim, meeting the globe from behind.
  for(const s of samples){
   const {upper,nasal,temporal,crest,lip,bead}=s;
   const border=upper?lid.clone().lerp(rootTone,.58*(1-nasal)*(1-temporal)):lower;
   // Pinpoint depression on the papilla. A shading and geometry cue, not
   // an open hole to the underside of the skin.
   const d=s.outer*(s.r.xmax-s.r.xmin);
   s.punctum=Math.exp(-(((d-(upper?.00423:.00481))/.000205)**2));
   const root=vertex(skin,.02,.13),roll=vertex(border,.04,.18);
   const edge=vertex((upper?limb:lower).clone().lerp(wetTone,nasal),upper?.24:.51,.22);
   const filmTone=(upper?limb:lower).clone().lerp(wetTone,.47).lerp(limb,.69*s.punctum);
   const film=vertex(filmTone,(upper?.37:.68)*(1-.67*s.punctum),.21);
   const inside=vertex(upper?limb.clone().lerp(wetTone,nasal):wetTone,.31,.17),back=vertex(limb,.09,.14);
   s.row=[root,roll,crest,lip,edge,film,bead,inside,back];
  }
  for(let h=0;h<2;h++){
   const base=h*rowCount*2;
   for(const side of [0,1]){
    const start=base+side*rowCount;
    for(let j=0;j<steps;j++)strip(samples[start+j].row,samples[start+j+1].row,!side);
   }
   const sign=Math.sign(regions[h].centre[0]);
   const at=(j,low)=>samples[base+low*rowCount+(sign>0?j:steps-j)];
   // The medial patch is bounded by the actual wet edges. It has an
   // ovoid caruncle on the nasal side and a narrow curved fold lateral
   // to it. Both descend beneath the eyelids as the eyes close.
   const rows=[],caruncle=[],semilunar=[];
   canthi.push({rows,caruncle,semilunar});
   const rose=colour(0x985546),tip=colour(0xb26b5e),fold=colour(0xa76e62);
   const limbal=colour(0xa9807a),recess=colour(0x903f38);
   const bell=(x,w)=>Math.exp(-((x/w)**2));
   for(let j=0;j<=slices;j++){
    const bottom=at(j,1),top=at(j,0),t=station(j)/station(slices);
    if(!j){rows.push([bottom.bead]);continue;}
    const ids=[bottom.bead],points=[];
    for(let i=1;i<bands;i++){
     const v=i/bands,s=Math.sin(Math.PI*v);
     const med=bell(t-.315+(v-.34)*.096,.133)*bell(v-.375,.23);
     const arch=.627-.115*s-.07*(v-.5);
     const plica=bell(t-arch,.069),sulcus=bell(t-arch+.103,.066);
     const tone=rose.clone().lerp(tip,med).lerp(recess,.64*sulcus)
      .lerp(fold,.53*plica).lerp(limbal,smooth(arch-.024,arch+.141,t));
     // Contact shadow from the palpebral edge. The tear layer breaks
     // into a narrow highlight on the convex side of each fold.
     tone.multiplyScalar((.74+.26*s)*(.86+.14*smooth(.05,.34,t)));
     const id=vertex(tone,.205+.75*med+.165*plica,.36);
     ids.push(id);
     if(med>.078)caruncle.push(id);
     if(plica>.135)semilunar.push(id);
     points.push({id,v,relief:1e-6*sculpt.fold[(j-1)*(bands-1)+i-1]+s*(.00104*med+.00058*plica-.000155*sulcus-.000205)-.00149*smooth(.46,.86,t)*s,
       spread:.00015*s*Math.sin(t*Math.PI),s});
    }
    ids.push(top.bead);
    if(j===1){
     const pole=rows[0][0];
     for(let i=1;i<ids.length;i++){
      if(sign<0)indices.push(pole,ids[i],ids[i-1]);
      else indices.push(pole,ids[i-1],ids[i]);
     }
    }else strip(rows[j-1],ids,sign<0);
    rows.push(ids);corners.push({bottom,top,points});
   }
  }
  // Posterior tarsal wall is tangent to the globe and rolls over the edge
  // during closure. The central seam overlaps only on the inward surface.
  const tarsus=[];
  for(let h=0;h<2;h++)for(const low of [0,1]){
   let prev;
   for(let j=0;j<=steps;j++){
    const s=samples[(h*2+low)*rowCount+j],ids=[s.bead];
    const contact=(low?limb:rootTone).clone().lerp(wetTone,.66*smooth(.89,1,s.outer));
    for(let k=1;k<=3;k++)ids.push(vertex(contact,0,.12));
    if(prev)strip(prev,ids,!low);
    tarsus.push({s,ids});prev=ids;
   }
  }
  // Softly curled, tapered strips share the inner rim's material and buffers.
  // Their roots use the actual moving upper margin. No separate skin decals,
  // transparent cards or extra draw calls are required.
  const rimIndexCount=indices.length;
  for(let i=0;i<samples.length;i++){
   const s=samples[i],u=s.outer;
   if(u<.19||u>.97||(!s.upper&&(u<.31||i%3!==1)))continue;
   // Fine lashes fan outward in small irregular groups. Vary their length,
   // spacing and curvature together so the roots follow the wet margin.
   const cluster=Math.sin(1.49*i+.42*Math.sin(i*.57));
   const variation=.89+.117*cluster+.104*Math.sin(2.32*i);
   // Taper the temporal fan under the fringe, including the upward
   // sweep of the tips during a smile and strong crosswind.
   const taper=1-.205*smooth(.54,.79,u);
   const length=(s.upper?(.00196+.00405*Math.sin(Math.PI*(u-.12)))*taper:.00207)*variation;
   const base=positions.length/3,dx=s.side*length*(u*.741+.163*Math.cos(i*1.49)+.053*Math.sin(i*.43));
   lashes.push({base,root:i*3+1,upper:s.upper,length,dx,tilt:.096*cluster+.079*Math.sin(i*2.31),width:(s.upper?.000141:.000072)*variation});
   for(let j=0;j<5;j++){
    positions.push(s.x,s.y,0);moisture.push(-1,0);
    const tip=s.upper?lashTip:lowerTip,rootColour=s.upper?lashBase:lowerBase;
    rootColour.clone().lerp(tip,j===4?1:j>1?.34:0).toArray(colours,colours.length);
   }
   indices.push(base,base+1,base+2,base+1,base+3,base+2,base+2,base+3,base+4);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colours,3));
  g.setAttribute('hinakoTearFilm',new T.Float32BufferAttribute(moisture,2));
  g.setIndex(indices);
  const material=new T.MeshStandardMaterial({name:'阳菜子 · 眼睑内缘与睫毛',vertexColors:true,roughness:.52,metalness:0,envMapIntensity:.22,side:T.DoubleSide});
  const exposed={value:1};
  material.onBeforeCompile=shader=>{
   shader.uniforms.hinakoExposed=exposed;
   shader.vertexShader='attribute vec2 hinakoTearFilm;\nvarying vec2 vHinakoFilm;\n'+
    shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nvHinakoFilm=hinakoTearFilm;');
   shader.fragmentShader='varying vec2 vHinakoFilm;\nuniform float hinakoExposed;\n'+
    shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
     #include <roughnessmap_fragment>
     roughnessFactor=mix(roughnessFactor,.355,smoothstep(.24,.76,vHinakoFilm.x)*hinakoExposed);`)
    .replace('#include <opaque_fragment>',`
     float film=smoothstep(.24,.90,vHinakoFilm.x)*hinakoExposed;
     float incidence=clamp(dot(geometryNormal,geometryViewDir),0.0,1.0);
     vec3 illumination=vec3(0.0);
     #if NUM_HEMI_LIGHTS > 0
      illumination=hemisphereLights[0].skyColor;
     #endif
     #if NUM_DIR_LIGHTS > 0
      illumination+=.23*directionalLights[0].color;
     #endif
     vec3 tissue=illumination*diffuseColor.rgb*.426;
     float lash=step(vHinakoFilm.x,-.5);
     outgoingLight=mix(totalDiffuse,tissue,vHinakoFilm.y)+.08*totalSpecular;
     outgoingLight=mix(outgoingLight,tissue*.91,lash);
     outgoingLight+=illumination*film*(.003+.008*incidence)+.28*film*totalSpecular;
     float bead=smoothstep(.775,.934,vHinakoFilm.x)*hinakoExposed;
     outgoingLight+=illumination*bead*(.09+.256*incidence);
     #include <opaque_fragment>`);
  };
  material.customProgramCacheKey=()=> 'hinako-lid-wet-margin-v24';
  const mesh=new T.Mesh(g,material);mesh.name='阳菜子 · 立体眼睑内缘';
  mesh.frustumCulled=false;mesh.castShadow=mesh.receiveShadow=true;mesh.userData.hinakoEyelidMargin=true;root.add(mesh);
  report.upperLashes=lashes.filter(l=>l.upper).length;
  report.lowerLashes=lashes.length-report.upperLashes;
  function update(blink){
   eyeAssemblies.setBlink(blink);exposed.value=1-smooth(.61,1,blink);
   const p=g.attributes.position;
   for(const s of samples){
    const {eye,upper,span,side,nasal,temporal,outer:u,row}=s;
    const dir=upper?1:-1,c=eye.centre,x=s.x;
    const y=blend(s.y,s.closedY,blink);
    const width=(upper?.00158+.00029*smooth(.43,.87,u):.00072+.00031*smooth(.54,.85,u))*span;
    const slide=width*(1-blink)*(1+.55*nasal);
    const rise=(upper?.00059:.00023)*span;
    const y1=y-dir*slide;
    const shell=(a,b)=>c.z+Math.sqrt(Math.max(.000001,eye.lidRadius**2-(a-c.x)**2-(b-c.y)**2));
    // The lacrimal lake stands clear of the sclera at the nose. The
    // medial commissure sits behind the lash line and in front of the
    // globe. Derive the transition from the registered eye edge depth.
    const pool=c.z+.01787-.00168*smooth(0,.128,u)+reliefAt(sculpt.recess,u);
    const onBall=eyeAssemblies.wetDepth(eye,x,y1,shell(x,y1));
    const skinZ=rimSurface(s.r,x,y,upper,blink);
    const wetZ=softUnion(onBall+.00007,pool-.011*smooth(.15,.264,u),.00174)+.00014*temporal;
    const edgeZ=blend(skinZ,wetZ,smooth(0,.068,u)*(1-smooth(.794,.991,u)));
    const z=skinZ+.000086*span;
    const midZ=blend(skinZ,edgeZ,.21);
    const shift=side*(.00046*nasal-.00058*temporal)*span;
    // Attach continuously under the dry skin. The lower meniscus
    // is a rounded rim with a narrow specular crest on the wet side.
    p.setXYZ(row[0],x-shift,y+dir*(rise+.00035)*span,skinZ-.0021*span);
    p.setXYZ(row[1],x,y+dir*rise,skinZ-.00058*span);
    p.setXYZ(row[2],x,y+dir*.20*rise,z);
    p.setXYZ(row[3],x,y-dir*slide*.30,z+.000029*span);
    p.setXYZ(row[4],x+shift*.35,y-dir*slide*.74,blend(z,midZ,.77));
    p.setXYZ(row[5],x+shift*.78,y1+dir*.000052*span,blend(midZ,edgeZ,.52)+(.000056-.000148*s.punctum)*span);
    p.setXYZ(row[6],x+shift,y1,edgeZ);
    p.setXYZ(row[7],x+shift,y1+dir*.00030*span,edgeZ-.00016*span);
    p.setXYZ(row[8],blend(x,c.x,.052),y1+dir*.00071,Math.min(edgeZ-.00119,onBall-.0010));
   }
   for(const {s,ids} of tarsus){
    const {eye,x,span,upper,bead}=s,c=eye.centre,dir=upper?1:-1;
    const y0=p.getY(bead)-dir*(.00006+.00031*smooth(.83,1,blink))*span;
    const h=dir*.0048*span;
    // At the lateral commissure the lid turns medially as it meets
    // the globe. Keep this short curve in front of the internal return.
    const roll=smooth(.932,1,s.outer);
    const contactX=x-s.side*.00118*roll;
    for(let i=1;i<=3;i++){
     const y=y0+h*(i-1)*.5;
     const front=c.z+Math.sqrt(Math.max(1e-7,eye.lidRadius**2-(contactX-c.x)**2-(y-c.y)**2));
     p.setXYZ(ids[i],contactX,y,eyeAssemblies.wetDepth(eye,contactX,y,front)-.000018);
    }
   }
   for(const {bottom,top,points} of corners){
    const b=bottom.bead,a=top.bead,side=top.side;
    const open=1-smooth(.42,.99,blink);
    for(const {id,v,relief,spread,s} of points){
     const x=blend(p.getX(b),p.getX(a),v)+side*spread*open;
     const y=blend(p.getY(b),p.getY(a),v);
     const z=blend(p.getZ(b),p.getZ(a),v)+relief*open-.00175*(1-open)*s;
     p.setXYZ(id,x,y,z);
    }
   }
   for(const {base,root,upper,length,dx,width,tilt} of lashes){
    const x=p.getX(root),y=p.getY(root),z=p.getZ(root)+.00006;
    const rise=length*(upper?.467-1.04*blink+tilt:-.65+tilt),reach=length*(upper?.905-.15*blink:.72);
    const midX=x+dx*.50,midY=y+rise*.288-.000096,midZ=z+reach*.553;
    // Curl each lash ribbon across the lid, retaining a slender edge in profile.
    const roll=Math.sign(x)*width*(upper?.49+tilt:-.50);
    p.setXYZ(base,x-width,y-roll,z);p.setXYZ(base+1,x+width,y+roll,z);
    p.setXYZ(base+2,midX-width*.71,midY-roll*.82,midZ);p.setXYZ(base+3,midX+width*.71,midY+roll*.82,midZ);
    p.setXYZ(base+4,x+dx,y+rise,z+reach);
   }
   p.needsUpdate=true;g.computeVertexNormals();g.computeBoundingSphere();
  }
  function setDetail(lod){
   const count=lod==='low'?rimIndexCount:indices.length;
   if(g.drawRange.count!==count)g.setDrawRange(0,count);
  }
  // The authoring exporter maps these topology IDs through GLB index
  // compaction. Geometry stays batched as one draw in the playable build.
  function vertexGroups(){
   const groups={};
   for(let h=0;h<2;h++){
    const side=h?'R':'L',section=canthi[h];
    groups['Caruncle.'+side]=section.caruncle;
    groups['Plica.'+side]=section.semilunar;
    groups['Lacrimal_lake.'+side]=section.rows.flat();
    for(const low of [0,1]){
     const start=(2*h+low)*rowCount,stations=samples.slice(start,start+rowCount);
     const lid=(low?'Lower.':'Upper.')+side;
     groups['Lid.'+lid]=stations.flatMap(s=>s.row);
     groups['Meniscus.'+lid]=stations.flatMap(s=>s.row.slice(4,7));
     groups['Punctum.'+lid]=stations.filter(s=>s.punctum>.17).map(s=>s.row[5]);
    }
   }
   groups.Lashes=lashes.flatMap(s=>[0,1,2,3,4].map(k=>s.base+k));
   return groups;
  }
  update(0);return{mesh,steps,canthi,vertexGroups,get triangles(){return Math.min(g.drawRange.count,g.index.count)/3;},setDetail,update,dispose(){mesh.removeFromParent();g.dispose();material.dispose();}};
 }
 const lidMargins=createLidMargins();report.lidMarginTriangles=lidMargins.triangles;report.canthusRevision=23;report.lidSculpt=24;
 const oral=window.createHinakoOralParts&&options.oralAsset?window.createHinakoOralParts(T,{asset:options.oralAsset,parent:root,jawPivot:jawPivot.toArray(),landmarks:data}):null;
 if(oral){report.teeth=true;report.tongue=!!oral.metrics?.tongueInLowerMesh;report.oral=oral.metrics;}else{report.teeth=false;report.tongue=false;}
 report.drawCalls=eyeAssemblies.metrics.drawCalls+1+(oral?(oral.metrics?.drawCalls||2):0);report.nativeLidVertices=levels[0].metrics.lidVertices;report.nativeJawVertices=levels[0].metrics.jawVertices;
 let manual=null,quality='high',accumulator=1,disposed=false,lastBlink=-1,lastOpen=-1,lastGazeX=-9,lastGazeY=-9,lastFocus=-1;
 function syncLod(){const lod=head.visible!==false?'high':'low';root.visible=levels.some(level=>level.mesh.visible!==false);eyeAssemblies.setDetail(lod);lidMargins.setDetail(lod);report.lidMarginTriangles=lidMargins.triangles;report.activeLod=lod;report.visible=root.visible;report.triangles=eyeAssemblies.metrics.triangles+lidMargins.triangles+(oral?.metrics?.triangles||0);return lod;}
 function expression(blink,open,gazeX,gazeY,focus=0,smile=0,tongue=.42,brow=0,purse=0,breath=null){
  blink=clamp(blink,0,1);open=clamp(open,0,1);smile=clamp(smile,0,1);
  const lod=syncLod();
  solved=channels?.solve(blink,open,gazeX,gazeY,smile,tongue,brow,purse,Number(lod==='low'),breath);
  let follow=0,engagement=smile;
  if(solved){
   // Use the actual jaw and eye joint rotations. Nonlinear lip seals, eye
   // convergence and corneal contact are applied in the local frame below.
   const rad=Math.PI/180;
   open=clamp(solved[40]/5,0,1);
   gazeX=(solved[50]+solved[59])*.5*rad;
   gazeY=-(solved[49]+solved[58])*.5*rad;
   blink=.5*(solved[0]+solved[1]);smile=.5*(solved[2]+solved[3]);
   brow=solved[6]-solved[13];tongue=solved[12];purse=solved[11];
   engagement=.35*(solved[4]+solved[5])+.15*(solved[20]+solved[21]);
   follow=.091*(solved[15]-.5*(solved[24]+solved[25]))-.038*solved[14]*(1-blink);
  }
  const lidPose=clamp(.139+.861*blink+(.081*engagement-.051*brow)*(1-blink)+follow,0,1);
  for(const level of levels)if(level.lod===lod||manual)level.deform(lidPose,open,smile,brow,purse);
  const tracked=Math.abs(gazeX-lastGazeX)>1e-5||Math.abs(gazeY-lastGazeY)>1e-5||Math.abs(focus-lastFocus)>1e-5;
  if(tracked){
   eyeAssemblies.setGaze(gazeX,gazeY,focus);
   lastGazeX=gazeX;lastGazeY=gazeY;lastFocus=focus;
  }
  if(tracked||Math.abs(lidPose-lastBlink)>1e-5)lidMargins.update(lidPose);
  if(oral){
   if(Math.abs(open-lastOpen)>1e-5||Math.abs(tongue-report.tongueDrive)>1e-5)oral.update(open,tongue);
   if(Math.abs(open-lastOpen)>1e-5||Math.abs(smile-report.smile)>1e-5||Math.abs(purse-report.purse)>1e-5)updateLipMargins(open,smile,purse);
   report.tongueDrive=tongue;report.tongueLift=oral.metrics.tongueLift;
  }
  lastBlink=lidPose;lastOpen=open;report.blink=blink;report.mouthOpen=open;report.purse=purse;report.smile=smile;report.brow=brow;
  report.gaze[0]=gazeX;report.gaze[1]=gazeY;report.poseUpdates++;
 }
 // Vary the inter-blink interval and hold full closure long enough for a
 // complete frame even at the mobile expression cadence.
 const blinks=[[3.88,.083,.052,.14],[8.01,.077,.051,.135],[14.32,.084,.056,.16],
               [19.58,.075,.051,.13],[19.98,.068,.050,.117],[25.84,.079,.052,.145],[29.73,.081,.054,.146]];
 function blinkAt(t){
  const time=t%32.9;
  for(const [at,down,hold,up] of blinks){
   const p=time-at;
   if(p<0)return 0;
   if(p<down)return smooth(0,down,p);
   if(p<down+hold+up)return 1-smooth(down+hold,down+hold+up,p);
  }
  return 0;
 }
 // Short fixations with quick, eased saccades. Idle glances continue to
 // lead the head, and road motion always takes priority over the viewer.
 const fixations=[[0,0,0],[1.54,.010,.002],[2.16,-.007,-.004],[3.97,-.028,-.005],
  [4.88,.006,.003],[6.54,.012,-.001],[8.11,.029,-.009],[9.12,.006,.002],
  [10.93,-.013,.004],[11.34,0,0]];
 const localTarget=V(),goal=V(),tracking=V(),mid=eyeAssemblies.midpoint;
 const gazeFocus=report.gazeFocus={weight:0,inverseDepth:0,vergence:0};
 function pursue(state,dt,time,greet=0,hair=0,down=0){
  const speed=Math.abs(state.speed||0),t=time%12.8;
  let k=fixations.length-1;while(k>0&&t<fixations[k][0])k--;
  const current=fixations[k],previous=fixations[Math.max(0,k-1)],s=smooth(0,.083,t-current[0]);
  const dx=previous[1]+(current[1]-previous[1])*s,dy=previous[2]+(current[2]-previous[2])*s;
  const road=smooth(.12,1.25,speed);
  goal.set((state.idleGazeX||0)+dx*(1-.58*road)+.082*hair,(state.idleGazeY||0)+dy-.012*road-.043*hair-.065*down,0);
  let weight=0;
  if(state.gazeTarget?.isVector3&&road<1&&!state.indoorId){
   localTarget.copy(state.gazeTarget);
   root.worldToLocal(localTarget).sub(mid);
   const {x,y,z}=localTarget;
   if(z>.16){
    const yaw=Math.atan2(x,z),pitch=Math.atan2(y,Math.hypot(x,z));
    const offAxis=(1-smooth(.18+.09*greet,.49+.15*greet,Math.abs(yaw)))*(1-smooth(.115+.075*greet,.34+.10*greet,Math.abs(pitch)));
    const attention=1-(state.attention?.away||0)*(1-greet);
    weight=offAxis*(1-road)*(1-smooth(1.8+2*greet,2.65+2.7*greet,state.cameraDistance||z))*attention*(1-hair)*(1-down);
    const targetX=clamp(yaw+dx*.34,-.159,.159);
    const targetY=clamp(pitch+dy*.28,-.095,.095);
    goal.x+=(targetX-goal.x)*weight;
    goal.y+=(targetY-goal.y)*weight;
    goal.z=weight/Math.max(.72+.61*greet,z);
   }
  }
  // Catch a moving subject promptly, then relax into a stable
  // fixation. A departing observer releases the gaze more gradually.
  const error=Math.max(Math.abs(goal.x-tracking.x),Math.abs(goal.y-tracking.y));
  const rate=weight>.03?12+5.2*smooth(.008,.070,error):gazeFocus.weight>.03?11:17;
  const alpha=dt>0?1-Math.exp(-dt*rate):1;
  tracking.lerp(goal,alpha);
  gazeFocus.weight+=(weight-gazeFocus.weight)*alpha;
  gazeFocus.inverseDepth=tracking.z;
 }
 let previousAction='',actionTime=0;
 function update(dt=0,time=0,state={}){
  if(disposed)return;
  syncLod();if(!root.visible)return;
  accumulator+=Math.max(0,dt);
  const interval=quality==='low'?1/24:quality==='medium'?1/30:1/60;
  if(dt>0&&accumulator<interval&&!manual&&state.gesture!=='greet')return;
  const elapsed=dt>0?Math.min(.10,accumulator):0;accumulator=0;
  if(manual)return setManual(manual);
  const action=state.gesture||'',attention=state.attention;
  actionTime=Number.isFinite(state.gestureTime)?state.gestureTime:action===previousAction?actionTime+elapsed:0;
  previousAction=action;
  const t=clamp(actionTime,0,3.8),hair=state.hairGestureWeight??(action==='hair'?smooth(0,1.16,t)*(1-smooth(2.7,3.8,t)):0);
  let open=Math.max(state.breath?.jaw||0,attention?.part||0),smile=attention?.smile||0;
  let tongue=.34,purse=0,brow=smile*.24,blink=blinkAt(time),greet=0,down=0;
  if(action==='greet'){
   greet=smooth(0,.31,t)*(1-smooth(3.21,3.8,t));
   const {cues,lead}=greeting,stamp=t-lead;
   let i=1;while(i<cues.length-1&&stamp>cues[i][0])i++;
   const a=cues[i-1],b=cues[i],blend=smooth(a[0],b[0],stamp);
   purse=T.MathUtils.lerp(a[5],b[5],blend);
   open=Math.max(open*(1-greet),T.MathUtils.lerp(a[1],b[1],blend));
   tongue=T.MathUtils.lerp(a[2],b[2],blend);
   smile=Math.max(smile*(1-greet),T.MathUtils.lerp(a[3],b[3],blend));
   brow=T.MathUtils.lerp(a[4],b[4],blend);
   blink=Math.max(blink,.62*smooth(.51,.61,stamp)*(1-smooth(.62,.81,stamp)));
  }else if(hair>0){
   smile=Math.max(smile,.38*hair);brow=.19*hair;open=Math.max(open,.14*hair);
   blink=Math.max(blink,.27*hair);
  }else if(action==='drink'){
   down=.83;open=.14;tongue=.16;brow=-.17;blink=Math.max(blink,.23);
  }else if(action==='reach'||action==='pump'||action==='water'){
   down=.70;brow=-.13;open=Math.max(open,.105);
  }else if(action==='look'||action==='throw'||action==='wave'){
   brow=.42;smile=action==='look'?.11:.47;open=Math.max(open,.19);
  }else if(state.greetGestureWeight>0){
   // Smoothly fade a greeting interrupted by starting to move.
   const release=Math.exp(-elapsed*12);
   smile=Math.max(smile,report.smile*release);open=Math.max(open,report.mouthOpen*release);
   brow=report.brow*release;
  }
  // In close portraits the mouth corners react as eye contact settles.
  // Leave the greeting, its lip sync and exertion entirely on their own tracks.
  if(!action && !state.greetGestureWeight && !state.indoorId){
   // Release the smile as attention shifts, before the eyes finish tracking.
   const bond=gazeFocus.weight*(1-smooth(.04,.68,Math.abs(state.speed||0)))
    *(1-smooth(0,.21,attention?.away||0));
   smile+=bond*(.36+.042*Math.sin(time*1.74))*(1-smile);
   brow+=bond*.04;
  }
  pursue(state,elapsed,time,greet,hair,down);
  expression(blink,open,tracking.x,tracking.y,tracking.z,smile,tongue,brow,purse,state.breath);
  gazeFocus.vergence=eyeAssemblies.metrics.vergence;
 }
 function setManual(value){
  tracking.set(clamp(value.gazeX??0,-.11,.11),clamp(value.gazeY??0,-.065,.065),0);
  gazeFocus.weight=gazeFocus.inverseDepth=gazeFocus.vergence=0;
  expression(value.blink??0,value.mouthOpen??0,tracking.x,tracking.y,0,value.smile??0,value.tongue,value.brow,value.purse,value.breath);
 }
 function setExpression(value){manual=value?{...value}:null;accumulator=1;if(manual)setManual(manual);}
 expression(0,0,0,0);
 return{root,eyes:eyeParts,eyeAssemblies,levels,lidMargins,mouth:head,oral,metrics:report,update,setExpression,bindGeometry(){for(const level of levels)level.invalidate();lastBlink=-1;lastOpen=-1;accumulator=1;},setQuality(value){quality=['high','medium','low'].includes(value)?value:'medium';report.quality=quality;},dispose(){if(disposed)return;root.removeFromParent();oral?.dispose?.();eyeAssemblies.dispose();lidMargins.dispose();for(const level of levels)level.dispose();disposed=true;}};
};
})();
