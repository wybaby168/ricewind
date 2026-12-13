// Trace first opaque hits at the live eyelid openings. Use the production skin,
// skeleton and visible draw ranges; do not infer coverage from sphere bounds.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
process.env.RICEWIND_ART_VERSION??='13';
const {createCharacter,THREE:T,root,artVersion,validationDir,sourceRoot,headAssetPath}=await import('./character-runtime.mjs');

const V=(...args)=>new T.Vector3(...args);
const results=[];
// The farther eye is most vulnerable at the outer corner. Sample its full
// window at eight times the linear density to catch sub-pixel separations.
const fine=process.argv.includes('--far-detail');
const views=fine?[-40]:[-40,-30,-20,0,25,40,55,70,85],pitches=fine?[0]:[-16,0,16];
const step=fine?.0000125:.0001,margin=.0012,distance=.24;
const hash=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const headAssetHash=hash(headAssetPath);
const sourceHashes=Object.fromEntries(['eye-parts.js','facial-rig.js','facial-landmarks.js'].map(name=>[name,hash(path.join(sourceRoot,name))]));
const rider=await createCharacter(),face=rider.parts.face;

// Capture evaluated vertices once per pose, before projecting the same scene
// from multiple sides. Positions are expressed in the head's coordinate frame.
function capture(){
  rider.group.updateWorldMatrix(true,true);
  const toHead=face.root.matrixWorld.clone().invert(),drawables=[];
  const add=mesh=>{
    if(!mesh.isMesh||!mesh.visible)return;
    const material=mesh.material;
    if(!material.visible||material.transparent||!material.depthWrite)return;
    const g=mesh.geometry,count=g.attributes.position.count,indices=g.index?.array;
    const positions=new Float64Array(3*count),point=V();
    const m=toHead.clone().multiply(mesh.matrixWorld);
    mesh.skeleton?.update();
    for(let i=0;i<count;i++)mesh.getVertexPosition(i,point).applyMatrix4(m).toArray(positions,3*i);
    const start=g.drawRange.start,end=Math.min(indices?.length??count,start+g.drawRange.count);
    const eye=face.eyes.find(e=>e.meshes.includes(mesh));
    drawables.push({positions,indices,start,end,eye,side:material.side,flip:m.determinant()<0?-1:1,name:mesh.name});
  };
  // The far eye approaches the silhouette in a three-quarter view.
  // Use a detached copy of the same skinned head *before* the apertures
  // were cut to tell a genuine opening from the natural screen background.
  const level=face.levels.find(level=>level.mesh.visible);
  const uncut=level.mesh.clone(false);
  uncut.geometry=level.original;
  add(uncut);
  const reference=drawables.splice(0);
  if(reference.length!==1)throw Error('Missing head silhouette reference.');
  add(level.mesh);
  const skin=drawables.slice();
  if(skin.length!==1)throw Error('Missing visible head mesh.');
  face.root.traverseVisible(add);
  return {drawables,reference,skin};
}

// Perspective ray/triangle intersections by projected barycentric weights.
// Inverse camera depth is linear in screen space, so each cell stores just
// the nearest visible triangle. Transparent cornea cannot seal a hole.
function rasterize(drawables,project,x0,y0,width,height){
  const z=new Float64Array(width*height),hit=new Int16Array(z.length).fill(-1);
  for(const [id,{positions,indices,start,end,side,flip}] of drawables.entries()){
    const screen=new Float64Array(positions.length);
    for(let n=0;n<positions.length;n+=3){
      project(positions[n],positions[n+1],positions[n+2],screen,n);
      screen[n]=(screen[n]-x0)/step;screen[n+1]=(screen[n+1]-y0)/step;
    }
    for(let n=start;n<end;n+=3){
      const a=3*(indices?indices[n]:n),b=3*(indices?indices[n+1]:n+1),c=3*(indices?indices[n+2]:n+2);
      const ax=screen[a],bx=screen[b],cx=screen[c],ay=screen[a+1],by=screen[b+1],cy=screen[c+1];
      const xMin=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),xMax=Math.min(width-1,Math.floor(Math.max(ax,bx,cx)));
      if(xMin>xMax)continue;
      const yMin=Math.max(0,Math.ceil(Math.min(ay,by,cy))),yMax=Math.min(height-1,Math.floor(Math.max(ay,by,cy)));
      if(yMin>yMax)continue;
      const det=(bx-ax)*(cy-ay)-(cx-ax)*(by-ay);
      if(Math.abs(det)<1e-12||(side===T.FrontSide&&det*flip<0)||(side===T.BackSide&&det*flip>0))continue;
      for(let y=yMin;y<=yMax;y++)for(let x=xMin;x<=xMax;x++){
        const u=((bx-x)*(cy-y)-(cx-x)*(by-y))/det,v=((cx-x)*(ay-y)-(ax-x)*(cy-y))/det,w=1-u-v;
        if(Math.min(u,v,w)<-1e-8)continue;
        const q=u*screen[a+2]+v*screen[b+2]+w*screen[c+2],offset=y*width+x;
        if(q>z[offset]){z[offset]=q;hit[offset]=id;}
      }
    }
  }
  return {z,hit};
}

