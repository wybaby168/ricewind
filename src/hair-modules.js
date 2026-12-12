/* V10: separately generated hair over a complete bald head. No face triangle
 * classification, face-atlas sampling, or synthetic scalp overlay is used. */
(function(){
'use strict';
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};

function createHeadCollider(T,heads){
 const triangles=[],query=new T.Vector3(),near=new T.Vector3();
 for(const mesh of heads){const g=mesh.geometry,c=g.attributes.hinakoCanonical;if(!c)continue;const count=g.index?.count||c.count;for(let k=0;k<count;k+=3){const points=[0,1,2].map(j=>new T.Vector3().fromBufferAttribute(c,g.index?g.index.getX(k+j):k+j)),triangle=new T.Triangle(...points),normal=triangle.getNormal(new T.Vector3());if(normal.lengthSq()<.1)continue;triangles.push({triangle,normal,min:[0,1,2].map(a=>Math.min(...points.map(p=>p.getComponent(a)))),max:[0,1,2].map(a=>Math.max(...points.map(p=>p.getComponent(a)))),centre:points[0].clone().add(points[1]).add(points[2]).multiplyScalar(1/3).toArray()});}}
 if(!triangles.length)throw new Error('Independent hair requires the complete head collision mesh.');
 function build(ids){const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];for(const id of ids)for(let k=0;k<3;k++){min[k]=Math.min(min[k],triangles[id].min[k]);max[k]=Math.max(max[k],triangles[id].max[k]);}if(ids.length<=12)return{min,max,ids};let axis=0;for(let k=1;k<3;k++)if(max[k]-min[k]>max[axis]-min[axis])axis=k;ids.sort((a,b)=>triangles[a].centre[axis]-triangles[b].centre[axis]);const mid=ids.length>>1;return{min,max,left:build(ids.slice(0,mid)),right:build(ids.slice(mid))};}
 const tree=build(triangles.map((_,i)=>i)),centre=new T.Vector3(...tree.min).add(new T.Vector3(...tree.max)).multiplyScalar(.5);let orientation=0;
 for(const t of triangles)orientation+=t.normal.dot(query.fromArray(t.centre).sub(centre))*t.triangle.getArea();const normalSign=orientation<0?-1:1;
 const boxDistance=(node,x,y,z)=>{const a=Math.max(node.min[0]-x,0,x-node.max[0]),b=Math.max(node.min[1]-y,0,y-node.max[1]),c=Math.max(node.min[2]-z,0,z-node.max[2]);return a*a+b*b+c*c;};
 function closest(x,y,z,out={}){query.set(x,y,z);let best=Infinity,index=-1,bx=0,by=0,bz=0;function visit(node){if(boxDistance(node,x,y,z)>best)return;if(node.ids){for(const id of node.ids){triangles[id].triangle.closestPointToPoint(query,near);const d=query.distanceToSquared(near);if(d<best){best=d;index=id;bx=near.x;by=near.y;bz=near.z;}}return;}const dl=boxDistance(node.left,x,y,z),dr=boxDistance(node.right,x,y,z);if(dl<dr){if(dl<=best)visit(node.left);if(dr<=best)visit(node.right);}else{if(dr<=best)visit(node.right);if(dl<=best)visit(node.left);}}visit(tree);const n=triangles[index].normal;Object.assign(out,{x:bx,y:by,z:bz,nx:n.x*normalSign,ny:n.y*normalSign,nz:n.z*normalSign,distance:Math.sqrt(best),triangle:index});out.signed=(x-bx)*out.nx+(y-by)*out.ny+(z-bz)*out.nz;return out;}
 const ray=new T.Ray(),hit=new T.Vector3(),edge=new T.Vector3();
 function segmentHits(a,b,t){edge.subVectors(b,a);const length=edge.length();if(length<1e-10)return false;ray.origin.copy(a);ray.direction.copy(edge).multiplyScalar(1/length);const q=ray.intersectTriangle(t.a,t.b,t.c,false,hit);if(!q)return false;const d=q.distanceTo(a);return d>1e-8&&d<length-1e-8;}
 function intersectTriangle(a,b,c){const lo=[0,1,2].map(k=>Math.min(a.getComponent(k),b.getComponent(k),c.getComponent(k))),hi=[0,1,2].map(k=>Math.max(a.getComponent(k),b.getComponent(k),c.getComponent(k))),tri=new T.Triangle(a,b,c);let result=-1;function visit(node){if(result>=0)return;for(let k=0;k<3;k++)if(node.max[k]<lo[k]-1e-9||node.min[k]>hi[k]+1e-9)return;if(node.ids){for(const id of node.ids){const t=triangles[id].triangle;if(segmentHits(a,b,t)||segmentHits(b,c,t)||segmentHits(c,a,t)||segmentHits(t.a,t.b,tri)||segmentHits(t.b,t.c,tri)||segmentHits(t.c,t.a,tri)){result=id;return;}}return;}visit(node.left);visit(node.right);}visit(tree);return result;}
 function radiusFrom(origin,direction){ray.origin.copy(origin);ray.direction.copy(direction);let farthest=-Infinity;function visit(node){let lo=-Infinity,hi=Infinity;for(let k=0;k<3;k++){const d=direction.getComponent(k),o=origin.getComponent(k);if(Math.abs(d)<1e-12){if(o<node.min[k]||o>node.max[k])return;continue;}const a=(node.min[k]-o)/d,b=(node.max[k]-o)/d;lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));if(hi<Math.max(0,lo))return;}if(node.ids){for(const id of node.ids){const t=triangles[id].triangle;if(ray.intersectTriangle(t.a,t.b,t.c,false,hit))farthest=Math.max(farthest,hit.distanceTo(origin));}return;}visit(node.left);visit(node.right);}visit(tree);return farthest;}
 function segmentDistance(a,b,c,d){const ux=b.x-a.x,uy=b.y-a.y,uz=b.z-a.z,vx=d.x-c.x,vy=d.y-c.y,vz=d.z-c.z,rx=a.x-c.x,ry=a.y-c.y,rz=a.z-c.z,aa=ux*ux+uy*uy+uz*uz,ee=vx*vx+vy*vy+vz*vz,ff=vx*rx+vy*ry+vz*rz;let s=0,t=0;if(aa<1e-20&&ee<1e-20)return rx*rx+ry*ry+rz*rz;if(aa<1e-20)t=clamp(ff/ee);else{const cc=ux*rx+uy*ry+uz*rz;if(ee<1e-20)s=clamp(-cc/aa);else{const bb=ux*vx+uy*vy+uz*vz,den=aa*ee-bb*bb;s=Math.abs(den)>1e-25?clamp((bb*ff-cc*ee)/den):0;t=(bb*s+ff)/ee;if(t<0){t=0;s=clamp(-cc/aa);}else if(t>1){t=1;s=clamp((bb-cc)/aa);}}}const x=rx+ux*s-vx*t,y=ry+uy*s-vy*t,z=rz+uz*s-vz*t;return x*x+y*y+z*z;}
 function triangleDistance(a,b,c,out={}){const tri=new T.Triangle(a,b,c),v=[a,b,c],lo=[0,1,2].map(k=>Math.min(a.getComponent(k),b.getComponent(k),c.getComponent(k))),hi=[0,1,2].map(k=>Math.max(a.getComponent(k),b.getComponent(k),c.getComponent(k)));let best=Infinity,index=-1;const bound=node=>{let d=0;for(let k=0;k<3;k++){const s=Math.max(node.min[k]-hi[k],0,lo[k]-node.max[k]);d+=s*s;}return d;};function visit(node){if(bound(node)>best)return;if(node.ids){for(const id of node.ids){const t=triangles[id].triangle,u=[t.a,t.b,t.c];let d=Infinity;if(segmentHits(a,b,t)||segmentHits(b,c,t)||segmentHits(c,a,t)||segmentHits(t.a,t.b,tri)||segmentHits(t.b,t.c,tri)||segmentHits(t.c,t.a,tri))d=0;else{for(const p of v){t.closestPointToPoint(p,near);d=Math.min(d,p.distanceToSquared(near));}for(const p of u){tri.closestPointToPoint(p,near);d=Math.min(d,p.distanceToSquared(near));}for(let j=0;j<3;j++)for(let k=0;k<3;k++)d=Math.min(d,segmentDistance(v[j],v[(j+1)%3],u[k],u[(k+1)%3]));}if(d<best){best=d;index=id;}if(best<1e-22)return;}return;}const dl=bound(node.left),dr=bound(node.right);if(dl<dr){if(dl<=best)visit(node.left);if(dr<=best)visit(node.right);}else{if(dr<=best)visit(node.right);if(dl<=best)visit(node.left);}}visit(tree);out.distance=Math.sqrt(best);out.triangle=index;return out;}
 return{closest,intersectTriangle,radiusFrom,triangleDistance,bounds:{min:tree.min.slice(),max:tree.max.slice()},triangles:triangles.length,normalSign};
}

