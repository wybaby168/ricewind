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

/* V13 finishing pass for the prepared, canonical bob. The cap remains the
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
  const offset=front*(.007+.019*part+.0024*Math.sin(x*254)+.0016*Math.cos(x*417))*smooth(-.026,.02,x);
  const lift=w*w*(.26+.74*rear);
  const back=w*(1-smooth(-.035,-.006,z)),crest=back*(.0038+.002*smooth(0,.05,x));
  p.setXYZ(i,x*(1+.23*lift+.044*back),y+.0100*lift+offset+.37*crest,z+(z+.025)*.14*lift-.13*offset-.008*back);
  normal.set(p.getX(i)/.12,(p.getY(i)-.830)/.14*(p.getY(i)>.84?1.35:.24),(p.getZ(i)+.025)/.13).normalize();
  g.attributes.normal.setXYZ(i,normal.x,normal.y,normal.z);
  if(lift||offset)g.attributes.hinakoHairRestClearance.setX(i,finishClearance);
  flow.set(p.getX(i)*.10,-1,(p.getZ(i)+.025)*.38);
  flow.addScaledVector(normal,-flow.dot(normal)).normalize();
  f.setXYZW(i,.94+.05*w,flow.x,flow.y,flow.z);
 }
}

// The fitted Meshy bob supplies the silhouette dimensions and complete root
// surface. Recomb the old sheet faces into longitudinal strips on that volume.
// Distances below are canonical metres. The off-centre part runs front to back.
function groomProfile(T,parts){
 const b=new T.Box3();
 for(const part of parts)if(part.userData.hinakoHeadLod==='high'&&part.userData.hinakoHairModule!=='roots'){
  const bounds=part.userData.hinakoGuideBounds;
  if(bounds){
   b.expandByPoint(new T.Vector3().fromArray(bounds.min));
   b.expandByPoint(new T.Vector3().fromArray(bounds.max));
   continue;
  }
  const g=part.geometry;
  if(!g.boundingBox)g.computeBoundingBox();
  b.union(g.boundingBox);
 }
 return {width:(b.max.x-b.min.x)*.435,front:b.max.z+.0265,back:-b.min.z-.026,high:b.max.y,low:b.min.y};
}

// Blender paths are equal arc-length samples in the fitted scalp's frame.
// Expand each trunk into overlapping locks, then smaller offshoots. Bake
// order is also draw order within each module so the dense base goes first.
function addGuideLocks(T,part,near,guides,locks){
 const fringe=part==='fringe',n=guides.samples;
 const paths=guides[part].map(a=>{
  const frames=[];
  for(let k=0;k<n;k++){
   const p=new T.Vector3().fromArray(a,1+3*k).divideScalar(guides.scale);
   const up=new T.Vector3(p.x/.108,(p.y-.831)/.126*(p.y>.831?1:.24),(p.z+.025)/.141).normalize();
   frames.push({p,up});
  }
  for(let k=0;k<n;k++){
   const tangent=frames[Math.min(n-1,k+1)].p.clone().sub(frames[Math.max(0,k-1)].p).normalize();
   const f=frames[k];f.edge=new T.Vector3().crossVectors(f.up,tangent).normalize();
   f.up.crossVectors(tangent,f.edge).normalize();
  }
  return {frames,half:a[0]*.001};
 });
 for(let layer=0;layer<(near?4:3);layer++)for(const [id,path]of paths.entries()){
  const narrow=path.half<.003,tucked=fringe&&id>=guides.undercoat;
  const distribution=tucked?[1,0,0,0]:
   narrow?(near?[0,0,2,2]:[0,0,1]):
   fringe?(near?[1,2,4,2]:[1,1,1]):
   near?[1,2,3,2]:[1,1,0];
  const count=distribution[layer];
  for(let j=0;j<count;j++){
   const seed=257*layer+19*id+j;
   const branch=(j+.5)/count*2-1;
   const spread=(count===1?0:branch+.084*Math.sin(seed*9.25));
   const width=path.half*(narrow?.66:(fringe?[1.25,.62,.28,.15]:[1.55,.92,.56,.21])[layer]);
   const reach=tucked?1.015:narrow?1.019:(fringe?[.915,.98,1.002,1.01]:[1.021,1.016,1.015,1.017])[layer];
   locks.push({layer,seed,width,spread,frames:path.frames,narrow,tucked,extent:reach+(fringe?.016:.014)*Math.sin(seed*2.67)});
  }
 }
 locks.sort((a,b)=>a.layer-b.layer||Number(b.tucked)-Number(a.tucked));
}

function guideSurface(T,part,lock){
 const {layer,seed,width,extent,spread,frames,narrow,tucked}=lock;
 const up=new T.Vector3(),edge=new T.Vector3(),fringe=part==='fringe';
 const cheek=fringe&&frames[frames.length-1].p.y<.792;
 const phase=Math.sin(seed*3.76),side=Math.cos(seed*1.42);
 const amplitude=fringe?.0031:.0052;
 return function(t,e,p){
  if(layer===3)t*=.58+.42*t;
  const end=smooth(.60,1,t);
  const q=t*extent-end*(.008*e*e+.014*e*phase+(cheek&&!narrow&&layer<2?.036:0));
  const u=q*(frames.length-1),i=Math.min(Math.floor(u),frames.length-2);
  const a=frames[i],b=frames[i+1],f=u-i;
  p.lerpVectors(a.p,b.p,f);
  up.lerpVectors(a.up,b.up,f).normalize();
  edge.lerpVectors(a.edge,b.edge,f).normalize();
  const root=tucked?.87:(fringe?.49:.84)+(fringe?.51:.16)*smooth(.01,.44,t);
  const tuft=fringe?1-(layer===0?.62:.40)*end:1+(layer===0?.21:layer===1?.03:-.41)*end;
  const fill=fringe&&layer===0?.12*smooth(.34,.57,t)*(1-smooth(.60,.80,t)):0;
  const splay=spread*width*[0,.87,fringe?2.62:1.91,fringe?4.31:3.8][layer];
  const offset=(width*e*(tuft+fill)*(cheek?1-.32*end:1)+splay*(1+(cheek?.64:-.18)*end))*root;
  const ripple=amplitude*(phase*Math.sin(5*t+side)+side*.63*Math.sin(9*t+phase))*t;
  const bow=.00085*(1-e*e)+[.0005,.0020,.0043,.0053+.0014*phase][layer]+amplitude*.68*side*Math.sin(6*t);
  p.addScaledVector(edge,offset+ripple).addScaledVector(up,bow*root);
  // Disperse only the outer two layers. Keep the underlying silhouette
  // intact and pin the first row of every strand to the part.
  if(layer>=2){
   if(cheek)p.addScaledVector(edge,.0031*side*end);
   if(layer===3){
    const crown=Math.sin(Math.PI*Math.min(1,t/(.33+.085*phase)));
    const lift=(fringe?.0039:.0068)*crown*(.67+.52*phase);
    p.addScaledVector(up,lift);
    if(!fringe){
     const loose=smooth(.24,.52,t)*(1-smooth(.75,.98,t));
     p.addScaledVector(up,loose*(.0044+.0038*side));
     p.addScaledVector(edge,.0062*Math.sin(10*t+2*phase)*loose);
    }
   }
  }
  // A soft face frame at the temples. Separate wisps with different
  // lengths and curl toward the cheek, retaining the combed root layer.
  const wisp=(narrow||layer>=2)&&!tucked;
  if(fringe&&wisp){
   const tip=smooth(.47,1,t);
   const temple=smooth(.043,.072,Math.abs(p.x));
   const wave=phase*.0045+side*.0025;
   p.x+=tip*(wave+temple*(.0048*phase-.0037*Math.sign(p.x)));
   p.y-=tip*(temple*(.011+.009*phase)+.0031*side);
   // Allow the lower wisp to curve across the cheek without
   // dipping below the skin at the inner phase of its wave.
   const wrap=smooth(.040,.064,Math.abs(p.x))*(1-smooth(.781,.814,p.y));
   p.z+=tip*temple*(.005+.003*side)+.0065*wrap;
   p.x+=Math.sign(p.x)*.0078*wrap;
  }
  // Part the bangs in small families. Long arcs stay anchored above the
  // brow, shorter tips separate rather than ending on a single cut line.
  if(fringe&&!cheek&&!tucked){
   const loose=smooth(.42,1,t),centre=1-smooth(.034,.055,Math.abs(p.x));
   const wave=.0054*Math.sin(p.x*137+1.9*t)+.0032*side;
   // Separate the translucent ends into small arcs above the brows.
   const sweep=smooth(.61,1.,t)*centre;
   p.x+=loose*centre*(wave-.0007+.00245*phase)+sweep*(.0021*side-.0024);
   if(layer>0){
    const gap=1-smooth(.005,.019,Math.abs(p.x));
    p.y+=sweep*(gap*(.00395+.0025*phase)-.0018*(.74+.26*phase));
    p.x-=sweep*gap*(.0031+.0014*side);
    p.y+=sweep*(.0049+.0024*phase)*gap;
   }
   p.y+=loose*centre*(.00215*phase+.0016*side);
   p.z+=loose*centre*(.0034+.0023*phase);
   // Give the left and right families their own fall along the brow.
   const fan=smooth(.28,.94,t)*(1-smooth(.048,.072,Math.abs(p.x)));
   p.x+=fan*(.0025*phase+.0018*Math.sin(91*p.x+1.9*t));
   p.y-=fan*(1-smooth(.003,.013,Math.abs(p.x+.020)))*.0031;
  }
  if(fringe&&!tucked){
   // Sweep the outer ends behind the eye on both sides of the head.
   const temple=smooth(.038,.061,Math.abs(p.x))*smooth(.85,.801,p.y)*smooth(.034,.094,p.z);
   p.x+=Math.sign(p.x)*.012*temple;
   p.z-=temple*(.016+.004*phase);
   p.y+=.004*temple;
  }
  if(fringe&&cheek){
   // Round the cheekbone and let the side locks turn behind it. The
   // wider outer arcs sit farther off the skin throughout the turn.
   const wrap=smooth(.840,.758,p.y);
   p.x+=Math.sign(p.x)*.005*wrap;
   p.z-=wrap*(.008+.004*side);
   p.x-=Math.sign(p.x)*.005*smooth(.779,.736,p.y);
   // Keep loose wisps in the channel between the cheek and brushing palm.
   const radius=.095-.007*smooth(.785,.739,p.y);
   p.x-=Math.sign(p.x)*.84*wrap*Math.max(0,Math.abs(p.x)-radius);
  }
  if(!fringe){
   p.y+=(.0068*phase+.0035*side-.0023)*end;
   const bend=smooth(.734,.686,p.y);
   // Turn the lower contour toward the nape in staggered ribbons.
   // Keep an underlayer behind the wisps as the head moves.
   p.y+=bend*(.0023*layer+.0057*Math.sin(seed*3.19));
   p.addScaledVector(edge,bend*(.0039*phase+.002*side));
   if(layer>=2){
    const loose=smooth(.69,.98,t);
    p.y-=loose*(.006+.0047*phase);
    p.addScaledVector(up,.0041*side*loose);
   }
   p.addScaledVector(edge,.0048*phase*Math.sin(15*t+side)*smooth(.48,.90,t));
   // A staggered crown and the longer outer envelope of the bob. Leave
   // the temple clear for the clasp and keep the ends turned toward the nape.
   const back=1-smooth(-.117,-.034,p.z);
   const curl=smooth(.770,.669,p.y);
   p.z+=back*(.013*curl+.005*phase*Math.sin(11*t+side)*smooth(.2,.52,t));
   p.y+=back*curl*(.005+.005*phase);
   if(wisp){
    p.addScaledVector(edge,.0068*side*end);
    p.addScaledVector(up,(.0043*phase+.0048)*smooth(.62,1,t));
   }
  }
  if(!fringe){
   const ends=smooth(.762,.689,p.y);
   const curl=ends*(.004+phase*.0036);
   // Vary the inward turn along the nape without shifting the roots.
   const lining=layer===0||layer===1;
   p.y+=ends*(phase*.0056+.0025*side+(part==='rear'&&lining?-.0056:.0007));
   // Tuck the base in towards the nape. Keep an overlap behind the
   // moving outer locks when the head turns away from the camera.
   if(part==='rear'&&lining)p.x+=ends*.010*Math.sign(p.x)*smooth(.033,.055,Math.abs(p.x));
   if(part!=='rear')p.x-=ends*(lining?.0074:.0034)*smooth(.069,.088,Math.abs(p.x))*Math.sign(p.x);
   p.z+=curl*(1-smooth(-.098,-.018,p.z));
   p.addScaledVector(up,ends*(.0043+.0033*side));
   p.addScaledVector(edge,ends*(.0063*side+.0032*phase));
  }
  // Sweep the barrette side behind the ear in one arc. Keep a few
  // separate flyaways and the cheek wisps in front of the helix.
  if(part==='side-right'){
   const arc=(.54+.46*smooth(.718,.791,p.y))*(1-smooth(.805,.837,p.y));
   const sweep=smooth(-.079,.032,p.z)*arc*smooth(.054,.084,p.x);
   p.z-=(.054+.0036*phase)*sweep;
   p.x+=.0076*sweep;
   p.y+=.012*sweep*smooth(.755,.803,p.y);
   const nape=(1-smooth(.718,.806,p.y))*smooth(-.123,-.010,p.z);
   p.z+=nape*(.007+.005*side-.013*smooth(.752,.688,p.y));
   p.x+=nape*.0014;
   p.y+=.003*side*nape;
  }
  if(fringe&&p.x>0)p.x+=.00425*smooth(.076,.089,p.x)*(1-smooth(.818,.842,p.y));
  if(!fringe)p.y-=.0036*(1-smooth(.002,.024,Math.abs(p.x-.009)))*(1-smooth(.035,.12,t));
  if(p.x>.04&&p.z>-.008){
   const radial=Math.hypot(p.x,p.z+.025);
   const mask=(1-smooth(.13,.44,Math.abs(Math.atan2(p.x,p.z+.025)-.928)))*(1-smooth(.014,.053,Math.abs(p.y-.847)));
   const limit=Math.min(1,(.1107+.0004*phase+.00042*layer)/radial);
   const shrink=1-mask*(1-limit);
   p.x*=shrink;p.z=(p.z+.025)*shrink-.025;
  }
  return p;
 };
}

// Sculta bake: napeShell
const napeShell={
 rows:5,
 cols:29,
 positions:[-7045,68219,-7286,-6814,68371,-7783,-6526,68462,-8195,-6187,68424,-8528,-5797,68278,-8788,-5360,68120,-8983,-4879,68054,-9122,-4360,68119,-9215,-3805,68266,-9272,-3219,68385,-9301,-2607,68390,-9312,-1974,68273,-9312,-1325,68111,-9307,-665,68015,-9302,0,68049,-9300,665,68190,-9302,1325,68340,-9307,1974,68396,-9312,2607,68322,-9312,3219,68173,-9301,3805,68057,-9272,4360,68059,-9215,4879,68184,-9122,5360,68350,-8983,5797,68449,-8788,6187,68416,-8528,6526,68282,-8195,6814,68143,-7783,7045,68102,-7286,-8093,69741,-7469,-7826,69771,-8017,-7497,69671,-8478,-7106,69505,-8857,-6658,69384,-9161,-6156,69386,-9397,-5605,69504,-9573,-5008,69649,-9700,-4370,69716,-9787,-3697,69652,-9841,-2994,69496,-9873,-2267,69353,-9890,-1522,69318,-9897,-764,69414,-9900,0,69571,-9900,764,69681,-9900,1522,69667,-9897,2267,69541,-9890,2994,69392,-9873,3697,69329,-9841,4370,69399,-9787,5008,69558,-9700,5605,69701,-9573,6156,69736,-9397,6658,69642,-9161,7106,69492,-8857,7497,69396,-8478,7826,69425,-8017,8093,69564,-7469,-8569,71212,-7653,-8287,71057,-8251,-7938,70932,-8760,-7524,70923,-9186,-7050,71038,-9534,-6519,71196,-9810,-5934,71287,-10024,-5302,71248,-10185,-4627,71106,-10301,-3915,70960,-10382,-3170,70911,-10435,-2401,70993,-10468,-1611,71150,-10487,-809,71271,-10497,0,71274,-10500,809,71156,-10497,1611,70999,-10487,2401,70912,-10468,3170,70956,-10435,3915,71100,-10382,4627,71244,-10301,5302,71288,-10185,5934,71201,-10024,6519,71044,-9810,7050,70926,-9534,7524,70929,-9186,7938,71051,-8760,8287,71207,-8251,8569,71289,-7653,-8664,72909,-7836,-8379,72924,-8485,-8026,73049,-9043,-7608,73193,-9515,-7128,73251,-9907,-6591,73177,-10224,-6000,73016,-10476,-5361,72874,-10670,-4679,72845,-10816,-3958,72942,-10922,-3206,73094,-10997,-2427,73190,-11046,-1629,73161,-11078,-818,73023,-11095,0,72871,-11100,818,72811,-11095,1629,72884,-11078,2427,73041,-11046,3206,73176,-10997,3958,73199,-10922,4679,73097,-10816,5361,72947,-10670,6000,72859,-10476,6591,72899,-10224,7128,73046,-9907,7608,73203,-9515,8026,73267,-9043,8379,73199,-8485,8664,73050,-7836,-8664,75030,-7959,-8379,75160,-8641,-8026,75201,-9232,-7608,75107,-9735,-7128,74921,-10155,-6591,74751,-10500,-6000,74691,-10776,-5361,74759,-10993,-4679,74884,-11159,-3958,74958,-11282,-3206,74909,-11371,-2427,74754,-11432,-1629,74587,-11471,-818,74513,-11493,0,74578,-11500,818,74734,-11493,1629,74875,-11471,2427,74909,-11432,3206,74824,-11371,3958,74691,-11282,4679,74622,-11159,5361,74683,-10993,6000,74855,-10776,6591,75041,-10500,7128,75135,-10155,7608,75097,-9735,8026,74974,-9232,8379,74874,-8641,8664,74884,-7959]
};
// End Sculta bake
// Submit the inside of the bob first, in the rear material's existing
// draw. Each four-column span stays within one fibre atlas tile.
function addNape(T,arrays,indices,near){
 const {rows,cols,positions}=napeShell,step=near?1:2;
 const point=(j,i)=>new T.Vector3().fromArray(positions,3*(j*cols+i)).multiplyScalar(.00001);
 // Share vertices and the wind phase across all spans. Mirror the same
 // UV tile at each boundary to avoid splitting the moving surface.
 const stride=(cols-1)/step+1;
 for(let j=rows-1;j>=0;j--)for(let i=0;i<cols;i+=step){
   const p=point(j,i),k=arrays.position.length/3;
   const flow=point(Math.max(j-1,0),i).sub(point(Math.min(j+1,rows-1),i)).normalize();
   const n=point(j,Math.min(i+1,cols-1)).sub(point(j,Math.max(i-1,0))).cross(flow).normalize();
   if(n.z>0)n.negate();
   const t=1-j/(rows-1),motion=t*.76;
   arrays.position.push(p.x,p.y,p.z);arrays.normal.push(n.x,n.y,n.z);
   arrays.hinakoHairData.push(1,flow.x,flow.y,flow.z);
   arrays.hinakoHairTipWeight.push(motion);arrays.hinakoHairRootWeight.push(1-motion);
   arrays.hinakoHairRestClearance.push(.008);arrays.hinakoHairCollisionBudget.push(.0048*motion);
   arrays.color.push(.31-.055*t,.29-.05*t,.28-.04*t);
   arrays.uv.push((.17+.66*(1-Math.abs(i%8-4)/4))/8,.45+.541*t);
   if(i>0&&j<rows-1)indices.push(k-stride-1,k-1,k-stride,k-1,k,k-stride);
 }
}

function groomLocks(T,part,lod,profile){
 const near=lod==='high',locks=[];
 // Each lock lies on a great-circle arc from the part, finishing in a free
 // length below the temple. Narrow cards carry the broken edge and flyaways.
 const add=(angle,tip,width,sweep,layer,seed)=>locks.push({angle,tip,width,sweep,layer,seed});
 const wave=k=>Math.sin(k*2.39996);
 if(profile.guides)addGuideLocks(T,part,near,profile.guides,locks);
 else if(part==='fringe'){
  // Asymmetric swept fringe. Leave an opening above the outer brow on the
  // clasp side, then run the temple locks down just in front of the ear.
  // tip angle, height, angular half-width, bend towards the part.
  const groups=[
   [-1.225,.799,.177,.225],[-1.044,.782,.135,.213],[-.920,.776,.100,.228],[-.793,.766,.104,.218],
   [-.687,.790,.109,.230],[-.558,.804,.122,.249],[-.463,.811,.104,.232],
   [-.372,.819,.073,.225],[-.224,.807,.080,.229],[-.147,.812,.051,.188],
   [-.047,.806,.042,.192],[.044,.810,.036,.143],[.106,.814,.028,.107],
   [.582,.797,.086,-.300],[.694,.787,.103,-.289],[.790,.770,.099,-.244],
   [.941,.789,.104,-.220],[1.202,.805,.137,-.302],[1.355,.813,.147,-.354],[1.470,.818,.154,-.331]
  ];
  for(const [i,[a,h,w,bend]]of groups.entries()){
   const centre=i>=7&&i<=12,temple=Math.abs(a)>.60&&Math.abs(a)<1.07;
   add(a,h+(centre?.006:temple?.010:.004),w,bend,0,21+i);
   add(a+.025*wave(i),h+.001+.003*wave(2*i+34),w*(centre?.75:.73),bend+.018,1,41+i);
   if(near){
    for(let j=0;j<5;j++){
     const r=wave(i*13+j+51);
     add(a+w*((j-2)*(centre?.37:.47)+.18*r),h-.002+.005*wave(i*11+j+7)-.003*r,w*(.34+.10*r),bend+.052*wave(i*11+j+120),2,51+i*5+j);
    }
    add(a+.032*wave(i+3),h-.003,w*.37,bend+.020,3,165+i);
   }
  }
  // Split the small locks at the temples. The fine tails bend outwards
  // just past the eye, then inward towards the cheek.
  for(const sign of [-1,1]){
   for(let i=0;i<(near?13:3);i++){
    add(sign*(.864+.135*wave(i+3)),.748+.011*wave(i+33),.023+.006*wave(i+7),-sign*(.224+.054*wave(i+5)),2,i+187);
   }
  }
  // Short broken hairs soften the two windows above the brows.
  for(let i=0;i<(near?6:2);i++)add(-.301+.043*wave(i+7),.841+.010*wave(i+2),.042,.182+.029*wave(i+9),2,270+i);
  for(let i=0;i<(near?9:2);i++)add(.276+.084*wave(i+7),.843+.012*wave(i+3),.035,-.098,2,207+i);
  for(let i=0;i<(near?18:5);i++){
   const a=.918+i/(near?18:5)*.548;
   add(a,.783+.017*Math.sin(i*1.85)+.023*(a-.918),.039+.016*wave(i+8),-.320-.079*wave(i+2),2,237+i);
  }
 }else{
  const rear=part==='rear',side=part==='side-left'?-1:1;
  const start=rear?2.17:1.190,end=rear?2*Math.PI-2.17:2.17;
  const count=rear?13:9;
  for(let layer=0;layer<(near?4:2);layer++){
   const n=layer===0?count:layer===1?count*2:layer===2?count*3:count*2;
   const step=(end-start)/n;
   for(let i=0;i<n;i++){
    const seed=i+layer*57+side*9;
    const a=start+step*(i+.48+.13*wave(seed));
    const frontTie=1-smooth(1.16,1.59,a);
    const tip=profile.low-.019+.004*wave(seed+18)+.003*wave(seed*.66)+frontTie*.017+.002*layer+(rear?.003:0);
    const sweep=.120*wave(seed+9)-.256*frontTie;
    add(a*side,tip,step*[1.23,1.60,.93,.14][layer],sweep*side,layer,seed);
   }
  }
 }
 const arrays={position:[],normal:[],color:[],uv:[],hinakoHairData:[],hinakoHairRootWeight:[],hinakoHairTipWeight:[],hinakoHairRestClearance:[],hinakoHairCollisionBudget:[]};
 const indices=[],V=()=>new T.Vector3(),up=V(),flow=V(),normal=V(),edgeDir=V(),a=V(),b=V(),c=V();
 if(profile.guides&&part==='rear')addNape(T,arrays,indices,near);
 for(const lock of locks){
  const {angle,tip,width,sweep,layer,seed}=lock;
  const fine=layer===3,start=arrays.position.length/3,rows=near?19:11,cols=layer===0?(near?(lock.tucked?2:lock.frames?4:5):3):layer===1?2:1;
  const side=angle<0?-1:1,ridge=wave(seed+1.28),phase=wave(seed+2.61);
  const tile=layer*2+(Math.abs(seed)%2);
  const tint=.90+.13*wave(seed+2.0)+.12*wave(seed*.91)+.068*layer;
  const centre=.831,depth=Math.max(.001,centre-tip),reach=1+depth/.175;
  const surface=lock.frames?guideSurface(T,part,lock):legacySurface;
  function legacySurface(t,e,p){
   const taper=smooth(.70,1,t);
   t-=taper*(.029*e*e+.018*e*phase);
   const q=t*reach,h=Math.min(q,1),fall=Math.max(q-1,0)*.175;
   const fringe=part==='fringe';
   const nearTemple=smooth(.24,.54,Math.abs(angle));
   const parting=1-t**5*(1-nearTemple)-t**3*(2.20-1.20*t)*nearTemple;
   let angular=angle+sweep*(fringe?parting*(.98-.12*t):1-smooth(.22,1,t))+.023*ridge*Math.sin(t*6.3+phase);
   if(fringe&&Math.abs(angle)>.66&&Math.abs(angle)<1.08){
    angular+=side*(.018+.039*phase)*Math.sin(Math.PI*smooth(.52,1,t));
   }else if(!fringe){
    const tuck=smooth(-.006,.043,fall)*(1-smooth(.058,.146,fall));
    angular+=side*.343*tuck*(1-smooth(1.17,1.87,Math.abs(angle)))+.068*phase*Math.sin(Math.PI*smooth(.001,.146,fall));
   }
   const theta=angular+width*e*(1-(fringe?(layer<2?.81:.40):.26)*smooth(.75,1,t));
   const beta=.54*Math.cos(theta)+.106+.015*phase;
   const arc=Math.acos(Math.cos(theta)*Math.sin(beta));
   const w=Math.sin(arc*h)/Math.sin(arc),r=Math.sin(arc*(1-h))/Math.sin(arc);
   const ux=Math.sin(theta)*w,uy=Math.cos(beta)*r,uz=Math.cos(theta)*w+Math.sin(beta)*r;
   const radius=fringe?1+.021*Math.sin(42*fall):1+.047*Math.sin(20*fall)-(.322+.040*phase)*smooth(.043,.152,fall)+.016*phase*Math.sin(48*fall);
   const bow=.0015*ridge+.0012*(1-e*e)+[0,.0025,.0047,.0064][layer];
   const loft=bow*smooth(.02,.23,t)+.0024*phase*Math.sin(5*t);
   const partX=.009+.004*uz+.0009*Math.sin(19*uz);
   let x=partX*uy*uy+ux*((profile.width-.005*smooth(.12,.79,uz))*radius+loft);
   let y=centre+uy*(profile.high-centre-.003+loft)-fall;
   let z=-.025+uz*((uz>0?profile.front:profile.back)*radius+loft);
   // A narrow dip along the part, with sprung roots rising to either side.
   y-=.0031*uy*uy*Math.exp(-Math.pow((x-partX)/.006,2));
   if(fine)y+=.0048*uy*Math.sin(5*t)*(1-smooth(.11,.47,uz));
   // Let the temple wisps follow the cheekbone instead of projecting in
   // front of the face. Pull mostly in depth to preserve a clear eye line.
   if(fringe){
    const wrap=smooth(.45,.94,Math.abs(theta))*smooth(.849,.763,y);
    z-=wrap*.019;
    x*=1-.035*wrap;
   }
   // Bend inward above the ear where the rigid barrette grips this side.
   if(x>.04&&z>-.008){
    const radial=Math.hypot(x,z+.025);
    const mask=(1-smooth(.13,.44,Math.abs(Math.atan2(x,z+.025)-.928)))*(1-smooth(.014,.053,Math.abs(y-.845)));
    const limit=Math.min(1,(.110+.0008*ridge+.0006*layer)/radial);
    const pull=1-mask*(1-limit);
    x*=pull;z=(z+.025)*pull-.025;
   }
   return p.set(x,y,z);
  }
  const p=V(),left=V(),right=V();
  for(let j=0;j<=rows;j++){
   const t=j/rows;
   surface(t,-1,left);surface(t,1,right);edgeDir.subVectors(right,left).normalize();
   for(let col=0;col<=cols;col++){
    const e=2*col/cols-1;
    surface(t,e,p);
    surface(Math.min(1,t+.001),e,a);surface(Math.max(0,t-.001),e,b);
    flow.subVectors(a,b).normalize();
    up.set(p.x/.111,(p.y-centre)/.13*(p.y>centre?1:.53),(p.z+.025)/.128).normalize();
    normal.crossVectors(flow,edgeDir);
    if(normal.dot(up)<0)normal.negate();
    normal.multiplyScalar(.38).addScaledVector(up,.62).addScaledVector(edgeDir,.14*e).normalize();
    flow.addScaledVector(normal,-normal.dot(flow)).normalize();
    const motion=(part==='fringe'?.49:1)*smooth(.928,.72,p.y);
    const anchored=lock.frames&&part==='side-right'?smooth(.780,.825,p.y)*smooth(-.020,.016,p.z):0;
    const budget=(part==='fringe'?.0027:.0062-.0030*anchored)*motion;
    arrays.position.push(p.x,p.y,p.z);arrays.normal.push(normal.x,normal.y,normal.z);
    // Dense undercoat overlaps at the centre of the strand atlas.
    const inset=lock.frames&&layer===0?.086:.012;
    arrays.uv.push((tile+inset+(1-2*inset)*col/cols)/8,.005+.99*(lock.frames?t**(part==='fringe'?1.06:1.38):t));
    // Coverage is authored on the strip. A broad, translucent lining
    // under the crisp filaments leaves the brows and ears discernible.
    const fringe=part==='fringe'&&!lock.tucked;
    const brow=fringe?(1-smooth(.044,.068,Math.abs(p.x)))*smooth(.891,.825,p.y):0;
    const temple=fringe?smooth(.836,.766,p.y):0;
    const feather=Math.max(brow,temple*.74);
    // Let the opaque centres of the forelocks survive the mobile mip levels.
    const alpha=1-feather*[.68,.345,.094,.028][layer];
    arrays.hinakoHairData.push(alpha,flow.x,flow.y,flow.z);
    arrays.hinakoHairRootWeight.push(1-motion);arrays.hinakoHairTipWeight.push(motion);
    arrays.hinakoHairRestClearance.push(finishClearance);arrays.hinakoHairCollisionBudget.push(budget);
    const bounce=part==='fringe'?.26:.49;
    // Keep COLOR_0 in glTF's unit interval. The shared material restores
    // this scale in linear space, including the reflected light at the tips.
    const variation=fringe?(.76+.155*ridge):1.;
    const gain=variation*tint*(.64+.31*smooth(0,.25,t)+.075*t+bounce*smooth(.62,1,t))/3;
    arrays.color.push(gain,gain*(.99+.035*ridge),gain*(.98+.047*ridge));
   }
   if(j>0)for(let i=0;i<cols;i++){
    const l=start+j*(cols+1)+i,k=l-cols-1;
    indices.push(k,l,k+1,l,l+1,k+1);
   }
  }
 }
 const g=new T.BufferGeometry();
 for(const [name,data]of Object.entries(arrays)){
  const size=name==='hinakoHairData'?4:name==='uv'?2:['position','normal','color'].includes(name)?3:1;
  g.setAttribute(name,new T.Float32BufferAttribute(data,size));
 }
 const p=g.attributes.position,n=g.attributes.normal;
 // The strips turn around the part. Keep their authored normals outward
 // even at a folded tip or where the parameterization reverses direction.
 for(let k=0;k<indices.length;k+=3){
  const i=indices[k],j=indices[k+1],l=indices[k+2];
  a.fromBufferAttribute(p,i);b.fromBufferAttribute(p,j);c.fromBufferAttribute(p,l);
  normal.crossVectors(b.sub(a),c.sub(a));up.fromBufferAttribute(n,i);
  if(normal.dot(up)<0){indices[k+1]=l;indices[k+2]=j;}
 }
 g.setAttribute('hinakoCanonical',p.clone());g.setIndex(indices);g.userData.guides=locks.length;
 return g;
}

// Restrain just the hair caught by the clasp. Wind in loose locks on either
// side is unchanged. The falloff is identical across module seams and LODs.
function holdTemple(g){
 const a=g.attributes,p=a.hinakoCanonical;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
  if(x<.041||z<-.005||y<.801||y>.89)continue;
  const d=(Math.atan2(x,z+.025)-.928)*.110,h=y-.847;
  const u=d*.857+h*.515,v=-d*.515+h*.857;
  const weight=smooth(.012,.028,Math.hypot(Math.max(0,Math.abs(u)-.023),v));
  if(weight>=1)continue;
  const tip=weight*a.hinakoHairTipWeight.getX(i);
  const shade=.83+.17*weight;
  a.hinakoHairData.setX(i,a.hinakoHairData.getX(i)*shade);
  a.hinakoHairTipWeight.setX(i,tip);a.hinakoHairRootWeight.setX(i,1-tip);
  a.hinakoHairCollisionBudget.setX(i,a.hinakoHairCollisionBudget.getX(i)*weight);
 }
}

// Sculta bake: claspMesh
const claspMesh={
 microns:[-20600,0,-744,-20600,0,340,-20563,0,-780,-20534,0,580,-20354,0,756,-20204,-1820,-744,-20204,-1820,340,-20204,1820,-744,-20204,1820,340,-20171,-1805,-780,-20171,1805,-780,-20144,-1794,580,-20144,1794,580,-20109,0,820,-19980,-1721,756,-19980,1721,756,-19756,1621,820,-19756,-1621,820,-19032,-3449,-744,-19032,-3449,340,-19032,3449,-744,-19032,3449,340,-19006,-3423,-780,-19006,3423,-780,-18986,-3403,580,-18986,3403,580,-18862,-3275,756,-18862,3275,756,-18692,-3100,820,-18692,3100,820,-17128,-4740,-744,-17128,-4740,340,-17128,4740,-744,-17128,4740,340,-17112,-4707,-780,-17112,4707,-780,-17099,-4682,580,-17099,4682,580,-17020,-4523,756,-17020,4523,756,-16912,-4307,820,-16912,4307,820,-14566,-5617,-744,-14566,-5617,340,-14566,5617,-744,-14566,5617,340,-14558,-5581,-780,-14558,5581,-780,-14551,-5554,580,-14551,5554,580,-14509,-5382,756,-14509,5382,756,-14453,-5148,820,-14453,5148,820,-11445,-6079,-744,-11445,-6079,340,-11445,6079,-744,-11445,6079,340,-11442,-6043,-780,-11442,6043,-780,-11439,-6015,580,-11439,6015,580,-11423,-5840,756,-11423,5840,756,-11402,-5600,820,-11402,5600,820,-9539,0,-780,-9500,0,-744,-9500,0,820,-9116,944,-780,-9116,-944,-780,-9088,919,-744,-9088,919,820,-9088,-919,-744,-9088,-919,820,-7893,1708,-780,-7893,-1708,-780,-7886,-5705,820,-7886,5705,820,-7885,-5945,756,-7885,5945,756,-7884,-6121,580,-7884,6121,580,-7884,-6150,-780,-7884,6150,-780,-7883,-6186,-744,-7883,-6186,340,-7883,6186,-744,-7883,6186,340,-7879,1674,-744,-7879,1674,820,-7879,-1674,-744,-7879,-1674,820,-5962,2202,-780,-5962,-2202,-780,-5956,2166,-744,-5956,2166,820,-5956,-2166,-744,-5956,-2166,820,-4051,-5540,820,-4051,5540,820,-4035,-5780,756,-4035,5780,756,-4023,-5955,580,-4023,5955,580,-4021,-5983,-780,-4021,5983,-780,-4019,-6019,-744,-4019,-6019,340,-4019,6019,-744,-4019,6019,340,-3452,2418,-780,-3452,-2418,-780,-3450,2382,-744,-3450,2382,820,-3450,-2382,-744,-3450,-2382,820,-532,-2376,-744,-532,-2376,820,-532,2376,-744,-532,2376,820,-531,-2412,-780,-531,2412,-780,-51,-5183,820,-51,5183,820,-25,-5421,756,-25,5421,756,-7,-5596,580,-7,5596,580,-4,-5624,-780,-4,5624,-780,0,-5660,-744,0,-5660,340,0,5660,-744,0,5660,340,2600,2220,-744,2600,2220,820,2600,-2220,-744,2600,-2220,820,2602,2256,-780,2602,-2256,-780,3954,-4692,820,3954,4692,820,3986,-4930,756,3986,4930,756,4010,-5104,580,4010,5104,580,4014,-5132,-780,4014,5132,-780,4019,-5168,-744,4019,-5168,340,4019,5168,-744,4019,5168,340,5732,1971,-744,5732,1971,820,5732,-1971,-744,5732,-1971,820,5735,2006,-780,5735,-2006,-780,7803,4106,820,7803,-4106,820,7843,4342,756,7843,-4342,756,7873,4516,580,7873,-4516,580,7877,4544,-780,7877,-4544,-780,7883,4579,-744,7883,4579,340,7883,-4579,-744,7883,-4579,340,8650,-1655,-744,8650,-1655,820,8650,1655,-744,8650,1655,820,8655,-1691,-780,8655,1691,-780,11156,1287,-744,11156,1287,820,11156,-1287,-744,11156,-1287,820,11162,1323,-780,11162,-1323,-780,11346,-3444,820,11346,3444,820,11396,-3679,756,11396,3679,756,11432,-3851,580,11432,3851,580,11437,-3879,-780,11437,3879,-780,11445,-3914,-744,11445,-3914,340,11445,3914,-744,11445,3914,340,13079,879,-744,13079,879,820,13079,-879,-744,13079,-879,820,13089,913,-780,13089,-913,-780,14288,445,-744,14288,445,820,14288,-445,-744,14288,-445,820,14308,476,-780,14308,-476,-780,14443,-2724,820,14443,2724,820,14505,-2956,756,14505,2956,756,14550,-3126,580,14550,3126,580,14557,-3154,-780,14557,3154,-780,14566,-3188,-744,14566,-3188,340,14566,3188,-744,14566,3188,340,14700,0,-744,14700,0,820,14749,0,-780,16966,-1966,820,16966,1966,820,17047,-2192,756,17047,2192,756,17107,-2358,580,17107,2358,580,17116,-2385,-780,17116,2385,-780,17128,-2419,-744,17128,-2419,340,17128,2419,-744,17128,2419,340,18800,-1199,820,18800,1199,820,18916,-1410,756,18916,1410,756,19001,-1565,580,19001,1565,580,19015,-1590,-780,19015,1590,-780,19032,-1622,-744,19032,-1622,340,19032,1622,-744,19032,1622,340,19828,-490,820,19828,490,820,20016,-651,756,20016,651,756,20066,0,820,20154,-770,580,20154,770,580,20176,-789,-780,20176,789,-780,20204,-813,-744,20204,-813,340,20204,813,-744,20204,813,340,20333,0,756,20528,0,580,20560,0,-780,20600,0,-744,20600,0,340],
 indices:[262,257,258,262,258,263,257,244,245,257,245,258,244,232,233,244,233,245,232,217,218,232,218,233,217,193,194,217,194,218,193,167,168,193,168,194,167,151,152,167,152,168,151,133,134,151,134,152,133,109,110,133,110,134,109,87,88,109,88,110,87,56,57,87,57,88,56,44,45,56,45,57,44,32,33,44,33,45,32,20,21,32,21,33,20,7,8,20,8,21,7,0,1,7,1,8,0,5,6,0,6,1,5,18,19,5,19,6,18,30,31,18,31,19,30,42,43,30,43,31,42,54,55,42,55,43,54,85,86,54,86,55,85,107,108,85,108,86,107,131,132,107,132,108,131,149,150,131,150,132,149,169,170,149,170,150,169,191,192,169,192,170,191,215,216,191,216,192,215,230,231,215,231,216,230,242,243,230,243,231,242,255,256,242,256,243,255,262,263,255,263,256,263,258,252,263,252,260,258,245,239,258,239,252,245,233,227,245,227,239,233,218,212,233,212,227,218,194,188,218,188,212,194,168,163,194,163,188,168,152,146,168,146,163,152,134,128,152,128,146,134,110,104,134,104,128,110,88,82,110,82,104,88,57,61,88,61,82,57,45,49,57,49,61,45,33,37,45,37,49,33,21,25,33,25,37,21,8,12,21,12,25,8,1,3,8,3,12,1,6,11,1,11,3,6,19,24,6,24,11,19,31,36,19,36,24,31,43,48,31,48,36,43,55,60,43,60,48,55,86,81,55,81,60,86,108,103,86,103,81,108,132,127,108,127,103,132,150,145,132,145,127,150,170,164,150,164,145,170,192,187,170,187,164,192,216,211,192,211,187,216,231,226,216,226,211,231,243,238,231,238,226,243,256,251,243,251,238,256,263,260,256,260,251,260,252,249,260,249,259,252,239,237,252,237,249,239,227,225,239,225,237,227,212,210,227,210,225,212,188,186,212,186,210,188,163,161,188,161,186,163,146,144,163,144,161,146,128,126,146,126,144,128,104,102,128,102,126,104,82,80,104,80,102,82,61,63,82,63,80,61,49,51,61,51,63,49,37,39,49,39,51,37,25,27,37,27,39,25,12,15,25,15,27,12,3,4,12,4,15,3,11,14,3,14,4,11,24,26,11,26,14,24,36,38,24,38,26,36,48,50,36,50,38,48,60,62,48,62,50,60,81,79,60,79,62,81,103,101,81,101,79,103,127,125,103,125,101,127,145,143,127,143,125,145,164,162,145,162,143,164,187,185,164,185,162,187,211,209,187,209,185,211,226,224,211,224,209,226,238,236,226,236,224,238,251,248,238,248,236,251,260,259,251,259,248,259,249,247,259,247,250,249,237,235,249,235,247,237,225,223,237,223,235,225,210,208,225,208,223,210,186,184,210,184,208,186,161,159,186,159,184,161,144,142,161,142,159,144,126,124,144,124,142,126,102,100,126,100,124,102,80,78,102,78,100,80,63,65,80,65,78,63,51,53,63,53,65,51,39,41,51,41,53,39,27,29,39,29,41,27,15,16,27,16,29,15,4,13,15,13,16,4,14,17,4,17,13,14,26,28,14,28,17,26,38,40,26,40,28,38,50,52,38,52,40,50,62,64,50,64,52,62,79,77,62,77,64,79,101,99,79,99,77,101,125,123,101,123,99,125,143,141,125,141,123,143,162,160,143,160,141,162,185,183,162,183,160,185,209,207,185,207,183,209,224,222,209,222,207,224,236,234,224,234,222,236,248,246,236,246,234,248,259,250,248,250,246,219,203,204,219,204,220,203,197,198,203,198,204,197,179,180,197,180,198,179,171,172,179,172,180,171,155,156,171,156,172,155,137,138,155,138,156,137,117,118,137,118,138,117,115,116,117,116,118,115,97,98,115,98,116,97,91,92,97,92,98,91,73,74,91,74,92,73,67,68,73,68,74,67,71,72,67,72,68,71,89,90,71,90,72,89,95,96,89,96,90,95,113,114,95,114,96,113,119,120,113,120,114,119,135,136,119,136,120,135,153,154,135,154,136,153,173,174,153,174,154,173,177,178,173,178,174,177,195,196,177,196,178,195,201,202,195,202,196,201,219,220,201,220,202,253,254,261,253,241,254,253,229,241,253,221,229,253,206,221,253,200,206,253,182,200,253,175,182,253,158,175,205,229,221,199,229,205,181,229,199,176,229,181,157,229,176,139,229,157,122,229,139,111,229,122,111,214,229,111,190,214,93,190,111,93,165,190,93,148,165,75,148,93,75,130,148,75,106,130,69,106,75,69,84,106,66,84,69,66,59,84,66,47,59,70,47,66,70,35,47,70,23,35,76,23,70,76,10,23,76,2,10,94,2,76,94,9,2,112,9,94,112,22,9,121,22,112,140,22,121,140,34,22,158,34,140,253,34,158,253,46,34,253,58,46,253,83,58,253,105,83,253,129,105,253,147,129,253,166,147,253,189,166,253,213,189,253,228,213,228,253,240,246,250,247,246,247,235,246,235,223,246,223,220,246,220,204,246,204,198,246,198,180,246,180,172,246,172,156,202,220,223,196,202,223,178,196,223,174,178,223,154,174,223,136,154,223,120,136,223,120,223,208,114,120,208,114,208,184,114,184,159,96,114,159,96,159,142,96,142,124,90,96,124,90,124,100,72,90,100,72,100,78,68,72,78,68,78,65,68,65,53,74,68,53,74,53,41,74,41,29,92,74,29,92,29,16,92,16,13,98,92,13,98,13,17,116,98,17,116,17,28,118,116,28,118,28,40,138,118,40,156,138,40,156,40,52,246,156,52,246,52,64,246,64,77,246,77,99,246,99,123,246,123,141,246,141,160,246,160,183,246,183,207,246,207,222,222,234,246,262,261,254,262,254,257,255,253,261,255,261,262,257,254,241,257,241,244,244,241,229,244,229,232,232,229,214,232,214,217,217,214,190,217,190,193,193,190,165,193,165,167,167,165,148,167,148,151,151,148,130,151,130,133,133,130,106,133,106,109,109,106,84,109,84,87,87,84,59,87,59,56,56,59,47,56,47,44,44,47,35,44,35,32,32,35,23,32,23,20,20,23,10,20,10,7,7,10,2,7,2,0,0,2,9,0,9,5,5,9,22,5,22,18,18,22,34,18,34,30,30,34,46,30,46,42,42,46,58,42,58,54,54,58,83,54,83,85,85,83,105,85,105,107,107,105,129,107,129,131,131,129,147,131,147,149,149,147,166,149,166,169,169,166,189,169,189,191,191,189,213,191,213,215,215,213,228,215,228,230,230,228,240,230,240,242,242,240,253,242,253,255,219,221,206,219,206,203,201,205,221,201,221,219,203,206,200,203,200,197,197,200,182,197,182,179,179,182,175,179,175,171,171,175,158,171,158,155,155,158,140,155,140,137,137,140,121,137,121,117,117,121,112,117,112,115,115,112,94,115,94,97,97,94,76,97,76,91,91,76,70,91,70,73,73,70,66,73,66,67,67,66,69,67,69,71,71,69,75,71,75,89,89,75,93,89,93,95,95,93,111,95,111,113,113,111,122,113,122,119,119,122,139,119,139,135,135,139,157,135,157,153,153,157,176,153,176,173,173,176,181,173,181,177,177,181,199,177,199,195,195,199,205,195,205,201]
};
// End Sculta bake
// Sculta supplies the pierced solid, rounded heel and bevel. Conform it
// to the temple with the same local frame used for the pinned hair roots.
function makeTempleClip(T,head,toMesh){
 const positions=[],colours=[],{microns,indices}=claspMesh;
 for(let i=0;i<microns.length;i+=3){
  const u=microns[i]*1e-6,v=microns[i+1]*1e-6,lift=microns[i+2]*1e-6;
  const angle=.928+(.857*u-.515*v)/.110,y=.847+.515*u+.857*v;
  const r=.1156-.153*u+.0010*(1-(u/.0206)**2)+lift;
  positions.push(Math.sin(angle)*r,y,Math.cos(angle)*r-.025);
  const tint=.68+.32*smooth(-.00067,.00076,lift);
  colours.push(tint,tint*.975,tint*.939);
 }
 const g=new T.BufferGeometry(),p=new T.Float32BufferAttribute(positions,3);
 g.setAttribute('hinakoCanonical',p.clone());g.setAttribute('position',p);g.setIndex(indices);
 g.setAttribute('color',new T.Float32BufferAttribute(colours,3));g.computeVertexNormals();g.applyMatrix4(toMesh);
 const joint=head.skeleton.bones.findIndex(b=>/head$/i.test(b.name)),ids=new Uint16Array(p.count*4),weights=new Float32Array(p.count*4);
 for(let i=0;i<p.count;i++){ids[i*4]=joint;weights[i*4]=1;}
 g.setAttribute('skinIndex',new T.BufferAttribute(ids,4));g.setAttribute('skinWeight',new T.BufferAttribute(weights,4));
 const material=new T.MeshStandardMaterial({color:0xfff5f0,metalness:.03,roughness:.235,vertexColors:true});
 material.color.multiplyScalar(1.38);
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
 const sourceParts=[];sourceRoot.traverse(m=>{if((m.isMesh||m.userData.hinakoGuideBounds)&&m.userData.hinakoHairModule)sourceParts.push(m);});
 const profile=metadata.guides?{guides:metadata.guides}:groomProfile(T,sourceParts),atlas=window.createHinakoFibreMap(T);
 const baseMaterial=window.createHinakoIndependentHairMaterial(T);
 const depth=new T.MeshDepthMaterial({map:atlas,alphaTest:.34,side:T.DoubleSide,depthPacking:T.RGBADepthPacking});
 materials.push(baseMaterial,depth);
 const minimumScale=Math.min(point.set(1,0,0).applyMatrix3(direction).length(),point.set(0,1,0).applyMatrix3(direction).length(),point.set(0,0,1).applyMatrix3(direction).length());
 for(const head of heads){const lod=head.userData.hinakoHeadLod||'high',material=window.createHinakoIndependentHairMaterial(T,{lod,atlas}),headIndex=head.skeleton.bones.findIndex(b=>/head$/i.test(b.name)),level={lod,skin:head,modules:[]};if(headIndex<0)throw new Error('Prepared hair requires the Head joint.');materials.push(material);
  for(const source of sourceParts.filter(m=>m.userData.hinakoHeadLod===lod)){
   const part=source.userData.hinakoHairModule;
   const g=part==='roots'?source.geometry.clone():groomLocks(T,part,lod,profile);
   if(part==='roots'){
    for(const [from,to]of Object.entries(aliases))if(g.attributes[from]){g.setAttribute(to,g.attributes[from]);g.deleteAttribute(from);}
    if(!g.attributes.hinakoCanonical)g.setAttribute('hinakoCanonical',g.attributes.position.clone());
    if(!metadata.rootsFinished)liftCrown(T,g);
   }
   if(part==='fringe'||part==='side-right')holdTemple(g);
   const c=g.attributes.hinakoCanonical,p=g.attributes.position,n=g.attributes.normal,f=g.attributes.hinakoHairData,budget=g.attributes.hinakoHairCollisionBudget,skinI=new Uint16Array(p.count*4),skinW=new Float32Array(p.count*4);
   if(!f||!budget||!g.attributes.hinakoHairTipWeight)throw new Error('Prepared wig lost its strand weights or clearance bounds.');
   for(let i=0;i<p.count;i++){point.fromBufferAttribute(c,i).applyMatrix4(toMesh);p.setXYZ(i,point.x,point.y,point.z);normal.fromBufferAttribute(n,i).applyMatrix3(normalMatrix).normalize();n.setXYZ(i,normal.x,normal.y,normal.z);flow.set(f.getY(i),f.getZ(i),f.getW(i)).applyMatrix3(direction).normalize();f.setY(i,flow.x);f.setZ(i,flow.y);f.setW(i,flow.z);budget.setX(i,budget.getX(i)*minimumScale);skinI[i*4]=headIndex;skinW[i*4]=1;}
   g.setAttribute('skinIndex',new T.BufferAttribute(skinI,4));g.setAttribute('skinWeight',new T.BufferAttribute(skinW,4));g.computeBoundingBox();g.computeBoundingSphere();const m=new T.SkinnedMesh(g,part==='roots'?baseMaterial:material);
   // Behind the translucent tips, draw the dense nape before drawing the
   // side locks. Maintain the same coverage order at both distances.
   m.renderOrder=part==='roots'?-2:part==='rear'?-1:part==='fringe'?1:0;
   if(part!=='roots')m.customDepthMaterial=depth;
   m.name='阳菜子 · '+source.userData.hinakoHairModule+' · '+lod;m.position.copy(head.position);m.quaternion.copy(head.quaternion);m.scale.copy(head.scale);m.bindMode=head.bindMode;m.castShadow=m.receiveShadow=true;m.frustumCulled=false;head.parent.add(m);m.bind(head.skeleton,head.bindMatrix.clone());Object.assign(m.userData,{hinakoHeadLod:lod,hinakoMeshyHead:true,hinakoHairModule:source.userData.hinakoHairModule,hinakoHairMaterial:true,hinakoHairRootsPinned:true,hinakoIndependentWig:true});meshes.push(m);geometries.push(g);level.modules.push(m);
  }
  head.userData.hinakoSkinOnly=true;head.userData.hinakoHairMaterial=false;level.hairTriangles=level.modules.reduce((s,m)=>s+m.geometry.index.count/3,0);level.skinTriangles=head.geometry.index.count/3;levels.push(level);
 }
 if(levels.some(l=>l.modules.length!==5))throw new Error('Prepared wig must contain a root cap and four strand modules at each head LOD.');
 const clip=makeTempleClip(T,heads[0],toMesh);
 materials.push(clip.material);geometries.push(clip.geometry);
 report.clasp={material:clip.material.name,triangles:clip.geometry.index.count/3,sharedBetweenLevels:true};
 report.finishedLevels=levels.map(level=>({lod:level.lod,hairTriangles:level.hairTriangles,totalWithClasp:level.hairTriangles+report.clasp.triangles}));
 report.groom={version:metadata.guides?14:13,atlas:[atlas.image.width,atlas.image.height],sharedAcrossLods:true,levels:levels.map(l=>({lod:l.lod,locks:l.modules.reduce((sum,m)=>sum+(m.geometry.userData.guides||0),0)}))};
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
 return{meshes,clip,materials,geometries,levels,metrics:report,setDetail,setModuleVisible,dispose(){atlas.dispose();clip.removeFromParent();for(const m of meshes)m.removeFromParent();for(const g of geometries)g.dispose();for(const m of materials)m.dispose();}};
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
