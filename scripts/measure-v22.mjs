// Measure the delivered images, independently of the mesh and the eye shader.
// No per-eye scale or transformation. The head is registered in v17-portrait.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import assert from 'node:assert/strict';
const dir='validation-v22';
const round=v=>+v.toFixed(2);
const mean=values=>values.reduce((x,y)=>x+y,0)/values.length;
const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)];
const inputs={reference:'art/hinako-v18-design.png',v21:'validation-v21/portrait/front.png',v22:process.argv[2]||dir+'/portrait/front.png'};
const results={};
for(const [key,file] of Object.entries(inputs)){
  const bytes=readFileSync(file),photo=await loadImage(file);
  assert.equal(photo.height,724);assert.equal(photo.width,key==='reference'?2172:724);
  const g=createCanvas(724,724).getContext('2d');
  g.drawImage(photo,0,0);
  const rgba=g.getImageData(0,0,724,724).data;
  const L=(x,y)=>{const i=(x+y*724)*4;return .299*rgba[i]+.587*rgba[i+1]+.114*rgba[i+2]};
  // The edge lies between pixels. Refine a local maximum by its neighbours,
  // keeping freckles, catchlights and the pupil outside the search interval.
  function edge(read,a,b,sign){
    const score=x=>Math.max(0,sign*(read(x)-read(x-1)))**2;
    let k=a;
    for(let t=a+1;t<=b;t++)if(score(t)>score(k))k=t;
    assert(score(k)>25,'missing contrast at iris');
    return k+(score(k+1)-score(k-1))/(score(k+1)+score(k)+score(k-1));
  }
  const eyes=[[340,281],[460,279]].map(([x,y])=>{
    const a=[],b=[],lower=[],upper=[];
    for(let d=-2;d<=2;d++){
      const row=t=>L(t,y+d);
      a.push(edge(row,x-16,x-9,-1));b.push(edge(row,x+9,x+16,1));
    }
    for(let d=-3;d<=3;d++){
      const col=t=>L(x+d,t);
      lower.push(edge(col,y+6,y+14,1));
      upper.push(edge(col,y-13,y-7,-1));
    }
    const left=median(a),right=median(b),top=median(upper),bottom=median(lower);
    return {diameter:round(right-left),x:round((right+left)/2),top:round(top),bottom:round(bottom),darkSpan:round(bottom-top)};
  });
  results[key]={sha256:createHash('sha256').update(bytes).digest('hex'),eyes,
    diameter:round(mean(eyes.map(e=>e.diameter))),spacing:round(eyes[1].x-eyes[0].x),
    darkSpan:round(mean(eyes.map(e=>e.darkSpan)))};
  console.log(key,JSON.stringify(results[key]));
}
const data={unit:'px',pitch:'724 px registered front panel, screen left to right. No rescaling.',
  method:'Median of 5 central horizontal luminance edges for iris diameter, 7 vertical columns from upper lash contrast edge to lower iris edge for darkSpan. Dark span includes lashes, not a physical measure of lid separation. Approximate precision 1 px.',results};
if(!process.argv[2])writeFileSync(dir+'/eyes/registration.json',JSON.stringify(data,null,2)+'\n');