function inspect({drawables,reference,skin},eye,lod,blink,yaw,pitch){
  const a=T.MathUtils.degToRad(yaw),b=T.MathUtils.degToRad(pitch);
  const forward=V(Math.sin(a)*Math.cos(b),Math.sin(b),Math.cos(a)*Math.cos(b));
  const right=V(Math.cos(a),0,-Math.sin(a)),up=V().crossVectors(forward,right);
  // Keep the camera and sample lattice fixed when the globe fit changes.
  const target=V(...eye.r.centre);
  const camera=target.clone().addScaledVector(forward,distance);
  const project=(x,y,z,out,i)=>{
    x-=camera.x;y-=camera.y;z-=camera.z;
    const q=-distance/(x*forward.x+y*forward.y+z*forward.z);
    out[i]=(x*right.x+y*right.y+z*right.z)*q;
    out[i+1]=(x*up.x+y*up.y+z*up.z)*q;
    out[i+2]=q;
  };
  // Use the same landmark window for all eyelid poses. Include the entire
  // inner corner even when the measured upper and lower arcs meet.
  const rim=eye.r.upper.concat(eye.r.lower).map(p=>{const out=[];project(...p,out,0);return out;});
  const xs=rim.map(p=>p[0]),ys=rim.map(p=>p[1]);
  const x0=Math.min(...xs)-margin,y0=Math.min(...ys)-margin;
  const width=Math.ceil((Math.max(...xs)+margin-x0)/step),height=Math.ceil((Math.max(...ys)+margin-y0)/step);
  const {hit,z}=rasterize(drawables,project,x0,y0,width,height);
  const counts={oppositeEye:0,acrossMidline:0,deep:0,background:0,exposedWhenClosed:0},examples={};
  const far=yaw*eye.centre.x<0;
  const support=far?rasterize(reference,project,x0,y0,width,height).z:null;
  const side=Math.sign(eye.centre.x),p=V();
  // At the grazing edge, closing the lids changes the silhouette. A gap
  // between lashes *outside* the actual head outline is not a hole in
  // the socket. Keep every internal miss, even a single-pixel slit.
  const outline=new Int32Array(height);
  if(far){
    const body=rasterize(skin,project,x0,y0,width,height).z;
    for(let row=0;row<height;row++){
      let x=side<0?0:width-1;
      while(x>=0&&x<width&&!body[row*width+x])x-=side;
      outline[row]=x;
    }
  }
  // A half-aperture width behind the original eyelid centre bounds
  // the reference front surface independently of the socket fit.
  const minDepth=target.z-(eye.r.upper.at(-1)[0]-eye.r.upper[0][0])*.5;
  const at=(i,point,depth=z[i])=>{
    const x=x0+(i%width)*step,y=y0+Math.floor(i/width)*step;
    return point.copy(camera).addScaledVector(right,x/depth).addScaledVector(up,y/depth).addScaledVector(forward,-distance/depth);
  };
  // Record nearby surface points for locating a failed seam.
  function neighbours(i){
    const points=[];
    for(const stride of [-1,1,-width,width]){
      for(let k=1;k<Math.max(width,height);k++){
        const j=i+stride*k;
        if(j<0||j>=hit.length||(Math.abs(stride)===1&&Math.floor(i/width)!==Math.floor(j/width)))break;
        if(hit[j]<0)continue;
        const q=at(j,V());
        if(q.x*side>0&&q.z>=eye.centre.z){
          points.push({mesh:drawables[hit[j]].name,point:q.toArray()});break;
        }
      }
    }
    return points;
  }
  let visibleEye=0,masked=0,exterior=0;
  for(let i=0;i<hit.length;i++){
    if(support){
      const expected=support[i]&&at(i,p,support[i]);
      if(!expected||expected.z<minDepth||expected.x*side<=0){masked++;continue;}
      if(hit[i]<0&&((i%width)-outline[Math.floor(i/width)])*side>0){exterior++;continue;}
    }
    const mesh=drawables[hit[i]];
    let reason;
    if(!mesh)reason='background';
    else{
      at(i,p);
      if(mesh.eye&&mesh.eye!==eye)reason='oppositeEye';
      else if(p.x*side<=0)reason='acrossMidline';
      else if(p.z<eye.centre.z)reason='deep';
      else if(mesh.eye===eye){visibleEye++;if(blink===1)reason='exposedWhenClosed';}
    }
    if(reason){
      counts[reason]++;
      examples[reason]??={screen:[x0+(i%width)*step,y0+Math.floor(i/width)*step],point:mesh?p.toArray():null,mesh:mesh?.name??null,neighbours:neighbours(i)};
    }
  }
  const escaped=Object.values(counts).reduce((s,v)=>s+v,0);
  const rays=hit.length-masked-exterior;
  const passed=!escaped&&rays>0&&(blink===1||Math.abs(yaw)>55||visibleEye>0);
  return {lod,eye:eye.r.name,blink,yaw,pitch,far,rays,masked,exterior,visibleEye,escaped,counts,examples,passed};
}