function fitRestSurface(T,positions,indices,collider,clearance,radialCentre=null){
 const source=positions.slice(),hit={},count=positions.length/3,changed=new Uint8Array(count),sum=new Float64Array(positions.length),weights=new Uint16Array(count);let totalSamples=0;
 const origin=new T.Vector3(),direction=new T.Vector3();
 function measure(x,y,z){collider.closest(x,y,z,hit);if(radialCentre){origin.set(radialCentre[0],y,radialCentre[2]);direction.set(x,y,z).sub(origin);const r=direction.length();if(r>1e-9){direction.multiplyScalar(1/r);const boundary=collider.radiusFrom(origin,direction);hit.signed=r<boundary-1e-7?-hit.distance:hit.distance;}else hit.signed=-hit.distance;}return hit;}
 function push(i){const k=i*3;for(let pass=0;pass<8;pass++){measure(positions[k],positions[k+1],positions[k+2]);if(hit.signed>=0&&hit.distance>=clearance-1e-7)break;const amount=Math.min(.015,clearance-hit.signed+.00002);if(radialCentre){direction.set(positions[k]-radialCentre[0],Math.max(0,positions[k+1]-.92)*4,positions[k+2]-radialCentre[2]).normalize();positions[k]+=direction.x*amount;positions[k+1]+=direction.y*amount;positions[k+2]+=direction.z*amount;}else{positions[k]+=hit.nx*amount;positions[k+1]+=hit.ny*amount;positions[k+2]+=hit.nz*amount;}changed[i]=1;}}
 // Deep initial intrusions follow one coherent cranial radial field. A nearest
 // face normal alone can send neighbouring roots towards different eyelids or
 // cheek folds, destroying the original strand flow.
 if(radialCentre){const origin=new T.Vector3(...radialCentre),direction=new T.Vector3();for(let i=0;i<count;i++){const k=i*3;origin.set(radialCentre[0],positions[k+1],radialCentre[2]);direction.set(positions[k],positions[k+1],positions[k+2]).sub(origin);const r=direction.length();if(r<1e-7)continue;direction.multiplyScalar(1/r);const skinRadius=collider.radiusFrom(origin,direction),target=skinRadius+clearance*1.7;if(Number.isFinite(target)&&r<target){direction.multiplyScalar(target).add(origin);positions[k]=direction.x;positions[k+1]=direction.y;positions[k+2]=direction.z;changed[i]=1;}}}
 for(let i=0;i<count;i++)push(i);
 // Interior samples prevent a large triangle crossing a curved forehead while
 // all three corners happen to be outside it.
 const samples=[[1/3,1/3,1/3],[.5,.5,0],[0,.5,.5],[.5,0,.5]];
 for(let pass=0;pass<5;pass++){sum.fill(0);weights.fill(0);let bad=0;for(let k=0;k<indices.length;k+=3){const ids=[indices[k],indices[k+1],indices[k+2]];for(const w of samples){let x=0,y=0,z=0;for(let j=0;j<3;j++){const q=ids[j]*3;x+=positions[q]*w[j];y+=positions[q+1]*w[j];z+=positions[q+2]*w[j];}measure(x,y,z);totalSamples++;if(hit.signed>=0&&hit.distance>=clearance*.84)continue;bad++;const amount=Math.min(.015,clearance-hit.signed+.00002);if(radialCentre){direction.set(x-radialCentre[0],Math.max(0,y-.92)*4,z-radialCentre[2]).normalize();hit.nx=direction.x;hit.ny=direction.y;hit.nz=direction.z;}for(const id of ids){sum[id*3]+=hit.nx*amount;sum[id*3+1]+=hit.ny*amount;sum[id*3+2]+=hit.nz*amount;weights[id]++;}}}if(!bad)break;for(let i=0;i<count;i++)if(weights[i]){const k=i*3;for(let j=0;j<3;j++)positions[k+j]+=sum[k+j]/weights[i];changed[i]=1;push(i);}}
 const distances=new Float32Array(count);let min=Infinity,maxCorrection=0,corrected=0;for(let i=0;i<count;i++){const k=i*3;measure(positions[k],positions[k+1],positions[k+2]);distances[i]=hit.signed<0?-hit.distance:hit.distance;min=Math.min(min,distances[i]);maxCorrection=Math.max(maxCorrection,Math.hypot(positions[k]-source[k],positions[k+1]-source[k+1],positions[k+2]-source[k+2]));corrected+=changed[i];}
 return{distances,metrics:{vertices:count,correctedVertices:corrected,maximumCorrectionCanonical:maxCorrection,minimumVertexClearanceCanonical:min,faceInteriorSamples:totalSamples,requestedClearanceCanonical:clearance}};
}

