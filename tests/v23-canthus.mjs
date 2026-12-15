// Target the two lacrimal lakes that lie outside the axial iris contact test.
// Use actual triangle indices, not just projected overlap in a front view.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
process.env.RICEWIND_ART_VERSION='24';
const {createCharacter,sourceRoot,validationDir}=await import('./character-runtime.mjs');
const rider=await createCharacter(),face=rider.parts.face;
const {mesh,steps,canthi,vertexGroups}=face.lidMargins;
const g=mesh.geometry,p=g.attributes.position;
const round=x=>Math.round(x*1e5)/1e5;
const samples=[],groups=vertexGroups(),edges=new Map();
function edge(a,b){return Math.min(a,b)*p.count+Math.max(a,b)}
for(let i=0;i<g.index.count;i+=3)for(let k=0;k<3;k++){
 const key=edge(g.index.getX(i+k),g.index.getX(i+(k+1)%3));
 edges.set(key,(edges.get(key)||0)+1);
}
const seam=(a,b)=>Math.hypot(p.getX(a)-p.getX(b),p.getY(a)-p.getY(b),p.getZ(a)-p.getZ(b));
let rails=0,poses=0;
assert.equal(canthi.length,2);
assert.equal(Object.keys(groups).length,19);
assert.equal(face.metrics.canthusRevision,23);
try{
 rider.setMode('walk');
 for(const [lod,cameraDistance] of [['high',1],['low',9]]){
  rider.updateWalk({speed:0,heading:0,windSpeed:0,cameraDistance},0,0);
  for(const blink of [0,.25,.5,.75,.9,1])for(const [gazeX,gazeY] of [[0,0],[-.16,-.1],[.16,.1],[-.16,.1],[.16,-.1]]){
   face.setExpression({blink,gazeX,gazeY,smile:.45});
   rider.group.updateWorldMatrix(true,true);
   assert.equal(face.metrics.activeLod,lod);
   assert(p.array.every(Number.isFinite));
   assert(g.attributes.normal.array.every(Number.isFinite));
   poses++;
   for(const [h,{rows,caruncle,semilunar}] of canthi.entries()){
    const sign=Math.sign(face.eyes[h].centre.x);
    const bead=(j,lower)=>((2*h+lower)*(steps+1)+(sign<0?steps-j:j))*3+2;
    const apex=seam(bead(0,0),bead(0,1))*1000;
    assert(apex<.001,'split medial pole '+apex);
    let height=0,peak=-Infinity,fold=-Infinity,maxFoldX=0,maxPeakX=0;
    for(let j=1;j<rows.length;j++){
     const row=rows[j],a=row[0],b=row.at(-1);
     assert.equal(a,bead(j,1));assert.equal(b,bead(j,0));
     if(poses===1)for(const low of [0,1]){
      const key=edge(j===1?rows[0][0]:bead(j-1,low),bead(j,low));
      // A shared vertex at the pole is position-coincident with the top tip.
      const n=edges.get(key);
      assert(n>=((j===1&&!low)?1:2));
      rails++;
     }
     const aperture=(p.getY(b)-p.getY(a))*1000;
     assert(aperture>=-.0001,'inverted lid margins '+aperture);
     height=Math.max(height,aperture);
     for(let i=1;i<row.length-1;i++){
      const v=i/(row.length-1),id=row[i];
      const relief=1000*(p.getZ(id)-(1-v)*p.getZ(a)-v*p.getZ(b));
      const lateral=sign*p.getX(id)*1000;
      if(caruncle.includes(id)&&relief>peak){peak=relief;maxPeakX=lateral;}
      if(semilunar.includes(id)&&relief>fold){fold=relief;maxFoldX=lateral;}
     }
    }
    if(blink===0){
     assert(peak>.34&&fold>.12&&peak<1.4&&fold<1.1,'missing relief '+[peak,fold]);
     assert(maxFoldX>maxPeakX+.3,'plica must lie lateral to caruncle');
    }
    if(blink===1)assert(height<.001&&peak<0&&fold<0,'exposed at closure');
    if(!gazeX)samples.push({lod,eye:face.eyes[h].r.name,blink,apex:round(apex),height:round(height),
     caruncle:round(peak),plica:round(fold),...(blink?{}:{lateralOffset:round(maxFoldX-maxPeakX)})});
   }
  }
 }
}finally{rider.dispose()}
const sources=Object.fromEntries(['facial-rig.js','eye-parts.js'].map(n=>[n,createHash('sha256').update(readFileSync(join(sourceRoot,n))).digest('hex')]));
const result={version:24,passed:true,sources,poses,eyePoses:poses*2,railSegments:rails,groups:Object.keys(groups).length,
 method:'Canonical model mm. Height is maximum separation of wet margins within the nasal panel. Caruncle and plica report peak anterior displacement relative to the local wet-edge chord. Regression limits for this model only. Five gaze directions per pose, tabulated at centre.',
 samples};
const out=join(validationDir,'eyes');mkdirSync(out,{recursive:true});
writeFileSync(join(out,'canthus.json'),JSON.stringify(result,null,2)+'\n');
console.log(result.eyePoses,rails,samples.slice(0,1));