try{
  if(face?.eyes.length!==2)throw Error('Expected both production eyes.');
  rider.setMode('walk');
  for(const [lod,cameraDistance] of [['high',1],['low',9]]){
    rider.updateWalk({speed:0,heading:0,windSpeed:0,cameraDistance},0,0);
    for(const blink of [0,.5,1]){
      face.setExpression({blink});
      if(face.metrics.activeLod!==lod)throw Error('Unexpected head LOD: '+face.metrics.activeLod);
      const scene=capture();
      for(const eye of face.eyes)for(const degrees of views)for(const pitch of pitches){
        results.push(inspect(scene,eye,lod,blink,degrees*Math.sign(eye.centre.x),pitch));
      }
    }
  }
}finally{rider.dispose();}

const failures=results.filter(r=>!r.passed);
const report={
  version:artVersion,passed:!failures.length,views:results.length,failedViews:failures.length,
  counts:Object.fromEntries(Object.keys(results[0].counts).map(k=>[k,results.reduce((s,r)=>s+r.counts[k],0)])),
  referenceRays:results.reduce((s,r)=>s+r.rays+r.exterior,0),
  rays:results.reduce((s,r)=>s+r.rays,0),escaped:results.reduce((s,r)=>s+r.escaped,0),
  method:'Perspective first opaque hit in a padded projected eye window, near and far eyes, open, half and closed, both LODs. Reject missing hits, opposite eye, sagittal crossover, posterior hits and globe exposure at full closure. Far views exclude peripheral rays outside the uncut facial surface and empty pixels beyond the moving head silhouette.',
  step,margin,distance,headAssetHash,sourceHashes,
  limits:['Sampled geometry only; hair and clothing are deliberately excluded. No inference about shader colour, every pixel or every intermediate pose.'],
  results
};
const output=path.resolve(process.argv.slice(2).find(v=>!v.startsWith('--'))||path.join(root,validationDir,'eyes',fine?'eye-socket-expanded.json':'eye-socket.json'));
fs.mkdirSync(path.dirname(output),{recursive:true});
fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({output,passed:report.passed,views:report.views,rays:report.rays,escaped:report.escaped,failedViews:failures.length,counts:report.counts,worst:failures.sort((a,b)=>b.escaped-a.escaped)[0]},null,2));
if(!report.passed)process.exitCode=1;