function makeLod(positions,indices,grid){
 if(!grid)return{positions:positions.slice(),indices:Array.from(indices)};const cells=new Map(),map=new Uint32Array(positions.length/3),sums=[],counts=[];
 for(let i=0;i<map.length;i++){const k=i*3,key=[positions[k],positions[k+1],positions[k+2]].map(x=>Math.round(x/grid)).join('/');let id=cells.get(key);if(id===undefined){id=counts.length;cells.set(key,id);counts.push(0);sums.push(0,0,0);}map[i]=id;counts[id]++;for(let j=0;j<3;j++)sums[id*3+j]+=positions[k+j];}
 const p=new Float32Array(sums.length);for(let i=0;i<counts.length;i++)for(let k=0;k<3;k++)p[i*3+k]=sums[i*3+k]/counts[i];const ix=[],seen=new Set();for(let i=0;i<indices.length;i+=3){const a=map[indices[i]],b=map[indices[i+1]],c=map[indices[i+2]];if(a===b||b===c||c===a)continue;const key=[a,b,c].sort((x,y)=>x-y).join('/');if(seen.has(key))continue;seen.add(key);ix.push(a,b,c);}return{positions:p,indices:ix};
}

function refineLongSheets(positions,indices,maximum=.014){
 const p=Array.from(positions),ix=[];let splits=0;const memo=new Map();
 function midpoint(a,b){const key=a<b?a+'/'+b:b+'/'+a;if(memo.has(key))return memo.get(key);const id=p.length/3;for(let j=0;j<3;j++)p.push((p[a*3+j]+p[b*3+j])*.5);memo.set(key,id);return id;}
 function visit(a,b,c,depth){const ids=[a,b,c],lengths=ids.map((id,k)=>{const next=ids[(k+1)%3];return Math.hypot(...[0,1,2].map(j=>p[id*3+j]-p[next*3+j]));}),long=Math.max(...lengths),j=lengths.indexOf(long);if(long<=maximum||depth>=6){ix.push(a,b,c);return;}const u=ids[j],v=ids[(j+1)%3],w=ids[(j+2)%3],m=midpoint(u,v);splits++;visit(u,m,w,depth+1);visit(m,v,w,depth+1);}
 for(let k=0;k<indices.length;k+=3)visit(indices[k],indices[k+1],indices[k+2],0);return{positions:new Float32Array(p),indices:ix,splits};
}

// Every animated triangle stays within its smallest measured rest separation.
// A point on a deformed triangle is a convex combination of its corners, so
// clamping all three corner displacements bounds the whole triangle surface.
function surfaceBudgets(T,positions,indices,collider,reserve=.0008){
 const budgets=new Float32Array(positions.length/3);budgets.fill(.013);const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),hit={};let min=Infinity,intersections=0;
 for(let k=0;k<indices.length;k+=3){a.fromArray(positions,indices[k]*3);b.fromArray(positions,indices[k+1]*3);c.fromArray(positions,indices[k+2]*3);collider.triangleDistance(a,b,c,hit);min=Math.min(min,hit.distance);if(hit.distance<1e-7)intersections++;const limit=Math.max(0,Math.min(.013,(hit.distance-reserve)*.65));for(let j=0;j<3;j++)budgets[indices[k+j]]=Math.min(budgets[indices[k+j]],limit);}
 return{budgets,metrics:{triangleSamples:indices.length/3,minimumTriangleClearanceCanonical:min,restIntersectingTriangles:intersections,windReserveCanonical:reserve,windLimit:'65% of exact incident triangle separation after the reserve; per-corner displacement clamp'}};
}

// Generated sheets sometimes arrive with inconsistent index winding. Orient
// connected sheet faces coherently, then choose the outward side as a whole.
function orientSheets(T,positions,indices,centre){
 const edges=new Map(),adj=Array.from({length:indices.length/3},()=>[]),state=new Int8Array(indices.length/3);let flipped=0;
 for(let k=0;k<indices.length;k+=3)for(let j=0;j<3;j++){const a=indices[k+j],b=indices[k+(j+1)%3],key=a<b?a+'/'+b:b+'/'+a,edge={face:k/3,sign:a<b?1:-1};if(!edges.has(key))edges.set(key,[]);edges.get(key).push(edge);}
 for(const entries of edges.values())if(entries.length===2){const[a,b]=entries,same=a.sign===b.sign;adj[a.face].push([b.face,same]);adj[b.face].push([a.face,same]);}
 const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),n=new T.Vector3(),v=new T.Vector3(),o=new T.Vector3(...centre);let components=0;
 for(let seed=0;seed<state.length;seed++){if(state[seed])continue;state[seed]=1;const ids=[seed];for(let q=0;q<ids.length;q++){const face=ids[q];for(const[next,same]of adj[face])if(!state[next]){state[next]=same?-state[face]:state[face];ids.push(next);}}let direction=0;for(const face of ids){const k=face*3;a.fromArray(positions,indices[k]*3);b.fromArray(positions,indices[k+1]*3);c.fromArray(positions,indices[k+2]*3);n.crossVectors(b.clone().sub(a),c.clone().sub(a)).multiplyScalar(state[face]);v.copy(a).add(b).add(c).multiplyScalar(1/3).sub(o);direction+=n.dot(v);}const sign=direction<0?-1:1;for(const face of ids)if(state[face]*sign<0){const k=face*3,old=indices[k+1];indices[k+1]=indices[k+2];indices[k+2]=old;flipped++;}components++;}
 return{components,reorientedTriangles:flipped};
}

// A volumetric hair normal field is transferred to the very thin strand sheets,
// as card grooms commonly do. This avoids alternating dark facets where a sheet
// folds or has a near-zero width. Geometry and collision boundaries are intact.
function transferHairNormals(T,geometry,centre,strandIndexCount){
 const p=geometry.attributes.position,ix=geometry.index,n=geometry.attributes.normal,a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),cross=new T.Vector3(),out=new T.Vector3(),normal=new T.Vector3();
 function field(x,y,z){return out.set((x-centre[0])/.12,(y-.830)/.14*(y>.84?1.35:.24),(z-centre[2])/.13).normalize();}
 let flipped=0;for(let k=0;k<strandIndexCount;k+=3){a.fromBufferAttribute(p,ix.getX(k));b.fromBufferAttribute(p,ix.getX(k+1));c.fromBufferAttribute(p,ix.getX(k+2));cross.crossVectors(b.clone().sub(a),c.clone().sub(a));field((a.x+b.x+c.x)/3,(a.y+b.y+c.y)/3,(a.z+b.z+c.z)/3);if(cross.dot(out)<0){const q=ix.getX(k+1);ix.setX(k+1,ix.getX(k+2));ix.setX(k+2,q);flipped++;}}
 geometry.computeVertexNormals();const strandVertices=new Set();for(let k=0;k<strandIndexCount;k++)strandVertices.add(ix.getX(k));for(const i of strandVertices){field(p.getX(i),p.getY(i),p.getZ(i));normal.fromBufferAttribute(n,i);if(normal.dot(out)<0)normal.negate();normal.multiplyScalar(.18).addScaledVector(out,.82).normalize();n.setXYZ(i,normal.x,normal.y,normal.z);}
 // Ensure the final transferred normals and triangle winding agree. Otherwise
 // DoubleSide would invert an already outward normal on a back-facing sliver.
 let agreementCorrections=0;for(let k=0;k<strandIndexCount;k+=3){const ia=ix.getX(k),ib=ix.getX(k+1),ic=ix.getX(k+2);a.fromBufferAttribute(p,ia);b.fromBufferAttribute(p,ib);c.fromBufferAttribute(p,ic);cross.crossVectors(b.sub(a),c.sub(a));out.fromBufferAttribute(n,ia).add(normal.fromBufferAttribute(n,ib)).add(normal.fromBufferAttribute(n,ic));if(cross.dot(out)<0){ix.setX(k+1,ic);ix.setX(k+2,ib);agreementCorrections++;}}
 return{outwardFaceCorrections:flipped,normalWindingCorrections:agreementCorrections,transferredVertices:strandVertices.size,method:'smooth groom volume normals with 18% sheet detail; final face winding aligned to authored normals'};
}

function makeRootCap(T,head,collider,clearance){
 const source=head.geometry,c=source.attributes.hinakoCanonical,g=new T.BufferGeometry();g.setAttribute('position',c.clone());g.setIndex(source.index.clone());g.computeVertexNormals();const normal=g.attributes.normal,positions=[],indices=[],memo=new Map();
 function vertex(i){return{p:[c.getX(i),c.getY(i),c.getZ(i)],n:[normal.getX(i),normal.getY(i),normal.getZ(i)]};}
 function field(v){const [x,y,z]=v.p,a=Math.abs(Math.atan2(x,z+.025)),hairline=.858-.010*smooth(.60,1.6,a)-.091*smooth(1.82,2.65,a);return y-hairline;}
 function mix(a,b,t){return{p:a.p.map((v,k)=>v+(b.p[k]-v)*t),n:a.n.map((v,k)=>v+(b.n[k]-v)*t)};}
 function add(v){const length=Math.hypot(...v.n)||1,p=v.p.map((x,k)=>x+v.n[k]/length*clearance),key=p.map(x=>Math.round(x*1e7)).join('/');let id=memo.get(key);if(id===undefined){id=positions.length/3;memo.set(key,id);positions.push(...p);}return id;}
 for(let k=0;k<source.index.count;k+=3){const tri=[0,1,2].map(j=>vertex(source.index.getX(k+j))),poly=[];for(let j=0;j<3;j++){const a=tri[j],b=tri[(j+1)%3],fa=field(a),fb=field(b),ia=fa>=0,ib=fb>=0;if(ia)poly.push(a);if(ia!==ib)poly.push(mix(a,b,fa/(fa-fb)));}if(poly.length<3)continue;const ids=poly.map(add);for(let j=1;j<ids.length-1;j++)indices.push(ids[0],ids[j],ids[j+1]);}
 g.dispose();const p=new Float32Array(positions),fit=fitRestSurface(T,p,indices,collider,clearance);return{positions:p,indices,distances:fit.distances,metrics:fit.metrics};
}

// Conservative lower bound in canonical coordinates for the finished areas.
// Confirmed on both LODs by the full triangle-to-triangle clearance audit.
const finishClearance=.001;

/* V12 finishing pass for the prepared, canonical bob. The cap remains the
 * fitted root surface. Raising its upper volume fills the see-through crown
 * while preserving the overlying flyaways and the original hairline fit. */
function liftCrown(T,g){
 const normal=new T.Vector3(),flow=new T.Vector3();
 const p=g.attributes.hinakoCanonical,f=g.attributes.hinakoHairData;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i),w=smooth(.875,.941,y),rear=1-smooth(-.010,.055,z);
  // Break up the straight front rim along the part and the temple sweep.
  const front=smooth(.040,.085,z)*(1-smooth(.858,.893,y));
  const part=Math.exp(-Math.pow((x-.030)/.014,2));
  const offset=front*(.001+.005*part+.0024*Math.sin(x*254)+.0016*Math.cos(x*417))*smooth(-.026,.02,x);
  const lift=w*w*(.26+.74*rear);
  const back=w*(1-smooth(-.035,-.006,z)),crest=back*(.0038+.002*smooth(0,.05,x));
  p.setXYZ(i,x*(1+.23*lift+.044*back),y+.0140*lift+offset+crest,z+(z+.025)*.14*lift-.17*offset-.008*back);
  normal.set(p.getX(i)/.12,(p.getY(i)-.830)/.14*(p.getY(i)>.84?1.35:.24),(p.getZ(i)+.025)/.13).normalize();
  g.attributes.normal.setXYZ(i,normal.x,normal.y,normal.z);
  if(lift||offset)g.attributes.hinakoHairRestClearance.setX(i,finishClearance);
  flow.set(p.getX(i)*.10,-1,(p.getZ(i)+.025)*.38);
  flow.addScaledVector(normal,-flow.dot(normal)).normalize();
  f.setXYZW(i,.94+.05*w,flow.x,flow.y,flow.z);
 }
}

// Fine overlapping tapered locks soften the sharp edge of the generated
// fringe. Authoring guides are in millimetres in the same canonical frame as
// the skull. The new ribbons share the fringe material, draw and wind path.
function featherFringe(T,g,lod){
 const guides=[
  // root x, tip x/y, arch, half width, lift
  [-30,-63,800,-3,.36,1],[-29,-60,807,0,.85,1],[-25,-55,815,3,1.40,2],
  [-21,-49,818,3,.75,1],[-19,-45,821,4,.39,3],[-15,-41,819,6,.48,2],
  [-12,-32,818,6,1.27,3],[-9,-31,824,7,.36,2],[-7,-24,819,8,.63,2],
  [-4,-21,823,7,.33,3],[-2,-15,822,7,.36,3],[0,-12,822,8,.25,4],
  [2,-10,817,8,1.07,3],[4,-8,815,7,.33,3],[5,-4,820,7,.24,2],
  [8,2,819,6,.50,3],[11,6,817,6,.66,3],[13,11,824,6,.35,2],
  [15,15,819,6,1.6,2],[17,18,825,4,.59,3],[18,19,827,4,.44,2],
  [20,22,820,3,.53,2],[24,44,825,-4,1.66,1],[26,50,813,-4,.68,1],
  [29,56,809,-5,.34,1],[33,61,801,-3,.74,1]
 ];
 // Minor sister strands stay within the lock, breaking up uniform tips.
 const guideCount=guides.length;
 guides.push(...guides.filter((_,i)=>i%2===0).map(([a,b,h,bow],i)=>[a-1.3,b+1.4,h+1.1*Math.sin(i),bow+.22,.25,2.1]));
 const near=lod==='high',steps=near?13:8;
 const profile=[[790,117],[810,120],[828,120],[840,119],[855,115.5],[870,109.5],[885,101],[900,89],[910,78]];
 function point(t,guide){
  const [a,b,h,arc,,lift]=guide,y=901+(h-901)*t,x=a+(b-a)*t+6.75*t*t*(1-t)*arc;
  const k=profile.findIndex(row=>row[0]>=y),[p,z0]=profile[k-1],[q,z1]=profile[k];
  const r=89-8*smooth(870,901,y),sag=(122-14*smooth(870,901,y))*(1-Math.sqrt(1-(x/r)**2));
  const z=z0+(z1-z0)*(y-p)/(q-p)-sag+lift+smooth(.68,1,t)*1.8;
  return new T.Vector3(x,y,z).multiplyScalar(.001);
 }
 const base=g.attributes.hinakoCanonical.count,indices=Array.from(g.index.array);
 const values={position:[],hinakoCanonical:[],normal:[],uv:[],hinakoHairData:[],hinakoHairRootWeight:[],hinakoHairTipWeight:[],hinakoHairRestClearance:[],hinakoHairCollisionBudget:[]};
 for(const [i,guide] of guides.entries()){
  if(!near&&(i%2||i>=guideCount))continue;
  const start=base+values.position.length/3;
  for(let k=0;k<=steps;k++){
   const t=k/steps,v=point(t,guide),next=point(Math.min(1,t+.002),guide),prev=point(Math.max(0,t-.002),guide);
   const tangent=next.sub(prev).normalize(),outward=new T.Vector3(v.x*1.6,Math.max(.002,v.y-.822)*1.25,v.z+.018).normalize();
   const width=new T.Vector3().crossVectors(outward,tangent).normalize(),normal=new T.Vector3().crossVectors(tangent,width).normalize();
   const span=.001*guide[4]*(near?1:1.38)*(.055+.945*(1-smooth(.56,1,t)))*(.085+.915*smooth(.0,.24,t));
   const weight=.46*smooth(.06,1,t);
   for(const side of [-1,1]){
    const p=v.clone().addScaledVector(width,span*side);
    values.hinakoCanonical.push(...p.toArray());values.position.push(...p.toArray());
    values.normal.push(...normal.clone().addScaledVector(width,side*.09).normalize().toArray());
    values.hinakoHairData.push(1+t*(-.06+.32*Math.sin(i*1.71)),...tangent.toArray());
    values.hinakoHairTipWeight.push(weight);values.hinakoHairRootWeight.push(1-weight);
    values.hinakoHairCollisionBudget.push(.00125*weight);values.hinakoHairRestClearance.push(finishClearance);
    values.uv.push(.5+Math.atan2(p.x,p.z+.025)/(2*Math.PI)+.018*Math.sin((p.y-.80)*7),(p.y-.710)/.250);
   }
   if(k>0){const b=start+k*2;indices.push(b-2,b,b-1,b,b+1,b-1);}
  }
 }
 // The temple underlayer fans into soft points above the ears. Overlapping
 // locks close gaps between the original sheets without covering the eyes.
 for(const side of [-1,1]){
  const count=near?40:22,rows=near?9:6;
  for(let i=0;i<count;i++){
   const s=i/(count-1),centre=.204+s*1.50,seed=Math.sin(i*13.4+side);
   const temple=smooth(.208,.86,centre),ear=smooth(.91,1.44,centre);
   const end=.850-.072*temple+.026*ear+.003*seed-.003*Math.cos(2.75*i)-.010*Math.exp(-Math.pow((centre-.61)/.14,2))+(side>0?.016:.002)*(1-smooth(.26,.62,centre));
   const start=base+values.position.length/3;
   for(let k=0;k<=rows;k++){
    const t=k/rows,top=.871+.005*Math.sin(i*2.32+side);
    const y=top+(end-top)*t;
    const curve=centre+(.088+.021*seed)*t*t-.087*(1-t);
    const half=1.58/(count-1)*(1-.97*smooth(.61,1,t))*(.035+.965*smooth(0,.30,t));
    for(const edge of [-1,1]){
     const ang=curve+edge*half,sin=Math.sin(ang),cos=Math.cos(ang);
     const tuck=(.0036*(1-smooth(.38,.82,ang))+.00046)*(1-smooth(0,.47,t));
     const r=1/Math.hypot(sin/.095,cos/.143)-tuck+.012*smooth(1.09,1.45,ang)-.007*smooth(.832,.878,y)+.00068*seed+.0010;
     const x=side*sin*r,z=cos*r-.025;
     const n=new T.Vector3(x/.12,(y-.83)/.14*(.24+1.11*smooth(.823,.85,y)),(z+.025)/.13).normalize();
     const tangent=new T.Vector3(x*.10+t*side*cos*.13,-1,(z+.025)*.38-t*sin*.13);
     tangent.addScaledVector(n,-tangent.dot(n)).normalize();
     values.hinakoCanonical.push(x,y,z);values.position.push(x,y,z);
     values.normal.push(...n.toArray());values.hinakoHairData.push(1+t*(-.09+.13*seed),...tangent.toArray());
     const weight=.21*smooth(.20,1,t);
     values.hinakoHairTipWeight.push(weight);values.hinakoHairRootWeight.push(1-weight);
     values.hinakoHairCollisionBudget.push(.0015*weight);values.hinakoHairRestClearance.push(finishClearance);
     values.uv.push(.5+side*ang/(2*Math.PI)+.018*Math.sin((y-.80)*7),(y-.710)/.250);
    }
    if(k>0){
     const b=start+k*2;
     if(side>0)indices.push(b-2,b,b-1,b,b+1,b-1);
     else indices.push(b-2,b-1,b,b,b-1,b+1);
    }
   }
  }
 }
 for(const [name,data]of Object.entries(values)){
  const original=g.attributes[name],joined=new Float32Array(original.array.length+data.length);
  joined.set(original.array);joined.set(data,original.array.length);g.setAttribute(name,new T.BufferAttribute(joined,original.itemSize));
 }
 g.setIndex(indices);
}

// Restrain just the hair caught by the clasp. Wind in loose locks on either
// side is unchanged. The falloff is identical across module seams and LODs.
function holdTemple(g){
 const a=g.attributes,p=a.hinakoCanonical;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
  if(x<.041||z<-.005||y<.801||y>.89)continue;
  const d=(Math.atan2(x,z+.025)-.876)*.110,h=y-.845;
  const u=d*.882+h*.472,v=-d*.472+h*.882;
  const weight=smooth(.008,.023,Math.hypot(Math.max(0,Math.abs(u)-.019),v));
  if(weight>=1)continue;
  const tip=weight*a.hinakoHairTipWeight.getX(i);
  const shade=.83+.17*weight;
  a.hinakoHairData.setX(i,a.hinakoHairData.getX(i)*shade);
  a.hinakoHairTipWeight.setX(i,tip);a.hinakoHairRootWeight.setX(i,1-tip);
  a.hinakoHairCollisionBudget.setX(i,a.hinakoHairCollisionBudget.getX(i)*weight);
 }
}

// Rigid, open-centred enamel clasp. Sweep the bevel around a tapered oval
// and bend it around the temple. The lining and edge share one draw call.
function makeTempleClip(T,head,toMesh){
 const positions=[],colours=[],indices=[],steps=32;
 // interpolation toward the inner profile, section height, edge tint
 const rings=[[0,0,.78],[.07,.45,.96],[.18,.64,1],[.80,.64,1],[.94,.47,.96],[1,.06,.80],[1,-.47,.61],[.89,-.72,.56],[.11,-.72,.55],[0,-.46,.67]];
 for(let j=0;j<rings.length;j++){
  const [mix,height,tint]=rings[j];
  for(let i=0;i<steps;i++){
   const t=i*Math.PI*2/steps,c=Math.cos(t),s=Math.sin(t);
   const u=(17.3*c*(1-mix)+(2.4+11.8*c)*mix)*.001;
   const v=(4.40*(1-.39*c)*(1-mix)+1.86*(1-.42*c)*mix)*s*.001;
   const angle=.876+(.882*u-.472*v)/.110,y=.845+.472*u+.882*v;
   const r=.1140+.0010*(1-(u/.0173)**2)+.001*height;
   positions.push(Math.sin(angle)*r,y,Math.cos(angle)*r-.025);
   colours.push(tint,tint*(.94+.034*tint),tint*(.82+.10*tint));
   const a=j*steps+i,b=j*steps+(i+1)%steps,c0=((j+1)%rings.length)*steps;
   indices.push(a,b,c0+i,c0+i,b,c0+(i+1)%steps);
  }
 }
 const g=new T.BufferGeometry(),p=new T.Float32BufferAttribute(positions,3);
 g.setAttribute('hinakoCanonical',p.clone());g.setAttribute('position',p);g.setIndex(indices);
 g.setAttribute('color',new T.Float32BufferAttribute(colours,3));g.computeVertexNormals();g.applyMatrix4(toMesh);
 const joint=head.skeleton.bones.findIndex(b=>/head$/i.test(b.name)),ids=new Uint16Array(p.count*4),weights=new Float32Array(p.count*4);
 for(let i=0;i<p.count;i++){ids[i*4]=joint;weights[i*4]=1;}
 g.setAttribute('skinIndex',new T.BufferAttribute(ids,4));g.setAttribute('skinWeight',new T.BufferAttribute(weights,4));
 const material=new T.MeshStandardMaterial({color:0xfff4df,metalness:.04,roughness:.28,vertexColors:true});
 material.name='阳菜子 · 象牙白珐琅';const mesh=new T.SkinnedMesh(g,material);
 mesh.name='阳菜子 · 镂空发夹';mesh.position.copy(head.position);mesh.quaternion.copy(head.quaternion);mesh.scale.copy(head.scale);
 mesh.bindMode=head.bindMode;mesh.castShadow=false;mesh.receiveShadow=true;mesh.frustumCulled=false;
 head.parent.add(mesh);mesh.bind(head.skeleton,head.bindMatrix.clone());
 Object.assign(mesh.userData,{hinakoHairModule:'clip',hinakoHairClip:true,hinakoHairRootsPinned:true});
 return mesh;
}

function buildPrepared(T,options,asset,sourceRoot){
 const heads=options.meshes||[],toMesh=options.canonicalToMesh||new T.Matrix4(),normalMatrix=new T.Matrix3().getNormalMatrix(toMesh),direction=new T.Matrix3().setFromMatrix4(toMesh),meshes=[],geometries=[],materials=[],levels=[],states=new Map(),point=new T.Vector3(),normal=new T.Vector3(),flow=new T.Vector3();
 const metadata=asset.userData?.hinakoPreparedWig||sourceRoot.userData?.hinakoPreparedWig,report={...JSON.parse(JSON.stringify(metadata.metrics)),preprocessed:true,runtimeCollisionQueries:0};
 const aliases={_hinako_canonical:'hinakoCanonical',_hinako_hair_root:'hinakoHairRootWeight',_hinako_hair_tip:'hinakoHairTipWeight',_hinako_hair_budget:'hinakoHairCollisionBudget',_hinako_hair_clearance:'hinakoHairRestClearance',_hinako_hair_data:'hinakoHairData'};
 const sourceParts=[];sourceRoot.traverse(m=>{if(m.isMesh&&m.userData.hinakoHairModule)sourceParts.push(m);});
 const minimumScale=Math.min(point.set(1,0,0).applyMatrix3(direction).length(),point.set(0,1,0).applyMatrix3(direction).length(),point.set(0,0,1).applyMatrix3(direction).length());
 for(const head of heads){const lod=head.userData.hinakoHeadLod||'high',material=window.createHinakoIndependentHairMaterial(T,{lod}),headIndex=head.skeleton.bones.findIndex(b=>/head$/i.test(b.name)),level={lod,skin:head,modules:[]};if(headIndex<0)throw new Error('Prepared hair requires the Head joint.');materials.push(material);
  for(const source of sourceParts.filter(m=>m.userData.hinakoHeadLod===lod)){
   const g=source.geometry.clone();for(const [from,to]of Object.entries(aliases))if(g.attributes[from]){g.setAttribute(to,g.attributes[from]);g.deleteAttribute(from);}
   const part=source.userData.hinakoHairModule;
   if(!g.attributes.hinakoCanonical)g.setAttribute('hinakoCanonical',g.attributes.position.clone());
   if(part==='roots')liftCrown(T,g);
   if(part==='fringe')featherFringe(T,g,lod);
   if(part==='fringe'||part==='side-right')holdTemple(g);
   const c=g.attributes.hinakoCanonical,p=g.attributes.position,n=g.attributes.normal,f=g.attributes.hinakoHairData,budget=g.attributes.hinakoHairCollisionBudget,skinI=new Uint16Array(p.count*4),skinW=new Float32Array(p.count*4);
   if(!f||!budget||!g.attributes.hinakoHairTipWeight)throw new Error('Prepared wig lost its strand weights or clearance bounds.');
   for(let i=0;i<p.count;i++){point.fromBufferAttribute(c,i).applyMatrix4(toMesh);p.setXYZ(i,point.x,point.y,point.z);normal.fromBufferAttribute(n,i).applyMatrix3(normalMatrix).normalize();n.setXYZ(i,normal.x,normal.y,normal.z);flow.set(f.getY(i),f.getZ(i),f.getW(i)).applyMatrix3(direction).normalize();f.setY(i,flow.x);f.setZ(i,flow.y);f.setW(i,flow.z);budget.setX(i,budget.getX(i)*minimumScale);skinI[i*4]=headIndex;skinW[i*4]=1;}
   g.setAttribute('skinIndex',new T.BufferAttribute(skinI,4));g.setAttribute('skinWeight',new T.BufferAttribute(skinW,4));g.computeBoundingBox();g.computeBoundingSphere();const m=new T.SkinnedMesh(g,material);m.name='阳菜子 · '+source.userData.hinakoHairModule+' · '+lod;m.position.copy(head.position);m.quaternion.copy(head.quaternion);m.scale.copy(head.scale);m.bindMode=head.bindMode;m.castShadow=m.receiveShadow=true;m.frustumCulled=false;head.parent.add(m);m.bind(head.skeleton,head.bindMatrix.clone());Object.assign(m.userData,{hinakoHeadLod:lod,hinakoMeshyHead:true,hinakoHairModule:source.userData.hinakoHairModule,hinakoHairMaterial:true,hinakoHairRootsPinned:true,hinakoIndependentWig:true});meshes.push(m);geometries.push(g);level.modules.push(m);
  }
  head.userData.hinakoSkinOnly=true;head.userData.hinakoHairMaterial=false;level.hairTriangles=level.modules.reduce((s,m)=>s+m.geometry.index.count/3,0);level.skinTriangles=head.geometry.index.count/3;levels.push(level);
 }
 if(levels.some(l=>l.modules.length!==5))throw new Error('Prepared wig must contain a root cap and four strand modules at each head LOD.');
 const clip=makeTempleClip(T,heads[0],toMesh);
 materials.push(clip.material);geometries.push(clip.geometry);
 report.clasp={material:clip.material.name,triangles:clip.geometry.index.count/3,sharedBetweenLevels:true};
 report.finishedLevels=levels.map(level=>({lod:level.lod,hairTriangles:level.hairTriangles,totalWithClasp:level.hairTriangles+report.clasp.triangles}));
 report.addedDrawCalls=Math.max(...levels.map(l=>l.modules.length))+1;
 let active='high';
 function setDetail(lod){
  active=lod;
  for(const level of levels)for(const mesh of level.modules)mesh.visible=level.lod===active&&(states.get(mesh.userData.hinakoHairModule)??true);
  clip.visible=(states.get('side-right')??true)&&(states.get('clip')??true);
  return active;
 }
 function setModuleVisible(name,visible){states.set(name,!!visible);setDetail(active);return name==='clip'?1:meshes.filter(m=>m.userData.hinakoHairModule===name).length;}
 setDetail('high');
 return{meshes,clip,materials,geometries,levels,metrics:report,setDetail,setModuleVisible,dispose(){clip.removeFromParent();for(const m of meshes)m.removeFromParent();for(const g of geometries)g.dispose();for(const m of materials)m.dispose();}};
}

window.buildHinakoHairModules=function(T,options={}){
 const asset=options.hairAsset,sourceRoot=asset?.scene||asset;if(!sourceRoot)return null;
 if(asset.userData?.hinakoPreparedWig||sourceRoot.userData?.hinakoPreparedWig)return buildPrepared(T,options,asset,sourceRoot);
 const heads=options.meshes||[],high=heads.find(m=>m.userData.hinakoHeadLod!=='low')||heads[0];if(!high)throw new Error('Independent hair needs the separate bald head.');
 const fit=options.hairFit||asset?.userData?.hinakoFit||{},V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),toMesh=options.canonicalToMesh||new T.Matrix4(),direction=new T.Matrix3().setFromMatrix4(toMesh),normalMatrix=new T.Matrix3().getNormalMatrix(toMesh),allMeshes=[],materials=[],geometries=[],levels=[],states=new Map();
 const colliders=new Map(heads.map(head=>[head,createHeadCollider(T,[head])])),collider=colliders.get(high),clearance=fit.clearance??.0035,report={version:10,method:'independent Meshy wig and bald head; exact triangle rest clearance with cached wind limits',faceAtlasUsedByHair:false,independentSourceAsset:true,syntheticScalp:false,levels:[],addedDrawCalls:0,modules:[],colliderTriangles:collider.triangles,clearanceCanonical:clearance};
 sourceRoot.updateWorldMatrix(true,true);const sources=[];sourceRoot.traverse(m=>{if(m.isMesh&&m.geometry?.attributes.position)sources.push(m);});if(!sources.length)throw new Error('The independent wig GLB contains no geometry.');
 const sourceInverse=sourceRoot.matrixWorld.clone().invert(),sourceBounds=new T.Box3(),point=V();for(const mesh of sources){const map=sourceInverse.clone().multiply(mesh.matrixWorld),p=mesh.geometry.attributes.position;for(let i=0;i<p.count;i++)sourceBounds.expandByPoint(point.fromBufferAttribute(p,i).applyMatrix4(map));}
 const centre=sourceBounds.getCenter(V()),size=sourceBounds.getSize(V()),scale=fit.scale??((fit.targetWidth??.245)/size.x),s=Array.isArray(scale)?V(...scale):V(scale,scale,scale),rotation=new T.Quaternion().setFromEuler(new T.Euler(...(fit.rotation||[0,0,0]))),position=V(...(fit.position||[-centre.x*s.x,(fit.targetTop??.959)-sourceBounds.max.y*s.y,-.026-centre.z*s.z])),sourceFit=fit.matrix?new T.Matrix4().fromArray(fit.matrix):new T.Matrix4().compose(position,rotation,s);
 report.fit={matrix:sourceFit.toArray(),sourceBounds:{min:sourceBounds.min.toArray(),max:sourceBounds.max.toArray()}};const p0=[],i0=[];for(const mesh of sources){const map=sourceFit.clone().multiply(sourceInverse).multiply(mesh.matrixWorld),g=mesh.geometry,p=g.attributes.position,base=p0.length/3;for(let i=0;i<p.count;i++){point.fromBufferAttribute(p,i).applyMatrix4(map);p0.push(point.x,point.y,point.z);}const n=g.index?.count||p.count;for(let i=0;i<n;i++)i0.push(base+(g.index?g.index.getX(i):i));}
 const welded=makeLod(new Float32Array(p0),i0,.000002),headIndex=high.skeleton.bones.findIndex(b=>/head$/i.test(b.name));if(headIndex<0)throw new Error('The wig must bind to the production Head bone.');const meshScale=Math.min(V(1,0,0).applyMatrix3(direction).length(),V(0,1,0).applyMatrix3(direction).length(),V(0,0,1).applyMatrix3(direction).length());
 function attach(g,material,source,name,lod){const m=new T.SkinnedMesh(g,material);m.name='阳菜子 · '+name+' · '+lod;m.position.copy(source.position);m.quaternion.copy(source.quaternion);m.scale.copy(source.scale);m.bindMode=source.bindMode;m.frustumCulled=false;m.castShadow=m.receiveShadow=true;source.parent.add(m);m.bind(source.skeleton,source.bindMatrix.clone());Object.assign(m.userData,{hinakoHeadLod:lod,hinakoMeshyHead:true,hinakoHairModule:name,hinakoHairMaterial:true,hinakoHairRootsPinned:true,hinakoIndependentWig:true});allMeshes.push(m);geometries.push(g);return m;}
 for(const source of heads){
  const collider=colliders.get(source),lod=source.userData.hinakoHeadLod||'high',initial=makeLod(welded.positions,welded.indices,lod==='low'?(fit.lowGrid??.0055):0),data=refineLongSheets(initial.positions,initial.indices,lod==='low'?.019:.014),scalpCentre=fit.scalpCentre||[0,.837,-.025],collision=fitRestSurface(T,data.positions,data.indices,collider,clearance,scalpCentre),strandIndexCount=data.indices.length,cap=makeRootCap(T,source,collider,fit.rootCapClearance??.0017),base=data.positions.length/3;
  collision.metrics.conformingSubdivisions=data.splits;
  const winding=orientSheets(T,data.positions,data.indices,scalpCentre),surface=surfaceBudgets(T,data.positions,data.indices,collider,fit.windReserve??.0008);Object.assign(collision.metrics,surface.metrics,{winding});const capSurface=surfaceBudgets(T,cap.positions,cap.indices,collider,0);Object.assign(cap.metrics,capSurface.metrics);
  const combined=new Float32Array(data.positions.length+cap.positions.length);combined.set(data.positions);combined.set(cap.positions,data.positions.length);data.positions=combined;data.indices.push(...cap.indices.map(i=>i+base));const distances=new Float32Array(collision.distances.length+cap.distances.length);distances.set(collision.distances);distances.set(cap.distances,collision.distances.length);collision.distances=distances;collision.metrics.rootCap=cap.metrics;
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(data.positions,3));g.setIndex(data.indices);g.computeVertexNormals();collision.metrics.normalTransfer=transferHairNormals(T,g,scalpCentre,strandIndexCount);data.indices=Array.from(g.index.array);const normals=g.attributes.normal,parts={fringe:[],'side-left':[],'side-right':[],rear:[],roots:[]},crest=collider.bounds.max[1],rootStart=fit.rootStart??crest-.040,rootEnd=fit.rootEnd??crest-.012;
  for(let k=0;k<data.indices.length;k+=3){const ids=data.indices.slice(k,k+3);if(k>=strandIndexCount){parts.roots.push(...ids);continue;}const p=[0,0,0];for(const id of ids)for(let j=0;j<3;j++)p[j]+=data.positions[id*3+j]/3;const azimuth=Math.atan2(p[0]-scalpCentre[0],p[2]-scalpCentre[2]),front=p[2]>(fit.fringeZ??.025)&&p[1]>(fit.fringeBottom??.790)&&Math.abs(azimuth)<1.12;parts[front?'fringe':Math.abs(azimuth)>2.10?'rear':p[0]<scalpCentre[0]?'side-left':'side-right'].push(...ids);}
  const material=window.createHinakoIndependentHairMaterial(T,{lod});materials.push(material);const level={lod,skin:source,modules:[],sourceTriangles:data.indices.length/3,hairTriangles:data.indices.length/3,skinTriangles:source.geometry.index.count/3,collision:collision.metrics};
  for(const [name,indices]of Object.entries(parts)){if(!indices.length)continue;const compact=new Map(),ids=[],ix=[];for(const id of indices){if(!compact.has(id)){compact.set(id,ids.length);ids.push(id);}ix.push(compact.get(id));}
   const p=new Float32Array(ids.length*3),c=new Float32Array(ids.length*3),n=new Float32Array(ids.length*3),uv=new Float32Array(ids.length*2),skinI=new Uint16Array(ids.length*4),skinW=new Float32Array(ids.length*4),root=new Float32Array(ids.length),tip=new Float32Array(ids.length),budget=new Float32Array(ids.length),distance=new Float32Array(ids.length),fibre=new Float32Array(ids.length*4),normal=V(),flow=V();
   for(let i=0;i<ids.length;i++){const id=ids[i],k=id*3,x=data.positions[k],y=data.positions[k+1],z=data.positions[k+2],azimuth=Math.atan2(x-scalpCentre[0],z-scalpCentre[2]);c.set([x,y,z],i*3);point.set(x,y,z).applyMatrix4(toMesh);p.set(point.toArray(),i*3);normal.fromBufferAttribute(normals,id).applyMatrix3(normalMatrix).normalize();n.set(normal.toArray(),i*3);skinI[i*4]=headIndex;skinW[i*4]=1;const weight=name==='roots'?0:1-smooth(rootStart,rootEnd,y);tip[i]=weight;root[i]=1-weight;distance[i]=collision.distances[id];budget[i]=name==='roots'?0:surface.budgets[id]*meshScale;uv[i*2]=azimuth/(Math.PI*2)+.5+.018*Math.sin((y-.80)*7);uv[i*2+1]=(y-.710)/.250;flow.set((x-scalpCentre[0])*.10,-1,(z-scalpCentre[2])*.38).applyMatrix3(direction).normalize();flow.addScaledVector(normal,-flow.dot(normal));if(flow.lengthSq()<1e-7)flow.set(1,0,0).addScaledVector(normal,-normal.x);flow.normalize();fibre.set([1,flow.x,flow.y,flow.z],i*4);}
   const geometry=new T.BufferGeometry();for(const[key,value,itemSize]of[['position',p,3],['normal',n,3],['uv',uv,2],['hinakoCanonical',c,3],['skinIndex',skinI,4],['skinWeight',skinW,4],['hinakoHairRootWeight',root,1],['hinakoHairTipWeight',tip,1],['hinakoHairCollisionBudget',budget,1],['hinakoHairRestClearance',distance,1],['hinakoHairData',fibre,4]])geometry.setAttribute(key,new T.BufferAttribute(value,itemSize));geometry.setIndex(ix);geometry.computeBoundingBox();geometry.computeBoundingSphere();level.modules.push(attach(geometry,material,source,name,lod));
  }
  g.dispose();source.userData.hinakoSkinOnly=true;source.userData.hinakoHairMaterial=false;levels.push(level);report.levels.push({lod,sourceTriangles:level.sourceTriangles,hairTriangles:level.hairTriangles,skinTriangles:level.skinTriangles,collision:collision.metrics,modules:level.modules.map(m=>({name:m.userData.hinakoHairModule,vertices:m.geometry.attributes.position.count,triangles:m.geometry.index.count/3,faceAtlasUsed:false}))});
 }
 let active='high';function setDetail(lod){active=lod;for(const level of levels)for(const mesh of level.modules)mesh.visible=level.lod===active&&(states.get(mesh.userData.hinakoHairModule)??true);return active;}function setModuleVisible(name,visible){states.set(name,!!visible);setDetail(active);return allMeshes.filter(m=>m.userData.hinakoHairModule===name).length;}
 setDetail('high');report.addedDrawCalls=Math.max(...levels.map(l=>l.modules.length));report.modules=['fringe','side-left','side-right','rear','roots'];report.rootCap='Conforming independent hair root mesh offset from the actual skull, not a replacement scalp.';return{meshes:allMeshes,materials,geometries,levels,metrics:report,collider,setDetail,setModuleVisible,dispose(){for(const m of allMeshes)m.removeFromParent();for(const g of geometries)g.dispose();for(const m of materials)m.dispose();}};
};
window.HinakoHairModules={createHeadCollider,fitRestSurface,makeLod,surfaceBudgets,orientSheets};
})();
